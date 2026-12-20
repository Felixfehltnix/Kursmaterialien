// Vorschau für die Raupen-Familie: Größenvergleich, Werte und Beute, die Verwandlung von der Raupe
// über den Kokon zum Falter, jede Art einzeln in allen Haltungen und eine Spielszene.
// Gebaut mit: npm run build:vorschau:raupen

import { defaultLook } from '../../shared/src/look.js';
import { OX, OY, SH, SW, figureSprite } from './figure/compose.js';
import { INSECT_MONSTERS, RAUPE_KINDS, buildBorstenmutter, buildKokon, buildRaupe, buildRiesenkokon } from './figure/insects.js';
import { MONSTERS, type MonsterAnim, type MonsterDef } from './figure/monsters.js';
import { type Figure, renderSprite } from './figure/render.js';

// ---------------------------------------------------------------- Werte und Beute (Entwurf)

interface Info { name: string; level: number; hp: string; behaviour: string; area: string; special: string; loot: string; exp: string; size: string }
const INFO: Record<string, Info> = {
  stachelraupe: { name: 'Stachelraupe', level: 2, hp: '60', behaviour: 'friedlich, kriecht gemächlich', area: 'Wiesen', special: 'Kann sich selten einspinnen', loot: 'Raupenborste 65 % · Apfel 12 % · Seidenfaden 3 % · Raupenkern 0,01 %', exp: '9 / 6', size: '0,4 m' },
  distelraupe: { name: 'Distelraupe', level: 4, hp: '110', behaviour: 'friedlich', area: 'Wiesen am Waldrand', special: 'Kann sich selten einspinnen', loot: 'Distelborste 60 % · Distelblüte 15 % · Seidenfaden 4 % · Distelkern 0,01 %', exp: '18 / 13', size: '0,45 m' },
  rostraupe: { name: 'Rostraupe', level: 7, hp: '230', behaviour: 'friedlich, zäh', area: 'Waldrand, Dickicht', special: 'Kann sich selten einspinnen; hohe Ausdauer', loot: 'Rostborste 60 % · Harzklumpen 15 % · Stachelhandschuh 0,8 % · Rostkern 0,01 %', exp: '38 / 28', size: '0,5 m' },
  seidenkokon: { name: 'Seidenkokon', level: 5, hp: '200', behaviour: 'steht nur da und pulsiert, wehrt sich nie', area: 'zwischen Büschen am Waldrand', special: 'Sehr hohe Verteidigung, weicht nie aus; viel Job-EXP', loot: 'Seidenfaden 55 % · Kokonhülle 20 % · Seidenband 1 % · Kokonkern 0,01 %', exp: '14 / 26', size: '0,6 m' },
  borstenmutter: { name: 'Borstenmutter', level: 15, hp: '6 000 (gemeinsam für alle drei Gestalten)', behaviour: 'Familienboss; greift an, wer ihr zu nahe kommt', area: 'Lichtung am Waldrand, etwa alle 2 Stunden', special: 'Ruft Raupen herbei; Seidenspucke: klebriger Fleck, der kurz verlangsamt', loot: 'Seidenfaden 100 % (5–10) · Borstenkrone 3 % · Königinnenflügel 2 % · Mutterkern 0,5 %', exp: '2 400 / 1 600', size: 'etwa 1,9 m lang' },
  riesenkokon: { name: 'Riesenkokon', level: 15, hp: 'ab der Hälfte', behaviour: 'spinnt sich bei halber HP ein, etwa 20 s', area: '–', special: 'Nimmt nur ein Zehntel Schaden; 3–5 Raupen eilen zu Hilfe', loot: 'gemeinsam mit der Borstenmutter', exp: '–', size: 'etwa 1,6 m hoch' },
  daemmerkoenigin: { name: 'Dämmerkönigin', level: 15, hp: 'Rest', behaviour: 'schlüpft aus dem Riesenkokon, fliegt schnell', area: '–', special: 'Weicht oft aus; Flügelstaub: Figuren in der Nähe schlagen kurz öfter daneben', loot: 'gemeinsam mit der Borstenmutter', exp: '–', size: 'etwa 1,3 m Spannweite' },
  daemmerfalter: { name: 'Dämmerfalter', level: 9, hp: '260', behaviour: 'friedlich, flattert umher', area: 'nur aus geschlüpften Kokons, höchstens zwei zugleich', special: 'Weicht oft aus (hohe FLEE); schlägt zurück', loot: 'Falterstaub 60 % · Flügelschuppe 30 % · Dämmerflügel 2 % · Falterkern 0,05 %', exp: '120 / 90', size: '0,5 m Spannweite' },
};
const ORDER = Object.keys(INFO);
let key = 'stachelraupe';

// ---------------------------------------------------------------- Bilder

const DEFS: Record<string, MonsterDef> = { ...INSECT_MONSTERS, glibber: MONSTERS.glibber };
const cache = new Map<string, HTMLCanvasElement>();
/** Fertiges Bild in einer der acht Bildrichtungen, mit Effekten. */
function sprite(id: string, anim: MonsterAnim, f: number, dir8: number): HTMLCanvasElement {
  return cached(`${id}|${anim}|${f}|${dir8}`, () => DEFS[id].build(anim, f), dir8, DEFS[id].size);
}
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
  g.fillStyle = `rgba(52,66,38,${alpha})`;
  for (let dy = -2; dy <= 2; dy++) {
    const w = Math.round(rx * Math.sqrt(1 - (dy / 2.6) ** 2));
    g.fillRect(Math.round(x) - w, Math.round(y) + dy, w * 2, 1);
  }
}
/** Fußpunkt eines Bildes (große Gegner haben ein größeres Bild). */
const footOf = (id: string): [number, number] => {
  const s = DEFS[id].size;
  return s ? [s.originX, s.h - (SH - OY)] : [OX, OY];
};
const shadowSize = (id: string): number => (id === 'borstenmutter' ? 30 : id === 'riesenkokon' ? 20 : id === 'daemmerkoenigin' ? 14 : id === 'seidenkokon' ? 9 : id === 'daemmerfalter' ? 6 : 9 * (RAUPE_KINDS[id]?.scale ?? 1) * 0.8);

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

// ---------------------------------------------------------------- Einzelansicht

/** Ausschnitt der Einzelansicht: klein für die Familie, groß für den Boss. */
const vbOf = (id: string): { w: number; h: number; top: number } => {
  const s = DEFS[id].size;
  return s ? { w: s.w, h: s.h, top: 0 } : { w: SW, h: 64, top: SH - 64 };
};
function makeCells(rowId: string, names: string[], sub?: (i: number) => string): HTMLCanvasElement[] {
  const row = document.getElementById(rowId)!;
  row.innerHTML = '';
  const VB = vbOf(key);
  return names.map((n, i) => {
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
    if (sub) {
      const sm = document.createElement('small');
      sm.textContent = sub(i);
      cell.append(sm);
    }
    row.append(cell);
    return c;
  });
}
function drawCell(c: HTMLCanvasElement, img: HTMLCanvasElement, id = key, alpha = 1): void {
  const g = c.getContext('2d')!;
  const VB = vbOf(id), [fx, fy] = footOf(id);
  g.clearRect(0, 0, c.width, c.height);
  shadow(g, fx, fy - VB.top, shadowSize(id), 0.32 * alpha);
  g.globalAlpha = alpha;
  g.drawImage(img, 0, -VB.top);
  g.globalAlpha = 1;
}

const VIEWS = ['Vorn', 'Schräg vorn', 'Seite', 'Schräg hinten', 'Hinten'];
let idle: HTMLCanvasElement[] = [], move: HTMLCanvasElement[] = [], atk: HTMLCanvasElement[] = [], hurt: HTMLCanvasElement[] = [];
function buildRows(): void {
  const cocoon = key === 'seidenkokon' || key === 'riesenkokon', moth = key === 'daemmerfalter' || key === 'daemmerkoenigin';
  document.getElementById('hIdle')!.textContent = cocoon ? 'Pulsieren, fünf Richtungen' : moth ? 'Schweben, fünf Richtungen' : 'Im Stand, fünf Richtungen';
  document.getElementById('hMove')!.textContent = cocoon ? 'Bewegt sich nicht – pulsiert nur (Bild für Bild)' : moth ? 'Flattern' : 'Kriechen';
  idle = makeCells('rowIdle', VIEWS);
  move = cocoon ? makeCells('rowMove', ['Ruhe', 'Dehnen', 'Weit', 'Zurück', 'Ruhe']) : makeCells('rowMove', VIEWS);
  atk = makeCells('rowAtk', cocoon ? ['Greift nie an', '', '', ''] : ['Bereit', 'Ausholen', 'Vorstoßen', 'Treffer'], (i) => (cocoon ? '' : `${DEFS[key].ms.attack[i]} ms`));
  hurt = makeCells('rowHurt', ['Getroffen', 'Nachwackeln', 'Umfallen 1', '2', '3', '4', 'Liegen']);
  const i = INFO[key];
  const facts: [string, string][] = [['Level', String(i.level)], ['HP', i.hp], ['Verhalten', i.behaviour], ['EXP', i.exp], ['Größe', i.size]];
  document.getElementById('facts')!.innerHTML = facts.map(([a, b]) => `<span class="fact">${a}: <b>${b}</b></span>`).join('');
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

document.getElementById('table')!.innerHTML =
  '<thead><tr><th>Art</th><th>Lvl</th><th>HP</th><th>Verhalten</th><th>Gebiet</th><th>Besonderheit</th><th>Beute (Entwurf)</th><th>EXP</th></tr></thead><tbody>' +
  ORDER.map((id) => {
    const i = INFO[id];
    return `<tr><td><b>${i.name}</b></td><td>${i.level}</td><td>${i.hp}</td><td>${i.behaviour}</td><td>${i.area}</td><td>${i.special}</td><td>${i.loot}</td><td>${i.exp}</td></tr>`;
  }).join('') +
  '</tbody>';

// ---------------------------------------------------------------- Verwandlung

const stach = RAUPE_KINDS.stachelraupe;
const spinImg = (s: number): HTMLCanvasElement => cached(`spin|${s}`, () => buildRaupe(stach, 'idle', 0, s), 1);
const hatchImg = (h: number): HTMLCanvasElement => cached(`hatch|${h}`, () => buildKokon('idle', 0, h), 1);
const META: [string, () => HTMLCanvasElement, string][] = [
  ['Raupe', () => sprite('stachelraupe', 'idle', 0, 1), 'kriecht umher'],
  ['Aufrichten', () => spinImg(0.35), 'hält inne'],
  ['Einspinnen', () => spinImg(0.7), 'Seide von unten'],
  ['Kokon', () => sprite('seidenkokon', 'idle', 2, 1), 'pulsiert 5 Minuten'],
  ['Aufreißen', () => hatchImg(0.45), 'oben öffnet sich die Seide'],
  ['Schlüpfen', () => hatchImg(0.95), 'Flügel schieben sich heraus'],
  ['Falter', () => sprite('daemmerfalter', 'idle', 0, 1), 'flattert davon'],
];
{
  const box = document.getElementById('meta')!;
  META.forEach(([name, img, sub], i) => {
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
    c.width = SW;
    c.height = 70;
    c.setAttribute('aria-label', name);
    const g = c.getContext('2d')!;
    shadow(g, OX, OY - (SH - 70), i === 6 ? 6 : 8);
    g.drawImage(img(), 0, -(SH - 70));
    const s = document.createElement('span');
    s.textContent = name;
    const sm = document.createElement('small');
    sm.textContent = sub;
    cell.append(c, s, sm);
    box.append(cell);
  });
}
const metaCanvas = document.getElementById('meta-anim') as HTMLCanvasElement;
metaCanvas.width = 140;
metaCanvas.height = 80;
const metaGrass = makeGrass(140, 80);
/** Ablauf der Endlosschleife in Millisekunden: kriechen, einspinnen, pulsieren, schlüpfen, wegfliegen. */
const PHASES = [2000, 2600, 2400, 1800, 2600, 600];
function drawMeta(t: number): void {
  const total = PHASES.reduce((a, b) => a + b, 0);
  let r = t % total, ph = 0;
  while (r >= PHASES[ph]) r -= PHASES[ph++];
  const k = r / PHASES[ph];
  const g = metaCanvas.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.drawImage(metaGrass, 0, 0);
  const gx = 70, gy = 70;
  const put = (img: HTMLCanvasElement, x = gx, y = gy, sh = 8, alpha = 1): void => {
    shadow(g, x, y, sh, 0.32 * alpha);
    g.globalAlpha = alpha;
    g.drawImage(img, Math.round(x - OX), Math.round(y - OY));
    g.globalAlpha = 1;
  };
  if (ph === 0) put(sprite('stachelraupe', 'move', frameAt('stachelraupe', 'move', t), 2), gx - 30 + k * 30);
  else if (ph === 1) put(spinImg(Math.round(k * 10) / 10), gx);
  else if (ph === 2) put(sprite('seidenkokon', 'idle', frameAt('seidenkokon', 'idle', t), 1), gx, gy, 7);
  else if (ph === 3) put(hatchImg(Math.round(k * 10) / 10), gx, gy, 7);
  else if (ph === 4) {
    // Falter steigt aus dem leeren Kokon auf und fliegt davon; die Hülle sackt zusammen
    put(sprite('seidenkokon', 'die', Math.min(4, Math.floor(k * 6)), 1), gx, gy, 7, 1 - k * 0.6);
    put(sprite('daemmerfalter', 'move', frameAt('daemmerfalter', 'move', t), 2), gx + k * 46, gy - k * 22, 5);
  } else put(sprite('seidenkokon', 'die', 4, 1), gx, gy, 7, 0.4 * (1 - k));
}

// ---------------------------------------------------------------- Familienboss

/** Klebriger Seidenfleck am Boden (Seidenspucke). */
function splat(g: CanvasRenderingContext2D, x: number, y: number, r: number, alpha = 1): void {
  g.globalAlpha = alpha;
  g.fillStyle = '#efe6cf';
  for (let dy = -3; dy <= 3; dy++) {
    const w = Math.round(r * Math.sqrt(Math.max(0, 1 - (dy / 3.4) ** 2)) * (1 + 0.15 * Math.sin(dy * 2.1)));
    g.fillRect(Math.round(x) - w, Math.round(y) + dy, w * 2, 1);
  }
  g.fillStyle = '#d4c8a8';
  for (const [dx, dy] of [[-r - 3, -1], [r + 2, 1], [-2, -4], [r * 0.4, 3]]) g.fillRect(Math.round(x + dx), Math.round(y + dy), 2, 1);
  g.globalAlpha = 1;
}
/** Flügelstaub: helle, sinkende Pünktchen. */
function dust(g: CanvasRenderingContext2D, x: number, y: number, t: number, spread: number, n = 22): void {
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, k = ((t / 1400 + i * 0.37) % 1);
    const px = x + Math.cos(a) * spread * (0.3 + 0.7 * ((i * 0.618) % 1)), py = y + k * 34 - 10 + Math.sin(a) * 6;
    g.globalAlpha = 0.9 * (1 - k * 0.7);
    g.fillStyle = i % 3 ? '#e6c25e' : '#fff1c2';
    const sz = i % 4 === 0 ? 2 : 1;
    g.fillRect(Math.round(px), Math.round(py), sz, sz);
  }
  g.globalAlpha = 1;
}

const bossSpin = (s: number): HTMLCanvasElement => cached(`bspin|${s}`, () => buildBorstenmutter('idle', 0, s), 1, DEFS.borstenmutter.size);
const bossHatch = (h: number): HTMLCanvasElement => cached(`bhatch|${h}`, () => buildRiesenkokon('idle', 0, h), 1, DEFS.riesenkokon.size);
{
  const box = document.getElementById('boss-phases')!;
  const PH: [string, string, (g: CanvasRenderingContext2D) => void][] = [
    ['Borstenmutter', 'Phase 1, kriecht träge', (g) => g.drawImage(sprite('borstenmutter', 'idle', 0, 1), 0, -15)],
    ['Seidenspucke', 'klebt kurz fest', (g) => { splat(g, 120, 118, 9); g.drawImage(sprite('borstenmutter', 'attack', 3, 1), -14, -15); }],
    ['Einspinnen', 'bei halber HP', (g) => g.drawImage(bossSpin(0.7), 0, -15)],
    ['Riesenkokon', 'nimmt kaum Schaden', (g) => {
      g.drawImage(sprite('riesenkokon', 'idle', 2, 1), 0, -15);
      for (const [x, d] of [[22, 2], [138, 6]] as [number, number][]) g.drawImage(sprite('stachelraupe', 'move', 2, d), x - OX, 120 - OY);
    }],
    ['Aufreißen', 'die Königin schlüpft', (g) => g.drawImage(bossHatch(0.95), 0, -15)],
    ['Dämmerkönigin', 'Phase 2, schnell', (g) => g.drawImage(sprite('daemmerkoenigin', 'idle', 0, 1), 0, -15)],
    ['Flügelstaub', 'man schlägt öfter daneben', (g) => { g.drawImage(sprite('daemmerkoenigin', 'idle', 0, 7), 0, -15); dust(g, 80, 70, 600, 34, 40); }],
  ];
  PH.forEach(([name, sub, draw], i) => {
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
    c.width = 160;
    c.height = 130;
    c.setAttribute('aria-label', name);
    const g = c.getContext('2d')!;
    shadow(g, 80, 120, i === 3 || i === 4 ? 20 : i >= 5 ? 14 : 30);
    draw(g);
    const s1 = document.createElement('span');
    s1.textContent = name;
    const s2 = document.createElement('small');
    s2.textContent = sub;
    cell.append(c, s1, s2);
    box.append(cell);
  });
}

const bossScene = document.getElementById('boss-scene') as HTMLCanvasElement;
let bossGrass: HTMLCanvasElement | null = null;
/** Kampf als Endlosschleife: Phase 1 mit Spucke, Einspinnen, Kokon mit Helfern, Schlüpfen, Phase 2. */
const BOSS_PHASES = [5200, 2200, 5000, 1800, 6000];
function drawBossScene(t: number): void {
  const lw = Math.max(200, Math.floor(bossScene.clientWidth / 2)), lh = Math.max(130, Math.floor(bossScene.clientHeight / 2));
  if (bossScene.width !== lw || bossScene.height !== lh || !bossGrass) {
    bossScene.width = lw;
    bossScene.height = lh;
    bossGrass = makeGrass(lw, lh);
  }
  const g = bossScene.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.drawImage(bossGrass, 0, 0);
  const total = BOSS_PHASES.reduce((a, b) => a + b, 0);
  let r = t % total, ph = 0;
  while (r >= BOSS_PHASES[ph]) r -= BOSS_PHASES[ph++];
  const k = r / BOSS_PHASES[ph];
  const bx = lw * 0.62, by = lh * 0.72, [bfx, bfy] = footOf('borstenmutter');
  const players: [number, number, number][] = [[lw * 0.22, lh * 0.7, 2], [lw * 0.3, lh * 0.9, 1]];
  const items: [number, () => void][] = [];
  for (const [px, py, d] of players) {
    items.push([py, () => {
      shadow(g, px, py, 11);
      g.drawImage(figureSprite({ ...defaultLook(d === 2 ? 'm' : 'f'), weapon: 'club' }, 'idle', 0, d), Math.round(px) - OX, Math.round(py) - OY);
    }]);
  }
  const boss = (id: string, img: HTMLCanvasElement, x = bx, y = by, alpha = 1): void => {
    items.push([y, () => {
      shadow(g, x, y, shadowSize(id), 0.32 * alpha);
      g.globalAlpha = alpha;
      g.drawImage(img, Math.round(x - bfx), Math.round(y - bfy));
      g.globalAlpha = 1;
    }]);
  };
  if (ph === 0) {
    // kriecht ein Stück, spuckt dann Seide vor die Figuren
    const spit = k > 0.45;
    boss('borstenmutter', spit && k < 0.62 ? sprite('borstenmutter', 'attack', Math.min(3, Math.floor((k - 0.45) * 24)), 6) : sprite('borstenmutter', 'move', frameAt('borstenmutter', 'move', t), 6), bx + (1 - Math.min(1, k * 2)) * 18);
    if (k > 0.58) splat(g, lw * 0.25, lh * 0.76, 10, Math.min(1, (k - 0.58) * 8));
  } else if (ph === 1) boss('borstenmutter', bossSpin(Math.round(k * 10) / 10));
  else if (ph === 2) {
    boss('riesenkokon', sprite('riesenkokon', 'idle', frameAt('riesenkokon', 'idle', t), 1));
    // Helfer kriechen auf die Figuren zu
    [[0.95, 0.55], [0.9, 0.95], [0.45, 0.5]].forEach(([ax, ay], i) => {
      const x = lw * ax - k * (lw * ax - lw * 0.32) * 0.7, y = lh * ay + (lh * 0.78 - lh * ay) * k * 0.5;
      const id = ['stachelraupe', 'distelraupe', 'stachelraupe'][i];
      items.push([y, () => {
        shadow(g, x, y, shadowSize(id));
        g.drawImage(sprite(id, 'move', frameAt(id, 'move', t + i * 200), 6), Math.round(x - OX), Math.round(y - OY));
      }]);
    });
  } else if (ph === 3) boss('riesenkokon', bossHatch(Math.round(k * 10) / 10));
  else {
    boss('riesenkokon', sprite('riesenkokon', 'die', 4, 1), bx, by, Math.max(0, 1 - k * 3));
    // die Königin schwebt über den Figuren und streut Flügelstaub
    const a = (t / 4200) * Math.PI * 2;
    const qx = lw * 0.42 + Math.sin(a) * lw * 0.12, qy = lh * 0.68 + Math.sin(a * 2) * 6;
    items.push([qy, () => {
      shadow(g, qx, qy, 14, 0.24);
      g.drawImage(sprite('daemmerkoenigin', 'move', frameAt('daemmerkoenigin', 'move', t), Math.cos(a) > 0 ? 6 : 2), Math.round(qx - bfx), Math.round(qy - bfy));
    }]);
    if (k > 0.3) items.push([lh, () => dust(g, lw * 0.26, lh * 0.62, t, 30, 46)]);
  }
  items.sort((p, q) => p[0] - q[0]).forEach(([, fn]) => fn());
}

// ---------------------------------------------------------------- Familienbild und Szene

const novice = figureSprite({ ...defaultLook('m'), weapon: 'club' }, 'idle', 0, 0);
const family = document.getElementById('family') as HTMLCanvasElement;
family.width = 460;
family.height = 110;
const fg = family.getContext('2d')!;
const familyGrass = makeGrass(family.width, family.height);
const scene = document.getElementById('scene') as HTMLCanvasElement;
const sg = scene.getContext('2d')!;
let grass: HTMLCanvasElement | null = null;

const t0 = performance.now();
function frame(now: number): void {
  const t = reduce ? 0 : Math.max(0, now - t0);
  const cocoon = key === 'seidenkokon' || key === 'riesenkokon';
  idle.forEach((c, v) => drawCell(c, sprite(key, 'idle', frameAt(key, 'idle', t), v)));
  if (cocoon) move.forEach((c, i) => drawCell(c, sprite(key, 'idle', [0, 1, 2, 3, 0][i], 1)));
  else move.forEach((c, v) => drawCell(c, sprite(key, 'move', frameAt(key, 'move', t), v)));
  atk.forEach((c, i) => drawCell(c, cocoon ? sprite(key, 'idle', i, 1) : sprite(key, 'attack', i, 1)));
  hurt.forEach((c, i) => (i < 2 ? drawCell(c, sprite(key, 'hurt', i, 0)) : drawCell(c, sprite(key, 'die', i - 2, 1), key, i === 6 ? 0.55 : 1)));
  drawMeta(t);
  drawBossScene(t);

  // Familie im Größenvergleich
  fg.imageSmoothingEnabled = false;
  fg.drawImage(familyGrass, 0, 0);
  const ground = 100;
  let x = 26;
  const line: [string, number][] = [['glibber', 34], ['stachelraupe', 52], ['distelraupe', 56], ['rostraupe', 60], ['seidenkokon', 44], ['daemmerfalter', 60]];
  shadow(fg, x, ground, 11);
  fg.drawImage(novice, x - OX, ground - OY);
  x += 40;
  for (const [id, w] of line) {
    x += w / 2;
    shadow(fg, x, ground, id === 'glibber' ? 12 : shadowSize(id));
    fg.drawImage(sprite(id, 'idle', id === 'daemmerfalter' ? 0 : frameAt(id, 'idle', t + x * 13), id === 'glibber' ? 0 : 1), Math.round(x - OX), Math.round(ground - OY));
    x += w / 2 + 8;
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
  const nx = lw * 0.2, ny = lh * 0.72;
  items.push([ny, () => {
    shadow(sg, nx, ny, 11);
    sg.drawImage(figureSprite({ ...defaultLook('m'), weapon: 'club' }, 'idle', 0, 1), Math.round(nx) - OX, Math.round(ny) - OY);
  }]);
  const crawlers: [string, number, number, number][] = [['stachelraupe', 0.42, 0.5, 20], ['stachelraupe', 0.55, 0.85, 16], ['distelraupe', 0.66, 0.6, 22], ['rostraupe', 0.36, 0.9, 18]];
  crawlers.forEach(([id, ax, ay, r], k) => {
    const period = 9000 + k * 1500, phase = (t + k * 2100) % period, moving = phase < period * 0.6;
    const a = ((t + k * 2100) / period) * Math.PI * 2 * 0.6 + k * 2;
    const px = lw * ax + Math.cos(a) * r, py = lh * ay + Math.sin(a) * r * 0.55;
    const d8 = (Math.round(Math.atan2(-Math.sin(a), Math.cos(a) * 0.55) / (Math.PI / 4)) + 8) % 8;
    const img = moving ? sprite(id, 'move', frameAt(id, 'move', t + k * 170), d8) : sprite(id, 'idle', frameAt(id, 'idle', t + k * 400), d8);
    items.push([py, () => {
      shadow(sg, px, py, shadowSize(id));
      sg.drawImage(img, Math.round(px - OX), Math.round(py - OY));
    }]);
  });
  const kx = lw * 0.84, ky = lh * 0.42;
  items.push([ky, () => {
    shadow(sg, kx, ky, 7);
    sg.drawImage(sprite('seidenkokon', 'idle', frameAt('seidenkokon', 'idle', t), 1), Math.round(kx - OX), Math.round(ky - OY));
  }]);
  // Falter: große, ruhige Achterschleife über der Wiese
  const fa = (t / 6500) * Math.PI * 2;
  const fx = lw * 0.62 + Math.sin(fa) * lw * 0.22, fy = lh * 0.4 + Math.sin(fa * 2) * lh * 0.12;
  const fd = (Math.round(Math.atan2(-Math.cos(fa * 2) * 0.24, Math.cos(fa) * 0.22) / (Math.PI / 4)) + 8) % 8;
  items.push([fy, () => {
    shadow(sg, fx, fy, 5, 0.22);
    sg.drawImage(sprite('daemmerfalter', 'move', frameAt('daemmerfalter', 'move', t), fd), Math.round(fx - OX), Math.round(fy - OY));
  }]);
  items.sort((p, q) => p[0] - q[0]).forEach(([, fn]) => fn());
  if (!reduce) requestAnimationFrame(frame);
}
buildRows();
requestAnimationFrame(frame);
