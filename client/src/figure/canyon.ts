// Gegner der Klapperschlucht: Geröllechse und Kluftwaran (Echsen mit Steinpanzer), Klapperbein und
// Knochenschütze (Gerippe, die beim Umfallen auseinanderfallen) und als Boss die Schluchtharpyie.
// Gleiche Bauweise wie die anderen Gegner: Kugeln und Ellipsoide, in fünf Richtungen in Pixel
// gerendert. y nach oben (Boden bei 0), z nach vorn, in Pixeln.

import type { MonsterAnim, MonsterDef } from './monsters.js';
import { Kit, mat } from './moor.js';
import { type Figure, type MatSpec, type Vec3, lerp } from './render.js';

type HSL = [number, number, number];
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- Echsen

interface LizPose { t: number; step: number; fwd: number; rear: number; open: number; flat: number; tail: number; flip: number; shut?: boolean; star?: boolean; tongue?: boolean }
const L = (o: Partial<LizPose> = {}): LizPose => ({ t: 0, step: 0, fwd: 0, rear: 0, open: 0, flat: 0, tail: 0, flip: 0, ...o });
const LIZ: Record<MonsterAnim, LizPose[]> = {
  // atmet, züngelt, drückt sich flach an den Boden
  idle: [L({ tail: 0.2 }), L({ tail: 0.4, tongue: true }), L({ tail: 0.1 }), L({ flat: 0.6, tail: -0.2, shut: true }), L({ flat: 0.8, tail: -0.3 }), L({ flat: 0.3, tail: -0.1 })],
  move: Array.from({ length: 6 }, (_, i) => L({ t: i / 6, step: 1, tail: Math.sin((i / 6) * TAU) })),
  attack: [L({ flat: 0.5, fwd: -2, tail: 0.6 }), L({ rear: 0.8, open: 0.7, fwd: -1, tail: 0.9 }), L({ rear: 0.35, open: 1, fwd: 4, tail: -0.5 }), L({ open: 0.25, fwd: 5, tail: -0.9, star: true })],
  hurt: [L({ flat: 0.5, fwd: -3, shut: true, open: 0.5 }), L({ flat: 0.2, fwd: -1, shut: true })],
  die: [L({ rear: 0.5, shut: true, open: 0.6 }), L({ flip: 0.4, shut: true, open: 0.4 }), L({ flip: 0.8, shut: true }), L({ flip: 1, shut: true, open: 0.3 }), L({ flip: 1, shut: true, open: 0.3 })],
};
interface LizLook { k: number; skin: HSL; dark: HSL; belly: HSL; rock: HSL; rockHi: HSL; accent: HSL; eye: HSL; waran?: boolean }
const LIZARDS: Record<string, LizLook> = {
  geroellechse: { k: 2.15, skin: [26, 38, 50], dark: [20, 36, 36], belly: [36, 46, 74], rock: [212, 7, 42], rockHi: [40, 12, 62], accent: [174, 44, 46], eye: [46, 92, 54] },
  kluftwaran: { k: 2.95, skin: [12, 42, 38], dark: [4, 40, 24], belly: [30, 50, 66], rock: [8, 22, 28], rockHi: [18, 28, 44], accent: [28, 92, 54], eye: [58, 95, 56], waran: true },
};
function lizard(id: string, P: LizPose): Figure {
  const Q = LIZARDS[id], k = Q.k, K = new Kit(P.flip * Math.PI, 4.2 * k, Math.sin(P.flip * Math.PI) * 4 * k + P.flip * (Q.waran ? 3.2 : 1.6) * k), z0 = P.fwd * k + 3 * k;
  const low = 1 - P.flat * 0.34, rear = P.rear * 3.4, wig = P.step ? Math.sin(P.t * TAU) : 0;
  const hide: MatSpec = (p) => {
    const q = P.flip > 0.5 ? 8.4 * k - p[1] : p[1], n = Math.sin((p[0] * 1.4) / k + 1) * Math.sin((p[2] * 1.1) / k);
    return q < 2.5 * k * low + n * 0.4 * k ? 'belly' : n > 0.4 ? 'dark' : 'skin';
  };
  // Rückgrat von der Schwanzspitze bis zum Nacken, seitlich geschlängelt
  const spine = (u: number): Vec3 => {
    const z = lerp(-19, 5, u) * k, a = Math.max(0, 0.55 - u) / 0.55, side = a * a * P.tail * 7 + Math.sin(u * 7 - P.t * TAU) * 0.8 * (P.step ? 1 : 0.35);
    return [side * k, (lerp(0.9, 4.2, Math.min(1, u * 1.9)) * low + Math.max(0, u - 0.55) * rear * 2.2) * k, z0 + z + a * a * Math.abs(P.tail) * 3 * k];
  };
  const gB = K.G();
  for (let i = 0; i <= 44; i++) {
    const u = i / 44, c = spine(u), r = (u < 0.5 ? lerp(0.45, 2.5, u / 0.5) : 2.5 + Math.sin(((u - 0.5) / 0.5) * Math.PI) * 1.5) * k;
    K.E(c, [r * (1 + P.flat * 0.25), r * 0.84 * low, r * 0.8], hide, gB);
  }
  // Beine: gespreizt, über Kreuz im Trab
  for (const [f, sd] of [[1, -1], [1, 1], [0, -1], [0, 1]] as const) {
    const g = K.G(), c = spine(f ? 0.88 : 0.58), ph = Math.sin(P.t * TAU + (f === 1 ? 0 : Math.PI) + (sd > 0 ? Math.PI : 0)), sw = P.step * ph * 2.4 * k, up = P.step * Math.max(0, Math.cos(P.t * TAU + (f ? 0 : Math.PI) + (sd > 0 ? Math.PI : 0))) * 1.6 * k + (f ? rear * 0.9 * k : 0);
    const hip: Vec3 = [c[0] + sd * 2.2 * k, c[1] - 0.3 * k, c[2]], knee: Vec3 = [c[0] + sd * 5.4 * k, 3.9 * k * low + up, c[2] + sw * 0.5 + (f ? 0.6 : -0.8) * k], foot: Vec3 = [c[0] + sd * 6 * k, 0.8 * k + up, c[2] + sw + (f ? 2 : 1) * k];
    K.chain(hip, knee, 1.55 * k, 1.1 * k, hide, g);
    K.chain(knee, foot, 1 * k, 0.8 * k, 'skin', g);
    for (let i = -1; i <= 1; i++) { const tip: Vec3 = [foot[0] + (sd * 0.5 + i * 1.1) * k, foot[1] - 0.25 * k, foot[2] + 1.8 * k]; K.chain(foot, tip, 0.5 * k, 0.42 * k, 'skin', g); K.S([tip[0], tip[1], tip[2] + 0.4 * k], 0.34 * k, 'claw', g); }
  }
  // Kopf: breit und kantig, mit Steinbrauen
  const n = spine(1), gH = K.G(), hx = n[0] + wig * 0.5 * k, hy = n[1] + (0.9 + rear * 0.35) * k, hz = n[2] + 3.4 * k;
  K.chain(n, [hx, hy, hz - 1.4 * k], 2.5 * k, 2.4 * k, hide, gH);
  K.E([hx, hy + 0.4 * k + P.open * 0.5 * k, hz], [2.95 * k, 1.75 * k, 3.1 * k], 'skin', gH);
  K.E([hx, hy + 0.1 * k + P.open * 0.7 * k, hz + 2.3 * k], [2.05 * k, 1.15 * k, 2 * k], 'skin', gH);
  K.E([hx, hy - (0.9 + P.open * 1.5) * k, hz + 1.2 * k], [2.2 * k, 0.8 * k, 2.8 * k], 'belly', gH);
  if (P.open > 0.4) {
    K.E([hx, hy - 0.5 * k, hz + 1.2 * k], [1.95 * k, 0.9 * k, 2.4 * k], 'mouth', gH);
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) K.S([hx + sd * (1.7 - i * 0.35) * k, hy - 0.1 * k + P.open * 0.3 * k, hz + (1.4 + i * 1) * k], 0.38 * k, 'tooth', K.G());
  }
  if (P.tongue) { const g = K.G(), b: Vec3 = [hx, hy - 0.4 * k, hz + 6.4 * k]; K.chain([hx, hy - 0.4 * k, hz + 4 * k], b, 0.32 * k, 0.3 * k, 'tongue', g); for (const sd of [-1, 1]) K.chain(b, [b[0] + sd * 0.9 * k, b[1], b[2] + 1 * k], 0.26 * k, 0.24 * k, 'tongue', g); }
  for (const sd of [-1, 1]) {
    const g = K.G(), c: Vec3 = [hx + sd * 2.25 * k, hy + 1.35 * k + P.open * 0.5 * k, hz + 0.5 * k], w = K.T(c), r = 1.2 * k;
    K.S(c, r, (p) => (P.shut ? (Math.abs(p[1] - w[1]) < 0.22 * k ? 'mouth' : 'dark') : Math.abs(p[2] - w[2] - 0.35 * k) < 0.34 * k && Math.abs(p[1] - w[1]) < 0.85 * k ? 'pupil' : 'eyeball'), g);
    K.E([c[0] - sd * 0.1 * k, c[1] + 0.95 * k, c[2] + 0.1 * k], [1.35 * k, 0.6 * k, 1.5 * k], 'rock', g, { roll: sd * -0.3 });
  }
  // Steinplatten auf dem Rücken: unregelmäßig, zum Schwanz hin kleiner; der Waran trägt Zacken mit Glutkante
  for (let i = 0; i < 11; i++) {
    const u = 0.98 - i * 0.075, c = spine(u), s = (u > 0.5 ? 1 : u / 0.5) * (i % 2 ? 0.9 : 1.12), g = K.G(), top = (u > 0.5 ? 3.2 : lerp(0.7, 2.5, u / 0.5)) * k * low;
    const y = c[1] + top * 0.8, stone: MatSpec = (p) => (Math.sin((p[0] * 1.9) / k + i) + Math.sin((p[2] * 2.3) / k) > 0.5 ? 'rockHi' : 'rock');
    if (Q.waran) {
      K.chain([c[0], y - 0.3 * k, c[2]], [c[0], y + 2.9 * s * k, c[2] - 1.3 * k], 1.25 * s * k, 0.35 * k, (p) => (p[1] > y + 1.8 * s * k && P.flip < 0.2 ? 'accent' : 'rock'), g);
      if (u > 0.45) for (const sd of [-1, 1]) K.E([c[0] + sd * 2.1 * k, y - 0.7 * k, c[2] + 0.4 * k], [1.35 * s * k, 0.8 * k, 1.2 * s * k], stone, g, { roll: sd * -0.6 });
    } else {
      K.E([c[0] + (i % 2 ? 0.6 : -0.6) * k, y + 0.45 * s * k, c[2]], [2.1 * s * k, (1.5 + (i % 3) * 0.45) * s * k, 1.5 * s * k], stone, g, { roll: (i % 2 ? -1 : 1) * 0.22 });
      if (u > 0.5) for (const sd of [-1, 1]) K.E([c[0] + sd * 2.5 * k, y - 1.1 * k, c[2] - 0.6 * k], [1.15 * k, 0.85 * k, 1.1 * k], stone, K.G(), { roll: sd * -0.7 });
    }
  }
  if (!Q.waran) for (const [u, sd] of [[0.9, 1], [0.72, -1]] as const) { const c = spine(u); K.E([c[0] + sd * 1.3 * k, c[1] + 4.6 * k * low, c[2] + 0.5 * k], [0.85 * k, 0.45 * k, 0.8 * k], 'accent', K.G()); }
  return {
    prims: K.prims, eyes: [], anchor: 0, weaponG: new Set(), eyeStyle: 'none', fx: P.star ? { star: K.T([hx, hy, hz + 9 * k]) } : {},
    mats: { skin: mat(Q.skin), dark: mat(Q.dark), belly: mat(Q.belly), rock: mat(Q.rock), rockHi: mat(Q.rockHi), accent: mat(Q.accent, { shine: true }), eyeball: mat(Q.eye, { shine: true }), pupil: mat([20, 40, 6]), mouth: mat([352, 50, 26]), tongue: mat([350, 62, 52]), tooth: mat([44, 40, 88]), claw: mat([30, 20, 22]) },
  };
}

// ---------------------------------------------------------------- Gerippe

interface BonePose { t: number; step: number; fwd: number; lean: number; bob: number; armR: number; armL: number; jaw: number; tilt: number; rattle: number; fall: number; star?: boolean }
const B = (o: Partial<BonePose> = {}): BonePose => ({ t: 0, step: 0, fwd: 0, lean: 0, bob: 0, armR: 0, armL: 0, jaw: 0, tilt: 0, rattle: 0, fall: 0, ...o });
const BONES: Record<MonsterAnim, BonePose[]> = {
  // steht, schaut schief, klappert mit den Zähnen
  idle: [B(), B({ bob: -0.3 }), B({ bob: -0.5, tilt: 0.14 }), B({ tilt: 0.22, jaw: 0.8, rattle: 0.5 }), B({ tilt: 0.22, jaw: 0.1, rattle: 0.8 }), B({ tilt: 0.08, jaw: 0.6, rattle: 0.3 })],
  move: Array.from({ length: 6 }, (_, i) => B({ t: i / 6, step: 1, lean: 0.14, bob: Math.abs(Math.sin((i / 6) * TAU)) * 1.1, tilt: Math.sin((i / 6) * TAU) * 0.12, armR: Math.sin((i / 6) * TAU) * 0.35, armL: -Math.sin((i / 6) * TAU) * 0.5, jaw: i % 3 === 0 ? 0.5 : 0 })),
  attack: [B({ armR: 1.6, lean: -0.1, fwd: -0.5 }), B({ armR: 2.7, lean: -0.24, fwd: -1, jaw: 0.6, armL: 0.5 }), B({ armR: 1.35, lean: 0.24, fwd: 2.5, jaw: 1, armL: -0.4 }), B({ armR: 0.45, lean: 0.34, fwd: 3, jaw: 1, armL: -0.6, star: true })],
  hurt: [B({ lean: -0.28, fwd: -2, rattle: 1.6, jaw: 1, armL: 0.8, armR: 0.8 }), B({ lean: -0.1, fwd: -0.5, rattle: 0.8, jaw: 0.4 })],
  die: [B({ rattle: 1.8, jaw: 1, armL: 1, armR: 1 }), B({ fall: 0.3, rattle: 2, jaw: 1 }), B({ fall: 0.7, rattle: 1 }), B({ fall: 1 }), B({ fall: 1 })],
};
function skeleton(P: BonePose, archer: boolean): Figure {
  const k = 2.35, K = new Kit(), gone = P.fall;
  // Jedes Teil hat einen eigenen Platz im Haufen, auf den es beim Umfallen zustrebt
  let nr = 0;
  const part = (c: Vec3): ((p: Vec3) => Vec3) => {
    const i = ++nr, a = i * 2.39996, d = (2 + (i % 4) * 1.5) * k, to: Vec3 = [Math.cos(a) * d, (1.7 + (i % 3) * 0.9) * k, Math.sin(a) * d * 0.55], e = gone * gone;
    const sh: Vec3 = [Math.sin(i * 5.1) * P.rattle * 0.35 * k, Math.cos(i * 3.7) * P.rattle * 0.3 * k, 0];
    return (p) => [lerp(p[0] + sh[0], to[0] + (p[0] - c[0]) * 0.8 + (p[1] - c[1]) * 0.5, e), lerp(p[1] + sh[1], to[1] + (p[1] - c[1]) * 0.06, e), lerp(p[2], to[2] + (p[2] - c[2]) + (p[1] - c[1]) * 0.4 * Math.sin(i), e)];
  };
  const z0 = P.fwd * k, lean = (y: number): number => z0 + (y - 7.5) * P.lean * k, Y = (y: number): number => (y + P.bob * (y > 6 ? 1 : y / 6)) * k;
  /** Knochen: dünner Schaft mit dicken Gelenkköpfen */
  const bone = (a: Vec3, b: Vec3, r: number, m: MatSpec = 'bone'): void => {
    const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], f = part(mid), g = K.G();
    K.chain(f(a), f(b), r * k, r * k, m, g);
    for (const e of [a, b]) K.S(f(e), r * 1.55 * k, m, g);
  };
  // Beine
  for (const sd of [-1, 1]) {
    const s = P.step * Math.sin(P.t * TAU + (sd > 0 ? Math.PI : 0)), up = P.step * Math.max(0, Math.cos(P.t * TAU + (sd > 0 ? Math.PI : 0)));
    const hip: Vec3 = [sd * 1.8 * k, Y(7.4), z0], knee: Vec3 = [sd * 2.2 * k, Y(4.2 + up * 0.8), z0 + (0.7 + s * 1.8) * k], foot: Vec3 = [sd * 2.2 * k, (0.9 + up * 1.6) * k, z0 + s * 3.2 * k];
    bone(hip, knee, 0.62);
    bone(knee, foot, 0.52);
    const f = part(foot);
    K.E(f([foot[0], foot[1] - 0.2 * k, foot[2] + 1 * k]), [1.05 * k, 0.65 * k, 1.8 * k], 'bone', K.G());
  }
  // Becken, Wirbel, Brustkorb mit dunklem Innenraum
  { const f = part([0, Y(7.8), z0]), g = K.G(); for (const sd of [-1, 1]) K.E(f([sd * 1.25 * k, Y(7.9), z0]), [1.7 * k, 1.2 * k, 1.15 * k], 'bone', g, { roll: sd * 0.4 }); }
  { const f = part([0, Y(9.8), lean(9.8)]), g = K.G(); for (let y = 8.6; y <= 10.6; y += 1) K.S(f([0, Y(y), lean(y) - 0.3 * k]), 0.72 * k, 'bone', g); }
  {
    const c: Vec3 = [0, Y(12.9), lean(12.9)], f = part(c), g = K.G(), at = f(c);
    K.E(at, [3.35 * k, 2.8 * k, 2.35 * k], (p) => {
      const v = (p[1] - at[1]) / k, brust = Math.abs(p[0] - at[0]) < 0.55 * k && p[2] > at[2];
      return brust || ((v + 9.7 + Math.abs(p[0] - at[0]) * 0.12 / k) % 1.35) < 0.78 ? 'bone' : 'void';
    }, g);
    const gS = K.G();
    for (const sd of [-1, 1]) { K.chain(f([0, Y(15.2), lean(15.2)]), f([sd * 3.5 * k, Y(14.9), lean(14.9)]), 0.5 * k, 0.55 * k, 'bone', gS); K.S(f([sd * 3.7 * k, Y(14.7), lean(14.7)]), 1.05 * k, 'bone', gS); }
    if (archer) K.E([at[0], at[1] + 1.2 * k * (1 - gone), at[2]], [4.7 * k, (3.4 - gone * 2.3) * k, 3.5 * k], (p) => { const q = (at[1] + 1.2 * k - p[1]) / k; return Math.abs(q - 1.4) < 0.42 ? 'trim' : Math.sin(p[0] * 0.9 + p[2]) > 0.75 ? 'clothDark' : 'cloth'; }, K.G(), { clip: (p) => p[1] < at[1] - (1.1 + Math.sin(p[0] * 1.1) * 0.35) * k * (1 - gone) });
  }
  // Arme; angle 0 hängt herab, 1.57 zeigt nach vorn, mehr hebt über den Kopf
  const arm = (sd: number, a: number): Vec3 => {
    const sh: Vec3 = [sd * 3.9 * k, Y(14.6), lean(14.6)], up = Math.sin(a), dn = Math.cos(a);
    const el: Vec3 = [sh[0] + sd * 0.9 * k, sh[1] - dn * 3.2 * k, sh[2] + up * 3 * k], h: Vec3 = [el[0] - sd * 0.3 * k, el[1] - Math.cos(a + 0.75) * 3 * k, el[2] + Math.sin(a + 0.75) * 3 * k];
    bone(sh, el, 0.5);
    bone(el, h, 0.45);
    K.S(part(h)(h), 1.05 * k, 'bone', K.G());
    return h;
  };
  const hl = arm(-1, archer && P.star ? 1.5 : P.armL), hr = arm(1, P.armR);
  const gW = K.G();
  if (archer) {
    // Schleuder: zwei Riemen mit einem Wirbelknochen darin
    const f = part(hr), swing = P.armR * 1.3 + 0.2, b: Vec3 = [hr[0] + 0.6 * k, hr[1] - Math.cos(swing) * 5 * k, hr[2] + Math.sin(swing) * 5 * k];
    for (const o of [-0.4, 0.4]) K.chain(f(hr), f([b[0] + o * k, b[1], b[2]]), 0.24 * k, 0.24 * k, 'strap', gW);
    if (!P.star) { K.S(f(b), 1.25 * k, 'bone', gW); K.S(f([b[0], b[1], b[2] + 0.8 * k]), 0.55 * k, 'void', gW); }
  } else {
    // Keule: ein mächtiger Oberschenkelknochen
    const f = part(hr), a = P.armR + 1.9, tip: Vec3 = [hr[0] + 0.5 * k, hr[1] - Math.cos(a) * 6.8 * k, hr[2] + Math.sin(a) * 6.8 * k], back: Vec3 = [hr[0], hr[1] + Math.cos(a) * 1.8 * k, hr[2] - Math.sin(a) * 1.8 * k];
    K.chain(f(back), f(tip), 0.65 * k, 0.95 * k, 'club', gW);
    for (const o of [-0.95, 0.95]) K.S(f([tip[0] + o * k, tip[1], tip[2]]), 1.35 * k, 'club', gW);
    K.S(f(back), 0.95 * k, 'club', gW);
    K.chain(f([hr[0], hr[1] + Math.cos(a) * 0.6 * k, hr[2] - Math.sin(a) * 0.6 * k]), f([hr[0], hr[1] - Math.cos(a) * 1.2 * k, hr[2] + Math.sin(a) * 1.2 * k]), 1 * k, 1 * k, 'cloth', gW);
  }
  void hl;
  // Schädel: groß, mit glimmenden Augenhöhlen, Nasenloch und klapperndem Kiefer
  {
    const c: Vec3 = [Math.sin(P.tilt) * 2 * k, Y(19.4), lean(19.4) + 0.5 * k], e = gone * gone, hop = Math.sin(Math.min(1, gone * 1.2) * Math.PI) * 2.5 * k;
    const h: Vec3 = [lerp(c[0], 0.5 * k, e), lerp(c[1], 5.6 * k, e) + hop, lerp(c[2], 1.5 * k, e)], R = 4.35 * k, roll = P.tilt + e * 0.35, g = K.G();
    const loc = (p: Vec3): [number, number, number] => { const x = p[0] - h[0], y = p[1] - h[1]; return [(x * Math.cos(-roll) - y * Math.sin(-roll)) / k, (x * Math.sin(-roll) + y * Math.cos(-roll)) / k, (p[2] - h[2]) / k]; };
    const to = (x: number, y: number, z: number): Vec3 => [h[0] + (x * Math.cos(roll) - y * Math.sin(roll)) * k, h[1] + (x * Math.sin(roll) + y * Math.cos(roll)) * k, h[2] + z * k];
    K.chain(to(0, -3.6, -1), part([0, Y(16), lean(16)])([0, Y(16), lean(16)]), 0.75 * k, 0.75 * k, 'bone', K.G());
    K.E(h, [R, R * 0.93, R], (p) => {
      const [x, y, z] = loc(p);
      if (z < 0.5) return 'bone';
      for (const sd of [-1, 1]) { const q = Math.hypot((x - sd * 1.75) / 1.32, (y + 0.15 - sd * x * 0.1) / 1.4); if (q < 0.42 && gone < 0.9) return 'glow'; if (q < 1) return 'void'; }
      if (Math.abs(x) < 0.5 - (y + 1.3) * 0.5 && y > -2.4 && y < -1.4) return 'void';
      // ein feiner Riss über der Stirn
      return Math.abs(x - 1.1 - Math.sin(y * 3) * 0.3) < 0.16 && y > 1.7 ? 'crack' : 'bone';
    }, g);
    const teeth: MatSpec = (p) => { const [x, y, z] = loc(p); return z > 0.6 && Math.abs(((x + 9) % 0.95) - 0.47) < 0.15 && y < -2.7 ? 'void' : 'tooth'; };
    K.E(to(0, -3, 1.2), [2.5 * k, 1.15 * k, 2.6 * k], teeth, g, { roll });
    if (P.jaw > 0.2) K.E(to(0, -3.9, 0.9), [2.1 * k, 0.8 * k, 2.3 * k], 'void', g, { roll });
    K.E(to(0, -4.2 - P.jaw * 1.05, 0.9), [2.35 * k, 0.95 * k, 2.55 * k], teeth, g, { roll });
    const gC = K.G();
    if (archer) {
      // Schlapphut mit Harpyienfeder
      K.E(to(0, 2.35, -0.2), [6.7 * k, 0.75 * k, 6.2 * k], 'hat', gC, { roll });
      K.E(to(0, 3.6, -0.5), [3.7 * k, 2.5 * k, 3.6 * k], (p) => (loc(p)[1] < 3.7 ? 'trim' : 'hat'), gC, { roll });
      K.chain(to(3, 3.4, -0.5), to(5.6, 7, -2.4), 0.75 * k, 0.3 * k, 'feather', K.G());
    } else {
      // rotes Stirnband mit flatternden Enden
      K.E(h, [R * 1.07, R * 1, R * 1.07], 'cloth', gC, { roll, clip: (p) => { const y = loc(p)[1]; return y < 1.6 || y > 3; } });
      K.S(to(1.2, 2.1, -4.4), 0.95 * k, 'cloth', gC);
      for (const o of [0, 1]) K.chain(to(1.2, 2, -4.6), to(2.4 + o * 1.6 + Math.sin(P.t * TAU) * 0.6, 0.6 - o * 1.9, -6.8), 0.72 * k, 0.4 * k, o ? 'clothDark' : 'cloth', gC);
    }
  }
  return {
    prims: K.prims, eyes: [], anchor: 0, weaponG: new Set([gW]), eyeStyle: 'none', fx: P.star && !archer ? { star: [2 * k, 8 * k, z0 + 14 * k] } : {},
    mats: { bone: mat([40, 34, 82]), tooth: mat([44, 30, 88]), club: mat([34, 38, 70]), void: mat([18, 34, 13]), crack: mat([28, 24, 48]), glow: mat([184, 90, 66], { shine: true }), cloth: mat(archer ? [176, 38, 36] : [6, 60, 46]), clothDark: mat(archer ? [180, 40, 26] : [4, 58, 32]), trim: mat([40, 72, 60]), strap: mat([24, 40, 28]), hat: mat([24, 34, 34]), feather: mat([12, 72, 48]) },
  };
}

// ---------------------------------------------------------------- Schluchtharpyie

interface HarpyPose { flap: number; bob: number; fwd: number; claws: number; lean: number; open: number; fall: number; shut?: boolean; star?: boolean }
const H = (o: Partial<HarpyPose> = {}): HarpyPose => ({ flap: 0, bob: 0, fwd: 0, claws: 0, lean: 0, open: 0, fall: 0, ...o });
const BEAT = [0.95, 0.3, -0.5, -0.75, -0.15, 0.5];
const HARPY: Record<MonsterAnim, HarpyPose[]> = {
  idle: BEAT.map((f, i) => H({ flap: f * 0.85, bob: Math.sin((i / 6) * TAU) * 1.1 })),
  move: BEAT.map((f, i) => H({ flap: f, bob: Math.sin((i / 6) * TAU) * 0.8, lean: 0.3, fwd: 1 })),
  attack: [H({ flap: 0.8, bob: 1.5, lean: -0.15 }), H({ flap: 1.05, bob: 4, lean: -0.3, open: 1, claws: 0.4 }), H({ flap: 0.3, bob: -1.5, fwd: 3, claws: 1, open: 1 }), H({ flap: -0.5, bob: -2.5, fwd: 4, claws: 1, open: 0.6, star: true })],
  hurt: [H({ flap: 0.8, fwd: -2, shut: true, open: 0.6, lean: -0.3 }), H({ flap: 0.1, fwd: -0.7, shut: true, lean: -0.1 })],
  die: [H({ flap: 0.9, shut: true, open: 1, lean: -0.3 }), H({ flap: 0.4, fall: 0.3, shut: true }), H({ flap: -0.1, fall: 0.65, shut: true }), H({ flap: -0.35, fall: 0.9, shut: true }), H({ flap: -0.45, fall: 1, shut: true })],
};
function harpy(P: HarpyPose): Figure {
  const k = 3.05, cy = lerp((21 + P.bob) * k, 6.2 * k, P.fall), K = new Kit(P.fall * 1.35, cy, 0), f = P.fwd * k;
  const Z = (y: number): number => f + (y * P.lean - 0) * k, at = (x: number, y: number, z: number): Vec3 => [x * k, cy + y * k, Z(y) + z * k];
  // Schwanzfedern: langer Fächer
  const gT = K.G();
  for (let i = -3; i <= 3; i++) for (let j = 0; j <= 7; j++) { const u = j / 7; K.E(at(i * (0.5 + u * 0.95), -4 - u * 6.6 + Math.abs(i) * u * 0.7, -2 - u * 3.6), [0.95 * k, 0.8 * k, 0.6 * k], u > 0.8 ? 'gold' : u > 0.55 ? 'teal' : 'dark', gT); }
  // Schwingen statt Arme: Bug, Deckfedern, helle Binde, lange gefingerte Schwungfedern
  for (const sd of [-1, 1]) {
    const gW = K.G(), up = P.flap, fold = 1 - P.fall * 0.74, line = (s: number): Vec3 => [sd * (2.6 + s * 17.5 * fold * (1 - Math.abs(up) * 0.18)) * k, cy + (3.6 + up * 10.5 * fold * s ** 1.25 + Math.sin(s * Math.PI) * 2) * k, Z(3.6) + (Math.sin(Math.min(1, s * 1.6) * Math.PI) * 1.6 - s * s * 2 - 0.8) * k];
    K.chain(line(0), line(0.45), 1.35 * k, 1.1 * k, 'rust', gW);
    K.chain(line(0.45), line(0.85), 1.1 * k, 0.6 * k, 'rust', gW);
    for (let i = 0; i <= 15; i++) {
      const s = i / 15, p = line(s), hand = Math.max(0, (s - 0.6) / 0.4), len = lerp(7.2, 9.4, s) * k * (1 - hand * 0.2) * (0.45 + fold * 0.55);
      if (hand > 0.05 && i % 2) continue;
      for (let j = 0; j <= 9; j++) {
        const t = j / 9;
        K.E([p[0] + sd * hand * 5.2 * k * t, p[1] - len * 0.8 * t, p[2] - len * 0.55 * t], [(hand > 0.05 ? lerp(1.2, 0.5, t) : lerp(1.35, 1, t)) * k, 0.62 * k, 0.8 * k], t < 0.3 ? 'rust' : t < 0.46 ? 'cream' : t < 0.68 ? 'teal' : 'dark', gW);
      }
    }
    K.chain(at(sd * 2.4, 3.4, 0), line(0.12), 1.4 * k, 1.3 * k, 'rust', gW);
  }
  // Vogelbeine: Federhosen, schuppige Läufe, große Krallen
  for (const sd of [-1, 1]) {
    const g = K.G(), c = P.claws, hip = at(sd * 1.7, -3.8, 0), knee = at(sd * 2.2, lerp(-7, -5.4, c), lerp(-0.6, 3, c)), foot = at(sd * 2.2, lerp(-11, -7.2, c), lerp(-1.8, 6, c));
    K.chain(hip, knee, 2.1 * k, 1.2 * k, 'rust', g);
    K.chain(knee, foot, 0.62 * k, 0.55 * k, 'leg', K.G());
    for (const a of [-0.75, 0, 0.75, Math.PI]) { const gt = K.G(), b = a === Math.PI, tip: Vec3 = [foot[0] + Math.sin(a) * 1.9 * k, foot[1] - lerp(1.1, 0.4, c) * k, foot[2] + (b ? -1.2 : lerp(1, 2.1, c)) * k]; K.chain(foot, tip, 0.52 * k, 0.45 * k, 'leg', gt); K.chain(tip, [tip[0], tip[1] - 0.9 * k, tip[2] + (b ? -0.3 : 0.6) * k], 0.44 * k, 0.2 * k, 'claw', gt); }
  }
  // Rumpf: ganz im Federkleid, unten zottig, um den Hals ein heller Kragen
  const gB = K.G(), feather: MatSpec = (p) => (Math.sin((p[0] * 2) / k) * Math.sin((p[1] * 2.1) / k + 0.6) > 0.35 ? 'dark' : 'rust');
  K.E(at(0, -3, 0), [3.3 * k, 2.8 * k, 2.8 * k], feather, gB);
  K.E(at(0, -0.6, 0), [2.35 * k, 2.6 * k, 2.1 * k], feather, gB);
  K.E(at(0, 2.2, 0.1), [2.9 * k, 2.5 * k, 2.3 * k], feather, gB);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; K.chain(at(Math.sin(a) * 2.5, -4.2, Math.cos(a) * 2.1), at(Math.sin(a) * 3.3, -6.6 - (i % 2) * 0.8, Math.cos(a) * 2.8), 1.05 * k, 0.4 * k, i % 2 ? 'dark' : 'rust', gB); }
  const gK = K.G();
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; K.chain(at(Math.sin(a) * 1.5, 4.7, Math.cos(a) * 1.3), at(Math.sin(a) * 3, 2.9 - (i % 2) * 0.5, Math.cos(a) * 2.7), 0.95 * k, 0.42 * k, 'cream', gK); }
  // Kette aus Knöchelchen mit Türkis
  for (let i = -2; i <= 2; i++) K.S(at(i * 0.95, 2.5 + Math.abs(i) * 0.4, 3.05 - Math.abs(i) * 0.25), (i ? 0.42 : 0.68) * k, i ? 'claw' : 'teal', K.G());
  // Kopf: blasses, scharfes Gesicht mit goldenen Augen und Federmaske
  const hc = at(0, 8.4, 0.9), R = 4 * k, w = K.T(hc), a = P.fall * 1.35;
  const face = (p: Vec3): Vec3 => { const x = p[0] - w[0], y = p[1] - w[1]; return [(x * Math.cos(a) + y * Math.sin(a)) / k, (-x * Math.sin(a) + y * Math.cos(a)) / k, (p[2] - w[2]) / k]; };
  const local = (p: Vec3): Vec3 => { const q = face(p); return P.fall ? q : [(p[0] - w[0]) / k, (p[1] - w[1]) / k, (p[2] - w[2]) / k]; };
  K.E(hc, [R, R * 0.96, R * 0.97], (p) => {
    const [x, y, z] = local(p), q = Math.abs(x);
    if (z < 0.6) return 'skin';
    const ex = (q - 1.65) / 1.02, ey = (y + 0.35 - (q - 1.65) * 0.28) / (P.shut ? 0.24 : 0.98), e = ex * ex + ey * ey;
    if (P.shut) { if (e < 1) return 'line'; } else if (e < 1) return q > 1.42 && q < 1.86 && Math.abs(ey) < 0.85 ? 'line' : ey > 0.62 ? 'line' : 'gold';
    if (y > 0.7 + (q - 1.6) * 0.42 && y < 1.32 + (q - 1.6) * 0.5 && q > 0.65) return 'line';
    // Bemalung: ein türkiser Strich unter jedem Auge
    if (Math.abs(q - 2.35) < 0.24 && y < -1.4 && y > -2.5) return 'teal';
    if (P.open > 0.3 ? Math.hypot(x / 0.95, (y + 2.25) / (0.4 + P.open * 0.5)) < 1 : Math.abs(y + 2.15 + q * -0.16) < 0.17 && q < 0.95) return 'mouth';
    return 'skin';
  }, K.G());
  // Gefieder statt Haar: Kappe, lange Strähnen nach hinten, Kamm aus hohen Federn
  const gHair = K.G(), gCrest = K.G();
  K.E([hc[0], hc[1] + 0.45 * k, hc[2] - 0.55 * k], [R * 1.14, R * 1.08, R * 1.06], (p) => (Math.sin((p[0] * 2.4) / k + p[1] / k) > 0.45 ? 'dark' : 'rust'), gHair, { clip: (p) => { const [x, y, z] = local(p); return z > 0.5 && y < 2 - Math.abs(Math.abs(x) - 1.1) * 0.75; } });
  for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) K.chain([hc[0] + sd * (3.6 - i * 0.5) * k, hc[1] + (0.6 - i * 0.3) * k, hc[2] - (0.2 + i * 1.1) * k], [hc[0] + sd * (6.3 - i * 0.9) * k, hc[1] - (3 + i * 1.1) * k, hc[2] - (1.8 + i * 1.2) * k], 1.15 * k, 0.36 * k, i % 2 ? 'dark' : 'rust', gHair);
  for (let i = -2; i <= 2; i++) {
    const h = 5.4 - Math.abs(i) * 1.1, b: Vec3 = [hc[0] + i * 1.15 * k, hc[1] + (3.6 - Math.abs(i) * 0.4) * k, hc[2] - 0.2 * k], t: Vec3 = [hc[0] + i * 2.4 * k, hc[1] + (3.6 + h) * k, hc[2] - 3 * k];
    K.chain(b, t, 1 * k, 0.45 * k, (p) => { const u = (p[1] - w[1]) / k; return P.fall < 0.1 && u > 2.6 + h ? 'gold' : u > 1.8 + h * 0.75 && P.fall < 0.1 ? 'teal' : 'rust'; }, gCrest);
  }
  return {
    prims: K.prims, eyes: [], anchor: 0, weaponG: new Set(), eyeStyle: 'none', fx: P.star ? { star: K.T(at(0, -7, 11)) } : {},
    mats: { rust: mat([10, 58, 42]), dark: mat([2, 44, 23]), cream: mat([36, 56, 82]), teal: mat([178, 52, 42]), gold: mat([42, 88, 58], { shine: true }), skin: mat([26, 48, 80]), line: mat([350, 40, 12]), mouth: mat([352, 60, 28]), leg: mat([36, 62, 48]), claw: mat([36, 26, 78]) },
  };
}

// ---------------------------------------------------------------- Einträge

const LIZ_MS: Record<MonsterAnim, number[]> = { idle: [420, 160, 420, 260, 700, 260], move: [90, 90, 90, 90, 90, 90], attack: [180, 220, 70, 320], hurt: [130, 180], die: [130, 130, 130, 260, 640] };
const BONE_MS: Record<MonsterAnim, number[]> = { idle: [380, 300, 420, 110, 110, 160], move: [110, 110, 110, 110, 110, 110], attack: [170, 240, 60, 320], hurt: [120, 180], die: [160, 120, 120, 320, 640] };
const HARPY_MS: Record<MonsterAnim, number[]> = { idle: [130, 90, 100, 130, 130, 120], move: [110, 80, 90, 110, 110, 100], attack: [260, 360, 80, 420], hurt: [140, 200], die: [200, 160, 180, 300, 800] };
const pose = <X>(p: Record<MonsterAnim, X[]>, a: MonsterAnim, f: number): X => p[a][Math.min(f, p[a].length - 1)];

export const CANYON_MONSTERS: Record<string, MonsterDef> = {
  geroellechse: { ms: LIZ_MS, build: (a, f) => lizard('geroellechse', pose(LIZ, a, f)), shadow: 0.95, size: { w: 144, h: 100, originX: 72 } },
  kluftwaran: { ms: LIZ_MS, build: (a, f) => lizard('kluftwaran', pose(LIZ, a, f)), shadow: 1.25, size: { w: 190, h: 130, originX: 95 } },
  klapperbein: { ms: BONE_MS, build: (a, f) => skeleton(pose(BONES, a, f), false), shadow: 0.7, size: { w: 128, h: 110, originX: 64 } },
  knochenschuetze: { ms: BONE_MS, build: (a, f) => skeleton(pose(BONES, a, f), true), shadow: 0.7, size: { w: 128, h: 120, originX: 64 } },
  schluchtharpyie: { ms: HARPY_MS, build: (a, f) => harpy(pose(HARPY, a, f)), shadow: 1.7, size: { w: 270, h: 210, originX: 135 } },
};
