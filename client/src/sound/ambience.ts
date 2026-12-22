// Umgebungsgeräusche als Dauerschleife, im Browser erzeugt: Vögel im Wald, Plätschern am Bach,
// Wind. Jede Schicht lässt sich einzeln ein- und ausblenden (z. B. Bach nur in seiner Nähe).

export type AmbienceLayer = 'birds' | 'stream' | 'wind';

export class Ambience {
  private ac: AudioContext | null = null;
  private readonly gains = new Map<AmbienceLayer, GainNode>();
  private birdTimer: number | null = null;
  private dest: AudioNode | null = null;

  /** Gemeinsamen Audio-Ausgang nutzen. */
  useContext(ac: AudioContext, dest: AudioNode): void {
    this.ac = ac;
    this.dest = dest;
    this.build(ac);
  }

  private ensure(): AudioContext {
    if (!this.ac) {
      this.ac = new AudioContext();
      this.build(this.ac);
    }
    if (this.ac.state === 'suspended') void this.ac.resume();
    return this.ac;
  }

  private noise(ac: AudioContext): AudioBufferSourceNode {
    const b = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate);
    const d = b.getChannelData(0);
    // braunes Rauschen: weicher als weißes, gut für Wasser und Wind
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      last = (last + (Math.random() * 2 - 1) * 0.06) * 0.985;
      d[i] = last * 3;
    }
    const src = ac.createBufferSource();
    src.buffer = b;
    src.loop = true;
    return src;
  }

  private build(ac: AudioContext): void {
    for (const l of ['birds', 'stream', 'wind'] as AmbienceLayer[]) {
      const g = ac.createGain();
      g.gain.value = 0;
      g.connect(this.dest ?? ac.destination);
      this.gains.set(l, g);
    }
    // Bach: Rauschen durch einen wandernden Bandpass – plätschert ungleichmäßig
    const water = this.noise(ac);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 0.8;
    const lfo = ac.createOscillator();
    lfo.frequency.value = 0.7;
    const lfoDepth = ac.createGain();
    lfoDepth.gain.value = 350;
    lfo.connect(lfoDepth).connect(bp.frequency);
    const hi = this.noise(ac);
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    const hiG = ac.createGain();
    hiG.gain.value = 0.25;
    water.connect(bp).connect(this.gains.get('stream')!);
    hi.connect(hp).connect(hiG).connect(this.gains.get('stream')!);
    water.start();
    hi.start();
    lfo.start();
    // Wind: tiefes Rauschen, langsam an- und abschwellend
    const wind = this.noise(ac);
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const swell = ac.createGain();
    swell.gain.value = 0.6;
    const slow = ac.createOscillator();
    slow.frequency.value = 0.09;
    const slowDepth = ac.createGain();
    slowDepth.gain.value = 0.4;
    slow.connect(slowDepth).connect(swell.gain);
    wind.connect(lp).connect(swell).connect(this.gains.get('wind')!);
    wind.start();
    slow.start();
  }

  /** Einzelner Vogelruf: zwei, drei schnelle Pfiffe mit Tonhöhenbogen. */
  private chirp(): void {
    const ac = this.ac!;
    const dest = this.gains.get('birds')!;
    const t = ac.currentTime + 0.02;
    const base = 2200 + Math.random() * 1800, n = 2 + Math.floor(Math.random() * 3), pan = Math.random() * 1.6 - 0.8;
    const p = ac.createStereoPanner();
    p.pan.value = pan;
    p.connect(dest);
    for (let i = 0; i < n; i++) {
      const at = t + i * (0.08 + Math.random() * 0.05);
      const o = ac.createOscillator();
      o.frequency.setValueAtTime(base, at);
      o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.4), at + 0.03);
      o.frequency.exponentialRampToValueAtTime(base * 0.9, at + 0.07);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(0.06, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
      o.connect(g).connect(p);
      o.start(at);
      o.stop(at + 0.1);
    }
  }

  /** Schicht ein- oder ausblenden (0–1), sanft über eine halbe Sekunde. */
  set(layer: AmbienceLayer, level: number): void {
    const ac = this.ensure();
    const g = this.gains.get(layer)!;
    const target = layer === 'stream' ? level * 0.35 : layer === 'wind' ? level * 0.25 : level;
    g.gain.setTargetAtTime(target, ac.currentTime, 0.15);
    if (layer === 'birds') {
      if (level > 0 && this.birdTimer === null) {
        const loop = (): void => {
          this.chirp();
          this.birdTimer = window.setTimeout(loop, 900 + Math.random() * 3200);
        };
        loop();
      } else if (level === 0 && this.birdTimer !== null) {
        clearTimeout(this.birdTimer);
        this.birdTimer = null;
      }
    }
  }
}
