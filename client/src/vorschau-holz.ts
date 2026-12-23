// Vorschau der Holzwesen: Größenvergleich, Werte und Beute (Entwurf), Erscheinen aus dem Laub,
// Fähigkeiten, der Altknorr, jede Art in allen Haltungen und eine Szene im Knorrhain.
// Gebaut mit: npm run build:vorschau:holz

import { defaultLook } from '../../shared/src/look.js';
import { OX, OY, SH, SW, figureSprite } from './figure/compose.js';
import type { MonsterAnim, MonsterDef } from './figure/monsters.js';
import { HOLZ_KINDS, HOLZ_MONSTERS, type HolzId, holzPose } from './figure/wood.js';
import { type Figure, renderSprite } from './figure/render.js';

interface Info { name: string; level: number; hp: string; behaviour: string; area: string; special: string; loot: string; exp: string }
const INFO: Record<HolzId, Info> = {
  zweigling: { name: 'Zweigling', level: 7, hp: '190', behaviour: 'friedlich, trippelt umher, oft zu dritt', area: 'Knorrhain', special: 'Gruppe: Wer einen Zweigling angreift, hat bald alle Zweiglinge im Umkreis von 6 Feldern am Hals', loot: 'Trockenzweig 55 % · Apfel 10 % · Zweigkranz (Kopf) 0,8 % · Zweigkern 0,01 %', exp: '46 / 32' },
  eichling: { name: 'Eichling', level: 9, hp: '250', behaviour: 'friedlich, hält Abstand', area: 'Knorrhain, unter den Eichen', special: 'Wirft Eicheln aus bis zu 5 Feldern; kommt man näher, weicht er zurück', loot: 'Eichel 60 % · Eichelbrot (heilt 60 HP) 8 % · Eichelhut (Kopf) 0,6 % · Eichelkern 0,01 %', exp: '64 / 45' },
  rindenwicht: { name: 'Rindenwicht', level: 12, hp: '560', behaviour: 'greift an, wer ihm zu nahe kommt (3 Felder)', area: 'Knorrhain: Dickicht, Holzfällerlager', special: 'Dicke Rinde: sehr hohe Verteidigung, aber langsam; schlägt hart mit beiden Ästen', loot: 'Rindenstück 50 % · Baumharz 15 % · Rindenschild (Schild) 0,5 % · Rindenkern 0,01 %', exp: '128 / 90' },
  moosknorz: { name: 'Moosknorz', level: 14, hp: '760', behaviour: 'friedlich, döst viel', area: 'Knorrhain: am Laubtümpel', special: 'Wächst zusammen: Bleibt er 4 Sekunden unbehelligt, heilt er 3 % HP pro Sekunde', loot: 'Moospolster 55 % · Waldhonig (heilt 120 HP) 10 % · Moosmantel (Umhang) 0,4 % · Mooskern 0,01 %', exp: '170 / 120' },
  altknorr: { name: 'Der Altknorr', level: 22, hp: '11 000', behaviour: 'Familienboss, greift an', area: 'Knorrhain: an der Uralten Knorreiche, etwa alle 2 Stunden', special: 'Wurzelschlag: Wurzeln brechen in einer Linie aus dem Boden und halten 2 s fest · ruft Zweiglinge · Laubsturm rundum (trifft schlechter)', loot: 'Knorrholz 100 % (5–8) · Knorrkrone (Kopf) 3 % · Altknorrstab (Stab) 2 % · Herzholz 0,5 %', exp: '3 600 / 2 500' },
};
const ORDER = Object.keys(INFO) as HolzId[];
let key: HolzId = 'zweigling';

// ---------------------------------------------------------------- Bilder

const DEFS: Record<string, MonsterDef> = HOLZ_MONSTERS;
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
const sprite = (id: HolzId, anim: MonsterAnim, f: number, d: number): HTMLCanvasElement => cached(`${id}|${anim}|${f}|${d}`, () => DEFS[id].build(anim, f), d, DEFS[id].size);
const posed = (id: HolzId, name: string, o: Parameters<typeof holzPose>[1], d: number): HTMLCanvasElement => cached(`p|${id}|${name}|${d}`, () => holzPose(id, o), d, DEFS[id].size);
const footOf = (id: HolzId): [number, number] => {
  const z = DEFS[id]?.size;
  return z ? [z.originX, z.h - (SH - OY)] : [OX, OY];
};
const frameAt = (id: HolzId, anim: MonsterAnim, t: number): number => {
  const ms = DEFS[id].ms[anim], total = ms.reduce((a, b) => a + b, 0);
  let r = t % total;
  for (let i = 0; i < ms.length; i++) {
    if (r < ms[i]) return i;
    r -= ms[i];
  }
  return 0;
};
function shadow(g: CanvasRenderingContext2D, x: number, y: number, rx: number, alpha = 0.32): void {
  g.fillStyle = `rgba(40,34,24,${alpha})`;
  for (let dy = -2; dy <= 2; dy++) {
    const w = Math.round(rx * Math.sqrt(1 - (dy / 2.6) ** 2));
    g.fillRect(Math.round(x) - w, Math.round(y) + dy, w * 2, 1);
  }
}
const shadowSize = (id: HolzId): number => Math.round(HOLZ_KINDS[id].shadow * 3.6);
/** Waldboden mit Laub */
function makeGround(w: number, h: number, seed = 5): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#7c6648';
  g.fillRect(0, 0, w, h);
  let s = seed;
  const r = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < (w * h) / 22; i++) {
    const k = r();
    g.fillStyle = k > 0.8 ? '#b06c2e' : k > 0.62 ? '#a0843a' : k > 0.45 ? '#6a5338' : k > 0.38 ? '#5f7040' : '#8a7250';
    g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1 + (k > 0.7 ? 1 : 0), 1 + (r() > 0.6 ? 1 : 0));
  }
  return c;
}
/** fallende Blätter rund um (x, y) */
function leaves(g: CanvasRenderingContext2D, x: number, y: number, k: number, n = 14, spread = 18): void {
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, d = spread * ((i * 0.618) % 1 + 0.25);
    const px = x + Math.cos(a) * d + Math.sin(k * 6 + i) * 3, py = y - 30 + k * 30 + Math.sin(a) * d * 0.4;
    g.globalAlpha = Math.max(0, 1 - k * 0.8);
    g.fillStyle = ['#b8742e', '#c99a3a', '#6f8a3a', '#9a5a2a'][i % 4];
    g.fillRect(Math.round(px), Math.round(py), 2, 1);
  }
  g.globalAlpha = 1;
}
function leafPile(g: CanvasRenderingContext2D, x: number, y: number, k: number): void {
  const cols = ['#d08a3a', '#e0b048', '#a8642a', '#8a9a40', '#c87a30', '#f0c060'];
  for (let i = 0; i < 70; i++) {
    const a = i * 2.39996, d = 16 * k * Math.sqrt((i * 0.618) % 1);
    g.fillStyle = cols[i % cols.length];
    g.fillRect(Math.round(x + Math.cos(a) * d * 1.3), Math.round(y - 1 + Math.sin(a) * d * 0.4 - (1 - d / (16 * k + 0.01)) * 7 * k), 3, 2);
  }
}

// ---------------------------------------------------------------- Tabelle und Einzelansicht

document.getElementById('table')!.innerHTML =
  '<thead><tr><th>Art</th><th>Lvl</th><th>HP</th><th>Verhalten</th><th>Gebiet</th><th>Besonderheit</th><th>Beute (Entwurf)</th><th>EXP</th></tr></thead><tbody>' +
  ORDER.map((id) => {
    const i = INFO[id];
    return `<tr><td><b>${i.name}</b></td><td>${i.level}</td><td>${i.hp}</td><td>${i.behaviour}</td><td>${i.area}</td><td>${i.special}</td><td>${i.loot}</td><td>${i.exp}</td></tr>`;
  }).join('') +
  '</tbody>';

const vbOf = (id: HolzId): { w: number; h: number; top: number } => {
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
  atk = makeCells('rowAtk', ['Bereit', 'Ausholen', 'Schlag', 'Treffer']);
  hurt = makeCells('rowHurt', ['Getroffen', 'Nachzucken', 'Kippen 1', '2', '3', '4', 'Liegen']);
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
    const g = c.getContext('2d')!;
    g.drawImage(makeGround(w, h, i * 7 + boxId.length), 0, 0);
    draw(g);
    const s1 = document.createElement('span');
    s1.textContent = name;
    const s2 = document.createElement('small');
    s2.textContent = sub;
    cell.append(c, s1, s2);
    box.append(cell);
  });
}
const put = (g: CanvasRenderingContext2D, id: HolzId, img: HTMLCanvasElement, x: number, y: number, alpha = 1): void => {
  const [fx, fy] = footOf(id);
  shadow(g, x, y, shadowSize(id), 0.32 * alpha);
  g.globalAlpha = alpha;
  g.drawImage(img, Math.round(x - fx), Math.round(y - fy));
  g.globalAlpha = 1;
};
/** Aufrichten aus dem Laub: Bild von unten freilegen */
function rise(g: CanvasRenderingContext2D, id: HolzId, img: HTMLCanvasElement, x: number, y: number, t: number): void {
  const [fx, fy] = footOf(id);
  const sink = Math.round((1 - t) * 34);
  g.save();
  g.beginPath();
  g.rect(0, 0, g.canvas.width, y + 1);
  g.clip();
  g.drawImage(img, Math.round(x - fx), Math.round(y - fy + sink));
  g.restore();
}
const W0 = 96, H0 = 100, GY = 94;
strip('sprout', W0, H0, [0, 0.35, 0.7, 1].map((t, i) => [['Laub raschelt', 'ein Haufen bewegt sich', 'richtet sich auf', 'fertig'][i], '', (g) => {
  if (t > 0) rise(g, 'zweigling', sprite('zweigling', 'idle', 0, 1), OX, GY, t);
  leafPile(g, OX, GY, 1 - t * 0.6);
  if (t > 0 && t < 1) leaves(g, OX, GY, t, 10, 14);
}]));
const num = (g: CanvasRenderingContext2D, text: string, x: number, y: number, col: string): void => {
  g.font = 'bold 12px system-ui';
  g.fillStyle = '#2a1e10';
  g.fillText(text, x + 1, y + 1);
  g.fillStyle = col;
  g.fillText(text, x, y);
};
strip('powers', W0, H0, [
  ['Zweiglinge', 'kommen sich zu Hilfe', (g) => {
    put(g, 'zweigling', sprite('zweigling', 'hurt', 0, 1), 30, GY - 4);
    put(g, 'zweigling', sprite('zweigling', 'move', 2, 2), 66, GY - 12);
    put(g, 'zweigling', sprite('zweigling', 'move', 4, 2), 80, GY);
  }],
  ['Eichling', 'wirft aus 5 Feldern', (g) => {
    put(g, 'eichling', posed('eichling', 'wurf', { arm: 1 }, 2), 26, GY);
    g.fillStyle = '#8a5a2a';
    g.fillRect(60, 46, 4, 5);
    g.fillStyle = '#5c4026';
    g.fillRect(59, 44, 6, 2);
  }],
  ['Rindenwicht', 'dicke Rinde', (g) => {
    put(g, 'rindenwicht', sprite('rindenwicht', 'hurt', 1, 1), OX, GY);
    num(g, '3', 66, 30, '#f6efe0');
    num(g, '5', 22, 40, '#f6efe0');
  }],
  ['Moosknorz', 'wächst in Ruhe zusammen', (g) => {
    g.fillStyle = 'rgba(160,230,120,0.22)';
    g.beginPath();
    g.ellipse(OX, GY - 4, 40, 12, 0, 0, Math.PI * 2);
    g.fill();
    put(g, 'moosknorz', sprite('moosknorz', 'idle', 1, 1), OX, GY);
    num(g, '+23', 54, 30, '#9fe07a');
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
const hero = (pose: 'idle' | 'walk', f: number, d: number): HTMLCanvasElement => figureSprite({ ...defaultLook('m'), weapon: 'club' }, pose, f, d);
const drawThrow = loop('throw-anim', 300, 110, (g, t) => {
  // Eichling holt aus, wirft, die Eichel fliegt im Bogen zur Figur
  const [ph, k] = phase(t, [700, 260, 700, 900]);
  const ex = 250, px = 50, y = 100;
  g.drawImage(hero('idle', 0, 2), Math.round(px - OX), y - OY);
  if (ph === 0) put(g, 'eichling', posed('eichling', 'wurf', { arm: 1 }, 6), ex, y);
  else put(g, 'eichling', posed('eichling', 'nach', { arm: 2, lean: 0.2 }, 6), ex, y);
  if (ph === 2) {
    const x = lerp(ex - 14, px + 6, k), yy = y - 34 - Math.sin(k * Math.PI) * 34;
    g.fillStyle = '#8a5a2a';
    g.fillRect(Math.round(x) - 2, Math.round(yy), 4, 5);
    g.fillStyle = '#5c4026';
    g.fillRect(Math.round(x) - 3, Math.round(yy) - 2, 6, 2);
  }
  if (ph === 3 && k < 0.6) num(g, '18', px - 6, y - 60 - k * 16, '#ffffff');
});
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const drawBoss = loop('boss-anim', 460, 250, (g, t) => {
  // ausholen, aufschlagen, Wurzeln brechen in einer Linie hervor, dann kommen Zweiglinge
  const [ph, k] = phase(t, [900, 500, 1600, 2200]);
  const bx = 150, by = 232, px = 400;
  g.drawImage(hero('idle', 0, 6), Math.round(px - OX), by - 10 - OY);
  const arm = ph === 0 ? 1 : ph === 1 || ph === 2 ? 2 : 0;
  put(g, 'altknorr', posed('altknorr', `a${arm}`, { arm, lean: arm === 2 ? 0.12 : 0, rustle: ph === 3 ? Math.sin(t / 120) : 0 }, 2), bx, by);
  if (ph >= 1 && ph <= 2) {
    const reach = ph === 1 ? k : 1;
    for (let i = 0; i < 8; i++) {
      const rx = bx + 60 + i * 26, ry = by - 6 + (i % 2) * 4;
      if ((i + 1) / 8 > reach) break;
      const hgt = (ph === 2 ? 1 - Math.max(0, k - 0.7) / 0.3 : 1) * (10 + (i % 3) * 4);
      g.strokeStyle = '#5a3a22';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(rx, ry);
      g.quadraticCurveTo(rx + 5, ry - hgt * 0.6, rx - 2, ry - hgt);
      g.stroke();
      g.fillStyle = '#6a5034';
      g.fillRect(rx - 6, ry - 1, 12, 3);
    }
  }
  if (ph === 3) {
    leaves(g, bx, by - 120, k, 40, 90);
    [[60, 238], [250, 240]].forEach(([x, y], i) => {
      const s = Math.min(1, k * 1.6 - i * 0.3);
      if (s > 0) {
        rise(g, 'zweigling', sprite('zweigling', 'idle', 0, x < bx ? 2 : 6), x, y, s);
        leafPile(g, x, y, 1 - s * 0.6);
      }
    });
  }
});

// ---------------------------------------------------------------- Familienbild und Szene

const family = document.getElementById('family') as HTMLCanvasElement;
family.width = 760;
family.height = 220;
const fg = family.getContext('2d')!;
const famGround = makeGround(760, 220, 3);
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
  drawThrow(t);
  drawBoss(t);

  fg.imageSmoothingEnabled = false;
  fg.drawImage(famGround, 0, 0);
  const gy = 210;
  let x = 26;
  shadow(fg, x, gy, 11);
  fg.drawImage(novice, x - OX, gy - OY);
  x += 34;
  const widths: Record<HolzId, number> = { zweigling: 56, eichling: 56, rindenwicht: 90, moosknorz: 80, altknorr: 220 };
  for (const id of ORDER) {
    x += widths[id] / 2;
    put(fg, id, sprite(id, 'idle', frameAt(id, 'idle', t + x * 9), 1), x, gy);
    x += widths[id] / 2 + 16;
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
  const nx = lw * 0.15, ny = lh * 0.8;
  items.push([ny, () => {
    shadow(sg, nx, ny, 11);
    sg.drawImage(hero('idle', 0, 2), Math.round(nx - OX), Math.round(ny - OY));
  }]);
  [[0.45, 0.55, 0.12], [0.55, 0.68, 0.09], [0.4, 0.72, 0.07]].forEach(([ax, ay, rr], i) => {
    const a = (t / (6000 + i * 1300)) * Math.PI * 2 + i * 2;
    const px = lw * ax + Math.cos(a) * lw * rr, py = lh * ay + Math.sin(a) * lh * rr * 0.5;
    const d8 = Math.cos(a) > 0 ? 6 : 2;
    items.push([py, () => put(sg, 'zweigling', sprite('zweigling', 'move', frameAt('zweigling', 'move', t + i * 200), d8), px, py)]);
  });
  const ex = lw * 0.75, ey = lh * 0.62;
  items.push([ey, () => put(sg, 'eichling', sprite('eichling', 'idle', frameAt('eichling', 'idle', t), 2), ex, ey)]);
  const mx = lw * 0.8, my = lh * 0.3;
  items.push([my, () => put(sg, 'moosknorz', sprite('moosknorz', 'idle', frameAt('moosknorz', 'idle', t), 1), mx, my)]);
  items.sort((p, q) => p[0] - q[0]).forEach(([, fn]) => fn());
  if (!reduce) requestAnimationFrame(frame);
}
buildRows();
requestAnimationFrame(frame);
