// Vorschau für Gegner: zeigt eine Gegnerfamilie mit dem echten Spielcode – Größenvergleich,
// Werte und Beute, jede Art einzeln in allen Haltungen und Richtungen, dazu eine Spielszene.
// Gebaut mit: npm run build:vorschau:gegner

import { defaultLook } from '../../shared/src/look.js';
import { OX, OY, SH, SW, figureSprite } from './figure/compose.js';
import { GLIBBER_KINDS, MONSTERS, type MonsterAnim } from './figure/monsters.js';
import { renderSprite } from './figure/render.js';

// ---------------------------------------------------------------- Werte und Beute (Entwurf)

interface Info { hp: string; behaviour: string; area: string; special: string; loot: string; exp: string }
const INFO: Record<string, Info> = {
  glibber: { hp: '45', behaviour: 'friedlich', area: 'Wiesen, Lichtungen', special: '–', loot: 'Glibberschleim 70 % · Apfel 15 % · Grashalm 1 % · Glibberkern 0,01 %', exp: '6 / 4' },
  moosglibber: { hp: '140', behaviour: 'friedlich, in Gruppen', area: 'Wald, Dickicht', special: 'Wer einen schlägt, hat die Gruppe am Hals', loot: 'Moosschleim 60 % · Pilzhut 20 % · Kappe 1 % · Mooskern 0,01 %', exp: '24 / 16' },
  bachglibber: { hp: '320', behaviour: 'friedlich', area: 'Bäche, Weiher', special: 'Ausweichen: rutscht weg (hohe FLEE)', loot: 'Wasserschleim 60 % · Seerosenblüte 12 % · Faustschild 0,8 % · Bachkern 0,02 %', exp: '70 / 48' },
  glutglibber: { hp: '700', behaviour: 'greift an', area: 'spätere Gebiete (Glutfelder)', special: 'Feuer; Treffer können kurz brennen', loot: 'Glutschleim 55 % · Glimmkohle 20 % · Zunderbeutel 3 % · Glutkern 0,02 %', exp: '160 / 110' },
  frostglibber: { hp: '1 100', behaviour: 'greift an', area: 'spätere Gebiete (Frostkamm)', special: 'Wasser/Eis; kann verlangsamen', loot: 'Frostschleim 55 % · Eissplitter 25 % · Fäustlinge 2 % · Frostkern 0,02 %', exp: '260 / 180' },
  nebelglibber: { hp: '1 500', behaviour: 'greift an, nur im Moor', area: 'spätere Gebiete (Nebelmoor)', special: 'Geist: normale Treffer gehen oft hindurch', loot: 'Nebelschleim 50 % · Irrlichtstaub 15 % · Schleier 1 % · Nebelkern 0,03 %', exp: '380 / 270' },
  urglibber: { hp: '9 000', behaviour: 'Zwischengegner, selten', area: 'Lichtung am Moosbach, etwa alle 2 Stunden', special: 'Ruft 2–4 Glibber herbei; Bauchklatscher trifft alle in der Nähe', loot: 'Glibberschleim 100 % (5–10) · Großer Apfel 50 % · Blütenkrone 3 % · Urkern 0,5 %', exp: '1 400 / 900' },
};

// ---------------------------------------------------------------- Bilder

const ORDER = ['glibber', 'moosglibber', 'bachglibber', 'urglibber', 'glutglibber', 'frostglibber', 'nebelglibber'];
let key = 'glibber';

const cache = new Map<string, HTMLCanvasElement>();
/** Fertiges Bild eines Gegners in einer der acht Bildrichtungen, mit Effekten. */
function sprite(id: string, anim: MonsterAnim, f: number, dir8: number): HTMLCanvasElement {
  const i = ((dir8 % 8) + 8) % 8, view = i <= 4 ? i : 8 - i, mirror = i > 4;
  const ck = `${id}|${anim}|${f}|${i}`;
  let c = cache.get(ck);
  if (c) return c;
  const M = MONSTERS[id];
  const base = renderSprite(M.build(anim, f), view, M.size ?? {});
  c = document.createElement('canvas');
  c.width = base.width;
  c.height = base.height;
  const g = c.getContext('2d')!;
  if (mirror) {
    g.translate(c.width, 0);
    g.scale(-1, 1);
  }
  g.drawImage(base, 0, 0);
  if (base.fx) g.drawImage(base.fx, 0, 0);
  cache.set(ck, c);
  return c;
}
/** Fußpunkt eines Gegnerbildes. */
const footOf = (id: string): [number, number] => {
  const s = MONSTERS[id].size;
  return s ? [s.originX, s.h - (SH - OY)] : [OX, OY];
};

const frameAt = (id: string, anim: MonsterAnim, t: number): number => {
  const ms = MONSTERS[id].ms[anim], total = ms.reduce((a, b) => a + b, 0);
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

// ---------------------------------------------------------------- Einzelansicht

/** Ausschnitt um den Gegner: kleine Arten zeigen nur den unteren Bildteil. */
const viewBox = (id: string): { w: number; h: number; top: number } => {
  const s = MONSTERS[id].size;
  return s ? { w: s.w, h: 112, top: s.h - 112 } : { w: SW, h: 52, top: SH - 52 };
};

function makeCells(rowId: string, names: string[], sub?: (i: number) => string): HTMLCanvasElement[] {
  const row = document.getElementById(rowId)!;
  row.innerHTML = '';
  const vb = viewBox(key);
  return names.map((n, i) => {
    const cell = document.createElement('div');
    cell.className = 'cell';
    const c = document.createElement('canvas');
    c.width = vb.w;
    c.height = vb.h;
    c.style.aspectRatio = `${vb.w} / ${vb.h}`;
    c.style.maxWidth = `${vb.w * 3}px`;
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

function drawCell(c: HTMLCanvasElement, img: HTMLCanvasElement, alpha = 1): void {
  const vb = viewBox(key), [fx, fy] = footOf(key);
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, c.width, c.height);
  shadow(g, fx, fy - vb.top, 12 * GLIBBER_KINDS[key].scale, 0.32 * alpha);
  g.globalAlpha = alpha;
  g.drawImage(img, 0, -vb.top);
  g.globalAlpha = 1;
}

const VIEWS = ['Vorn', 'Schräg vorn', 'Seite', 'Schräg hinten', 'Hinten'];
let idle: HTMLCanvasElement[] = [], move: HTMLCanvasElement[] = [], atk: HTMLCanvasElement[] = [], hurt: HTMLCanvasElement[] = [];
function buildRows(): void {
  idle = makeCells('rowIdle', VIEWS);
  move = makeCells('rowMove', VIEWS);
  atk = makeCells('rowAtk', ['Bereit', 'Zurückziehen', 'Vorspringen', 'Aufprall'], (i) => `${MONSTERS[key].ms.attack[i]} ms`);
  hurt = makeCells('rowHurt', ['Getroffen', 'Nachwackeln', 'Umfallen 1', '2', '3', '4', 'Pfütze']);
  const k = GLIBBER_KINDS[key], info = INFO[key];
  const facts: [string, string][] = [['Level', String(k.level)], ['HP', info.hp], ['Verhalten', info.behaviour], ['EXP', info.exp], ['Größe', `etwa ${(0.55 * k.scale).toLocaleString('de-DE', { maximumFractionDigits: 1 })} m`]];
  document.getElementById('facts')!.innerHTML = facts.map(([a, b]) => `<span class="fact">${a}: <b>${b}</b></span>`).join('');
}

// Auswahlknöpfe
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
{
  const box = document.getElementById('kinds')!;
  for (const id of ORDER) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.v = id;
    b.textContent = `${GLIBBER_KINDS[id].name} (${GLIBBER_KINDS[id].level})`;
    b.setAttribute('aria-pressed', String(id === key));
    b.addEventListener('click', () => {
      key = id;
      box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      buildRows();
      if (reduce) requestAnimationFrame(frame);
    });
    box.append(b);
  }
}

// Tabelle
document.getElementById('table')!.innerHTML =
  '<thead><tr><th>Glibber</th><th>Lvl</th><th>HP</th><th>Verhalten</th><th>Gebiet</th><th>Besonderheit</th><th>Beute</th></tr></thead><tbody>' +
  ORDER.map((id) => {
    const k = GLIBBER_KINDS[id], i = INFO[id];
    return `<tr><td><b>${k.name}</b></td><td>${k.level}</td><td>${i.hp}</td><td>${i.behaviour}</td><td>${i.area}</td><td>${i.special}</td><td>${i.loot}</td></tr>`;
  }).join('') +
  '</tbody>';

// ---------------------------------------------------------------- Familienbild und Szene

const novice = figureSprite({ ...defaultLook('m'), weapon: 'club' }, 'idle', 0, 0);
const family = document.getElementById('family') as HTMLCanvasElement;
const fg = family.getContext('2d')!;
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
const FAMILY_ORDER = ['glibber', 'moosglibber', 'bachglibber', 'glutglibber', 'frostglibber', 'nebelglibber', 'urglibber'];
family.width = 520;
family.height = 120;
const familyGrass = makeGrass(family.width, family.height);

const scene = document.getElementById('scene') as HTMLCanvasElement;
const sg = scene.getContext('2d')!;

const t0 = performance.now();
function frame(now: number): void {
  const t = reduce ? 0 : Math.max(0, now - t0);
  // Einzelansicht
  idle.forEach((c, v) => drawCell(c, sprite(key, 'idle', frameAt(key, 'idle', t), v)));
  move.forEach((c, v) => drawCell(c, sprite(key, 'move', frameAt(key, 'move', t), v)));
  atk.forEach((c, i) => drawCell(c, sprite(key, 'attack', i, 1)));
  hurt.forEach((c, i) => (i < 2 ? drawCell(c, sprite(key, 'hurt', i, 0)) : drawCell(c, sprite(key, 'die', i - 2, 0), i === 6 ? 0.55 : 1)));

  // Familie im Größenvergleich
  fg.imageSmoothingEnabled = false;
  fg.drawImage(familyGrass, 0, 0);
  const ground = 108;
  let x = 30;
  shadow(fg, x, ground, 11);
  fg.drawImage(novice, x - OX, ground - OY);
  x += 44;
  for (const id of FAMILY_ORDER) {
    const k = GLIBBER_KINDS[id], [fx, fy] = footOf(id);
    const w = 30 * k.scale;
    x += w / 2;
    shadow(fg, x, ground, 12 * k.scale);
    fg.drawImage(sprite(id, 'idle', frameAt(id, 'idle', t + x * 13), 0), Math.round(x - fx), Math.round(ground - fy));
    x += w / 2 + 14;
  }

  // Spielszene
  const lw = Math.max(160, Math.floor(scene.clientWidth / 2)), lh = Math.max(140, Math.floor(scene.clientHeight / 2));
  if (scene.width !== lw || scene.height !== lh || !grass) {
    scene.width = lw;
    scene.height = lh;
    grass = makeGrass(lw, lh);
  }
  sg.imageSmoothingEnabled = false;
  sg.drawImage(grass, 0, 0);
  const items: [number, () => void][] = [];
  const nx = lw * 0.2, ny = lh * 0.7;
  items.push([ny, () => {
    shadow(sg, nx, ny, 11);
    sg.drawImage(figureSprite({ ...defaultLook('m'), weapon: 'club', shield: 'round' }, 'idle', 0, 1), Math.round(nx) - OX, Math.round(ny) - OY);
  }]);
  const walkers: [string, number, number, number][] = [['glibber', 0.42, 0.45, 22], ['glibber', 0.5, 0.78, 18], ['moosglibber', 0.62, 0.55, 26], ['bachglibber', 0.38, 0.88, 20]];
  walkers.forEach(([id, ax, ay, r], k) => {
    const period = 7000 + k * 1300, phase = (t + k * 2100) % period, moving = phase < period * 0.62;
    const a = ((t + k * 2100) / period) * Math.PI * 2 * 0.62 + k * 2;
    const px = lw * ax + Math.cos(a) * r, py = lh * ay + Math.sin(a) * r * 0.55;
    const d8 = (Math.round(Math.atan2(-Math.sin(a), Math.cos(a) * 0.55) / (Math.PI / 4)) + 8) % 8;
    const img = moving ? sprite(id, 'move', frameAt(id, 'move', t + k * 170), d8) : sprite(id, 'idle', frameAt(id, 'idle', t + k * 400), d8);
    const [fx, fy] = footOf(id);
    items.push([py, () => {
      shadow(sg, px, py, 9 * GLIBBER_KINDS[id].scale);
      sg.drawImage(img, Math.round(px - fx), Math.round(py - fy));
    }]);
  });
  // Urglibber wabert am Rand der Lichtung
  const ux = lw * 0.82, uy = lh * 0.62, [ufx, ufy] = footOf('urglibber');
  items.push([uy, () => {
    shadow(sg, ux, uy, 30);
    sg.drawImage(sprite('urglibber', 'idle', frameAt('urglibber', 'idle', t), 7), Math.round(ux - ufx), Math.round(uy - ufy));
  }]);
  items.sort((p, q) => p[0] - q[0]).forEach(([, fn]) => fn());
  if (!reduce) requestAnimationFrame(frame);
}
buildRows();
requestAnimationFrame(frame);
