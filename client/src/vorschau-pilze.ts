// Vorschau der Pilzfamilie: Größenvergleich, Werte und Beute (Entwurf), Wachsen aus dem Boden,
// Sporenwolke, Tarnung des Hutlings, die Fähigkeiten der Großen, der Myzelkönig, jede Art in allen
// Haltungen und eine Szene am Pilzkreis.
// Gebaut mit: npm run build:vorschau:pilze

import { defaultLook } from '../../shared/src/look.js';
import { OX, OY, SH, SW, figureSprite } from './figure/compose.js';
import type { MonsterAnim, MonsterDef } from './figure/monsters.js';
import { PILZ_KINDS, PILZ_MONSTERS, buildPilz } from './figure/mushrooms.js';
import { type Figure, renderSprite } from './figure/render.js';

interface Info { name: string; level: number; hp: string; behaviour: string; area: string; special: string; loot: string; exp: string }
const INFO: Record<string, Info> = {
  sporling: { name: 'Sporling', level: 4, hp: '110', behaviour: 'friedlich, hüpft umher', area: 'Moderbruch: Pilzkreis, Pilzgrund', special: 'Sporenwolke: Wer ihn trifft, bekommt Sporen ab und trifft kurz schlechter', loot: 'Sporenbeutel 55 % · Pilzstiel 20 % · Pilzhut (Kopf) 0,5 % · Sporlingskern 0,01 %', exp: '17 / 12' },
  hutling: { name: 'Hutling', level: 6, hp: '200', behaviour: 'getarnt, greift an, wer ihm zu nahe kommt', area: 'Moderbruch: Pilzgrund', special: 'Tarnung: steht still wie ein gewöhnlicher Pilz und springt erst auf, wenn man auf 2 Felder herankommt', loot: 'Hutlingskappe 50 % · Steinpilz (heilt 40 HP) 15 % · Hutschild 0,5 % · Hutlingskern 0,01 %', exp: '34 / 24' },
  giftling: { name: 'Giftling', level: 10, hp: '340', behaviour: 'greift an', area: 'Pilzwelt', special: 'Treffer vergiften: ein paar Sekunden lang Schaden', loot: 'Giftsporen 50 % · Pilzstiel 30 % · Giftlingskappe (Kopf) 0,5 % · Giftkern 0,01 %', exp: '80 / 56' },
  leuchtling: { name: 'Leuchtling', level: 12, hp: '380', behaviour: 'friedlich, leuchtet im Dunkeln', area: 'Pilzwelt', special: 'Heilt alle 6 Sekunden Pilze in der Nähe – zuerst erledigen', loot: 'Leuchtstaub 50 % · Leuchtpilz-Anhänger (Accessoire) 0,4 % · Leuchtkern 0,01 %', exp: '110 / 78' },
  morchling: { name: 'Morchling', level: 15, hp: '650', behaviour: 'greift an', area: 'Pilzwelt (tiefer)', special: 'Wurzeln schießen aus dem Boden und halten eine Figur 2 Sekunden fest', loot: 'Morchel (heilt 90 HP) 30 % · Wurzelfaser 50 % · Wurzelstiefel (Schuhe) 0,4 % · Morchelkern 0,01 %', exp: '190 / 135' },
  myzelkoenig: { name: 'Der Myzelkönig', level: 24, hp: '12 500', behaviour: 'Familienboss', area: 'Pilzwelt, etwa alle 2 Stunden', special: 'Sporensturm rundum (schlechter treffen, Gift); lässt Sporlinge aus dem Boden wachsen; ab halber HP überzieht Myzel den Boden und hält fest', loot: 'Sporenbeutel 100 % (5–8) · Myzelkrone (Kopf) 3 % · Königskern 0,5 %', exp: '4 300 / 2 900' },
};
const ORDER = Object.keys(INFO);
let key = 'sporling';

// ---------------------------------------------------------------- Bilder

const DEFS: Record<string, MonsterDef> = PILZ_MONSTERS;
const cache = new Map<string, HTMLCanvasElement>();
function cached(ck: string, make: () => Figure, dir8: number, size?: MonsterDef['size']): HTMLCanvasElement {
  let c = cache.get(ck);
  if (c) return c;
  const i = ((dir8 % 8) + 8) % 8, view = i <= 4 ? i : 8 - i, mirror = i > 4;
  const base = renderSprite(make(), view, size ?? {});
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
const sprite = (id: string, anim: MonsterAnim, f: number, d: number): HTMLCanvasElement => cached(`${id}|${anim}|${f}|${d}`, () => DEFS[id].build(anim, f), d, DEFS[id].size);
const sproutImg = (id: string, t: number, d = 1): HTMLCanvasElement => cached(`sp|${id}|${t}|${d}`, () => buildPilz(PILZ_KINDS[id], 'idle', 0, { sprout: t }), d, DEFS[id].size);
const hiddenImg = (id: string, d = 1): HTMLCanvasElement => cached(`hid|${id}|${d}`, () => buildPilz(PILZ_KINDS[id], 'idle', 0, { hidden: true }), d, DEFS[id].size);
const footOf = (id: string): [number, number] => {
  const z = DEFS[id]?.size;
  return z ? [z.originX, z.h - (SH - OY)] : [OX, OY];
};
const frameAt = (id: string, anim: MonsterAnim, t: number): number => {
  const ms = DEFS[id].ms[anim], total = ms.reduce((a, b) => a + b, 0);
  let r = t % total;
  for (let i = 0; i < ms.length; i++) {
    if (r < ms[i]) return i;
    r -= ms[i];
  }
  return 0;
};
function shadow(g: CanvasRenderingContext2D, x: number, y: number, rx: number, alpha = 0.32): void {
  g.fillStyle = `rgba(40,46,30,${alpha})`;
  for (let dy = -2; dy <= 2; dy++) {
    const w = Math.round(rx * Math.sqrt(1 - (dy / 2.6) ** 2));
    g.fillRect(Math.round(x) - w, Math.round(y) + dy, w * 2, 1);
  }
}
const shadowSize = (id: string): number => Math.round(PILZ_KINDS[id].scale * 3.4 * PILZ_KINDS[id].capW);
function makeGround(w: number, h: number, seed = 5): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#6f7d55';
  g.fillRect(0, 0, w, h);
  let s = seed;
  const r = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < (w * h) / 36; i++) {
    const k = r();
    g.fillStyle = k > 0.75 ? '#5f6c48' : k > 0.5 ? '#83905f' : k > 0.42 ? '#7a6248' : '#687650';
    g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1 + (k > 0.9 ? 1 : 0), 1 + (r() > 0.7 ? 1 : 0));
  }
  return c;
}
/** Sporenwolke: helle Pünktchen, die aufsteigen und sich verteilen. */
function spores(g: CanvasRenderingContext2D, x: number, y: number, k: number, col = '#f1e4b0', n = 26, spread = 16): void {
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, d = spread * (0.2 + k) * ((i * 0.618) % 1 + 0.3);
    g.globalAlpha = Math.max(0, 1 - k * 0.9);
    g.fillStyle = i % 3 ? col : '#ffffff';
    g.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y - 14 - k * 16 + Math.sin(a) * d * 0.5), i % 4 ? 1 : 2, i % 4 ? 1 : 2);
  }
  g.globalAlpha = 1;
}

// ---------------------------------------------------------------- Tabelle und Einzelansicht

document.getElementById('table')!.innerHTML =
  '<thead><tr><th>Art</th><th>Lvl</th><th>HP</th><th>Verhalten</th><th>Gebiet</th><th>Besonderheit</th><th>Beute (Entwurf)</th><th>EXP</th></tr></thead><tbody>' +
  ORDER.map((id) => {
    const i = INFO[id];
    return `<tr><td><b>${i.name}</b></td><td>${i.level}</td><td>${i.hp}</td><td>${i.behaviour}</td><td>${i.area}</td><td>${i.special}</td><td>${i.loot}</td><td>${i.exp}</td></tr>`;
  }).join('') +
  '</tbody>';

const vbOf = (id: string): { w: number; h: number; top: number } => {
  const z = DEFS[id].size;
  return z ? { w: z.w, h: z.h - 10, top: 0 } : { w: SW, h: 100, top: 0 };
};
function makeCells(rowId: string, names: string[]): HTMLCanvasElement[] {
  const row = document.getElementById(rowId)!;
  row.innerHTML = '';
  const VB = vbOf(key);
  return names.map((n) => {
    const cell = document.createElement('div');
    cell.className = 'cell';
    const c = document.createElement('canvas');
    c.width = VB.w;
    c.height = VB.h;
    c.style.aspectRatio = `${VB.w} / ${VB.h}`;
    c.style.maxWidth = `${VB.w * 3}px`;
    c.setAttribute('aria-label', n);
    const s = document.createElement('span');
    s.textContent = n;
    cell.append(c, s);
    row.append(cell);
    return c;
  });
}
function drawCell(c: HTMLCanvasElement, img: HTMLCanvasElement, alpha = 1): void {
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, c.width, c.height);
  const VB = vbOf(key), [fx, fy] = footOf(key);
  shadow(g, fx, fy - VB.top, shadowSize(key), 0.32 * alpha);
  g.globalAlpha = alpha;
  g.drawImage(img, 0, -VB.top);
  g.globalAlpha = 1;
}
const VIEWS = ['Vorn', 'Schräg vorn', 'Seite', 'Schräg hinten', 'Hinten'];
let idle: HTMLCanvasElement[] = [], move: HTMLCanvasElement[] = [], atk: HTMLCanvasElement[] = [], hurt: HTMLCanvasElement[] = [];
function buildRows(): void {
  idle = makeCells('rowIdle', VIEWS);
  move = makeCells('rowMove', VIEWS);
  atk = makeCells('rowAtk', ['Bereit', 'Ausholen', 'Kopfstoß', 'Treffer']);
  hurt = makeCells('rowHurt', ['Getroffen', 'Nachzucken', 'Welken 1', '2', '3', '4', 'Liegen']);
  const i = INFO[key];
  document.getElementById('facts')!.innerHTML = ([['Level', String(i.level)], ['HP', i.hp], ['Verhalten', i.behaviour], ['EXP', i.exp]] as const).map(([a, b]) => `<span class="fact">${a}: <b>${b}</b></span>`).join('');
}
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
{
  const box = document.getElementById('kinds')!;
  for (const id of ORDER) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `${INFO[id].name} (${INFO[id].level})`;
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

// ---------------------------------------------------------------- Abläufe

function strip(boxId: string, w: number, h: number, steps: [string, string, (g: CanvasRenderingContext2D) => void][]): void {
  const box = document.getElementById(boxId)!;
  steps.forEach(([name, sub, draw], i) => {
    if (i > 0) {
      const a = document.createElement('div');
      a.className = 'arrow';
      a.textContent = '→';
      a.setAttribute('aria-hidden', 'true');
      box.append(a);
    }
    const cell = document.createElement('div');
    cell.className = 'cell';
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.style.width = `${w * 1.25}px`;
    c.setAttribute('aria-label', name);
    draw(c.getContext('2d')!);
    const s1 = document.createElement('span');
    s1.textContent = name;
    const s2 = document.createElement('small');
    s2.textContent = sub;
    cell.append(c, s1, s2);
    box.append(cell);
  });
}
const put = (g: CanvasRenderingContext2D, id: string, img: HTMLCanvasElement, x: number, y: number, alpha = 1): void => {
  const [fx, fy] = footOf(id);
  shadow(g, x, y, shadowSize(id), 0.32 * alpha);
  g.globalAlpha = alpha;
  g.drawImage(img, Math.round(x - fx), Math.round(y - fy));
  g.globalAlpha = 1;
};
const W0 = 96, H0 = 100, GY = 94;
strip('sprout', W0, H0, [0.15, 0.4, 0.65, 0.85, 1].map((t, i) => [['Erde bricht auf', 'Spitze kommt', 'wächst', 'Hut öffnet sich', 'fertig'][i], '', (g) => (t < 1 ? g.drawImage(sproutImg('sporling', t), 0, GY - OY) : put(g, 'sporling', sprite('sporling', 'idle', 0, 1), OX, GY))]));
strip('spore', W0, H0, [
  ['Getroffen', 'zuckt zusammen', (g) => put(g, 'sporling', sprite('sporling', 'hurt', 0, 1), OX, GY)],
  ['Puff!', 'Sporen steigen auf', (g) => { put(g, 'sporling', sprite('sporling', 'hurt', 1, 1), OX, GY); spores(g, OX, GY, 0.2); }],
  ['Wolke', 'trifft kurz schlechter', (g) => { put(g, 'sporling', sprite('sporling', 'idle', 0, 1), OX, GY); spores(g, OX, GY, 0.6, '#f1e4b0', 36, 22); }],
]);
strip('hide', W0, H0, [
  ['Getarnt', 'wie ein normaler Pilz', (g) => put(g, 'hutling', hiddenImg('hutling'), OX, GY)],
  ['Zu nah!', 'auf 2 Felder', (g) => { put(g, 'hutling', hiddenImg('hutling'), OX, GY); g.fillStyle = '#ffe08a'; g.font = 'bold 14px system-ui'; g.fillText('!', OX - 3, 16); }],
  ['Aufgesprungen', 'Augen auf, Füße raus', (g) => put(g, 'hutling', sprite('hutling', 'move', 2, 1), OX, GY)],
  ['Angriff', 'Kopfstoß mit dem Hut', (g) => put(g, 'hutling', sprite('hutling', 'attack', 3, 2), OX - 6, GY)],
]);
strip('powers', W0, H0, [
  ['Giftling', 'Treffer vergiften', (g) => { put(g, 'giftling', sprite('giftling', 'attack', 3, 2), OX - 6, GY); spores(g, OX + 22, GY + 6, 0.35, '#9fe05a', 14, 8); }],
  ['Leuchtling', 'heilt Pilze ringsum', (g) => {
    g.fillStyle = 'rgba(150,220,255,0.18)';
    g.beginPath();
    g.ellipse(OX, GY - 2, 40, 12, 0, 0, Math.PI * 2);
    g.fill();
    put(g, 'leuchtling', sprite('leuchtling', 'idle', 1, 1), OX, GY);
    spores(g, OX, GY, 0.3, '#bfeaff', 16, 18);
  }],
  ['Morchling', 'Wurzeln halten fest', (g) => {
    put(g, 'morchling', sprite('morchling', 'attack', 2, 2), OX - 14, GY);
    g.strokeStyle = '#6a4a30';
    g.lineWidth = 2;
    for (const dx of [16, 24, 30]) {
      g.beginPath();
      g.moveTo(OX + dx, GY + 2);
      g.quadraticCurveTo(OX + dx + 4, GY - 10, OX + dx - 2, GY - 16);
      g.stroke();
    }
  }],
]);

/** Schleifen mit Waldboden */
function loop(id: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, t: number) => void): (t: number) => void {
  const c = document.getElementById(id) as HTMLCanvasElement;
  c.width = w;
  c.height = h;
  const bg = makeGround(w, h, id.length * 17);
  const g = c.getContext('2d')!;
  return (t) => {
    g.imageSmoothingEnabled = false;
    g.drawImage(bg, 0, 0);
    draw(g, t);
  };
}
const phase = (t: number, P: number[]): [number, number] => {
  const total = P.reduce((a, b) => a + b, 0);
  let r = t % total, ph = 0;
  while (r >= P[ph]) r -= P[ph++];
  return [ph, r / P[ph]];
};
const drawHide = loop('hide-anim', 240, 110, (g, t) => {
  // Figur läuft auf den getarnten Hutling zu, er springt auf und stößt zu
  const [ph, k] = phase(t, [2200, 500, 1200, 900]);
  const hx = 170, y = 100, px = ph === 0 ? 20 + k * 80 : 100;
  g.drawImage(figureSprite({ ...defaultLook('m'), weapon: 'club' }, ph === 0 ? 'walk' : 'idle', Math.floor(t / 90) % 8, 2), Math.round(px - OX), y - OY);
  if (ph === 0) put(g, 'hutling', hiddenImg('hutling', 6), hx, y);
  else if (ph === 1) put(g, 'hutling', sprite('hutling', 'move', Math.min(5, Math.floor(k * 6)), 6), hx, y);
  else if (ph === 2) put(g, 'hutling', sprite('hutling', 'move', frameAt('hutling', 'move', t), 6), hx - k * 22, y);
  else put(g, 'hutling', sprite('hutling', 'attack', Math.min(3, Math.floor(k * 5)), 6), hx - 22, y);
});
const drawBoss = loop('boss-anim', 420, 230, (g, t) => {
  // Sporensturm, dann wachsen Sporlinge rundherum aus dem Boden
  const [ph, k] = phase(t, [2000, 2600, 2400]);
  const bx = 210, by = 212;
  put(g, 'myzelkoenig', sprite('myzelkoenig', ph === 0 ? 'attack' : 'idle', ph === 0 ? Math.min(3, Math.floor(k * 5)) : frameAt('myzelkoenig', 'idle', t), 1), bx, by);
  if (ph === 0 && k > 0.5) spores(g, bx, by - 30, (k - 0.5) * 2, '#f6e9c0', 70, 70);
  if (ph >= 1) {
    const kk = ph === 1 ? k : 1;
    [[50, 200], [370, 204], [110, 222], [310, 224]].forEach(([x, y], i) => {
      const s = Math.min(1, Math.max(0, kk * 1.4 - i * 0.15));
      if (s >= 1) put(g, 'sporling', sprite('sporling', ph === 2 ? 'move' : 'idle', frameAt('sporling', ph === 2 ? 'move' : 'idle', t + i * 150), x < bx ? 2 : 6), x + (ph === 2 ? (bx - x) * k * 0.4 : 0), y);
      else if (s > 0) g.drawImage(sproutImg('sporling', Math.round(s * 10) / 10), Math.round(x - OX), Math.round(y - OY));
    });
  }
});

// ---------------------------------------------------------------- Familienbild und Szene

const family = document.getElementById('family') as HTMLCanvasElement;
family.width = 900;
family.height = 220;
const fg = family.getContext('2d')!;
const famGround = makeGround(900, 220, 3);
const scene = document.getElementById('scene') as HTMLCanvasElement;
const sg = scene.getContext('2d')!;
let sceneBg: HTMLCanvasElement | null = null;
const novice = figureSprite({ ...defaultLook('m'), weapon: 'club' }, 'idle', 0, 0);

const t0 = performance.now();
function frame(now: number): void {
  const t = reduce ? 0 : Math.max(0, now - t0);
  idle.forEach((c, v) => drawCell(c, sprite(key, 'idle', frameAt(key, 'idle', t), v)));
  move.forEach((c, v) => drawCell(c, sprite(key, 'move', frameAt(key, 'move', t), v)));
  atk.forEach((c, i) => drawCell(c, sprite(key, 'attack', i, 1)));
  hurt.forEach((c, i) => (i < 2 ? drawCell(c, sprite(key, 'hurt', i, 0)) : drawCell(c, sprite(key, 'die', i - 2, 1), i === 6 ? 0.55 : 1)));
  drawHide(t);
  drawBoss(t);

  fg.imageSmoothingEnabled = false;
  fg.drawImage(famGround, 0, 0);
  const gy = 210;
  let x = 26;
  shadow(fg, x, gy, 11);
  fg.drawImage(novice, x - OX, gy - OY);
  x += 34;
  const widths: Record<string, number> = { sporling: 82, hutling: 124, giftling: 120, leuchtling: 92, morchling: 80, myzelkoenig: 200 };
  for (const id of ORDER) {
    x += widths[id] / 2;
    put(fg, id, sprite(id, 'idle', frameAt(id, 'idle', t + x * 9), 1), x, gy);
    x += widths[id] / 2 + 12;
  }

  const lw = Math.max(160, Math.floor(scene.clientWidth / 2)), lh = Math.max(140, Math.floor(scene.clientHeight / 2));
  if (scene.width !== lw || scene.height !== lh || !sceneBg) {
    scene.width = lw;
    scene.height = lh;
    sceneBg = makeGround(lw, lh, 9);
  }
  sg.imageSmoothingEnabled = false;
  sg.drawImage(sceneBg, 0, 0);
  const items: [number, () => void][] = [];
  // Pilzkreis aus kleinen roten Pilzen
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2, px = lw * 0.55 + Math.cos(a) * lw * 0.22, py = lh * 0.55 + Math.sin(a) * lh * 0.22;
    items.push([py, () => {
      sg.fillStyle = '#e9dcc4';
      sg.fillRect(Math.round(px) - 1, Math.round(py) - 4, 2, 4);
      sg.fillStyle = i % 2 ? '#c0483a' : '#d8a050';
      sg.fillRect(Math.round(px) - 3, Math.round(py) - 6, 6, 3);
    }]);
  }
  const nx = lw * 0.15, ny = lh * 0.8;
  items.push([ny, () => {
    shadow(sg, nx, ny, 11);
    sg.drawImage(figureSprite({ ...defaultLook('m'), weapon: 'club' }, 'idle', 0, 2), Math.round(nx - OX), Math.round(ny - OY));
  }]);
  [[0.5, 0.5, 0.13], [0.62, 0.62, 0.1], [0.45, 0.66, 0.08]].forEach(([ax, ay, rr], i) => {
    const a = (t / (7000 + i * 1300)) * Math.PI * 2 + i * 2;
    const px = lw * ax + Math.cos(a) * lw * rr, py = lh * ay + Math.sin(a) * lh * rr * 0.5;
    const d8 = Math.cos(a) > 0 ? 6 : 2;
    items.push([py, () => put(sg, 'sporling', sprite('sporling', 'move', frameAt('sporling', 'move', t + i * 200), d8), px, py)]);
  });
  const hx = lw * 0.82, hy = lh * 0.4;
  items.push([hy, () => put(sg, 'hutling', hiddenImg('hutling'), hx, hy)]);
  items.sort((p, q) => p[0] - q[0]).forEach(([, fn]) => fn());
  if (!reduce) requestAnimationFrame(frame);
}
buildRows();
requestAnimationFrame(frame);
