// Gegner aus demselben Gerüst wie die Spielfigur: Kugeln und Ellipsoide, in fünf Richtungen
// in Pixel gerendert. Jede Haltung ist eine Folge von Schlüsselbildern mit Stauchen und Strecken.
// Koordinaten wie bei der Figur: y nach oben (Boden bei 0), z nach vorn.

import { type Figure, type MatSpec, type Material, type Prim, type Vec3, add, lerp, norm, ramp } from './render.js';

export type MonsterAnim = 'idle' | 'move' | 'attack' | 'hurt' | 'die';

export interface MonsterDef {
  /** Bildzeiten je Haltung in Millisekunden */
  ms: Record<MonsterAnim, number[]>;
  build: (anim: MonsterAnim, f: number) => Figure;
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

const glibberMats = (): Record<string, Material> => ({
  // minzgrünes Gelee mit kräftigem Glanz; unten ein heller Rand wie durchscheinendes Licht
  jelly: { r: ramp(152, 40, 64), shine: true },
  jellyGlow: { r: ramp(140, 46, 78), shine: true },
  bubble: { r: ramp(140, 40, 86), shine: true },
  leaf: { r: ramp(96, 52, 50) },
  stem: { r: ramp(100, 36, 40) },
  eye: { r: ramp(170, 34, 14) },
});

/** Glibber: ein Tropfen aus minzgrünem Gelee mit einem Keimling obendrauf, etwa 0,55 m hoch. */
function buildGlibber(anim: MonsterAnim, f: number): Figure {
  const P = GLIBBER_POSES[anim][Math.min(f, GLIBBER_POSES[anim].length - 1)];
  const prims: Prim[] = [];
  let gid = 0;
  const G = (): number => ++gid;
  const S = (c: Vec3, r: number, m: MatSpec, g: number): void => void prims.push({ t: 's', c, r, m, g });
  const E = (c: Vec3, R: Vec3, m: MatSpec, g: number, clip?: (p: Vec3) => boolean, yaw?: number): void => void prims.push({ t: 'e', c, R, m, g, clip, yaw });
  const chain = (a: Vec3, b: Vec3, r1: number, r2: number, m: MatSpec, g: number): void => {
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (Math.min(r1, r2) * 0.4)));
    for (let i = 0; i <= n; i++) S([lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n), lerp(a[2], b[2], i / n)], lerp(r1, r2, i / n), m, g);
  };

  // Tropfenform: breiter, aufliegender Bauch, darüber ein schmalerer Kopf mit eingedrehter Spitze
  const RX = 13.5 * P.sx, RY = 9.5 * P.sy, RZ = 12.5 * P.sx;
  const base = P.lift;
  const c: Vec3 = [0, base + RY, P.fwd];
  const headC: Vec3 = [0, base + RY * 1.75, P.fwd + P.lean * 0.6];
  const tipA: Vec3 = [0, base + RY * 2.35, P.fwd + P.lean];
  const tipB: Vec3 = add(tipA, norm([0.25, 0.6 * P.sy + 0.2, -0.75]), 3.2 * P.sy);
  // Bläschen: an den Seiten und oben hinten, weg vom Gesicht
  const bubbles: [Vec3, number][] = [[[-9, 1.2, -4], 1.2], [[8.5, 0.9, -5], 1.0], [[-3, 1.75, -6], 0.9]];
  const body = (p: Vec3): string => {
    for (const [b, r] of bubbles) {
      const q: Vec3 = [b[0] * P.sx, base + RY * b[1], P.fwd + b[2] * P.sx];
      if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < r + 1.2) return 'bubble';
    }
    return p[1] < base + 2.2 * P.sy ? 'jellyGlow' : 'jelly';
  };
  const gB = G();
  E(c, [RX, RY, RZ], body, gB, (p) => p[1] < base + 0.8 && P.lift === 0);
  E(headC, [RX * 0.56, RY * 0.78, RZ * 0.56], body, gB);
  // Spitze wird mit dem Körper gestaucht, damit beim Zerfließen nichts stehen bleibt
  const tipR = 3.2 * Math.sqrt(P.sx * P.sy);
  chain(tipA, tipB, tipR, Math.min(1.0, tipR * 0.4), 'jelly', gB);

  // Keimling: dünner Stiel aus der Spitze, zwei runde Blättchen; beim Umfallen kippt er
  const sproutTop = add(tipB, norm([P.droop * 1.4, 1 - P.droop * 0.3, 0]), 3.2);
  const gL = G();
  chain(add(tipB, [0, -0.6, 0], 1), sproutTop, 0.6, 0.5, 'stem', gL);
  // zwei Blättchen als kleines V, schmal am Stiel, breit in der Mitte, spitz am Ende
  for (const sd of [-1, 1]) {
    const up = 0.75 - P.droop * (sd > 0 ? 0.2 : 1.1);
    const dir = norm([sd * 1, up, 0.15]);
    const mid = add(sproutTop, dir, 2.0), tip = add(sproutTop, dir, 4.2);
    chain(sproutTop, mid, 0.5, 1.45, 'leaf', gL);
    chain(mid, tip, 1.45, 0.45, 'leaf', gL);
  }

  // Augen und Mund vorn auf dem Bauch
  const surf = (x: number, y: number): Vec3 => {
    const ly = (y - c[1]) / RY, lx = x / RX;
    const lz = Math.sqrt(Math.max(0, 1 - lx * lx - ly * ly));
    return [x, y, c[2] + RZ * lz - 0.3];
  };
  const eyeY = base + RY * 1.25;
  const eyes = P.eyes === 'none' ? [] : [-1, 1].map((sd) => ({ p: surf(sd * 4.3 * P.sx, eyeY), c }));
  return {
    prims,
    eyes,
    mats: glibberMats(),
    anchor: 0,
    weaponG: new Set(),
    fx: P.star ? { star: [0, base + RY * 0.9, c[2] + RZ + 2] } : {},
    eyeStyle: P.eyes,
    eyeMat: 'jelly',
    mouth: P.eyes === 'big' ? { p: surf(0, base + RY * 0.82), c } : undefined,
  };
}

export const MONSTERS: Record<string, MonsterDef> = {
  glibber: {
    ms: { idle: [300, 300, 300, 300], move: [110, 90, 110, 110, 90, 120], attack: [200, 260, 70, 380], hurt: [120, 180], die: [150, 150, 200, 250, 600] },
    build: buildGlibber,
  },
};
