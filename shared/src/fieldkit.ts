// Bausteine für die Felder draußen (Wald, Hochland, Gebirge): Wege, Ellipsen, umgestürzte Stämme,
// Bäume, ein dichter Saum am Kartenrand, Übergänge an den Rändern und steile Hänge. Alles bleibt
// deterministisch, damit Server und Client dieselbe Karte erzeugen.

import type { Arrival } from './links.js';
import { Ground, type MapData, type TreeObject, idx, inBounds } from './map.js';
import { fbm, hash2 } from './rng.js';

export type P = [number, number];
export interface Ellipse { x: number; y: number; rx: number; ry: number }

/** Abstand eines Punkts zu einer Polylinie. */
export function distTo(x: number, y: number, pts: P[]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, ay + dy * t - y));
  }
  return best;
}

/** < 1 innerhalb der Ellipse. */
export const ell = (x: number, y: number, e: Ellipse): number => ((x - e.x) / e.rx) ** 2 + ((y - e.y) / e.ry) ** 2;

/** Leere Karte: Boden, Höhen und Listen; der Aufrufer füllt sie. */
export function emptyField(id: string, name: string, W: number, H: number, spawn: { x: number; y: number }, ground: Ground): MapData {
  return {
    id,
    name,
    width: W,
    height: H,
    heights: new Float32Array((W + 1) * (H + 1)),
    ground: new Uint8Array(W * H).fill(ground),
    walkable: new Uint8Array(W * H).fill(1),
    trees: [],
    decorations: [],
    playerSpawn: { x: spawn.x, y: spawn.y },
    dummySpawns: [],
    waterLevel: -0.35,
    structures: [],
    exits: [],
    npcs: [],
    monsters: true,
    outside: { ground, zones: [] },
  };
}

export const block = (m: MapData, x: number, y: number): void => {
  if (inBounds(m, x, y)) m.walkable[idx(m, x, y)] = 0;
};
export const free = (m: MapData, x: number, y: number): boolean => inBounds(m, x, y) && m.walkable[idx(m, x, y)] === 1;
export const groundOf = (m: MapData, x: number, y: number): number => m.ground[idx(m, x, y)];
/** Weg, Steg oder Pflaster: dort steht nie ein Baum oder Stein */
export const isWay = (g: number): boolean => g === Ground.Path || g === Ground.Wood || g === Ground.Cobble || g === Ground.Plaza || g === Ground.Stone;

/** Rechteck sperren (Zellen, einschließlich). */
export function blockRect(m: MapData, x0: number, y0: number, x1: number, y1: number): void {
  for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) block(m, x, y);
}

/** Umgestürzter Stamm von a nach b (sperrt die Zellen darunter). */
export function logLine(m: MapData, a: P, b: P, scale: number): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), rot = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const steps = Math.max(1, Math.ceil(len / 1.6));
  for (let k = 0; k <= steps; k++) {
    const x = a[0] + ((b[0] - a[0]) * k) / steps, y = a[1] + ((b[1] - a[1]) * k) / steps;
    m.decorations.push({ x, y, kind: 'log', scale, rot: -rot });
    block(m, Math.floor(x), Math.floor(y));
  }
}

/** Ein Baum mitten in einer Zelle (leicht versetzt); sperrt die Zelle. */
export function plantTree(m: MapData, x: number, y: number, seed: number, variant: number, scale = 0.85 + hash2(x, y, seed + 404) * 0.55): void {
  const t: TreeObject = {
    x: x + 0.5 + (hash2(x, y, seed + 402) - 0.5) * 0.5,
    y: y + 0.5 + (hash2(x, y, seed + 403) - 0.5) * 0.5,
    scale,
    variant,
    rot: hash2(x, y, seed + 406) * 6.28,
  };
  m.trees.push(t);
  block(m, x, y);
}

/**
 * Bäume über die Karte: `chance` gibt je Zelle die Wahrscheinlichkeit (0 = nie), `variant` die Art.
 * Nie zwei Bäume direkt nebeneinander, damit man zwischen ihnen durchkommt; nie auf Wegen.
 */
export function scatterTrees(m: MapData, seed: number, chance: (x: number, y: number, g: number) => number, variant: (x: number, y: number) => number): void {
  const W = m.width;
  for (let y = 1; y < m.height - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, g = m.ground[i];
    if (!m.walkable[i] || isWay(g) || g === Ground.Water) continue;
    if (hash2(x, y, seed + 400) >= chance(x, y, g)) continue;
    if (!m.walkable[i - 1] || !m.walkable[i - W]) continue;
    plantTree(m, x, y, seed, variant(x, y));
  }
}

/**
 * Dichter Saum am Kartenrand (zwei Zellen): Bäume oder Felsen; `open` lässt Durchgänge frei
 * (z. B. die Wege zu den Nachbarkarten).
 */
export function rim(m: MapData, seed: number, open: (x: number, y: number) => boolean, kind: (x: number, y: number) => 'tree' | 'rock' | 'sandrock' | number = () => 'tree'): void {
  const W = m.width, H = m.height;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const edge = Math.min(x, y, H - 1 - y, W - 1 - x);
    if (edge > 1 || open(x, y)) continue;
    const i = y * W + x;
    const k = kind(x, y);
    if (m.walkable[i] && !isWay(m.ground[i]) && m.ground[i] !== Ground.Water && (x + y) % 2 === 0) {
      if (k === 'rock') m.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'boulder', scale: 0.9 + hash2(x, y, seed + 410) * 0.6, rot: hash2(x, y, seed + 411) * 6.28 });
      else if (k === 'sandrock') m.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'sandrock', scale: 1.2 + hash2(x, y, seed + 410) * 0.9, rot: hash2(x, y, seed + 411) * 6.28 });
      else m.trees.push({ x: x + 0.5, y: y + 0.5, scale: 0.9 + hash2(x, y, seed + 407) * 0.4, variant: typeof k === 'number' ? k : hash2(x, y, seed + 408) > 0.6 ? 1 : 0, rot: hash2(x, y, seed + 409) * 6.28 });
    }
    m.walkable[i] = 0;
  }
}

/**
 * Übergang am Kartenrand: alle begehbaren Wegzellen der Randspalte/-zeile führen zur Nachbarkarte.
 * Gibt die Zeilen bzw. Spalten des Durchgangs zurück.
 */
export function edgeExit(m: MapData, side: 'n' | 'e' | 's' | 'w', to: string, at: Arrival): [number, number] {
  const W = m.width, H = m.height;
  const cells: number[] = [];
  const line = side === 'w' || side === 'e' ? H : W;
  for (let k = 0; k < line; k++) {
    const x = side === 'w' ? 0 : side === 'e' ? W - 1 : k, y = side === 'n' ? 0 : side === 's' ? H - 1 : k;
    if (m.walkable[y * W + x] && isWay(m.ground[y * W + x])) cells.push(k);
  }
  if (!cells.length) throw new Error(`${m.id}: kein Weg am Rand ${side}`);
  const a = Math.min(...cells), b = Math.max(...cells);
  if (side === 'w') m.exits.push({ x0: 0, y0: a, x1: 0, y1: b, to, tx: at.x, ty: at.y, dir: at.dir });
  if (side === 'e') m.exits.push({ x0: W - 1, y0: a, x1: W - 1, y1: b, to, tx: at.x, ty: at.y, dir: at.dir });
  if (side === 'n') m.exits.push({ x0: a, y0: 0, x1: b, y1: 0, to, tx: at.x, ty: at.y, dir: at.dir });
  if (side === 's') m.exits.push({ x0: a, y0: H - 1, x1: b, y1: H - 1, to, tx: at.x, ty: at.y, dir: at.dir });
  return [a, b];
}

/** Kulisse rund um die Karte: Bäume außerhalb (nur zum Ansehen). `skip` hält z. B. Wege frei. */
export function backdropTrees(m: MapData, seed: number, density: number, variant: (x: number, y: number) => number, skip: (x: number, y: number) => boolean = () => false): void {
  for (let y = -24; y < m.height + 24; y++) for (let x = -24; x < m.width + 24; x++) {
    if (x >= 0 && y >= 0 && x < m.width && y < m.height) continue;
    if (skip(x, y) || hash2(x + 500, y + 500, seed + 77) >= density) continue;
    m.trees.push({ x: x + 0.5, y: y + 0.5, scale: 0.8 + hash2(x, y, seed + 78) * 0.5, variant: variant(x, y), rot: hash2(x, y, seed + 79) * 6.28 });
  }
}

/** Zu steile Zellen sperren (größter Höhenunterschied zwischen den vier Ecken). */
export function blockSteep(m: MapData, max: number, ground?: Ground): void {
  const W = m.width, hw = W + 1;
  for (let y = 0; y < m.height; y++) for (let x = 0; x < W; x++) {
    const h = [m.heights[y * hw + x], m.heights[y * hw + x + 1], m.heights[(y + 1) * hw + x], m.heights[(y + 1) * hw + x + 1]];
    if (Math.max(...h) - Math.min(...h) <= max) continue;
    m.walkable[y * W + x] = 0;
    if (ground !== undefined && !isWay(m.ground[y * W + x])) m.ground[y * W + x] = ground;
  }
}

/** Sanftes Rauschen für Hügel, zum Rand hin flach. */
export function rolling(x: number, y: number, W: number, H: number, seed: number, amp: number): number {
  const border = Math.min(1, Math.min(x, y, W - x, H - y) / 5);
  return (fbm(x * 0.07, y * 0.07, seed, 3) - 0.5) * amp * border;
}

/** Glatte Stufe von 0 nach 1 zwischen a und b. */
export const smooth = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
