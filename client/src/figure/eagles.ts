// Adler: die Familie des Hochlands. Jungadler, Felsadler, Seeadler und als Familienboss der
// Sturmkönig, der am Möwenkap horstet. Gleiche Bauweise wie die anderen Gegner: Kugeln und
// Ellipsoide, in fünf Richtungen in Pixel gerendert. y nach oben (Boden bei 0), z nach vorn.
// Kennzeichen der Familie: breite Schwingen mit gefingerten Spitzen, Hakenschnabel, strenge Brauen,
// Hosen aus Federn über gelben Fängen, die beim Sturzflug nach vorn schnellen.

import type { MonsterAnim, MonsterDef } from './monsters.js';
import { type Figure, type MatSpec, type Material, type Prim, type Vec3, lerp, ramp } from './render.js';

type HSL = [number, number, number];
const mat = (c: HSL, x: Partial<Material> = {}): Material => ({ r: ramp(c[0], c[1], c[2]), ...x });

export type EagleId = 'jungadler' | 'felsadler' | 'seeadler' | 'sturmkoenig';

interface Pose {
  /** Flügelschlag: −1 ganz unten, 1 ganz oben */
  flap: number;
  bob: number;
  fwd: number;
  /** Fänge nach vorn gestreckt 0–1 (Sturzflug) */
  claws: number;
  /** Körper aufgerichtet (1) oder vornüber im Sturz (−1) */
  pitch: number;
  open: number;
  fall: number;
  eyes: 'big' | 'shut' | 'none';
  star?: boolean;
}
const Q = (o: Partial<Pose> = {}): Pose => ({ flap: 0, bob: 0, fwd: 0, claws: 0, pitch: 0, open: 0, fall: 0, eyes: 'big', ...o });
// ruhiger, kräftiger Schlag: schnell hinunter, langsam hinauf, kurz gleiten
const FLAP = [0.9, 0.2, -0.65, -0.8, -0.2, 0.45];
const POSES: Record<MonsterAnim, Pose[]> = {
  idle: FLAP.map((fl, i) => Q({ flap: fl * 0.8, bob: Math.sin((i / 6) * Math.PI * 2) * 1.1, pitch: 0.25 })),
  move: FLAP.map((fl, i) => Q({ flap: fl, bob: Math.sin((i / 6) * Math.PI * 2) * 0.7, fwd: 0.5, pitch: -0.25 })),
  attack: [Q({ flap: 0.9, bob: 2, pitch: 0.4 }), Q({ flap: 1, bob: 3.5, pitch: 0.7, open: 1, claws: 0.4 }), Q({ flap: 0.5, bob: -3, fwd: 3.5, pitch: 0.5, claws: 1, open: 1 }), Q({ flap: -0.3, bob: -4, fwd: 4, pitch: 0.4, claws: 1, star: true })],
  hurt: [Q({ flap: 0.8, eyes: 'shut', fwd: -2, bob: 1, pitch: 0.5 }), Q({ flap: 0, eyes: 'shut', fwd: -0.5, pitch: 0.3 })],
  die: [Q({ flap: 0.9, eyes: 'shut' }), Q({ flap: 0.3, fall: 0.3, eyes: 'shut' }), Q({ flap: -0.2, fall: 0.6, eyes: 'shut' }), Q({ flap: -0.6, fall: 0.85, eyes: 'none' }), Q({ flap: -0.7, fall: 1, eyes: 'none' })],
};

interface EagleLook {
  k: number;
  body: HSL;
  bodyDark: HSL;
  chest: HSL;
  head: HSL;
  wing: HSL;
  flight: HSL;
  tail: HSL;
  hover: number;
  /** Spannweite */
  span: number;
  /** Jungvogel: Flaum, großer Kopf, kurzer Schwanz */
  chick?: boolean;
  /** Sturmkönig: Federkrone, helle Schwingenbinde, leuchtende Augen */
  king?: boolean;
}

const LOOKS: Record<EagleId, EagleLook> = {
  // noch flaumig und tapsig, sandbraun mit hellen Flecken
  jungadler: { k: 1.7, body: [32, 34, 52], bodyDark: [28, 34, 38], chest: [40, 40, 74], head: [36, 38, 62], wing: [30, 34, 46], flight: [26, 30, 28], tail: [36, 30, 66], hover: 25, span: 15, chick: true },
  // dunkelbraun mit goldenem Nacken
  felsadler: { k: 2.05, body: [24, 40, 30], bodyDark: [22, 40, 20], chest: [26, 38, 36], head: [38, 62, 50], wing: [24, 38, 28], flight: [22, 30, 15], tail: [24, 28, 24], hover: 27, span: 20 },
  // graubraun mit weißem Kopf und weißem Schwanz
  seeadler: { k: 2.25, body: [28, 16, 32], bodyDark: [28, 18, 22], chest: [30, 16, 40], head: [44, 20, 90], wing: [26, 14, 30], flight: [240, 6, 17], tail: [44, 14, 92], hover: 28, span: 21 },
  // Familienboss: sturmblau, silberne Brust, Federkrone, Blitz in den Augen
  sturmkoenig: { k: 3.3, body: [218, 30, 34], bodyDark: [222, 34, 22], chest: [206, 18, 74], head: [206, 16, 86], wing: [216, 30, 34], flight: [226, 34, 18], tail: [206, 18, 80], hover: 30, span: 21, king: true },
};

const EAGLE_MATS = (L: EagleLook): Record<string, Material> => ({
  body: mat(L.body),
  bodyDark: mat(L.bodyDark),
  chest: mat(L.chest),
  head: mat(L.head),
  brow: mat([L.head[0], L.head[1], Math.max(14, L.head[2] - 26)]),
  wing: mat(L.wing),
  wingLight: mat(L.king ? [196, 40, 72] : [L.wing[0], L.wing[1], Math.min(80, L.wing[2] + 14)]),
  flight: mat(L.flight),
  tail: mat(L.tail),
  tailBand: mat(L.king ? [218, 30, 40] : L.flight),
  beak: mat([42, 88, 56], { shine: true }),
  beakTip: mat([30, 30, 26]),
  mouth: mat([356, 50, 36]),
  leg: mat([44, 80, 54]),
  claw: mat([30, 14, 18]),
  crest: mat([48, 80, 62]),
  eye: L.king ? mat([190, 95, 66]) : mat([30, 40, 8]),
});

function eagle(id: EagleId, P: Pose): Figure {
  const L = LOOKS[id], k = L.k;
  const cy = (L.hover + P.bob) * k * (1 - P.fall * 0.86) + P.fall * 4 * k;
  const f = P.fwd * k;
  const fallA = P.fall * 1.3;
  const prims: Prim[] = [];
  let gid = 0;
  const G = (): number => ++gid;
  /** Beim Umfallen zur Seite kippen, um die Körpermitte */
  const T = (p: Vec3): Vec3 => {
    if (!fallA) return p;
    return [p[0] * Math.cos(fallA) + (p[1] - cy) * Math.sin(fallA), -p[0] * Math.sin(fallA) + (p[1] - cy) * Math.cos(fallA) + cy, p[2]];
  };
  const S = (c: Vec3, r: number, m: MatSpec, g: number): void => void prims.push({ t: 's', c: T(c), r, m, g });
  const E = (c: Vec3, R: Vec3, m: MatSpec, g: number, roll = 0): void => void prims.push({ t: 'e', c: T(c), R, m, g, roll: roll + fallA });
  const chain = (a: Vec3, b: Vec3, r1: number, r2: number, m: MatSpec, g: number): void => {
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (Math.min(r1, r2) * 0.6)));
    for (let i = 0; i <= n; i++) S([lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n), lerp(a[2], b[2], i / n)], lerp(r1, r2, i / n), m, g);
  };

  // Rumpf: von der Brust (vorn oben) zum Bürzel (hinten unten); pitch richtet ihn auf
  const tilt = 0.55 + P.pitch * 0.45;
  const chestAt: Vec3 = [0, cy + 1.6 * k * tilt, f + 1.8 * k];
  const rump: Vec3 = [0, cy - 2.6 * k * tilt, f - 3.6 * k];
  const gB = G();
  const speck = (p: Vec3): boolean => Math.sin((p[0] * 2.3) / k) * Math.sin((p[1] * 1.9) / k + p[2] / k) > 0.45;
  const bodyMat: MatSpec = (p) => (p[2] > f + 1.0 * k && p[1] < cy + 2.6 * k ? (speck(p) ? 'body' : 'chest') : speck(p) ? 'bodyDark' : 'body');
  const fat = L.chick ? 1.12 : 1;
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const r = lerp(3.9, 2.2, t) * k * fat;
    E([0, lerp(chestAt[1], rump[1], t), lerp(chestAt[2], rump[2], t)], [r, r * 1.05, r], bodyMat, gB);
  }

  // Schwanz: Fächer aus fünf Federn, mit dunkler Endbinde
  const gT = G();
  const tl = (L.chick ? 4.2 : 6.6) * k;
  for (let i = -2; i <= 2; i++) {
    for (let j = 1; j <= 5; j++) {
      const t = j / 5;
      E([i * 1.15 * k * (0.5 + t * 0.75), rump[1] - t * tl * 0.42 * tilt, rump[2] - t * tl * 0.85], [1.05 * k, 0.55 * k, 1.3 * k], !L.chick && t > 0.85 && id !== 'seeadler' ? 'tailBand' : 'tail', gT);
    }
  }

  // Schwingen: Armlinie mit Bug, dahinter Deckfedern und lange Schwungfedern, außen gefingert
  const gW = G();
  const up = P.flap;
  for (const sd of [-1, 1]) {
    const line = (s: number): Vec3 => {
      // s: 0 Schulter, 1 Spitze; der Bug (0,4) steht vor, die Spitze hängt etwas zurück
      const x = 2.8 * k + s * L.span * k * (1 - Math.abs(up) * 0.16);
      const y = chestAt[1] + 1.2 * k + (up * 9.5 * Math.pow(s, 1.25) + Math.sin(s * Math.PI) * 1.4) * k;
      const z = f + 1.2 * k + (Math.sin(Math.min(1, s * 1.6) * Math.PI) * 1.8 - s * s * 2.4) * k;
      return [sd * x, y, z];
    };
    chain(line(0), line(0.45), 1.35 * k, 1.05 * k, 'wing', gW);
    chain(line(0.45), line(0.82), 1.05 * k, 0.6 * k, 'wing', gW);
    const n = 13;
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      const p = line(s);
      // Tiefe der Schwinge: innen breit, zur Hand hin gleich, die Handfedern spreizen sich nach außen
      const hand = Math.max(0, (s - 0.62) / 0.38);
      const len = lerp(6.6, 7.6, s) * k * (L.chick ? 0.82 : 1) * (1 - hand * 0.18);
      const out = hand * 4.6 * k;
      // zwischen den Fingern der Hand bleibt Luft
      const finger = hand > 0.05;
      if (finger && i % 2 === 0) continue;
      const m = 7;
      for (let j = 0; j <= m; j++) {
        const t = j / m;
        const c: Vec3 = [p[0] + sd * out * t, p[1] - len * 0.68 * t, p[2] - len * 0.76 * t];
        const w = (finger ? lerp(1.2, 0.55, t) : lerp(1.45, 1.05, t)) * k;
        const mt = t < 0.32 ? 'wing' : t < 0.5 ? 'wingLight' : 'flight';
        E(c, [w, 0.55 * k, 0.95 * k], mt, gW);
      }
    }
  }

  // Beine: Federhosen, gelbe Läufe, dunkle Krallen
  const gF = G();
  for (const sd of [-1, 1]) {
    const hip: Vec3 = [sd * 1.7 * k, cy - 2.2 * k, f - 0.6 * k];
    const c = P.claws;
    const knee: Vec3 = [sd * 1.9 * k, cy - lerp(4.4, 3.6, c) * k, f + lerp(-1.2, 2.2, c) * k];
    const foot: Vec3 = [sd * 1.9 * k, cy - lerp(6.0, 4.8, c) * k, f + lerp(-1.6, 5.2, c) * k];
    chain(hip, knee, 1.5 * k, 0.95 * k, 'bodyDark', gF);
    chain(knee, foot, 0.55 * k, 0.5 * k, 'leg', gF);
    for (const a of [-0.7, 0, 0.7]) {
      const tip: Vec3 = [foot[0] + Math.sin(a) * 1.5 * k, foot[1] - lerp(1.0, 0.3, c) * k, foot[2] + lerp(0.6, 1.5, c) * k];
      chain(foot, tip, 0.42 * k, 0.36 * k, 'leg', gF);
      S([tip[0], tip[1] - 0.4 * k, tip[2] + 0.25 * k], 0.38 * k, 'claw', gF);
    }
  }

  // Hals und Kopf mit Brauen und Hakenschnabel
  const gH = G();
  const hr = (L.chick ? 3.0 : 2.55) * k;
  const hy = chestAt[1] + (4.3 + P.pitch * 0.7) * k, hz = chestAt[2] + (2.0 - P.pitch * 0.6) * k;
  chain([0, chestAt[1] + 1.6 * k, chestAt[2] + 0.4 * k], [0, hy - 0.6 * k, hz - 0.5 * k], 2.7 * k, 2.2 * k, 'head', gH);
  E([0, hy, hz], [hr, hr * 0.94, hr * 1.05], 'head', gH);
  for (const sd of [-1, 1]) E([sd * 1.35 * k, hy + 1.35 * k, hz + 1.6 * k], [1.15 * k, 0.45 * k, 1.0 * k], 'brow', gH, sd * 0.35);
  const gS = G();
  const bz = hz + hr * 0.95;
  E([0, hy - 0.3 * k, bz + 0.5 * k], [0.95 * k, 0.95 * k, 1.5 * k], 'beak', gS);
  S([0, hy - 0.65 * k, bz + 1.8 * k], 0.68 * k, 'beak', gS);
  S([0, hy - 1.4 * k, bz + 2.0 * k], 0.45 * k, 'beakTip', gS);
  if (P.open) E([0, hy - 1.7 * k, bz + 0.5 * k], [0.7 * k, 0.55 * k, 1.0 * k], 'mouth', gS);
  if (L.king) {
    // Federkrone: goldene Spitzen, die nach hinten wehen
    const gC = G();
    for (let i = -2; i <= 2; i++) chain([i * 0.95 * k, hy + 1.9 * k, hz - 0.3 * k], [i * 1.6 * k, hy + (4.9 - Math.abs(i) * 0.7) * k, hz - 2.3 * k], 0.6 * k, 0.32 * k, 'crest', gC);
  } else if (L.chick) {
    // abstehender Flaum
    for (let i = -1; i <= 1; i++) chain([i * 0.6 * k, hy + 2.5 * k, hz - 0.4 * k], [i * 1.2 * k, hy + 3.7 * k, hz - 0.9 * k], 0.45 * k, 0.32 * k, 'chest', gH);
  } else {
    // Nackenfedern
    for (let i = -1; i <= 1; i++) chain([i * 1.1 * k, hy + 0.6 * k, hz - 1.9 * k], [i * 1.3 * k, hy - 1.6 * k, hz - 3.2 * k], 0.8 * k, 0.45 * k, 'head', gH);
  }

  const fc = T([0, hy, hz]);
  const show = P.eyes !== 'none';
  return {
    prims,
    eyes: show ? [-1, 1].map((sd) => ({ p: T([sd * 1.4 * k, hy + 0.35 * k, hz + 2.1 * k]), c: fc })) : [],
    mats: EAGLE_MATS(L),
    anchor: 0,
    weaponG: new Set(),
    fx: P.star ? { star: T([0, cy - 3 * k, f + 8 * k]) } : {},
    eyeStyle: show ? P.eyes : 'none',
    eyeMat: 'head',
    eyeScale: L.king ? 2 : undefined,
  };
}

export interface EagleKind {
  name: string;
  level: number;
  shadow: number;
  boss?: boolean;
}
export const EAGLE_KINDS: Record<EagleId, EagleKind> = {
  jungadler: { name: 'Jungadler', level: 9, shadow: 0.6 },
  felsadler: { name: 'Felsadler', level: 13, shadow: 0.85 },
  seeadler: { name: 'Seeadler', level: 17, shadow: 0.95 },
  sturmkoenig: { name: 'Der Sturmkönig', level: 27, shadow: 1.8, boss: true },
};
export const EAGLE_SIZE = { w: 136, h: 120, originX: 68 };
export const EAGLE_BOSS_SIZE = { w: 230, h: 210, originX: 115 };

const EAGLE_MS: Record<MonsterAnim, number[]> = {
  idle: [130, 90, 90, 150, 120, 120],
  move: [110, 75, 75, 130, 100, 100],
  attack: [150, 180, 90, 300],
  hurt: [120, 180],
  die: [120, 140, 160, 200, 700],
};
const slower = (ms: Record<MonsterAnim, number[]>, f: number): Record<MonsterAnim, number[]> =>
  Object.fromEntries(Object.entries(ms).map(([a, v]) => [a, v.map((x) => Math.round(x * f))])) as Record<MonsterAnim, number[]>;

export const EAGLE_MONSTERS: Record<string, MonsterDef> = Object.fromEntries(
  (Object.keys(EAGLE_KINDS) as EagleId[]).map((id) => [
    id,
    {
      ms: EAGLE_KINDS[id].boss ? slower(EAGLE_MS, 1.45) : EAGLE_MS,
      build: (a: MonsterAnim, f: number) => eagle(id, POSES[a][Math.min(f, POSES[a].length - 1)]),
      shadow: EAGLE_KINDS[id].shadow,
      size: EAGLE_KINDS[id].boss ? EAGLE_BOSS_SIZE : EAGLE_SIZE,
    },
  ]),
);
