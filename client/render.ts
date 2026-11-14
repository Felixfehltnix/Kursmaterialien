// Canvas-Renderer mit einfacher, prozedural gezeichneter Pixel-Grafik.

import { Terrain } from '../shared/types.js';
import type { BuildingView } from '../shared/types.js';
import type { AgentState, ClientWorld } from './state.js';

/** Pixel pro Feld in der Gelände-Textur */
export const TILE = 8;

const TERRAIN_COLORS: Record<number, [number, number, number]> = {
  [Terrain.Grass]: [104, 156, 82],
  [Terrain.Forest]: [70, 122, 66],
  [Terrain.Water]: [52, 98, 150],
  [Terrain.Rock]: [128, 124, 118],
  [Terrain.Sand]: [214, 196, 146],
};

function hash(x: number, y: number, s = 0): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function rgb(c: [number, number, number], f = 1): string {
  return `rgb(${Math.round(c[0] * f)},${Math.round(c[1] * f)},${Math.round(c[2] * f)})`;
}

export class Camera {
  /** Weltposition (in Feldern) in der Bildmitte */
  x = 64;
  y = 64;
  /** Bildschirmpixel pro Feld */
  scale = 6;
  readonly minScale = 2;
  readonly maxScale = 48;

  screenToWorld(sx: number, sy: number, w: number, h: number): [number, number] {
    return [(sx - w / 2) / this.scale + this.x, (sy - h / 2) / this.scale + this.y];
  }

  zoomAt(factor: number, sx: number, sy: number, w: number, h: number): void {
    const [wx, wy] = this.screenToWorld(sx, sy, w, h);
    this.scale = Math.max(this.minScale, Math.min(this.maxScale, this.scale * factor));
    // Punkt unter dem Mauszeiger bleibt an seiner Stelle
    this.x = wx - (sx - w / 2) / this.scale;
    this.y = wy - (sy - h / 2) / this.scale;
  }
}

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private terrainCanvas: HTMLCanvasElement | null = null;
  private terrainCtx: CanvasRenderingContext2D | null = null;
  readonly camera = new Camera();
  private dpr = 1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly world: ClientWorld,
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D wird nicht unterstützt');
    this.ctx = ctx;
  }

  resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.max(1, Math.round(r.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * this.dpr));
  }

  /** Größe des Canvas in CSS-Pixeln */
  get viewSize(): [number, number] {
    return [this.canvas.width / this.dpr, this.canvas.height / this.dpr];
  }

  // ------------------------------------------------------------ Gelände

  rebuildTerrain(): void {
    const { width, height } = this.world;
    const c = document.createElement('canvas');
    c.width = width * TILE;
    c.height = height * TILE;
    this.terrainCanvas = c;
    this.terrainCtx = c.getContext('2d');
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) this.drawTile(x, y);
  }

  updateTiles(indices: number[]): void {
    const w = this.world.width;
    for (const i of indices) this.drawTile(i % w, Math.floor(i / w));
  }

  private drawTile(x: number, y: number): void {
    const g = this.terrainCtx;
    if (!g) return;
    const i = y * this.world.width + x;
    const t = this.world.terrain[i];
    const r = this.world.resources[i];
    const base = TERRAIN_COLORS[t] ?? TERRAIN_COLORS[Terrain.Grass];
    const px = x * TILE;
    const py = y * TILE;
    const v = 0.94 + hash(x, y) * 0.1;

    g.fillStyle = rgb(base, v);
    g.fillRect(px, py, TILE, TILE);

    // Ein paar Pixel Struktur
    for (let k = 0; k < 3; k++) {
      const hx = Math.floor(hash(x, y, k + 1) * TILE);
      const hy = Math.floor(hash(x, y, k + 11) * TILE);
      g.fillStyle = rgb(base, v * (hash(x, y, k + 21) > 0.5 ? 1.08 : 0.9));
      g.fillRect(px + hx, py + hy, 1, 1);
    }

    switch (t) {
      case Terrain.Forest:
        this.drawTrees(g, px, py, x, y, r);
        break;
      case Terrain.Water:
        // Wellen, mehr Glitzern bei vielen Fischen
        g.fillStyle = 'rgba(255,255,255,0.18)';
        g.fillRect(px + Math.floor(hash(x, y, 5) * 5), py + 2 + Math.floor(hash(x, y, 6) * 4), 3, 1);
        if (r >= 4) {
          g.fillStyle = 'rgba(190,220,255,0.45)';
          g.fillRect(px + 1 + Math.floor(hash(x, y, 7) * 6), py + 1 + Math.floor(hash(x, y, 8) * 6), 1, 1);
        }
        break;
      case Terrain.Rock:
        for (let k = 0; k < Math.min(r, 3); k++) {
          const sx = px + 1 + Math.floor(hash(x, y, 30 + k) * 5);
          const sy = py + 1 + Math.floor(hash(x, y, 40 + k) * 5);
          g.fillStyle = '#9b968e';
          g.fillRect(sx, sy, 2, 2);
          g.fillStyle = '#6d6862';
          g.fillRect(sx + 1, sy + 1, 1, 1);
        }
        break;
      case Terrain.Grass:
        if (r > 0) {
          // Beerenstrauch
          g.fillStyle = '#3f6e38';
          g.fillRect(px + 2, py + 3, 4, 3);
          g.fillRect(px + 3, py + 2, 2, 1);
          g.fillStyle = '#c4364a';
          for (let k = 0; k < Math.min(r, 4); k++) {
            g.fillRect(px + 2 + Math.floor(hash(x, y, 50 + k) * 4), py + 3 + Math.floor(hash(x, y, 60 + k) * 3), 1, 1);
          }
        }
        break;
      default:
        break;
    }
  }

  private drawTrees(g: CanvasRenderingContext2D, px: number, py: number, x: number, y: number, r: number): void {
    if (r === 0) {
      // Baumstumpf
      g.fillStyle = '#6b4a2b';
      g.fillRect(px + 3, py + 4, 2, 2);
      return;
    }
    const count = r >= 5 ? 2 : 1;
    for (let k = 0; k < count; k++) {
      const ox = px + (count === 1 ? 2 : k * 4) + Math.floor(hash(x, y, 70 + k) * 2);
      const oy = py + Math.floor(hash(x, y, 80 + k) * 2);
      const size = r >= 3 ? 4 : 3;
      g.fillStyle = '#5a3d22';
      g.fillRect(ox + 1, oy + size + 1, 1, 2);
      g.fillStyle = '#2f5e32';
      g.fillRect(ox, oy + 1, size, size);
      g.fillStyle = '#3d7a3f';
      g.fillRect(ox + 1, oy, size - 2 || 1, 1);
      g.fillRect(ox, oy + 1, 1, 1);
    }
  }

  // ------------------------------------------------------------ Bild

  draw(now: number): void {
    const ctx = this.ctx;
    const [vw, vh] = this.viewSize;
    const cam = this.camera;
    const s = cam.scale;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#1d3a5c';
    ctx.fillRect(0, 0, vw, vh);
    if (!this.terrainCanvas) return;

    // Welt-Transformation: 1 Einheit = 1 Feld
    const ox = vw / 2 - cam.x * s;
    const oy = vh / 2 - cam.y * s;
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(this.dpr * s, 0, 0, this.dpr * s, this.dpr * ox, this.dpr * oy);
    ctx.drawImage(this.terrainCanvas, 0, 0, this.world.width, this.world.height);

    // Sichtbarer Bereich (mit Rand) – alles außerhalb wird übersprungen
    const x0 = cam.x - vw / 2 / s - 2;
    const x1 = cam.x + vw / 2 / s + 2;
    const y0 = cam.y - vh / 2 / s - 2;
    const y1 = cam.y + vh / 2 / s + 2;
    const visible = (x: number, y: number): boolean => x >= x0 && x <= x1 && y >= y0 && y <= y1;

    // Gräber
    const p = 1 / TILE;
    for (const m of this.world.markers.values()) {
      if (!visible(m.x, m.y)) continue;
      ctx.fillStyle = '#6b5236';
      ctx.fillRect(m.x + 1 * p, m.y + 5 * p, 6 * p, 2 * p);
      ctx.fillStyle = '#9a958c';
      ctx.fillRect(m.x + 3 * p, m.y + 1 * p, 2 * p, 5 * p);
      ctx.fillRect(m.x + 2 * p, m.y + 2 * p, 4 * p, 1 * p);
    }

    const buildings = [...this.world.buildings.values()].sort((a, b) => a.y - b.y);
    for (const b of buildings) if (visible(b.x, b.y)) this.drawBuilding(ctx, b, now);

    // Banner der Gruppen in ihrer Farbe
    for (const st of this.world.settlements.values()) {
      if (!visible(st.x, st.y)) continue;
      const wave = Math.sin(now / 300 + st.id) > 0 ? 1 : 0;
      ctx.fillStyle = '#5a3d22';
      ctx.fillRect(st.x + 3 * p, st.y - 6 * p, 1 * p, 13 * p);
      ctx.fillStyle = `hsl(${st.hue} 65% 52%)`;
      ctx.fillRect(st.x + 4 * p, st.y - 6 * p, 5 * p, 3 * p);
      ctx.fillRect(st.x + 4 * p, st.y - 3 * p, (4 + wave) * p, 1 * p);
    }

    const agents = [...this.world.agents.values()];
    const positions = new Map<number, [number, number]>();
    for (const a of agents) positions.set(a.id, this.world.interpolated(a, now));
    agents.sort((a, b) => positions.get(a.id)![1] - positions.get(b.id)![1]);
    for (const a of agents) {
      const [x, y] = positions.get(a.id)!;
      if (visible(x, y)) this.drawAgent(ctx, a, x, y, now);
    }

    // Nacht
    const tod = this.world.smoothTimeOfDay(now);
    const dark = darkness(tod);
    if (dark > 0) {
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = `rgba(10,16,40,${dark})`;
      ctx.fillRect(0, 0, vw, vh);
      // Feuer leuchten nachts
      ctx.globalCompositeOperation = 'lighter';
      for (const b of buildings) {
        if (b.progress < 1 || !visible(b.x, b.y)) continue;
        if (this.world.inventions.get(b.inventionId)?.purpose !== 'warmth') continue;
        const cx = ox + (b.x + 0.5) * s;
        const cy = oy + (b.y + 0.5) * s;
        const rad = s * (3 + Math.sin(now / 180 + b.id) * 0.25);
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
        grad.addColorStop(0, `rgba(255,170,80,${0.5 * dark})`);
        grad.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // Beschriftungen in Bildschirmkoordinaten (scharfe Schrift)
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (const st of this.world.settlements.values()) {
      if (!visible(st.x, st.y)) continue;
      const sx = ox + (st.x + 0.5) * s;
      const sy = oy + (st.y - 2.5) * s;
      ctx.font = `600 ${Math.max(11, Math.min(18, s * 1.6))}px system-ui, sans-serif`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.strokeText(st.name, sx, sy);
      ctx.fillStyle = '#f3e3c3';
      ctx.fillText(st.name, sx, sy);
    }
    if (s >= 20) {
      ctx.font = `${Math.round(s * 0.6)}px system-ui, sans-serif`;
      for (const b of buildings) {
        if (b.progress < 1 || !visible(b.x, b.y)) continue;
        const inv = this.world.inventions.get(b.inventionId);
        if (inv) ctx.fillText(inv.emoji, ox + (b.x + 0.5) * s, oy + (b.y - 0.1) * s);
      }
    }
    if (s >= 6) {
      for (const a of agents) {
        const text = a.say ?? a.bubble;
        if (!text) continue;
        const [x, y] = positions.get(a.id)!;
        if (!visible(x, y)) continue;
        drawBubble(ctx, text, ox + (x + 0.5) * s, oy + (y - (s >= 14 ? 1.6 : 0.4)) * s - 4, a.say === null);
      }
    }
    if (s >= 14) {
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      for (const a of agents) {
        const [x, y] = positions.get(a.id)!;
        if (!visible(x, y)) continue;
        const sx = ox + (x + 0.5) * s;
        const sy = oy + (y - 0.15) * s;
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0,0,0,0.65)';
        ctx.strokeText(a.name, sx, sy);
        ctx.fillStyle = a.id === this.world.selected ? '#ffd27a' : '#ffffff';
        ctx.fillText(a.name, sx, sy);
      }
    }
  }

  private drawBuilding(ctx: CanvasRenderingContext2D, b: BuildingView, now: number): void {
    const inv = this.world.inventions.get(b.inventionId);
    const x = b.x;
    const y = b.y;
    const p = 1 / TILE; // ein "Pixel" der Pixelgrafik
    const px = (dx: number, dy: number, w: number, h: number, color: string): void => {
      ctx.fillStyle = color;
      ctx.fillRect(x + dx * p, y + dy * p, w * p, h * p);
    };
    const [main, dark] = materialColors(inv?.materials ?? {});

    if (b.progress < 1) {
      px(1, 2, 6, 1, main);
      px(1, 2, 1, 5, main);
      px(6, 2, 1, 5, main);
      px(1, 6, 6, 1, main);
      px(0, -2, 8, 1, 'rgba(0,0,0,0.5)');
      px(0, -2, Math.max(1, Math.round(8 * b.progress)), 1, '#e0a458');
      return;
    }

    switch (inv?.purpose) {
      case 'shelter':
        px(1, 4, 6, 4, main);
        px(0, 3, 8, 1, dark);
        px(1, 2, 6, 1, dark);
        px(2, 1, 4, 1, dark);
        px(3, 0, 2, 1, dark);
        px(3, 6, 2, 2, '#2a1d12');
        break;
      case 'warmth': {
        px(1, 6, 6, 2, dark);
        const flicker = Math.sin(now / 120 + b.id) > 0 ? 1 : 0;
        px(3, 2 + flicker, 2, 4 - flicker, '#f2a43a');
        px(2, 5, 4, 1, '#e8632c');
        px(3, 4, 1, 1, '#ffe08a');
        break;
      }
      case 'storage':
        px(0, 3, 8, 5, main);
        px(0, 2, 8, 1, dark);
        px(1, 4, 2, 2, dark);
        px(5, 4, 2, 2, dark);
        break;
      case 'fishing':
        px(0, 3, 8, 2, main);
        px(1, 5, 1, 3, dark);
        px(6, 5, 1, 3, dark);
        break;
      case 'community':
        for (const [dx, dy] of [[1, 1], [3, 0], [5, 1], [6, 3], [6, 5], [4, 6], [2, 6], [0, 4]]) px(dx, dy, 2, 2, main);
        break;
      case 'beauty':
        px(2, 6, 4, 2, dark);
        px(3, 2, 2, 4, main);
        px(3, 0, 2, 2, main);
        px(2, 3, 1, 2, dark);
        px(5, 3, 1, 2, dark);
        break;
      case 'food':
        px(0, 1, 8, 7, '#5b4330');
        for (let r = 0; r < 3; r++) px(1, 2 + r * 2, 6, 1, '#4f8a3c');
        px(2, 2, 1, 1, '#c4364a');
        px(5, 4, 1, 1, '#c4364a');
        px(3, 6, 1, 1, '#c4364a');
        break;
      default:
        px(2, 2, 4, 4, main);
    }
  }

  private drawAgent(ctx: CanvasRenderingContext2D, a: AgentState, x: number, y: number, now: number): void {
    const p = 1 / TILE;
    const small = a.child;
    // Verletzte wirken blass
    const body = a.hurt ? `hsl(${a.hue} 20% 55%)` : `hsl(${a.hue} 55% 52%)`;
    const dark = `hsl(${a.hue} 45% 32%)`;
    // Leichtes Wippen beim Laufen
    const moving = now - a.movedAt < 1000 && (a.px !== a.x || a.py !== a.y);
    const bob = moving && Math.sin(now / 90 + a.id) > 0 ? -p : 0;
    const sleeping = a.action === 'sleep';
    const ox = x + (small ? 2 : 1.5) * p;
    const oy = y + bob + (small ? 2 : 0) * p;
    const px = (dx: number, dy: number, w: number, h: number, color: string): void => {
      ctx.fillStyle = color;
      ctx.fillRect(ox + dx * p, oy + dy * p, w * p, h * p);
    };

    // Schatten
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(x + 2 * p, y + 7 * p, 4 * p, 1 * p);

    if (a.id === this.world.selected) {
      ctx.strokeStyle = '#ffd27a';
      ctx.lineWidth = p;
      ctx.strokeRect(x - p, y - p, 10 * p, 10 * p);
    }

    if (sleeping) {
      // Liegende Figur
      px(-1, 5, 2, 2, '#f2c9a0');
      px(1, 5, small ? 3 : 5, 2, body);
      if (Math.floor(now / 700 + a.id) % 2 === 0) px(4, 1, 2, 1, '#dfe6ff');
      return;
    }

    const w = small ? 4 : 5;
    px(1, 0, 3, 2, '#f2c9a0'); // Kopf
    px(1, 0, 3, 1, dark); // Haare
    px(0, 2, w, small ? 3 : 4, body); // Körper
    px(1, small ? 5 : 6, 1, 1, dark); // Beine
    px(w - 2, small ? 5 : 6, 1, 1, dark);
    // Halstuch in der Farbe der eigenen Gruppe
    if (a.groupHue !== null) px(0, 2, w, 1, `hsl(${a.groupHue} 65% 50%)`);
    if (a.hurt) px(w - 1, 3, 1, 1, '#c0392b');

    // Kleine Symbole für Tätigkeiten
    if (a.thinking) {
      const dots = Math.floor(now / 400) % 3;
      for (let i = 0; i <= dots; i++) px(-1 + i * 2, -3, 1, 1, '#ffffff');
    } else if (a.action === 'talk') {
      px(4, -3, 3, 2, a.partnerId !== null ? '#e36f8a' : '#ffffff');
    } else if (a.action === 'build' || a.action === 'craft') {
      px(5, 1, 1, 3, '#8a6a43');
      px(4, 1, 3, 1, '#9a9a9a');
    } else if (a.action === 'fish') {
      px(5, -1, 1, 5, '#8a6a43');
    } else if (a.action === 'fight' || a.action === 'raid') {
      // gekreuzte Stöcke
      px(4, -3, 1, 1, '#d8d2c4');
      px(5, -2, 1, 1, '#d8d2c4');
      px(6, -1, 1, 1, '#d8d2c4');
      px(6, -3, 1, 1, '#d8d2c4');
      px(4, -1, 1, 1, '#d8d2c4');
    } else if (a.action === 'pray') {
      // erhobene Hände
      px(-1, 0, 1, 2, '#f2c9a0');
      px(w, 0, 1, 2, '#f2c9a0');
    } else if (a.action === 'flee') {
      px(-2, 3, 1, 1, 'rgba(255,255,255,0.6)');
      px(-3, 5, 1, 1, 'rgba(255,255,255,0.4)');
    }
  }

  centerOn(x: number, y: number): void {
    this.camera.x = x + 0.5;
    this.camera.y = y + 0.5;
  }
}

const MATERIAL_COLORS: Record<string, [string, string]> = {
  wood: ['#a5774a', '#6f4a2a'],
  stone: ['#a39e95', '#6d6862'],
  fiber: ['#cdb86a', '#8d7a3a'],
  berries: ['#8a3f73', '#5a2449'],
  fish: ['#8fb0c8', '#5d7d94'],
};

/** Farben nach dem Hauptmaterial eines Bauwerks */
function materialColors(m: Partial<Record<string, number>>): [string, string] {
  let best = 'wood';
  let most = 0;
  for (const [k, v] of Object.entries(m)) {
    if ((v ?? 0) > most) {
      best = k;
      most = v ?? 0;
    }
  }
  return MATERIAL_COLORS[best] ?? MATERIAL_COLORS.wood;
}

/** Sprechblase (weiß) oder Gedankenblase (hell, mit Pünktchen) */
function drawBubble(ctx: CanvasRenderingContext2D, text: string, cx: number, bottom: number, thought: boolean): void {
  ctx.font = '13px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = Math.min(220, ctx.measureText(text).width + 12);
  const h = 20;
  const x = cx - w / 2;
  const y = bottom - h;
  ctx.fillStyle = thought ? 'rgba(235,240,255,0.92)' : 'rgba(255,255,255,0.95)';
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  if (thought) {
    ctx.beginPath();
    ctx.arc(cx - 3, bottom + 3, 2.5, 0, Math.PI * 2);
    ctx.arc(cx - 6, bottom + 8, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(cx - 4, bottom);
    ctx.lineTo(cx, bottom + 5);
    ctx.lineTo(cx + 4, bottom);
    ctx.fill();
  }
  ctx.fillStyle = '#1b1b1b';
  ctx.fillText(text, cx, y + h / 2 + 1, w - 6);
}

/** Dunkelheit 0–0.6 abhängig von der Tageszeit (0 = Mitternacht) */
export function darkness(tod: number): number {
  // Dämmerung zwischen 0.18–0.28 und 0.82–0.92
  if (tod >= 0.28 && tod <= 0.82) return 0;
  if (tod > 0.92 || tod < 0.18) return 0.55;
  if (tod < 0.28) return 0.55 * (1 - (tod - 0.18) / 0.1);
  return 0.55 * ((tod - 0.82) / 0.1);
}
