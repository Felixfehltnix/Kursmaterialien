// Weltkarte (Taste M): alle Karten in ihrer Lage zueinander, mit Wegen, Levelspanne und dem eigenen
// Standort. Ein Klick auf eine Karte zeigt, was einen dort erwartet.

import { ATLAS, type AtlasPlace, INTERIORS, MONSTER_DEFS, type MapData, atlasPlace, generateMap, isBoss, levelRange } from '../../shared/src/index.js';
import { drawMapImage } from './mapimage.js';
import { windowEl } from './skillbar.js';

const X0 = Math.min(...ATLAS.map((p) => p.x)), Y0 = Math.min(...ATLAS.map((p) => p.y));
const COLS = Math.max(...ATLAS.map((p) => p.x)) - X0 + 1;
/** Kantenlänge eines Kartenbilds (Bildpunkte) */
const THUMB = 76;

export class WorldMap {
  readonly el = windowEl('world-window', 'Weltkarte', 'M');
  private readonly tiles = new Map<string, HTMLButtonElement>();
  private readonly maps = new Map<string, MapData>();
  private readonly detail = document.createElement('div');
  private readonly grid = document.createElement('div');
  private here: string | null = null;
  private selected: string | null = null;
  private seed = 1907;
  private started = false;

  constructor() {
    this.grid.className = 'atlas';
    this.grid.style.gridTemplateColumns = `repeat(${COLS}, minmax(0, 1fr))`;
    for (const p of ATLAS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'atlas-tile';
      b.style.gridColumn = String(p.x - X0 + 1);
      b.style.gridRow = String(p.y - Y0 + 1);
      b.innerHTML = '<span class="atlas-img"></span><span class="atlas-name">…</span><span class="atlas-lv"></span>';
      b.addEventListener('click', () => this.select(p.id));
      this.tiles.set(p.id, b);
      this.grid.append(b);
    }
    this.detail.className = 'atlas-detail';
    this.detail.setAttribute('aria-live', 'polite');
    this.el.querySelector('.win-body')!.append(this.grid, this.detail);
  }

  toggle(show = this.el.hidden): void {
    this.el.hidden = !show;
    if (!show) return;
    if (!this.started) {
      this.started = true;
      this.buildNext();
    }
    this.select(this.here ?? 'lichtung');
  }

  /** Wo die eigene Figur gerade ist (Innenräume zählen zu ihrer Stadt) */
  setMap(mapId: string, seed: number): void {
    this.seed = seed;
    this.here = atlasPlace(mapId)?.id ?? null;
    for (const [id, b] of this.tiles) {
      b.classList.toggle('here', id === this.here);
      b.setAttribute('aria-current', id === this.here ? 'location' : 'false');
    }
    if (!this.el.hidden) this.select(this.here ?? 'lichtung');
  }

  /** Karten nacheinander erzeugen und malen, damit das Spiel dabei nicht stockt */
  private buildNext(): void {
    const next = ATLAS.find((p) => !this.maps.has(p.id));
    if (!next) return;
    const map = generateMap(next.id, this.seed);
    this.maps.set(next.id, map);
    const b = this.tiles.get(next.id)!;
    b.querySelector('.atlas-name')!.textContent = map.name;
    const lv = levelRange(map);
    b.querySelector('.atlas-lv')!.textContent = lv ? `Lv ${lv[0]}–${lv[1]}` : 'friedlich';
    const img = drawMapImage(map, (THUMB * 2) / Math.max(map.width, map.height));
    b.querySelector('.atlas-img')!.replaceChildren(img);
    // Wege zu den Nachbarn im Raster
    for (const e of map.exits) {
      const to = ATLAS.find((p) => p.id === e.to);
      if (!to) continue;
      const dx = to.x - next.x, dy = to.y - next.y;
      if (Math.abs(dx) + Math.abs(dy) === 1) b.classList.add(dx > 0 ? 'to-e' : dx < 0 ? 'to-w' : dy > 0 ? 'to-s' : 'to-n');
    }
    if (this.selected === next.id) this.select(next.id);
    setTimeout(() => this.buildNext(), 20);
  }

  private select(id: string): void {
    this.selected = id;
    for (const [k, b] of this.tiles) b.setAttribute('aria-pressed', String(k === id));
    const place = ATLAS.find((p) => p.id === id) as AtlasPlace;
    const map = this.maps.get(id);
    this.detail.replaceChildren();
    if (!map) {
      this.detail.textContent = 'Karte wird gezeichnet …';
      return;
    }
    const line = (cls: string, text: string): void => {
      const p = document.createElement('p');
      p.className = cls;
      p.textContent = text;
      this.detail.append(p);
    };
    const h = document.createElement('h4');
    h.textContent = map.name + (id === this.here ? ' – hier bist du' : '');
    this.detail.append(h);
    line('', place.text);
    const kinds = [...new Set((map.spawns ?? []).map((s) => s.id))].sort((a, b) => MONSTER_DEFS[a].level - MONSTER_DEFS[b].level);
    const list = (boss: boolean): string => kinds.filter((k) => isBoss(k) === boss).map((k) => `${MONSTER_DEFS[k].name} (${MONSTER_DEFS[k].level})`).join(', ');
    if (list(false)) line('muted', `Gegner: ${list(false)}`);
    if (list(true)) line('atlas-boss', `Bosse: ${list(true)}`);
    const ways = [...new Set(map.exits.map((e) => ATLAS.find((p) => p.id === e.to)?.id ?? e.to))].map((t) => this.maps.get(t)?.name ?? INTERIORS[t]?.name).filter(Boolean);
    if (ways.length) line('muted', `Wege: ${ways.join(', ')}`);
  }
}
