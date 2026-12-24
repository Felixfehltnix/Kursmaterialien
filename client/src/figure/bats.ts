// Fledermäuse: eine eigene Familie für alles Dunkle – Kanäle, Höhlen, Ruinen. Flederling, Kreischer,
// Saugflatterer und als Familienboss die Alte Nachtschwinge. Gleiche Bauweise wie die anderen
// Gegner: Kugeln und Ellipsoide, in fünf Richtungen in Pixel gerendert. y nach oben (Boden bei 0),
// z nach vorn, Maße in Pixeln.
// Kennzeichen der Familie: schweben in Brusthöhe, große Ohren, Flughäute zwischen langen Fingern,
// die beim Flattern auf und ab schlagen.

import type { MonsterAnim, MonsterDef } from './monsters.js';
import { type Figure, type MatSpec, type Material, type Prim, type Vec3, lerp, ramp } from './render.js';

type HSL = [number, number, number];
const mat = (c: HSL, x: Partial<Material> = {}): Material => ({ r: ramp(c[0], c[1], c[2]), ...x });

export type BatId = 'flederling' | 'kreischer' | 'saugflatterer' | 'nachtschwinge';

interface Pose {
  /** Flügelschlag: −1 ganz unten, 1 ganz oben */
  flap: number;
  /** Höhe über der Grundhöhe */
  bob: number;
  fwd: number;
  /** 0 normal, 1 Maul weit auf (Kreischen, Biss) */
  open: number;
  /** Kopf nach vorn gestreckt (Biss) */
  dive: number;
  /** Umkippen und Absinken 0–1 */
  fall: number;
  eyes: 'big' | 'shut' | 'none';
  star?: boolean;
}
const Q = (o: Partial<Pose> = {}): Pose => ({ flap: 0, bob: 0, fwd: 0, open: 0, dive: 0, fall: 0, eyes: 'big', ...o });
const FLAP = [1, 0.35, -0.6, -1, -0.3, 0.6];
const POSES: Record<MonsterAnim, Pose[]> = {
  idle: FLAP.map((fl, i) => Q({ flap: fl, bob: Math.sin((i / 6) * Math.PI * 2) * 1.2 })),
  move: FLAP.map((fl, i) => Q({ flap: fl, bob: Math.sin((i / 6) * Math.PI * 2) * 0.8, fwd: 0.6 })),
  attack: [Q({ flap: 1, bob: 2 }), Q({ flap: 1, bob: 3, open: 1 }), Q({ flap: -1, bob: -2, fwd: 4, dive: 1, open: 1 }), Q({ flap: -0.6, bob: -2.5, fwd: 4.5, dive: 1, star: true })],
  hurt: [Q({ flap: 0.8, eyes: 'shut', fwd: -2, bob: 1 }), Q({ flap: -0.2, eyes: 'shut', fwd: -0.5 })],
  die: [Q({ flap: 1, eyes: 'shut' }), Q({ flap: 0.2, fall: 0.3, eyes: 'shut' }), Q({ flap: -0.4, fall: 0.6, eyes: 'shut' }), Q({ flap: -0.9, fall: 0.85, eyes: 'none' }), Q({ flap: -1, fall: 1, eyes: 'none' })],
};

class Kit {
  prims: Prim[] = [];
  private gid = 0;
  constructor(private readonly fallA: number, private readonly drop: number) {}
  G(): number {
    return ++this.gid;
  }
  /** Absinken beim Umfallen und Kippen zur Seite um den Körpermittelpunkt */
  T(p: Vec3): Vec3 {
    const [x, y, z] = p;
    if (!this.fallA) return [x, y, z];
    const a = this.fallA, cy = this.drop;
    return [x * Math.cos(a) + (y - cy) * Math.sin(a), -x * Math.sin(a) + (y - cy) * Math.cos(a) + cy, z];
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

interface BatLook {
  k: number;
  fur: HSL;
  furDark: HSL;
  wing: HSL;
  wingDark: HSL;
  ear: HSL;
  /** Höhe des Körpers über dem Boden (Pixel bei k = 1) */
  hover: number;
  /** Ohren: lang und spitz (Kreischer) oder rund */
  ears: 'round' | 'tall';
  /** Saugflatterer: rote Brust, lange Eckzähne */
  fangs?: boolean;
  /** Nachtschwinge: Silberkragen, zerfranste Flughäute, glühende Augen */
  elder?: boolean;
  /** Kreischer: Nasenaufsatz (Hufeisennase) */
  noseLeaf?: boolean;
}

const LOOKS: Record<BatId, BatLook> = {
  // klein, braun, rundohrig – flattert in Schwärmen
  flederling: { k: 1.8, fur: [26, 30, 34], furDark: [24, 30, 22], wing: [20, 22, 26], wingDark: [18, 22, 17], ear: [12, 30, 44], hover: 26, ears: 'round' },
  // grau, große spitze Ohren und eine Hufeisennase – kreischt so laut, dass man taumelt
  kreischer: { k: 2.0, fur: [220, 8, 42], furDark: [220, 10, 28], wing: [230, 10, 24], wingDark: [230, 12, 15], ear: [350, 12, 36], hover: 28, ears: 'tall', noseLeaf: true },
  // schwarz mit rotbrauner Brust und langen Eckzähnen – saugt Leben und heilt sich damit
  saugflatterer: { k: 2.2, fur: [350, 22, 18], furDark: [350, 20, 10], wing: [350, 30, 16], wingDark: [350, 30, 9], ear: [350, 30, 36], hover: 28, ears: 'round', fangs: true },
  // Familienboss: riesig, silbergrau mit weißem Kragen, zerfranste Flughäute, glühende Augen
  nachtschwinge: { k: 3.4, fur: [230, 8, 30], furDark: [230, 10, 18], wing: [250, 14, 18], wingDark: [250, 16, 10], ear: [250, 10, 24], hover: 30, ears: 'tall', elder: true, fangs: true },
};

const BAT_MATS = (L: BatLook): Record<string, Material> => ({
  fur: mat(L.fur),
  furDark: mat(L.furDark),
  chest: mat(L.fangs && !L.elder ? [8, 46, 30] : [L.fur[0], L.fur[1], L.fur[2] + 10]),
  wing: mat(L.wing),
  wingDark: mat(L.wingDark),
  bone: mat([L.wing[0], L.wing[1], L.wing[2] - 6]),
  ear: mat(L.ear),
  earIn: mat([350, 22, L.elder ? 34 : 46]),
  nose: mat([350, 24, 30], { shine: true }),
  mouth: mat([350, 50, 22]),
  fang: mat([46, 30, 90]),
  claw: mat([30, 12, 70]),
  collar: mat([210, 8, 82]),
  collarDark: mat([210, 8, 62]),
  glow: mat([12, 90, 58], { shine: true }),
  eye: mat([260, 20, 6]),
});

function bat(id: BatId, P: Pose): Figure {
  const L = LOOKS[id], k = L.k;
  const cy = (L.hover + P.bob) * k * (1 - P.fall * 0.85) + P.fall * 4 * k;
  const K = new Kit(P.fall * 1.4, cy);
  const f = P.fwd * k;
  // Körper: kleiner pelziger Rumpf, leicht nach vorn geneigt
  const gB = K.G();
  const furMat: MatSpec = (p) => (p[2] > f + 1.2 * k && p[1] < cy + 1 * k ? 'chest' : Math.sin(p[0] * 2 / k + p[1] * 1.3 / k) > 0.75 ? 'furDark' : 'fur');
  K.E([0, cy, f], [3.6 * k, 4.6 * k, 3.4 * k], furMat, gB);
  if (L.elder) {
    // Silberkragen: struppige helle Fellkrause um den Hals
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      K.E([Math.cos(a) * 3.4 * k, cy + 3.4 * k, f + Math.sin(a) * 3.2 * k], [1.6 * k, 1.4 * k, 1.6 * k], i % 2 ? 'collar' : 'collarDark', gB);
    }
  }
  // Kopf mit kurzer Schnauze
  const gH = K.G();
  const hz = f + 1.2 * k + P.dive * 2.4 * k, hy = cy + 5.6 * k - P.dive * 1.2 * k;
  K.E([0, hy, hz], [3.0 * k, 2.8 * k, 2.8 * k], 'fur', gH);
  K.E([0, hy - 0.8 * k, hz + 2.2 * k], [1.6 * k, 1.4 * k, 1.4 * k], 'fur', gH);
  K.S([0, hy - 0.4 * k, hz + 3.4 * k], 0.7 * k, 'nose', gH);
  if (L.noseLeaf) K.E([0, hy + 0.6 * k, hz + 3.1 * k], [1.1 * k, 1.5 * k, 0.4 * k], 'earIn', gH);
  // Maul: beim Kreischen weit offen
  if (P.open) {
    K.E([0, hy - 2.0 * k, hz + 2.6 * k], [1.3 * k, 1.1 * k, 0.6 * k], 'mouth', gH);
  }
  if (L.fangs || P.open) for (const sd of [-1, 1]) K.E([sd * 0.7 * k, hy - (P.open ? 1.4 : 1.8) * k, hz + 3.0 * k], [0.3 * k, (L.fangs ? 0.9 : 0.5) * k, 0.3 * k], 'fang', gH);
  // Ohren
  const gE = K.G();
  for (const sd of [-1, 1]) {
    const tall = L.ears === 'tall';
    const ec: Vec3 = [sd * 2.1 * k, hy + (tall ? 3.0 : 2.6) * k, hz - 0.4 * k];
    K.E(ec, [1.5 * k, (tall ? 2.5 : 2.0) * k, 0.6 * k], 'ear', gE, { roll: -sd * (tall ? 0.45 : 0.55) });
    K.E([ec[0], ec[1] - 0.2 * k, ec[2] + 0.35 * k], [0.8 * k, (tall ? 1.7 : 1.4) * k, 0.4 * k], 'earIn', gE, { roll: -sd * (tall ? 0.45 : 0.55) });
  }
  // Flügel: Oberarm, Unterarm und drei lange Finger, dazwischen die Flughaut (flache Ellipsoide)
  const gW = K.G();
  const up = P.flap;
  for (const sd of [-1, 1]) {
    const sh: Vec3 = [sd * 2.6 * k, cy + 2.4 * k, f];
    const el: Vec3 = [sd * 7.5 * k, cy + 2.4 * k + up * 4.5 * k, f - 1.4 * k];
    const wr: Vec3 = [sd * 12 * k, cy + 1.6 * k + up * 8.5 * k, f - 2.2 * k];
    K.chain(sh, el, 0.75 * k, 0.6 * k, 'bone', gW);
    K.chain(el, wr, 0.6 * k, 0.5 * k, 'bone', gW);
    K.S([wr[0], wr[1] + 0.8 * k, wr[2] + 0.6 * k], 0.6 * k, 'claw', gW);
    // Fingerspitzen: einer nach außen, einer schräg hinunter, einer nach hinten
    const tips: Vec3[] = [
      [sd * 20 * k, cy + 0.5 * k + up * 12 * k, f - 4.5 * k],
      [sd * 17 * k, cy - 5.5 * k + up * 9 * k, f - 6.5 * k],
      [sd * 10 * k, cy - 7.5 * k + up * 5 * k, f - 5.5 * k],
    ];
    for (const t of tips) K.chain(wr, t, 0.45 * k, 0.28 * k, 'bone', gW);
    // Flughaut: Dreiecke zwischen Körper, Handgelenk und Fingern, gefüllt mit flachen Ellipsoiden
    const panels: [Vec3, Vec3, Vec3][] = [[sh, wr, tips[2]], [wr, tips[0], tips[1]], [wr, tips[1], tips[2]], [sh, tips[2], [sd * 2.4 * k, cy - 3.6 * k, f - 1.4 * k]], [sh, el, wr]];
    panels.forEach(([a, b, c], pi) => {
      for (let i = 0; i <= 5; i++) {
        for (let j = 0; j <= 5 - i; j++) {
          const u = i / 5, v = j / 5, w = 1 - u - v;
          const p: Vec3 = [a[0] * w + b[0] * u + c[0] * v, a[1] * w + b[1] * u + c[1] * v, a[2] * w + b[2] * u + c[2] * v];
          // Nachtschwinge: zerfranste Ränder (einzelne Stücke fehlen)
          if (L.elder && pi < 3 && (u > 0.6 || v > 0.6) && Math.sin(i * 7.1 + j * 3.3 + sd) > 0.4) continue;
          // Hinterrand zwischen zwei Fingern nach innen gewölbt (die typischen Bögen)
          if ((pi === 1 || pi === 2) && w < 0.25 && Math.abs(u - v) < 0.45) continue;
          if (pi === 3 && u > 0.55 && v > 0.15) continue;
          const span = Math.hypot(b[0] - a[0], b[1] - a[1]) / 5;
          K.E(p, [span * 0.85 + 0.4 * k, span * 0.85 + 0.4 * k, 0.35 * k], (q) => (q[2] < f - 3.6 * k ? 'wingDark' : 'wing'), gW);
        }
      }
    });
  }
  // Füße: zwei kleine Krallen unter dem Körper
  const gF = K.G();
  for (const sd of [-1, 1]) K.chain([sd * 1.4 * k, cy - 3.6 * k, f - 0.6 * k], [sd * 1.6 * k, cy - 6.2 * k, f - 1.4 * k], 0.5 * k, 0.4 * k, 'claw', gF);
  const fc = K.T([0, hy, hz]);
  const show = P.eyes !== 'none';
  return {
    prims: K.prims,
    eyes: show ? [-1, 1].map((sd) => ({ p: K.T([sd * 1.2 * k, hy + 0.6 * k, hz + 2.4 * k]), c: fc })) : [],
    mats: L.elder ? { ...BAT_MATS(L), eye: mat([12, 90, 58]) } : BAT_MATS(L),
    anchor: 0,
    weaponG: new Set(),
    fx: P.star ? { star: K.T([0, hy - 2 * k, hz + 7 * k]) } : {},
    eyeStyle: show ? P.eyes : 'none',
    eyeMat: 'fur',
    eyeScale: L.elder ? 2 : undefined,
  };
}

export interface BatKind {
  name: string;
  level: number;
  shadow: number;
  boss?: boolean;
}
export const BAT_KINDS: Record<BatId, BatKind> = {
  flederling: { name: 'Flederling', level: 10, shadow: 0.55 },
  kreischer: { name: 'Kreischer', level: 15, shadow: 0.65 },
  saugflatterer: { name: 'Saugflatterer', level: 19, shadow: 0.75 },
  nachtschwinge: { name: 'Die Alte Nachtschwinge', level: 28, shadow: 1.6, boss: true },
};
export const BAT_BOSS_SIZE = { w: 240, h: 220, originX: 120 };
/** Flügel brauchen Breite: kleine Fledermäuse bekommen ein breiteres Bild als üblich */
export const BAT_SIZE = { w: 112, h: 110, originX: 56 };

const BAT_MS: Record<MonsterAnim, number[]> = {
  idle: [90, 90, 90, 90, 90, 90],
  move: [70, 70, 70, 70, 70, 70],
  attack: [140, 160, 80, 300],
  hurt: [120, 180],
  die: [120, 140, 160, 200, 700],
};
const slower = (ms: Record<MonsterAnim, number[]>, f: number): Record<MonsterAnim, number[]> =>
  Object.fromEntries(Object.entries(ms).map(([a, v]) => [a, v.map((x) => Math.round(x * f))])) as Record<MonsterAnim, number[]>;

export const BAT_MONSTERS: Record<string, MonsterDef> = Object.fromEntries(
  (Object.keys(BAT_KINDS) as BatId[]).map((id) => [
    id,
    {
      ms: BAT_KINDS[id].boss ? slower(BAT_MS, 1.6) : BAT_MS,
      build: (a: MonsterAnim, f: number) => bat(id, POSES[a][Math.min(f, POSES[a].length - 1)]),
      shadow: BAT_KINDS[id].shadow,
      size: BAT_KINDS[id].boss ? BAT_BOSS_SIZE : BAT_SIZE,
    },
  ]),
);

export const batPose = (id: BatId, o: Partial<Pose>): Figure => bat(id, Q(o));
