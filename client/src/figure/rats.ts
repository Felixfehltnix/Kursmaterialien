// Die Ratten aus den Abwasserkanälen unter Perseia: Kanalratte, Rattenläufer, Pestratte und als
// Familienboss der Rattenkönig – ein Knäuel aus Ratten, deren Schwänze in der Mitte verknotet sind.
// Gleiche Bauweise wie die anderen Gegner: Kugeln und Ellipsoide, in fünf Richtungen in Pixel
// gerendert. y nach oben (Boden bei 0), z nach vorn, Maße in Pixeln.
// Kennzeichen der Familie: Fell mit hellerem Bauch, rosa Nase, Ohren, Pfoten und Schwanz, kleine
// Knopfaugen; sie trippeln schnell und springen beim Beißen vor.

import type { MonsterAnim, MonsterDef } from './monsters.js';
import { type Figure, type MatSpec, type Material, type Prim, type Vec3, lerp, ramp } from './render.js';

type HSL = [number, number, number];
const mat = (c: HSL, x: Partial<Material> = {}): Material => ({ r: ramp(c[0], c[1], c[2]), ...x });

export type RatId = 'kanalratte' | 'rattenlaeufer' | 'pestratte' | 'rattenkoenig';

/** Haltung in einem Bild */
interface Pose {
  sy: number;
  lift: number;
  /** ganzer Körper nach vorn (Sprung beim Biss) */
  fwd: number;
  /** Schrittphase 0–5 */
  step: number;
  /** Kopf: 0 normal, 1 hoch (wittern, ausholen), 2 vorgestoßen mit offenem Maul */
  bite: number;
  /** Umkippen 0–1 */
  fall: number;
  eyes: 'big' | 'shut' | 'none';
  star?: boolean;
  /** Schwanz pendelt */
  sway: number;
  /** Schnuppern: Nase zuckt */
  sniff: number;
}
const Q = (o: Partial<Pose> = {}): Pose => ({ sy: 1, lift: 0, fwd: 0, step: 0, bite: 0, fall: 0, eyes: 'big', sway: 0, sniff: 0, ...o });
const POSES: Record<MonsterAnim, Pose[]> = {
  idle: [Q(), Q({ sniff: 1, sway: 0.5 }), Q({ bite: 1, sniff: 0.5, sway: 1 }), Q({ sy: 0.98, sway: 0.3 })],
  move: [0, 1, 2, 3, 4, 5].map((s) => Q({ step: s, lift: Math.abs(Math.sin((s / 6) * Math.PI * 2)) * 0.9, sy: s % 3 === 0 ? 0.96 : 1.02, sway: Math.sin((s / 6) * Math.PI * 2) })),
  attack: [Q({ bite: 1, sy: 0.94, fwd: -1 }), Q({ bite: 1, sy: 0.9, fwd: -1.5 }), Q({ bite: 2, fwd: 4, lift: 1.6 }), Q({ bite: 2, fwd: 4.5, star: true })],
  hurt: [Q({ eyes: 'shut', sy: 0.9, fwd: -1.5, sway: 1.5 }), Q({ eyes: 'shut', fwd: -0.5, sway: -0.6 })],
  die: [Q({ eyes: 'shut', sy: 0.92 }), Q({ fall: 0.3, eyes: 'shut' }), Q({ fall: 0.65, eyes: 'shut' }), Q({ fall: 0.9, eyes: 'none' }), Q({ fall: 1, eyes: 'none' })],
};

/** Baukasten: sammelt Kugeln und Ellipsoide; kippt beim Umfallen alles um den Fußpunkt zur Seite */
export class Kit {
  prims: Prim[] = [];
  private gid = 0;
  constructor(private readonly fallA: number, private readonly ox = 0, private readonly oz = 0, private readonly yaw = 0, private readonly raise = 0) {}
  G(): number {
    return ++this.gid;
  }
  /** Drehen um die Hochachse (Ratten im Knäuel), Versatz, dann Umkippen zur Seite */
  T(p: Vec3): Vec3 {
    let [x, y, z] = p;
    if (this.yaw) [x, z] = [x * Math.cos(this.yaw) + z * Math.sin(this.yaw), -x * Math.sin(this.yaw) + z * Math.cos(this.yaw)];
    x += this.ox;
    z += this.oz;
    if (this.fallA) {
      const a = this.fallA;
      [x, y] = [x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a)];
    }
    // liegt die Figur, wird sie so weit gehoben, dass sie auf dem Boden ruht
    return [x, y + this.raise, z];
  }
  S(c: Vec3, r: number, m: MatSpec, g: number): void {
    this.prims.push({ t: 's', c: this.T(c), r, m, g });
  }
  E(c: Vec3, R: Vec3, m: MatSpec, g: number, o: { clip?: (p: Vec3) => boolean; roll?: number; yaw?: number } = {}): void {
    this.prims.push({ t: 'e', c: this.T(c), R, m, g, clip: o.clip, roll: (o.roll ?? 0) + this.fallA, yaw: (o.yaw ?? 0) + this.yaw });
  }
  chain(a: Vec3, b: Vec3, r1: number, r2: number, m: MatSpec, g: number): void {
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (Math.min(r1, r2) * 0.5)));
    for (let i = 0; i <= n; i++) this.S([lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n), lerp(a[2], b[2], i / n)], lerp(r1, r2, i / n), m, g);
  }
  poly(pts: Vec3[], r1: number, r2: number, m: MatSpec, g: number): void {
    const n = pts.length - 1;
    for (let i = 0; i < n; i++) this.chain(pts[i], pts[i + 1], lerp(r1, r2, i / n), lerp(r1, r2, (i + 1) / n), m, g);
  }
}

/** Farben einer Rattenart */
interface RatLook {
  fur: HSL;
  furDark: HSL;
  belly: HSL;
  skin: HSL;
  /** Pestratte: kahle Stellen und grünliche Beulen */
  pest?: boolean;
  /** Rattenläufer: Diebesbündel auf dem Rücken */
  bundle?: boolean;
  /** schlank und hochbeinig (Läufer) statt rundlich */
  lean?: boolean;
}

const RAT_MATS = (L: RatLook): Record<string, Material> => ({
  fur: mat(L.fur),
  furDark: mat(L.furDark),
  belly: mat(L.belly),
  skin: mat(L.skin),
  skinDark: mat([L.skin[0], L.skin[1], L.skin[2] - 14]),
  nose: mat([350, 52, 64], { shine: true }),
  tooth: mat([48, 40, 86]),
  mouth: mat([350, 40, 22]),
  whisker: mat([40, 10, 80]),
  claw: mat([30, 16, 30]),
  cloth: mat([20, 40, 40], { edge: true }),
  clothDark: mat([18, 40, 28], { edge: true }),
  rope: mat([38, 40, 52]),
  pest: mat([84, 40, 40]),
  pestHi: mat([80, 60, 56], { shine: true }),
  bald: mat([350, 22, 58]),
  gold: mat([44, 80, 54], { shine: true }),
  goldDark: mat([38, 70, 36], { shine: true }),
  gem: mat([350, 70, 46], { shine: true }),
  knot: mat([356, 20, 46]),
  knotDark: mat([354, 18, 33]),
  eye: mat([260, 20, 8]),
});

/** Eine Ratte in den Baukasten setzen; gibt Augen- und Mundpunkte zurück. */
function ratInto(K: Kit, P: Pose, L: RatLook, k: number, gBase: () => number): { eyes: Vec3[]; mouth: Vec3; face: Vec3; star: Vec3 } {
  const f = P.fwd * k, lift = P.lift * k;
  const legLen = L.lean ? 4.4 : 3.4;
  const by = (legLen + 4) * k * P.sy + lift;
  // Rücken buckelt hinten, Kopf vorn etwas tiefer; beim Wittern hebt sich der Kopf
  const headUp = P.bite === 1 ? 2.4 : P.bite === 2 ? -0.8 : 0;
  const headFwd = P.bite === 2 ? 1.6 : 0;
  const gB = gBase();
  const furMat = (cy: number): MatSpec => (p) => {
    if (p[1] < cy - 2.2 * k) return 'belly';
    if (L.pest) {
      const n = Math.sin(p[0] * 1.3 / k + 1) * Math.sin(p[2] * 0.9 / k + 2) * Math.sin(p[1] * 1.1 / k);
      if (n > 0.55) return 'bald';
    }
    // Fellstriche: dunklere Streifen längs über den Rücken
    return Math.sin(p[0] * 2.2 / k + Math.sin(p[2] * 0.5 / k) * 1.2) > 0.7 ? 'furDark' : 'fur';
  };
  const bodyR: Vec3 = L.lean ? [4.2 * k, 4.0 * k, 7.6 * k] : [5.0 * k, 4.6 * k, 7.4 * k];
  K.E([0, by, f], bodyR, furMat(by), gB);
  // Hinterteil: rund und etwas höher
  K.E([0, by + 0.8 * k, f - 4.2 * k], [bodyR[0] * 1.05, bodyR[1] * 1.02, 4.6 * k], furMat(by), gB);
  if (L.pest) {
    for (const [x, y, z, r] of [[2.6, 3.2, -2, 1.3], [-3, 2.4, 1.5, 1.1], [1, 4.4, 2.8, 0.9], [-1.8, 4, -4.4, 1.2]] as const) K.S([x * k, by + y * k, f + z * k], r * k, (p) => (p[1] > by + y * k + r * k * 0.3 ? 'pestHi' : 'pest'), gB);
  }
  // Kopf und Schnauze
  const gH = gBase();
  const hz = f + 7.6 * k + headFwd * k, hy = by + 1.2 * k + headUp * k;
  K.E([0, hy, hz], [3.7 * k, 3.4 * k, 4.2 * k], furMat(hy), gH);
  const sz = hz + 3.8 * k + (P.sniff ? 0.3 * k : 0), sy = hy - 0.9 * k;
  K.E([0, sy, sz], [2.1 * k, 1.9 * k, 2.8 * k], furMat(sy + 0.6 * k), gH);
  K.S([0, sy + 0.5 * k, sz + 2.6 * k + P.sniff * 0.25 * k], 0.95 * k, 'nose', gH);
  // Maul: beim Biss offen mit Nagezähnen
  if (P.bite === 2) {
    K.E([0, sy - 1.6 * k, sz + 1.0 * k], [1.5 * k, 0.8 * k, 1.8 * k], 'mouth', gH);
    K.E([0, sy - 0.8 * k, sz + 2.2 * k], [0.8 * k, 1.0 * k, 0.45 * k], 'tooth', gH);
    K.E([0, sy - 2.4 * k, sz + 1.6 * k], [0.7 * k, 0.6 * k, 0.4 * k], 'tooth', gH);
  } else K.E([0, sy - 1.2 * k, sz + 2.0 * k], [0.5 * k, 0.6 * k, 0.35 * k], 'tooth', gH);
  // Schnurrhaare
  for (const sd of [-1, 1]) {
    for (const dy of [0.2, -0.5]) K.chain([sd * 1.4 * k, sy + dy * k, sz + 1.4 * k], [sd * 4.6 * k, sy + dy * 1.8 * k + 0.4 * k, sz + 0.4 * k], 0.22 * k, 0.18 * k, 'whisker', gH);
  }
  // Ohren: rund, außen Fell, innen rosa
  const gE = gBase();
  for (const sd of [-1, 1]) {
    const ex = sd * 2.7 * k, ey = hy + 3.2 * k, ez = hz - 0.8 * k;
    K.E([ex, ey, ez], [1.9 * k, 2.1 * k, 0.8 * k], 'furDark', gE, { roll: -sd * 0.35, yaw: sd * 0.3 });
    K.E([ex + sd * 0.1 * k, ey - 0.1 * k, ez + 0.45 * k], [1.3 * k, 1.5 * k, 0.5 * k], 'skin', gE, { roll: -sd * 0.35, yaw: sd * 0.3 });
  }
  // Beine: vier kurze, im Trippelschritt über Kreuz
  const gF = gBase();
  for (const [sd, front] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) {
    const ph = (P.step / 6) * Math.PI * 2 + (sd * front > 0 ? Math.PI : 0);
    const up = P.step ? Math.max(0, Math.sin(ph)) * 1.8 * k : 0;
    const z0 = f + (front > 0 ? 4.2 : -4.4) * k;
    const fz = z0 + (P.step ? Math.cos(ph) * 2.0 * k : 0) + (P.bite === 2 && front > 0 ? 1.6 * k : 0);
    const hipY = by - (front > 0 ? 1.6 : 1.0) * k;
    K.chain([sd * (bodyR[0] - 1.6 * k), hipY, z0], [sd * (bodyR[0] - 1.2 * k), 1.0 * k + up, fz], (front > 0 ? 1.2 : 1.6) * k, 0.8 * k, 'fur', gF);
    K.E([sd * (bodyR[0] - 1.1 * k), 0.6 * k + up, fz + 0.9 * k], [1.0 * k, 0.55 * k, 1.5 * k], 'skin', gF);
  }
  // Schwanz: lang, nackt, geringelt; pendelt beim Laufen
  const gT = gBase();
  const tail: Vec3[] = [];
  const len = (L.pest ? 18 : 15) * k;
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const swing = Math.sin(t * 2.4 + 0.6) * (2 + P.sway * 2.4) * k * t;
    tail.push([swing + Math.sin(t * 3) * 1.4 * k * t, lerp(by - 0.6 * k, 0.8 * k, Math.min(1, t * 1.7)), f - 8.6 * k - t * len]);
  }
  K.poly(tail, 1.05 * k, 0.32 * k, (p) => (Math.sin(p[2] * 2.6 / k) > 0.6 ? 'skinDark' : 'skin'), gT);
  // Rattenläufer: Diebesbündel auf dem Rücken, mit Strick verschnürt
  if (L.bundle) {
    const gK = gBase();
    const bc: Vec3 = [0.6 * k, by + bodyR[1] + 1.6 * k, f - 2.4 * k];
    K.E(bc, [3.0 * k, 2.4 * k, 3.2 * k], (p) => (Math.sin(p[0] * 2.4 / k + p[2] * 1.2 / k) > 0.55 ? 'clothDark' : 'cloth'), gK);
    K.E([bc[0], bc[1] + 1.8 * k, bc[2]], [1.4 * k, 1.2 * k, 1.0 * k], 'cloth', gK);
    K.chain([bc[0] - 3 * k, bc[1] - 0.2 * k, bc[2]], [bc[0] + 3 * k, bc[1] - 0.2 * k, bc[2]], 0.4 * k, 0.4 * k, 'rope', gK);
    K.chain([bc[0], bc[1] + 1.2 * k, bc[2] + 0.4 * k], [-1.6 * k, by + 2 * k, f + 3 * k], 0.35 * k, 0.35 * k, 'rope', gK);
  }
  return {
    eyes: [-1, 1].map((sd) => [sd * 1.9 * k, hy + 1.0 * k, hz + 3.1 * k] as Vec3),
    mouth: [0, sy - 1.6 * k, sz + 2.0 * k],
    face: [0, hy, hz],
    star: [0, sy, sz + 6 * k],
  };
}

const LOOKS: Record<Exclude<RatId, 'rattenkoenig'>, RatLook & { k: number }> = {
  // graubraun, rundlich, mit hellem Bauch – die gewöhnliche Kanalratte
  kanalratte: { k: 1.9, fur: [30, 12, 38], furDark: [28, 14, 28], belly: [34, 18, 64], skin: [352, 34, 66] },
  // schlank, sandbraun, hochbeinig – trägt ein Diebesbündel auf dem Rücken
  rattenlaeufer: { k: 1.8, fur: [32, 36, 44], furDark: [28, 36, 32], belly: [38, 40, 70], skin: [354, 40, 68], bundle: true, lean: true },
  // groß, olivgrau, kahle Stellen und grünliche Beulen
  pestratte: { k: 2.35, fur: [66, 10, 30], furDark: [70, 12, 21], belly: [60, 12, 48], skin: [350, 22, 56], pest: true },
};

function rat(id: Exclude<RatId, 'rattenkoenig'>, P: Pose): Figure {
  const L = LOOKS[id];
  const K = new Kit(P.fall * 1.5);
  const r = ratInto(K, P, L, L.k, () => K.G());
  const fc = K.T(r.face);
  const show = P.eyes !== 'none';
  return {
    prims: K.prims,
    eyes: show ? r.eyes.map((p) => ({ p: K.T(p), c: fc })) : [],
    mats: RAT_MATS(L),
    anchor: 0,
    weaponG: new Set(),
    fx: P.star ? { star: K.T(r.star) } : {},
    eyeStyle: show ? P.eyes : 'none',
    eyeMat: 'fur',
  };
}

// ---------------------------------------------------------------- Der Rattenkönig

/**
 * Familienboss: sieben Ratten, deren Schwänze in der Mitte zu einem dicken Knoten verwachsen sind.
 * Ringsum schauen sie in alle Richtungen; die größte sitzt oben auf dem Knoten und trägt eine
 * schiefe Krone aus einem alten Messingring. Beim Laufen wuselt das ganze Knäuel durcheinander.
 */
function rattenkoenig(P: Pose): Figure {
  const L: RatLook = { fur: [26, 14, 32], furDark: [24, 16, 22], belly: [30, 18, 52], skin: [352, 28, 58] };
  /** Maßstab des ganzen Knäuels */
  const S = 2.1;
  const prims: Prim[] = [];
  let g = 0;
  const G = (): number => ++g;
  const fall = P.fall * 1.3;
  // Knoten: sieben Schwänze winden sich in der Mitte zu einem verdrehten Strang nach oben
  const knot = new Kit(fall);
  const kz = P.fwd * 0.6 * S, ky = P.lift * S;
  const gK = G();
  const knotMat: MatSpec = (p) => (Math.sin(p[1] * 1.6 / S + Math.atan2(p[2] - kz, p[0]) * 3) > 0.45 ? 'knotDark' : 'knot');
  for (let i = 0; i < 7; i++) {
    const a0 = (i / 7) * Math.PI * 2;
    const pts: Vec3[] = [];
    for (let s2 = 0; s2 <= 12; s2++) {
      const t = s2 / 12, b = a0 + t * 3.4 + Math.sin(P.step + i) * 0.1;
      const rr = lerp(10.5, 2.2, t) * S + Math.sin(t * 9 + i * 1.7) * 0.8 * S;
      pts.push([Math.cos(b) * rr, ky + lerp(2.4, 14, Math.pow(t, 0.8)) * S, kz + Math.sin(b) * rr]);
    }
    knot.poly(pts, 1.5 * S, 1.2 * S, knotMat, gK);
  }
  // oben ein dicker Knoten, aus dem die Schwanzspitzen herausstehen
  const kc: Vec3 = [0, ky + 15 * S, kz];
  for (const [x, y, z, r] of [[0, 0, 0, 3.4], [-1.8, 1.2, 0.8, 2.4], [1.9, 0.8, -0.6, 2.5], [0.4, 2.2, -1.4, 2.2]] as const) knot.S([kc[0] + x * S, kc[1] + y * S, kc[2] + z * S], r * S, knotMat, gK);
  for (let i = 0; i < 5; i++) {
    const b = (i / 5) * Math.PI * 2 + 0.5;
    const tip: Vec3 = [kc[0] + Math.cos(b) * 6 * S, kc[1] + (1.5 + Math.sin(i * 2.3 + P.sway) * 1.5) * S, kc[2] + Math.sin(b) * 5 * S];
    knot.poly([[kc[0] + Math.cos(b) * 2.6 * S, kc[1] + 1.2 * S, kc[2] + Math.sin(b) * 2.2 * S], [tip[0] * 0.8, tip[1] + 1.4 * S, tip[2] * 0.8], tip], 0.9 * S, 0.35 * S, 'knot', gK);
  }
  prims.push(...knot.prims);
  // sieben Ratten im Kreis, jede schaut nach außen; die vorderen sind etwas größer
  const eyes: { p: Vec3; c: Vec3 }[] = [];
  let star: Vec3 | undefined;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + Math.PI / 2;
    const front = Math.sin(a);
    const k = (0.9 + Math.max(0, front) * 0.2) * S;
    const yaw = Math.PI / 2 - a;
    const ox = Math.cos(a) * 11.5 * S, oz = Math.sin(a) * 11.5 * S + kz;
    // jede Ratte zappelt etwas anders; die vorderen beißen mit
    const own: Pose = { ...P, step: P.step ? (P.step + i) % 6 : 0, sway: P.sway + Math.sin(i * 2.1), bite: P.bite === 2 && front > 0.4 ? 2 : P.bite === 1 ? (i % 2 ? 1 : 0) : 0, fwd: P.bite === 2 && front > 0.4 ? 2 : 0, fall: 0 };
    const K = new Kit(fall, ox, oz, yaw);
    const r = ratInto(K, own, L, k, G);
    prims.push(...K.prims);
    if (P.eyes !== 'none') for (const p of r.eyes) eyes.push({ p: K.T(p), c: K.T(r.face) });
    if (P.star && front > 0.95) star = K.T(r.star);
  }
  // Krone: ein alter Messingring mit Zacken, schief auf dem Knoten, vorn ein roter Stein
  const gC = G();
  const cr = 4.0 * S, hc: Vec3 = [kc[0], kc[1] + 3.6 * S, kc[2]];
  const tilt = 0.18;
  const ringPt = (b: number, rad: number, h: number): Vec3 => knot.T([hc[0] + Math.cos(b) * rad, hc[1] + h + Math.cos(b) * tilt * rad, hc[2] + Math.sin(b) * rad]);
  for (let s2 = 0; s2 < 22; s2++) prims.push({ t: 's', c: ringPt((s2 / 22) * Math.PI * 2, cr, 0), r: 0.5 * S, m: s2 % 2 ? 'gold' : 'goldDark', g: gC });
  for (let s2 = 0; s2 < 6; s2++) {
    const b = (s2 / 6) * Math.PI * 2 + 0.3;
    prims.push({ t: 's', c: ringPt(b, cr * 0.96, 1.0 * S), r: 0.45 * S, m: 'goldDark', g: gC });
    prims.push({ t: 's', c: ringPt(b, cr * 0.92, 2.0 * S), r: 0.32 * S, m: 'gold', g: gC });
  }
  prims.push({ t: 's', c: ringPt(Math.PI / 2, cr * 1.04, 0.2 * S), r: 0.6 * S, m: 'gem', g: gC });
  return {
    prims,
    eyes,
    mats: RAT_MATS(L),
    anchor: 0,
    weaponG: new Set(),
    fx: star ? { star } : {},
    eyeStyle: P.eyes === 'none' ? 'none' : P.eyes,
    eyeMat: 'fur',
  };
}

// ---------------------------------------------------------------- Liste

export interface RatKind {
  name: string;
  level: number;
  build: (P: Pose) => Figure;
  shadow: number;
  boss?: boolean;
}
export const RAT_KINDS: Record<RatId, RatKind> = {
  kanalratte: { name: 'Kanalratte', level: 11, build: (P) => rat('kanalratte', P), shadow: 0.8 },
  rattenlaeufer: { name: 'Rattenläufer', level: 13, build: (P) => rat('rattenlaeufer', P), shadow: 0.75 },
  pestratte: { name: 'Pestratte', level: 17, build: (P) => rat('pestratte', P), shadow: 1.0 },
  rattenkoenig: { name: 'Der Rattenkönig', level: 26, build: (P) => rattenkoenig(P), shadow: 2.6, boss: true },
};
export const RAT_BOSS_SIZE = { w: 220, h: 180, originX: 110 };

const RAT_MS: Record<MonsterAnim, number[]> = {
  idle: [380, 200, 420, 260],
  move: [80, 80, 80, 80, 80, 80],
  attack: [160, 140, 80, 320],
  hurt: [120, 180],
  die: [140, 180, 200, 240, 700],
};
const slower = (ms: Record<MonsterAnim, number[]>, f: number): Record<MonsterAnim, number[]> =>
  Object.fromEntries(Object.entries(ms).map(([a, v]) => [a, v.map((x) => Math.round(x * f))])) as Record<MonsterAnim, number[]>;

export const RAT_MONSTERS: Record<string, MonsterDef> = Object.fromEntries(
  (Object.entries(RAT_KINDS) as [RatId, RatKind][]).map(([id, kd]) => [
    id,
    {
      ms: kd.boss ? slower(RAT_MS, 1.4) : id === 'pestratte' ? slower(RAT_MS, 1.2) : RAT_MS,
      build: (a: MonsterAnim, f: number) => kd.build(POSES[a][Math.min(f, POSES[a].length - 1)]),
      shadow: kd.shadow,
      size: kd.boss ? RAT_BOSS_SIZE : undefined,
    },
  ]),
);

/** Bild mit eigener Haltung (Vorschau) */
export const ratPose = (id: RatId, o: Partial<Pose>): Figure => RAT_KINDS[id].build(Q(o));
