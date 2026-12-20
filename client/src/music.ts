// Hintergrundmusik: eine kleine Wiedergabeliste, die abwechselnd läuft. Die Stücke blenden am Ende
// selbst aus; dazwischen bleibt eine kurze Pause. Browser spielen Ton erst nach einer Eingabe ab,
// daher startet die Musik mit dem ersten Klick oder Tastendruck. Lautstärke und Stummschalten
// merkt sich der Browser.

const TRACKS = ['music/village-at-dawn.mp3', 'music/village-home.mp3'];
const STORE_KEY = 'swift-tuttle:musik';
/** Die Stücke sind laut gemischt; ein Drittel ist ein ruhiger Hintergrund. */
const DEFAULT_VOLUME = 0.35;
const GAP_MS = 2500;
const FADE_IN_MS = 2000;

interface Settings {
  volume: number;
  muted: boolean;
}

function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as Partial<Settings> | null;
    const v = Number(raw?.volume);
    return { volume: Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : DEFAULT_VOLUME, muted: raw?.muted === true };
  } catch {
    return { volume: DEFAULT_VOLUME, muted: false };
  }
}

export class Music {
  readonly audio = new Audio();
  private settings = load();
  private index = Math.floor(Math.random() * TRACKS.length);
  private started = false;
  private fadeFrom = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly base = import.meta.env.BASE_URL) {
    this.audio.preload = 'auto';
    this.audio.addEventListener('ended', () => {
      // nächstes Stück nach einer kurzen Pause
      this.timer = setTimeout(() => this.next(), GAP_MS);
    });
    const start = (): void => {
      if (this.started) return;
      this.started = true;
      window.removeEventListener('pointerdown', start, true);
      window.removeEventListener('keydown', start, true);
      this.play();
    };
    window.addEventListener('pointerdown', start, true);
    window.addEventListener('keydown', start, true);
  }

  get volume(): number {
    return this.settings.volume;
  }

  get muted(): boolean {
    return this.settings.muted;
  }

  setVolume(v: number): void {
    this.settings.volume = Math.max(0, Math.min(1, v));
    this.apply();
    this.save();
  }

  setMuted(m: boolean): void {
    this.settings.muted = m;
    this.save();
    if (m) this.audio.pause();
    else if (this.started) this.play();
  }

  private next(): void {
    this.index = (this.index + 1) % TRACKS.length;
    this.audio.src = '';
    this.play();
  }

  private play(): void {
    if (this.settings.muted) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const src = new URL(this.base + TRACKS[this.index], location.href).href;
    if (this.audio.src !== src) this.audio.src = src;
    this.fadeFrom = performance.now();
    this.apply();
    // ohne Datei (z. B. Einzelseite ohne Musik) einfach still bleiben
    this.audio.play().catch(() => {});
    const fade = (): void => {
      this.apply();
      if (performance.now() - this.fadeFrom < FADE_IN_MS) requestAnimationFrame(fade);
    };
    requestAnimationFrame(fade);
  }

  /** Lautstärke mit sanftem Einblenden zu Beginn. */
  private apply(): void {
    const k = Math.min(1, (performance.now() - this.fadeFrom) / FADE_IN_MS);
    this.audio.volume = this.settings.volume * k * k;
  }

  private save(): void {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(this.settings));
    } catch {
      // ohne Speicher gilt die Einstellung nur bis zum Neuladen
    }
  }
}
