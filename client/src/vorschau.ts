// Vorschau für Gegenstände: zeigt einen Gegenstand mit dem echten Spielcode an der Figur
// (alle Richtungen, Laufen, Schlagen, Sitzen), als Symbol, am Boden und in Spielgröße.
// Gebaut mit: npm run build:vorschau

import type { ItemIcon } from '../../shared/src/items.js';
import { type Look, defaultLook } from '../../shared/src/look.js';
import { type Anim, OX, OY, SH, SW, STYLES, STYLE_OF, figureSprite, frameAt } from './figure/compose.js';
import { ICON, METERS_PER_PIXEL, iconFor, iconWorldSize } from './figure/icons.js';

// ---------------------------------------------------------------- Was gezeigt wird

const ITEM = {
  key: 'vorschau:kurzschwert',
  name: 'Kurzschwert',
  icon: { weapon: 'sword' } as ItemIcon,
  facts: [['Platz', 'Rechte Hand'], ['ATK', '25'], ['Gewicht', '50'], ['Tempo', 'mittel'], ['Preis bei Brom', '100 G']] as [string, string][],
  apply: (l: Look): Look => ({ ...l, weapon: 'sword' }),
};

// Vergleichsbild (vorher/jetzt) liegt als Datei neben der Seite
(document.getElementById('compare') as HTMLImageElement | null)?.setAttribute('src', 'waffe-vergleich.png');

const state = { sex: 'm' as Look['sex'], build: 'slim' as Look['build'], on: true };
const look = (): Look => {
  const base: Look = { ...defaultLook(state.sex), build: state.build, weapon: 'club' };
  return state.on ? ITEM.apply(base) : base;
};

// ---------------------------------------------------------------- Bausteine

const VIEWS = ['Vorn', 'Schräg vorn', 'Seite', 'Schräg hinten', 'Hinten'];
const ATTACK = ['Bereit', 'Ausholen', 'Zwischenbild', 'Treffer'];

function shadow(g: CanvasRenderingContext2D, x: number, y: number, rx: number): void {
  g.fillStyle = 'rgba(52,66,38,0.32)';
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
    c.height = SH;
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

function draw(c: HTMLCanvasElement, anim: Anim, f: number, dir8: number): void {
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, SW, SH);
  shadow(g, OX, OY, 12);
  g.drawImage(figureSprite(look(), anim, f, dir8), 0, 0);
}

const idle = cells('rowIdle', VIEWS);
const walk = cells('rowWalk', VIEWS);
const atkMs = STYLES[STYLE_OF.club].ms;
const atk = cells('rowAtk', ATTACK, (i) => `schräg vorn · ${atkMs[i]} ms`);
const atkBack = cells('rowAtkBack', ATTACK, () => 'schräg hinten');
const sit = cells('rowSit', VIEWS);

// Eckdaten
document.getElementById('facts')!.innerHTML = ITEM.facts.map(([k, v]) => `<span class="fact">${k}: <b>${v}</b></span>`).join('');

// ---------------------------------------------------------------- Symbol und Boden

const icon = iconFor(ITEM.key, ITEM.icon);
/** Liegend am Boden wie im Spiel: flach, gedreht, durch den Kamerawinkel gestaucht (Neigung 0,92 rad). */
function lying(rot: number, scale: number): HTMLCanvasElement {
  const pxPerMeter = 1 / METERS_PER_PIXEL;
  const worldSize = iconWorldSize(ITEM.key); // dieselbe Größe wie im Spiel
  const sizePx = worldSize * pxPerMeter * scale;
  const c = document.createElement('canvas');
  c.width = Math.ceil(sizePx * 1.5);
  c.height = Math.ceil(sizePx * 1.1);
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#a9bb8a';
  g.fillRect(0, 0, c.width, c.height);
  g.translate(c.width / 2, c.height / 2);
  g.scale(1, Math.sin(0.92));
  g.rotate(rot);
  g.fillStyle = 'rgba(26,36,22,0.22)';
  g.beginPath();
  g.arc(0, 0, sizePx * 0.36, 0, Math.PI * 2);
  g.fill();
  g.drawImage(icon, -sizePx / 2, -sizePx / 2, sizePx, sizePx);
  c.style.width = `${c.width}px`;
  return c;
}
{
  const box = document.getElementById('icons')!;
  const fig = (label: string, el: HTMLElement): void => {
    const f = document.createElement('figure');
    const cap = document.createElement('figcaption');
    cap.textContent = label;
    f.append(el, cap);
    box.append(f);
  };
  const slot = document.createElement('div');
  slot.className = 'slotbox';
  const i1 = document.createElement('canvas');
  i1.width = ICON;
  i1.height = ICON;
  i1.getContext('2d')!.drawImage(icon, 0, 0);
  slot.append(i1);
  fig('Im Inventar', slot);
  const i4 = document.createElement('canvas');
  i4.width = ICON;
  i4.height = ICON;
  i4.getContext('2d')!.drawImage(icon, 0, 0);
  i4.style.width = `${ICON * 4}px`;
  fig('Symbol, vierfach', i4);
  for (const [r, label] of [[0.4, 'Am Boden'], [2.3, 'anders gefallen'], [4.4, 'noch einmal']] as [number, string][]) fig(`${label} (2×)`, lying(r, 2));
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

// ---------------------------------------------------------------- Schleife

const t0 = performance.now();
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
function frame(now: number): void {
  const t = reduce ? 0 : Math.max(0, now - t0);
  const fw = frameAt('walk', t, 'club'), fi = frameAt('idle', t, 'club');
  idle.forEach((c, v) => draw(c, 'idle', fi, v));
  walk.forEach((c, v) => draw(c, 'walk', fw, v));
  atk.forEach((c, i) => draw(c, 'attack', i, 1));
  atkBack.forEach((c, i) => draw(c, 'attack', i, 3));
  sit.forEach((c, v) => draw(c, 'sit', 0, v));

  const lw = Math.max(160, Math.floor(scene.clientWidth / 2)), lh = Math.max(140, Math.floor(scene.clientHeight / 2));
  if (scene.width !== lw || scene.height !== lh || !grass) {
    scene.width = lw;
    scene.height = lh;
    grass = makeGrass(lw, lh);
  }
  sg.imageSmoothingEnabled = false;
  sg.drawImage(grass, 0, 0);
  // liegender Schild
  const ly = lying(1.1, 1);
  sg.drawImage(ly, Math.round(lw * 0.72 - ly.width / 2), Math.round(lh * 0.62 - ly.height / 2));
  // laufende Figur im Kreis
  const a = (t / 5200) * Math.PI * 2;
  const cx = lw * 0.36, cy = lh * 0.6, rx = Math.min(lw * 0.18, 110), ry = lh * 0.2;
  const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
  const d8 = (Math.round(Math.atan2(-Math.sin(a) * rx, Math.cos(a) * ry) / (Math.PI / 4)) + 8) % 8;
  shadow(sg, x, y, 11);
  sg.drawImage(figureSprite(look(), 'walk', fw, d8), Math.round(x) - OX, Math.round(y) - OY);
  if (!reduce) requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function bind(id: string, set: (v: string) => void): void {
  document.getElementById(id)!.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    set(b.dataset.v!);
    document.querySelectorAll(`#${id} button`).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (reduce) requestAnimationFrame(frame);
  });
}
bind('sexes', (v) => (state.sex = v as Look['sex']));
bind('builds', (v) => (state.build = v as Look['build']));
bind('shieldOn', (v) => (state.on = v === 'on'));
