import { Terrain } from '../../shared/types.js';
import { MAX_RESOURCE } from './config.js';
import { fractalNoise } from './noise.js';
import { Rng } from './rng.js';

/**
 * Gitterkarte mit Gelände und Rohstoffen.
 * Rohstoffe hängen vom Gelände ab: Wald = Bäume, Wasser = Fische,
 * Fels = Steine, Gras = Beerensträucher.
 */
export class GameMap {
  readonly width: number;
  readonly height: number;
  readonly terrain: Uint8Array;
  readonly resources: Uint8Array;
  /** Wird von der Welt ausgelesen, um Deltas zu erzeugen. */
  readonly dirtyResources = new Set<number>();

  constructor(width: number, height: number, terrain?: Uint8Array, resources?: Uint8Array) {
    this.width = width;
    this.height = height;
    this.terrain = terrain ?? new Uint8Array(width * height);
    this.resources = resources ?? new Uint8Array(width * height);
  }

  idx(x: number, y: number): number {
    return y * this.width + x;
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  terrainAt(x: number, y: number): Terrain {
    return this.terrain[this.idx(x, y)] as Terrain;
  }

  passable(x: number, y: number): boolean {
    return this.inBounds(x, y) && this.terrain[this.idx(x, y)] !== Terrain.Water;
  }

  /** Bewegungskosten für die Wegfindung. */
  moveCost(x: number, y: number): number {
    const t = this.terrain[this.idx(x, y)];
    if (t === Terrain.Forest) return 1.5;
    if (t === Terrain.Rock) return 2;
    return 1;
  }

  resourceAt(x: number, y: number): number {
    return this.resources[this.idx(x, y)];
  }

  setResource(x: number, y: number, value: number): void {
    const i = this.idx(x, y);
    const v = Math.max(0, Math.min(255, value));
    if (this.resources[i] !== v) {
      this.resources[i] = v;
      this.dirtyResources.add(i);
    }
  }

  /** Nimmt bis zu `amount` Einheiten vom Feld, gibt die tatsächlich genommene Menge zurück. */
  take(x: number, y: number, amount: number): number {
    const have = this.resourceAt(x, y);
    const taken = Math.min(have, amount);
    if (taken > 0) this.setResource(x, y, have - taken);
    return taken;
  }

  /** Liegt Wasser direkt neben diesem Feld? */
  isShore(x: number, y: number): boolean {
    if (!this.passable(x, y)) return false;
    for (const [dx, dy] of NEIGHBORS4) {
      const nx = x + dx;
      const ny = y + dy;
      if (this.inBounds(nx, ny) && this.terrain[this.idx(nx, ny)] === Terrain.Water) return true;
    }
    return false;
  }

  /**
   * Lässt Rohstoffe langsam nachwachsen. Pro Aufruf wird nur eine zufällige
   * Stichprobe von Feldern geprüft, damit die Kosten konstant klein bleiben.
   */
  regrow(rng: Rng, samples: number): void {
    const n = this.width * this.height;
    for (let s = 0; s < samples; s++) {
      const i = Math.floor(rng.next() * n);
      const t = this.terrain[i];
      const r = this.resources[i];
      let max = 0;
      let p = 0;
      switch (t) {
        case Terrain.Forest:
          max = MAX_RESOURCE;
          p = 0.25;
          break;
        case Terrain.Water:
          max = MAX_RESOURCE;
          p = 0.35;
          break;
        case Terrain.Rock:
          max = MAX_RESOURCE;
          p = 0.05;
          break;
        case Terrain.Grass:
          // Sträucher tragen neue Beeren, volle Sträucher verdorren manchmal,
          // selten wächst ein neuer. Gleichgewicht bei wenigen Prozent der Grasfläche.
          if (r >= 4) {
            if (rng.chance(0.03)) {
              this.resources[i] = 0;
              this.dirtyResources.add(i);
            }
            continue;
          }
          max = r > 0 ? 4 : 1;
          p = r > 0 ? 0.3 : 0.0015;
          break;
        default:
          break;
      }
      if (r < max && rng.chance(p)) {
        this.resources[i] = r + 1;
        this.dirtyResources.add(i);
      }
    }
  }
}

export const NEIGHBORS4: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export const NEIGHBORS8: readonly [number, number][] = [
  ...NEIGHBORS4,
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** Wert, unter dem der Anteil `q` der Werte liegt. */
function quantile(values: Float32Array, q: number): number {
  const sorted = Float32Array.from(values).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
}

/** Erzeugt eine Karte reproduzierbar aus einem Seed. */
export function generateMap(seed: number, width: number, height: number): GameMap {
  const map = new GameMap(width, height);
  const rng = new Rng(seed ^ 0x5eed);
  const cx = width / 2;
  const cy = height / 2;
  const maxDist = Math.min(cx, cy);
  const n = width * height;
  const elevation = new Float32Array(n);
  const moisture = new Float32Array(n);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = x / 28;
      const ny = y / 28;
      const dx = (x - cx) / maxDist;
      const dy = (y - cy) / maxDist;
      const dist = Math.sqrt(dx * dx + dy * dy);
      // Höhe: Rauschen minus Abfall zum Rand hin -> Insel mit Küste und Buchten.
      const lake = fractalNoise(nx * 2 + 300, ny * 2 + 300, seed + 13, 3);
      elevation[y * width + x] =
        fractalNoise(nx, ny, seed, 5) - Math.pow(dist, 2.5) * 0.35 - Math.max(0, lake - 0.68) * 1.5;
      moisture[y * width + x] = fractalNoise(nx * 1.3 + 100, ny * 1.3 + 100, seed + 7, 4);
    }
  }

  // Schwellwerte über Anteile statt fester Werte -> jede Karte hat eine ähnliche Mischung.
  const waterLevel = quantile(elevation, 0.4);
  const sandLevel = quantile(elevation, 0.44);
  const rockLevel = quantile(elevation, 0.92);
  const forestLevel = quantile(moisture, 0.62);

  for (let i = 0; i < n; i++) {
    const e = elevation[i];
    let t: Terrain;
    if (e < waterLevel) t = Terrain.Water;
    else if (e < sandLevel) t = Terrain.Sand;
    else if (e > rockLevel) t = Terrain.Rock;
    else if (moisture[i] > forestLevel) t = Terrain.Forest;
    else t = Terrain.Grass;
    map.terrain[i] = t;
    switch (t) {
      case Terrain.Forest:
        map.resources[i] = rng.int(2, MAX_RESOURCE);
        break;
      case Terrain.Water:
        map.resources[i] = rng.int(1, MAX_RESOURCE);
        break;
      case Terrain.Rock:
        map.resources[i] = rng.int(3, MAX_RESOURCE);
        break;
      case Terrain.Grass:
        map.resources[i] = rng.chance(0.07) ? rng.int(1, 4) : 0;
        break;
      default:
        map.resources[i] = 0;
    }
  }
  return map;
}
