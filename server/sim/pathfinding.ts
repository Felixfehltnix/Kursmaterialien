import { PATH_MAX_NODES } from './config.js';
import { GameMap } from './map.js';

/** Minimaler Binär-Heap für die offene Liste von A*. */
class MinHeap {
  private items: number[] = [];
  private prio: number[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: number, priority: number): void {
    this.items.push(item);
    this.prio.push(priority);
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.prio[p] <= this.prio[i]) break;
      this.swap(i, p);
      i = p;
    }
  }

  pop(): number {
    const top = this.items[0];
    const lastItem = this.items.pop()!;
    const lastPrio = this.prio.pop()!;
    if (this.items.length > 0) {
      this.items[0] = lastItem;
      this.prio[0] = lastPrio;
      let i = 0;
      const n = this.items.length;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < n && this.prio[l] < this.prio[m]) m = l;
        if (r < n && this.prio[r] < this.prio[m]) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }

  private swap(a: number, b: number): void {
    [this.items[a], this.items[b]] = [this.items[b], this.items[a]];
    [this.prio[a], this.prio[b]] = [this.prio[b], this.prio[a]];
  }
}

const DIRS: readonly [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

function octile(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
}

/**
 * A* auf dem Gitter mit 8 Nachbarn. Gibt die Felder vom ersten Schritt bis
 * einschließlich Ziel zurück (Startfeld nicht enthalten), oder null.
 * Diagonale Schritte an Hindernissen vorbei sind nicht erlaubt.
 * Die Suche bricht nach `maxNodes` expandierten Knoten ab.
 */
export function findPath(
  map: GameMap,
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  maxNodes = PATH_MAX_NODES,
): [number, number][] | null {
  if (sx === tx && sy === ty) return [];
  if (!map.passable(tx, ty)) return null;

  const w = map.width;
  const start = sy * w + sx;
  const goal = ty * w + tx;
  const gScore = new Map<number, number>();
  const cameFrom = new Map<number, number>();
  const closed = new Set<number>();
  const open = new MinHeap();

  gScore.set(start, 0);
  open.push(start, octile(sx, sy, tx, ty));
  let expanded = 0;

  while (open.size > 0) {
    const cur = open.pop();
    if (cur === goal) {
      const path: [number, number][] = [];
      let c = cur;
      while (c !== start) {
        path.push([c % w, Math.floor(c / w)]);
        c = cameFrom.get(c)!;
      }
      path.reverse();
      return path;
    }
    if (closed.has(cur)) continue;
    closed.add(cur);
    if (++expanded > maxNodes) return null;

    const cx = cur % w;
    const cy = Math.floor(cur / w);
    const g = gScore.get(cur)!;

    for (const [dx, dy, base] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!map.passable(nx, ny)) continue;
      if (dx !== 0 && dy !== 0 && (!map.passable(cx + dx, cy) || !map.passable(cx, cy + dy))) continue;
      const ni = ny * w + nx;
      if (closed.has(ni)) continue;
      const ng = g + base * map.moveCost(nx, ny);
      const old = gScore.get(ni);
      if (old === undefined || ng < old) {
        gScore.set(ni, ng);
        cameFrom.set(ni, cur);
        open.push(ni, ng + octile(nx, ny, tx, ty));
      }
    }
  }
  return null;
}
