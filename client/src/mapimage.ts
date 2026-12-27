// Eine Karte von oben als kleines Bild, für Minimap und Weltkarte: Bodenfarben mit Licht aus
// Nordwesten, Bäume, Wasser und Gebäude.

import { CANYON_RIVER, Ground, type MapData, type Structure, hash2 } from '../../shared/src/index.js';
import { GROUND_COLORS } from './world.js';

const TREE = ['#3f6d3a', '#2f5a45', '#6d9a4c', '#4f8a3c', '#5b6a30', '#95505a', '#4fa3b0', '#b98a5a', '#5f9a3f', '#4f8a50', '#8f9a4a', '#8a7358', '#5f7d48', '#837a6a', '#4b734c'];
const ROOF: Partial<Record<Structure['kind'], string>> = {
  house: '#a4553c', shop: '#b0663f', guild: '#8c3f3a', church: '#98385f', site: '#b59a6a', wall: '#8d867a', gate: '#6f685e', gateShut: '#6f685e', tower: '#7d766b',
  terrace: '#b8ad96', windmill: '#e0d3b4', lighthouse: '#e8e0d0', pier: '#9a714a', quay: '#a89b86', hangbridge: '#8a6440', bridge: '#a89b86',
  steps: '#b3a78f', stairs: '#b3a78f', ship: '#7a5233', boat: '#7a5233', lift: '#8a6440', cablecar: '#8a6440', ruin: '#9a9385', woodpile: '#8f6a43', sewerbridge: '#8a7a5c', burrow: '#6d5138', mossball: '#6f8a42', pilzthron: '#e0b04a', eyrie: '#cdb58a', anthill: '#a5683a', mesa: '#b0673f', rockarch: '#b0673f', ribs: '#efe6d0', eggs: '#f4ead0', larvae: '#f4ead0', seedstore: '#b98a4a', honeypot: '#e8a030', nestglow: '#ffc860', nesthole: '#1c120c', nestshaft: '#fff0c0', antthrone: '#d9a53c', bigtree: '#6f7a2e', pillar: '#e4cfa8', lampstand: '#ffc860', nightlamp: '#ffc860', crypt: '#8c7860', coffin: '#8c7860', mat: '#b99a58', supply: '#8f6a43', sinkpier: '#6f6a52', moorhut: '#a89a5c', belltower: '#8d867a', mudpool: '#3e3222', basketpost: '#8a6440', ropecamp: '#c98a4a', rockbridge: '#c68a5c', bonepile: '#efe6d0',
};
/** Diese Bauwerke stehen mit (x, y) in der Mitte, w ist der Durchmesser */
const ROUND = new Set(['tower', 'fountain', 'bigtree', 'burrow', 'mossball', 'pilzthron', 'eyrie', 'anthill', 'mesa', 'stonecircle', 'windmill', 'lighthouse']);

/** Zeichnet die Karte; `px` Bildpunkte je Zelle. */
export function drawMapImage(map: MapData, px: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.round(map.width * px);
  c.height = Math.round(map.height * px);
  const g = c.getContext('2d')!;
  const W = map.width, hw = W + 1;
  // Boden: ein Bildpunkt je Zelle, dann vergrößert
  const cells = document.createElement('canvas');
  cells.width = W;
  cells.height = map.height;
  const cg = cells.getContext('2d')!;
  const img = cg.createImageData(W, map.height);
  for (let y = 0; y < map.height; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    let rgb = GROUND_COLORS[map.ground[i]] ?? [120, 120, 120];
    const h = map.heights[y * hw + x];
    const slope = map.heights[(y + 1) * hw + x + 1] - h;
    if (map.mood === 'schlucht' && map.ground[i] === Ground.Rock) { const d = Math.max(0, Math.min(1, (-h - 0.4) / 9)); rgb = h < CANYON_RIVER ? [96, 156, 154] : [200 - d * 92, 146 - d * 74, 108 - d * 46]; }
    if (map.mood === 'schlucht' && map.ground[i] === Ground.Heath) rgb = [164, 150, 90];
    let f = 1.08 + Math.max(-0.3, Math.min(0.3, -slope * 0.22)) + (hash2(x, y, 4) - 0.5) * 0.06;
    const water = map.ground[i] === 3 || (map.sea !== undefined && h < map.sea.level - 0.05 && !map.walkable[i]);
    if (water) rgb = map.sewer ? [74, 104, 70] : map.nest ? [222, 152, 44] : map.mood === 'moor' ? [40, 60, 58] : [92, 150, 176];
    else if (map.indoor && !map.walkable[i]) f = 0.32;
    img.data.set([Math.min(255, rgb[0] * f), Math.min(255, rgb[1] * f), Math.min(255, rgb[2] * f), 255], i * 4);
  }
  cg.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = false;
  g.drawImage(cells, 0, 0, c.width, c.height);
  for (const d of map.decks ?? []) {
    g.fillStyle = '#a57c52';
    g.fillRect(d.x0 * px, d.y0 * px, (d.x1 - d.x0) * px, (d.y1 - d.y0) * px);
  }
  for (const s of map.structures) {
    const color = ROOF[s.kind];
    if (!color || s.x > W || s.y > map.height || s.x + s.w < 0 || s.y + s.h < 0) continue;
    g.fillStyle = color;
    if (ROUND.has(s.kind)) {
      g.beginPath();
      g.arc(s.x * px, s.y * px, (s.w / 2) * px, 0, 7);
      g.fill();
    } else g.fillRect(s.x * px, s.y * px, s.w * px, s.h * px);
  }
  for (const t of map.trees) {
    if (t.x < 0 || t.y < 0 || t.x > W || t.y > map.height) continue;
    g.fillStyle = TREE[t.variant] ?? TREE[0];
    g.beginPath();
    g.arc(t.x * px, t.y * px, Math.max(0.6, t.scale * (t.variant >= 5 ? 0.6 : 0.72) * px), 0, 7);
    g.fill();
  }
  return c;
}
