// Gegner aus demselben Gerüst wie die Spielfigur: Kugeln und Ellipsoide, in fünf Richtungen
// in Pixel gerendert. Jede Haltung ist eine Folge von Schlüsselbildern mit Stauchen und Strecken.
// Koordinaten wie bei der Figur: y nach oben (Boden bei 0), z nach vorn.

import { KAEFER_MONSTERS } from './beetles.js';
import { PILZ_MONSTERS } from './mushrooms.js';
import { HOLZ_MONSTERS } from './wood.js';
import { BAT_MONSTERS } from './bats.js';
import { CANYON_MONSTERS } from './canyon.js';
import { MOOR_MONSTERS } from './moor.js';
import { ANT_MONSTERS } from './ants.js';
import { EAGLE_MONSTERS } from './eagles.js';
import { RAT_MONSTERS } from './rats.js';
import { WOLF_MONSTERS } from './wolves.js';
import { INSECT_MONSTERS } from './insects.js';
import { type Figure, type MatSpec, type Material, type Prim, type Vec3, add, lerp, norm, ramp } from './render.js';

export type MonsterAnim = 'idle' | 'move' | 'attack' | 'hurt' | 'die';

export interface MonsterDef {
  /** Bildzeiten je Haltung in Millisekunden */
  ms: Record<MonsterAnim, number[]>;
  build: (anim: MonsterAnim, f: number) => Figure;
  /** Bildgröße, falls größer als 64 × 100 (Fußpunkt unten mittig) */
  size?: { w: number; h: number; originX: number };
  /** Größe des Schattens (1 = Glibber) */
  shadow?: number;
  /** Verwandlungen: Bild bei Fortschritt 0–1 (Einspinnen bzw. Schlüpfen) */
  spin?: (t: number) => Figure;
  hatch?: (t: number) => Figure;
  /** Ballen zerplatzt (Alter Wälzer) */
  burst?: (t: number) => Figure;
}

// ---------------------------------------------------------------- Glibber

/** Haltung des Glibbers in einem Bild: Stauchen/Strecken, Höhe über dem Boden, Vorlehnen. */
interface Blob {
  sx: number;
  sy: number;
  lift: number;
  /** Vorlehnen: Oberseite nach vorn versetzt */
  lean: number;
  /** Ganzer Körper nach vorn (Angriffssprung) */
  fwd: number;
  eyes: 'big' | 'shut' | 'none';
  /** Blatt kippt zur Seite (Umfallen) */
  droop: number;
  star?: boolean;
}
const B = (sx: number, sy: number, lift = 0, lean = 0, fwd = 0, eyes: Blob['eyes'] = 'big', droop = 0, star = false): Blob => ({ sx, sy, lift, lean, fwd, eyes, droop, star });

const GLIBBER_POSES: Record<MonsterAnim, Blob[]> = {
  // leises Wabern im Stand
  idle: [B(1, 1), B(1.02, 0.97), B(1.04, 0.94), B(1.02, 0.97)],
  // Hüpfen: ducken, abspringen, oben, fallen, aufsetzen, nachfedern
  move: [B(1.12, 0.82), B(0.9, 1.15, 2, 0.8), B(0.94, 1.08, 6, 0.4), B(1, 1, 5), B(0.96, 1.05, 1.5, -0.4), B(1.15, 0.8)],
  // Angriff wie bei der Figur: bereit, zurückziehen, vorspringen, Aufprall mit Stern
  attack: [B(1, 0.96), B(1.2, 0.72, 0, -3, -1.5), B(0.88, 1.12, 3, 5, 4), B(1.22, 0.78, 0, 3, 6, 'big', 0, true)],
  // getroffen: zusammenzucken, Augen zu, nachwackeln
  hurt: [B(1.14, 0.84, 0, -1.5, 0, 'shut'), B(0.95, 1.08, 0, 0.5, 0, 'shut')],
  // Umfallen: zerfließt zur Pfütze, das Blatt kippt um
  die: [B(1.14, 0.84, 0, 0, 0, 'shut'), B(1.3, 0.6, 0, 0, 0, 'shut', 0.4), B(1.55, 0.38, 0, 0, 0, 'shut', 0.9), B(1.8, 0.2, 0, 0, 0, 'none', 1.3), B(2.0, 0.1, 0, 0, 0, 'none', 1.55)],
};

// ---------------------------------------------------------------- Glibber-Familie

type Topper = 'sprout' | 'mushroom' | 'lily' | 'ember' | 'crystal' | 'wisp' | 'crown';

/** Eine Glibber-Art: Farbe, Größe, Aufsatz, Augen und Haut. */
export interface GlibberKind {
  name: string;
  level: number;
  /** Farbton, Sättigung, Helligkeit des Gelees */
  hsl: [number, number, number];
  /** Farbe des hellen Randes unten (durchscheinendes Licht bzw. Glut) */
  glow: [number, number, number];
  scale: number;
  topper: Topper;
  /** Muster auf der Haut */
  skin?: 'moss' | 'frost';
  /** Schwebt über dem Boden (Nebelglibber) */
  float?: number;
  /** Augen: freundlich dunkel oder leuchtend */
  eyes: 'cute' | 'glow';
  mouth: boolean;
}

export const GLIBBER_KINDS: Record<string, GlibberKind> = {
  glibber: { name: 'Glibber', level: 1, hsl: [152, 40, 64], glow: [140, 46, 78], scale: 1, topper: 'sprout', eyes: 'cute', mouth: true },
  moosglibber: { name: 'Moosglibber', level: 5, hsl: [92, 34, 50], glow: [84, 40, 66], scale: 1.08, topper: 'mushroom', skin: 'moss', eyes: 'cute', mouth: true },
  bachglibber: { name: 'Bachglibber', level: 10, hsl: [204, 56, 62], glow: [192, 64, 80], scale: 1.12, topper: 'lily', eyes: 'cute', mouth: true },
  glutglibber: { name: 'Glutglibber', level: 18, hsl: [14, 66, 54], glow: [40, 92, 64], scale: 1.15, topper: 'ember', eyes: 'cute', mouth: true },
  frostglibber: { name: 'Frostglibber', level: 24, hsl: [194, 44, 80], glow: [190, 60, 90], scale: 1.18, topper: 'crystal', skin: 'frost', eyes: 'cute', mouth: true },
  nebelglibber: { name: 'Nebelglibber', level: 30, hsl: [268, 18, 72], glow: [262, 26, 84], scale: 1.12, topper: 'wisp', float: 4, eyes: 'glow', mouth: false },
  urglibber: { name: 'Urglibber', level: 20, hsl: [150, 42, 60], glow: [138, 48, 76], scale: 2.7, topper: 'crown', eyes: 'cute', mouth: true },
};

function glibberMats(k: GlibberKind): Record<string, Material> {
  const [h, s, l] = k.hsl;
  const glowEyes = (): Material => ({ r: [[255, 238, 150], [255, 226, 120], [255, 214, 96], [255, 230, 140], [255, 244, 190], [255, 252, 224]] });
  return {
    jelly: { r: ramp(h, s, l), shine: true },
    jellyGlow: { r: ramp(...k.glow), shine: true },
    bubble: { r: ramp(k.glow[0], k.glow[1] - 6, Math.min(90, k.glow[2] + 8)), shine: true },
    skinMark: { r: ramp(k.skin === 'frost' ? 196 : 84, k.skin === 'frost' ? 30 : 44, k.skin === 'frost' ? 92 : 36), shine: k.skin === 'frost' },
    leaf: { r: ramp(96, 52, 50) },
    stem: { r: ramp(100, 36, 40) },
    stemLight: { r: ramp(40, 28, 84) },
    cap: { r: ramp(4, 62, 50), shine: true },
    capDot: { r: ramp(40, 30, 92) },
    lilyPad: { r: ramp(118, 46, 40), edge: true },
    petal: { r: ramp(340, 54, 86), shine: true },
    petalCore: { r: ramp(48, 86, 60) },
    flame: { r: ramp(28, 96, 58), shine: true },
    flameCore: { r: ramp(50, 100, 72), shine: true },
    ice: { r: ramp(188, 60, 86), shine: true },
    eye: k.eyes === 'glow' ? glowEyes() : { r: ramp(h > 200 && h < 300 ? 230 : 170, 34, 14) },
  };
}

/** Ein Glibber der Familie in einer Haltung. */
function buildGlibber(kind: GlibberKind, anim: MonsterAnim, f: number): Figure {
  const P = GLIBBER_POSES[anim][Math.min(f, GLIBBER_POSES[anim].length - 1)];
  const K = kind.scale;
  const prims: Prim[] = [];
  let gid = 0;
  const G = (): number => ++gid;
  const S = (c: Vec3, r: number, m: MatSpec, g: number): void => void prims.push({ t: 's', c, r, m, g });
  const E = (c: Vec3, R: Vec3, m: MatSpec, g: number, clip?: (p: Vec3) => boolean, yaw?: number): void => void prims.push({ t: 'e', c, R, m, g, clip, yaw });
  const chain = (a: Vec3, b: Vec3, r1: number, r2: number, m: MatSpec, g: number): void => {
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (Math.min(r1, r2) * 0.4)));
    for (let i = 0; i <= n; i++) S([lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n), lerp(a[2], b[2], i / n)], lerp(r1, r2, i / n), m, g);
  };

  // Schweben: Nebelglibber hängen in der Luft und wiegen sich leicht
  const hover = kind.float ? kind.float + Math.sin(((f + (anim === 'idle' ? 0 : 2)) / 4) * Math.PI * 2) * 1 : 0;
  const die = anim === 'die';
  // Tropfenform: breiter, aufliegender Bauch, darüber ein schmalerer Kopf mit eingedrehter Spitze
  const RX = 13.5 * P.sx * K, RY = 9.5 * P.sy * K, RZ = 12.5 * P.sx * K;
  const base = P.lift * K + (die ? 0 : hover);
  const fwd = P.fwd * K, lean = P.lean * K;
  const c: Vec3 = [0, base + RY, fwd];
  const headC: Vec3 = [0, base + RY * 1.75, fwd + lean * 0.6];
  const tipA: Vec3 = [0, base + RY * 2.35, fwd + lean];
  const tipB: Vec3 = add(tipA, norm([0.25, 0.6 * P.sy + 0.2, -0.75]), 3.2 * P.sy * K);
  // Bläschen: an den Seiten und oben hinten, weg vom Gesicht (beim Urglibber mehr und größer)
  const bubbles: [Vec3, number][] = [[[-9, 1.2, -4], 1.2], [[8.5, 0.9, -5], 1.0], [[-3, 1.75, -6], 0.9]];
  if (K > 2) bubbles.push([[6, 1.5, -2], 1.3], [[-7, 0.6, -7], 1.1], [[2, 0.5, -9], 1.4]);
  const body = (p: Vec3): string => {
    for (const [b, r] of bubbles) {
      const q: Vec3 = [b[0] * P.sx * K, base + RY * b[1], fwd + b[2] * P.sx * K];
      if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < (r + 1.2) * Math.sqrt(K)) return 'bubble';
    }
    if (kind.skin === 'moss' && Math.sin(p[0] * 0.55 / K + 1) + Math.sin(p[2] * 0.6 / K + p[1] * 0.45 / K) > 1.25) return 'skinMark';
    if (kind.skin === 'frost' && p[1] > base + RY * 1.1 && Math.sin(p[0] * 1.3 / K) * Math.sin(p[2] * 1.1 / K + p[1] * 0.7 / K) > 0.55) return 'skinMark';
    return p[1] < base + 2.2 * P.sy * K ? 'jellyGlow' : 'jelly';
  };
  const gB = G();
  E(c, [RX, RY, RZ], body, gB, (p) => p[1] < base + 0.8 && P.lift === 0 && !kind.float);
  E(headC, [RX * 0.56, RY * 0.78, RZ * 0.56], body, gB);
  // Spitze wird mit dem Körper gestaucht, damit beim Zerfließen nichts stehen bleibt
  const tipR = 3.2 * K * Math.sqrt(P.sx * P.sy);
  chain(tipA, tipB, tipR, Math.min(1.0 * K, tipR * 0.4), 'jelly', gB);
  // Nebelglibber: ausfransende Schwaden unter dem Körper statt einer Standfläche
  if (kind.topper === 'wisp' && !die) {
    for (const [x, z, len] of [[-5, -3, 6], [3, -5, 8], [6, 2, 5], [-2, 4, 5]]) {
      const a: Vec3 = [x * P.sx * K, base + 1.5 * K, fwd + z * P.sx * K];
      chain(a, add(a, norm([x * 0.08, -1, -0.5]), len * K * 0.6), 2.2 * K, 0.5, 'jelly', gB);
    }
  }

  // Aufsatz auf der Spitze; beim Umfallen kippt er zur Seite
  const tilt = (v: Vec3): Vec3 => norm([v[0] + P.droop * 1.4, v[1] - P.droop * 0.3, v[2]]);
  const gT = G();
  switch (kind.topper) {
    case 'sprout': {
      const top = add(tipB, tilt([0, 1, 0]), 3.2 * K);
      chain(add(tipB, [0, -0.6, 0], 1), top, 0.6 * K, 0.5 * K, 'stem', gT);
      for (const sd of [-1, 1]) {
        const dir = norm([sd, 0.75 - P.droop * (sd > 0 ? 0.2 : 1.1), 0.15]);
        const mid = add(top, dir, 2.0 * K), tip = add(top, dir, 4.2 * K);
        chain(top, mid, 0.5 * K, 1.45 * K, 'leaf', gT);
        chain(mid, tip, 1.45 * K, 0.45 * K, 'leaf', gT);
      }
      break;
    }
    case 'mushroom': {
      // kleiner Fliegenpilz: heller Stiel, roter Hut mit weißen Tupfen
      const top = add(tipB, tilt([0.15, 1, 0]), 3.0 * K);
      chain(add(tipB, [0, -0.8, 0], 1), top, 1.1 * K, 1.0 * K, 'stemLight', gT);
      const capC = add(top, [0, 0.8 * K, 0], 1);
      const dots: Vec3[] = [[2.4, 1.2, 1.4], [-2.2, 1.0, 1.8], [0.4, 2.1, -1.2], [-1.4, 1.4, -2.6], [2.8, 0.6, -1.6]];
      E(capC, [4.6 * K, 2.6 * K, 4.6 * K], (p) => (dots.some((d) => Math.hypot(p[0] - capC[0] - d[0] * K, p[1] - capC[1] - d[1] * K, p[2] - capC[2] - d[2] * K) < 1.05 * K) ? 'capDot' : 'cap'), gT, (p) => p[1] < capC[1] - 0.4 * K);
      break;
    }
    case 'lily': {
      // Seerosenblatt mit Kerbe, darauf eine Blüte
      const padC = add(tipB, [0, 0.4 * K, 0], 1);
      // leicht gewölbt wie ein Schirm, damit es auch von der Seite als Blatt zu erkennen ist
      E(padC, [6.8 * K, 2.4 * K, 6.2 * K], 'lilyPad', gT, (p) => {
        const dx = p[0] - padC[0], dz = p[2] - padC[2];
        return p[1] < padC[1] + 0.6 * K || (dz > 0 && Math.abs(dx) < dz * 0.35); // nur die Kuppe, Kerbe nach vorn
      });
      const bloom = add(padC, [-1 * K, 2.8 * K, -1 * K], 1);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        S(add(bloom, [Math.cos(a) * 1.5 * K, 0.4 * K, Math.sin(a) * 1.5 * K], 1), 1.25 * K, 'petal', G());
      }
      S(add(bloom, [0, 0.9 * K, 0], 1), 0.9 * K, 'petalCore', gT);
      break;
    }
    case 'ember': {
      // drei Flämmchen, die von Bild zu Bild leicht flackern
      const flick = [1, 0.8, 1.15, 0.9, 1.05, 0.85][(f + (anim === 'move' ? 1 : 0)) % 6];
      const flames: [number, number, number][] = [[0, 6.5, 0], [-2.4, 4.5, 0.5], [2.2, 4.0, -0.6]];
      flames.forEach(([x, len, z], i) => {
        const a = add(tipB, [x * K, -0.5 * K, z * K], 1);
        const b = add(a, tilt([x * 0.08, 1, 0]), len * K * (i === 0 ? flick : 2 - flick));
        chain(a, b, 1.7 * K, 0.35 * K, 'flame', G());
        chain(a, add(a, tilt([0, 1, 0]), len * K * 0.45), 1.0 * K, 0.3 * K, 'flameCore', G());
      });
      break;
    }
    case 'crystal': {
      // Eiskristalle: ein großer in der Mitte, zwei kleinere schräg
      const spikes: [Vec3, number][] = [[[0.1, 1, 0], 7], [[-0.75, 0.75, 0.2], 4.5], [[0.7, 0.7, -0.4], 4]];
      for (const [d, len] of spikes) {
        const a = add(tipB, [0, -0.8 * K, 0], 1);
        chain(a, add(a, tilt(d), len * K), 1.6 * K, 0.2 * K, 'ice', G());
      }
      break;
    }
    case 'crown': {
      // Blätterkrone: sechs Blätter im Kreis, in der Mitte eine große Blüte
      // Der Kranz ist für einen Supergegner groß und prächtig: lange Blätter, große Blüte
      const ring = add(tipB, [0, -1.0 * K, 0], 1);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.3;
        const dir = tilt([Math.cos(a) * 0.8, 1, Math.sin(a) * 0.8]);
        const mid = add(ring, dir, 3.0 * K), tip = add(ring, dir, 6.4 * K);
        chain(ring, mid, 0.7 * K, 1.7 * K, 'leaf', G());
        chain(mid, tip, 1.7 * K, 0.5 * K, 'leaf', G());
      }
      const bloom = add(ring, [0, 3.4 * K, 0], 1);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        S(add(bloom, [Math.cos(a) * 1.9 * K, 0.2 * K, Math.sin(a) * 1.9 * K], 1), 1.45 * K, 'petal', G());
      }
      S(add(bloom, [0, 0.9 * K, 0], 1), 1.2 * K, 'petalCore', gT);
      break;
    }
    case 'wisp':
      break;
  }

  // Augen und Mund vorn auf dem Bauch
  const surf = (x: number, y: number): Vec3 => {
    const ly = (y - c[1]) / RY, lx = x / RX;
    const lz = Math.sqrt(Math.max(0, 1 - lx * lx - ly * ly));
    return [x, y, c[2] + RZ * lz - 0.3];
  };
  const eyeY = base + RY * 1.25;
  const eyes = P.eyes === 'none' ? [] : [-1, 1].map((sd) => ({ p: surf(sd * 4.3 * P.sx * K, eyeY), c }));
  return {
    prims,
    eyes,
    mats: glibberMats(kind),
    anchor: 0,
    weaponG: new Set(),
    fx: P.star ? { star: [0, base + RY * 0.9, c[2] + RZ + 2] } : {},
    eyeStyle: P.eyes,
    eyeScale: K > 2 ? 2 : 1,
    eyeMat: 'jelly',
    mouth: P.eyes === 'big' && kind.mouth ? { p: surf(0, base + RY * 0.82), c } : undefined,
  };
}

/** Bildzeiten des Glibbers; große Arten bewegen sich etwas gemächlicher. */
const GLIBBER_MS: Record<MonsterAnim, number[]> = { idle: [300, 300, 300, 300], move: [110, 90, 110, 110, 90, 120], attack: [200, 260, 70, 380], hurt: [120, 180], die: [150, 150, 200, 250, 600] };
const slower = (f: number): Record<MonsterAnim, number[]> =>
  Object.fromEntries(Object.entries(GLIBBER_MS).map(([k, v]) => [k, v.map((ms) => Math.round(ms * f))])) as Record<MonsterAnim, number[]>;

export const MONSTERS: Record<string, MonsterDef> = {
  ...Object.fromEntries(
  Object.entries(GLIBBER_KINDS).map(([id, kind]) => [
    id,
    {
      ms: kind.scale > 2 ? slower(1.45) : GLIBBER_MS,
      build: (anim: MonsterAnim, f: number) => buildGlibber(kind, anim, f),
      // große Gegner brauchen ein größeres Bild
      size: kind.scale > 2 ? { w: 112, h: 120, originX: 56 } : undefined,
    },
  ]),
),
  // Raupen-Familie samt Familienboss
  ...INSECT_MONSTERS,
  // Kullerkäfer- und Kugelkäfer-Familie samt Bossen
  ...KAEFER_MONSTERS,
  ...PILZ_MONSTERS,
  ...HOLZ_MONSTERS,
  // Abwasserkanäle: Ratten; Fledermäuse auch für Höhlen
  ...RAT_MONSTERS,
  ...BAT_MONSTERS,
  ...EAGLE_MONSTERS,
  ...WOLF_MONSTERS,
  ...ANT_MONSTERS,
  // Irrlichtmoor: Irrlichter und Kröten
  ...MOOR_MONSTERS,
  ...CANYON_MONSTERS,
};
