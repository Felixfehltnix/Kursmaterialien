// Käfer: zwei Familien mit gleichem Körperbau – sechs kurze Beine unter einem echten Panzer
// (Deckflügel mit Naht und Glanz, dunkles Halsschild, Rand über den Beinen). Gleiche Bauweise wie
// Glibber und Raupen: Kugeln und Ellipsoide, in fünf Richtungen in Pixel gerendert. y nach oben,
// z nach vorn.
//
// Kullerkäfer-Familie: rollen Ballen (Kullerkäfer, Mooswälzer, Dornwälzer, Der Alte Wälzer).
// Kugelkäfer-Familie: rollen sich ein (Kugelkäfer, Panzerkugler, Steinkugler, Der Kugelkönig).
// Alle graben sich aus dem Boden und wandern ab und zu wie Maulwürfe unter der Erde.

import type { MonsterAnim, MonsterDef } from './monsters.js';
import { type Figure, type MatSpec, type Material, type Prim, type Vec3, add, lerp, norm, ramp, rotZ } from './render.js';

type HSL = [number, number, number];
const mat = (c: HSL, x: Partial<Material> = {}): Material => ({ r: ramp(c[0], c[1], c[2]), ...x });

export interface KaeferKind {
  name: string;
  level: number;
  scale: number;
  /** Wölbung des Panzers (1 = flach wie ein Laufkäfer, höher = runder) */
  dome: number;
  shell: HSL;
  /** Mittelnaht und Rillen */
  seam: HSL;
  /** helle Rillen quer über den Panzer (Kugelkäfer) */
  ridge?: HSL;
  head: HSL;
  /** Halsschild: dunkler als die Deckflügel, damit der Panzer klar abgesetzt ist */
  pro: HSL;
  leg: HSL;
  /** Fühler mit Fächerkeule (Kullerkäfer) oder kurz mit Knopf */
  antenna: 'fan' | 'knob';
  family: 'kuller' | 'kugel';
  /** schiebt einen Ballen vor sich her (Kullerkäfer-Familie); Größe relativ zum Moosbällchen */
  ball?: boolean;
  ballR?: number;
  ballStyle?: BallStyle;
  /** Muster auf dem Panzer */
  pattern?: 'moss' | 'lichen' | 'stone' | 'royal' | 'rust' | 'grime';
  /** Familienboss: großes Bild */
  boss?: boolean;
}
export type BallStyle = 'moss' | 'burr' | 'ancient' | 'muck';

export const KAEFER_KINDS: Record<string, KaeferKind> = {
  // klein, glänzend dunkelbraun mit kupfernem Schimmer, Fächerfühler – schiebt ein Moosbällchen
  kullerkaefer: { name: 'Kullerkäfer', level: 4, family: 'kuller', scale: 1.45, dome: 1.0, shell: [24, 58, 38], seam: [16, 40, 12], head: [16, 30, 16], pro: [16, 32, 15], leg: [20, 30, 17], antenna: 'fan', ball: true },
  // groß, schwarzgrün mit Moosflecken auf dem Panzer – wälzt einen Ballen fast so hoch wie er selbst
  mooswaelzer: { name: 'Mooswälzer', level: 10, family: 'kuller', scale: 2.05, dome: 1.05, shell: [120, 14, 20], seam: [130, 20, 8], head: [120, 12, 12], pro: [120, 12, 11], leg: [120, 10, 12], antenna: 'fan', ball: true, ballR: 1.55, pattern: 'moss' },
  // rostrot-violetter Panzer, rollt einen Ballen aus Kletten und Dornen
  dornwaelzer: { name: 'Dornwälzer', level: 16, family: 'kuller', scale: 2.3, dome: 1.0, shell: [352, 42, 30], seam: [350, 40, 12], head: [350, 26, 14], pro: [350, 30, 13], leg: [350, 22, 14], antenna: 'fan', ball: true, ballR: 1.6, ballStyle: 'burr' },
  // Familienboss: uralt, Panzer grau-braun voller Flechten und kleiner Pilze, riesiger bemooster Ballen
  alterwaelzer: { name: 'Der Alte Wälzer', level: 24, family: 'kuller', scale: 3.4, dome: 1.1, shell: [30, 24, 26], seam: [30, 20, 12], head: [30, 18, 16], pro: [30, 18, 15], leg: [30, 14, 16], antenna: 'fan', ball: true, ballR: 1.85, ballStyle: 'ancient', pattern: 'lichen', boss: true },
  // rund, dunkles Olivgrün mit hellen Panzerrillen – rollt sich bei Gefahr zur Kugel ein
  // Kanäle: schmutzig graugrün mit Schlammkrusten, rollt einen tropfenden Schlammballen
  schlammwaelzer: { name: 'Schlammwälzer', level: 13, family: 'kuller', scale: 2.15, dome: 1.0, shell: [70, 16, 22], seam: [70, 18, 10], head: [60, 14, 14], pro: [64, 14, 13], leg: [60, 12, 14], antenna: 'fan', ball: true, ballR: 1.55, ballStyle: 'muck', pattern: 'grime' },
  kugelkaefer: { name: 'Kugelkäfer', level: 5, family: 'kugel', scale: 1.75, dome: 1.3, shell: [80, 30, 40], seam: [84, 26, 24], ridge: [60, 34, 62], head: [74, 24, 30], pro: [84, 28, 24], leg: [70, 20, 24], antenna: 'knob' },
  // stahlgraublaue, dicke Platten – rollt sich schon bei Treffern ein und rollt als Angriff
  panzerkugler: { name: 'Panzerkugler', level: 11, family: 'kugel', scale: 2.1, dome: 1.3, shell: [212, 16, 38], seam: [216, 20, 16], ridge: [205, 18, 60], head: [212, 14, 26], pro: [214, 16, 22], leg: [214, 12, 20], antenna: 'knob' },
  // Platten wie Stein: grau mit Sprenkeln und Rissen, ein wenig Moos in den Fugen
  steinkugler: { name: 'Steinkugler', level: 17, family: 'kugel', scale: 2.4, dome: 1.35, shell: [38, 8, 46], seam: [30, 10, 22], ridge: [42, 10, 62], head: [36, 8, 32], pro: [36, 8, 30], leg: [36, 8, 24], antenna: 'knob', pattern: 'stone' },
  // Kanäle: Platten wie altes Kupferrohr – grünspanig mit rostigen Kanten, rollt durch die Rohre
  rohrkugler: { name: 'Rohrkugler', level: 15, family: 'kugel', scale: 2.25, dome: 1.3, shell: [168, 30, 34], seam: [20, 50, 20], ridge: [24, 56, 40], head: [168, 22, 24], pro: [20, 40, 22], leg: [20, 30, 20], antenna: 'knob', pattern: 'rust' },
  // Familienboss: dunkles Bronzegrün, goldene Plattenkanten, Zackenkrone auf dem Halsschild
  kugelkoenig: { name: 'Der Kugelkönig', level: 25, family: 'kugel', scale: 3.5, dome: 1.3, shell: [150, 30, 24], seam: [150, 30, 10], ridge: [44, 70, 54], head: [150, 24, 18], pro: [150, 26, 16], leg: [150, 20, 14], antenna: 'knob', pattern: 'royal', boss: true },
};
/** Bildgröße der Familienbosse (wie die Borstenmutter) */
export const KAEFER_BOSS_SIZE = { w: 160, h: 140, originX: 80 };

/** Haltung eines Käfers in einem Bild. */
interface Pose {
  /** Schrittphase der Beine (Dreifußgang) und Schrittweite */
  step: number;
  stride: number;
  /** Atmen / Zittern der Fühler */
  breathe: number;
  /** ganzer Körper nach vorn (Kopfstoß) und Vorderteil anheben */
  fwd: number;
  rear: number;
  /** Zusammenzucken */
  squeeze: number;
  /** auf den Rücken kippen, 0–1 (1 = liegt auf dem Rücken) */
  flip: number;
  /** Beine strampeln (auf dem Rücken) */
  kick: number;
  eyes: 'big' | 'shut' | 'none';
  star?: boolean;
}
const Q = (o: Partial<Pose> = {}): Pose => ({ step: 0, stride: 0, breathe: 0, fwd: 0, rear: 0, squeeze: 0, flip: 0, kick: 0, eyes: 'big', ...o });
const STEP6 = [0, 1, 2, 3, 4, 5].map((i) => (i / 6) * Math.PI * 2);

const POSES: Record<MonsterAnim, Pose[]> = {
  // leises Atmen, Fühler zucken
  idle: [Q(), Q({ breathe: 1 }), Q({ breathe: 0.4 }), Q({ breathe: -0.6 })],
  // Krabbeln im Dreifußgang
  move: STEP6.map((s) => Q({ step: s, stride: 1 })),
  // Kopfstoß: Vorderteil hoch, zurück, nach vorn stoßen, Treffer
  attack: [Q({ rear: 0.4 }), Q({ rear: 1, fwd: -1.6 }), Q({ rear: 0.3, fwd: 3 }), Q({ fwd: 3.6, star: true })],
  // getroffen: zusammenzucken, Augen zu
  hurt: [Q({ squeeze: 1, eyes: 'shut', fwd: -1 }), Q({ squeeze: 0.4, eyes: 'shut', fwd: -0.4 })],
  // Umfallen: kippt zur Seite und auf den Rücken, strampelt kurz, liegt dann still
  die: [Q({ squeeze: 0.8, eyes: 'shut' }), Q({ flip: 0.3, eyes: 'shut' }), Q({ flip: 0.7, eyes: 'shut', kick: 1 }), Q({ flip: 1, eyes: 'none', kick: 2 }), Q({ flip: 1, eyes: 'none', kick: -1 })],
};

export interface KaeferOpts {
  /** Moosbällchen zeigen (nur Kullerkäfer); false = hat es fallen lassen */
  ball?: boolean;
  /** Drehung des Bällchens (Rollen) */
  ballSpin?: number;
  /** Einrollen 0–1 (Kugelkäfer) und Drehung der Kugel beim Rollen */
  curl?: number;
  rollSpin?: number;
  /** Ausgraben 0–1: erst wölbt sich die Erde, dann krabbelt der Käfer heraus und schüttelt sich */
  dig?: number;
}

/** Moos: unregelmäßige hellere und dunklere Flecken; `spin` dreht das Muster um die x-Achse. */
function mossAt(p: Vec3, c: Vec3, spin: number): string {
  const y = p[1] - c[1], z = p[2] - c[2];
  const cs = Math.cos(spin), sn = Math.sin(spin);
  const ly = y * cs - z * sn, lz = y * sn + z * cs, lx = p[0] - c[0];
  const n = Math.sin(lx * 1.7 + ly * 0.9) + Math.sin(ly * 1.9 - lz * 1.3) + Math.sin(lz * 2.1 + lx * 0.7);
  return n > 1.25 ? 'mossLight' : n < -1.3 ? 'mossDark' : 'moss';
}

export function buildKaefer(kind: KaeferKind, anim: MonsterAnim, f: number, o: KaeferOpts = {}): Figure {
  const P = POSES[anim][Math.min(f, POSES[anim].length - 1)];
  const K = kind.scale, dome = kind.dome;
  const curl = kind.ball ? 0 : Math.max(0, Math.min(1, o.curl ?? 0));
  const hasBall = !!kind.ball && (o.ball ?? true) && P.flip === 0;
  const prims: Prim[] = [];
  let gid = 0;
  const G = (): number => ++gid;
  const S = (c: Vec3, r: number, m: MatSpec, g: number): void => void prims.push({ t: 's', c, r, m, g });
  const E = (c: Vec3, R: Vec3, m: MatSpec, g: number, roll = 0): void => void prims.push({ t: 'e', c, R, m, g, roll });
  const chain = (a: Vec3, b: Vec3, r1: number, r2: number, m: MatSpec, g: number): void => {
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (Math.min(r1, r2) * 0.5)));
    for (let i = 0; i <= n; i++) S([lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n), lerp(a[2], b[2], i / n)], lerp(r1, r2, i / n), m, g);
  };

  // ---- Körper
  const sq = 1 - P.squeeze * 0.12;
  const lift = 1.15 * K * (1 - curl);
  const Z = P.fwd * K - (hasBall ? 1.8 * K * (kind.ballR ?? 1) : 0);
  const shellR: Vec3 = [4.6 * K, 3.3 * K * dome * sq, 5.6 * K];
  const shellC: Vec3 = [0, lift + shellR[1] * 0.92, Z - 1.0 * K];
  // eingerollt: der Panzer wird zur Kugel, Kopf und Halsschild verschwinden darunter
  const ballR = 4.9 * K;
  const bodyC: Vec3 = [0, lerp(shellC[1], ballR, curl), lerp(shellC[2], 0, curl)];
  const bodyR: Vec3 = [lerp(shellR[0], ballR, curl), lerp(shellR[1], ballR, curl), lerp(shellR[2], ballR, curl)];
  const rearLift = (z: number): number => P.rear * Math.max(0, z - bodyC[2]) * 0.32;
  const spin = o.rollSpin ?? 0;
  const shellMat = (p: Vec3): string => {
    const x = p[0], y = p[1] - bodyC[1], z = p[2] - bodyC[2];
    if (y < -bodyR[1] * 0.62 && curl < 0.5) return 'belly';
    if (kind.ridge) {
      // Panzerplatten wie bei einer Assel: jede Platte vorn hell, am hinteren Rand eine dunkle Kante,
      // unter der die nächste Platte verschwindet. Eingerollt laufen sie rund um die Kugel.
      const u = curl > 0.4 ? ((Math.atan2(y, z) + spin) / (Math.PI * 2)) * 9 : (z / bodyR[2]) * 3.4 + 3.4;
      const fr = ((u % 1) + 1) % 1;
      if (fr < 0.16) return 'seam';
      if (fr < 0.4) return y > bodyR[1] * 0.3 && Math.abs(x) < 2.4 * K && kind.pattern !== 'stone' ? 'gloss' : 'ridge';
      if (curl < 0.5 && y < -bodyR[1] * 0.3) return 'rim';
      if (kind.pattern === 'rust') {
        // Rostflecken auf dem Grünspan, vor allem an den Plattenrändern
        const n = Math.sin(x * 2.3 / K + z * 1.1 / K) * Math.sin(y * 1.9 / K + x * 0.7 / K);
        if (fr > 0.8 && n > -0.2) return 'patch';
        if (n > 0.75) return 'patch2';
      }
      if (kind.pattern === 'stone') {
        const n = Math.sin(x * 3.1 / K + z * 1.7 / K) * Math.sin(y * 2.3 / K - x * 1.1 / K);
        if (n > 0.72) return 'speck';
        if (Math.abs(Math.sin(x * 0.9 / K + z * 2.2 / K + y * 0.6 / K)) < 0.05) return 'seam';
        if (fr > 0.88 && n < -0.3) return 'patch';
      }
      return 'shell';
    }
    if (curl < 0.5 && y < -bodyR[1] * 0.32) return 'rim';
    // Moosflecken bzw. Flechten auf dem Panzer
    // Schlammkrusten: dicke braune Flecken, unten am Rand mehr
    if (kind.pattern === 'grime') {
      const n = Math.sin(x * 1.6 / K + z * 0.8 / K) + Math.sin(z * 1.9 / K - y * 1.4 / K) + Math.sin(y * 2.4 / K + x * 0.9 / K) - y / bodyR[1];
      if (n > 1.3) return 'patch';
      if (n > 0.9) return 'patch2';
    }
    if ((kind.pattern === 'moss' || kind.pattern === 'lichen') && y > -bodyR[1] * 0.25) {
      const n = Math.sin(x * 1.3 / K + z * 0.9 / K) + Math.sin(z * 1.7 / K - y * 1.1 / K) + Math.sin(y * 2.1 / K + x * 0.6 / K);
      if (n > 1.1) return 'patch';
      if (kind.pattern === 'lichen' && n < -1.6) return 'patch2';
    }
    // Glanzlicht oben vorn auf jedem Deckflügel
    if (y > bodyR[1] * 0.38 && z > -bodyR[2] * 0.15 && z < bodyR[2] * 0.6 && Math.abs(x) > 0.9 * K && Math.abs(x) < 2.6 * K) return 'gloss';
    // Naht zwischen den Deckflügeln, daneben je ein heller Grat, dazu feine Längsrillen
    if (Math.abs(x) < 0.4 * K && z < bodyR[2] * 0.92) return 'seam';
    if (Math.abs(x) < 0.95 * K && z < bodyR[2] * 0.85 && y > 0) return 'ridge';
    if (Math.sin(x * (2.4 / K)) > 0.93 && y > -bodyR[1] * 0.1) return 'stria';
    return 'shell';
  };
  const gBody = G();
  E(bodyC, bodyR, shellMat, gBody);
  // Panzerrand: eine flache Lippe, die rundum etwas über Beine und Bauch ragt
  if (curl < 0.5) {
    const rimY = bodyC[1] - bodyR[1] * 0.42;
    E([0, rimY, bodyC[2]], [bodyR[0] * 1.07, 0.75 * K, bodyR[2] * 1.03], 'rim', gBody);
  }

  // Halsschild und Kopf
  const tuck = curl;
  const proC: Vec3 = [0, lerp(lift + 2.4 * K * dome, bodyC[1], tuck), lerp(Z + 4.1 * K, bodyR[2] * 0.3, tuck)];
  proC[1] += rearLift(proC[2]);
  const proR: Vec3 = [3.6 * K * (1 - tuck * 0.6), 2.3 * K * dome * sq * (1 - tuck * 0.6), 2.3 * K * (1 - tuck * 0.6)];
  const gPro = G();
  E(proC, proR, (p) => (p[1] - proC[1] < -proR[1] * 0.35 ? 'rim' : Math.abs(p[0]) < 0.3 * K ? 'seam' : p[1] - proC[1] > proR[1] * 0.5 && Math.abs(p[0]) < 1.6 * K && Math.abs(p[0]) > 0.5 * K ? 'proGloss' : 'pro'), gPro);
  // Kugelkönig: Zackenkrone aus goldenen Spitzen auf dem Halsschild
  if (kind.pattern === 'royal' && curl < 0.6) {
    for (let k = 0; k < 5; k++) {
      const a = ((k - 2) / 2) * 0.9;
      const base: Vec3 = [Math.sin(a) * proR[0] * 0.7, proC[1] + proR[1] * 0.75, proC[2] + Math.cos(a) * proR[2] * 0.15];
      chain(base, add(base, norm([Math.sin(a) * 0.4, 1, 0.25]), (k === 2 ? 1.6 : 1.1) * K), 0.45 * K, 0.15 * K, 'crown', G());
    }
  }
  // Der Alte Wälzer: kleine Pilze und Flechtenbüschel auf dem Rücken
  if (kind.pattern === 'lichen' && curl < 0.5) {
    for (const [px, pz, h] of [[-1.6, -1.8, 1.2], [1.2, -3.2, 0.9], [2.2, 0.4, 0.8], [-0.4, -4.4, 0.7]] as const) {
      const yb = bodyC[1] + bodyR[1] * Math.sqrt(Math.max(0, 1 - (px / 4.6) ** 2 - ((pz * K) / bodyR[2]) ** 2)) - 0.2 * K;
      const b: Vec3 = [px * K, yb, bodyC[2] + pz * K];
      chain(b, add(b, [0, 1, 0], h * K), 0.3 * K, 0.25 * K, 'stem', G());
      E(add(b, [0, 1, 0], h * K + 0.2 * K), [0.85 * K * h, 0.45 * K * h, 0.85 * K * h], 'cap', G());
    }
  }
  const headC: Vec3 = [0, lerp(lift + (hasBall ? 2.9 : 1.9 + (dome - 1) * 2) * K, bodyC[1], tuck), lerp(Z + (6.4 + (dome - 1) * 2.4) * K, bodyR[2] * 0.45, tuck)];
  headC[1] += rearLift(headC[2]);
  const headR = 2.15 * K * (1 - tuck * 0.7);
  const gHead = G();
  E(headC, [headR * 1.05, headR * 0.92, headR * 0.9], 'head', gHead);

  // Fühler
  if (curl < 0.35) {
    const tw = 0.25 * Math.sin(P.breathe * 1.3);
    for (const sd of [-1, 1]) {
      const a = add(headC, norm([sd * 0.55, 0.55, 0.65]), headR * 0.85);
      if (kind.antenna === 'fan') {
        const b = add(a, norm([sd * 0.7, 0.6 + tw, 0.75]), 2.4 * K);
        chain(a, b, 0.42 * K, 0.36 * K, 'leg', G());
        // Fächerkeule aus drei Plättchen
        for (let k = 0; k < 3; k++) E(add(b, norm([sd * 0.5, 0.4 + k * 0.35, 0.6]), 0.9 * K), [0.75 * K, 0.36 * K, 0.6 * K], 'antennaTip', G(), sd * (0.4 + k * 0.25));
      } else {
        const b = add(a, norm([sd * 0.8, 0.45 + tw, 0.6]), 2.0 * K);
        chain(a, b, 0.32 * K, 0.28 * K, 'leg', G());
        S(add(b, norm([sd * 0.5, 0.3, 0.5]), 0.4 * K), 0.55 * K, 'leg', G());
      }
    }
  }

  // Beine: drei Paare, Dreifußgang (vorn links, Mitte rechts, hinten links heben zugleich)
  if (curl < 0.45) {
    const pairs: [number, number][] = [[3.0, 2.6], [0.4, 0.3], [-2.4, -2.8]];
    pairs.forEach(([zAt, spread], i) => {
      for (const sd of [-1, 1]) {
        const group = (i + (sd > 0 ? 1 : 0)) % 2;
        const ph = P.step + group * Math.PI;
        const up = P.stride > 0 ? Math.max(0, Math.sin(ph)) * 1.4 * K : 0;
        const swing = P.stride * Math.cos(ph) * 1.3 * K;
        const inn = 1 - curl * 1.8;
        const hip: Vec3 = [sd * 2.6 * K, lift + 0.9 * K, Z + zAt * K];
        hip[1] += rearLift(hip[2]);
        let knee: Vec3 = [sd * 4.3 * K * inn, lift + 0.9 * K + up * 0.6, Z + (zAt + spread * 0.45) * K + swing * 0.5];
        let foot: Vec3 = [sd * 4.6 * K * inn, 0.3 * K + up, Z + (zAt + spread) * K + swing];
        // vorn beim Bällchenschieben: Vorderbeine greifen nach vorn ans Bällchen
        if (hasBall && i === 0) {
          knee = [sd * 4.2 * K, lift + 2.6 * K, Z + 6.0 * K];
          foot = [sd * 2.6 * K, 2.6 * K + up * 0.4, Z + 8.2 * K + swing * 0.3];
        }
        // auf dem Rücken: Beine zeigen nach oben (im Körperraum nach unten) und strampeln
        if (P.flip > 0.5) {
          const k = P.kick * 0.9 * K * (i % 2 ? -1 : 1) * sd;
          knee = [sd * 4.6 * K, lift - 0.4 * K, Z + zAt * K + k * 0.5];
          foot = [sd * 3.4 * K, lift - 3.2 * K, Z + (zAt + spread * 0.5) * K + k];
        }
        const g = G();
        chain(hip, knee, 0.5 * K, 0.42 * K, 'leg', g);
        chain(knee, foot, 0.42 * K, 0.3 * K, 'leg', g);
      }
    });
  }

  // Ballen vor dem Kopf
  if (hasBall) {
    const r = 2.5 * K * (kind.ballR ?? 1);
    ballPrims(prims, G, [0, r, Z + 6.4 * K + headR * 0.6 + r], r, kind.ballStyle ?? 'moss', o.ballSpin ?? 0);
  }

  // ---- Augen und Mund vorn am Kopf
  const surf = (x: number, y: number): Vec3 => {
    const lx = x / (headR * 1.05), ly = (y - headC[1]) / (headR * 0.92);
    return [x, y, headC[2] + headR * 0.9 * Math.sqrt(Math.max(0, 1 - lx * lx - ly * ly)) - 0.15];
  };
  const showFace = P.eyes !== 'none' && curl < 0.4;
  let eyes = showFace ? [-1, 1].map((sd) => ({ p: surf(sd * 1.05 * K, headC[1] + 0.35 * K), c: headC })) : [];
  let mouth = showFace && P.eyes === 'big' ? { p: surf(0, headC[1] - 0.8 * K), c: headC } : undefined;
  let star: Vec3 | null = P.star ? [0, headC[1], headC[2] + headR + 2] : null;

  // ---- Umkippen: alles um die Längsachse drehen, dann so anheben, dass nichts im Boden steckt
  if (P.flip > 0) {
    const a = P.flip * Math.PI;
    const pivot = bodyC[1];
    const T = (p: Vec3): Vec3 => {
      const r = rotZ([p[0], p[1] - pivot, p[2]], a);
      return [r[0], r[1] + pivot, r[2]];
    };
    let minY = Infinity;
    for (const q of prims) {
      const c = T(q.c), ext = q.t === 's' ? q.r : Math.max(q.R[0], q.R[1]) * (Math.abs(Math.sin(a)) * 0.25 + 0.85);
      minY = Math.min(minY, c[1] - ext);
    }
    const dy = Math.max(0, -minY);
    const Tf = (p: Vec3): Vec3 => {
      const q = T(p);
      return [q[0], q[1] + dy, q[2]];
    };
    const inv = (p: Vec3): Vec3 => {
      const r = rotZ([p[0], p[1] - dy - pivot, p[2]], -a);
      return [r[0], r[1] + pivot, r[2]];
    };
    for (let i = 0; i < prims.length; i++) {
      const q = prims[i];
      const m = q.m;
      const mm: MatSpec = typeof m === 'string' ? m : (p: Vec3) => m(inv(p));
      prims[i] = q.t === 's' ? { ...q, c: Tf(q.c), m: mm } : { ...q, c: Tf(q.c), m: mm, roll: (q.roll ?? 0) + a };
    }
    eyes = eyes.map((e) => ({ p: Tf(e.p), c: Tf(e.c) }));
    if (mouth) mouth = { p: Tf(mouth.p), c: Tf(mouth.c) };
    if (star) star = Tf(star);
  }

  // ---- Ausgraben: Erde wölbt sich, der Käfer steigt heraus und schüttelt Krumen ab
  if (o.dig !== undefined && o.dig < 1) {
    const t = o.dig;
    const top = prims.reduce((m, q) => Math.max(m, q.c[1] + (q.t === 's' ? q.r : q.R[1])), 0);
    const rise = t < 0.35 ? 0 : Math.min(1, (t - 0.35) / 0.45);
    const shake = t > 0.8 ? Math.sin(t * 90) * 0.7 * K : 0;
    const down = (1 - rise * (2 - rise)) * (top + 1);
    const hide = (p: Vec3): boolean => p[1] < 0.15;
    for (let i = 0; i < prims.length; i++) {
      const q = prims[i];
      const c: Vec3 = [q.c[0] + shake, q.c[1] - down, q.c[2]];
      if (q.t === 's') {
        if (c[1] + q.r < 0.3) prims[i] = { ...q, c, r: 0 };
        else prims[i] = { t: 'e', c, R: [q.r, q.r, q.r], m: q.m, g: q.g, clip: hide };
      } else prims[i] = { ...q, c, clip: hide };
    }
    const kept = prims.filter((q) => !(q.t === 's' && q.r === 0));
    prims.length = 0;
    prims.push(...kept);
    eyes = eyes.filter((e) => e.p[1] - down > 0.6).map((e) => ({ p: [e.p[0] + shake, e.p[1] - down, e.p[2]] as Vec3, c: [e.c[0] + shake, e.c[1] - down, e.c[2]] as Vec3 }));
    mouth = mouth && mouth.p[1] - down > 0.6 ? { p: [mouth.p[0] + shake, mouth.p[1] - down, mouth.p[2]], c: [mouth.c[0] + shake, mouth.c[1] - down, mouth.c[2]] } : undefined;
    // Erdhügel: wölbt sich erst, sinkt dann zu einem flachen Krater zusammen
    const mound = Math.max(0.15, t < 0.35 ? (t / 0.35) * (1 + 0.25 * Math.sin(t * 60)) : Math.max(0.25, 1 - (t - 0.35) * 1.4));
    const gE = G();
    E([0, 0, 0], [6.2 * K, 2.6 * K * mound, 6.2 * K], (p) => (Math.sin(p[0] * 2.3 + p[2] * 1.7) > 0.6 ? 'dirtLight' : 'dirt'), gE);
    // Krumen: rund um den Hügel, beim Herauskrabbeln fliegen ein paar hoch und fallen wieder
    for (let k = 0; k < 9; k++) {
      const a = k * 2.39996, rr = (5.6 + (k % 3) * 1.4) * K;
      const fly = t > 0.35 ? Math.max(0, Math.sin(Math.min(1, (t - 0.35) * 1.6 + k * 0.07) * Math.PI)) * (3 + (k % 4)) * K : 0;
      S([Math.cos(a) * rr * (1 + fly * 0.04), 0.5 * K + fly, Math.sin(a) * rr * 0.8], (0.55 + (k % 3) * 0.2) * K, k % 2 ? 'dirt' : 'dirtLight', G());
    }
  }

  return {
    prims,
    eyes,
    mats: {
      shell: mat(kind.shell, { shine: true }),
      shellDark: mat([kind.shell[0], kind.shell[1], kind.shell[2] - 5], { shine: true }),
      seam: mat(kind.seam),
      rim: mat([kind.seam[0], kind.seam[1], kind.seam[2] + 6], { shine: true }),
      stria: mat([kind.shell[0], kind.shell[1], kind.shell[2] - 7], { shine: true }),
      ridge: mat(kind.ridge ?? [kind.shell[0], kind.shell[1], kind.shell[2] + 10], { shine: true }),
      belly: mat([kind.leg[0], kind.leg[1], kind.leg[2] + 6]),
      head: mat(kind.head, { shine: true }),
      pro: mat(kind.pro, { shine: true }),
      proGloss: mat([kind.pro[0], kind.pro[1], kind.pro[2] + 22], { shine: true }),
      gloss: mat([kind.shell[0] + 8, kind.shell[1] - 6, kind.shell[2] + 26], { shine: true }),
      leg: mat(kind.leg),
      antennaTip: mat([34, 46, 46]),
      moss: mat([96, 36, 40]),
      mossLight: mat([78, 44, 56]),
      mossDark: mat([104, 30, 28]),
      dirt: mat([28, 30, 30]),
      dirtLight: mat([30, 28, 42]),
      eye: mat([250, 22, 14]),
      ...BALL_MATS,
      patch: mat(kind.pattern === 'lichen' ? [88, 16, 44] : kind.pattern === 'stone' ? [100, 26, 36] : kind.pattern === 'rust' ? [20, 58, 34] : kind.pattern === 'grime' ? [34, 30, 24] : [96, 40, 36]),
      patch2: mat(kind.pattern === 'rust' ? [24, 62, 46] : kind.pattern === 'grime' ? [40, 26, 34] : [64, 22, 52]),
      speck: mat([kind.shell[0], kind.shell[1], kind.shell[2] + 16]),
      crown: mat([44, 76, 58], { shine: true }),
      stem: mat([40, 30, 80]),
      cap: mat([14, 56, 46], { shine: true }),
    },
    anchor: 0,
    weaponG: new Set(),
    fx: star ? { star } : {},
    eyeScale: kind.boss ? 2 : undefined,
    eyeStyle: P.eyes === 'none' || !showFace ? 'none' : P.eyes,
    eyeMat: 'head',
    mouth,
  };
}

const BALL_MATS: Record<string, Material> = {
  moss: mat([96, 36, 40]), mossLight: mat([78, 44, 56]), mossDark: mat([104, 30, 28]),
  burr: mat([34, 40, 34]), burrLight: mat([40, 44, 48]), burrDark: mat([28, 36, 20]), thorn: mat([42, 30, 74]),
  muck: mat([34, 32, 20]), muckLight: mat([60, 24, 30]), muckDark: mat([30, 30, 12]), drip: mat([84, 40, 36], { shine: true }), junk: mat([30, 10, 52]),
  flower: mat([50, 20, 92]), flowerCore: mat([46, 86, 60]), stem: mat([40, 30, 80]), cap: mat([14, 56, 46], { shine: true }),
};

/** Ein Ballen: Moos, Kletten mit Dornen oder der uralte Ballen mit Blüten und Pilzen. Dreht sich mit `spin` um die x-Achse. */
function ballPrims(prims: Prim[], G: () => number, c: Vec3, r: number, style: BallStyle, spin: number): void {
  const surf = (a: number, b: number): [Vec3, Vec3] => {
    // Punkt auf der Kugel (Breite b, Länge a), mitgedreht
    const d: Vec3 = [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)];
    const cs = Math.cos(spin), sn = Math.sin(spin);
    const dr: Vec3 = [d[0], d[1] * cs - d[2] * sn, d[1] * sn + d[2] * cs];
    return [add(c, dr, r), dr];
  };
  if (style === 'burr') {
    prims.push({ t: 'e', c, R: [r, r * 0.97, r], m: (p) => { const k = mossAt(p, c, spin); return k === 'mossLight' ? 'burrLight' : k === 'mossDark' ? 'burrDark' : 'burr'; }, g: G() });
    for (let i = 0; i < 18; i++) {
      const [p0, d] = surf(i * 2.39996, Math.asin(1 - (2 * (i + 0.5)) / 18));
      if (d[1] < -0.55) continue;
      const g = G();
      for (let k = 0; k <= 3; k++) prims.push({ t: 's', c: add(p0, d, (k / 3) * r * 0.42), r: Math.max(0.25, r * 0.12 * (1 - k / 3.4)), m: 'thorn', g });
    }
    return;
  }
  if (style === 'muck') {
    // Schlammballen: braun mit grünlichen Schlieren, darin Unrat (Knochen, Scherben), unten tropft es
    prims.push({ t: 'e', c, R: [r, r * 0.93, r], m: (p) => { const k = mossAt(p, c, spin); return k === 'mossLight' ? 'muckLight' : k === 'mossDark' ? 'muckDark' : 'muck'; }, g: G() });
    for (let i = 0; i < 7; i++) {
      const [p0, d] = surf(i * 2.39996 + 1.1, Math.asin(1 - (2 * (i + 0.5)) / 7));
      if (d[1] < -0.4) continue;
      const g = G();
      if (i % 2) prims.push({ t: 'e', c: add(p0, d, r * 0.04), R: [r * 0.2, r * 0.07, r * 0.09], m: 'junk', g });
      else prims.push({ t: 's', c: add(p0, d, r * 0.02), r: r * 0.1, m: 'drip', g });
    }
    const g = G();
    for (const dx of [-0.35, 0.3]) prims.push({ t: 'e', c: [c[0] + dx * r, c[1] - r * 0.92, c[2] + 0.1 * r], R: [r * 0.12, r * 0.22, r * 0.12], m: 'drip', g });
    return;
  }
  prims.push({ t: 'e', c, R: [r, r * 0.96, r], m: (p) => mossAt(p, c, spin), g: G() });
  if (style === 'ancient') {
    // Blüten und kleine Pilze, die im Moos wachsen
    for (let i = 0; i < 9; i++) {
      const [p0, d] = surf(i * 2.39996 + 0.4, Math.asin(1 - (2 * (i + 0.5)) / 9) * 0.9);
      if (d[1] < -0.3) continue;
      if (i % 3 === 0) {
        const g = G();
        prims.push({ t: 's', c: add(p0, d, r * 0.06), r: r * 0.05, m: 'stem', g });
        prims.push({ t: 'e', c: add(p0, d, r * 0.16), R: [r * 0.13, r * 0.07, r * 0.13], m: 'cap', g });
      } else {
        const g = G();
        prims.push({ t: 's', c: add(p0, d, r * 0.04), r: r * 0.08, m: 'flower', g });
        prims.push({ t: 's', c: add(p0, d, r * 0.1), r: r * 0.04, m: 'flowerCore', g });
      }
    }
  }
}

/** Ein einzelner Ballen als eigenes Bild (liegengelassen oder als Angriff rollend). */
export function buildBall(style: BallStyle = 'moss', r = 2.5 * 1.45, spin = 0): Figure {
  const prims: Prim[] = [];
  let gid = 0;
  ballPrims(prims, () => ++gid, [0, r, 0], r, style, spin);
  return { prims, eyes: [], mats: BALL_MATS, anchor: 0, weaponG: new Set(), fx: {}, eyeStyle: 'none' };
}
/** Das liegengelassene Moosbällchen des Kullerkäfers. */
export const buildMoosball = (spin = 0, k = 1.45): Figure => buildBall('moss', 2.5 * k, spin);
/** Ballengröße einer Art (für rollende Ballen). */
export const ballRadius = (kind: KaeferKind): number => 2.5 * kind.scale * (kind.ballR ?? 1);

/** Der Ballen des Alten Wälzers zerplatzt: Moosbrocken fliegen auseinander und fallen. `t` 0–1. */
export function buildBallBurst(r: number, t: number): Figure {
  const prims: Prim[] = [];
  let gid = 0;
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, up = 0.4 + (i % 4) * 0.25;
    const dist = t * r * (1.6 + (i % 3) * 0.5);
    const h = r + Math.sin(Math.min(1, t * 1.15) * Math.PI) * r * up * 1.2 - t * t * r * 0.6;
    const cc: Vec3 = [Math.sin(a) * dist, Math.max(r * 0.22, h * (1 - t * 0.5)), Math.cos(a) * dist * 0.8];
    const rr = r * (0.34 - (i % 3) * 0.06) * (1 - t * 0.25);
    prims.push({ t: 'e', c: cc, R: [rr, rr * 0.85, rr], m: (p) => mossAt(p, cc, i), g: ++gid });
  }
  return { prims, eyes: [], mats: BALL_MATS, anchor: 0, weaponG: new Set(), fx: {}, eyeStyle: 'none' };
}

export const KAEFER_MS: Record<MonsterAnim, number[]> = {
  idle: [340, 300, 340, 300],
  move: [80, 80, 80, 80, 80, 80],
  attack: [200, 220, 80, 360],
  hurt: [130, 180],
  die: [140, 180, 200, 240, 600],
};

const slower = (ms: Record<MonsterAnim, number[]>, k = 1.45): Record<MonsterAnim, number[]> =>
  Object.fromEntries(Object.entries(ms).map(([a, v]) => [a, v.map((x) => Math.round(x * k))])) as Record<MonsterAnim, number[]>;

/** Art zu einer Gegnerkennung (die zweite Gestalt des Alten Wälzers ist derselbe Käfer ohne Ballen). */
export const kaeferKindOf = (id: string): KaeferKind | undefined => KAEFER_KINDS[id === 'alterwaelzer_wild' ? 'alterwaelzer' : id];

/** Ballen zerplatzt (Alter Wälzer, `t` 0–1): der Käfer ohne Ballen, davor fliegen die Brocken auseinander. */
export function buildWaelzerBurst(t: number): Figure {
  const kind = KAEFER_KINDS.alterwaelzer;
  const body = buildKaefer(kind, 'hurt', t < 0.5 ? 0 : 1, { ball: false });
  const r = ballRadius(kind);
  // dort, wo der Ballen lag: vor dem Kopf
  const dz = 6.4 * kind.scale + 2.15 * kind.scale * 0.6 + r - 1.8 * kind.scale * (kind.ballR ?? 1);
  const burst = buildBallBurst(r, Math.min(1, t * 1.2));
  const offset = burst.prims.map((q) => ({ ...q, c: [q.c[0], q.c[1], q.c[2] + dz] as Vec3, m: typeof q.m === 'string' ? q.m : ((m) => (p: Vec3) => m([p[0], p[1], p[2] - dz]))(q.m), g: q.g + 1000 }));
  return { ...body, prims: [...body.prims, ...offset], mats: { ...body.mats, ...burst.mats } };
}

export const KAEFER_MONSTERS: Record<string, MonsterDef> = {
  ...Object.fromEntries(
    Object.entries(KAEFER_KINDS).map(([id, k]) => [
      id,
      { ms: k.boss ? slower(KAEFER_MS) : k.scale > 2 ? slower(KAEFER_MS, 1.2) : KAEFER_MS, build: (a: MonsterAnim, f: number) => buildKaefer(k, a, f), shadow: 0.6 * k.scale, size: k.boss ? KAEFER_BOSS_SIZE : undefined },
    ]),
  ),
  // zweite Gestalt: ohne Ballen, schneller
  alterwaelzer_wild: { ms: slower(KAEFER_MS, 1.1), build: (a, f) => buildKaefer(KAEFER_KINDS.alterwaelzer, a, f, { ball: false }), shadow: 0.6 * KAEFER_KINDS.alterwaelzer.scale, size: KAEFER_BOSS_SIZE },
};
KAEFER_MONSTERS.alterwaelzer.burst = buildWaelzerBurst;
