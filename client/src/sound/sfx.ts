// Geräusche, im Browser erzeugt (Web Audio): Schwingungen, Rauschen und Filter statt Dateien.
// Jedes Geräusch ist ein Rezept; bei jedem Abspielen variieren Tonhöhe und Länge ein wenig, damit
// auch der hundertste Schlag nicht gleich klingt.

import { COMBAT_NAMES, type CombatName, RATE, renderCombat } from './combat.js';

type RecipeName = keyof typeof RECIPES;
/** Kampfgeräusche kommen als fertige Wellen aus combat.ts, alles andere aus den Rezepten hier. */
export type SfxName = RecipeName | CombatName;
const isCombat = (n: SfxName): n is CombatName => (COMBAT_NAMES as string[]).includes(n);
/** So viele Fassungen gibt es je Kampfgeräusch */
const VARIANTS = 4;

interface Ctx {
  ac: BaseAudioContext;
  out: AudioNode;
  t: number;
  /** Zufall 0–1 */
  r: () => number;
  /** Tonhöhenfaktor für diese Wiedergabe (± ein paar Prozent) */
  p: number;
}

// ---------------------------------------------------------------- Bausteine

let noiseBuf: AudioBuffer | null = null;
function noise(ac: BaseAudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === ac.sampleRate) return noiseBuf;
  const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noiseBuf = b;
  return b;
}

/** Hüllkurve: schnell an, exponentiell aus. */
function env(c: Ctx, g: GainNode, at: number, peak: number, attack: number, decay: number): void {
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
}

/** Ton mit Tonhöhenverlauf (Hz von → nach) und Hüllkurve. */
function tone(c: Ctx, o: { type?: OscillatorType; f0: number; f1?: number; at?: number; vol: number; attack?: number; decay: number; dest?: AudioNode }): void {
  const at = c.t + (o.at ?? 0);
  const osc = c.ac.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f0 * c.p, at);
  if (o.f1 !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1 * c.p), at + (o.attack ?? 0.005) + o.decay);
  const g = c.ac.createGain();
  env(c, g, at, o.vol, o.attack ?? 0.005, o.decay);
  osc.connect(g).connect(o.dest ?? c.out);
  osc.start(at);
  osc.stop(at + (o.attack ?? 0.005) + o.decay + 0.05);
}

/** Rauschen durch einen Filter (Frequenz von → nach), mit Hüllkurve. */
function hiss(c: Ctx, o: { type?: BiquadFilterType; f0: number; f1?: number; q?: number; at?: number; vol: number; attack?: number; decay: number; dest?: AudioNode }): void {
  const at = c.t + (o.at ?? 0);
  const src = c.ac.createBufferSource();
  src.buffer = noise(c.ac);
  const f = c.ac.createBiquadFilter();
  f.type = o.type ?? 'bandpass';
  f.Q.value = o.q ?? 1;
  f.frequency.setValueAtTime(o.f0 * c.p, at);
  if (o.f1 !== undefined) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1 * c.p), at + (o.attack ?? 0.005) + o.decay);
  const g = c.ac.createGain();
  env(c, g, at, o.vol, o.attack ?? 0.005, o.decay);
  src.connect(f).connect(g).connect(o.dest ?? c.out);
  src.start(at, c.r() * 1.5);
  src.stop(at + (o.attack ?? 0.005) + o.decay + 0.05);
}

/** Metallischer Klang: mehrere unharmonische Teiltöne, die verschieden schnell abklingen. */
function ring(c: Ctx, base: number, parts: [number, number, number][], at = 0): void {
  for (const [ratio, vol, decay] of parts) tone(c, { f0: base * ratio, at, vol, attack: 0.002, decay });
}

/** Dumpfer Aufprall: tiefer Ton, der absackt, plus etwas tiefes Rauschen. */
const thud = (c: Ctx, f: number, vol: number, at = 0): void => {
  tone(c, { type: 'triangle', f0: f * 1.6, f1: f * 0.6, at, vol: vol * 0.8, decay: 0.14 });
  hiss(c, { f0: 1800, f1: 600, q: 0.7, at, vol: vol * 0.6, decay: 0.08 });
  snap(c, vol * 0.45, at);
};
/** Heller, sehr kurzer Anschlag: macht Treffer knackig statt dumpf. */
const snap = (c: Ctx, vol: number, at = 0): void => hiss(c, { type: 'highpass', f0: 3800, at, vol, attack: 0.001, decay: 0.014 });

const RECIPES = {
  // ---- Fertigkeiten des Schwertkämpfers
  /** Flammenstoß: Ansaugen, dumpfer Knall, Feuer faucht und knistert aus */
  flammenstoss: (c: Ctx) => {
    hiss(c, { type: 'lowpass', f0: 300, f1: 1400, vol: 0.25, attack: 0.08, decay: 0.03 }); // Ansaugen
    tone(c, { f0: 85, f1: 30, at: 0.09, vol: 0.6, attack: 0.004, decay: 0.55 }); // Knall
    tone(c, { type: 'triangle', f0: 160, f1: 50, at: 0.09, vol: 0.25, attack: 0.004, decay: 0.3 });
    hiss(c, { type: 'lowpass', f0: 2600, f1: 380, at: 0.09, vol: 0.55, attack: 0.01, decay: 0.9 }); // Fauchen
    hiss(c, { f0: 900, f1: 260, q: 0.8, at: 0.12, vol: 0.3, attack: 0.05, decay: 1.1 }); // Grollen
    for (let i = 0; i < 12; i++) hiss(c, { type: 'highpass', f0: 2500 + c.r() * 3000, at: 0.18 + c.r() * 0.9, vol: 0.05 + c.r() * 0.06, decay: 0.012 + c.r() * 0.02 }); // Knistern
  },
  /** Herausfordern: tiefes Grollen nach den beiden Schlägen auf den Schild (`schildschlag`) */
  herausfordern: (c: Ctx) => {
    tone(c, { type: 'sawtooth', f0: 95, f1: 70, at: 0.32, vol: 0.06, attack: 0.08, decay: 0.45 });
    hiss(c, { type: 'lowpass', f0: 400, at: 0.32, vol: 0.12, attack: 0.08, decay: 0.4 });
  },
  /** Standhaft: Rüstung rastet ein, tiefer Gong, ein Schimmer steigt auf */
  standhaft: (c: Ctx) => {
    for (let i = 0; i < 3; i++) hiss(c, { f0: 3000 + c.r() * 1500, q: 4, at: i * 0.04, vol: 0.12, decay: 0.03 }); // Rüstung
    thud(c, 90, 0.4, 0.1);
    ring(c, 196, [[1, 0.16, 1.1], [2.01, 0.07, 0.8], [2.76, 0.05, 0.6], [4.07, 0.03, 0.4]], 0.1); // Gong
    tone(c, { f0: 660, f1: 1320, at: 0.18, vol: 0.05, attack: 0.25, decay: 0.45 }); // Schimmer
    tone(c, { f0: 990, f1: 1980, at: 0.22, vol: 0.03, attack: 0.25, decay: 0.4 });
  },

  // ---- Heiler: weiches, warmes Licht (Hauch und tiefe Klänge, kein Geklingel)
  /** Zauber beginnt: Luft sammelt sich */
  zauberStart: (c: Ctx) => {
    hiss(c, { type: 'lowpass', f0: 350, f1: 1300, vol: 0.1, attack: 0.35, decay: 0.3 });
    tone(c, { f0: 174, f1: 220, vol: 0.05, attack: 0.3, decay: 0.35 });
  },
  lichtHeilen: (c: Ctx) => {
    for (const [f, at] of [[262, 0], [330, 0.07], [392, 0.14]]) tone(c, { f0: f, at, vol: 0.09, attack: 0.09, decay: 0.55 });
    hiss(c, { type: 'lowpass', f0: 700, f1: 2400, vol: 0.09, attack: 0.15, decay: 0.45 });
  },
  lichtSegen: (c: Ctx) => {
    for (const [f, at] of [[196, 0], [294, 0.05], [392, 0.18], [494, 0.28]]) tone(c, { type: 'triangle', f0: f, at, vol: 0.055, attack: 0.12, decay: 0.7 });
    hiss(c, { type: 'lowpass', f0: 1800, f1: 500, vol: 0.08, attack: 0.1, decay: 0.6 });
  },
  lichtSchwung: (c: Ctx) => {
    for (let i = 0; i < 3; i++) hiss(c, { f0: 700 + i * 350, f1: 1900 + i * 500, q: 1.2, at: i * 0.1, vol: 0.13, attack: 0.05, decay: 0.12 });
    tone(c, { f0: 294, f1: 440, vol: 0.06, attack: 0.1, decay: 0.35 });
  },
  lichtSchwer: (c: Ctx) => {
    thud(c, 80, 0.35);
    tone(c, { type: 'triangle', f0: 180, f1: 62, vol: 0.2, attack: 0.02, decay: 0.55 });
    hiss(c, { type: 'lowpass', f0: 700, f1: 160, vol: 0.15, attack: 0.02, decay: 0.45 });
  },
  lichtStrahl: (c: Ctx) => {
    hiss(c, { type: 'highpass', f0: 3200, f1: 1300, vol: 0.12, attack: 0.01, decay: 0.28 });
    hiss(c, { type: 'lowpass', f0: 2400, f1: 300, at: 0.02, vol: 0.32, attack: 0.008, decay: 0.38 });
    tone(c, { type: 'triangle', f0: 520, f1: 130, vol: 0.16, attack: 0.005, decay: 0.32 });
    thud(c, 95, 0.3, 0.03);
  },
  lichtTor: (c: Ctx) => {
    for (const f of [131, 196, 247]) tone(c, { f0: f, f1: f * 1.12, vol: 0.09, attack: 0.3, decay: 0.9 });
    hiss(c, { f0: 300, f1: 1500, q: 0.8, vol: 0.18, attack: 0.35, decay: 0.7 });
  },
  luftStill: (c: Ctx) => {
    hiss(c, { type: 'lowpass', f0: 2600, f1: 180, vol: 0.22, attack: 0.04, decay: 0.7 });
    tone(c, { f0: 220, f1: 165, vol: 0.06, attack: 0.1, decay: 0.6 });
  },
  /** Flamme fängt Feuer */
  flammeAn: (c: Ctx) => {
    hiss(c, { type: 'lowpass', f0: 500, f1: 1700, vol: 0.24, attack: 0.05, decay: 0.3 });
    for (let i = 0; i < 5; i++) hiss(c, { type: 'highpass', f0: 2600 + c.r() * 2000, at: 0.08 + c.r() * 0.4, vol: 0.05, decay: 0.015 });
  },
  /** Der Wind bläst sie aus */
  flammeAus: (c: Ctx) => {
    hiss(c, { f0: 900, f1: 350, q: 0.7, vol: 0.4, attack: 0.05, decay: 0.45 });
    hiss(c, { type: 'highpass', f0: 4200, f1: 2600, at: 0.12, vol: 0.07, attack: 0.02, decay: 0.4 });
  },

  // ---- Glibber
  glibberHop: (c: Ctx) => {
    tone(c, { type: 'triangle', f0: 380, f1: 760, vol: 0.18, attack: 0.015, decay: 0.07 }); // Absprung
    tone(c, { type: 'triangle', f0: 460, f1: 220, at: 0.16, vol: 0.2, decay: 0.1 }); // Landung
    hiss(c, { f0: 1600, f1: 700, q: 1.8, at: 0.16, vol: 0.18, decay: 0.07 }); // Platsch
  },
  glibberHurt: (c: Ctx) => {
    tone(c, { type: 'triangle', f0: 620, f1: 330, vol: 0.2, decay: 0.12 });
    hiss(c, { f0: 2400, f1: 800, q: 2.5, vol: 0.28, decay: 0.1 }); // Glitsch
    snap(c, 0.15);
  },
  glibberDie: (c: Ctx) => {
    for (let i = 0; i < 4; i++) tone(c, { type: 'triangle', f0: 560 - i * 80, f1: 300 - i * 40, at: i * 0.11, vol: 0.18 - i * 0.03, decay: 0.11 });
    hiss(c, { f0: 1400, f1: 400, q: 1.2, vol: 0.16, attack: 0.05, decay: 0.4 });
  },
  glibberEmerge: (c: Ctx) => {
    hiss(c, { f0: 500, f1: 1800, q: 1, vol: 0.16, attack: 0.3, decay: 0.3 });
    tone(c, { type: 'triangle', f0: 260, f1: 620, at: 0.45, vol: 0.15, decay: 0.12 });
  },

  // ---- Raupen und Falter
  raupeCrawl: (c: Ctx) => {
    for (let i = 0; i < 3; i++) hiss(c, { type: 'highpass', f0: 2500 + c.r() * 1500, at: i * 0.09, vol: 0.09, attack: 0.01, decay: 0.05 });
  },
  raupeHurt: (c: Ctx) => tone(c, { type: 'triangle', f0: 900, f1: 1400, vol: 0.18, decay: 0.08 }),
  raupeDie: (c: Ctx) => {
    tone(c, { type: 'triangle', f0: 1200, f1: 500, vol: 0.12, decay: 0.25 });
    hiss(c, { type: 'highpass', f0: 2000, at: 0.05, vol: 0.06, attack: 0.05, decay: 0.3 });
  },
  kokonPulse: (c: Ctx) => {
    // Herzschlag: zwei Schläge, tief mit Oberton und weichem Pochen (auch auf kleinen Lautsprechern hörbar)
    for (const [at, k] of [[0, 1], [0.24, 0.65]] as const) {
      tone(c, { f0: 75, f1: 52, at, vol: 0.5 * k, attack: 0.02, decay: 0.22 });
      tone(c, { type: 'triangle', f0: 150, f1: 105, at, vol: 0.28 * k, attack: 0.015, decay: 0.16 });
      hiss(c, { f0: 700, f1: 300, q: 1, at, vol: 0.32 * k, attack: 0.01, decay: 0.1 });
    }
  },
  falterFlutter: (c: Ctx) => {
    for (let i = 0; i < 6; i++) hiss(c, { type: 'lowpass', f0: 900, at: i * 0.055, vol: 0.24, attack: 0.008, decay: 0.03 });
  },

  // ---- Ratten und Fledermäuse
  ratSqueak: (c: Ctx) => {
    // kurzes, hohes Quieken mit kleinem Triller
    tone(c, { type: 'triangle', f0: 2300, f1: 3100, vol: 0.14, attack: 0.01, decay: 0.07 });
    tone(c, { type: 'triangle', f0: 2900, f1: 2200, at: 0.07, vol: 0.1, decay: 0.06 });
  },
  ratBite: (c: Ctx) => {
    hiss(c, { f0: 2600, q: 4, vol: 0.35, decay: 0.03 });
    hiss(c, { f0: 2200, q: 4, at: 0.06, vol: 0.3, decay: 0.03 });
  },
  ratDie: (c: Ctx) => {
    tone(c, { type: 'triangle', f0: 2600, f1: 1200, vol: 0.13, attack: 0.01, decay: 0.28 });
    hiss(c, { type: 'lowpass', f0: 700, at: 0.2, vol: 0.12, decay: 0.12 });
  },
  batScreech: (c: Ctx) => {
    // schrilles Fiepen, zweimal
    for (const at of [0, 0.09]) tone(c, { type: 'sawtooth', f0: 3800, f1: 2600, at, vol: 0.05, attack: 0.005, decay: 0.07 });
  },
  batFlutter: (c: Ctx) => {
    for (let i = 0; i < 5; i++) hiss(c, { type: 'lowpass', f0: 600, at: i * 0.07, vol: 0.2, attack: 0.01, decay: 0.035 });
  },
  batDie: (c: Ctx) => {
    tone(c, { type: 'sawtooth', f0: 3400, f1: 1400, vol: 0.05, decay: 0.3 });
    for (let i = 0; i < 3; i++) hiss(c, { type: 'lowpass', f0: 500, at: 0.1 + i * 0.09, vol: 0.18, decay: 0.04 });
  },

  // ---- Adler
  /** Schrei: hoch angesetzt, lang abfallend, mit rauem Rand */
  eagleCry: (c: Ctx) => {
    tone(c, { type: 'sawtooth', f0: 2500, f1: 1500, vol: 0.06, attack: 0.03, decay: 0.34 });
    tone(c, { type: 'triangle', f0: 2560, f1: 1540, vol: 0.09, attack: 0.03, decay: 0.36 });
    hiss(c, { f0: 2600, f1: 1700, q: 5, vol: 0.14, attack: 0.03, decay: 0.28 });
  },
  /** Wölfe: Knurren mit Zuschnappen, Aufjaulen, langes Geheul */
  wolfBite: (c: Ctx) => {
    tone(c, { type: 'sawtooth', f0: 92, f1: 70, vol: 0.12, attack: 0.04, decay: 0.2 });
    hiss(c, { type: 'lowpass', f0: 520, f1: 300, vol: 0.2, attack: 0.03, decay: 0.18 });
    hiss(c, { f0: 2400, q: 2, at: 0.2, vol: 0.16, attack: 0.002, decay: 0.03 });
  },
  wolfHurt: (c: Ctx) => {
    tone(c, { type: 'triangle', f0: 900, f1: 480, vol: 0.13, attack: 0.01, decay: 0.13 });
    hiss(c, { f0: 1100, f1: 600, q: 3, vol: 0.08, attack: 0.01, decay: 0.1 });
  },
  wolfDie: (c: Ctx) => {
    tone(c, { type: 'triangle', f0: 760, f1: 220, vol: 0.12, attack: 0.03, decay: 0.5 });
    hiss(c, { type: 'lowpass', f0: 380, at: 0.4, vol: 0.22, attack: 0.01, decay: 0.09 });
  },
  wolfHowl: (c: Ctx) => {
    for (const [k, v] of [[1, 0.11], [1.012, 0.07], [2.01, 0.025]] as const) {
      tone(c, { type: 'triangle', f0: 270 * k, f1: 520 * k, vol: v, attack: 0.3, decay: 0.25 });
      tone(c, { type: 'triangle', f0: 520 * k, f1: 330 * k, at: 0.42, vol: v, attack: 0.12, decay: 1.1 });
    }
  },
  // ---- Irrlichtmoor
  /** Kröten: tiefes, knarrendes Quaken in zwei Stößen */
  toadCroak: (c: Ctx) => {
    for (const [at, f] of [[0, 128], [0.2, 112]] as const) for (let i = 0; i < 6; i++) {
      tone(c, { type: 'sawtooth', f0: f + i * 3, f1: f - 12, at: at + i * 0.021, vol: 0.075, attack: 0.003, decay: 0.017 });
      hiss(c, { type: 'lowpass', f0: 620, at: at + i * 0.021, vol: 0.13, attack: 0.002, decay: 0.014 });
    }
  },
  toadHop: (c: Ctx) => {
    hiss(c, { type: 'lowpass', f0: 420, f1: 200, vol: 0.2, attack: 0.012, decay: 0.05 });
    hiss(c, { f0: 1300, f1: 500, q: 1.6, at: 0.17, vol: 0.2, attack: 0.004, decay: 0.07 });
  },
  toadHurt: (c: Ctx) => {
    for (let i = 0; i < 5; i++) tone(c, { type: 'sawtooth', f0: 230 - i * 14, f1: 170, at: i * 0.02, vol: 0.07, attack: 0.003, decay: 0.018 });
    hiss(c, { f0: 1500, f1: 500, q: 2, vol: 0.24, attack: 0.004, decay: 0.09 });
  },
  toadDie: (c: Ctx) => {
    for (let i = 0; i < 14; i++) tone(c, { type: 'sawtooth', f0: 170 - i * 7, f1: 110 - i * 4, at: i * (0.022 + i * 0.0016), vol: 0.07, attack: 0.003, decay: 0.02 });
    hiss(c, { type: 'lowpass', f0: 500, f1: 180, at: 0.45, vol: 0.34, attack: 0.01, decay: 0.14 });
  },
  tongueSnap: (c: Ctx) => {
    hiss(c, { f0: 700, f1: 2600, q: 1.4, vol: 0.22, attack: 0.03, decay: 0.05 });
    hiss(c, { f0: 1900, f1: 500, q: 1.8, at: 0.12, vol: 0.4, attack: 0.002, decay: 0.05 });
    tone(c, { type: 'sine', f0: 240, f1: 90, at: 0.12, vol: 0.2, attack: 0.003, decay: 0.07 });
  },
  /** Irrlichter: Flackern und Fauchen einer kleinen Flamme, ohne Ton */
  wispFlicker: (c: Ctx) => {
    for (let i = 0; i < 4; i++) hiss(c, { f0: 700 + c.r() * 500, q: 1.1, at: i * 0.075 + c.r() * 0.03, vol: 0.1, attack: 0.02, decay: 0.04 });
  },
  wispStrike: (c: Ctx) => {
    hiss(c, { f0: 600, f1: 2200, q: 1, vol: 0.28, attack: 0.05, decay: 0.12 });
  },
  wispHurt: (c: Ctx) => {
    hiss(c, { f0: 2800, f1: 1100, q: 1.6, vol: 0.26, attack: 0.004, decay: 0.12 });
  },
  wispOut: (c: Ctx) => {
    hiss(c, { f0: 3200, f1: 500, q: 1.2, vol: 0.3, attack: 0.01, decay: 0.32 });
    hiss(c, { type: 'lowpass', f0: 400, vol: 0.22, attack: 0.005, decay: 0.08 });
  },
  /** Schlammschlucker holt gurgelnd Luft und klatscht auf */
  gulpInflate: (c: Ctx) => {
    hiss(c, { type: 'lowpass', f0: 260, f1: 1100, vol: 0.34, attack: 0.9, decay: 0.35 });
    for (let i = 0; i < 20; i++) tone(c, { type: 'sawtooth', f0: 62 + i * 3.4, f1: 58 + i * 3.4, at: i * 0.062, vol: 0.04 + i * 0.004, attack: 0.006, decay: 0.035 });
  },
  gulpSlam: (c: Ctx) => {
    tone(c, { type: 'sine', f0: 110, f1: 34, vol: 0.55, attack: 0.004, decay: 0.32 });
    hiss(c, { type: 'lowpass', f0: 900, f1: 220, vol: 0.6, attack: 0.004, decay: 0.24 });
    for (let i = 0; i < 6; i++) hiss(c, { f0: 1100 + c.r() * 900, f1: 500, q: 2, at: 0.12 + i * 0.05 + c.r() * 0.02, vol: 0.16, attack: 0.004, decay: 0.05 });
  },
  mudSplat: (c: Ctx) => {
    hiss(c, { type: 'lowpass', f0: 900, f1: 260, vol: 0.42, attack: 0.003, decay: 0.1 });
    hiss(c, { f0: 1500, f1: 600, q: 2, at: 0.04, vol: 0.2, attack: 0.004, decay: 0.07 });
  },
  moorSplash: (c: Ctx) => {
    tone(c, { type: 'sine', f0: 170, f1: 60, vol: 0.28, attack: 0.004, decay: 0.16 });
    hiss(c, { f0: 1000, f1: 400, q: 0.9, vol: 0.42, attack: 0.01, decay: 0.3 });
    for (let i = 0; i < 5; i++) tone(c, { type: 'sine', f0: 300 + c.r() * 260, f1: 620 + c.r() * 200, at: 0.28 + i * 0.08, vol: 0.05, attack: 0.008, decay: 0.035 });
  },
  // ---- Klapperschlucht: trockene Knochen, Echsen, Wind; alles Geräusch, kein Ton
  /** ein paar Knochen schlagen aneinander */
  boneRattle: (c: Ctx) => {
    for (let i = 0; i < 4; i++) hiss(c, { f0: 1500 + c.r() * 900, q: 5, at: i * 0.045 + c.r() * 0.015, vol: 0.3, attack: 0.001, decay: 0.02 });
  },
  boneHurt: (c: Ctx) => {
    hiss(c, { f0: 1100, f1: 700, q: 3, vol: 0.5, attack: 0.002, decay: 0.045 });
    for (let i = 0; i < 3; i++) hiss(c, { f0: 1900 + c.r() * 700, q: 6, at: 0.05 + i * 0.035, vol: 0.24, attack: 0.001, decay: 0.018 });
  },
  /** fällt klappernd in sich zusammen, erst dicht, dann einzeln */
  boneDie: (c: Ctx) => {
    for (let i = 0; i < 13; i++) hiss(c, { f0: 2100 - i * 85 + c.r() * 400, q: 4.5, at: i * (0.026 + i * 0.0022), vol: 0.4 - i * 0.018, attack: 0.001, decay: 0.026 });
    hiss(c, { type: 'lowpass', f0: 500, f1: 240, at: 0.12, vol: 0.3, attack: 0.01, decay: 0.12 });
  },
  /** Windspiel aus Knochen: unruhiges Klappern, das immer schneller wird */
  boneChime: (c: Ctx) => {
    let at = 0;
    for (let i = 0; i < 22; i++) {
      hiss(c, { f0: 1300 + c.r() * 1500, q: 6, at, vol: 0.2 + i * 0.013, attack: 0.001, decay: 0.026 });
      at += 0.13 - i * 0.0042 + c.r() * 0.03;
    }
    hiss(c, { type: 'lowpass', f0: 300, f1: 700, vol: 0.2, attack: 1.1, decay: 0.5 });
  },
  /** Böe: schwillt an, rauscht durch die Schlucht, fällt ab */
  galeBlow: (c: Ctx) => {
    hiss(c, { type: 'lowpass', f0: 420, f1: 1100, vol: 0.62, attack: 0.28, decay: 0.9 });
    hiss(c, { f0: 700, f1: 1500, q: 1.3, at: 0.06, vol: 0.3, attack: 0.3, decay: 0.6 });
  },
  sandSweep: (c: Ctx) => {
    hiss(c, { f0: 500, f1: 1700, q: 0.9, vol: 0.42, attack: 0.07, decay: 0.14 });
    for (let i = 0; i < 5; i++) hiss(c, { f0: 2400 + c.r() * 900, q: 4, at: 0.13 + i * 0.03, vol: 0.13, attack: 0.001, decay: 0.02 });
  },
  lizardStep: (c: Ctx) => {
    for (const at of [0, 0.09]) hiss(c, { f0: 1500 + c.r() * 500, q: 2.5, at, vol: 0.16, attack: 0.002, decay: 0.022 });
  },
  lizardHiss: (c: Ctx) => {
    hiss(c, { f0: 3600, f1: 2500, q: 1, vol: 0.26, attack: 0.05, decay: 0.2 });
    hiss(c, { type: 'lowpass', f0: 420, f1: 250, vol: 0.2, attack: 0.03, decay: 0.14 });
  },
  lizardHurt: (c: Ctx) => {
    hiss(c, { type: 'lowpass', f0: 800, f1: 350, vol: 0.4, attack: 0.002, decay: 0.06 });
    hiss(c, { f0: 3200, f1: 1800, q: 1.3, at: 0.02, vol: 0.24, attack: 0.01, decay: 0.12 });
  },
  lizardDie: (c: Ctx) => {
    hiss(c, { f0: 3400, f1: 900, q: 1.1, vol: 0.28, attack: 0.03, decay: 0.42 });
    for (let i = 0; i < 4; i++) hiss(c, { type: 'lowpass', f0: 620 - i * 60, at: 0.28 + i * 0.07, vol: 0.32, attack: 0.002, decay: 0.05 });
  },
  /** Ameisen: trockenes Zangenklicken und Zirpen */
  antClick: (c: Ctx) => {
    for (const at of [0, 0.055, 0.13]) hiss(c, { f0: 3400, q: 6, at, vol: 0.2, attack: 0.001, decay: 0.018 });
  },
  antHurt: (c: Ctx) => {
    for (let i = 0; i < 5; i++) hiss(c, { f0: 2500 + i * 160, q: 8, at: i * 0.022, vol: 0.17, attack: 0.002, decay: 0.016 });
  },
  antDie: (c: Ctx) => {
    for (let i = 0; i < 9; i++) hiss(c, { f0: 2800 - i * 190, q: 7, at: i * 0.035, vol: 0.17, attack: 0.002, decay: 0.02 });
    hiss(c, { type: 'lowpass', f0: 700, at: 0.33, vol: 0.2, attack: 0.004, decay: 0.07 });
  },
  eagleHurt: (c: Ctx) => {
    for (const at of [0, 0.1]) tone(c, { type: 'triangle', f0: 2300, f1: 1700, at, vol: 0.11, attack: 0.008, decay: 0.08 });
  },
  eagleDie: (c: Ctx) => {
    tone(c, { type: 'triangle', f0: 2300, f1: 700, vol: 0.12, attack: 0.02, decay: 0.55 });
    for (let i = 0; i < 3; i++) hiss(c, { type: 'lowpass', f0: 420, at: 0.15 + i * 0.12, vol: 0.2, attack: 0.02, decay: 0.06 });
  },
  /** ein einzelner, weicher Schlag großer Schwingen */
  eagleWing: (c: Ctx) => {
    hiss(c, { type: 'lowpass', f0: 520, f1: 240, vol: 0.26, attack: 0.05, decay: 0.12 });
  },

  // ---- Käfer
  kaeferWalk: (c: Ctx) => {
    for (let i = 0; i < 3; i++) hiss(c, { f0: 3200 + c.r() * 1200, q: 8, at: i * 0.05 + c.r() * 0.01, vol: 0.495, attack: 0.002, decay: 0.015 });
  },
  kaeferDie: (c: Ctx) => {
    for (let i = 0; i < 2; i++) hiss(c, { f0: 1300 - i * 300, q: 5, at: i * 0.12, vol: 0.875, decay: 0.05 }); // kippt auf den Rücken
    for (let i = 0; i < 5; i++) hiss(c, { f0: 3400, q: 8, at: 0.3 + i * 0.07, vol: 0.21, decay: 0.015 }); // strampelt
  },
  kaeferDig: (c: Ctx) => {
    for (let i = 0; i < 9; i++) hiss(c, { type: 'lowpass', f0: 500 + c.r() * 700, at: i * 0.08 + c.r() * 0.04, vol: 0.264 + c.r() * 0.08, attack: 0.005, decay: 0.05 });
  },
  kaeferCurl: (c: Ctx) => {
    hiss(c, { f0: 1700, q: 6, vol: 0.84, decay: 0.03 });
    hiss(c, { f0: 1300, q: 6, at: 0.07, vol: 0.96, decay: 0.04 });
  },
  ballRoll: (c: Ctx) => {
    const g = c.ac.createGain();
    g.gain.value = 1;
    const lfo = c.ac.createOscillator();
    lfo.frequency.value = 9;
    const depth = c.ac.createGain();
    depth.gain.value = 0.5;
    lfo.connect(depth).connect(g.gain);
    lfo.start(c.t);
    lfo.stop(c.t + 0.75);
    g.connect(c.out);
    hiss(c, { f0: 700, f1: 450, q: 0.7, vol: 0.6, attack: 0.08, decay: 0.6, dest: g });
    // kleine Steinchen knacken unter dem Ballen
    for (let i = 0; i < 7; i++) hiss(c, { f0: 2500 + c.r() * 2000, q: 4, at: 0.05 + i * 0.09 + c.r() * 0.03, vol: 0.12, decay: 0.012 });
  },

  // ---- Figur: vorerst keine Geräusche (kommen später); Schritte gibt es bewusst nie
  // ---- Oberfläche
  click: (c: Ctx) => tone(c, { type: 'triangle', f0: 1200, f1: 900, vol: 0.06, decay: 0.03 }),
  open: (c: Ctx) => {
    tone(c, { type: 'triangle', f0: 520, vol: 0.07, decay: 0.08 });
    tone(c, { type: 'triangle', f0: 780, at: 0.06, vol: 0.07, decay: 0.1 });
  },
  close: (c: Ctx) => {
    tone(c, { type: 'triangle', f0: 780, vol: 0.06, decay: 0.08 });
    tone(c, { type: 'triangle', f0: 520, at: 0.06, vol: 0.06, decay: 0.1 });
  },
  error: (c: Ctx) => tone(c, { type: 'square', f0: 160, vol: 0.06, decay: 0.15 }),
};

/** Wie stark die Tonhöhe je Wiedergabe schwankt (± Anteil). */
const JITTER: Partial<Record<SfxName, number>> = { click: 0.01, open: 0, close: 0, error: 0 };

/**
 * Klangkette am Ausgang: Tiefstes Wummern weg, Präsenz und Höhen angehoben, ein Kompressor macht
 * alles knackiger und gleichmäßiger laut.
 */
function brighten(ac: BaseAudioContext, dest: AudioNode): AudioNode {
  const hp = ac.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 70;
  const mid = ac.createBiquadFilter();
  mid.type = 'peaking';
  mid.frequency.value = 1600;
  mid.Q.value = 0.8;
  mid.gain.value = 3;
  const hi = ac.createBiquadFilter();
  hi.type = 'highshelf';
  hi.frequency.value = 2800;
  hi.gain.value = 7;
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 4;
  comp.attack.value = 0.003;
  comp.release.value = 0.12;
  comp.knee.value = 6;
  hp.connect(mid).connect(hi).connect(comp).connect(dest);
  return hp;
}

/** Ausgang der Kampfgeräusche: nichts anheben, nur Spitzen fangen, wenn viele Treffer zusammenfallen. */
function limiter(ac: BaseAudioContext, dest: AudioNode): AudioNode {
  const g = ac.createGain();
  g.gain.value = 0.7;
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -6;
  comp.ratio.value = 12;
  comp.attack.value = 0.002;
  comp.release.value = 0.08;
  g.connect(comp).connect(dest);
  return g;
}

export class Sfx {
  private ac: AudioContext | null = null;
  private master: GainNode | null = null;
  private combat: GainNode | null = null;
  private readonly waves = new Map<string, AudioBuffer>();
  private lastVariant = 0;
  volume = 0.8;

  /** Gemeinsamen Audio-Ausgang nutzen (Spiel: ein Regler für Geräusche und Umgebung). */
  useContext(ac: AudioContext, dest: AudioNode): void {
    this.ac = ac;
    this.master = ac.createGain();
    this.master.connect(brighten(ac, dest));
    this.combat = ac.createGain();
    this.combat.connect(limiter(ac, dest));
  }

  /** Welle eines Kampfgeräuschs: beim ersten Mal berechnet, dann gemerkt; nie zweimal dieselbe Fassung. */
  private wave(ac: AudioContext, name: CombatName): AudioBuffer {
    this.lastVariant = (this.lastVariant + 1 + Math.floor(Math.random() * (VARIANTS - 1))) % VARIANTS;
    const key = `${name}|${this.lastVariant}`;
    let b = this.waves.get(key);
    if (!b) {
      const d = renderCombat(name, this.lastVariant);
      b = ac.createBuffer(1, d.length, RATE);
      b.getChannelData(0).set(d);
      this.waves.set(key, b);
    }
    return b;
  }

  private ensure(): { ac: AudioContext; master: GainNode; combat: GainNode } {
    if (!this.ac) {
      const ac = new AudioContext();
      this.useContext(ac, ac.destination);
    }
    const ac = this.ac!;
    if (ac.state === 'suspended') void ac.resume();
    this.master!.gain.value = this.combat!.gain.value = this.volume;
    return { ac, master: this.master!, combat: this.combat! };
  }

  /** Spielt ein Geräusch. `vol` 0–1 (z. B. nach Entfernung), `pan` −1 (links) bis 1 (rechts). */
  play(name: SfxName, o: { vol?: number; pan?: number; delay?: number } = {}): void {
    const { ac, master, combat } = this.ensure();
    const g = ac.createGain();
    g.gain.value = o.vol ?? 1;
    let out: AudioNode = g;
    if (o.pan) {
      const p = ac.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, o.pan));
      g.connect(p);
      out = p;
    }
    if (isCombat(name)) {
      out.connect(combat);
      const s = ac.createBufferSource();
      s.buffer = this.wave(ac, name);
      s.playbackRate.value = 0.95 + Math.random() * 0.1;
      s.connect(g);
      s.start(ac.currentTime + 0.01 + (o.delay ?? 0));
      return;
    }
    out.connect(master);
    const j = JITTER[name] ?? 0.06;
    RECIPES[name]({ ac, out: g, t: ac.currentTime + 0.01 + (o.delay ?? 0), r: Math.random, p: 1 + (Math.random() * 2 - 1) * j });
  }
}

export const SFX_NAMES = [...COMBAT_NAMES, ...(Object.keys(RECIPES) as RecipeName[])];

/** Rendert ein Geräusch ohne Ausgabe (zum Prüfen: Lautstärke, Länge). */
export async function renderSfx(name: SfxName, seconds = 2): Promise<Float32Array> {
  if (isCombat(name)) return renderCombat(name);
  const ac = new OfflineAudioContext(1, Math.round(44100 * seconds), 44100);
  RECIPES[name]({ ac, out: brighten(ac, ac.destination), t: 0.01, r: Math.random, p: 1 });
  const buf = await ac.startRendering();
  return buf.getChannelData(0);
}
