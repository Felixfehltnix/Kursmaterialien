// Die Holzwesen aus dem Knorrhain: Zweigling, Eichling, Rindenwicht, Moosknorz und als
// Familienboss der Altknorr. Gleiche Bauweise wie Glibber, Pilze und Käfer: Kugeln und Ellipsoide,
// in fünf Richtungen in Pixel gerendert. y nach oben (Boden bei 0), z nach vorn, Maße in Pixeln.
// Kennzeichen der Familie: Holz mit Rinde und Jahresringen, Laub, und beim Erscheinen schälen sie
// sich aus dem Laub am Boden.

import type { MonsterAnim, MonsterDef } from './monsters.js';
import { type Figure, type MatSpec, type Material, type Prim, type Vec3, lerp, ramp } from './render.js';

type HSL = [number, number, number];
const mat = (c: HSL, x: Partial<Material> = {}): Material => ({ r: ramp(c[0], c[1], c[2]), ...x });

export type HolzId = 'zweigling' | 'eichling' | 'rindenwicht' | 'moosknorz' | 'altknorr';

/** Haltung in einem Bild */
interface Pose {
  /** Stauchen (<1) und Strecken (>1) */
  sy: number;
  lift: number;
  /** Oberkörper nach vorn (+) oder hinten (−) */
  lean: number;
  /** ganzer Körper nach vorn versetzt */
  fwd: number;
  /** Schrittphase 0–5 (nur beim Laufen) */
  step: number;
  /** Arme: 0 ruhig, 1 ausgeholt (hoch und zurück), 2 zugeschlagen (vorn unten) */
  arm: number;
  /** Umkippen 0–1 */
  fall: number;
  eyes: 'big' | 'shut' | 'none';
  star?: boolean;
  /** Blätter rascheln: Auslenkung */
  rustle: number;
}
const Q = (o: Partial<Pose> = {}): Pose => ({ sy: 1, lift: 0, lean: 0, fwd: 0, step: 0, arm: 0, fall: 0, eyes: 'big', rustle: 0, ...o });
const POSES: Record<MonsterAnim, Pose[]> = {
  idle: [Q(), Q({ sy: 1.02, rustle: 0.5 }), Q({ sy: 1.03, rustle: 1 }), Q({ sy: 1.01, rustle: 0.4 })],
  move: [0, 1, 2, 3, 4, 5].map((s) => Q({ step: s, lift: Math.abs(Math.sin((s / 6) * Math.PI * 2)) * 0.8, sy: s % 3 === 0 ? 0.97 : 1.01, rustle: (s % 2) * 0.8, lean: 0.06 })),
  attack: [Q({ arm: 0.3 }), Q({ arm: 1, lean: -0.12, sy: 1.03 }), Q({ arm: 2, lean: 0.22, fwd: 2 }), Q({ arm: 2, lean: 0.18, fwd: 2.5, star: true })],
  hurt: [Q({ eyes: 'shut', lean: -0.16, sy: 0.94, fwd: -1, rustle: 1.2 }), Q({ eyes: 'shut', lean: -0.05, rustle: 0.6 })],
  die: [Q({ eyes: 'shut', sy: 0.94 }), Q({ fall: 0.25, eyes: 'shut' }), Q({ fall: 0.55, eyes: 'shut' }), Q({ fall: 0.85, eyes: 'none' }), Q({ fall: 1, eyes: 'none' })],
};

/** Baukasten: sammelt Kugeln und Ellipsoide; kippt beim Umfallen alles um den Fußpunkt zur Seite */
class Kit {
  prims: Prim[] = [];
  private gid = 0;
  constructor(private readonly fallA: number, private readonly lean: number, private readonly pivotY = 0) {}
  G(): number {
    return ++this.gid;
  }
  /** Lehnen (um x, nach vorn) und Umkippen (um z, zur Seite) */
  T(p: Vec3): Vec3 {
    let [x, y, z] = p;
    if (this.lean) {
      const a = this.lean, yy = y - this.pivotY;
      [y, z] = [this.pivotY + yy * Math.cos(a) - z * Math.sin(a), z * Math.cos(a) + yy * Math.sin(a)];
    }
    if (this.fallA) {
      const a = this.fallA;
      [x, y] = [x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a)];
    }
    return [x, y, z];
  }
  S(c: Vec3, r: number, m: MatSpec, g: number): void {
    this.prims.push({ t: 's', c: this.T(c), r, m, g });
  }
  E(c: Vec3, R: Vec3, m: MatSpec, g: number, o: { clip?: (p: Vec3) => boolean; roll?: number; yaw?: number } = {}): void {
    this.prims.push({ t: 'e', c: this.T(c), R, m, g, clip: o.clip, roll: (o.roll ?? 0) + this.fallA, yaw: o.yaw });
  }
  chain(a: Vec3, b: Vec3, r1: number, r2: number, m: MatSpec, g: number): void {
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (Math.min(r1, r2) * 0.5)));
    for (let i = 0; i <= n; i++) this.S([lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n), lerp(a[2], b[2], i / n)], lerp(r1, r2, i / n), m, g);
  }
}

/** Rinde mit senkrechten Furchen um die Achse (cx, cz) */
const barkAt = (cx: number, cz: number, k = 5): MatSpec => (p) => {
  const a = Math.atan2(p[2] - cz, p[0] - cx);
  const v = Math.sin(a * k + Math.sin(p[1] * 0.35) * 0.9);
  return v > 0.55 ? 'barkDark' : v < -0.75 ? 'barkHi' : 'bark';
};

const WOOD_MATS = (): Record<string, Material> => ({
  bark: mat([26, 30, 30]),
  barkDark: mat([24, 30, 20]),
  barkHi: mat([30, 26, 40]),
  ring: mat([34, 40, 60]),
  ringDark: mat([30, 40, 48]),
  leaf: mat([104, 36, 36]),
  leafHi: mat([96, 40, 46]),
  leafDark: mat([116, 34, 26]),
  leafAutumn: mat([34, 66, 50]),
  moss: mat([88, 40, 36]),
  mossHi: mat([80, 46, 48]),
  nut: mat([30, 56, 46], { shine: true }),
  nutHi: mat([36, 54, 60], { shine: true }),
  cap: mat([28, 34, 34]),
  capDark: mat([26, 34, 22]),
  face: mat([38, 40, 62]),
  fungus: mat([32, 50, 66]),
  hole: mat([20, 30, 8]),
  ember: mat([42, 96, 62], { shine: true }),
  eye: mat([250, 22, 14]),
});

// ---------------------------------------------------------------- Zweigling

/** Kleines Bündel aus Zweigen auf dünnen Beinen, Laubschopf obendrauf. Friedlich, Gruppe hilft sich. */
function zweigling(P: Pose, k = 1): Figure {
  const K = new Kit(P.fall * 1.45, P.lean, 6 * k);
  const lift = P.lift * k, f = P.fwd * k;
  const hip = 9 * k * P.sy + lift, top = hip + 15 * k * P.sy;
  const gB = K.G();
  // Körper: zwei verdrehte Zweige
  K.chain([0, hip, f], [0.4 * k, top, f + 0.4 * k], 3.6 * k, 3.0 * k, barkAt(0, f, 4), gB);
  K.chain([-1.6 * k, hip + 2 * k, f - 0.6 * k], [-1.2 * k, top - 3 * k, f - 0.2 * k], 1.6 * k, 1.2 * k, 'barkDark', gB);
  // Gesicht: helle Schnittfläche vorn
  const fy = lerp(hip, top, 0.62);
  K.E([0.2 * k, fy, f + 2.3 * k], [2.9 * k, 3.3 * k, 1.5 * k], 'face', gB);
  // Laubschopf: Blätter in alle Richtungen, rascheln
  const gL = K.G();
  // aufrechte Blätter, die nach außen kippen, wie ein Schopf
  const leaves: [number, number, number, number, number][] = [[0, 4.2, -0.4, 0, 0], [-2.2, 3.4, 0.2, 0.55, 0.3], [2.2, 3.6, 0, -0.55, -0.3], [-0.8, 3.2, -1.8, 0.25, 1.4], [1.2, 3.0, 1.6, -0.3, 1.1], [0.6, 3.6, 1.4, 0.15, 0.6]];
  leaves.forEach(([x, y, z, roll, yaw], i) => {
    const r = P.rustle * Math.sin(i * 1.7) * 0.25;
    K.E([x * k + r * k * 2, top + y * k, f + z * k], [1.3 * k, 3.6 * k, 0.7 * k], i % 2 ? 'leafHi' : 'leaf', gL, { roll: roll + r, yaw });
  });
  K.S([0.4 * k, top + 0.6 * k, f], 1.3 * k, 'barkDark', gL);
  // Arme: dünne Zweige mit Gabel
  const gA = K.G();
  for (const sd of [-1, 1]) {
    const sh: Vec3 = [sd * 2.6 * k, top - 4 * k, f];
    const swing = Math.sin((P.step / 6) * Math.PI * 2) * sd;
    const hand: Vec3 = P.arm >= 1 && sd > 0
      ? (P.arm === 1 ? [sd * 5 * k, top + 3 * k, f - 3 * k] : [sd * 4 * k, hip, f + 6 * k])
      : [sd * 6.8 * k, top - 9 * k + Math.abs(swing) * k, f + swing * 1.6 * k];
    K.chain(sh, hand, 1.0 * k, 0.7 * k, 'bark', gA);
    K.chain(hand, [hand[0] + sd * 1.6 * k, hand[1] + 1.4 * k, hand[2] + 0.6 * k], 0.6 * k, 0.45 * k, 'bark', gA);
    K.chain(hand, [hand[0] + sd * 0.6 * k, hand[1] - 1.6 * k, hand[2] + 1 * k], 0.6 * k, 0.45 * k, 'bark', gA);
  }
  // Beine: dünne Stöckchen, im Schritt abwechselnd gehoben
  const gF = K.G();
  for (const sd of [-1, 1]) {
    const ph = (P.step / 6) * Math.PI * 2 + (sd > 0 ? Math.PI : 0);
    const up = P.step || P.lift ? Math.max(0, Math.sin(ph)) * 2.2 * k : 0;
    const fz = f + (P.step ? Math.cos(ph) * 2.4 * k : 0);
    K.chain([sd * 1.5 * k, hip + 1 * k, f], [sd * 2.2 * k, 1.2 * k + up + lift * 0.3, fz], 1.0 * k, 0.8 * k, 'barkDark', gF);
    K.E([sd * 2.2 * k, 0.9 * k + up + lift * 0.3, fz + 0.8 * k], [1.1 * k, 0.8 * k, 1.8 * k], 'bark', gF);
  }
  const fc: Vec3 = K.T([0.2 * k, fy, f]);
  const showFace = P.eyes !== 'none';
  return {
    prims: K.prims,
    eyes: showFace ? [-1, 1].map((sd) => ({ p: K.T([0.2 * k + sd * 1.1 * k, fy + 0.6 * k, f + 3.6 * k]), c: fc })) : [],
    mats: WOOD_MATS(),
    anchor: 0,
    weaponG: new Set(),
    fx: P.star ? { star: K.T([5 * k, hip + 2 * k, f + 8 * k]) } : {},
    eyeStyle: showFace ? P.eyes : 'none',
    eyeMat: 'face',
    mouth: showFace && P.eyes === 'big' ? { p: K.T([0.2 * k, fy - 1.4 * k, f + 3.6 * k]), c: fc } : undefined,
  };
}

// ---------------------------------------------------------------- Eichling

/** Eichel auf kurzen Beinen mit geschuppter Kappe. Wirft Eicheln aus der Entfernung. */
function eichling(P: Pose, k = 1): Figure {
  const K = new Kit(P.fall * 1.5, P.lean * 0.6, 4 * k);
  const lift = P.lift * 1.2 * k, f = P.fwd * k;
  const cy = 10 * k * P.sy + lift;
  const gB = K.G();
  // Nuss: unten spitz zulaufend, glänzend
  const nutMat: MatSpec = (p) => (p[0] < -1.5 * k && p[1] > cy ? 'nutHi' : 'nut');
  K.E([0, cy, f], [6.6 * k, 7.6 * k * P.sy, 6.4 * k], nutMat, gB);
  K.S([0, cy - 7.2 * k, f], 1.4 * k, 'nut', gB);
  // Kappe: Schuppen im Rautenmuster, Stiel obendrauf
  const capY = cy + 5.4 * k;
  const capMat: MatSpec = (p) => {
    const a = Math.atan2(p[2] - f, p[0]);
    return Math.sin(a * 7 + p[1] * 0.9 / k) * Math.sin(a * 7 - p[1] * 0.9 / k) > 0.3 ? 'capDark' : 'cap';
  };
  const gC = K.G();
  K.E([0, capY, f], [7.3 * k, 4.2 * k, 7.1 * k], capMat, gC, { clip: (p) => p[1] < capY - 1.2 * k });
  K.chain([0, capY + 3.6 * k, f], [0.8 * k, capY + 6 * k, f - 0.4 * k], 1.0 * k, 0.8 * k, 'barkDark', gC);
  // kleines Blatt am Stiel
  K.E([2.2 * k, capY + 5.4 * k, f - 0.6 * k], [2.4 * k, 0.6 * k, 1.4 * k], 'leaf', gC, { roll: -0.5 + P.rustle * 0.2 });
  // Ärmchen; beim Angriff holt der rechte zum Wurf aus und hält eine kleine Eichel
  const gA = K.G();
  for (const sd of [-1, 1]) {
    const throwArm = sd > 0 && P.arm > 0;
    const hand: Vec3 = throwArm ? (P.arm < 1.5 ? [sd * 6 * k, cy + 7 * k, f - 4 * k] : [sd * 4 * k, cy + 1 * k, f + 7 * k]) : [sd * 8 * k, cy - 3 * k, f + 1 * k];
    K.chain([sd * 6 * k, cy, f], hand, 1.0 * k, 0.8 * k, 'barkDark', gA);
    K.S(hand, 1.2 * k, 'nut', gA);
    if (throwArm && P.arm < 1.5) {
      K.E([hand[0], hand[1] + 1.6 * k, hand[2]], [1.4 * k, 1.8 * k, 1.4 * k], 'nut', gA);
      K.E([hand[0], hand[1] + 2.8 * k, hand[2]], [1.6 * k, 0.9 * k, 1.6 * k], 'cap', gA);
    }
  }
  // Füße
  const gF = K.G();
  for (const sd of [-1, 1]) {
    const ph = (P.step / 6) * Math.PI * 2 + (sd > 0 ? Math.PI : 0);
    const up = P.step ? Math.max(0, Math.sin(ph)) * 1.6 * k : 0;
    K.chain([sd * 2.6 * k, cy - 5 * k, f], [sd * 3 * k, 1 * k + up, f + (P.step ? Math.cos(ph) * 1.6 * k : 0)], 1.0 * k, 0.9 * k, 'barkDark', gF);
    K.E([sd * 3 * k, 0.9 * k + up, f + 1 * k + (P.step ? Math.cos(ph) * 1.6 * k : 0)], [1.4 * k, 0.9 * k, 2 * k], 'bark', gF);
  }
  const fc: Vec3 = K.T([0, cy + 1 * k, f]);
  const showFace = P.eyes !== 'none';
  return {
    prims: K.prims,
    eyes: showFace ? [-1, 1].map((sd) => ({ p: K.T([sd * 2.2 * k, cy + 1.6 * k, f + 6.2 * k]), c: fc })) : [],
    mats: WOOD_MATS(),
    anchor: 0,
    weaponG: new Set(),
    fx: P.star ? { star: K.T([3 * k, cy + 2 * k, f + 10 * k]) } : {},
    eyeStyle: showFace ? P.eyes : 'none',
    eyeMat: 'nut',
    mouth: showFace && P.eyes === 'big' ? { p: K.T([0, cy - 1.4 * k, f + 6.4 * k]), c: fc } : undefined,
  };
}

// ---------------------------------------------------------------- Rindenwicht

/** Lebender Baumstumpf: geschnitztes Gesicht, Moos und Baumpilz, Wurzelbeine, schwere Astarme. */
function rindenwicht(P: Pose, k = 1): Figure {
  const K = new Kit(P.fall * 1.45, P.lean * 0.7, 4 * k);
  const lift = P.lift * 0.6 * k, f = P.fwd * k;
  const base = 4 * k + lift, top = base + 20 * k * P.sy;
  const gB = K.G();
  // Stumpf: Kugelkette, oben gerade abgeschnitten (sonst wäre er oben rund)
  const cut = K.T([0, top, f])[1];
  for (let y = base; y <= top; y += 2.4 * k) {
    const r = lerp(9.4, 8.2, (y - base) / (top - base)) * k;
    K.E([0, y, f], [r, r, r * 0.98], barkAt(0, f, 7), gB, { clip: (p) => p[1] > cut });
  }
  // Schnittfläche oben mit Jahresringen, darauf Moos
  K.E([0, top + 0.2 * k, f], [8.2 * k, 1.2 * k, 8.2 * k], (p) => (Math.sin(Math.hypot(p[0], p[2] - f) * 1.6 / k) > 0.5 ? 'ringDark' : 'ring'), gB);
  const gM = K.G();
  for (const [x, z, r] of [[-3, -2, 3.2], [2, -3, 2.6], [-4.5, 2, 2.2], [3.5, 1.5, 1.8]] as const) K.S([x * k, top + 1 * k, f + z * k], r * k, x < 0 ? 'moss' : 'mossHi', gM);
  // Baumpilz an der Seite
  K.E([-8.6 * k, base + 9 * k, f + 2 * k], [3.4 * k, 1.1 * k, 2.6 * k], 'fungus', gM);
  K.E([-8.2 * k, base + 6 * k, f + 3 * k], [2.4 * k, 0.9 * k, 2 * k], 'fungus', gM);
  // Gesicht: tiefe Augenhöhlen und ein Mund aus einem Spalt
  const fy = base + 12.5 * k;
  // glatt geschnitzte Gesichtsfläche, darauf Augen, Brauenwulst und Mund
  K.E([0, fy - 0.4 * k, f + 7.6 * k], [6.2 * k, 5.4 * k, 2.2 * k], 'face', gB);
  K.E([0, fy + 2.6 * k, f + 8.9 * k], [5.6 * k, 1.1 * k, 1.4 * k], 'barkDark', gB);
  K.E([0, fy - 3 * k, f + 9.1 * k], [3.2 * k, 1.2 * k, 1.0 * k], P.eyes === 'big' ? 'hole' : 'barkDark', gB);
  // Arme: dicke Äste mit kleinen Zweigfingern
  const gA = K.G();
  for (const sd of [-1, 1]) {
    const sh: Vec3 = [sd * 8 * k, base + 15 * k, f];
    const swing = Math.sin((P.step / 6) * Math.PI * 2) * sd;
    const hand: Vec3 = P.arm === 1 ? [sd * 9 * k, top + 8 * k, f - 3 * k] : P.arm === 2 ? [sd * 6 * k, base + 2 * k, f + 11 * k] : [sd * 13 * k, base + 6 * k + Math.abs(swing) * k, f + swing * 2 * k];
    K.chain(sh, hand, 2.6 * k, 1.8 * k, barkAt(sd * 10 * k, f, 3), gA);
    for (const [dx, dy, dz] of [[1.8, 2.2, 0.6], [2.4, -0.4, 1.2], [0.6, -2, 2]] as const) K.chain(hand, [hand[0] + sd * dx * k, hand[1] + dy * k, hand[2] + dz * k], 0.9 * k, 0.6 * k, 'bark', gA);
    // ein Blatt am Arm
    K.E([sh[0] + sd * 2 * k, sh[1] + 2.6 * k, f - 1 * k], [1.8 * k, 0.6 * k, 2.6 * k], 'leafAutumn', gA, { roll: sd * 0.6 });
  }
  // Wurzelbeine: je Seite zwei, die im Schritt abwechselnd greifen
  const gF = K.G();
  for (const [sd, front] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) {
    const ph = (P.step / 6) * Math.PI * 2 + (sd * front > 0 ? Math.PI : 0);
    const up = P.step ? Math.max(0, Math.sin(ph)) * 2 * k : 0;
    const foot: Vec3 = [sd * 10 * k, 1.2 * k + up, f + front * 5 * k + (P.step ? Math.cos(ph) * 2 * k : 0)];
    K.chain([sd * 6 * k, base + 2 * k, f + front * 3 * k], [sd * 9 * k, 4 * k + up, foot[2] - front * 1 * k], 2.4 * k, 1.8 * k, 'bark', gF);
    K.chain([sd * 9 * k, 4 * k + up, foot[2] - front * 1 * k], foot, 1.8 * k, 1.1 * k, 'barkDark', gF);
  }
  const fc: Vec3 = K.T([0, fy, f]);
  const showFace = P.eyes !== 'none';
  return {
    prims: K.prims,
    eyes: showFace ? [-1, 1].map((sd) => ({ p: K.T([sd * 2.8 * k, fy + 0.4 * k, f + 9.6 * k]), c: fc })) : [],
    mats: { ...WOOD_MATS(), face: mat([30, 28, 40]) },
    anchor: 0,
    weaponG: new Set(),
    fx: P.star ? { star: K.T([4 * k, base + 2 * k, f + 14 * k]) } : {},
    eyeStyle: showFace ? P.eyes : 'none',
    eyeMat: 'face',
    eyeScale: 2,
  };
}

// ---------------------------------------------------------------- Moosknorz

/** Liegender, bemooster Stamm auf vier Wurzelbeinen, vorn das Gesicht in der Schnittfläche. Heilt sich in Ruhe. */
function moosknorz(P: Pose, k = 1): Figure {
  const K = new Kit(P.fall * 1.25, 0, 0);
  const lift = P.lift * 0.5 * k, f = P.fwd * k;
  const cy = 10 * k * P.sy + lift, L = 10 * k, R = 6.6 * k;
  const nod = P.lean * 3 * k;
  const gB = K.G();
  // Stamm längs (z); oben Moos, unten Rinde
  const logMat: MatSpec = (p) => {
    if (p[1] > cy + R * 0.45) return Math.sin(p[0] * 1.3 / k + p[2] * 0.7 / k) > 0.2 ? 'mossHi' : 'moss';
    const v = Math.sin(p[2] * 0.9 / k + Math.sin(p[0] * 0.8 / k) * 1.4);
    return v > 0.6 ? 'barkDark' : 'bark';
  };
  K.chain([0, cy, f - L], [0, cy + nod * 0.4, f + L], R, R * 0.96, logMat, gB);
  // Schnittfläche vorn mit Jahresringen: hier sitzt das Gesicht
  const fz = f + L + R * 0.9;
  K.E([0, cy + nod * 0.4, fz - 0.4 * k], [R * 0.9, R * 0.9, 0.9 * k], (p) => (Math.sin(Math.hypot(p[0], p[1] - cy - nod * 0.4) * 1.5 / k) > 0.55 ? 'ringDark' : 'ring'), gB);
  // Moospolster, Farnwedel und ein paar Pilze auf dem Rücken
  const gM = K.G();
  for (const [z, x, r] of [[-7, -2, 3.4], [-1, 2.4, 3.8], [5, -1.5, 3.2], [8, 2, 2.4]] as const) K.S([x * k, cy + R * 0.82, f + z * k], r * k, z > 0 ? 'mossHi' : 'moss', gM);
  for (let i = 0; i < 5; i++) {
    const z = (-6 + i * 3) * k, sway = P.rustle * Math.sin(i * 1.9) * 0.3;
    K.E([(i % 2 ? 2 : -2) * k, cy + R + 3 * k, f + z], [1.3 * k, 4.6 * k, 0.6 * k], i % 2 ? 'leaf' : 'leafHi', gM, { roll: (i % 2 ? -0.5 : 0.5) + sway, yaw: i * 0.7 });
  }
  K.E([-4.5 * k, cy + R * 0.3, f - 3 * k], [2.6 * k, 0.9 * k, 2 * k], 'fungus', gM);
  K.S([3 * k, cy + R + 1.4 * k, f + 2 * k], 1.4 * k, 'fungus', gM);
  // Vier Wurzelbeine
  const gF = K.G();
  for (const [sd, front] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) {
    const ph = (P.step / 6) * Math.PI * 2 + (sd * front > 0 ? Math.PI : 0);
    const up = P.step ? Math.max(0, Math.sin(ph)) * 2.4 * k : 0;
    const z0 = f + front * 6 * k;
    const foot: Vec3 = [sd * 7.5 * k, 1 * k + up, z0 + (P.step ? Math.cos(ph) * 2.4 * k : 0) + (P.arm === 2 && front > 0 ? 2 * k : 0)];
    K.chain([sd * 4.5 * k, cy - 3 * k, z0], [sd * 7 * k, 4 * k + up, foot[2]], 2.0 * k, 1.6 * k, 'bark', gF);
    K.chain([sd * 7 * k, 4 * k + up, foot[2]], foot, 1.6 * k, 1.1 * k, 'barkDark', gF);
  }
  const fc: Vec3 = K.T([0, cy + nod * 0.4, f + L]);
  const showFace = P.eyes !== 'none';
  return {
    prims: K.prims,
    eyes: showFace ? [-1, 1].map((sd) => ({ p: K.T([sd * 2.2 * k, cy + nod * 0.4 + 1.2 * k, fz + 0.5 * k]), c: fc })) : [],
    mats: WOOD_MATS(),
    anchor: 0,
    weaponG: new Set(),
    fx: P.star ? { star: K.T([0, cy, fz + 4 * k]) } : {},
    eyeStyle: showFace ? P.eyes : 'none',
    eyeMat: 'ring',
    eyeScale: 2,
    mouth: showFace && P.eyes === 'big' ? { p: K.T([0, cy + nod * 0.4 - 2.2 * k, fz + 0.5 * k]), c: fc } : undefined,
  };
}

// ---------------------------------------------------------------- Der Altknorr

/** Familienboss: eine uralte, wandelnde Eiche. Glühende Augen in Astlöchern, Bart aus Moos, breite Krone. */
function altknorr(P: Pose): Figure {
  const k = 1;
  const K = new Kit(P.fall * 1.3, P.lean * 0.5, 10);
  const lift = P.lift * 0.6, f = P.fwd * 2;
  const base = 8 + lift, top = base + 62 * P.sy;
  const gB = K.G();
  // Stamm: unten breit, oben schmaler, leicht gedreht
  K.chain([0, base, f], [2, top, f - 2], 17, 12, barkAt(0, f, 8), gB);
  // Gesicht: zwei Astlöcher mit Glut darin, darunter ein Mund-Spalt, Moosbart
  const fy = base + 40;
  for (const sd of [-1, 1]) {
    K.E([sd * 6, fy, f + 14], [4.2, 3.4, 2.4], 'hole', gB);
    if (P.eyes !== 'none') K.E([sd * 6, fy - (P.eyes === 'shut' ? 0.8 : 0), f + 15.2], [2.0, P.eyes === 'shut' ? 0.5 : 1.8, 1.4], 'ember', gB);
    // Brauen aus Rindenwülsten
    K.E([sd * 6.4, fy + 4.6, f + 14.6], [5.2, 1.6, 2.2], 'barkDark', gB, { roll: sd * 0.25 });
  }
  K.E([0, fy - 10, f + 14.4], [6, P.arm === 2 ? 2.6 : 1.4, 2.2], 'hole', gB);
  const gM = K.G();
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 2.6, len = 7 + (3 - Math.abs(i - 3)) * 2.4;
    K.chain([x, fy - 13, f + 14.6], [x * 1.1, fy - 13 - len, f + 15.4 + Math.sin(i + P.rustle) * 0.8], 2.0, 1.0, i % 2 ? 'moss' : 'mossHi', gM);
  }
  // Krone: viele Laubballen, ein paar Herbstblätter
  const gC = K.G();
  const crown: [number, number, number, number][] = [[0, 22, 0, 24], [-20, 12, 4, 16], [20, 14, -2, 17], [-10, 30, -6, 15], [12, 28, 6, 14], [0, 8, 14, 13], [-24, 2, -8, 11], [24, 4, 8, 11], [0, 36, 2, 10]];
  crown.forEach(([x, y, z, r], i) => {
    const sway = Math.sin(i * 1.3) * P.rustle * 1.4;
    const m: MatSpec = (p) => {
      const n = Math.sin(p[0] * 0.55 + i) * Math.sin(p[1] * 0.6 - i) * Math.sin(p[2] * 0.5 + i * 2);
      if (n > 0.8) return 'leafAutumn';
      return p[1] > top + y + r * 0.35 ? 'leafHi' : n < -0.35 ? 'leafDark' : 'leaf';
    };
    K.S([x * 1.3 + sway, top + y * 1.15, f - 2 + z * 1.2], r * 1.3, m, gC);
  });
  // Arme: knorrige Äste mit Zweighänden
  const gA = K.G();
  for (const sd of [-1, 1]) {
    const sh: Vec3 = [sd * 13, base + 52, f];
    const swing = Math.sin((P.step / 6) * Math.PI * 2) * sd;
    const smash = P.arm === 2;
    const elbow: Vec3 = P.arm === 1 ? [sd * 28, base + 72, f - 6] : smash ? [sd * 22, base + 34, f + 18] : [sd * 30, base + 40, f + swing * 4];
    const hand: Vec3 = P.arm === 1 ? [sd * 24, base + 92, f - 10] : smash ? [sd * 14, base + 4, f + 30] : [sd * 34, base + 22, f + 4 + swing * 6];
    K.chain(sh, elbow, 6, 4.4, barkAt(sd * 20, f, 3), gA);
    K.chain(elbow, hand, 4.4, 3.2, 'bark', gA);
    for (const [dx, dy, dz] of [[4, 5, 1], [6, 0, 3], [3, -5, 4], [-1, -6, 3]] as const) K.chain(hand, [hand[0] + sd * dx, hand[1] + dy, hand[2] + dz], 1.8, 1.0, 'barkDark', gA);
    // Laubbüschel am Ellbogen
    K.S([elbow[0] + sd * 2, elbow[1] + 5, elbow[2] - 2], 6, 'leaf', gA);
  }
  // Wurzelbeine: vier dicke Wurzeln, beim Gehen hebt sich je eine
  const gF = K.G();
  for (const [ax, az] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) {
    const ph = (P.step / 6) * Math.PI * 2 + (ax * az > 0 ? Math.PI : 0);
    const up = P.step ? Math.max(0, Math.sin(ph)) * 5 : 0;
    const knee: Vec3 = [ax * 20, 12 + up, f + az * 10];
    const foot: Vec3 = [ax * 28, 2 + up * 0.5, f + az * 16 + (P.step ? Math.cos(ph) * 4 : 0)];
    K.chain([ax * 9, base + 6, f + az * 5], knee, 6.5, 4.8, 'bark', gF);
    K.chain(knee, foot, 4.8, 2.4, 'barkDark', gF);
  }
  void k;
  return {
    prims: K.prims,
    eyes: [],
    mats: WOOD_MATS(),
    anchor: 0,
    weaponG: new Set(),
    fx: P.star ? { star: K.T([14, base + 4, f + 34]) } : {},
    eyeStyle: 'none',
  };
}

// ---------------------------------------------------------------- Liste

export interface HolzKind {
  name: string;
  level: number;
  build: (P: Pose) => Figure;
  shadow: number;
  boss?: boolean;
}
export const HOLZ_KINDS: Record<HolzId, HolzKind> = {
  zweigling: { name: 'Zweigling', level: 7, build: (P) => zweigling(P, 1.45), shadow: 3 },
  eichling: { name: 'Eichling', level: 9, build: (P) => eichling(P, 1.4), shadow: 3.4 },
  rindenwicht: { name: 'Rindenwicht', level: 12, build: (P) => rindenwicht(P, 1.3), shadow: 5.6 },
  moosknorz: { name: 'Moosknorz', level: 14, build: (P) => moosknorz(P, 1.35), shadow: 6.2 },
  altknorr: { name: 'Der Altknorr', level: 22, build: (P) => altknorr(P), shadow: 13, boss: true },
};
export const HOLZ_BOSS_SIZE = { w: 230, h: 210, originX: 115 };

const HOLZ_MS: Record<MonsterAnim, number[]> = {
  idle: [420, 320, 420, 320],
  move: [120, 120, 120, 120, 120, 120],
  attack: [220, 240, 90, 380],
  hurt: [140, 200],
  die: [160, 200, 220, 260, 700],
};
const slower = (ms: Record<MonsterAnim, number[]>, f: number): Record<MonsterAnim, number[]> =>
  Object.fromEntries(Object.entries(ms).map(([a, v]) => [a, v.map((x) => Math.round(x * f))])) as Record<MonsterAnim, number[]>;

export const HOLZ_MONSTERS: Record<string, MonsterDef> = Object.fromEntries(
  (Object.entries(HOLZ_KINDS) as [HolzId, HolzKind][]).map(([id, kd]) => [
    id,
    {
      ms: kd.boss ? slower(HOLZ_MS, 1.6) : id === 'rindenwicht' || id === 'moosknorz' ? slower(HOLZ_MS, 1.3) : HOLZ_MS,
      build: (a: MonsterAnim, f: number) => kd.build(POSES[a][Math.min(f, POSES[a].length - 1)]),
      // `kd.shadow` ist in Bildpixeln (für den Laubhaufen); der Bodenschatten will ein Maß wie bei Käfern und Pilzen
      shadow: kd.shadow * 0.24,
      size: kd.boss ? HOLZ_BOSS_SIZE : undefined,
    },
  ]),
);

/** Bild mit eigener Haltung (Vorschau: Eichel werfen, Wurzeln, Erscheinen) */
export const holzPose = (id: HolzId, o: Partial<Pose>): Figure => HOLZ_KINDS[id].build(Q(o));
