// Vorschau für Gegner: zeigt einen Gegner mit dem echten Spielcode in allen Haltungen und
// Richtungen, in Spielgröße neben einer Figur, dazu Beute und Werte.
// Gebaut mit: npm run build:vorschau:gegner

import { ITEMS } from '../../shared/src/items.js';
import { defaultLook } from '../../shared/src/look.js';
import { OX, OY, SH, SW, figureSprite } from './figure/compose.js';
import { itemIcon } from './figure/icons.js';
import { MONSTERS, type MonsterAnim } from './figure/monsters.js';
import { type SpriteCanvas, renderSprite } from './figure/render.js';

// ---------------------------------------------------------------- Was gezeigt wird

const KEY = 'glibber';
const M = MONSTERS[KEY];
const FACTS: [string, string][] = [['Level', '1'], ['HP', '45'], ['ATK', '7–10'], ['DEF', '0'], ['Verhalten', 'friedlich'], ['EXP', '6 Base · 4 Job'], ['Größe', 'etwa 0,55 m']];
const LOOT: { name: string; chance: string; itemId?: string; note?: string }[] = [
  { name: 'Glibberschleim', chance: '70 %', note: 'Material – neuer Gegenstand, eigene Vorschau folgt' },
  { name: 'Apfel', chance: '15 %', itemId: 'apfel' },
  { name: 'Grashalm', chance: '1 %', note: 'Kopf unten – wird vorher überarbeitet' },
  { name: 'Glibberkern', chance: '0,01 %', note: 'Fundstück für Sockel – kommt mit dem Sockelsystem' },
];
const NOTES = [
  'Friedlich: greift nicht von selbst an, wehrt sich aber, wenn man ihn schlägt, und verfolgt den Angreifer ein paar Schritte.',
  'Hüpft gemächlich umher (etwa 0,36 s pro Feld) und bleibt zwischendurch stehen.',
  'Schlägt etwa alle 1,8 Sekunden zu; der Treffer kommt im Aufprallbild.',
  'Taucht in Gruppen von zwei bis vier auf Lichtungen und Wiesen auf; tags und nachts gleich.',
  'Nach dem Umfallen kommt er nach etwa 30 Sekunden an einer anderen Stelle der Karte wieder.',
];

// ---------------------------------------------------------------- Bilder

const cacheM = new Map<string, SpriteCanvas>();
function sprite(anim: MonsterAnim, f: number, dir8: number): SpriteCanvas {
  const i = ((dir8 % 8) + 8) % 8, view = i <= 4 ? i : 8 - i, mirror = i > 4;
  const key = `${anim}|${f}|${i}`;
  let c = cacheM.get(key);
  if (c) return c;
  const base = renderSprite(M.build(anim, f), view);
  c = document.createElement('canvas') as SpriteCanvas;
  c.width = SW;
  c.height = SH;
  const g = c.getContext('2d')!;
  if (mirror) {
    g.translate(SW, 0);
    g.scale(-1, 1);
  }
  g.drawImage(base, 0, 0);
  if (base.fx) g.drawImage(base.fx, 0, 0);
  cacheM.set(key, c);
  return c;
}

const frameAt = (anim: MonsterAnim, t: number): number => {
  const ms = M.ms[anim], total = ms.reduce((a, b) => a + b, 0);
  let r = t % total;
  for (let i = 0; i < ms.length; i++) {
    if (r < ms[i]) return i;
    r -= ms[i];
  }
  return 0;
};

function shadow(g: CanvasRenderingContext2D, x: number, y: number, rx: number, alpha = 0.32): void {
  g.fillStyle = `rgba(52,66,38,${alpha})`;
  for (let dy = -2; dy <= 2; dy++) {
    const w = Math.round(rx * Math.sqrt(1 - (dy / 2.6) ** 2));
    g.fillRect(Math.round(x) - w, Math.round(y) + dy, w * 2, 1);
  }
}

function cells(rowId: string, names: string[], sub?: (i: number) => string): HTMLCanvasElement[] {
  const row = document.getElementById(rowId)!;
  return names.map((n, i) => {
    const cell = document.createElement('div');
    cell.className = 'cell';
    const c = document.createElement('canvas');
    c.width = SW;
    c.height = 50;
    c.style.aspectRatio = '64 / 50';
    c.setAttribute('aria-label', n);
    const s = document.createElement('span');
    s.textContent = n;
    cell.append(c, s);
    if (sub) {
      const sm = document.createElement('small');
      sm.textContent = sub(i);
      cell.append(sm);
    }
    row.append(cell);
    return c;
  });
}

/** Zeichnet den unteren Teil des Sprites (der Glibber ist klein), mit Schatten. */
function draw(c: HTMLCanvasElement, img: HTMLCanvasElement, alpha = 1): void {
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, SW, 50);
  shadow(g, OX, OY - 50, 12, 0.32 * alpha);
  g.globalAlpha = alpha;
  g.drawImage(img, 0, -50);
  g.globalAlpha = 1;
}

const VIEWS = ['Vorn', 'Schräg vorn', 'Seite', 'Schräg hinten', 'Hinten'];
const idle = cells('rowIdle', VIEWS);
const move = cells('rowMove', VIEWS);
const atk = cells('rowAtk', ['Bereit', 'Zurückziehen', 'Vorspringen', 'Aufprall'], (i) => `${M.ms.attack[i]} ms`);
const hurtNames = ['Getroffen', 'Nachwackeln', 'Umfallen 1', '2', '3', '4', 'Pfütze'];
const hurt = cells('rowHurt', hurtNames);

document.getElementById('facts')!.innerHTML = FACTS.map(([k, v]) => `<span class="fact">${k}: <b>${v}</b></span>`).join('');
document.getElementById('notes')!.innerHTML = NOTES.map((n) => `<li>${n}</li>`).join('');
{
  const box = document.getElementById('loot')!;
  box.className = 'icons';
  for (const l of LOOT) {
    const f = document.createElement('figure');
    const slot = document.createElement('div');
    slot.className = 'slotbox';
    if (l.itemId && ITEMS[l.itemId]) {
      const ic = document.createElement('canvas');
      ic.width = 32;
      ic.height = 32;
      ic.getContext('2d')!.drawImage(itemIcon(l.itemId), 0, 0);
      slot.append(ic);
    } else slot.textContent = '?';
    const cap = document.createElement('figcaption');
    cap.innerHTML = `${l.name} · ${l.chance}${l.note ? `<br><span style="font-weight:400">${l.note}</span>` : ''}`;
    cap.style.maxWidth = '180px';
    cap.style.textAlign = 'center';
    f.append(slot, cap);
    box.append(f);
  }
}

// ---------------------------------------------------------------- Spielgröße

const scene = document.getElementById('scene') as HTMLCanvasElement;
const sg = scene.getContext('2d')!;
let grass: HTMLCanvasElement | null = null;
function makeGrass(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#a9bb8a';
  g.fillRect(0, 0, w, h);
  let s = 7;
  const r = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < (w * h) / 40; i++) {
    g.fillStyle = r() > 0.5 ? '#93a873' : '#bccb98';
    g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1, 1 + (r() > 0.7 ? 1 : 0));
  }
  return c;
}
const novice = figureSprite({ ...defaultLook('m'), weapon: 'club' }, 'idle', 0, 1);

// ---------------------------------------------------------------- Schleife

const t0 = performance.now();
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
function frame(now: number): void {
  const t = reduce ? 0 : Math.max(0, now - t0);
  idle.forEach((c, v) => draw(c, sprite('idle', frameAt('idle', t), v)));
  move.forEach((c, v) => draw(c, sprite('move', frameAt('move', t), v)));
  atk.forEach((c, i) => draw(c, sprite('attack', i, 1)));
  hurt.forEach((c, i) => (i < 2 ? draw(c, sprite('hurt', i, 0)) : draw(c, sprite('die', i - 2, 0), i === 6 ? 0.55 : 1)));

  const lw = Math.max(160, Math.floor(scene.clientWidth / 2)), lh = Math.max(140, Math.floor(scene.clientHeight / 2));
  if (scene.width !== lw || scene.height !== lh || !grass) {
    scene.width = lw;
    scene.height = lh;
    grass = makeGrass(lw, lh);
  }
  sg.imageSmoothingEnabled = false;
  sg.drawImage(grass, 0, 0);
  const items: [number, () => void][] = [];
  // Novice zum Größenvergleich
  const nx = lw * 0.25, ny = lh * 0.72;
  items.push([ny, () => {
    shadow(sg, nx, ny, 11);
    sg.drawImage(novice, Math.round(nx) - OX, Math.round(ny) - OY);
  }]);
  // drei Glibber hüpfen auf eigenen Bahnen, mit Pausen
  for (let k = 0; k < 3; k++) {
    const period = 7000 + k * 1300, phase = (t + k * 2100) % period, moving = phase < period * 0.62;
    const a = ((t + k * 2100) / period) * Math.PI * 2 * 0.62 + k * 2;
    const cx = lw * (0.52 + k * 0.14), cy = lh * (0.5 + (k % 2) * 0.22), r = 26 + k * 6;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.55;
    const vx = -Math.sin(a), vy = Math.cos(a) * 0.55;
    const d8 = (Math.round(Math.atan2(vx, vy) / (Math.PI / 4)) + 8) % 8;
    const img = moving ? sprite('move', frameAt('move', t + k * 170), d8) : sprite('idle', frameAt('idle', t + k * 400), d8);
    items.push([y, () => {
      shadow(sg, x, y, 9);
      sg.drawImage(img, Math.round(x) - OX, Math.round(y) - OY);
    }]);
  }
  items.sort((p, q) => p[0] - q[0]).forEach(([, fn]) => fn());
  if (!reduce) requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

