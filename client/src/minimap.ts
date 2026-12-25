// Minimap oben rechts: die ganze aktuelle Karte mit Eingängen, Händlern, Gruppe und der eigenen Figur.

import type { MapData, PartyMember } from '../../shared/src/index.js';
import type { EntityView } from './entities.js';
import { drawMapImage } from './mapimage.js';

/** Größte Kantenlänge des Kartenbilds (CSS-Pixel) */
const SIZE = 168;
/** So oft wird neu gezeichnet (ms) */
const REDRAW_MS = 90;
/** Deckkraft des Kartenbilds */
const MAP_ALPHA = 0.5;

export class Minimap {
  private readonly el = document.createElement('section');
  private readonly name = document.createElement('b');
  private readonly coords = document.createElement('span');
  private readonly canvas = document.createElement('canvas');
  private base: HTMLCanvasElement | null = null;
  private map: MapData | null = null;
  private scale = 1;
  private readonly dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  private drawnAt = -1e9;
  party: readonly PartyMember[] = [];

  constructor(openWorld: () => void) {
    this.el.id = 'minimap';
    this.el.hidden = true;
    this.el.setAttribute('aria-label', 'Minimap');
    const head = document.createElement('div');
    head.className = 'mini-head';
    this.coords.className = 'muted';
    head.append(this.name, this.coords);
    this.canvas.title = 'Klick: Weltkarte öffnen (M)';
    this.canvas.addEventListener('click', openWorld);
    this.el.append(head, this.canvas);
    document.getElementById('top-right')!.prepend(this.el);
  }

  setMap(map: MapData): void {
    this.map = map;
    this.scale = Math.min(SIZE / map.width, SIZE / map.height);
    const w = Math.round(map.width * this.scale), h = Math.round(map.height * this.scale);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.canvas.width = w * this.dpr;
    this.canvas.height = h * this.dpr;
    this.base = drawMapImage(map, this.scale * this.dpr);
    this.name.textContent = map.name;
    this.name.title = map.name;
    this.el.hidden = false;
    this.drawnAt = -1e9;
  }

  update(now: number, me: EntityView | undefined, entities: Iterable<EntityView>): void {
    if (!this.map || !this.base || now - this.drawnAt < REDRAW_MS) return;
    this.drawnAt = now;
    const g = this.canvas.getContext('2d')!, k = this.scale * this.dpr, d = this.dpr;
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    // Kartenbild halb durchsichtig, die Markierungen darauf voll deckend
    g.globalAlpha = MAP_ALPHA;
    g.drawImage(this.base, 0, 0, this.canvas.width, this.canvas.height);
    g.globalAlpha = 1;
    const dot = (x: number, y: number, r: number, color: string): void => {
      g.beginPath();
      g.arc(x * k, y * k, r * d, 0, 7);
      g.fillStyle = color;
      g.fill();
      g.lineWidth = d;
      g.strokeStyle = '#2b2118';
      g.stroke();
    };
    // Übergänge: kleine rote Punkte, am Rand ganz im Bild
    const r = 2.4 * d;
    g.fillStyle = '#ff2e2e';
    for (const e of this.map.exits) {
      const x = ((e.x0 + e.x1 + 1) / 2) * k, y = ((e.y0 + e.y1 + 1) / 2) * k;
      g.beginPath();
      g.arc(Math.max(r, Math.min(this.canvas.width - r, x)), Math.max(r, Math.min(this.canvas.height - r, y)), r, 0, 7);
      g.fill();
    }
    const mates = new Set(this.party.filter((m) => !m.you && m.map === this.map!.id).map((m) => m.id));
    for (const e of entities) {
      if (e.state.kind === 'npc') dot(e.pos.x, e.pos.y, 2.2, '#f3f0e4');
      else if (e.state.kind === 'player' && mates.has(e.id)) dot(e.pos.x, e.pos.y, 2.8, '#63b4ff');
    }
    if (!me) return;
    this.coords.textContent = `${Math.floor(me.pos.x)}, ${Math.floor(me.pos.y)}`;
    // eigene Figur: Pfeil in Blickrichtung (0 = Süden, im Uhrzeigersinn)
    g.save();
    g.translate(me.pos.x * k, me.pos.y * k);
    g.rotate(Math.PI + (me.facing * Math.PI) / 4);
    g.scale(d, d);
    g.beginPath();
    g.moveTo(0, -6);
    g.lineTo(4.4, 4.6);
    g.lineTo(0, 2.4);
    g.lineTo(-4.4, 4.6);
    g.closePath();
    g.fillStyle = '#fff7e4';
    g.strokeStyle = '#2b2118';
    g.lineWidth = 1.4;
    g.fill();
    g.stroke();
    g.restore();
  }
}
