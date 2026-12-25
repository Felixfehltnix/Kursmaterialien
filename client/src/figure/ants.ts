// Ameisen der Ameisenhölle: Sandameise, Feuerameise, Säureameise, Brutpflegerin, Soldatenameise,
// Schwarmameise und als Herrscherin die Ameisenkönigin – halb Frau, halb Ameise.
// Gleiche Bauweise wie die anderen Gegner: Kugeln und Ellipsoide, in fünf Richtungen in Pixel
// gerendert. y nach oben (Boden bei 0), z nach vorn.
// Kennzeichen der Familie: drei Glieder mit dünner Taille, glänzender Panzer, geknickte Fühler,
// sechs Beine mit hohen Knien, die im Dreischritt laufen.

import type { MonsterAnim, MonsterDef } from './monsters.js';
import { Kit } from './rats.js';
import { type Figure, type MatSpec, type Material, type Vec3, lerp, ramp } from './render.js';

type HSL = [number, number, number];
const mat = (c: HSL, x: Partial<Material> = {}): Material => ({ r: ramp(c[0], c[1], c[2]), ...x });

export type AntId = 'sandameise' | 'feuerameise' | 'saeureameise' | 'brutpflegerin' | 'soldatenameise' | 'schwarmameise' | 'ameisenkoenigin';

interface Pose {
  sy: number;
  lift: number;
  fwd: number;
  /** Laufphase 0–1; −1 = steht */
  step: number;
  /** Zangen offen 0–1 */
  jaw: number;
  /** Fühler: −1 angelegt, 1 vorgestreckt */
  feel: number;
  /** aufgebäumt 0–1 (Vorderbeine heben ab) */
  rear: number;
  /** Hinterleib nach vorn gekrümmt 0–1 (Säure, Eier) */
  curl: number;
  flap: number;
  /** Königin: Arme 0 gesenkt, 1 erhoben, 2 gebieterisch nach vorn */
  arms: number;
  fall: number;
  eyes: 'big' | 'shut' | 'none';
  star?: boolean;
}
const Q = (o: Partial<Pose> = {}): Pose => ({ sy: 1, lift: 0, fwd: 0, step: -1, jaw: 0, feel: 0, rear: 0, curl: 0, flap: 0, arms: 0, fall: 0, eyes: 'big', ...o });
const POSES: Record<MonsterAnim, Pose[]> = {
  idle: [Q({ flap: 1 }), Q({ feel: 0.6, flap: -0.6, sy: 1.02 }), Q({ feel: -0.4, jaw: 0.4, flap: 1, sy: 1.03 }), Q({ feel: 0.3, flap: -0.6 })],
  move: [0, 1, 2, 3, 4, 5].map((s) => Q({ step: s / 6, lift: Math.abs(Math.sin((s / 6) * Math.PI * 2)) * 0.5, feel: Math.sin((s / 6) * Math.PI * 2) * 0.5, flap: s % 2 ? -0.8 : 1 })),
  attack: [Q({ jaw: 0.7, fwd: -1.2, rear: 0.35, arms: 0.6, flap: 1 }), Q({ jaw: 1, fwd: -1.8, rear: 0.8, curl: 0.7, arms: 1, flap: -0.6 }), Q({ jaw: 1, fwd: 3.2, rear: 0.1, curl: 1, arms: 2, flap: 1 }), Q({ jaw: 0, fwd: 3.6, arms: 2, curl: 0.5, star: true, flap: -0.6 })],
  hurt: [Q({ eyes: 'shut', sy: 0.88, fwd: -1.6, feel: -1, jaw: 0.5 }), Q({ eyes: 'shut', fwd: -0.5, feel: -0.5 })],
  die: [Q({ eyes: 'shut', sy: 0.85, feel: -1 }), Q({ sy: 0.7, fall: 0.3, eyes: 'shut', feel: -1 }), Q({ sy: 0.6, fall: 0.65, eyes: 'shut', feel: -1 }), Q({ sy: 0.55, fall: 0.9, eyes: 'none', feel: -1 }), Q({ sy: 0.55, fall: 1, eyes: 'none', feel: -1 })],
};

interface AntLook {
  k: number;
  shell: HSL;
  shellDark: HSL;
  gaster: HSL;
  band: HSL;
  leg: HSL;
  /** Kopfgröße, Zangenlänge, Hinterleib */
  head: number;
  jaw: number;
  rump: number;
  kind: 'worker' | 'fire' | 'acid' | 'nurse' | 'soldier' | 'wing';
}

const LOOKS: Record<Exclude<AntId, 'ameisenkoenigin'>, AntLook> = {
  // bernsteinbraun, trägt ein Sandkorn auf dem Rücken
  sandameise: { k: 2.35, shell: [32, 56, 46], shellDark: [28, 52, 32], gaster: [30, 52, 38], band: [40, 58, 62], leg: [28, 48, 30], head: 1, jaw: 1, rump: 1, kind: 'worker' },
  // rot, der Hinterleib glüht
  feuerameise: { k: 2.4, shell: [6, 72, 40], shellDark: [2, 66, 26], gaster: [14, 80, 34], band: [34, 100, 58], leg: [2, 56, 26], head: 1, jaw: 1.15, rump: 1.05, kind: 'fire' },
  // olivschwarz mit prallem, giftgrünem Säuresack
  saeureameise: { k: 2.5, shell: [74, 24, 26], shellDark: [70, 26, 17], gaster: [76, 62, 40], band: [70, 88, 60], leg: [70, 22, 20], head: 0.95, jaw: 0.8, rump: 1.35, kind: 'acid' },
  // hell und rundlich, trägt ein Ei zwischen den Zangen
  brutpflegerin: { k: 2.35, shell: [40, 40, 66], shellDark: [36, 38, 50], gaster: [42, 42, 74], band: [36, 44, 58], leg: [36, 36, 48], head: 0.95, jaw: 0.75, rump: 1.2, kind: 'nurse' },
  // mächtiger Kopf, Säbelzangen, dunkle Panzerplatten
  soldatenameise: { k: 2.9, shell: [350, 42, 24], shellDark: [348, 44, 14], gaster: [346, 40, 19], band: [30, 60, 44], leg: [350, 36, 17], head: 1.42, jaw: 1.9, rump: 0.95, kind: 'soldier' },
  // schlank mit langen, klaren Flügeln
  schwarmameise: { k: 2.4, shell: [264, 24, 28], shellDark: [262, 28, 18], gaster: [262, 26, 24], band: [40, 70, 56], leg: [264, 20, 20], head: 0.92, jaw: 0.9, rump: 1, kind: 'wing' },
};

const ANT_MATS = (L: Pick<AntLook, 'shell' | 'shellDark' | 'gaster' | 'band' | 'leg'>): Record<string, Material> => ({
  shell: mat(L.shell, { shine: true }),
  shellDark: mat(L.shellDark, { shine: true }),
  gaster: mat(L.gaster, { shine: true }),
  band: mat(L.band, { shine: true }),
  leg: mat(L.leg),
  jaw: mat([26, 40, 18], { shine: true }),
  jawTip: mat([36, 50, 62]),
  sand: mat([40, 52, 72]),
  egg: mat([46, 40, 90], { shine: true }),
  acid: mat([72, 92, 62], { shine: true }),
  glow: mat([42, 100, 66], { shine: true }),
  wing: mat([196, 30, 82]),
  wingVein: mat([210, 24, 56]),
  eye: mat([260, 30, 8]),
});

/** Sechs Beine im Dreischritt an einem Brustglied; `reach` = Spannweite */
function legs(K: Kit, P: Pose, k: number, at: Vec3, reach: number, thick: number, m: MatSpec, joint: MatSpec, drop?: number): void {
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const gL = K.G();
      const ph = (P.step + ((i + (sd > 0 ? 1 : 0)) % 2) * 0.5) * Math.PI * 2;
      let dz = 0, up = 0;
      if (P.step >= 0) {
        dz = Math.cos(ph) * 2.0 * k;
        up = Math.max(0, Math.sin(ph)) * 2.2 * k;
      }
      if (i === 0) {
        // Vorderbeine heben beim Aufbäumen ab
        dz += P.rear * 2.5 * k;
        up += P.rear * 7 * k;
      }
      const spread = [0.86, -0.12, -1.12][i];
      const root: Vec3 = [at[0] + sd * 1.4 * k, at[1] - 0.6 * k, at[2] + (1 - i) * 1.5 * k];
      const ground = 0.5 * k + (drop ?? 0);
      const foot: Vec3 = [at[0] + sd * reach * (i === 1 ? 1.02 : 0.8), ground + up, at[2] + spread * reach + dz];
      const knee: Vec3 = [lerp(root[0], foot[0], 0.44), Math.max(at[1] + 2.3 * k, foot[1] + 3 * k), lerp(root[2], foot[2], 0.42)];
      const shin: Vec3 = [lerp(root[0], foot[0], 0.8), lerp(knee[1], foot[1], 0.62), lerp(root[2], foot[2], 0.8)];
      K.chain(root, knee, 0.74 * k * thick, 0.56 * k * thick, m, gL);
      K.S(knee, 0.74 * k * thick, joint, gL);
      K.chain(knee, shin, 0.56 * k * thick, 0.42 * k * thick, m, gL);
      K.chain(shin, foot, 0.42 * k * thick, 0.3 * k * thick, joint, gL);
    }
  }
}

/** Häutige Flügel: zwei Paar, nach hinten gelegt; `flap` hebt sie */
function wings(K: Kit, k: number, at: Vec3, len: number, flap: number, open: number): void {
  for (const sd of [-1, 1]) {
    for (const [l, w, dy] of [[1, 1, 0], [0.7, 0.75, -0.7]] as const) {
      const gW = K.G();
      const n = 11;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const c: Vec3 = [at[0] + sd * (0.8 + t * len * l * open) * k, at[1] + (dy + t * len * l * (0.62 + flap * 0.4)) * k, at[2] - t * len * l * (1.05 - open * 0.45) * k];
        const r = (0.5 + Math.sin(Math.pow(t, 0.6) * Math.PI * 0.94) * 2.1 * w) * k * (len / 13);
        K.E(c, [r * 0.8, 0.42 * k, r], (p) => (Math.abs(Math.sin((p[2] - at[2]) / k + ((p[0] - at[0]) * sd) / k * 0.6)) < 0.2 ? 'wingVein' : 'wing'), gW, { roll: sd * (0.62 + flap * 0.4) });
      }
    }
  }
}

function ant(id: Exclude<AntId, 'ameisenkoenigin'>, P: Pose): Figure {
  const L = LOOKS[id], k = L.k;
  const K = new Kit(P.fall * 2.4, 0, 0, 0, (P.fall * 6.6 + Math.sin(P.fall * Math.PI) * 4) * k);
  const f = P.fwd * k;
  const hover = L.kind === 'wing' ? (5 + P.flap * 0.4) * k * (1 - P.fall) : 0;
  const by = 7.2 * k * P.sy + P.lift * k + hover;
  const R = P.rear;

  // Brust: zwei Buckel
  const gB = K.G();
  const plate = (cy: number): MatSpec => (p) => (p[1] < cy - 1.0 * k ? 'shellDark' : 'shell');
  K.E([0, by + 0.4 * k + R * 1.2 * k, f + 1.6 * k], [2.4 * k, 2.3 * k, 2.6 * k], plate(by), gB);
  K.E([0, by, f - 1.6 * k], [2.1 * k, 2.0 * k, 2.3 * k], plate(by), gB);
  // Taille mit kleiner Schuppe
  K.S([0, by - 0.1 * k, f - 4.2 * k], 0.95 * k, 'shellDark', gB);
  K.S([0, by + 0.9 * k, f - 4.6 * k], 0.8 * k, 'shell', gB);

  // Hinterleib: gestreift, krümmt sich beim Angriff nach vorn unten
  const gG = K.G();
  const rr = 3.9 * k * L.rump;
  const gc: Vec3 = [0, by + (0.9 - P.curl * 1.6) * k, f - (5.4 + 3.4 * L.rump - P.curl * 1.4) * k];
  const stripes: MatSpec = (p) => {
    const t = (gc[2] - p[2]) / rr;
    const s = Math.sin(t * 5.2 + 0.6);
    if (L.kind === 'fire' || L.kind === 'acid') return s > 0.62 ? 'glow' : s > 0.25 ? 'band' : 'gaster';
    return s > 0.72 ? 'band' : 'gaster';
  };
  K.E(gc, [rr * 0.92, rr * 0.86, rr * 1.18], stripes, gG);
  K.chain([gc[0], gc[1] - 0.4 * k, gc[2] - rr * 0.95], [gc[0], gc[1] - (0.8 + P.curl * 1.6) * k, gc[2] - rr * 1.34], 0.95 * k, 0.35 * k, L.kind === 'acid' ? 'acid' : 'shellDark', gG);
  if (L.kind === 'soldier') {
    // Rückenplatten mit Dornen
    const gP = K.G();
    for (const [z, y, s] of [[2.0, 2.6, 1.7], [-1.0, 2.3, 1.4]] as const) for (const sd of [-1, 1]) K.chain([sd * 1.1 * k, by + y * k, f + z * k], [sd * 2.0 * k, by + (y + s) * k, f + (z - 1.6) * k], 0.7 * k, 0.24 * k, 'band', gP);
  }

  // Kopf
  const gH = K.G();
  const hr = 2.9 * k * L.head;
  const hy = by + (0.7 + R * 3.2) * k, hz = f + (4.0 + 1.9 * L.head) * k;
  K.E([0, hy, hz], [hr, hr * 0.84, hr * 0.96], (p) => (p[1] < hy - hr * 0.42 ? 'shellDark' : 'shell'), gH);
  K.E([0, hy + hr * 0.12, hz - hr * 0.42], [hr * 1.06, hr * 0.8, hr * 0.6], 'shell', gH);
  // Zangen: nach innen gebogen
  const gM = K.G();
  const jl = 2.5 * k * L.jaw, open = 0.25 + P.jaw * 0.75;
  for (const sd of [-1, 1]) {
    const a: Vec3 = [sd * hr * 0.42, hy - hr * 0.42, hz + hr * 0.72];
    const b: Vec3 = [sd * (hr * 0.5 + jl * 0.55 * open), a[1] - 0.2 * k, a[2] + jl * 0.62];
    const c: Vec3 = [sd * (0.25 * k + jl * 0.6 * open * 0.6), a[1] - 0.4 * k, a[2] + jl * 1.15];
    K.poly([a, b, c], 0.85 * k * Math.sqrt(L.jaw), 0.3 * k, (p) => (p[2] > a[2] + jl * 0.95 ? 'jawTip' : 'jaw'), gM);
  }
  // Fühler: Schaft nach oben außen, dann geknickt nach vorn
  const gA = K.G();
  for (const sd of [-1, 1]) {
    const a: Vec3 = [sd * hr * 0.36, hy + hr * 0.5, hz + hr * 0.5];
    const e: Vec3 = [sd * (hr * 0.36 + 2.5 * k), hy + hr * 0.5 + (3.0 + P.feel * 0.4) * k, a[2] + (P.feel < -0.5 ? -1.6 : 0.6) * k];
    const t: Vec3 = [sd * (hr * 0.36 + 3.0 * k), e[1] - (0.6 - P.feel * 1.0) * k, e[2] + (P.feel < -0.5 ? -1.6 : 3.7) * k];
    K.chain(a, e, 0.42 * k, 0.4 * k, 'leg', gA);
    K.chain(e, t, 0.44 * k, 0.6 * k, 'leg', gA);
  }

  legs(K, P, k, [0, by, f], (L.kind === 'wing' ? 7 : 8.6) * k, L.kind === 'soldier' ? 1.25 : 1, 'leg', 'shellDark', hover * 0.8);

  if (L.kind === 'worker') {
    // Sandklumpen auf dem Rücken
    const gS = K.G();
    for (const [x, y, z, r] of [[0, 3.6, -0.4, 1.9], [1.3, 3.2, 0.8, 1.2], [-1.2, 3.1, -1.4, 1.3]] as const) K.S([x * k, by + y * k, f + z * k], r * k, 'sand', gS);
  } else if (L.kind === 'nurse') {
    // ein Ei, vorsichtig zwischen den Zangen
    K.E([0, hy - hr * 0.5, hz + hr * 0.95 + 1.3 * k], [1.7 * k, 1.5 * k, 2.2 * k], 'egg', K.G());
  } else if (L.kind === 'wing') wings(K, k, [0, by + 2.0 * k, f + 0.4 * k], 14, P.flap, 0.78);

  const fc = K.T([0, hy, hz]);
  const show = P.eyes !== 'none';
  return {
    prims: K.prims,
    eyes: show ? [-1, 1].map((sd) => ({ p: K.T([sd * hr * 0.62, hy + hr * 0.2, hz + hr * 0.72]), c: fc })) : [],
    mats: ANT_MATS(L),
    anchor: 0,
    weaponG: new Set(),
    fx: P.star ? { star: K.T([0, hy - hr * 0.3, hz + hr + jl * 1.4]) } : {},
    eyeStyle: show ? P.eyes : 'none',
    eyeMat: 'shell',
  };
}

// ---------------------------------------------------------------- Die Ameisenkönigin

/**
 * Herrscherin der Ameisenhölle: Aus dem Brustglied einer riesigen, bernsteinfarbenen Ameise erhebt
 * sich der gepanzerte Oberkörper einer Frau. Fühler und goldene Krone, langes dunkles Haar, hoher
 * Chitinkragen, durchscheinende Flügel wie ein Umhang; der Hinterleib leuchtet von innen.
 */
function queen(P: Pose): Figure {
  const k = 3.0;
  const K = new Kit(P.fall * 1.25, 0, 0, 0, P.fall * 7.6 * k);
  const f = P.fwd * k * 0.7;
  const by = 8.6 * k * lerp(1, P.sy, 0.8) + P.lift * k;
  const breath = (P.sy - 1) * 10 * k;

  // Ameisenleib
  const gB = K.G();
  const plate = (cy: number): MatSpec => (p) => (p[1] < cy - 1.2 * k ? 'shellDark' : Math.abs(p[0]) < 0.45 * k ? 'gold' : 'shell');
  K.E([0, by + 0.4 * k, f + 1.0 * k], [3.4 * k, 3.1 * k, 3.4 * k], plate(by), gB);
  K.E([0, by - 0.1 * k, f - 3.0 * k], [2.9 * k, 2.7 * k, 2.9 * k], plate(by), gB);
  K.S([0, by - 0.1 * k, f - 6.2 * k], 1.4 * k, 'shellDark', gB);
  // Hinterleib: prall, mit leuchtenden Bändern zwischen den Platten
  const gG = K.G();
  const gc: Vec3 = [0, by + (1.6 - P.curl * 1.2) * k, f - 12.6 * k + P.curl * 0.8 * k];
  K.E(gc, [5.7 * k, 5.4 * k, 7.0 * k], (p) => {
    const t = (gc[2] - p[2]) / (7 * k), s = Math.sin(t * 8 + 0.8);
    return s > 0.72 ? 'amber' : s > 0.45 ? 'amberDark' : Math.abs(p[0]) < 0.6 * k && p[1] > gc[1] ? 'gold' : 'shell';
  }, gG);
  K.chain([0, gc[1] - 0.8 * k, gc[2] - 6.2 * k], [0, gc[1] - 2.0 * k, gc[2] - 8.8 * k], 1.4 * k, 0.4 * k, 'shellDark', gG);

  legs(K, { ...P, rear: P.rear * 0.5 }, k, [0, by, f - 0.6 * k], 10.5 * k * (1 - P.fall * 0.5), 1.2, (p) => (Math.sin((p[1] * 1.6) / k) > 0.8 ? 'gold' : 'shellDark'), 'shell');

  // Oberkörper: aufrecht über dem vorderen Brustglied, Panzer bis zum Hals
  const gT = K.G();
  // die Frau ist etwas größer gebaut als der Ameisenleib (Maß u)
  const u = 4.0;
  const wx = f + 2.0 * k, wy = by + 2.6 * k;
  const lean = P.arms === 2 ? 1.2 * u : P.arms > 0 ? -0.5 * u : 0;
  const at = (h: number): Vec3 => [0, wy + h * u + breath * (h / 9), wx + lean * (h / 9)];
  // Rock aus Chitinplatten verdeckt den Übergang
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI * 1.5 - Math.PI * 0.25;
    const b: Vec3 = [Math.cos(a) * 2.1 * u, wy + 0.6 * u, wx + Math.sin(a) * 1.8 * u];
    K.chain(b, [b[0] * 1.75, wy - 2.8 * u, wx + Math.sin(a) * 3.3 * u], 1.0 * u, 0.8 * u, i % 2 ? 'shell' : 'robe', gT);
  }
  const armour: MatSpec = (p) => (Math.abs(p[0]) < 0.35 * u && p[2] > wx ? 'gold' : Math.sin(((p[1] - wy) * 2.3) / u) > 0.86 ? 'shellDark' : 'shell');
  for (const [h, rx, rz] of [[0.4, 2.2, 1.9], [1.8, 1.9, 1.7], [3.2, 2.0, 1.75], [4.6, 2.5, 2.0], [6.0, 2.8, 2.0], [7.0, 2.6, 1.7]] as const) K.E(at(h), [rx * u, 1.35 * u, rz * u], armour, gT);
  // goldene Brosche mit Bernstein
  const br = at(5.6);
  K.S([0, br[1], br[2] + 2.0 * u], 0.75 * u, 'amber', gT);
  const gN = K.G();
  K.chain(at(7.4), at(9.4), 0.95 * u, 0.9 * u, 'skin', gN);

  // Schultern und Arme: Panzerschalen, Unterarme bis zu den Fingern in dunklem Chitin
  for (const sd of [-1, 1]) {
    const gA = K.G();
    const sh: Vec3 = [sd * 2.9 * u, at(6.7)[1], at(6.7)[2]];
    let el: Vec3, ha: Vec3;
    if (P.arms === 2) {
      el = [sd * 4.6 * u, sh[1] - 0.6 * u, sh[2] + 2.8 * u];
      ha = [sd * 3.6 * u, sh[1] + 0.8 * u, sh[2] + 6.4 * u];
    } else {
      const u = P.arms;
      el = [sd * lerp(4.4, 5.6, u) * u, sh[1] + lerp(-3.2, 0.8, u) * u, sh[2] + 0.4 * u];
      ha = [sd * lerp(3.7, 6.4, u) * u, sh[1] + lerp(-5.2, 4.8, u) * u, sh[2] + lerp(2.4, 1.2, u) * u];
    }
    K.chain(sh, el, 0.95 * u, 0.8 * u, 'skin', gA);
    K.chain([lerp(sh[0], el[0], 0.75), lerp(sh[1], el[1], 0.75), lerp(sh[2], el[2], 0.75)], ha, 0.98 * u, 0.72 * u, 'shell', gA);
    K.S(ha, 0.85 * u, 'shellDark', gA);
    const dir: Vec3 = P.arms === 2 ? [0, 0.1, 1] : P.arms > 0.5 ? [sd * 0.3, 1, 0.2] : [-sd * 0.2, -0.5, 0.8];
    for (const o of [-0.5, 0, 0.5]) K.chain(ha, [ha[0] + dir[0] * 1.5 * u + o * u, ha[1] + dir[1] * 1.5 * u, ha[2] + dir[2] * 1.5 * u], 0.36 * u, 0.22 * u, 'shellDark', gA);
    const gP = K.G();
    K.E([sh[0] + sd * 0.4 * u, sh[1] + 0.5 * u, sh[2]], [1.7 * u, 1.2 * u, 1.6 * u], (p) => (p[1] < sh[1] - 0.1 * u ? 'gold' : 'shell'), gP, { roll: -sd * 0.35 });
    K.chain([sh[0] + sd * 1.0 * u, sh[1] + 1.2 * u, sh[2]], [sh[0] + sd * 2.6 * u, sh[1] + 3.0 * u, sh[2] - 0.8 * u], 0.6 * u, 0.2 * u, 'gold', gP);
  }

  // hoher Kragen aus Chitinblättern hinter dem Kopf
  const gK = K.G();
  for (let i = 0; i < 7; i++) {
    const a = lerp(-1.15, 1.15, i / 6);
    const b = at(7.0);
    K.chain([Math.sin(a) * 2.2 * u, b[1], b[2] - Math.cos(a) * 1.6 * u], [Math.sin(a) * 4.6 * u, b[1] + (4.4 + Math.cos(a) * 1.2) * u, b[2] - Math.cos(a) * 3.0 * u], 0.95 * u, 0.4 * u, i % 2 ? 'robe' : 'shell', gK);
  }

  // Kopf mit langem Haar
  const gH = K.G();
  const hc = at(11.6), hr = 2.7 * u;
  K.E(hc, [hr * 0.94, hr * 1.04, hr * 0.95], 'skin', gH);
  const gHair = K.G();
  // Gesicht frei: Ausschnitt unter dem Scheitel
  const hw = K.T(hc);
  const face = (p: Vec3): boolean => p[2] > hw[2] + hr * 0.05 && Math.abs(p[0] - hw[0]) < hr * (0.7 + (hw[1] - p[1]) / hr * 0.12) && p[1] < hw[1] + hr * 0.42 - Math.abs(p[0] - hw[0]) * 0.35;
  K.E([hc[0], hc[1] + 0.35 * u, hc[2] - 0.25 * u], [hr * 1.12, hr * 1.12, hr * 1.12], (p) => (Math.sin((p[0] * 3) / u) > 0.55 ? 'hairLight' : 'hair'), gHair, { clip: face });
  for (let i = 0; i < 7; i++) {
    const a = lerp(-1.35, 1.35, i / 6);
    const s = Math.sin(a), c = Math.cos(a);
    K.poly([[s * hr * 1.0, hc[1] - 0.2 * u, hc[2] - c * hr * 0.8], [s * hr * 1.2, hc[1] - 3.6 * u, hc[2] - c * hr * 1.05 - 0.5 * u], [s * hr * 1.35, hc[1] - 7.6 * u, hc[2] - c * hr * 1.1 - 1.1 * u]], 1.05 * u, 0.5 * u, i % 2 ? 'hair' : 'hairLight', gHair);
  }
  // Krone: goldene Zacken, in der Mitte ein Bernstein
  const gC = K.G();
  for (let i = 0; i < 9; i++) {
    const a = lerp(-1.9, 1.9, i / 8);
    const p: Vec3 = [Math.sin(a) * hr * 1.05, hc[1] + hr * 0.86, hc[2] + Math.cos(a) * hr * 0.98 - 0.2 * u];
    const h = (i === 4 ? 3.1 : i % 2 ? 1.5 : 2.3) * u;
    K.S(p, 0.52 * u, 'gold', gC);
    K.chain(p, [p[0] * 1.14, p[1] + h, p[2] - 0.2 * u], 0.5 * u, 0.2 * u, 'gold', gC);
  }
  K.S([0, hc[1] + hr * 0.85, hc[2] + hr * 0.98], 0.62 * u, 'amber', gC);
  // Fühler wachsen aus der Krone
  const gA2 = K.G();
  for (const sd of [-1, 1]) {
    const a: Vec3 = [sd * 1.0 * u, hc[1] + hr * 0.9, hc[2] + 0.4 * u];
    const e: Vec3 = [sd * 3.4 * u, a[1] + (4.2 + P.feel * 0.4) * u, a[2] + 0.8 * u];
    const t: Vec3 = [sd * 5.6 * u, e[1] + (0.4 + P.feel * 0.8) * u, e[2] + 3.4 * u];
    K.chain(a, e, 0.42 * u, 0.38 * u, 'shellDark', gA2);
    K.chain(e, t, 0.38 * u, 0.55 * u, 'shellDark', gA2);
  }

  // Flügel wie ein Umhang
  wings(K, k, [0, at(5)[1], at(5)[2] - 1.6 * k], 15, P.flap * 0.25 + (P.arms ? 0.5 : 0), 0.6);

  const fc = K.T(hc);
  const show = P.eyes !== 'none';
  return {
    prims: K.prims,
    eyes: show ? [-1, 1].map((sd) => ({ p: K.T([sd * hr * 0.33, hc[1] - 0.1 * hr, hc[2] + hr * 0.84]), c: fc })) : [],
    mats: {
      ...ANT_MATS({ shell: [352, 54, 27], shellDark: [350, 52, 15], gaster: [350, 50, 22], band: [40, 80, 56], leg: [350, 48, 16] }),
      gold: mat([42, 78, 54], { shine: true }),
      amber: mat([36, 100, 62], { shine: true }),
      amberDark: mat([24, 90, 44], { shine: true }),
      robe: mat([282, 34, 26], { edge: true }),
      skin: mat([26, 44, 66]),
      hair: mat([332, 34, 14]),
      hairLight: mat([336, 36, 22]),
      eye: mat([38, 100, 40]),
    },
    anchor: 0,
    weaponG: new Set(),
    fx: P.star ? { star: K.T([0, wy + 6 * k, f + 14 * k]) } : {},
    eyeStyle: P.eyes === 'big' ? 'stroke' : P.eyes,
    eyeMat: 'skin',
    lash: true,
  };
}

export const ANT_SIZE = { w: 128, h: 110, originX: 64 };
export const QUEEN_SIZE = { w: 220, h: 176, originX: 110 };
const SHADOW: Record<AntId, number> = { sandameise: 0.95, feuerameise: 0.95, saeureameise: 1.05, brutpflegerin: 0.95, soldatenameise: 1.25, schwarmameise: 0.9, ameisenkoenigin: 2.4 };

const ANT_MS: Record<MonsterAnim, number[]> = {
  idle: [360, 240, 360, 240],
  move: [70, 70, 70, 70, 70, 70],
  attack: [140, 150, 90, 300],
  hurt: [120, 180],
  die: [120, 150, 180, 220, 700],
};
const WING_MS: Record<MonsterAnim, number[]> = { ...ANT_MS, idle: [70, 70, 70, 70], move: [60, 60, 60, 60, 60, 60] };
const QUEEN_MS: Record<MonsterAnim, number[]> = { idle: [520, 340, 520, 340], move: [120, 120, 120, 120, 120, 120], attack: [220, 260, 130, 420], hurt: [150, 220], die: [260, 260, 300, 340, 900] };

export const ANT_MONSTERS: Record<string, MonsterDef> = Object.fromEntries(
  ([...Object.keys(LOOKS), 'ameisenkoenigin'] as AntId[]).map((id) => [
    id,
    {
      ms: id === 'ameisenkoenigin' ? QUEEN_MS : id === 'schwarmameise' ? WING_MS : ANT_MS,
      build: (a: MonsterAnim, f: number) => {
        const p = POSES[a][Math.min(f, POSES[a].length - 1)];
        return id === 'ameisenkoenigin' ? queen(p) : ant(id, p);
      },
      shadow: SHADOW[id],
      size: id === 'ameisenkoenigin' ? QUEEN_SIZE : ANT_SIZE,
    },
  ]),
);
