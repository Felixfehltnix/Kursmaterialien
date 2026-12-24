// Grafikstufen für schwächere Rechner (z. B. Onboard-Grafik): Auflösung, Schatten und Kantenglättung.
// Am meisten kosten auf solchen Rechnern die Pixelzahl (hohe Pixeldichte) und die weichen
// Echtzeitschatten; beides lässt sich hier im laufenden Spiel umstellen. Die Kantenglättung wird
// beim Start festgelegt (WebGL kann sie nachträglich nicht ändern).

import * as THREE from 'three';

export type Quality = 'auto' | 'hoch' | 'mittel' | 'niedrig';
export const QUALITY_LABEL: Record<Quality, string> = { auto: 'Automatisch', hoch: 'Hoch', mittel: 'Mittel', niedrig: 'Niedrig' };

const KEY = 'swift-tuttle:grafik';
/** Was die Automatik zuletzt gewählt hat (damit sie nicht bei jedem Start neu herantastet) */
const AUTO_KEY = 'swift-tuttle:grafik-auto';

interface Level { ratio: number; shadows: boolean; soft: boolean; shadowSize: number }
const LEVELS: Record<Exclude<Quality, 'auto'>, Level> = {
  hoch: { ratio: 2, shadows: true, soft: true, shadowSize: 2048 },
  mittel: { ratio: 1, shadows: true, soft: false, shadowSize: 1024 },
  // ein Viertel weniger Pixel als nötig: leicht weich, aber deutlich schneller
  niedrig: { ratio: 0.75, shadows: false, soft: false, shadowSize: 512 },
};
const ORDER: Exclude<Quality, 'auto'>[] = ['hoch', 'mittel', 'niedrig'];

export function storedQuality(): Quality {
  const q = localStorage.getItem(KEY);
  return q === 'hoch' || q === 'mittel' || q === 'niedrig' ? q : 'auto';
}

function autoLevel(): Exclude<Quality, 'auto'> {
  const q = localStorage.getItem(AUTO_KEY);
  return q === 'mittel' || q === 'niedrig' ? q : 'hoch';
}

/** Kantenglättung nur, wenn die Stufe beim Start „Hoch“ ist (oder die Automatik dort steht). */
export function wantAntialias(): boolean {
  const q = storedQuality();
  return (q === 'auto' ? autoLevel() : q) === 'hoch';
}

export class GraphicsQuality {
  private quality: Quality = storedQuality();
  private level: Exclude<Quality, 'auto'> = this.quality === 'auto' ? autoLevel() : this.quality;
  // Bildrate messen (für die Automatik und die Anzeige in den Optionen)
  private frames = 0;
  private since = 0;
  private slowSpans = 0;
  fps = 0;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly sun: () => THREE.DirectionalLight | null,
  ) {
    this.apply();
  }

  get setting(): Quality {
    return this.quality;
  }
  get active(): Exclude<Quality, 'auto'> {
    return this.level;
  }

  set(q: Quality): void {
    this.quality = q;
    localStorage.setItem(KEY, q);
    if (q !== 'auto') this.level = q;
    else this.level = autoLevel();
    this.slowSpans = 0;
    this.apply();
  }

  /** Nach dem Laden einer Karte oder Umschalten: Schatten der Sonne passend einstellen. */
  apply(): void {
    const L = LEVELS[this.level];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, L.ratio));
    const type = L.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    const changed = this.renderer.shadowMap.enabled !== L.shadows || this.renderer.shadowMap.type !== type;
    this.renderer.shadowMap.enabled = L.shadows;
    this.renderer.shadowMap.type = type;
    const sun = this.sun();
    if (sun) {
      sun.castShadow = L.shadows;
      if (sun.shadow.mapSize.x !== L.shadowSize) {
        sun.shadow.mapSize.set(L.shadowSize, L.shadowSize);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
    }
    // Schatten an/aus verändert die Shader: alle Materialien neu übersetzen lassen
    if (changed) {
      this.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material;
        if (Array.isArray(m)) m.forEach((x) => (x.needsUpdate = true));
        else if (m) m.needsUpdate = true;
      });
    }
  }

  /**
   * Jedes Bild aufrufen. Die Automatik schaltet eine Stufe herunter, wenn die Bildrate dreimal
   * hintereinander (je 2 s gemessen) unter 40 liegt, und merkt sich das für den nächsten Start.
   */
  tick(now: number): void {
    this.frames++;
    if (this.since === 0) this.since = now;
    const span = now - this.since;
    if (span < 2000) return;
    this.fps = Math.round((this.frames * 1000) / span);
    this.frames = 0;
    this.since = now;
    // im Hintergrund (Tab nicht sichtbar) zählt nichts
    if (document.hidden || this.quality !== 'auto') return;
    this.slowSpans = this.fps < 40 ? this.slowSpans + 1 : 0;
    const i = ORDER.indexOf(this.level);
    if (this.slowSpans >= 3 && i < ORDER.length - 1) {
      this.level = ORDER[i + 1];
      localStorage.setItem(AUTO_KEY, this.level);
      this.slowSpans = 0;
      this.apply();
    }
  }
}
