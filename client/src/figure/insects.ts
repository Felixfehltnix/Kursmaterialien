// Die Raupen-Familie: kleine stachelige Raupen in mehreren Farben, ein Seidenkokon, der nur dasteht
// und pulsiert, und der Dämmerfalter, der selten aus einem Kokon schlüpft. Gleiche Bauweise wie die
// Glibber: Kugeln und Ellipsoide, in fünf Richtungen in Pixel gerendert. y nach oben, z nach vorn.

import type { MonsterAnim, MonsterDef } from './monsters.js';
import { type Figure, type MatSpec, type Material, type Prim, type Vec3, add, lerp, norm, ramp, rotY, rotZ, sub } from './render.js';

type HSL = [number, number, number];

interface Kit {
  prims: Prim[];
  G: () => number;
  S: (c: Vec3, r: number, m: MatSpec, g: number) => void;
  E: (c: Vec3, R: Vec3, m: MatSpec, g: number, opts?: { clip?: (p: Vec3) => boolean; yaw?: number; roll?: number }) => void;
  chain: (a: Vec3, b: Vec3, r1: number, r2: number, m: MatSpec, g: number) => void;
}

function kit(): Kit {
  const prims: Prim[] = [];
  let gid = 0;
  const S: Kit['S'] = (c, r, m, g) => void prims.push({ t: 's', c, r, m, g });
  const E: Kit['E'] = (c, R, m, g, o = {}) => void prims.push({ t: 'e', c, R, m, g, clip: o.clip, yaw: o.yaw, roll: o.roll });
  const chain: Kit['chain'] = (a, b, r1, r2, m, g) => {
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (Math.min(r1, r2) * 0.4)));
    for (let i = 0; i <= n; i++) S([lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n), lerp(a[2], b[2], i / n)], lerp(r1, r2, i / n), m, g);
  };
  return { prims, G: () => ++gid, S, E, chain };
}

const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const mat = (c: HSL, x: Partial<Material> = {}): Material => ({ r: ramp(c[0], c[1], c[2]), ...x });

// ---------------------------------------------------------------- Raupen

export interface RaupeKind {
  name: string;
  level: number;
  body: HSL;
  /** helle Punkte entlang der Seiten */
  spots: HSL;
  belly: HSL;
  spike: HSL;
  spikeTip: HSL;
  /** Länge der Stacheln (Figurenpixel) */
  spikeLen: number;
  scale: number;
  /** Familienboss: Glieder abwechselnd in den Farben der drei Raupen */
  bands?: [HSL, HSL, HSL];
  /** Familienboss: Kranz aus langen Stacheln am Kopf */
  crown?: boolean;
}

export const RAUPE_KINDS: Record<string, RaupeKind> = {
  // frisches Grün mit gelben Tupfen, kurze helle Stacheln – der harmlose Einstieg
  stachelraupe: { name: 'Stachelraupe', level: 2, body: [98, 42, 54], spots: [54, 74, 72], belly: [80, 34, 70], spike: [48, 40, 76], spikeTip: [42, 30, 88], spikeLen: 2.6, scale: 1.55 },
  // Distelfarben: gedämpftes Violett, lila Stacheln
  distelraupe: { name: 'Distelraupe', level: 4, body: [272, 26, 56], spots: [300, 34, 78], belly: [262, 18, 70], spike: [292, 30, 70], spikeTip: [300, 24, 86], spikeLen: 3.0, scale: 1.65 },
  // Rostrot mit dunklen Bändern und längeren dunklen Stacheln – schon etwas wehrhafter
  rostraupe: { name: 'Rostraupe', level: 7, body: [20, 54, 48], spots: [36, 70, 66], belly: [26, 40, 64], spike: [20, 26, 28], spikeTip: [30, 20, 52], spikeLen: 3.6, scale: 1.75 },
};

/**
 * Familienboss, Phase 1: die Borstenmutter. Gebaut in Raupengröße und dann mit BOSS_SCALE vergrößert,
 * damit Einspinnen und Riesenkokon genau zusammenpassen. Ihre Glieder tragen gedämpft die Farben
 * aller drei Raupen, am Kopf sitzt ein Kranz aus langen hellen Stacheln.
 */
export const BORSTENMUTTER: RaupeKind = {
  name: 'Borstenmutter', level: 15, body: [76, 24, 40], spots: [44, 58, 66], belly: [70, 18, 58], spike: [44, 24, 80], spikeTip: [40, 18, 92], spikeLen: 3.0, scale: 1.45,
  bands: [[98, 34, 44], [272, 20, 46], [20, 42, 42]], crown: true,
};
/** So viel größer als die gewöhnliche Familie sind Borstenmutter, Riesenkokon und Dämmerkönigin. */
export const BOSS_SCALE = 2.7;

/** Haltung einer Raupe in einem Bild. */
interface Crawl {
  /** Welle entlang des Körpers (Phase) und ihre Höhe */
  phase: number;
  amp: number;
  /** Kopf aufbäumen (Angriff) und nach vorn stoßen */
  rear: number;
  fwd: number;
  /** Zusammenziehen (getroffen) */
  squeeze: number;
  /** Einrollen 0–1 (Umfallen) */
  curl: number;
  eyes: 'big' | 'shut' | 'none';
  star?: boolean;
}
const C = (phase: number, amp: number, o: Partial<Crawl> = {}): Crawl => ({ phase, amp, rear: 0, fwd: 0, squeeze: 0, curl: 0, eyes: 'big', ...o });

const CRAWL_POSES: Record<MonsterAnim, Crawl[]> = {
  // leises Atmen: eine kleine Welle läuft durch
  idle: [C(0, 0.5), C(1.6, 0.5), C(3.2, 0.5), C(4.8, 0.5)],
  // Kriechen: eine deutliche Welle läuft vom Schwanz zum Kopf
  move: [C(0, 2.6), C(1.05, 2.6), C(2.1, 2.6), C(3.15, 2.6), C(4.2, 2.6), C(5.25, 2.6)],
  // Angriff: aufbäumen, zurückziehen, vorstoßen, Treffer mit Stern
  attack: [C(0, 0.4, { rear: 0.4 }), C(0, 0.3, { rear: 1, fwd: -1.5 }), C(0, 0.3, { rear: 0.5, fwd: 3 }), C(0, 0.3, { rear: 0.1, fwd: 4, star: true })],
  // getroffen: zusammenzucken, Augen zu
  hurt: [C(0, 0, { squeeze: 1, eyes: 'shut' }), C(1, 0.6, { squeeze: 0.4, eyes: 'shut' })],
  // Umfallen: rollt sich ein und bleibt liegen
  die: [C(0, 0, { squeeze: 0.8, eyes: 'shut' }), C(0, 0, { curl: 0.35, eyes: 'shut' }), C(0, 0, { curl: 0.7, eyes: 'shut' }), C(0, 0, { curl: 1, eyes: 'none' }), C(0, 0, { curl: 1, eyes: 'none' })],
};

const SEGMENTS = 7;
/** Größe des Kokons (auch für das Einspinnen) */
const CK = 1.35;

/**
 * Eine Raupe. `spin` 0–1 zeigt das Einspinnen (Verwandlung in einen Kokon): Die Raupe richtet sich
 * auf und wird von unten nach oben in Seide gehüllt.
 */
export function buildRaupe(kind: RaupeKind, anim: MonsterAnim, f: number, spin = 0): Figure {
  const P = CRAWL_POSES[anim][Math.min(f, CRAWL_POSES[anim].length - 1)];
  const K = kind.scale;
  const { prims, G, S, E, chain } = kit();
  const r = 3.3 * K, headR = 4.1 * K;
  const gap = 3.3 * K * (1 - P.squeeze * 0.16);
  // Mittelpunkte der Glieder vom Schwanz (0) zum Kopf
  const segs: Vec3[] = [];
  for (let i = 0; i < SEGMENTS; i++) {
    const head = i === SEGMENTS - 1;
    const rad = head ? headR : r * (0.82 + 0.18 * Math.min(1, i / 2));
    let z = (i - (SEGMENTS - 1) * 0.55) * gap + P.fwd * K * (i / (SEGMENTS - 1));
    let y = rad + P.amp * K * Math.max(0, Math.sin(P.phase - i * 0.95));
    // Aufbäumen: die vorderen Glieder heben sich
    const front = Math.max(0, i - (SEGMENTS - 4)) / 3;
    y += P.rear * front * front * 7 * K;
    // Einrollen: der Körper legt sich zu einem Ring zusammen
    if (P.curl > 0) {
      const t = (i / (SEGMENTS - 1) - 0.5) * P.curl * Math.PI * 1.6;
      const R0 = ((SEGMENTS - 1) * gap) / (P.curl * Math.PI * 1.6 + 1e-6);
      z = lerp(z, Math.sin(t) * R0, P.curl);
      y = lerp(y, r + R0 * (1 - Math.cos(t)) * 0.9, P.curl);
    }
    // Einspinnen: aufrichten zu einer senkrechten Säule
    if (spin > 0) {
      const k = Math.min(1, spin * 1.6);
      z = lerp(z, (i - 3) * 0.5 * K, k);
      y = lerp(y, 2.5 * K + i * 2.9 * CK, k);
    }
    segs.push([0, y, z]);
  }
  // Mitte des Rings beim Einrollen (für die Richtung der Stacheln)
  const ringC: Vec3 = [0, segs.reduce((acc, q) => acc + q[1], 0) / segs.length, segs.reduce((acc, q) => acc + q[2], 0) / segs.length];
  const m = (p: Vec3, seg: Vec3, rad: number): string => {
    const rel = sub(p, seg);
    if (rel[1] < -rad * 0.45) return 'belly';
    // Tupfen an den Seiten, je Glied einer
    if (Math.abs(rel[0]) > rad * 0.5 && rel[1] > -rad * 0.2 && rel[1] < rad * 0.5 && Math.abs(rel[2]) < rad * 0.35) return 'spot';
    return 'body';
  };
  const gB = G();
  segs.forEach((c, i) => {
    const head = i === SEGMENTS - 1;
    const rad = head ? headR : r * (0.82 + 0.18 * Math.min(1, i / 2));
    const band = kind.bands ? `band${i % 3}` : 'body';
    E(c, [rad, rad * 0.92, rad * 1.02], head ? 'head' : (p) => (m(p, c, rad) === 'body' ? band : m(p, c, rad)), gB);
    // Füßchen unter jedem Glied
    if (!head && P.curl < 0.5 && spin < 0.3) for (const sd of [-1, 1]) S([sd * rad * 0.5, Math.max(0.7, c[1] - rad * 0.9), c[2]], 0.9 * K, 'leg', gB);
  });
  // Stacheln: oben und schräg zu beiden Seiten, auf allen Gliedern außer dem Kopf
  const spikeLen = kind.spikeLen * K * (P.curl > 0 ? 1 - P.curl * 0.3 : 1) * (1 - spin * 0.6);
  segs.slice(0, SEGMENTS - 1).forEach((c, i) => {
    const rad = r * (0.82 + 0.18 * Math.min(1, i / 2));
    // beim Einrollen zeigen die Stacheln vom Ringmittelpunkt weg nach außen
    const up: Vec3 = P.curl > 0.05 ? norm(lerp3([0, 1, 0], norm(sub(c, ringC)), P.curl)) : [0, 1, 0];
    const dirs: Vec3[] = [up, norm([0.85, up[1] * 0.7, up[2] * 0.7]), norm([-0.85, up[1] * 0.7, up[2] * 0.7])];
    dirs.forEach((d, k) => {
      if (i === 0 && k === 0) return; // am Schwanzende nur die Seitenstacheln
      const a = add(c, d, rad * 0.8), mid = add(a, d, spikeLen * 0.55), tip = add(a, d, spikeLen);
      const g = G();
      chain(a, mid, 0.7 * K, 0.45 * K, 'spike', g);
      chain(mid, tip, 0.45 * K, 0.18 * K, 'spikeTip', g);
    });
  });
  // Kopf: zwei kurze Fühlerstummel
  const hc = segs[SEGMENTS - 1];
  // Familienboss: Kranz aus langen Stacheln, fächerförmig nach oben und hinten
  if (kind.crown) {
    for (let k = 0; k < 7; k++) {
      const a = ((k - 3) / 3) * 0.95;
      const d = norm([Math.sin(a) * 0.9, 1, -0.55 - Math.cos(a) * 0.2]);
      const base = add(hc, d, headR * 0.75), mid = add(base, d, kind.spikeLen * K * 1.3), tip = add(base, d, kind.spikeLen * K * (2.4 - Math.abs(k - 3) * 0.2));
      const g = G();
      chain(base, mid, 0.9 * K, 0.6 * K, 'spike', g);
      chain(mid, tip, 0.6 * K, 0.2 * K, 'spikeTip', g);
    }
  }
  for (const sd of [-1, 1]) {
    const a = add(hc, norm([sd * 0.5, 0.8, 0.35]), headR * 0.85);
    chain(a, add(a, norm([sd * 0.35, 1, 0.5]), 2.2 * K), 0.6 * K, 0.4 * K, 'spike', G());
  }
  // Seide beim Einspinnen: wächst von unten nach oben um die aufgerichtete Raupe
  if (spin > 0) {
    // dieselben Maße wie der fertige Kokon, damit der Übergang nahtlos ist
    const top = 2 + spin * 26 * CK;
    E([0, 11 * CK, 0], [6.2 * CK, 11 * CK, 5.8 * CK], (p) => silkPattern(p), G(), { clip: (p) => p[1] > top });
    if (spin > 0.85) E([0, 17.8 * CK, 0], [4.1 * CK, 4.6 * CK, 3.9 * CK], (p) => silkPattern(p), G());
  }
  // Augen vorn am Kopf
  const surf = (x: number, y: number): Vec3 => {
    const lx = x / headR, ly = (y - hc[1]) / headR;
    return [x, y, hc[2] + headR * Math.sqrt(Math.max(0, 1 - lx * lx - ly * ly)) - 0.2];
  };
  const eyes = P.eyes === 'none' || spin > 0.55 ? [] : [-1, 1].map((sd) => ({ p: surf(sd * 1.9 * K, hc[1] + 0.6 * K), c: hc }));
  return {
    prims,
    eyes,
    mats: {
      body: mat(kind.body, { shine: true }), head: mat([kind.body[0], kind.body[1], kind.body[2] + 6], { shine: true }), spot: mat(kind.spots), belly: mat(kind.belly),
      spike: mat(kind.spike), spikeTip: mat(kind.spikeTip), leg: mat([kind.body[0], kind.body[1] * 0.6, kind.body[2] * 0.55]),
      silk: mat([44, 26, 84], { shine: true }), silkLine: mat([40, 20, 70]), eye: mat([250, 22, 14]),
      ...(kind.bands ? { band0: mat(kind.bands[0], { shine: true }), band1: mat(kind.bands[1], { shine: true }), band2: mat(kind.bands[2], { shine: true }) } : {}),
    },
    anchor: 0,
    weaponG: new Set(),
    fx: P.star ? { star: [0, hc[1], hc[2] + headR + 2] } : {},
    eyeStyle: P.eyes === 'none' ? 'none' : P.eyes,
    eyeMat: 'head',
    mouth: P.eyes === 'big' && spin === 0 ? { p: surf(0, hc[1] - 1.2 * K), c: hc } : undefined,
  };
}

/** Seidenfäden: schräg umlaufende, etwas dunklere Linien. */
function silkPattern(p: Vec3): string {
  const a = Math.atan2(p[2], p[0]);
  return Math.sin(p[1] * 1.15 + a * 2) > 0.78 ? 'silkLine' : 'silk';
}

// ---------------------------------------------------------------- Seidenkokon

/** Haltung des Kokons: langsames Pulsieren; getroffen wackelt er, beim Umfallen sackt er zusammen. */
interface Pulse {
  s: number;
  lean: number;
  sag: number;
  crack: number;
}
const PU = (s: number, o: Partial<Pulse> = {}): Pulse => ({ s, lean: 0, sag: 0, crack: 0, ...o });
const COCOON_POSES: Record<MonsterAnim, Pulse[]> = {
  idle: [PU(1), PU(1.03), PU(1.07), PU(1.03)],
  move: [PU(1), PU(1.03), PU(1.07), PU(1.03)],
  attack: [PU(1), PU(1.03), PU(1.07), PU(1.03)],
  hurt: [PU(0.97, { lean: 2.2 }), PU(1.02, { lean: -1.4 })],
  die: [PU(1, { lean: 1, crack: 0.5 }), PU(0.96, { sag: 0.25, crack: 1 }), PU(0.92, { sag: 0.5, crack: 1 }), PU(0.9, { sag: 0.75, crack: 1 }), PU(0.9, { sag: 0.85, crack: 1 })],
};

/**
 * Seidenkokon. Steht aufrecht auf einem kleinen Seidenpolster und pulsiert. `hatch` 0–1 zeigt das
 * Schlüpfen: Oben reißt die Seide auf, dann schieben sich Flügelspitzen heraus.
 */
export function buildKokon(anim: MonsterAnim, f: number, hatch = 0): Figure {
  const P = COCOON_POSES[anim][Math.min(f, COCOON_POSES[anim].length - 1)];
  const { prims, G, S, E, chain } = kit();
  const s = P.s, sag = P.sag;
  const H = 11 * CK * (1 - sag * 0.6);
  const lean = P.lean * CK;
  const c: Vec3 = [lean * 0.4, H, 0];
  const top: Vec3 = [lean, H * 1.62, 0];
  const crack = Math.max(P.crack, hatch > 0 ? Math.min(1, hatch * 2) : 0);
  // Riss: senkrechter dunkler Spalt vorn oben, wächst nach unten
  const body = (p: Vec3): string => {
    if (crack > 0 && p[2] > 2 && Math.abs(p[0] - lean * 0.6) < 1.1 && p[1] > H * (1.9 - crack * 0.9)) return 'crack';
    // Puls: in der Mitte leuchtet die Seide beim Ausdehnen etwas heller
    if (s > 1.05 && Math.abs(p[1] - H) < 3) return 'silkGlow';
    return silkPattern(p);
  };
  const g = G();
  E([0, 0.8, 0], [4.6 * CK, 1.2, 4.4 * CK], 'silkLine', g);
  E(c, [6.2 * CK * s * (1 + sag * 0.5), H, 5.8 * CK * s * (1 + sag * 0.5)], body, g);
  E(top, [4.1 * CK * s, 4.6 * CK * (1 - sag * 0.5), 3.9 * CK * s], body, g);
  // feiner Seidenfaden oben
  if (sag < 0.5) chain(add(top, [0, 4, 0], 1), add(top, [0.6, 8.5, -0.4], 1), 0.35, 0.25, 'silkLine', G());
  // Schlüpfen: Flügelspitzen schieben sich aus dem Riss
  if (hatch > 0.55) {
    const k = (hatch - 0.55) / 0.45;
    for (const sd of [-1, 1]) {
      const base: Vec3 = [lean + sd * 0.8, H * 1.55, 1.5];
      E(add(base, [sd * 2 * k, 4 * k, 0.6], 1), [1.4 + 2.6 * k, 3.5 + 4 * k, 0.6], 'wing', G(), { roll: sd * (0.35 + 0.5 * k) });
    }
    S([lean, H * 1.7 + 1.5 * k, 2.2], 1.6, 'mothBody', G());
  }
  return {
    prims,
    eyes: [],
    mats: {
      silk: mat([44, 26, 84], { shine: true }), silkLine: mat([40, 20, 68]), silkGlow: mat([48, 44, 90], { shine: true }), crack: mat([30, 30, 26]),
      ...MOTH_MATS,
    },
    anchor: 0,
    weaponG: new Set(),
    fx: {},
    eyeStyle: 'none',
  };
}

// ---------------------------------------------------------------- Dämmerfalter

/** Gedämpfte Farben: staubiges Altrosa-Grau mit ockerfarbenem Grund und Augenflecken. */
const MOTH_MATS: Record<string, Material> = {
  wing: mat([330, 18, 66]),
  wingBase: mat([34, 30, 70]),
  wingEdge: mat([316, 12, 40], { edge: true }),
  wingSpot: mat([42, 42, 70]),
  wingSpotCore: mat([300, 18, 24]),
  mothBody: mat([26, 14, 30], { shine: true }),
  mothFur: mat([38, 22, 70]),
  mothEye: mat([260, 10, 16], { shine: true }),
};

interface Flight {
  /** Flügelwinkel (Bogenmaß, 0 = waagerecht, positiv = nach oben) */
  wing: number;
  /** Höhe über dem Boden */
  h: number;
  fwd: number;
  /** Körper kippt nach vorn (Sturzflug) */
  pitch: number;
  eyes: boolean;
  star?: boolean;
}
const FL = (wing: number, h: number, o: Partial<Flight> = {}): Flight => ({ wing, h, fwd: 0, pitch: 0, eyes: true, ...o });
const MOTH_POSES: Record<MonsterAnim, Flight[]> = {
  // Schweben: ruhiger Flügelschlag, sanftes Auf und Ab
  idle: [FL(1.0, 17), FL(0.45, 17.6), FL(-0.2, 18), FL(0.45, 17.4)],
  move: [FL(1.05, 17), FL(0.35, 17.8), FL(-0.3, 18.2), FL(0.35, 17.6)],
  // Angriff: Flügel hoch, zurück, Sturz nach vorn, Treffer
  attack: [FL(1.1, 18), FL(1.2, 19, { fwd: -2 }), FL(-0.2, 14, { fwd: 4, pitch: 0.4 }), FL(0.2, 12, { fwd: 6, pitch: 0.5, star: true })],
  hurt: [FL(1.35, 18.5), FL(0.6, 17)],
  // Umfallen: trudelt herab und bleibt mit ausgebreiteten Flügeln liegen
  die: [FL(1.2, 15), FL(0.5, 10), FL(0.1, 5), FL(0, 2), FL(-0.05, 1.6, { eyes: false })],
};

export function buildFalter(anim: MonsterAnim, f: number, look: { mats?: Record<string, Material>; spot?: number } = {}): Figure {
  const P = MOTH_POSES[anim][Math.min(f, MOTH_POSES[anim].length - 1)];
  const { prims, G, S, E, chain } = kit();
  const H = P.h, Z = P.fwd;
  const lift = (z: number): number => -z * Math.sin(P.pitch) * 0.6;
  const gB = G();
  // Körper längs der z-Achse: Hinterleib, Brust mit hellem Pelzkragen, Kopf
  E([0, H + lift(-3.6), Z - 3.6], [1.5, 1.5, 4.2], 'mothBody', gB);
  S([0, H + 0.3, Z + 0.4], 2.1, 'mothFur', gB);
  const head: Vec3 = [0, H + 0.4 + lift(2.8), Z + 2.8];
  S(head, 1.5, 'mothBody', gB);
  for (const sd of [-1, 1]) {
    S(add(head, [sd * 1.0, 0.3, 0.6], 1), 0.75, 'mothEye', gB);
    // Fühler: geschwungen nach vorn oben, mit kleiner Keule
    const a = add(head, [sd * 0.6, 1.2, 0.4], 1), b = add(a, [sd * 1.2, 2.2, 1.4], 1), t = add(b, [sd * 0.6, 1.4, 1.4], 1);
    chain(a, b, 0.32, 0.28, 'mothBody', G());
    chain(b, t, 0.28, 0.28, 'mothBody', G());
    S(t, 0.6, 'mothBody', G());
  }
  // Flügel: vorne groß mit Augenfleck, hinten kleiner; beide Seiten spiegelbildlich
  const wings: { at: Vec3; L: number; W: number; sweep: number; spot: boolean; lag: number }[] = [
    { at: [1.2, H + 0.7, Z + 1.0], L: 10.5, W: 8.0, sweep: 0.3, spot: true, lag: 0 },
    { at: [1.0, H + 0.1, Z - 2.0], L: 8.0, W: 6.6, sweep: -0.5, spot: false, lag: 0.12 },
  ];
  for (const w of wings) {
    for (const sd of [-1, 1]) {
      const roll = sd * (P.wing - w.lag);
      const yaw = -sd * w.sweep;
      const at: Vec3 = [sd * w.at[0], w.at[1], w.at[2]];
      const c = add(at, rotY(rotZ([sd * w.L * 0.92, 0, 0], roll), yaw), 1);
      const pattern = (p: Vec3): string => {
        const l = rotZ(rotY(sub(p, c), -yaw), -roll);
        const s = (l[0] * sd) / w.L, t = l[2] / w.W;
        const rr = Math.hypot(s, t);
        if (rr > 0.9) return 'wingEdge';
        if (w.spot) {
          const d = Math.hypot(s - 0.3, t - 0.05), k = look.spot ?? 1;
          if (d < 0.1 * k) return 'wingSpotCore';
          if (d < 0.24 * k) return 'wingSpot';
        }
        return s < -0.42 ? 'wingBase' : 'wing';
      };
      E(c, [w.L, 0.4, w.W], pattern, G(), { yaw, roll });
    }
  }
  return {
    prims,
    eyes: [],
    mats: look.mats ?? MOTH_MATS,
    anchor: 0,
    weaponG: new Set(),
    fx: P.star ? { star: [0, H, Z + 6] } : {},
    eyeStyle: 'none',
  };
}

// ---------------------------------------------------------------- Familienboss

/** Dämmerkönigin: dieselben gedämpften Töne wie der Falter, nur dunkler, mit großen Augenflecken. */
const QUEEN_MATS: Record<string, Material> = {
  wing: mat([318, 18, 46]),
  wingBase: mat([30, 30, 52]),
  wingEdge: mat([300, 16, 26], { edge: true }),
  wingSpot: mat([40, 50, 64]),
  wingSpotCore: mat([290, 26, 16]),
  mothBody: mat([272, 14, 22], { shine: true }),
  mothFur: mat([36, 24, 62]),
  mothEye: mat([350, 26, 22], { shine: true }),
};

/**
 * Vergrößert eine fertige Figur maßstabsgetreu – Formen, Muster, Augen und Effekte. Muster und
 * Ausschnitte rechnen weiter in der Originalgröße, damit alles genau so aussieht, nur größer.
 */
export function scaleFigure(fig: Figure, k: number): Figure {
  const sc = (v: Vec3): Vec3 => [v[0] * k, v[1] * k, v[2] * k];
  const back = (v: Vec3): Vec3 => [v[0] / k, v[1] / k, v[2] / k];
  const m = (spec: MatSpec): MatSpec => (typeof spec === 'function' ? (p: Vec3) => spec(back(p)) : spec);
  return {
    ...fig,
    prims: fig.prims.map((p) =>
      p.t === 's'
        ? { ...p, c: sc(p.c), r: p.r * k, m: m(p.m) }
        : { ...p, c: sc(p.c), R: sc(p.R), m: m(p.m), clip: p.clip ? (q: Vec3) => p.clip!(back(q)) : p.clip },
    ),
    eyes: fig.eyes.map((e) => ({ p: sc(e.p), c: sc(e.c) })),
    mouth: fig.mouth ? { p: sc(fig.mouth.p), c: sc(fig.mouth.c) } : undefined,
    fx: { ...fig.fx, star: fig.fx.star ? sc(fig.fx.star) : fig.fx.star },
    eyeScale: k >= 2 ? 2 : fig.eyeScale,
  };
}

export const buildBorstenmutter = (anim: MonsterAnim, f: number, spin = 0): Figure => scaleFigure(buildRaupe(BORSTENMUTTER, anim, f, spin), BOSS_SCALE);
export const buildRiesenkokon = (anim: MonsterAnim, f: number, hatch = 0): Figure => {
  const fig = scaleFigure(buildKokon(anim, f, hatch), BOSS_SCALE);
  // beim Schlüpfen zeigen sich die dunkleren Flügel der Königin
  return { ...fig, mats: { ...fig.mats, ...QUEEN_MATS } };
};
export const buildDaemmerkoenigin = (anim: MonsterAnim, f: number): Figure => scaleFigure(buildFalter(anim, f, { mats: QUEEN_MATS, spot: 1.45 }), BOSS_SCALE);

// ---------------------------------------------------------------- Bildzeiten

const RAUPE_MS: Record<MonsterAnim, number[]> = { idle: [320, 320, 320, 320], move: [120, 120, 120, 120, 120, 120], attack: [220, 240, 80, 380], hurt: [130, 180], die: [140, 180, 200, 260, 600] };
const KOKON_MS: Record<MonsterAnim, number[]> = { idle: [520, 420, 620, 420], move: [520, 420, 620, 420], attack: [520, 420, 620, 420], hurt: [120, 200], die: [160, 180, 220, 260, 600] };
const FALTER_MS: Record<MonsterAnim, number[]> = { idle: [110, 90, 110, 90], move: [80, 70, 80, 70], attack: [160, 200, 70, 360], hurt: [110, 170], die: [140, 170, 200, 240, 600] };

const BOSS_SIZE = { w: 160, h: 140, originX: 80 };
const slower = (ms: Record<MonsterAnim, number[]>, k = 1.45): Record<MonsterAnim, number[]> =>
  Object.fromEntries(Object.entries(ms).map(([a, v]) => [a, v.map((x) => Math.round(x * k))])) as Record<MonsterAnim, number[]>;

/** Die Familie in derselben Form wie die Glibber (für Vorschau und später das Spiel). */
export const INSECT_MONSTERS: Record<string, MonsterDef> = {
  ...Object.fromEntries(
    Object.entries(RAUPE_KINDS).map(([id, k]) => [id, { ms: RAUPE_MS, build: (a: MonsterAnim, f: number) => buildRaupe(k, a, f), shadow: 0.55 * k.scale, spin: (t: number) => buildRaupe(k, 'idle', 0, t) }]),
  ),
  seidenkokon: { ms: KOKON_MS, build: (a, f) => buildKokon(a, f), shadow: 0.9, hatch: (t) => buildKokon('idle', 0, t) },
  daemmerfalter: { ms: FALTER_MS, build: (a, f) => buildFalter(a, f), shadow: 0.6 },
  // Familienboss in drei Gestalten; große Bilder, gemächlichere Bewegungen
  borstenmutter: { ms: slower(RAUPE_MS), build: (a, f) => buildBorstenmutter(a, f), size: BOSS_SIZE, shadow: 3, spin: (t) => buildBorstenmutter('idle', 0, t) },
  riesenkokon: { ms: slower(KOKON_MS), build: (a, f) => buildRiesenkokon(a, f), size: BOSS_SIZE, shadow: 2.2, hatch: (t) => buildRiesenkokon('idle', 0, t) },
  daemmerkoenigin: { ms: slower(FALTER_MS, 1.25), build: (a, f) => buildDaemmerkoenigin(a, f), size: BOSS_SIZE, shadow: 1.6 },
};
