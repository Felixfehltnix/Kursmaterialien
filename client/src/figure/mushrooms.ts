// Die Pilzfamilie: Stiel mit Gesicht, darauf ein Hut, unten zwei kleine Füßchen. Hutform, Farbe,
// Tupfen und Größe unterscheiden die Arten. Gleiche Bauweise wie Glibber, Raupen und Käfer.
// Kennzeichen der Familie: Sporenwolken und Wachsen aus dem Boden beim Erscheinen.
//
// Moderbruch: Sporling, Hutling (tarnt sich als gewöhnlicher Pilz).
// Pilzwelten: Giftling, Leuchtling, Morchling und der Myzelkönig als Familienboss.

import type { MonsterAnim, MonsterDef } from './monsters.js';
import { type Figure, type MatSpec, type Material, type Prim, type Vec3, add, lerp, norm, ramp } from './render.js';

type HSL = [number, number, number];
const mat = (c: HSL, x: Partial<Material> = {}): Material => ({ r: ramp(c[0], c[1], c[2]), ...x });

export interface PilzKind {
  name: string;
  level: number;
  scale: number;
  /** Hut: Farbe, Breite (relativ), Höhe (relativ), Form */
  cap: HSL;
  capW: number;
  capH: number;
  shape: 'dome' | 'flat' | 'cone' | 'morel';
  /** Tupfen auf dem Hut (Farbe) oder keine */
  spots?: HSL;
  /** Lamellen unter dem Hut */
  gills: HSL;
  stem: HSL;
  /** Stiel: Länge und Dicke (relativ) */
  stemH: number;
  stemW: number;
  /** leuchtet (Leuchtling) */
  glow?: boolean;
  /** Ring am Stiel (Myzelkönig) */
  ring?: boolean;
  boss?: boolean;
}

export const PILZ_KINDS: Record<string, PilzKind> = {
  // klein, rund, cremig-orange mit hellen Tupfen – hüpft und pustet Sporen
  sporling: { name: 'Sporling', level: 4, scale: 4.3, cap: [24, 62, 58], capW: 1.0, capH: 1.0, shape: 'dome', spots: [42, 60, 90], gills: [36, 40, 78], stem: [40, 34, 86], stemH: 0.9, stemW: 1.0 },
  // breiter, brauner Hut wie ein Steinpilz, dicker Stiel – tarnt sich als gewöhnlicher Pilz
  hutling: { name: 'Hutling', level: 6, scale: 5.6, cap: [26, 46, 36], capW: 1.05, capH: 0.85, shape: 'flat', gills: [44, 40, 74], stem: [40, 26, 80], stemH: 1.0, stemW: 1.25 },
  // violetter Hut mit giftgrünen Tupfen – Treffer vergiften
  giftling: { name: 'Giftling', level: 10, scale: 5.6, cap: [282, 38, 44], capW: 0.98, capH: 1.0, shape: 'dome', spots: [96, 70, 58], gills: [290, 24, 70], stem: [290, 14, 78], stemH: 1.05, stemW: 1.0 },
  // schlank, leuchtend blauer Glockenhut – heilt andere Pilze in der Nähe
  leuchtling: { name: 'Leuchtling', level: 12, scale: 4.8, cap: [196, 70, 62], capW: 0.85, capH: 1.25, shape: 'cone', gills: [190, 60, 82], stem: [200, 30, 84], stemH: 1.35, stemW: 0.8, glow: true },
  // hohe, wabenartige Morchel – lässt Wurzeln aus dem Boden schießen, die festhalten
  morchling: { name: 'Morchling', level: 15, scale: 4.6, cap: [34, 34, 38], capW: 0.85, capH: 1.6, shape: 'morel', gills: [36, 30, 70], stem: [44, 22, 78], stemH: 1.0, stemW: 1.1 },
  // Familienboss: riesiger Fliegenpilz mit weißem Ring am Stiel
  myzelkoenig: { name: 'Der Myzelkönig', level: 24, scale: 8.0, cap: [2, 70, 48], capW: 1.3, capH: 1.0, shape: 'dome', spots: [40, 20, 94], gills: [38, 30, 86], stem: [40, 18, 88], stemH: 1.1, stemW: 1.2, ring: true, boss: true },
};
export const PILZ_BOSS_SIZE = { w: 230, h: 210, originX: 115 };

/** Haltung eines Pilzes in einem Bild. */
interface Pose {
  /** Stauchen (<1) und Strecken (>1) */
  sy: number;
  /** Höhe über dem Boden (Hüpfen) */
  lift: number;
  /** nach vorn lehnen (Kopfstoß), Hut kippt mit */
  lean: number;
  fwd: number;
  /** Füßchen: Schrittphase */
  step: number;
  /** Welken beim Umfallen 0–1: Hut sinkt, Stiel knickt */
  wilt: number;
  eyes: 'big' | 'shut' | 'none';
  star?: boolean;
}
const Q = (o: Partial<Pose> = {}): Pose => ({ sy: 1, lift: 0, lean: 0, fwd: 0, step: 0, wilt: 0, eyes: 'big', ...o });
const POSES: Record<MonsterAnim, Pose[]> = {
  idle: [Q(), Q({ sy: 1.03 }), Q({ sy: 1.05 }), Q({ sy: 1.02 })],
  // Hüpfen: ducken, abheben, oben, landen
  move: [Q({ sy: 0.86, step: 0 }), Q({ sy: 1.1, lift: 2.2, step: 1 }), Q({ sy: 1.05, lift: 3.2, step: 2 }), Q({ sy: 1.0, lift: 1.6, step: 3 }), Q({ sy: 0.84, step: 4 }), Q({ sy: 0.95, step: 5 })],
  // Kopfstoß mit dem Hut
  attack: [Q({ sy: 0.9, lean: -0.3 }), Q({ sy: 0.85, lean: -0.5, fwd: -1 }), Q({ sy: 1.05, lean: 0.6, fwd: 2.5 }), Q({ sy: 1.0, lean: 0.7, fwd: 3, star: true })],
  hurt: [Q({ sy: 0.8, eyes: 'shut', fwd: -1 }), Q({ sy: 0.92, eyes: 'shut' })],
  // Welken: zusammensacken, Hut kippt, sinkt zu Boden
  die: [Q({ sy: 0.85, eyes: 'shut' }), Q({ wilt: 0.3, eyes: 'shut' }), Q({ wilt: 0.6, eyes: 'shut' }), Q({ wilt: 0.85, eyes: 'none' }), Q({ wilt: 1, eyes: 'none' })],
};

export interface PilzOpts {
  /** Wachsen aus dem Boden 0–1 (Erscheinen) */
  sprout?: number;
  /** Getarnt: steht still wie ein gewöhnlicher Pilz, keine Augen, keine Füße */
  hidden?: boolean;
}

export function buildPilz(kind: PilzKind, anim: MonsterAnim, f: number, o: PilzOpts = {}): Figure {
  const P = POSES[anim][Math.min(f, POSES[anim].length - 1)];
  const K = kind.scale;
  const prims: Prim[] = [];
  let gid = 0;
  const G = (): number => ++gid;
  const S = (c: Vec3, r: number, m: MatSpec, g: number): void => void prims.push({ t: 's', c, r, m, g });
  const E = (c: Vec3, R: Vec3, m: MatSpec, g: number, clip?: (p: Vec3) => boolean, roll = 0): void => void prims.push({ t: 'e', c, R, m, g, clip, roll });
  const chain = (a: Vec3, b: Vec3, r1: number, r2: number, m: MatSpec, g: number): void => {
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (Math.min(r1, r2) * 0.5)));
    for (let i = 0; i <= n; i++) S([lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n), lerp(a[2], b[2], i / n)], lerp(r1, r2, i / n), m, g);
  };

  // Wachsen: alles skaliert vom Boden aus
  const grow = o.sprout === undefined ? 1 : Math.max(0.05, o.sprout);
  const sy = P.sy * grow, sx = (1 + (1 - P.sy) * 0.6) * Math.min(1, 0.35 + grow * 0.65);
  const lift = o.hidden ? 0 : P.lift * K;
  const wilt = P.wilt;
  // Stiel: von den Füßen bis unter den Hut
  const stemH = 4.8 * K * kind.stemH * sy * (1 - wilt * 0.55), stemR = 2.5 * K * kind.stemW * sx;
  const base: Vec3 = [0, lift + 0.8 * K * grow, P.fwd * K * 0.4];
  // Lehnen und Welken neigen den oberen Teil nach vorn bzw. zur Seite
  const tilt = P.lean * 0.5, droop = wilt * 1.2;
  const top: Vec3 = [Math.sin(droop) * stemH * 0.6, base[1] + stemH * Math.cos(Math.max(tilt * 0.6, droop * 0.7)), base[2] + Math.sin(tilt) * stemH * 0.7 + P.fwd * K * 0.6];
  const gStem = G();
  const stemMat = (p: Vec3): string => (kind.ring && Math.abs(p[1] - (base[1] + stemH * 0.72)) < 0.6 * K ? 'ring' : 'stem');
  chain(base, top, stemR * 1.08, stemR * 0.86, stemMat, gStem);
  if (kind.ring) E(add(lerp3(base, top, 0.72), [0, 0, 0], 1), [stemR * 1.6, 0.6 * K, stemR * 1.6], 'ring', G());
  // Füßchen
  if (!o.hidden && wilt < 0.5 && grow > 0.7) {
    for (const sd of [-1, 1]) {
      const ph = (P.step / 6) * Math.PI * 2 + (sd > 0 ? Math.PI : 0);
      const up = anim === 'move' ? Math.max(0, Math.sin(ph)) * 0.8 * K : 0;
      E([sd * stemR * 0.75, Math.max(0.6 * K, lift + 0.6 * K + up), base[2] + 0.6 * K], [1.2 * K, 0.7 * K, 1.5 * K], 'foot', gStem);
    }
  }
  // Hut
  const capW = 6.0 * K * kind.capW * sx, capH = 3.8 * K * kind.capH * Math.min(1.1, 0.6 + sy * 0.4);
  const capC: Vec3 = [top[0], top[1] + capH * (kind.shape === 'flat' ? 0.15 : kind.shape === 'cone' || kind.shape === 'morel' ? 0.35 : 0.25) - wilt * capH * 0.6, top[2]];
  const capRoll = droop * 0.9;
  const spotAt = (p: Vec3): boolean => {
    const x = p[0] - capC[0], y = p[1] - capC[1], z = p[2] - capC[2];
    const n = Math.sin(x * 1.3 / K + z * 0.9 / K) * Math.sin(z * 1.4 / K - x * 0.7 / K + y * 0.8 / K);
    return n > 0.62;
  };
  const capMat = (p: Vec3): string => {
    const y = p[1] - capC[1];
    if (y < -capH * 0.05 && kind.shape !== 'morel') return 'gills';
    if (kind.shape === 'morel') {
      // Waben: dunkle Rippen zwischen hellen Mulden
      const a = Math.atan2(p[2] - capC[2], p[0] - capC[0]);
      const r = Math.sin(a * 6) * Math.sin(y * 1.6 / K);
      return Math.abs(r) < 0.18 ? 'capDark' : 'cap';
    }
    if (kind.spots && spotAt(p)) return 'spot';
    return y > capH * 0.55 ? 'capHi' : 'cap';
  };
  const gCap = G();
  if (kind.shape === 'morel') E(capC, [capW * 0.62, capH * 1.1, capW * 0.62], capMat, gCap, undefined, capRoll);
  else if (kind.shape === 'cone') E(capC, [capW * 0.8, capH, capW * 0.8], capMat, gCap, (p) => p[1] < capC[1] - capH * 0.35, capRoll);
  else E(capC, [capW, capH, capW], capMat, gCap, (p) => p[1] < capC[1] - capH * (kind.shape === 'flat' ? 0.3 : 0.2), capRoll);
  // Lamellen-Scheibe unter dem Hut
  if (kind.shape !== 'morel') E([capC[0], capC[1] - capH * (kind.shape === 'flat' ? 0.25 : 0.15), capC[2]], [capW * 0.92, 0.5 * K, capW * 0.92], 'gills', gCap, undefined, capRoll);

  // ---- Gesicht vorn am Stiel, knapp unter dem Hut
  const faceY = lerp(base[1], top[1], 0.62);
  const fc: Vec3 = [lerp(base[0], top[0], 0.62), faceY, lerp(base[2], top[2], 0.62)];
  const surf = (x: number, y: number): Vec3 => {
    const r = stemR * 0.96;
    return [fc[0] + x, y, fc[2] + Math.sqrt(Math.max(0, r * r - x * x)) - 0.1];
  };
  const showFace = P.eyes !== 'none' && !o.hidden && grow > 0.6;
  const eyes = showFace ? [-1, 1].map((sd) => ({ p: surf(sd * stemR * 0.42, faceY + 0.5 * K), c: fc })) : [];
  const mouth = showFace && P.eyes === 'big' ? { p: surf(0, faceY - 0.8 * K), c: fc } : undefined;

  // Erde beim Wachsen
  if (o.sprout !== undefined && o.sprout < 1) {
    const gE = G();
    E([0, 0, 0], [3.6 * K, 0.9 * K * Math.max(0.25, 1 - o.sprout), 3.6 * K], (p) => (Math.sin(p[0] * 2.3 + p[2] * 1.7) > 0.5 ? 'dirtLight' : 'dirt'), gE);
    for (let k = 0; k < 6; k++) {
      const a = k * 2.39996, rr = (3.2 + (k % 2)) * K, fly = Math.sin(Math.min(1, o.sprout * 1.4) * Math.PI) * (1 + (k % 3)) * K;
      S([Math.cos(a) * rr, 0.4 * K + fly, Math.sin(a) * rr * 0.8], (0.45 + (k % 3) * 0.15) * K, k % 2 ? 'dirt' : 'dirtLight', G());
    }
  }

  const glowL = kind.glow ? 12 : 0;
  return {
    prims,
    eyes,
    mats: {
      cap: mat([kind.cap[0], kind.cap[1], kind.cap[2] + glowL * 0.5], { shine: true }),
      capHi: mat([kind.cap[0], kind.cap[1] - 6, kind.cap[2] + 10 + glowL], { shine: true }),
      capDark: mat([kind.cap[0], kind.cap[1], kind.cap[2] - 16]),
      spot: mat(kind.spots ?? kind.cap, { shine: true }),
      gills: mat(kind.gills),
      stem: mat(kind.stem),
      ring: mat([kind.stem[0], kind.stem[1], Math.min(96, kind.stem[2] + 6)], { shine: true }),
      foot: mat([kind.stem[0], kind.stem[1] + 4, kind.stem[2] - 14]),
      dirt: mat([28, 30, 30]),
      dirtLight: mat([30, 28, 42]),
      eye: mat([250, 22, 14]),
    },
    anchor: 0,
    weaponG: new Set(),
    fx: P.star ? { star: [capC[0], capC[1], capC[2] + capW * 0.9] } : {},
    eyeStyle: showFace ? P.eyes : 'none',
    eyeMat: 'stem',
    eyeScale: kind.scale >= 4 ? 2 : undefined,
    mouth,
  };
}
function lerp3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}
void norm;

const PILZ_MS: Record<MonsterAnim, number[]> = {
  idle: [360, 300, 360, 300],
  move: [110, 110, 120, 110, 110, 100],
  attack: [200, 220, 80, 360],
  hurt: [130, 180],
  die: [140, 180, 220, 260, 600],
};
const slower = (ms: Record<MonsterAnim, number[]>, k = 1.45): Record<MonsterAnim, number[]> =>
  Object.fromEntries(Object.entries(ms).map(([a, v]) => [a, v.map((x) => Math.round(x * k))])) as Record<MonsterAnim, number[]>;

export const PILZ_MONSTERS: Record<string, MonsterDef> = Object.fromEntries(
  Object.entries(PILZ_KINDS).map(([id, k]) => [
    id,
    { ms: k.boss ? slower(PILZ_MS) : k.scale > 5 ? slower(PILZ_MS, 1.2) : PILZ_MS, build: (a: MonsterAnim, f: number) => buildPilz(k, a, f), shadow: 0.3 * k.scale, size: k.boss ? PILZ_BOSS_SIZE : undefined },
  ]),
);

export const pilzKindOf = (id: string): PilzKind | undefined => PILZ_KINDS[id];
