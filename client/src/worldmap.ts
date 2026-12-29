// Weltkarte (Taste M): Pergamentraster mit allen Karten in ihrer Lage zueinander, Norden oben. Rechts
// steht, was einen auf der gewählten Karte erwartet. Dungeons haben einen eigenen Plan, der sich über
// das Torsymbol an der Karte mit dem Eingang öffnet.

import {
  ATLAS, DUNGEONS, type Dungeon, INTERIORS, MONSTER_DEFS, type MapData, type Terrain, atlasPlace, dungeonOf, generateMap, isBoss, levelRange,
} from '../../shared/src/index.js';
import { drawMapImage } from './mapimage.js';
import { windowEl } from './skillbar.js';

const KINDS: Record<Terrain, { label: string; color: string }> = {
  wald: { label: 'Wald', color: '#a9c08a' },
  wiese: { label: 'Wiese', color: '#cbd99a' },
  stadt: { label: 'Stadt', color: '#d9b98a' },
  kueste: { label: 'Küste', color: '#9cc4d4' },
  berg: { label: 'Berge', color: '#bdb3a3' },
  pilz: { label: 'Pilzwelt', color: '#bfa3c4' },
  wueste: { label: 'Wüste', color: '#ecd59a' },
  moor: { label: 'Moor', color: '#8fa79a' },
  schlucht: { label: 'Schlucht', color: '#d39a72' },
};
/** Raster mit einem Rand unerforschter Felder rundum */
const xs = ATLAS.map((p) => p.x), ys = ATLAS.map((p) => p.y);
const X0 = Math.min(...xs) - 1, X1 = Math.max(...xs) + 1, Y0 = Math.min(...ys) - 1, Y1 = Math.max(...ys) + 1;
/** Längste Kante der Kartenbilder (Bildpunkte) */
const IMAGE = 560;
/** Torbogen mit Stufen: Zeichen für einen Dungeon */
const PIT = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 15V8a7 7 0 0 1 14 0v7h-3V8a4 4 0 0 0-8 0v7zM5.5 15v-2h5v2zM6.5 11.5v-2h3v2z"/></svg>';
/** Alle Karten, die Weltkarte und Dungeonpläne zeigen */
const IDS = [...ATLAS.map((p) => p.id), ...DUNGEONS.flatMap((d) => d.floors.map((f) => f.id))];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function button(cls: string, onClick: () => void, text = ''): HTMLButtonElement {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

export class WorldMap {
  readonly el = windowEl('world-window', 'Weltkarte', 'M');
  private readonly sheet = el('div', 'world-sheet');
  private readonly panel = el('aside', 'world-panel');
  private readonly maps = new Map<string, MapData>();
  private readonly images = new Map<string, HTMLCanvasElement>();
  /** Karte, auf der die eigene Figur gerade ist */
  private mapId = '';
  private seed = 1907;
  private selected = 'lichtung';
  /** offener Dungeonplan, sonst die Welt */
  private dungeon: Dungeon | null = null;
  private started = false;

  constructor() {
    this.panel.setAttribute('aria-live', 'polite');
    const layout = el('div', 'world-layout');
    layout.append(this.sheet, this.panel);
    this.el.querySelector('.win-body')!.append(layout);
  }

  toggle(show = this.el.hidden): void {
    this.el.hidden = !show;
    if (!show) return;
    if (!this.started) {
      this.started = true;
      this.buildNext();
    }
    this.showHere();
  }

  setMap(mapId: string, seed: number): void {
    this.mapId = mapId;
    this.seed = seed;
    if (!this.el.hidden) this.showHere();
  }

  /** Dorthin springen, wo die Figur ist: ins Raster oder in den Plan ihres Dungeons */
  private showHere(): void {
    this.dungeon = dungeonOf(this.mapId) ?? null;
    this.selected = this.dungeon ? this.mapId : (atlasPlace(this.mapId)?.id ?? 'lichtung');
    this.render();
  }

  private open(dungeon: Dungeon | null, selected: string): void {
    this.dungeon = dungeon;
    this.selected = selected;
    this.render();
  }

  /** Karten nacheinander erzeugen, damit das Spiel dabei nicht stockt */
  private buildNext(): void {
    const id = IDS.find((i) => !this.maps.has(i));
    if (!id) return;
    this.maps.set(id, generateMap(id, this.seed));
    if (!this.el.hidden) this.render();
    setTimeout(() => this.buildNext(), 20);
  }

  private image(id: string): HTMLCanvasElement | null {
    const map = this.maps.get(id);
    if (!map) return null;
    let img = this.images.get(id);
    if (!img) this.images.set(id, (img = drawMapImage(map, IMAGE / Math.max(map.width, map.height))));
    return img;
  }

  private levels(id: string): string {
    const map = this.maps.get(id);
    if (!map) return '…';
    const lv = levelRange(map);
    return lv ? `Lv ${lv[0]}–${lv[1]}` : 'friedlich';
  }

  private render(): void {
    // Tastaturfokus über das Neuzeichnen hinweg behalten
    const focus = this.el.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    this.sheet.replaceChildren(...(this.dungeon ? this.dungeonSheet(this.dungeon) : this.worldSheet()));
    this.renderPanel();
    if (focus) this.el.querySelector<HTMLElement>(`[data-key="${focus}"]`)?.focus();
  }

  private worldSheet(): HTMLElement[] {
    const grid = el('div', 'atlas');
    grid.style.gridTemplateColumns = `20px repeat(${X1 - X0 + 1}, minmax(0, 1fr))`;
    // der leere Rand oben und unten ist flacher, damit alles ohne Scrollen passt
    grid.style.gridTemplateRows = `16px 40px repeat(${Y1 - Y0 - 1}, 82px) 40px`;
    grid.append(el('div'));
    for (let x = X0; x <= X1; x++) grid.append(el('div', 'atlas-axis', String(x)));
    const here = atlasPlace(this.mapId)?.id;
    for (let y = Y0; y <= Y1; y++) {
      grid.append(el('div', 'atlas-axis', String(-y)));
      for (let x = X0; x <= X1; x++) {
        const place = ATLAS.find((p) => p.x === x && p.y === y);
        const cell = el('div', 'atlas-cell');
        grid.append(cell);
        if (!place) continue;
        const id = place.id, map = this.maps.get(id);
        cell.classList.add('filled');
        cell.classList.toggle('here', id === here);
        cell.classList.toggle('selected', id === this.selected);
        cell.style.setProperty('--kind', KINDS[place.kind].color);
        const tile = button('atlas-tile', () => this.open(null, id));
        tile.dataset.key = id;
        if (id === here) {
          tile.setAttribute('aria-current', 'location');
          tile.append(el('span', 'atlas-badge', 'Hier'));
        }
        const name = el('span', 'atlas-name', map?.name ?? '…');
        name.lang = 'de';
        tile.append(name, el('span', 'atlas-lv', this.levels(id)));
        cell.append(tile);
        // Übergänge zu den Nachbarfeldern
        const sides = new Set<string>();
        for (const e of map?.exits ?? []) {
          const to = ATLAS.find((p) => p.id === e.to);
          if (to && Math.abs(to.x - x) + Math.abs(to.y - y) === 1) sides.add(to.x > x ? 'e' : to.x < x ? 'w' : to.y > y ? 's' : 'n');
        }
        for (const side of sides) cell.append(el('span', `atlas-gate ${side}`));
        const d = DUNGEONS.find((q) => q.entrance === id);
        if (d) {
          const b = button('atlas-dungeon', () => this.open(d, d.floors[0].id));
          b.dataset.key = d.id;
          b.title = `${d.name} öffnen`;
          b.setAttribute('aria-label', b.title);
          b.classList.toggle('here', dungeonOf(this.mapId) === d);
          b.innerHTML = PIT;
          cell.append(b);
        }
      }
    }
    const legend = el('div', 'world-legend');
    const entry = (cls: string, color: string, label: string, html = ''): void => {
      const s = el('span'), i = el('i', cls);
      if (color) i.style.background = color;
      i.innerHTML = html;
      s.append(i, label);
      legend.append(s);
    };
    for (const k of Object.values(KINDS)) entry('', k.color, k.label);
    entry('', 'var(--map-gate)', 'Übergang');
    entry('pit', '', 'Dungeon (anklicken)', PIT);
    return [el('div', 'world-compass', '▲ Norden'), grid, legend];
  }

  private dungeonSheet(d: Dungeon): HTMLElement[] {
    const head = el('div', 'dungeon-head');
    const back = button('world-btn', () => this.open(null, d.entrance), '← Weltkarte');
    back.dataset.key = 'back';
    head.append(back, el('b', '', d.name));
    const floors = el('div', 'dungeon-floors');
    for (const f of d.floors) {
      const b = button('dungeon-floor', () => this.open(d, f.id));
      b.dataset.key = f.id;
      b.setAttribute('aria-pressed', String(f.id === this.selected));
      const img = this.image(f.id);
      if (img) b.append(img);
      b.append(el('span', 'atlas-name', f.label), el('span', 'atlas-lv', this.levels(f.id)));
      if (f.id === this.mapId) b.append(el('span', 'atlas-badge', 'Du bist hier'));
      floors.append(b);
    }
    return [head, floors];
  }

  private renderPanel(): void {
    const id = this.selected, map = this.maps.get(id);
    this.panel.replaceChildren();
    if (!map) {
      this.panel.append(el('p', 'muted', 'Karte wird gezeichnet …'));
      return;
    }
    const line = (cls: string, text: string): void => this.panel.append(el('p', cls, text));
    const floor = this.dungeon?.floors.find((f) => f.id === id);
    const place = ATLAS.find((p) => p.id === id);
    this.panel.append(el('h4', '', map.name));
    line('muted', `${floor ? floor.label : place ? KINDS[place.kind].label : ''} · ${this.levels(id)}`);
    // im Dungeonplan ist das Kartenbild schon groß zu sehen
    if (!floor) this.panel.append(this.image(id)!);
    line('', floor?.text ?? place?.text ?? '');
    const kinds = [...new Set((map.spawns ?? []).map((s) => s.id))].sort((a, b) => MONSTER_DEFS[a].level - MONSTER_DEFS[b].level);
    const list = (boss: boolean): string => kinds.filter((k) => isBoss(k) === boss).map((k) => `${MONSTER_DEFS[k].name} (${MONSTER_DEFS[k].level})`).join(', ');
    if (list(false)) line('', `Gegner: ${list(false)}`);
    if (list(true)) line('atlas-boss', `Bosse: ${list(true)}`);
    if (this.dungeon) line('muted', this.dungeon.way);
    const ways = [...new Set(map.exits.map((e) => e.to))].filter((t) => !!this.dungeon || !dungeonOf(t)).map((t) => this.maps.get(t)?.name ?? INTERIORS[t]?.name).filter(Boolean);
    if (ways.length) line('muted', `Wege: ${ways.join(', ')}`);
    const d = this.dungeon ? undefined : DUNGEONS.find((q) => q.entrance === id);
    if (d) this.panel.append(button('world-btn', () => this.open(d, d.floors[0].id), `${d.name} ansehen`));
  }
}
