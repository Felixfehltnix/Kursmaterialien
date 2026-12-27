// Gegner des Irrlichtmoors: Irrlicht und Moorlaterne (schwebende Lichter), Moorkröte und Feuerunke
// und als Boss der Alte Schlammschlucker. Gleiche Bauweise wie die anderen Gegner: Kugeln und
// Ellipsoide, in fünf Richtungen in Pixel gerendert. y nach oben (Boden bei 0), z nach vorn, in Pixeln.

import type { MonsterAnim, MonsterDef } from './monsters.js';
import { type Figure, type MatSpec, type Material, type Prim, type Vec3, lerp, ramp, rotZ } from './render.js';

type HSL = [number, number, number];
export const mat = (c: HSL, x: Partial<Material> = {}): Material => ({ r: ramp(c[0], c[1], c[2]), ...x });
/** Leuchtendes Material: kaum Schatten, damit es wie Licht wirkt */
const lightMat = (c: HSL): Material => ({ r: ramp(c[0], c[1], c[2], 0.35), shine: true });

export class Kit {
  prims: Prim[] = [];
  private gid = 0;
  /** roll: Drehung um die Längsachse (Umfallen) um den Punkt in Höhe cy, danach um dy verschoben */
  constructor(private readonly roll = 0, private readonly cy = 0, private readonly dy = 0) {}
  G(): number { return ++this.gid; }
  T(p: Vec3): Vec3 {
    if (!this.roll) return [p[0], p[1] + this.dy, p[2]];
    const q = rotZ([p[0], p[1] - this.cy, p[2]], this.roll);
    return [q[0], q[1] + this.cy + this.dy, q[2]];
  }
  S(c: Vec3, r: number, m: MatSpec, g: number): void { this.prims.push({ t: 's', c: this.T(c), r, m, g }); }
  E(c: Vec3, R: Vec3, m: MatSpec, g: number, o: { roll?: number; yaw?: number; clip?: (p: Vec3) => boolean } = {}): void {
    this.prims.push({ t: 'e', c: this.T(c), R, m, g, roll: (o.roll ?? 0) + this.roll, yaw: o.yaw, clip: o.clip });
  }
  chain(a: Vec3, b: Vec3, r1: number, r2: number, m: MatSpec, g: number): void {
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (Math.min(r1, r2) * 0.5)));
    for (let i = 0; i <= n; i++) this.S([lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n), lerp(a[2], b[2], i / n)], lerp(r1, r2, i / n), m, g);
  }
}

// ---------------------------------------------------------------- Irrlichter

interface WispPose { t: number; bob: number; fwd: number; big: number; face: 'calm' | 'grin' | 'ouch' | 'none'; fade: number; star?: boolean }
const W = (o: Partial<WispPose> = {}): WispPose => ({ t: 0, bob: 0, fwd: 0, big: 1, face: 'calm', fade: 0, ...o });
const wave = (n: number, f: (i: number) => Partial<WispPose>): WispPose[] => Array.from({ length: n }, (_, i) => W({ t: i / n, bob: Math.sin((i / n) * Math.PI * 2) * 1.6, ...f(i) }));
const WISP_POSES: Record<MonsterAnim, WispPose[]> = {
  idle: wave(6, () => ({})),
  move: wave(6, () => ({ fwd: 1 })),
  attack: [W({ t: 0.1, big: 0.86, bob: -1, face: 'grin' }), W({ t: 0.3, big: 1.16, bob: 2, face: 'grin' }), W({ t: 0.5, big: 1.22, fwd: 4, face: 'grin' }), W({ t: 0.7, big: 1.08, fwd: 5, face: 'grin', star: true })],
  hurt: [W({ t: 0.2, big: 0.82, fwd: -3, face: 'ouch' }), W({ t: 0.6, big: 0.94, fwd: -1, face: 'ouch' })],
  die: [W({ t: 0, big: 1.1, face: 'ouch' }), W({ t: 0.2, big: 0.85, fade: 0.25, face: 'ouch' }), W({ t: 0.4, big: 0.62, fade: 0.5, face: 'ouch' }), W({ t: 0.6, big: 0.36, fade: 0.78, face: 'none' }), W({ t: 0.8, big: 0.16, fade: 1, face: 'none' })],
};

/** Flammenkörper: unten rund, oben in eine züngelnde Spitze auslaufend */
function flameBody(K: Kit, c: Vec3, r: number, len: number, t: number, lean: number, outer: string, mid: string, g: number, up = 1): void {
  for (let i = 0; i <= 14; i++) {
    const u = i / 14, sway = Math.sin(t * Math.PI * 2 + u * 3.6) * u * r * 0.55;
    K.S([c[0] + sway, c[1] + up * u * len, c[2] - lean * u * r], r * (1 - u) ** 0.8 * (1 + Math.sin(u * 9 + t * 6.28) * 0.06) + 0.35, u > 0.5 ? mid : outer, g);
  }
}

const LICHT: Record<string, HSL> = { fringe: [158, 70, 34], flame: [138, 72, 54], core: [88, 90, 78], dark: [170, 60, 12] };
const lichtMats = (c = LICHT): Record<string, Material> => ({
  fringe: lightMat(c.fringe), flame: lightMat(c.flame), core: lightMat(c.core), dark: { r: ramp(c.dark[0], c.dark[1], c.dark[2], 0.2) },
  iron: mat([26, 16, 24]), ironHi: mat([28, 26, 36], { shine: true }), rust: mat([18, 52, 34]), glass: lightMat([120, 60, 66]), moss: mat([92, 34, 32]),
});

/** Gesicht: zwei Augen und ein Mund aus dunklen Tupfen, knapp vor der Oberfläche */
function wispFace(K: Kit, c: Vec3, r: number, k: number, face: WispPose['face'], g: number): void {
  if (face === 'none') return;
  const z = (x: number, y: number): number => c[2] + Math.sqrt(Math.max(0.1, r * r - x * x - y * y)) - 0.3 * k;
  for (const sd of [-1, 1]) {
    const x = sd * 1.75 * k, y = 0.7 * k;
    if (face === 'ouch') K.E([c[0] + x, c[1] + y, z(x, y)], [1.1 * k, 0.45 * k, 0.7 * k], 'dark', g, { roll: sd * 0.5 });
    else K.E([c[0] + x, c[1] + y, z(x, y)], [0.8 * k, (face === 'grin' ? 1.05 : 1.35) * k, 0.7 * k], 'dark', g, { roll: face === 'grin' ? sd * 0.45 : 0 });
  }
  if (face === 'grin') for (let i = -3; i <= 3; i++) K.S([c[0] + i * 0.62 * k, c[1] - (1.9 - Math.abs(i) * 0.28) * k, z(i * 0.62 * k, -1.8 * k)], 0.5 * k, 'dark', g);
  else K.E([c[0], c[1] - 1.7 * k, z(0, -1.7 * k)], [face === 'ouch' ? 0.8 * k : 0.6 * k, (face === 'ouch' ? 0.9 : 0.45) * k, 0.6 * k], 'dark', g);
}

function irrlicht(P: WispPose): Figure {
  const k = 1.75, b = P.big, K = new Kit(), c: Vec3 = [0, (15 + P.bob * 0.8) * k * (1 - P.fade * 0.6), P.fwd * k], r = 4.7 * k * b;
  // Innen hell, nach außen und hinten dunkler: so bleibt die Flamme aus jeder Richtung lebendig
  const heat = (hot: number): MatSpec => (p) => {
    const dy = (p[1] - c[1]) / r, dz = (p[2] - c[2]) / r, q = Math.hypot((p[0] - c[0]) / r, dy > 0 ? dy * 0.62 : dy * 1.1, dz - 0.75) + Math.sin(p[0] * 0.7 + p[1] * 0.45 + P.t * 6.28) * 0.07;
    return q < 0.86 * hot ? 'core' : q < 1.42 * hot ? 'flame' : 'fringe';
  };
  // Hintere Zungen, dann Körper mit hoher Spitze
  const tongue = (x: number, y: number, z: number, rr: number, len: number, ph: number, m: MatSpec): void => {
    const g = K.G();
    for (let i = 0; i <= 12; i++) {
      const u = i / 12, sway = Math.sin(P.t * 6.28 + ph + u * 3.4) * u * 1.5 * k;
      K.S([c[0] + (x * (1 + u * 0.35)) * k * b + sway, c[1] + (y + u * len) * k * b, c[2] + (z - P.fwd * 0.5 * u * 3) * k * b], rr * k * b * (1 - u) ** 0.75 + 0.3, m, g);
    }
  };
  tongue(-2.9, 1, -1.6, 2.5, 8.5, 1.2, 'fringe');
  tongue(2.8, 1.2, -1.4, 2.4, 9.8, 3.1, 'fringe');
  tongue(0.6, 2, -2.2, 2.7, 12, 0.4, 'fringe');
  const g = K.G();
  K.S(c, r, heat(1), g);
  for (let i = 1; i <= 12; i++) { const u = i / 12; K.S([c[0] + Math.sin(P.t * 6.28 + u * 3.6) * u * 2.2 * k, c[1] + u * 12.5 * k * b, c[2] - P.fwd * 0.4 * u * r], r * (1 - u) ** 0.85 + 0.3, heat(1), g); }
  tongue(-3.6, 0.4, 0.9, 1.7, 5.2, 2.2, heat(0.9));
  tongue(3.5, 0.2, 0.8, 1.7, 4.6, 5, heat(0.9));
  wispFace(K, c, r * 1.02, k * 1.12 * b, P.face, K.G());
  // Funken, die nach unten wegtropfen; beim Vergehen stieben sie auseinander
  for (let i = 0; i < 5; i++) {
    const u = (P.t + i * 0.21) % 1, a = i * 2.4, d = P.fade ? (4 + P.fade * 9) * k : 2.6 * k;
    K.S([Math.cos(a) * d, c[1] - (P.fade ? Math.sin(a) * d : (5 + u * 7) * k), c[2] + Math.sin(a) * d * 0.6], (P.fade ? 0.9 : 0.95 * (1 - u) + 0.25) * k, i % 2 ? 'flame' : 'core', K.G());
  }
  return { prims: K.prims, eyes: [], mats: lichtMats(), anchor: 0, weaponG: new Set(), fx: P.star ? { star: [0, c[1], c[2] + r + 5 * k] } : {}, eyeStyle: 'none' };
}

/** Eine alte Grubenlaterne, in der sich ein Irrlicht eingenistet hat */
function moorlaterne(P: WispPose): Figure {
  const k = 1.9, fall = P.fade, y0 = (13 + P.bob) * k * (1 - fall) + 4.6 * k * fall;
  const K = new Kit(fall * 1.45 + Math.sin(P.t * Math.PI * 2) * 0.07, y0, 0), z = P.fwd * k;
  const live = fall < 0.7, gG = K.G(), gF = K.G();
  // Glaskörper mit Glut und vier Streben
  K.E([0, y0, z], [4.5 * k, 5.6 * k, 4.5 * k], live ? 'flame' : 'iron', gG);
  if (live) {
    K.E([0, y0 - 0.6 * k, z + 0.5 * k], [3.9 * k, 4.4 * k, 4.2 * k], 'core', gG);
    wispFace(K, [0, y0 - 0.3 * k, z], 4.75 * k, k * 1.05, P.face, K.G());
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6, ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j <= 10; j++) { const u = (j / 10) * 2 - 1, q = Math.sqrt(Math.max(0, 1 - (u * 0.82) ** 2)) * 5 * k; K.S([ca * q, y0 + u * 5.2 * k, z + sa * q], 0.5 * k, 'ironHi', gF); }
  }
  // Boden, Dach mit Krempe, Haube und Bügel
  const gT = K.G(), rust: MatSpec = (p) => (Math.sin(p[0] * 0.9 / k + p[2] * 1.4 / k) > 0.45 ? 'rust' : 'iron');
  K.E([0, y0 - 5.4 * k, z], [5 * k, 1.3 * k, 5 * k], rust, gT);
  K.E([0, y0 + 5.2 * k, z], [6.2 * k, 1.2 * k, 6.2 * k], rust, gT);
  K.E([0, y0 + 6.4 * k, z], [4.2 * k, 2.6 * k, 4.2 * k], rust, gT);
  K.S([0, y0 + 9 * k, z], 1.2 * k, 'ironHi', gT);
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; K.S([Math.cos(a) * 2.9 * k, y0 + (8.8 + Math.sin(a) * 4) * k, z], 0.5 * k, 'ironHi', gT); }
  for (const [dx, dz] of [[-3, 2.6], [2.4, 3.6], [3.6, -2]]) K.E([dx * k, y0 + 5.9 * k, z + dz * k], [1.7 * k, 0.8 * k, 1.5 * k], 'moss', gT);
  if (live) {
    // Flammenschweif unten und zwei Flammenhände
    flameBody(K, [0, y0 - 6 * k, z], 3.1 * k, 7.5 * k, P.t, P.fwd * 0.6, 'fringe', 'flame', K.G(), -1);
    const reach = P.big > 1.1 ? 1 : 0;
    for (const sd of [-1, 1]) {
      const g = K.G(), h: Vec3 = [sd * (8.4 - reach * 2.6) * k, y0 + (Math.sin(P.t * 6.28 + sd) * 1.2 + reach * 2) * k, z + (2.4 + reach * 5) * k];
      K.S(h, 1.7 * k, 'flame', g);
      K.S([h[0], h[1] + 0.2 * k, h[2] + 0.9 * k], 1.05 * k, 'core', g);
      for (let i = 0; i < 3; i++) K.S([h[0] + (i - 1) * 1.1 * k, h[1] + 1.7 * k, h[2] + 0.5 * k], 0.62 * k, 'flame', g);
    }
  }
  return { prims: K.prims, eyes: [], mats: lichtMats(), anchor: 0, weaponG: new Set(), fx: P.star ? { star: K.T([0, y0 + 1 * k, z + 14 * k]) } : {}, eyeStyle: 'none' };
}

// ---------------------------------------------------------------- Kröten

interface ToadPose {
  /** Stauchung (1 = normal) */ sy: number;
  lift: number; fwd: number;
  /** Beine gestreckt 0–1 (Sprung) */ leap: number;
  /** Kehlsack aufgebläht 0–1 */ croak: number;
  /** Maul offen 0–1 und Zungenlänge 0–1 */ open: number; tongue: number;
  /** auf den Rücken gedreht 0–1 */ flip: number;
  shut?: boolean; star?: boolean;
}
const T = (o: Partial<ToadPose> = {}): ToadPose => ({ sy: 1, lift: 0, fwd: 0, leap: 0, croak: 0, open: 0, tongue: 0, flip: 0, ...o });
const TOAD_POSES: Record<MonsterAnim, ToadPose[]> = {
  idle: [T(), T({ croak: 0.35, sy: 1.02 }), T({ croak: 1, sy: 1.04 }), T({ croak: 0.8, sy: 1.03 }), T({ croak: 0.2, sy: 1.01 }), T({ shut: true })],
  move: [T({ sy: 0.84 }), T({ sy: 1.08, lift: 4, leap: 0.8, fwd: 1 }), T({ sy: 1.04, lift: 7, leap: 1, fwd: 2 }), T({ lift: 4.5, leap: 0.6, fwd: 1.5 }), T({ sy: 0.8, fwd: 0.5 }), T({ sy: 0.94 })],
  attack: [T({ sy: 0.9, croak: 0.6 }), T({ sy: 0.86, fwd: -1, croak: 1 }), T({ open: 1, tongue: 0.55, fwd: 1 }), T({ open: 1, tongue: 1, fwd: 1.5, star: true })],
  hurt: [T({ sy: 0.82, shut: true, fwd: -2, open: 0.3 }), T({ sy: 0.94, shut: true, fwd: -0.5 })],
  die: [T({ sy: 0.9, shut: true, open: 0.4 }), T({ flip: 0.35, lift: 5, leap: 0.7, shut: true }), T({ flip: 0.75, lift: 4, leap: 1, shut: true }), T({ flip: 1, leap: 0.7, shut: true, open: 0.3 }), T({ flip: 1, leap: 0.5, shut: true, open: 0.3, tongue: 0.12 })],
};

interface ToadLook {
  k: number; skin: HSL; dark: HSL; belly: HSL; wart: HSL; eye: HSL; throat: HSL;
  /** Feuerunke: schwarz-orange gefleckter Bauch, schlanker */ unke?: boolean;
  /** Schlammschlucker: Moos, Schilf und ein Baumstumpf auf dem Rücken, leuchtende Kehle */ elder?: boolean;
}
const TOADS: Record<string, ToadLook> = {
  moorkroete: { k: 2.5, skin: [78, 30, 36], dark: [74, 30, 23], belly: [54, 34, 66], wart: [68, 36, 47], eye: [42, 88, 54], throat: [50, 40, 74] },
  feuerunke: { k: 2.15, skin: [150, 14, 27], dark: [160, 16, 16], belly: [20, 88, 52], wart: [140, 16, 38], eye: [16, 90, 56], throat: [18, 90, 56], unke: true },
  schlammschlucker: { k: 5.5, skin: [62, 24, 30], dark: [54, 26, 19], belly: [44, 28, 54], wart: [58, 28, 41], eye: [46, 92, 52], throat: [112, 62, 62], elder: true },
};

function toad(id: string, P: ToadPose): Figure {
  const L = TOADS[id], k = L.k, sy = P.sy, up = P.flip > 0.5;
  const K = new Kit(P.flip * Math.PI, 5 * k, P.lift * k * 0.75), z0 = P.fwd * k, slim = L.unke ? 0.88 : 1;
  const Y = (y: number): number => y * k * sy;
  const wide = (1 + (1 - sy) * 0.5) * slim;
  // Rücken dunkel gefleckt, Bauch hell; die Unke hat einen feurigen Bauch mit schwarzen Flecken
  const hide: MatSpec = (p) => {
    const y = up ? 10 * k - p[1] + P.lift * k * 0.75 * 2 : p[1] - P.lift * k * 0.75;
    const n = Math.sin(p[0] * 1.15 / k + 1) * Math.sin(p[2] * 0.95 / k + p[1] * 0.4 / k);
    if (y < Y(3.4) + n * 0.7 * k) return L.unke && n > 0.32 ? 'dark' : 'belly';
    return n > 0.42 ? 'dark' : 'skin';
  };
  const gB = K.G();
  K.E([0, Y(5.4), z0 - 1.4 * k], [7.4 * k * wide, 5.4 * k * sy, 7.8 * k], hide, gB);
  // Hinterbeine: dicke Schenkel, beim Sprung nach hinten gestreckt
  const e = P.leap;
  for (const sd of [-1, 1]) {
    const g = K.G(), hip: Vec3 = [sd * 6.2 * k * wide, Y(3.6), z0 - 4 * k], knee: Vec3 = [sd * (8.6 - e * 2.4) * k * wide, Y(4.6 - e * 2.4), z0 - (1.6 + e * 6.4) * k], foot: Vec3 = [sd * (8.4 - e * 2) * k * wide, Math.max(0.9 * k, Y(1 - e)), z0 - (3.4 + e * 9) * k];
    K.chain(hip, knee, 2.9 * k, 2.3 * k, hide, g);
    K.chain(knee, foot, 1.7 * k, 1.1 * k, 'skin', g);
    for (let i = -1; i <= 1; i++) K.chain(foot, [foot[0] + (sd * 0.8 + i * 1.2) * k, foot[1] - 0.2 * k, foot[2] + (3 - e * 5) * k], 0.75 * k, 0.6 * k, 'skin', g);
  }
  // Kopf mit breitem Maul
  const gH = K.G(), hy = Y(6.3), hz = z0 + 4.6 * k, R: Vec3 = [6.3 * k * wide, 3.9 * k * sy, 4.7 * k];
  if (P.open > 0.4) {
    K.E([0, hy + 1.3 * k, hz], [R[0], R[1] * 0.78, R[2]], hide, gH);
    K.E([0, hy - 2.6 * k, hz + 0.2 * k], [R[0] * 0.94, R[1] * 0.5, R[2]], 'belly', gH);
    K.E([0, hy - 0.8 * k, hz + 0.6 * k], [R[0] * 0.88, R[1] * 0.52, R[2] * 0.86], 'mouth', gH);
  } else {
    // Maulspalte: dunkle Linie rund um die Schnauze
    const line = (p: Vec3): boolean => { const q = up ? 10 * k - p[1] : p[1] - P.lift * k * 0.75; return p[2] > hz - 0.6 * k && Math.abs(q - (hy - 1.1 * k + Math.abs(p[0]) * 0.1)) < 0.34 * k; };
    K.E([0, hy, hz], R, (p) => (line(p) ? 'mouth' : typeof hide === 'function' ? hide(p) : 'skin'), gH);
  }
  for (const sd of [-1, 1]) K.S([sd * 1.1 * k, hy + 1.1 * k * sy, hz + 4.45 * k], 0.34 * k, 'mouth', K.G());
  // Kehlsack
  if (P.croak > 0.1 && P.open < 0.4) {
    const c = P.croak;
    K.S([0, Math.max((2.1 + c * 2.1) * k, hy - (2.6 + c * 0.5) * k), hz + (1.7 + c * 0.5) * k], (2 + c * 2.1) * k, L.elder ? (c > 0.6 ? 'glow' : 'throat') : 'throat', K.G());
  }
  // Augen sitzen hoch auf dem Kopf: goldene Kugeln mit Lid und quer liegender Pupille
  for (const sd of [-1, 1]) {
    const g = K.G(), c: Vec3 = [sd * 3.9 * k * wide, hy + 3.4 * k * sy, hz + 0.5 * k], r = 2.05 * k, w = K.T(c);
    K.S([c[0], c[1] - 0.3 * k, c[2] - 0.5 * k], r * 1.08, 'skin', g);
    K.S([c[0] + sd * 0.25 * k, c[1] + 0.1 * k, c[2] + 0.35 * k], r, (p) => {
      if (P.shut) return Math.abs(p[1] - w[1]) < 0.3 * k ? 'mouth' : 'skin';
      if (p[1] > w[1] + r * 0.6) return 'dark';
      const dx = (p[0] - w[0] - sd * 0.7 * k) / (1.25 * k), dy = (p[1] - w[1] - 0.05 * k) / (0.62 * k);
      return p[2] > w[2] && dx * dx + dy * dy < 1 ? 'pupil' : 'eyeball';
    }, g);
  }
  // Vorderbeine
  for (const sd of [-1, 1]) {
    const g = K.G(), sh: Vec3 = [sd * 5 * k * wide, Y(3.9), z0 + 3.2 * k], hand: Vec3 = [sd * (6.4 - e) * k * wide, Math.max(0.8 * k, Y(0.8)), z0 + (5.4 - e * 3) * k];
    K.chain(sh, hand, 1.7 * k, 1.15 * k, 'skin', g);
    for (let i = -1; i <= 1; i++) K.chain(hand, [hand[0] + i * 1.2 * k, hand[1] - 0.1 * k, hand[2] + 1.9 * k], 0.62 * k, 0.55 * k, 'skin', g);
  }
  // Zunge: schießt weit nach vorn, klebriges Ende
  if (P.tongue) {
    const g = K.G(), len = (L.elder ? 9 : 15) * k * P.tongue, a: Vec3 = [0, hy - 1.2 * k, hz + 3.4 * k], b: Vec3 = [0, hy - (P.tongue < 0.2 ? 2.6 : 0.6) * k, hz + 3.4 * k + len];
    K.chain(a, b, 1 * k, 0.75 * k, 'tongue', g);
    K.S(b, 1.45 * k, 'tongue', g);
  }
  // Warzen
  const gW = K.G();
  for (let i = 0; i < (L.unke ? 8 : 15); i++) {
    const a = i * 2.39996, d = Math.sqrt((i + 0.6) / 15) * 0.86, x = Math.cos(a) * d, q = Math.sin(a) * d;
    K.S([x * 7.2 * k * wide, Y(5.3) + Math.sqrt(1 - d * d) * 5.3 * k * sy, z0 - 1.4 * k + q * 7.4 * k], (0.55 + (i % 3) * 0.2) * k, 'wart', gW);
  }
  // Beim Überschlag bricht ab, was auf dem Rücken steht
  if (L.elder && P.flip < 0.3) elderBack(K, k, Y, z0, P);
  return {
    prims: K.prims, eyes: [], anchor: 0, weaponG: new Set(), eyeStyle: 'none',
    fx: P.star ? { star: K.T([0, hy, hz + (L.elder ? 14 : 20) * k]) } : {},
    mats: {
      skin: mat(L.skin, { shine: true }), dark: mat(L.dark, { shine: true }), belly: mat(L.belly), wart: mat(L.wart, { shine: true }), throat: mat(L.throat, { shine: true }),
      glow: lightMat([112, 74, 66]), eyeball: mat(L.eye, { shine: true }), pupil: mat([30, 30, 6]), mouth: mat([350, 40, 13]), tongue: mat([350, 62, 60], { shine: true }),
      moss: mat([92, 38, 33]), mossHi: mat([80, 44, 44]), bark: mat([28, 24, 27]), wood: mat([34, 34, 52]), reed: mat([78, 34, 42]), cattail: mat([22, 46, 28]), cap: mat([14, 62, 46], { shine: true }), stem: mat([44, 26, 80]), lily: mat([330, 50, 78]), shell: mat([200, 12, 56], { shine: true }),
    },
  };
}

/** Was auf dem Rücken des Alten Schlammschluckers wächst: Moos, Stumpf, Schilf, Pilze, eine Seerose */
function elderBack(K: Kit, k: number, Y: (y: number) => number, z0: number, P: ToadPose): void {
  const on = (x: number, z: number): Vec3 => [x * k, Y(5.4) + 5.3 * k * P.sy * Math.sqrt(Math.max(0, 1 - (x / 7.4) ** 2 - (z / 7.8) ** 2)), z0 + (z - 1.4) * k];
  const g = K.G();
  for (const [x, z, r] of [[-1, 0.4, 3.4], [2.6, -2, 2.8], [-3.4, -2.8, 2.6], [1, -4.4, 2.6], [4.4, 1, 1.8], [-4.6, 1.2, 1.7]]) {
    const c = on(x, z);
    K.E([c[0], c[1] - 0.35 * k, c[2]], [r * k, 0.95 * k, r * 0.95 * k], (p) => (Math.sin(p[0] * 0.8 + p[2] * 1.1) > 0.35 ? 'mossHi' : 'moss'), g);
  }
  // Baumstumpf, schief
  const gs = K.G(), b = on(-1.7, -1.6), t: Vec3 = [b[0] - 1.1 * k, b[1] + 4.2 * k, b[2] - 0.5 * k];
  K.chain([b[0], b[1] - 0.6 * k, b[2]], t, 1.75 * k, 1.35 * k, (p) => (Math.sin(p[0] * 1.6 + p[2] * 1.2) > 0.3 ? 'bark' : 'dark'), gs);
  K.E([t[0], t[1] + 1.05 * k, t[2]], [1.3 * k, 0.4 * k, 1.3 * k], 'wood', gs);
  K.chain([t[0], t[1] - 1.4 * k, t[2]], [t[0] - 2.6 * k, t[1] + 0.4 * k, t[2] + 0.4 * k], 0.55 * k, 0.32 * k, 'bark', gs);
  for (const [dy, r] of [[-0.6, 1], [-2, 1.25]]) K.E([t[0] + 1.5 * k, t[1] + dy * k, t[2] + 0.9 * k], [r * k, 0.34 * k, r * 0.9 * k], 'cap', K.G());
  // Schilf mit Kolben
  const gr = K.G();
  for (const [x, z, h, l] of [[2.4, -2.4, 6.4, 0.6], [3.3, -1.7, 5, 1.2], [1.5, -3.4, 5.4, -0.3], [3, -3.3, 7.2, 0.2]]) {
    const a = on(x, z), q: Vec3 = [a[0] + l * k, a[1] + h * k, a[2]];
    K.chain(a, q, 0.24 * k, 0.18 * k, 'reed', gr);
    if (h > 5.2) K.chain([lerp(a[0], q[0], 0.72), lerp(a[1], q[1], 0.72), a[2]], [lerp(a[0], q[0], 0.92), lerp(a[1], q[1], 0.92), a[2]], 0.48 * k, 0.48 * k, 'cattail', gr);
  }
  // Seerose auf dem Kopf
  const gl = K.G(), hy = Y(6.3) + 3.75 * k * P.sy;
  K.E([0.4 * k, hy + 0.1 * k, z0 + 4 * k], [2.3 * k, 0.32 * k, 2 * k], 'mossHi', gl);
  for (let i = 0; i < 5; i++) K.E([0.4 * k + Math.cos(i * 1.257) * 0.7 * k, hy + 0.75 * k, z0 + 4 * k + Math.sin(i * 1.257) * 0.7 * k], [0.55 * k, 0.75 * k, 0.55 * k], 'lily', K.G());
}

// ---------------------------------------------------------------- Einträge

const TOAD_MS: Record<MonsterAnim, number[]> = { idle: [620, 180, 420, 260, 380, 120], move: [150, 90, 130, 90, 120, 160], attack: [200, 240, 60, 320], hurt: [130, 180], die: [130, 130, 140, 260, 640] };
const WISP_MS: Record<MonsterAnim, number[]> = { idle: [130, 130, 130, 130, 130, 130], move: [100, 100, 100, 100, 100, 100], attack: [190, 210, 70, 320], hurt: [120, 180], die: [120, 140, 160, 200, 600] };
const slower = (ms: Record<MonsterAnim, number[]>, f: number): Record<MonsterAnim, number[]> => Object.fromEntries(Object.entries(ms).map(([a, v]) => [a, v.map((x) => Math.round(x * f))])) as Record<MonsterAnim, number[]>;
const at = <X>(p: Record<MonsterAnim, X[]>, a: MonsterAnim, f: number): X => p[a][Math.min(f, p[a].length - 1)];

export const MOOR_MONSTERS: Record<string, MonsterDef> = {
  irrlicht: { ms: WISP_MS, build: (a, f) => irrlicht(at(WISP_POSES, a, f)), shadow: 0.45 },
  moorlaterne: { ms: slower(WISP_MS, 1.15), build: (a, f) => moorlaterne(at(WISP_POSES, a, f)), shadow: 0.6, size: { w: 96, h: 110, originX: 48 } },
  moorkroete: { ms: TOAD_MS, build: (a, f) => toad('moorkroete', at(TOAD_POSES, a, f)), shadow: 0.95, size: { w: 144, h: 100, originX: 72 } },
  feuerunke: { ms: slower(TOAD_MS, 0.85), build: (a, f) => toad('feuerunke', at(TOAD_POSES, a, f)), shadow: 0.8, size: { w: 128, h: 100, originX: 64 } },
  schlammschlucker: { ms: slower(TOAD_MS, 1.6), build: (a, f) => toad('schlammschlucker', at(TOAD_POSES, a, f)), shadow: 2.5, size: { w: 260, h: 200, originX: 130 } },
};
