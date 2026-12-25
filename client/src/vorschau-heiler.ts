// Vorschau: Gewand des Heilers in drei Farben, in allen Richtungen und Haltungen.
// Gebaut mit: npm run build:vorschau:heiler

import { HAIR_STYLES, LABELS, type Look, defaultLook } from '../../shared/src/look.js';
import { type Anim, OX, OY, SH, SW, figureSprite, frameAt } from './figure/compose.js';

const state = { color: 'heiler', sex: 'f' as Look['sex'], build: 'slim' as Look['build'], weapon: 'mace' as Look['weapon'], hair: 'long' as Look['hair'] };
const look = (outfit: Look['outfit'], over: Partial<Look> = {}): Look => {
  const l: Look = { ...defaultLook(state.sex), build: state.build, hair: state.hair, weapon: state.weapon, outfit, ...over };
  l.shield = l.weapon === 'mace' ? 'round' : 'none';
  return l;
};

const VIEWS = ['Vorn', 'Schräg vorn', 'Seite', 'Schräg hinten', 'Hinten'];
function cells(rowId: string, names: string[]): HTMLCanvasElement[] {
  const row = document.getElementById(rowId)!;
  return names.map((n) => {
    const cell = document.createElement('div');
    cell.className = 'cell';
    const c = document.createElement('canvas');
    c.width = SW;
    c.height = SH;
    c.setAttribute('aria-label', n);
    const s = document.createElement('span');
    s.textContent = n;
    cell.append(c, s);
    row.append(cell);
    return c;
  });
}
const colors = cells('rowColor', ['A: Petrol', 'A von hinten', 'B: Beere', 'B von hinten', 'C: Moosgrün', 'C von hinten']);
const cmp = cells('rowCmp', ['Novize', 'Schwertkämpfer', 'Heiler', 'Heiler hinten']);
const idle = cells('rowIdle', VIEWS), walk = cells('rowWalk', VIEWS), atk = cells('rowAtk', VIEWS), sit = cells('rowSit', VIEWS), hurt = cells('rowHurt', VIEWS);
const VARIANTS: Partial<Look>[] = [
  { sex: 'm', build: 'slim', hair: 'spiky' }, { sex: 'm', build: 'strong', hair: 'short', hue: 8 }, { sex: 'm', build: 'slim', hair: 'mane', hue: 210 }, { sex: 'm', build: 'strong', hair: 'parted', hue: 45 },
  { sex: 'f', build: 'slim', hair: 'long' }, { sex: 'f', build: 'strong', hair: 'tail', hue: 0 }, { sex: 'f', build: 'slim', hair: 'twin', hue: 280 }, { sex: 'f', build: 'strong', hair: 'bun', hue: 50 },
];
const all = cells('rowAll', VARIANTS.map((v) => `${v.sex === 'f' ? 'Frau' : 'Mann'}, ${LABELS.build[v.build!]}`));

function draw(c: HTMLCanvasElement, l: Look, anim: Anim, f: number, v: number): void {
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, SW, SH);
  g.fillStyle = 'rgba(52,66,38,0.32)';
  g.beginPath();
  g.ellipse(OX, OY, 11, 4, 0, 0, Math.PI * 2);
  g.fill();
  g.drawImage(figureSprite(l, anim, f, v), 0, 0);
}
{
  const box = document.getElementById('hairs')!;
  for (const h of HAIR_STYLES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.v = h;
    b.textContent = LABELS.hair[h];
    b.setAttribute('aria-pressed', String(h === state.hair));
    box.append(b);
  }
}
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const t0 = performance.now();
function frame(now: number): void {
  const t = reduce ? 0 : Math.max(0, now - t0);
  const col = state.color as Look['outfit'], sw = look(col), nov = look('novice');
  // Farben B und C gibt es nur hier in der Vorschau
  (['heiler', 'heilerB', 'heilerC'] as unknown as Look['outfit'][]).forEach((o, i) => { draw(colors[i * 2], look(o), 'idle', frameAt('idle', t, sw.weapon), 0); draw(colors[i * 2 + 1], look(o), 'idle', frameAt('idle', t, sw.weapon), 4); });
  const fi = frameAt('idle', t, sw.weapon), fw = frameAt('walk', t, sw.weapon), fa = frameAt('attack', t, sw.weapon);
  draw(cmp[0], nov, 'idle', fi, 1);
  draw(cmp[1], look('schwert', { weapon: 'sword' }), 'idle', fi, 1);
  draw(cmp[2], sw, 'idle', fi, 1);
  draw(cmp[3], sw, 'idle', fi, 4);
  idle.forEach((c, v) => draw(c, sw, 'idle', fi, v));
  walk.forEach((c, v) => draw(c, sw, 'walk', fw, v));
  atk.forEach((c, v) => draw(c, sw, 'attack', fa, v));
  sit.forEach((c, v) => draw(c, sw, 'sit', 0, v));
  hurt.forEach((c, v) => draw(c, sw, 'hurt', 0, v));
  all.forEach((c, i) => {
    const v = VARIANTS[i];
    draw(c, { ...look(col, v), ...defaultLook(v.sex), ...v, weapon: state.weapon, shield: state.weapon === 'mace' ? 'round' : 'none', outfit: col }, 'idle', fi, 1);
  });
  if (!reduce) requestAnimationFrame(frame);
}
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
bind('colors', (v) => (state.color = v));
bind('weapons', (v) => (state.weapon = v as Look['weapon']));
bind('hairs', (v) => (state.hair = v as Look['hair']));
requestAnimationFrame(frame);
