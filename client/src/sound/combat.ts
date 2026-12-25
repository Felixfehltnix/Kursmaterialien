// Kampfgeräusche als fertig berechnete Wellen: Schnitt, Einschlag und Reißen aus gefiltertem Rauschen
// und einem absackenden Bums. Bewusst ohne nachklingende Einzeltöne – die klingen nach Topf.
// Reine Rechnung ohne Web Audio, damit sich jede Welle auch prüfen lässt.

export const RATE = 44100;

/** klassisch: kurz, trocken, etwas körnig; wuchtig: tiefer, dicker, mit kleinem Raum */
export type CombatStyle = 'klassisch' | 'wuchtig';

/** Zufallsfolge aus einer Zahl: gleiche Zahl, gleiche Welle */
function rng(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

interface Burst {
  /** Mitte des Bandes von → nach (Hz), gleitend über die Abklingzeit */
  f0: number;
  f1?: number;
  /** Bandbreite: klein = breit und rau, groß = schmal und tonal (hier nie über 2) */
  q?: number;
  type?: 'band' | 'low' | 'high';
  at?: number;
  vol: number;
  attack?: number;
  decay: number;
  /** Körnigkeit 0–1: zerhackt das Rauschen, klingt nach Reißen oder Knirschen */
  grit?: number;
  /** Länge eines Korns in Sekunden */
  grain?: number;
}

class Wave {
  readonly d: Float32Array;
  constructor(seconds: number, readonly r: () => number, readonly style: CombatStyle) {
    this.d = new Float32Array(Math.ceil(seconds * RATE));
  }

  /** Gefiltertes Rauschen mit schnellem Anschlag und exponentiellem Ausklang. */
  burst(o: Burst): void {
    const start = Math.round((o.at ?? 0) * RATE), attack = o.attack ?? 0.001, n = Math.round((attack + o.decay * 6) * RATE);
    let low = 0, band = 0, gain = 1, left = 0;
    const damp = 1 / (o.q ?? 0.8);
    // erst für sich berechnen, dann auf Spitze 1 bringen: `vol` ist bei jedem Band gleich laut
    const tmp = new Float32Array(n);
    let peak = 1e-6;
    for (let i = 0; i < n && start + i < this.d.length; i++) {
      const t = i / RATE, k = Math.min(1, t / (o.decay * 3));
      const f = o.f0 * ((o.f1 ?? o.f0) / o.f0) ** k;
      const g = 2 * Math.sin((Math.PI * Math.min(f, RATE / 7)) / RATE);
      const x = this.r() * 2 - 1;
      // zweimal je Abtastwert, damit das Filter auch oben stabil bleibt
      let high = 0;
      for (let j = 0; j < 2; j++) {
        low += (g / 2) * band;
        high = x - low - damp * band;
        band += (g / 2) * high;
      }
      if (o.grit) {
        if (left-- <= 0) {
          gain = 1 - o.grit * this.r();
          left = (o.grain ?? 0.004) * RATE * (0.5 + this.r());
        }
      }
      const e = t < attack ? t / attack : Math.exp(-(t - attack) / o.decay);
      tmp[i] = (o.type === 'low' ? low : o.type === 'high' ? high : band) * e * gain;
      peak = Math.max(peak, Math.abs(tmp[i]));
    }
    for (let i = 0; i < n && start + i < this.d.length; i++) this.d[start + i] += (tmp[i] / peak) * o.vol;
  }

  /** Bums: ein Ton, der so schnell absackt, dass man ihn als Schlag und nicht als Ton hört. */
  thump(f0: number, f1: number, vol: number, decay: number, at = 0): void {
    const start = Math.round(at * RATE);
    let ph = 0;
    for (let i = 0; i < decay * 6 * RATE && start + i < this.d.length; i++) {
      const t = i / RATE;
      ph += (2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-t / (decay * 0.35)))) / RATE;
      this.d[start + i] += Math.sin(ph) * Math.exp(-t / decay) * Math.min(1, t / 0.0015) * vol;
    }
  }

  /** Luftzug: schwillt an und ab, das Band wandert hoch und wieder herunter. */
  whoosh(f0: number, f1: number, dur: number, vol: number, at = 0): void {
    const start = Math.round(at * RATE), n = Math.round(dur * RATE);
    let low = 0, band = 0;
    for (let i = 0; i < n && start + i < this.d.length; i++) {
      const u = i / n, f = f0 + (f1 - f0) * Math.sin(Math.PI * u ** 0.8), g = 2 * Math.sin((Math.PI * f) / RATE);
      const x = this.r() * 2 - 1;
      low += g * band;
      band += g * (x - low - 0.75 * band);
      this.d[start + i] += band * Math.sin(Math.PI * u ** 0.65) ** 2 * vol;
    }
  }

  /** Einzelne Knackser, unregelmäßig gestreut: Splittern, Knirschen, Panzer. */
  crackle(n: number, from: number, to: number, f: number, vol: number): void {
    for (let i = 0; i < n; i++) this.burst({ f0: f * (0.6 + this.r() * 0.9), q: 1.4, at: from + (to - from) * ((i + this.r()) / n), vol: vol * (0.5 + this.r() * 0.5), attack: 0.0004, decay: 0.003 + this.r() * 0.004 });
  }

  /** Anzerren (dicker), kleiner Raum oder körnige Auflösung, auf eine feste Lautheit bringen. */
  finish(level: number, drive: number): Float32Array {
    const d = this.d;
    // Zischeln oben und Wummern unten weg: So bleibt der Schlag auch auf kleinen Lautsprechern hörbar
    const top = 1 - Math.exp((-2 * Math.PI * (this.style === 'wuchtig' ? 5200 : 6800)) / RATE), bottom = 1 - Math.exp((-2 * Math.PI * 85) / RATE);
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < d.length; i++) {
      a += (d[i] - a) * top;
      b += (a - b) * top;
      c += (b - c) * bottom;
      d[i] = b - c;
    }
    let peak = 1e-6;
    for (const v of d) peak = Math.max(peak, Math.abs(v));
    for (let i = 0; i < d.length; i++) d[i] = Math.tanh((d[i] / peak) * drive);
    if (this.style === 'wuchtig') {
      // kurze, dunkle Rückwürfe
      const src = d.slice();
      let lp = 0;
      for (const [ms, v] of [[23, 0.16], [37, 0.12], [58, 0.08], [83, 0.05]] as const) {
        const off = Math.round((ms / 1000) * RATE);
        lp = 0;
        for (let i = off; i < d.length; i++) {
          lp += (src[i - off] - lp) * 0.16;
          d[i] += lp * v;
        }
      }
    } else {
      // halbe Abtastrate und gröbere Stufen, ganz leicht: der trockene Klang alter Spiele
      for (let i = 1; i < d.length; i += 2) d[i] = d[i - 1] = (Math.round(((d[i] + d[i - 1]) / 2) * 180) / 180) * 0.85 + d[i] * 0.15;
    }
    // Lautheit: lauteste 30 ms zählen, nicht die einzelne Spitze
    const w = Math.round(0.03 * RATE);
    let sum = 0, best = 1e-9;
    for (let i = 0; i < d.length; i++) {
      sum += d[i] * d[i] - (i >= w ? d[i - w] * d[i - w] : 0);
      best = Math.max(best, sum / w);
    }
    let k = level / Math.sqrt(best);
    peak = 0;
    for (const v of d) peak = Math.max(peak, Math.abs(v * k));
    if (peak > 0.95) k *= 0.95 / peak;
    const fade = Math.min(d.length, Math.round(0.01 * RATE));
    for (let i = 0; i < d.length; i++) d[i] *= k * Math.min(1, (d.length - i) / fade);
    return d;
  }
}

/** Ein Rezept: wie lang, wie laut, wie stark angezerrt, und was erklingt. `h` = 1 bei „wuchtig“, sonst 0. */
interface Recipe { len: number; level: number; drive: number; make: (w: Wave, h: number) => void }

/** Anteil des tiefen Bumses am Schlag */
const BUMS = 0.42;

const RECIPES = {
  // ---- Schwung
  swingDagger: { len: 0.14, level: 0.09, drive: 1, make: (w, h) => w.whoosh(1800, 5200 - h * 900, 0.1, 1) },
  swingSword: { len: 0.24, level: 0.13, drive: 1, make: (w, h) => w.whoosh(700, 3600 - h * 900, 0.17 + h * 0.03, 1) },
  swingClub: { len: 0.28, level: 0.13, drive: 1, make: (w, h) => w.whoosh(260, 1300 - h * 300, 0.21 + h * 0.03, 1) },
  swingMace: { len: 0.3, level: 0.14, drive: 1, make: (w, h) => w.whoosh(220, 1050 - h * 250, 0.24 + h * 0.03, 1) },
  swingAxe: { len: 0.28, level: 0.14, drive: 1, make: (w, h) => w.whoosh(350, 2000 - h * 500, 0.2 + h * 0.03, 1) },
  swingFist: { len: 0.13, level: 0.08, drive: 1, make: (w) => w.whoosh(500, 1700, 0.09, 1) },
  miss: { len: 0.2, level: 0.09, drive: 1, make: (w, h) => w.whoosh(600, 2600 - h * 600, 0.16, 1) },
  // ---- Treffer
  /** Dolch: „schk“ – ganz kurzer, heller Schnitt */
  hitDagger: { len: 0.22, level: 0.24, drive: 1.6, make: (w, h) => {
    w.burst({ f0: 7000, f1: 2600, q: 0.7, vol: 1, decay: 0.02 + h * 0.006, grit: 0.5, grain: 0.002 });
    w.burst({ type: 'low', f0: 1500, f1: 350, vol: 0.7, decay: 0.018 + h * 0.01, at: 0.004 });
    w.thump(260 - h * 60, 90, (0.35 + h * 0.2) * BUMS, 0.025 + h * 0.012, 0.004);
  } },
  /** Schwert: scharfer Schnitt, dann satt ins Ziel */
  hitSword: { len: 0.36, level: 0.29, drive: 1.9, make: (w, h) => {
    w.burst({ type: 'high', f0: 4500, vol: 0.5, decay: 0.006 });
    w.burst({ f0: 6200 - h * 1200, f1: 1500 - h * 400, q: 0.7, vol: 1, decay: 0.036 + h * 0.012, grit: 0.65, grain: 0.0035 });
    w.burst({ type: 'low', f0: 1300, f1: 260, vol: 0.9 + h * 0.3, decay: 0.035 + h * 0.02, at: 0.012 });
    w.thump(210 - h * 50, 58 - h * 8, (0.55 + h * 0.35) * BUMS, 0.04 + h * 0.025, 0.01);
  } },
  /** Keule: dicker, dumpfer Schlag ohne Klopfton */
  hitClub: { len: 0.34, level: 0.31, drive: 2.4, make: (w, h) => {
    w.burst({ f0: 2600, f1: 700, q: 0.6, vol: 0.8, decay: 0.012 });
    w.burst({ type: 'low', f0: 1100, f1: 220, vol: 1.1, decay: 0.036 + h * 0.02, grit: 0.35 });
    w.thump(230 - h * 60, 55 - h * 8, (0.9 + h * 0.3) * BUMS, 0.05 + h * 0.03);
  } },
  /** Streitkolben: schwer, mit Knirschen im Einschlag */
  hitMace: { len: 0.42, level: 0.33, drive: 2.8, make: (w, h) => {
    w.burst({ f0: 3200, f1: 800, q: 0.6, vol: 0.9, decay: 0.016, grit: 0.5 });
    w.burst({ type: 'low', f0: 1000, f1: 180, vol: 1.2, decay: 0.045 + h * 0.025, grit: 0.4, grain: 0.005 });
    w.thump(200 - h * 50, 46 - h * 6, (1.1 + h * 0.3) * BUMS, 0.065 + h * 0.035);
    w.crackle(5, 0.02, 0.09, 1900, 0.5);
  } },
  /** Beil: Hacken, dann Reißen */
  hitAxe: { len: 0.38, level: 0.31, drive: 2.3, make: (w, h) => {
    w.burst({ f0: 4200, f1: 1100, q: 0.7, vol: 1, decay: 0.014 });
    w.burst({ f0: 2200, f1: 700, q: 0.7, vol: 0.9, decay: 0.04 + h * 0.012, at: 0.012, grit: 0.85, grain: 0.005 });
    w.thump(220 - h * 60, 55 - h * 6, (0.8 + h * 0.3) * BUMS, 0.045 + h * 0.025, 0.004);
  } },
  /** Faust und Gegner, die die Figur treffen: kurzer Knuff */
  hitFist: { len: 0.24, level: 0.24, drive: 2, make: (w, h) => {
    w.burst({ f0: 1900, f1: 500, q: 0.6, vol: 0.9, decay: 0.014 });
    w.burst({ type: 'low', f0: 900, f1: 220, vol: 1, decay: 0.022 + h * 0.012 });
    w.thump(250 - h * 60, 75 - h * 12, (0.7 + h * 0.2) * BUMS, 0.03 + h * 0.018);
  } },
  /** Käferpanzer: trockenes Knacken einer Schale statt Blechdeckel */
  kaeferHurt: { len: 0.2, level: 0.17, drive: 1.6, make: (w, h) => {
    w.burst({ f0: 3000 - h * 600, f1: 1200, q: 0.8, vol: 0.9, decay: 0.009 });
    w.crackle(6, 0.004, 0.06, 2600 - h * 500, 0.9);
    w.burst({ type: 'low', f0: 800, f1: 300, vol: 0.5, decay: 0.018 });
  } },
  /** Kritisch: kommt zum Treffer dazu – Peitschenknall und tiefer Einschlag */
  crit: { len: 0.55, level: 0.35, drive: 2.6, make: (w, h) => {
    w.burst({ type: 'high', f0: 3200, vol: 0.9, decay: 0.01 });
    w.burst({ f0: 5200, f1: 900, q: 0.6, vol: 1.1, decay: 0.05 + h * 0.02, grit: 0.6, grain: 0.004 });
    w.thump(170 - h * 35, 40 - h * 4, (1.2 + h * 0.3) * BUMS, 0.09 + h * 0.05);
    w.burst({ type: 'low', f0: 700, f1: 140, vol: 0.9, decay: 0.08 + h * 0.05, at: 0.01, grit: 0.4, grain: 0.007 });
  } },
  // ---- Fertigkeiten
  wuchtSwing: { len: 0.4, level: 0.17, drive: 1, make: (w, h) => w.whoosh(180, 2300 - h * 600, 0.34, 1) },
  wuchtHit: { len: 0.7, level: 0.37, drive: 3, make: (w, h) => {
    w.burst({ f0: 4600, f1: 700, q: 0.6, vol: 1.1, decay: 0.04, grit: 0.6, grain: 0.004 });
    w.burst({ type: 'low', f0: 900, f1: 120, vol: 1.3, decay: 0.09 + h * 0.04, grit: 0.45, grain: 0.008 });
    w.thump(180 - h * 40, 36, (1.5) * BUMS, 0.12 + h * 0.05);
    w.crackle(9, 0.06, 0.32, 1100, 0.45); // Brocken
  } },
} satisfies Record<string, Recipe>;

export type CombatName = keyof typeof RECIPES;
export const COMBAT_NAMES = Object.keys(RECIPES) as CombatName[];

/** Berechnet eine Welle; `variant` wechselt die Zufallsfolge, damit kein Schlag exakt gleich klingt. */
export function renderCombat(name: CombatName, style: CombatStyle, variant = 0): Float32Array {
  const rec: Recipe = RECIPES[name], h = style === 'wuchtig' ? 1 : 0;
  const w = new Wave(rec.len + h * 0.12, rng(COMBAT_NAMES.indexOf(name) * 31 + variant * 7 + h * 3 + 1), style);
  rec.make(w, h);
  return w.finish(rec.level, rec.drive);
}
