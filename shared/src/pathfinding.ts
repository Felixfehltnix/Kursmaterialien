// A* auf dem Zellraster mit 8 Nachbarn. Diagonalen nur, wenn beide Nachbarzellen frei sind.

import { type MapData, inBounds, isWalkable } from './map.js';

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

class Heap {
  private items: number[] = [];
  private prio: number[] = [];
  get size(): number {
    return this.items.length;
  }
  push(item: number, p: number): void {
    this.items.push(item);
    this.prio.push(p);
    let i = this.items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.prio[parent] <= this.prio[i]) break;
      this.swap(i, parent);
      i = parent;
    }
  }
  pop(): number {
    const top = this.items[0];
    const li = this.items.pop()!;
    const lp = this.prio.pop()!;
    if (this.items.length) {
      this.items[0] = li;
      this.prio[0] = lp;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.items.length && this.prio[l] < this.prio[m]) m = l;
        if (r < this.items.length && this.prio[r] < this.prio[m]) m = r;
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

/**
 * Weg von (sx, sy) nach (tx, ty), ohne Startzelle, mit Zielzelle.
 * Ist das Ziel blockiert, wird die nächste erreichbare Zelle daneben angesteuert.
 */
export function findPath(map: MapData, sx: number, sy: number, tx: number, ty: number, maxNodes = 6000): [number, number][] | null {
  if (!inBounds(map, tx, ty)) return null;
  if (sx === tx && sy === ty) return [];
  const w = map.width;
  const goalBlocked = !isWalkable(map, tx, ty);
  const start = sy * w + sx;
  const g = new Map<number, number>([[start, 0]]);
  const came = new Map<number, number>();
  const closed = new Set<number>();
  const open = new Heap();
  open.push(start, octile(sx, sy, tx, ty));
  let best = start;
  let bestH = octile(sx, sy, tx, ty);
  let expanded = 0;

  while (open.size) {
    const cur = open.pop();
    if (closed.has(cur)) continue;
    closed.add(cur);
    const cx = cur % w;
    const cy = Math.floor(cur / w);
    const h = octile(cx, cy, tx, ty);
    if (h < bestH) {
      best = cur;
      bestH = h;
    }
    if (cx === tx && cy === ty) {
      best = cur;
      break;
    }
    // Blockiertes Ziel: direkt daneben ist gut genug
    if (goalBlocked && Math.max(Math.abs(cx - tx), Math.abs(cy - ty)) <= 1) {
      best = cur;
      break;
    }
    if (++expanded > maxNodes) break;
    const gc = g.get(cur)!;
    for (const [dx, dy, cost] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isWalkable(map, nx, ny)) continue;
      // Schräg an der Ecke eines Hindernisses vorbei ist erlaubt (ein Baumstamm steht in der
      // Feldmitte, an der Ecke ist Platz); nur zwischen zwei Hindernissen hindurch nicht
      if (dx && dy && !isWalkable(map, cx + dx, cy) && !isWalkable(map, cx, cy + dy)) continue;
      const ni = ny * w + nx;
      if (closed.has(ni)) continue;
      const ng = gc + cost;
      if (ng < (g.get(ni) ?? Infinity)) {
        g.set(ni, ng);
        came.set(ni, cur);
        open.push(ni, ng + octile(nx, ny, tx, ty));
      }
    }
  }
  if (best === start) return goalBlocked && Math.max(Math.abs(sx - tx), Math.abs(sy - ty)) <= 1 ? [] : null;
  const out: [number, number][] = [];
  for (let c = best; c !== start; c = came.get(c)!) out.push([c % w, Math.floor(c / w)]);
  return out.reverse();
}

/** Blickrichtung 0–7 (0 = Süden, im Uhrzeigersinn: 1 = Südwest, 2 = West, …) von a nach b. */
/** Richtung 0–7 nach dem Winkel zum Ziel (für Blickrichtungen über größere Entfernung). */
export function directionToward(ax: number, ay: number, bx: number, by: number): number {
  if (ax === bx && ay === by) return 0;
  const a = Math.atan2(-(bx - ax), by - ay);
  return (Math.round(a / (Math.PI / 4)) + 8) % 8;
}

/**
 * Kopf und Körper drehen wie im Vorbild nacheinander: Zeigt der Kopf noch nicht in die gewünschte
 * Richtung, dreht er sich dorthin (höchstens zwei Achtel gegen den Körper). Schaut er schon hin,
 * folgt der Körper.
 */
export function turnToward(body: number, head: number, want: number): { body: number; head: number } {
  if (head === want) return { body: want, head: want };
  let delta = ((want - body + 12) % 8) - 4; // -4 … 3, kürzester Weg
  if (delta === -4) delta = 4;
  const clamped = Math.max(-2, Math.min(2, delta));
  const nextHead = (body + clamped + 8) % 8;
  // Weiter kann der Kopf nicht: beim nächsten Klick dreht sich der ganze Körper
  if (nextHead === head) return { body: want, head: want };
  return { body, head: nextHead };
}

export function directionTo(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.sign(bx - ax);
  const dy = Math.sign(by - ay);
  const table: Record<string, number> = {
    '0,1': 0,
    '-1,1': 1,
    '-1,0': 2,
    '-1,-1': 3,
    '0,-1': 4,
    '1,-1': 5,
    '1,0': 6,
    '1,1': 7,
  };
  return table[`${dx},${dy}`] ?? 0;
}
