// Geräusche, im Browser erzeugt (Web Audio): Schwingungen, Rauschen und Filter statt Dateien.
// Jedes Geräusch ist ein Rezept; bei jedem Abspielen variieren Tonhöhe und Länge ein wenig, damit
// auch der hundertste Schlag nicht gleich klingt.

export type SfxName = keyof typeof RECIPES;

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

// ---------------------------------------------------------------- Waffen: Schwung und Treffer

/** Luftzug eines Schlags: Rauschen, dessen Filter nach oben oder unten wandert. */
const swish = (c: Ctx, f0: number, f1: number, dur: number, vol: number): void => hiss(c, { f0, f1, q: 1.6, vol, attack: dur * 0.45, decay: dur * 0.55 });
/** Dumpfer Aufprall: tiefer Ton, der absackt, plus etwas tiefes Rauschen. */
const thud = (c: Ctx, f: number, vol: number, at = 0): void => {
  tone(c, { f0: f * 1.6, f1: f * 0.6, at, vol, decay: 0.16 });
  hiss(c, { type: 'lowpass', f0: 900, f1: 200, at, vol: vol * 0.7, decay: 0.09 });
};

const RECIPES = {
  // ---- Waffen: Schwung (verfehlt nur das)
  swingDagger: (c: Ctx) => swish(c, 2600, 5200, 0.13, 0.35),
  swingSword: (c: Ctx) => swish(c, 1200, 4600, 0.24, 0.4),
  swingClub: (c: Ctx) => swish(c, 500, 1500, 0.26, 0.45),
  swingMace: (c: Ctx) => swish(c, 380, 1200, 0.32, 0.5),
  swingAxe: (c: Ctx) => swish(c, 600, 2200, 0.28, 0.45),
  swingFist: (c: Ctx) => swish(c, 900, 2000, 0.11, 0.25),
  // ---- Waffen: Treffer
  hitDagger: (c: Ctx) => {
    hiss(c, { type: 'highpass', f0: 3000, vol: 0.25, decay: 0.04 });
    ring(c, 2300, [[1, 0.12, 0.12], [1.52, 0.07, 0.08], [2.4, 0.05, 0.05]], 0.005);
    thud(c, 180, 0.25);
  },
  hitSword: (c: Ctx) => {
    hiss(c, { type: 'highpass', f0: 2200, vol: 0.3, decay: 0.07 });
    ring(c, 1150, [[1, 0.14, 0.45], [1.58, 0.09, 0.32], [2.31, 0.06, 0.22], [3.12, 0.04, 0.15]], 0.004);
    thud(c, 150, 0.3);
  },
  hitClub: (c: Ctx) => {
    thud(c, 110, 0.6);
    hiss(c, { f0: 700, q: 3, vol: 0.25, decay: 0.06 }); // Holz knockt
    tone(c, { type: 'triangle', f0: 340, f1: 260, vol: 0.12, decay: 0.07 });
  },
  hitMace: (c: Ctx) => {
    thud(c, 80, 0.7);
    ring(c, 420, [[1, 0.14, 0.3], [1.49, 0.1, 0.22], [2.17, 0.07, 0.16]], 0.003);
    hiss(c, { type: 'lowpass', f0: 1800, vol: 0.25, decay: 0.08 });
  },
  hitAxe: (c: Ctx) => {
    hiss(c, { f0: 1400, f1: 600, q: 2.5, vol: 0.45, decay: 0.09 }); // Hacken
    thud(c, 120, 0.5, 0.01);
    hiss(c, { f0: 3200, q: 6, at: 0.03, vol: 0.12, decay: 0.05 }); // Splittern
  },
  hitFist: (c: Ctx) => thud(c, 140, 0.45),
  /** kritischer Treffer: krachender Einschlag obendrauf – tiefer Bums, berstendes Knacken, Nachknirschen */
  crit: (c: Ctx) => {
    tone(c, { f0: 95, f1: 38, vol: 0.341, attack: 0.003, decay: 0.28 }); // Bums
    hiss(c, { type: 'lowpass', f0: 3500, f1: 400, vol: 0.31, attack: 0.002, decay: 0.16 }); // Krach
    hiss(c, { f0: 2400, q: 1.2, vol: 0.217, decay: 0.05 }); // Knacken
    hiss(c, { f0: 1600, q: 1.5, at: 0.035, vol: 0.174, decay: 0.06 });
    for (let i = 0; i < 4; i++) hiss(c, { f0: 900 + c.r() * 1500, q: 3, at: 0.07 + i * 0.03 + c.r() * 0.015, vol: 0.074, decay: 0.03 }); // Nachknirschen
  },
  miss: (c: Ctx) => swish(c, 1800, 900, 0.18, 0.18),

  // ---- Glibber
  glibberHop: (c: Ctx) => {
    tone(c, { f0: 260, f1: 520, vol: 0.18, attack: 0.02, decay: 0.08 }); // Absprung
    tone(c, { f0: 320, f1: 150, at: 0.16, vol: 0.2, decay: 0.12 }); // Landung
    hiss(c, { type: 'lowpass', f0: 600, f1: 250, at: 0.16, vol: 0.12, decay: 0.08 });
  },
  glibberHurt: (c: Ctx) => {
    tone(c, { f0: 480, f1: 260, vol: 0.22, decay: 0.14 });
    hiss(c, { f0: 1600, f1: 500, q: 4, vol: 0.18, decay: 0.12 }); // Glitsch
  },
  glibberDie: (c: Ctx) => {
    for (let i = 0; i < 4; i++) tone(c, { f0: 380 - i * 60, f1: 200 - i * 30, at: i * 0.11, vol: 0.18 - i * 0.03, decay: 0.12 });
    hiss(c, { type: 'lowpass', f0: 500, f1: 120, vol: 0.15, attack: 0.05, decay: 0.45 });
  },
  glibberEmerge: (c: Ctx) => {
    hiss(c, { type: 'lowpass', f0: 150, f1: 600, vol: 0.14, attack: 0.3, decay: 0.3 });
    tone(c, { f0: 160, f1: 380, at: 0.45, vol: 0.14, decay: 0.14 });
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
      hiss(c, { type: 'lowpass', f0: 420, f1: 180, at, vol: 0.3 * k, attack: 0.01, decay: 0.12 });
    }
  },
  falterFlutter: (c: Ctx) => {
    for (let i = 0; i < 6; i++) hiss(c, { type: 'lowpass', f0: 900, at: i * 0.055, vol: 0.24, attack: 0.008, decay: 0.03 });
  },

  // ---- Käfer
  kaeferWalk: (c: Ctx) => {
    for (let i = 0; i < 3; i++) hiss(c, { f0: 3200 + c.r() * 1200, q: 8, at: i * 0.05 + c.r() * 0.01, vol: 0.495, attack: 0.002, decay: 0.015 });
  },
  kaeferHurt: (c: Ctx) => {
    hiss(c, { f0: 1500, q: 5, vol: 0.9, decay: 0.04 }); // Panzer klackt
    tone(c, { type: 'square', f0: 620, f1: 480, vol: 0.15, decay: 0.05 });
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
    hiss(c, { type: 'lowpass', f0: 300, f1: 180, vol: 0.875, attack: 0.08, decay: 0.6, dest: g });
  },

  // ---- Figur
  stepGrass: (c: Ctx) => hiss(c, { type: 'highpass', f0: 1800, vol: 0.06, attack: 0.008, decay: 0.07 }),
  stepDirt: (c: Ctx) => hiss(c, { type: 'lowpass', f0: 700, vol: 0.36, attack: 0.005, decay: 0.06 }),
  stepStone: (c: Ctx) => {
    hiss(c, { f0: 2200, q: 3, vol: 0.126, decay: 0.03 });
    tone(c, { f0: 180, f1: 120, vol: 0.084, decay: 0.04 });
  },
  stepWood: (c: Ctx) => {
    tone(c, { type: 'triangle', f0: 210, f1: 160, vol: 0.12, decay: 0.08 });
    hiss(c, { f0: 900, q: 4, vol: 0.06, decay: 0.04 });
  },
  playerHurt: (c: Ctx) => {
    thud(c, 120, 0.35);
    tone(c, { type: 'square', f0: 220, f1: 140, vol: 0.06, decay: 0.12 });
  },
  levelUp: (c: Ctx) => {
    [523, 659, 784, 1047].forEach((f, i) => tone(c, { type: 'triangle', f0: f, at: i * 0.09, vol: 0.14, decay: 0.3 }));
    [1319, 1568].forEach((f, i) => tone(c, { f0: f, at: 0.4 + i * 0.05, vol: 0.08, decay: 0.5 }));
  },
  heal: (c: Ctx) => {
    tone(c, { f0: 300, f1: 180, vol: 0.12, decay: 0.08 }); // Schluck
    [880, 1175, 1480].forEach((f, i) => tone(c, { type: 'triangle', f0: f, at: 0.12 + i * 0.06, vol: 0.07, decay: 0.25 }));
  },
  pickup: (c: Ctx) => tone(c, { type: 'triangle', f0: 600, f1: 1100, vol: 0.14, decay: 0.08 }),
  equip: (c: Ctx) => {
    hiss(c, { f0: 2600, q: 4, vol: 0.12, decay: 0.05 });
    ring(c, 900, [[1, 0.06, 0.15], [1.5, 0.04, 0.1]], 0.01);
  },
  coins: (c: Ctx) => {
    for (let i = 0; i < 4; i++) ring(c, 2400 + c.r() * 900, [[1, 0.05, 0.12], [1.47, 0.03, 0.08]], i * 0.05 + c.r() * 0.02);
  },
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
const JITTER: Partial<Record<SfxName, number>> = { levelUp: 0, heal: 0.01, click: 0.01, open: 0, close: 0, error: 0 };

export class Sfx {
  private ac: AudioContext | null = null;
  private master: GainNode | null = null;
  volume = 0.8;

  private ensure(): { ac: AudioContext; master: GainNode } {
    if (!this.ac) {
      this.ac = new AudioContext();
      this.master = this.ac.createGain();
      this.master.connect(this.ac.destination);
    }
    if (this.ac.state === 'suspended') void this.ac.resume();
    this.master!.gain.value = this.volume;
    return { ac: this.ac, master: this.master! };
  }

  /** Spielt ein Geräusch. `vol` 0–1 (z. B. nach Entfernung), `pan` −1 (links) bis 1 (rechts). */
  play(name: SfxName, o: { vol?: number; pan?: number; delay?: number } = {}): void {
    const { ac, master } = this.ensure();
    const g = ac.createGain();
    g.gain.value = o.vol ?? 1;
    let out: AudioNode = g;
    if (o.pan) {
      const p = ac.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, o.pan));
      g.connect(p);
      out = p;
    }
    out.connect(master);
    const j = JITTER[name] ?? 0.06;
    RECIPES[name]({ ac, out: g, t: ac.currentTime + 0.01 + (o.delay ?? 0), r: Math.random, p: 1 + (Math.random() * 2 - 1) * j });
  }
}

export const SFX_NAMES = Object.keys(RECIPES) as SfxName[];

/** Rendert ein Geräusch ohne Ausgabe (zum Prüfen: Lautstärke, Länge). */
export async function renderSfx(name: SfxName, seconds = 2): Promise<Float32Array> {
  const ac = new OfflineAudioContext(1, Math.round(44100 * seconds), 44100);
  RECIPES[name]({ ac, out: ac.destination, t: 0.01, r: Math.random, p: 1 });
  const buf = await ac.startRendering();
  return buf.getChannelData(0);
}
