// Wüstenwölfe: Dünenschakal, Wüstenwolf, Glutwolf und als Familienboss Fahlmähne, der Leitwolf.
// Gleiche Bauweise wie die anderen Gegner: Kugeln und Ellipsoide, in fünf Richtungen in Pixel
// gerendert. y nach oben (Boden bei 0), z nach vorn.
// Kennzeichen der Familie: tiefe Brust und schmale Lende, hohe Läufe, Halskrause, spitze Ohren,
// lange Schnauze und buschige Rute; sie ducken sich, bevor sie springen.

import type { MonsterAnim, MonsterDef } from './monsters.js';
import { Kit } from './rats.js';
import { type Figure, type MatSpec, type Material, type Vec3, lerp, ramp } from './render.js';

type HSL = [number, number, number];
const mat = (c: HSL, x: Partial<Material> = {}): Material => ({ r: ramp(c[0], c[1], c[2]), ...x });

export type WolfId = 'duenenschakal' | 'wuestenwolf' | 'glutwolf' | 'fahlmaehne';

interface Pose {
  sy: number;
  lift: number;
  fwd: number;
  /** Laufphase 0–1; −1 = steht */
  run: number;
  /** Kopf: −1 geduckt, 0 normal, 1 hoch */
  head: number;
  jaw: number;
  /** Sprung: Vorderläufe nach vorn, Hinterläufe gestreckt */
  leap: number;
  fall: number;
  eyes: 'big' | 'shut' | 'none';
  star?: boolean;
  sway: number;
}
const Q = (o: Partial<Pose> = {}): Pose => ({ sy: 1, lift: 0, fwd: 0, run: -1, head: 0, jaw: 0, leap: 0, fall: 0, eyes: 'big', sway: 0, ...o });
const POSES: Record<MonsterAnim, Pose[]> = {
  idle: [Q(), Q({ sway: 0.6, sy: 1.02 }), Q({ sway: 1, head: 0.5, sy: 1.02 }), Q({ sway: 0.4 })],
  move: [0, 1, 2, 3, 4, 5].map((s) => Q({ run: s / 6, lift: 0.4 + Math.sin((s / 6) * Math.PI * 4) * 0.7, head: -0.25 + Math.sin((s / 6) * Math.PI * 2) * 0.12, sway: Math.sin((s / 6) * Math.PI * 2) })),
  attack: [Q({ sy: 0.86, fwd: -1.5, head: -0.8, jaw: 0.4 }), Q({ sy: 0.78, fwd: -2.4, head: -1, jaw: 0.6 }), Q({ fwd: 4.5, lift: 4, leap: 1, head: 0.3, jaw: 1 }), Q({ fwd: 5, lift: 0.8, leap: 0.4, head: -0.3, jaw: 1, star: true })],
  hurt: [Q({ eyes: 'shut', sy: 0.9, fwd: -2, head: -0.6, sway: 1.4 }), Q({ eyes: 'shut', fwd: -0.6, sway: -0.6 })],
  die: [Q({ eyes: 'shut', sy: 0.88, head: -0.6 }), Q({ fall: 0.3, eyes: 'shut', head: -0.4 }), Q({ fall: 0.65, eyes: 'shut' }), Q({ fall: 0.92, eyes: 'none' }), Q({ fall: 1, eyes: 'none' })],
};

interface WolfLook {
  k: number;
  fur: HSL;
  back: HSL;
  belly: HSL;
  ruff: HSL;
  sock: HSL;
  /** schlank mit großen Ohren (Schakal) */
  lean?: boolean;
  /** Glutadern im Fell */
  ember?: boolean;
  /** Leitwolf: Mähne, Narbe, Knochenkette */
  alpha?: boolean;
}

const LOOKS: Record<WolfId, WolfLook> = {
  // klein und sandfarben, dunkler Sattel, riesige Ohren
  duenenschakal: { k: 1.85, fur: [34, 48, 56], back: [26, 26, 30], belly: [40, 44, 78], ruff: [36, 46, 64], sock: [38, 44, 74], lean: true },
  // rotbraun mit dunklem Rückenstreif
  wuestenwolf: { k: 2.15, fur: [28, 42, 44], back: [22, 36, 26], belly: [38, 42, 72], ruff: [32, 44, 56], sock: [22, 34, 26] },
  // fast schwarz, durchzogen von glimmenden Adern
  glutwolf: { k: 2.35, fur: [16, 18, 19], back: [12, 20, 12], belly: [20, 22, 28], ruff: [14, 22, 24], sock: [18, 80, 40], ember: true },
  // Familienboss: fahl wie Knochen, mit wehender Mähne
  fahlmaehne: { k: 3.5, fur: [38, 24, 70], back: [32, 22, 50], belly: [42, 26, 86], ruff: [42, 30, 88], sock: [28, 26, 34], alpha: true },
};

const WOLF_MATS = (L: WolfLook): Record<string, Material> => ({
  fur: mat(L.fur),
  back: mat(L.back),
  belly: mat(L.belly),
  ruff: mat(L.ruff),
  ruffDark: mat([L.ruff[0], L.ruff[1], Math.max(12, L.ruff[2] - 16)]),
  sock: mat(L.sock),
  nose: mat([20, 14, 14], { shine: true }),
  mouth: mat([356, 52, 34]),
  tongue: mat([354, 56, 58]),
  tooth: mat([48, 40, 90]),
  earIn: mat([16, 36, 56]),
  claw: mat([30, 14, 20]),
  ember: mat([22, 98, 54], { shine: true }),
  emberHi: mat([44, 100, 66], { shine: true }),
  bone: mat([44, 34, 84], { edge: true }),
  cord: mat([18, 44, 26]),
  scar: mat([356, 36, 50]),
  eye: L.ember ? mat([40, 100, 62]) : L.alpha ? mat([190, 90, 60]) : mat([36, 80, 20]),
});

function wolf(id: WolfId, P: Pose): Figure {
  const L = LOOKS[id], k = L.k;
  const K = new Kit(P.fall * 1.5, 0, 0, 0, P.fall * 3.4 * k);
  const thin = L.lean ? 0.84 : 1;
  const leg = (L.lean ? 9.4 : 8.8) * k;
  const by = leg * P.sy + 2.6 * k + P.lift * k, f = P.fwd * k;
  // im Sprung zeigt der Körper nach oben, geduckt senkt sich die Brust
  const pitch = P.leap * 2.6 * k + Math.min(0, P.head) * 1.2 * k;
  const vein = (p: Vec3): number => Math.sin((p[2] * 0.9) / k + Math.sin((p[1] * 1.1) / k) * 1.6) * Math.cos((p[1] * 0.7) / k + p[0] / k);
  const fur = (cy: number, r: number): MatSpec => (p) => {
    const h = (p[1] - cy) / r;
    if (L.ember) {
      const v = Math.abs(vein(p));
      if (v < 0.045) return 'emberHi';
      if (v < 0.11) return 'ember';
    }
    if (h < -0.42) return 'belly';
    // Sattel mit ausgefranstem Rand
    if (h > 0.34 + Math.sin((p[2] * 2.1) / k) * 0.14) return 'back';
    return 'fur';
  };

  // Rumpf: tiefe Brust, schmale Lende, kräftige Kruppe
  const gB = K.G();
  const chest: Vec3 = [0, by + pitch, f + 4.6 * k], hipC: Vec3 = [0, by + 0.5 * k - pitch * 0.4, f - 6.2 * k];
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    const c: Vec3 = [0, lerp(chest[1], hipC[1], t) + Math.sin(t * Math.PI) * 0.7 * k, lerp(chest[2], hipC[2], t)];
    const waist = 1 - Math.sin(Math.min(1, t * 1.25) * Math.PI) * 0.2;
    const ry = lerp(4.5, 3.6, t) * k * waist * thin, rx = lerp(3.7, 3.3, t) * k * waist * thin;
    K.E(c, [rx, ry, 2.7 * k], fur(c[1], ry), gB);
  }
  // Brustfell
  K.E([0, chest[1] - 0.8 * k, chest[2] + 1.6 * k], [3.0 * k * thin, 3.6 * k * thin, 2.6 * k], 'ruff', gB);

  // Läufe: Galopp – hinten und vorn um eine halbe Phase versetzt
  for (const [sd, front] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) {
    const gF = K.G();
    const root: Vec3 = front > 0 ? [sd * 2.3 * k * thin, chest[1] - 1.4 * k, chest[2] + 0.2 * k] : [sd * 2.2 * k * thin, hipC[1] - 0.2 * k, hipC[2]];
    let fz = 0, fy = 0;
    if (P.run >= 0) {
      const ph = (P.run + (front > 0 ? 0.5 : 0) + (sd > 0 ? 0.12 : 0)) * Math.PI * 2;
      fz = Math.cos(ph) * 5.2 * k;
      fy = Math.max(0, Math.sin(ph)) * 3.2 * k;
    }
    if (P.leap) {
      fz = lerp(fz, front > 0 ? 6.5 * k : -5.5 * k, P.leap);
      fy = lerp(fy, front > 0 ? by - 2.5 * k : 1.2 * k, P.leap);
    }
    const foot: Vec3 = [sd * 2.4 * k * thin, 0.9 * k + fy, root[2] + fz + (front > 0 ? 0.4 : -0.6) * k];
    if (front > 0) {
      const elbow: Vec3 = [root[0] * 1.05, lerp(root[1], foot[1], 0.42), lerp(root[2], foot[2], 0.38) - 1.0 * k];
      K.chain(root, elbow, 2.0 * k * thin, 1.25 * k * thin, 'fur', gF);
      K.chain(elbow, foot, 1.15 * k * thin, 0.85 * k * thin, (p) => (p[1] < 3.6 * k + fy ? 'sock' : 'fur'), gF);
    } else {
      const knee: Vec3 = [root[0] * 1.1, lerp(root[1], foot[1], 0.4), lerp(root[2], foot[2], 0.4) + 1.6 * k];
      const hock: Vec3 = [root[0] * 1.08, lerp(root[1], foot[1], 0.7), lerp(root[2], foot[2], 0.75) - 1.7 * k];
      K.E([root[0], root[1] - 0.6 * k, root[2] + 0.3 * k], [1.7 * k * thin, 3.0 * k * thin, 2.7 * k * thin], 'fur', gF);
      K.chain(root, knee, 1.9 * k * thin, 1.35 * k * thin, 'fur', gF);
      K.chain(knee, hock, 1.25 * k * thin, 0.85 * k * thin, 'fur', gF);
      K.chain(hock, foot, 0.85 * k * thin, 0.8 * k * thin, 'sock', gF);
    }
    K.E([foot[0], foot[1] - 0.2 * k, foot[2] + 0.7 * k], [1.15 * k, 0.75 * k, 1.6 * k], 'sock', gF);
    for (const c of [-0.5, 0.5]) K.S([foot[0] + c * k, foot[1] - 0.4 * k, foot[2] + 2.1 * k], 0.35 * k, 'claw', gF);
  }

  // Hals und Halskrause
  const gN = K.G();
  const hy = chest[1] + (5.6 + P.head * 3.2) * k, hz = chest[2] + (5.2 - Math.max(0, P.head) * 1.0) * k;
  const tuft: MatSpec = (p) => (Math.sin((p[0] * 2.4) / k + (p[1] * 1.7) / k) > 0.35 ? 'ruffDark' : 'ruff');
  K.chain([0, chest[1] + 1.4 * k, chest[2] + 0.8 * k], [0, hy - 0.4 * k, hz - 1.6 * k], 3.3 * k * thin, 2.6 * k * thin, tuft, gN);
  const mane = L.alpha ? 14 : 8;
  for (let i = 0; i < mane; i++) {
    const a = (i / mane) * Math.PI * 2 + 0.2, r = (L.alpha ? 3.5 : 2.7) * k * thin, len = (L.alpha ? 4.2 : 2.0) * k;
    const base: Vec3 = [Math.cos(a) * r, chest[1] + 3.0 * k + Math.sin(a) * r, chest[2] + 2.4 * k];
    K.chain(base, [base[0] * 1.3, base[1] + Math.sin(a) * 0.8 * k - 0.8 * k, base[2] - len], 1.15 * k, 0.5 * k, i % 2 ? 'ruff' : 'ruffDark', gN);
  }

  // Kopf: keilförmig, lange Schnauze, Unterkiefer klappt auf
  const gH = K.G();
  const hr = 2.9 * k * (L.lean ? 0.9 : 1);
  const headMat: MatSpec = (p) => (p[1] < hy - 0.7 * k ? 'belly' : p[1] > hy + 1.5 * k && Math.abs(p[0]) < 1.3 * k ? 'back' : L.alpha && Math.abs(p[0] - 1.5 * k) < 0.3 * k && p[2] > hz && Math.abs(p[1] - hy - 0.4 * k) > 0.95 * k ? 'scar' : 'fur');
  K.E([0, hy, hz], [hr, hr * 0.92, hr * 1.05], headMat, gH);
  for (const sd of [-1, 1]) K.E([sd * 2.2 * k, hy - 0.9 * k, hz - 0.2 * k], [1.2 * k, 1.5 * k, 1.6 * k], 'belly', gH);
  const sz = hz + hr * 0.75, sy = hy - 0.7 * k;
  K.chain([0, sy + 0.1 * k, sz], [0, sy - 0.3 * k, sz + 4.0 * k], 1.65 * k * thin, 1.05 * k * thin, (p) => (p[1] > sy + 0.5 * k ? 'fur' : 'belly'), gH);
  K.S([0, sy + 0.25 * k, sz + 5.0 * k], 0.75 * k, 'nose', gH);
  const drop = P.jaw * 1.9 * k;
  if (P.jaw > 0.2) {
    K.chain([0, sy - 1.2 * k, sz + 0.4 * k], [0, sy - 1.2 * k - drop * 0.6, sz + 3.2 * k], 1.0 * k, 0.75 * k, 'mouth', gH);
    K.E([0, sy - 1.2 * k - drop * 0.5, sz + 3.2 * k], [0.7 * k, 0.35 * k, 1.5 * k], 'tongue', gH);
    for (const sd of [-1, 1]) {
      K.chain([sd * 0.75 * k, sy - 1.0 * k, sz + 4.0 * k], [sd * 0.75 * k, sy - 2.0 * k, sz + 4.1 * k], 0.38 * k, 0.24 * k, 'tooth', gH);
      K.S([sd * 0.7 * k, sy - 1.0 * k - drop * 0.6, sz + 3.5 * k], 0.3 * k, 'tooth', gH);
    }
  }
  K.chain([0, sy - 1.6 * k - drop * 0.35, sz + 0.2 * k], [0, sy - 1.5 * k - drop, sz + 3.2 * k], 0.95 * k, 0.65 * k, 'belly', gH);

  // Ohren: spitz, beim Zucken und Ducken angelegt
  const gE = K.G();
  const earH = (L.lean ? 4.8 : 3.3) * k, back = P.head < -0.4 || P.eyes === 'shut' ? 1.8 * k : 0;
  for (const sd of [-1, 1]) {
    const e0: Vec3 = [sd * 1.75 * k, hy + 1.8 * k, hz - 0.6 * k], e1: Vec3 = [sd * (L.lean ? 3.0 : 2.4) * k, hy + 1.8 * k + earH - back * 0.8, hz - 1.0 * k - back];
    K.chain(e0, e1, (L.lean ? 1.55 : 1.4) * k, 0.4 * k, 'back', gE);
    K.chain([e0[0], e0[1] + 0.4 * k, e0[2] + 0.75 * k], [lerp(e0[0], e1[0], 0.72), lerp(e0[1], e1[1], 0.72), lerp(e0[2], e1[2], 0.72) + 0.5 * k], 0.85 * k, 0.32 * k, 'earIn', gE);
  }

  // Rute: buschig, in der Mitte am dicksten, dunkle (oder glühende) Spitze
  const gT = K.G();
  const n = 12, tl = (L.lean ? 9 : 10.5) * k;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const r = (0.9 + Math.sin(Math.pow(t, 0.75) * Math.PI) * (L.lean ? 1.15 : 1.7)) * k;
    const c: Vec3 = [Math.sin(t * 2.2) * P.sway * 2.0 * k * t, hipC[1] + (1.4 - t * (P.run >= 0 || P.leap ? 1.5 : 6.2) + t * t * 1.6) * k, hipC[2] - 2.6 * k - t * tl * (P.run >= 0 || P.leap ? 1 : 0.8)];
    K.S(c, r, t > 0.8 ? (L.ember ? 'ember' : 'back') : (p) => (p[1] > c[1] + r * 0.3 ? 'back' : 'fur'), gT);
  }
  if (L.ember) {
    // Glutkamm entlang des Rückens
    const gG = K.G();
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const z = lerp(chest[2] + 1.5 * k, hipC[2] - 1.0 * k, t), y = lerp(chest[1] + 4.4 * k, hipC[1] + 3.3 * k, t);
      K.chain([0, y - 0.3 * k, z], [0, y + (1.7 + (i % 3) * 0.5) * k, z - 1.5 * k], 0.62 * k, 0.28 * k, (p) => (p[1] > y + 0.9 * k ? 'emberHi' : 'ember'), gG);
    }
  }
  if (L.alpha) {
    // Kette aus Knochen und Zähnen unter der Mähne
    const gC = K.G();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI + (i / 10) * Math.PI;
      const c: Vec3 = [Math.cos(a) * 4.5 * k, chest[1] + 2.6 * k + Math.sin(a) * 4.0 * k, chest[2] + 3.4 * k - Math.abs(Math.cos(a)) * 1.4 * k];
      if (i % 2) K.chain(c, [c[0], c[1] - 1.7 * k, c[2] + 0.5 * k], 0.55 * k, 0.28 * k, 'bone', gC);
      else K.S(c, 0.5 * k, 'cord', gC);
    }
  }

  const fc = K.T([0, hy, hz]);
  const show = P.eyes !== 'none';
  return {
    prims: K.prims,
    eyes: show ? [-1, 1].map((sd) => ({ p: K.T([sd * 1.55 * k, hy + 0.55 * k, hz + 2.3 * k]), c: fc })) : [],
    mats: WOLF_MATS(L),
    anchor: 0,
    weaponG: new Set(),
    fx: P.star ? { star: K.T([0, sy, sz + 8 * k]) } : {},
    eyeStyle: show ? P.eyes : 'none',
    eyeMat: 'fur',
    eyeScale: L.alpha ? 2 : undefined,
  };
}

export const WOLF_SIZE = { w: 128, h: 104, originX: 64 };
export const WOLF_BOSS_SIZE = { w: 210, h: 150, originX: 105 };
const SHADOW: Record<WolfId, number> = { duenenschakal: 0.85, wuestenwolf: 1.05, glutwolf: 1.15, fahlmaehne: 1.9 };

const WOLF_MS: Record<MonsterAnim, number[]> = {
  idle: [420, 260, 460, 260],
  move: [75, 75, 75, 75, 75, 75],
  attack: [150, 170, 100, 300],
  hurt: [120, 180],
  die: [140, 180, 200, 240, 700],
};

export const WOLF_MONSTERS: Record<string, MonsterDef> = Object.fromEntries(
  (Object.keys(LOOKS) as WolfId[]).map((id) => [
    id,
    {
      ms: id === 'fahlmaehne' ? (Object.fromEntries(Object.entries(WOLF_MS).map(([a, v]) => [a, v.map((x) => Math.round(x * 1.35))])) as Record<MonsterAnim, number[]>) : WOLF_MS,
      build: (a: MonsterAnim, f: number) => wolf(id, POSES[a][Math.min(f, POSES[a].length - 1)]),
      shadow: SHADOW[id],
      size: id === 'fahlmaehne' ? WOLF_BOSS_SIZE : WOLF_SIZE,
    },
  ]),
);
