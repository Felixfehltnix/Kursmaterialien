// Vorschau für die beiden Käferfamilien (Kullerkäfer und Kugelkäfer, je vier Arten mit Boss):
// Größenvergleich, Werte und Beute, Ausgraben und Wandern unter der Erde, Ballen- und Rollangriffe,
// die Bosse, jede Art in allen Haltungen und eine Szene im Totholz.
// Gebaut mit: npm run build:vorschau:kaefer

import { defaultLook } from '../../shared/src/look.js';
import { KAEFER_KINDS, KAEFER_MONSTERS, ballRadius, buildBall, buildBallBurst, buildKaefer, buildMoosball } from './figure/beetles.js';
import { OX, OY, SH, SW, figureSprite } from './figure/compose.js';
import { INSECT_MONSTERS } from './figure/insects.js';
import { MONSTERS, type MonsterAnim, type MonsterDef } from './figure/monsters.js';
import { type Figure, renderSprite } from './figure/render.js';

// ---------------------------------------------------------------- Werte und Beute (Entwurf)

interface Info { name: string; level: number; hp: string; behaviour: string; area: string; special: string; loot: string; exp: string; size: string }
const INFO: Record<string, Info> = {
  kullerkaefer: { name: 'Kullerkäfer', level: 4, hp: '120', behaviour: 'friedlich, schiebt sein Moosbällchen umher', area: 'Moderbruch, Totholzlichtung', special: 'Lässt bei einem Treffer das Bällchen fallen und flüchtet kurz; holt es danach zurück', loot: 'Moosbällchen 60 % · Chitinsplitter 25 % · Apfel 8 % · Kullerkern 0,01 %', exp: '18 / 13', size: '0,35 m' },
  mooswaelzer: { name: 'Mooswälzer', level: 10, hp: '360', behaviour: 'greift an, wer ihm zu nahe kommt', area: 'Käferwald (später)', special: 'Ballenstoß: rollt seinen Ballen in gerader Linie auf dich zu, ein Treffer verlangsamt kurz', loot: 'Wälzerballen 50 % · Chitinsplitter 35 % · Moosbällchen 20 % · Wälzerkern 0,01 %', exp: '75 / 52', size: '0,6 m' },
  dornwaelzer: { name: 'Dornwälzer', level: 16, hp: '700', behaviour: 'greift an', area: 'später', special: 'Klettenballen: rollt einen Ballen voller Dornen; wer getroffen wird, blutet ein paar Sekunden', loot: 'Klette 50 % · Chitinsplitter 35 % · Dornenschild 0,5 % · Dornkern 0,01 %', exp: '210 / 150', size: '0,7 m' },
  alterwaelzer: { name: 'Der Alte Wälzer', level: 24, hp: '12 000', behaviour: 'Familienboss; greift an, wer ihm zu nahe kommt', area: 'Käferwald, etwa alle 2 Stunden', special: 'Mit Ballen nimmt er weniger Schaden und rollt ihn quer über die Lichtung; bei halber HP zerplatzt der Ballen, Kullerkäfer krabbeln heraus, er wird schneller', loot: 'Wälzerballen 100 % (3–5) · Wälzerhelm 3 % · Uralter Kern 0,5 %', exp: '4 200 / 2 800', size: 'etwa 1,1 m, Ballen 1,3 m' },
  kugelkaefer: { name: 'Kugelkäfer', level: 5, hp: '160', behaviour: 'friedlich, krabbelt bedächtig', area: 'Moderbruch, Totholzlichtung', special: 'Rollt sich bei wenig HP ein (ein paar Sekunden sehr hohe DEF), rollt weg und entrollt sich', loot: 'Panzerschale 55 % · Chitinsplitter 30 % · Chitinschild 0,5 % · Kugelkern 0,01 %', exp: '26 / 18', size: '0,45 m' },
  panzerkugler: { name: 'Panzerkugler', level: 11, hp: '400', behaviour: 'greift an, wer ihm zu nahe kommt', area: 'Käferwald (später)', special: 'Rollt sich schon bei Treffern kurz ein; Rollangriff: rollt eingerollt auf dich zu und stößt dich um', loot: 'Panzerplatte 50 % · Chitinsplitter 35 % · Chitinschild 0,8 % · Panzerkern 0,01 %', exp: '85 / 60', size: '0,55 m' },
  steinkugler: { name: 'Steinkugler', level: 17, hp: '780', behaviour: 'friedlich, sehr langsam', area: 'später', special: 'Panzer wie Stein: sehr hohe DEF; rollt eingerollt in langen Bahnen und überrollt alles im Weg', loot: 'Steinplatte 50 % · Chitinsplitter 35 % · Steinschild 0,5 % · Steinkern 0,01 %', exp: '230 / 165', size: '0,65 m' },
  kugelkoenig: { name: 'Der Kugelkönig', level: 25, hp: '13 000', behaviour: 'Familienboss; greift an, wer ihm zu nahe kommt', area: 'Käferwald, etwa alle 2 Stunden', special: 'Rollt als riesige Kugel durch die Lichtung; ruft Kugelkäfer, die sich zu einer Mauer einrollen; zerbricht man die Mauer nicht, rollt er hindurch', loot: 'Panzerplatte 100 % (3–5) · Königspanzer 3 % · Königskern 0,5 %', exp: '4 500 / 3 000', size: 'etwa 1,1 m' },
};
const FAMILY: Record<string, string> = { kullerkaefer: 'Kuller', mooswaelzer: 'Kuller', dornwaelzer: 'Kuller', alterwaelzer: 'Kuller', kugelkaefer: 'Kugel', panzerkugler: 'Kugel', steinkugler: 'Kugel', kugelkoenig: 'Kugel' };
const ORDER = Object.keys(INFO);
let key = 'kullerkaefer';

// ---------------------------------------------------------------- Bilder

const DEFS: Record<string, MonsterDef> = { ...KAEFER_MONSTERS, glibber: MONSTERS.glibber, stachelraupe: INSECT_MONSTERS.stachelraupe };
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
const sprite = (id: string, anim: MonsterAnim, f: number, dir8: number): HTMLCanvasElement => cached(`${id}|${anim}|${f}|${dir8}`, () => DEFS[id].build(anim, f), dir8, DEFS[id].size);
/** Fußpunkt eines Bildes (Bosse haben ein größeres Bild). */
const footOf = (id: string): [number, number] => {
  const z = DEFS[id]?.size;
  return z ? [z.originX, z.h - (SH - OY)] : [OX, OY];
};
const BIG = KAEFER_MONSTERS.alterwaelzer.size;
/** Beliebige Art mit Ballen schiebt (Ballen dreht sich mit), ohne Ballen, eingerollt, im Boden. */
const push = (id: string, f: number, d: number): HTMLCanvasElement => cached(`push|${id}|${f}|${d}`, () => buildKaefer(KAEFER_KINDS[id], 'move', f, { ballSpin: f * 0.9 }), d, DEFS[id].size);
const bare = (id: string, anim: MonsterAnim, f: number, d: number): HTMLCanvasElement => cached(`bare|${id}|${anim}|${f}|${d}`, () => buildKaefer(KAEFER_KINDS[id], anim, f, { ball: false }), d, DEFS[id].size);
const curlOf = (id: string, c: number, spin: number, d: number): HTMLCanvasElement => cached(`curlof|${id}|${c}|${spin}|${d}`, () => buildKaefer(KAEFER_KINDS[id], 'idle', 0, { curl: c, rollSpin: spin * 0.7 }), d, DEFS[id].size);
/** Rollender Ballen einer Art (Angriff). */
const rollBall = (id: string, s: number): HTMLCanvasElement => cached(`rb|${id}|${s}`, () => buildBall(KAEFER_KINDS[id].ballStyle ?? 'moss', ballRadius(KAEFER_KINDS[id]), s * 0.8), 2, DEFS[id].size);
const burst = (t: number): HTMLCanvasElement => cached(`burst|${t}`, () => buildBallBurst(ballRadius(KAEFER_KINDS.alterwaelzer), t), 2, BIG);
const kullerK = KAEFER_KINDS.kullerkaefer, kugelK = KAEFER_KINDS.kugelkaefer;
/** Kullerkäfer ohne Bällchen (nach dem Fallenlassen). */
const kullerBare = (anim: MonsterAnim, f: number, d: number): HTMLCanvasElement => cached(`kb|${anim}|${f}|${d}`, () => buildKaefer(kullerK, anim, f, { ball: false }), d);
/** Kullerkäfer schiebt: das Bällchen dreht sich mit. */
const kullerPush = (f: number, d: number): HTMLCanvasElement => cached(`kp|${f}|${d}`, () => buildKaefer(kullerK, 'move', f, { ballSpin: f * 0.9 }), d);
const ballImg = (s: number): HTMLCanvasElement => cached(`ball|${s}`, () => buildMoosball(s * 0.9), 2);
const curlImg = (c: number, spin: number, d: number): HTMLCanvasElement => cached(`curl|${c}|${spin}|${d}`, () => buildKaefer(kugelK, 'idle', 0, { curl: c, rollSpin: spin * 0.7 }), d);
const digImg = (id: string, t: number, d = 1): HTMLCanvasElement => cached(`dig|${id}|${t}|${d}`, () => buildKaefer(KAEFER_KINDS[id], 'idle', 0, { dig: t }), d);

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
  g.fillStyle = `rgba(52,52,34,${alpha})`;
  for (let dy = -2; dy <= 2; dy++) {
    const w = Math.round(rx * Math.sqrt(1 - (dy / 2.6) ** 2));
    g.fillRect(Math.round(x) - w, Math.round(y) + dy, w * 2, 1);
  }
}
const shadowSize = (id: string): number => (KAEFER_KINDS[id] ? Math.round(KAEFER_KINDS[id].scale * 6.6 + (KAEFER_KINDS[id].ballR ?? 0) * 2) : id === 'glibber' ? 12 : 9);

/** Waldboden: dunkles Moos, Laub und Erde. */
function makeGround(w: number, h: number, seed = 7): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#7d8a5e';
  g.fillRect(0, 0, w, h);
  let s = seed;
  const r = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < (w * h) / 36; i++) {
    const k = r();
    g.fillStyle = k > 0.75 ? '#6b7650' : k > 0.5 ? '#8f9b6b' : k > 0.42 ? '#8a6f4c' : '#74805a';
    g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1 + (k > 0.9 ? 1 : 0), 1 + (r() > 0.7 ? 1 : 0));
  }
  return c;
}

// ---------------------------------------------------------------- Einzelansicht

/** Ausschnitt der Einzelansicht: klein für die Familie, groß für die Bosse. */
const vbOf = (id: string): { w: number; h: number; top: number } => {
  const z = DEFS[id].size;
  return z ? { w: z.w, h: z.h - 10, top: 0 } : { w: SW, h: 64, top: SH - 64 };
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
    c.style.maxWidth = `${VB.w * 3}px`;
    c.style.aspectRatio = `${VB.w} / ${VB.h}`;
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
  g.clearRect(0, 0, c.width, c.height);
  const VB = vbOf(id), [fx, fy] = footOf(id);
  shadow(g, fx, fy - VB.top, shadowSize(id), 0.32 * alpha);
  g.globalAlpha = alpha;
  g.drawImage(img, 0, -VB.top);
  g.globalAlpha = 1;
}

const VIEWS = ['Vorn', 'Schräg vorn', 'Seite', 'Schräg hinten', 'Hinten'];
let idle: HTMLCanvasElement[] = [], move: HTMLCanvasElement[] = [], atk: HTMLCanvasElement[] = [], hurt: HTMLCanvasElement[] = [];
function buildRows(): void {
  idle = makeCells('rowIdle', VIEWS);
  move = makeCells('rowMove', VIEWS);
  atk = makeCells('rowAtk', ['Bereit', 'Ausholen', 'Kopfstoß', 'Treffer'], (i) => `${DEFS[key].ms.attack[i]} ms`);
  hurt = makeCells('rowHurt', ['Getroffen', 'Nachzucken', 'Umfallen 1', 'Kippen', 'Strampeln', 'Rücken', 'Liegen']);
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
    return `<tr><td><b>${i.name}</b><br><small>${FAMILY[id]}käfer-Familie</small></td><td>${i.level}</td><td>${i.hp}</td><td>${i.behaviour}</td><td>${i.area}</td><td>${i.special}</td><td>${i.loot}</td><td>${i.exp}</td></tr>`;
  }).join('') +
  '</tbody>';

// ---------------------------------------------------------------- Abläufe als Bildreihe und Schleife

function strip(boxId: string, steps: [string, string, (g: CanvasRenderingContext2D) => void][]): void {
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
    c.width = SW;
    c.height = 70;
    c.setAttribute('aria-label', name);
    draw(c.getContext('2d')!);
    const s = document.createElement('span');
    s.textContent = name;
    const sm = document.createElement('small');
    sm.textContent = sub;
    cell.append(c, s, sm);
    box.append(cell);
  });
}
const at = (g: CanvasRenderingContext2D, img: HTMLCanvasElement, x = OX, sh = 8): void => {
  shadow(g, x, 65, sh);
  g.drawImage(img, Math.round(x - OX), 65 - OY);
};
strip('dig', [
  ['Erde wölbt sich', 'ein Hügel wächst', (g) => g.drawImage(digImg('kugelkaefer', 0.25), 0, 65 - OY)],
  ['Fühler', 'der Kopf bricht durch', (g) => g.drawImage(digImg('kugelkaefer', 0.5), 0, 65 - OY)],
  ['Herauskrabbeln', 'Krumen fliegen', (g) => g.drawImage(digImg('kugelkaefer', 0.7), 0, 65 - OY)],
  ['Schütteln', 'Erde fällt ab', (g) => at(g, digImg('kugelkaefer', 0.9))],
  ['Bereit', 'krabbelt los', (g) => at(g, sprite('kugelkaefer', 'idle', 0, 1))],
]);
/** Wandernder Erdhügel: der Käfer selbst ist unter der Erde. */
const moundImg = (id: string, k: number): HTMLCanvasElement => digImg(id, k % 2 ? 0.2 : 0.27);
strip('tunnel', [
  ['Eingraben', 'Krumen fliegen', (g) => g.drawImage(digImg('kullerkaefer', 0.7), 0, 65 - OY)],
  ['Verschwunden', 'nur noch ein Hügel', (g) => g.drawImage(digImg('kullerkaefer', 0.3), 0, 65 - OY)],
  ['Unterwegs', 'Hügel wandert, Spur bleibt', (g) => { trail(g, 8, 62, 44, 1); g.drawImage(moundImg('kullerkaefer', 0), 0, 65 - OY); }],
  ['Auftauchen', 'anderswo', (g) => g.drawImage(digImg('kullerkaefer', 0.75), 0, 65 - OY)],
  ['Weiter', 'krabbelt los', (g) => at(g, sprite('kullerkaefer', 'idle', 0, 1), OX, 10)],
]);
strip('drop', [
  ['Schieben', 'Bällchen rollt mit', (g) => at(g, kullerPush(2, 2), OX - 4, 7)],
  ['Getroffen', 'lässt los', (g) => { at(g, ballImg(0), OX + 18, 5); at(g, kullerBare('hurt', 0, 2), OX - 8, 7); }],
  ['Flucht', 'ein paar Felder weg', (g) => { at(g, ballImg(0), OX + 26, 5); at(g, kullerBare('move', 2, 6), OX - 14, 7); }],
  ['Zurück', 'holt sein Bällchen', (g) => { at(g, ballImg(0), OX + 18, 5); at(g, kullerBare('move', 4, 2), OX - 8, 7); }],
  ['Weiter', 'schiebt wieder', (g) => at(g, kullerPush(0, 2), OX - 4, 7)],
]);
strip('curl', [
  ['Wenig HP', 'zuckt zusammen', (g) => at(g, sprite('kugelkaefer', 'hurt', 0, 1), OX, 9)],
  ['Einrollen', 'Beine und Kopf weg', (g) => at(g, curlImg(0.5, 0, 1), OX, 9)],
  ['Kugel', 'sehr hohe DEF', (g) => at(g, curlImg(1, 0, 1), OX, 8)],
  ['Rollen', 'ein Stück weg', (g) => at(g, curlImg(1, 3, 2), OX, 8)],
  ['Entrollen', 'krabbelt weiter', (g) => at(g, curlImg(0.4, 0, 2), OX, 9)],
]);

/** Krümelspur hinter einem wandernden Hügel. */
function trail(g: CanvasRenderingContext2D, x0: number, y: number, x1: number, alpha: number): void {
  for (let x = x0; x < x1; x += 3) {
    g.globalAlpha = alpha * (0.35 + 0.65 * ((x - x0) / Math.max(1, x1 - x0)));
    g.fillStyle = (x / 3) % 2 ? '#5e4a36' : '#7a6248';
    g.fillRect(Math.round(x), Math.round(y + (Math.sin(x * 0.7) > 0 ? 1 : 0)), 2, 1);
  }
  g.globalAlpha = 1;
}
/** Eine Schleifen-Leinwand mit Waldboden; `draw` bekommt Zeit im Ablauf und Leinwandmaße. */
function loop(id: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, t: number) => void): (t: number) => void {
  const c = document.getElementById(id) as HTMLCanvasElement;
  c.width = w;
  c.height = h;
  const bg = makeGround(w, h, id.length * 31);
  const g = c.getContext('2d')!;
  return (t) => {
    g.imageSmoothingEnabled = false;
    g.drawImage(bg, 0, 0);
    draw(g, t);
  };
}
const put = (g: CanvasRenderingContext2D, img: HTMLCanvasElement, x: number, y: number, sh = 8): void => {
  if (sh > 0) shadow(g, x, y, sh);
  g.drawImage(img, Math.round(x - OX), Math.round(y - OY));
};
const phase = (t: number, P: number[]): [number, number] => {
  const total = P.reduce((a, b) => a + b, 0);
  let r = t % total, ph = 0;
  while (r >= P[ph]) r -= P[ph++];
  return [ph, r / P[ph]];
};

const drawDig = loop('dig-anim', 160, 76, (g, t) => {
  const [ph, k] = phase(t, [2600, 1200, 2400]);
  if (ph === 0) g.drawImage(digImg('kugelkaefer', Math.round(k * 20) / 20), 80 - OX, 66 - OY);
  else if (ph === 1) put(g, sprite('kugelkaefer', 'idle', frameAt('kugelkaefer', 'idle', t), 1), 80, 66, 9);
  else put(g, sprite('kugelkaefer', 'move', frameAt('kugelkaefer', 'move', t), 2), 80 + k * 70, 66, 9);
});

const drawTunnel = loop('tunnel-anim', 220, 76, (g, t) => {
  // krabbeln → eingraben → als Hügel wandern → auftauchen → kurz stehen
  const [ph, k] = phase(t, [1400, 1200, 2600, 1400, 1000]);
  const y = 66, xa = 50, xb = 170;
  if (ph === 0) put(g, sprite('kullerkaefer', 'move', frameAt('kullerkaefer', 'move', t), 2), 20 + k * 30, y, 10);
  else if (ph === 1) g.drawImage(digImg('kullerkaefer', Math.round((1 - k) * 20) / 20), xa - OX, y - OY);
  else if (ph === 2) {
    const x = xa + k * (xb - xa);
    trail(g, xa, y - 3, x - 6, 1);
    g.drawImage(moundImg('kullerkaefer', Math.floor(t / 140)), Math.round(x - OX), y - OY);
  } else if (ph === 3) {
    trail(g, xa, y - 3, xb - 6, 1 - k);
    g.drawImage(digImg('kullerkaefer', Math.round(k * 20) / 20), xb - OX, y - OY);
  } else put(g, sprite('kullerkaefer', 'idle', frameAt('kullerkaefer', 'idle', t), 1), xb, y, 10);
});

const drawDrop = loop('drop-anim', 200, 76, (g, t) => {
  // schieben → getroffen → Flucht → zurück → weiter schieben
  const [ph, k] = phase(t, [2200, 500, 1400, 1600, 1600]);
  const y = 66, bx = 120;
  if (ph === 0) put(g, kullerPush(frameAt('kullerkaefer', 'move', t), 2), 50 + k * 66, y, 7);
  else if (ph === 1) {
    put(g, ballImg(0), bx, y, 5);
    put(g, kullerBare('hurt', k < 0.5 ? 0 : 1, 2), 98 - k * 6, y, 7);
    if (k < 0.4) {
      g.fillStyle = '#fff3c4';
      g.fillRect(104, 48, 3, 3);
    }
  } else if (ph === 2) {
    put(g, ballImg(0), bx, y, 5);
    put(g, kullerBare('move', frameAt('kullerkaefer', 'move', t), 6), 92 - k * 70, y, 7);
  } else if (ph === 3) {
    put(g, ballImg(0), bx, y, 5);
    put(g, kullerBare('move', frameAt('kullerkaefer', 'move', t), 2), 22 + k * 76, y, 7);
  } else put(g, kullerPush(frameAt('kullerkaefer', 'move', t), 2), 98 + k * 40 - 22, y, 7);
});

const drawCurl = loop('curl-anim', 200, 76, (g, t) => {
  const [ph, k] = phase(t, [1600, 600, 1600, 1400, 700, 1200]);
  const y = 66;
  if (ph === 0) put(g, sprite('kugelkaefer', 'move', frameAt('kugelkaefer', 'move', t), 2), 30 + k * 30, y, 9);
  else if (ph === 1) put(g, curlImg(Math.round(k * 10) / 10, 0, 2), 60, y, 9);
  else if (ph === 2) put(g, curlImg(1, 0, 2), 60, y + (Math.floor(t / 160) % 2), 8);
  else if (ph === 3) put(g, curlImg(1, Math.floor(k * 12), 2), 60 + k * 80, y, 8);
  else if (ph === 4) put(g, curlImg(Math.round((1 - k) * 10) / 10, 0, 2), 140, y, 9);
  else put(g, sprite('kugelkaefer', 'idle', frameAt('kugelkaefer', 'idle', t), 2), 140, y, 9);
});

// ---------------------------------------------------------------- Angriffe der Großen und die Bosse

/** Blutstropfen (Dornwälzer): kleine rote Pünktchen über einer Figur. */
function bleed(g: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  for (let i = 0; i < 5; i++) {
    const k = ((t / 700 + i * 0.23) % 1);
    g.globalAlpha = 1 - k;
    g.fillStyle = i % 2 ? '#b8322c' : '#e0564a';
    g.fillRect(Math.round(x - 6 + i * 3), Math.round(y - 30 + k * 14), 2, 2);
  }
  g.globalAlpha = 1;
}
const playerAt = (g: CanvasRenderingContext2D, x: number, y: number, hit = false): void => {
  shadow(g, x, y, 11);
  // getroffen: kurz zurückgestoßen und rot aufblitzend
  const dx = hit ? 3 : 0;
  g.drawImage(figureSprite({ ...defaultLook('m'), weapon: 'club' }, 'idle', 0, 6), Math.round(x - OX + dx), Math.round(y - OY));
  if (hit) {
    g.fillStyle = '#fff3c4';
    g.fillRect(Math.round(x - 8), Math.round(y - 34), 3, 3);
  }
};
strip('ballatk', [
  ['Mooswälzer', 'Lvl 10, wälzt seinen Ballen', (g) => at(g, push('mooswaelzer', 1, 2), OX - 10, 14)],
  ['Ballenstoß', 'der Ballen rollt los', (g) => { at(g, bare('mooswaelzer', 'attack', 2, 2), OX - 22, 13); at(g, rollBall('mooswaelzer', 2), OX + 20, 10); }],
  ['Dornwälzer', 'Lvl 16, Klettenballen', (g) => at(g, push('dornwaelzer', 1, 2), OX - 12, 16)],
  ['Klettenballen', 'Treffer: Bluten', (g) => { at(g, rollBall('dornwaelzer', 3), OX + 6, 11); bleed(g, OX + 6, 60, 300); }],
]);
strip('rollatk', [
  ['Panzerkugler', 'Lvl 11, dicke Platten', (g) => at(g, sprite('panzerkugler', 'idle', 0, 1), OX, 14)],
  ['Einrollen', 'schon bei Treffern', (g) => at(g, curlOf('panzerkugler', 1, 0, 2), OX, 12)],
  ['Rollangriff', 'rollt auf dich zu', (g) => at(g, curlOf('panzerkugler', 1, 3, 2), OX, 12)],
  ['Steinkugler', 'Lvl 17, Panzer wie Stein', (g) => at(g, sprite('steinkugler', 'idle', 0, 1), OX, 16)],
  ['Steinkugel', 'überrollt alles', (g) => at(g, curlOf('steinkugler', 1, 2, 2), OX, 14)],
]);

const drawBallAtk = loop('ballatk-anim', 240, 110, (g, t) => {
  // Mooswälzer stößt den Ballen auf die Figur, holt ihn zurück; dann der Dornwälzer mit Bluten
  const [ph, k] = phase(t, [1400, 900, 1100, 1400, 900, 1400]);
  const y = 100, px = 200;
  const id = ph < 3 ? 'mooswaelzer' : 'dornwaelzer', q = ph % 3;
  const hit = q === 1 && k > 0.8 || q === 2 && k < 0.3;
  playerAt(g, px, y, hit);
  if (q === 0) put(g, push(id, frameAt(id, 'move', t), 2), 30 + k * 50, y, shadowSize(id));
  else if (q === 1) {
    put(g, bare(id, 'attack', Math.min(3, Math.floor(k * 5)), 2), 70, y, shadowSize(id) - 4);
    put(g, rollBall(id, Math.floor(k * 10)), 102 + k * 80, y, 9);
  } else {
    put(g, bare(id, 'move', frameAt(id, 'move', t), 2), 70 + k * 80, y, shadowSize(id) - 4);
    put(g, rollBall(id, 0), 182, y, 9);
  }
  if (id === 'dornwaelzer' && (q === 2 || (q === 1 && k > 0.8))) bleed(g, px, y, t);
});

const drawRollAtk = loop('rollatk-anim', 240, 110, (g, t) => {
  const [ph, k] = phase(t, [1200, 500, 1300, 700, 1200]);
  const y = 100, px = 200;
  playerAt(g, px, y, ph === 2 && k > 0.85 || ph === 3 && k < 0.4);
  if (ph === 0) put(g, sprite('panzerkugler', 'move', frameAt('panzerkugler', 'move', t), 2), 30 + k * 30, y, 13);
  else if (ph === 1) put(g, curlOf('panzerkugler', Math.round(k * 10) / 10, 0, 2), 60, y, 13);
  else if (ph === 2) put(g, curlOf('panzerkugler', 1, Math.floor(k * 14), 2), 60 + k * 118, y, 12);
  else if (ph === 3) put(g, curlOf('panzerkugler', Math.round((1 - k) * 10) / 10, 0, 6), 170 - k * 6, y, 13);
  else put(g, sprite('panzerkugler', 'idle', frameAt('panzerkugler', 'idle', t), 2), 164, y, 13);
});

strip('bosskuller', [
  ['Der Alte Wälzer', 'Phase 1, mit Riesenballen', (g) => g.drawImage(sprite('alterwaelzer', 'idle', 0, 1), -32, -80)],
  ['Ballen zerplatzt', 'bei halber HP', (g) => g.drawImage(burst(0.5), -32, -80)],
  ['Phase 2', 'ohne Ballen, schneller', (g) => g.drawImage(bare('alterwaelzer', 'idle', 0, 1), -32, -80)],
]);
strip('bosskugel', [
  ['Der Kugelkönig', 'mit Zackenkrone', (g) => g.drawImage(sprite('kugelkoenig', 'idle', 0, 1), -32, -80)],
  ['Riesenkugel', 'rollt durch die Lichtung', (g) => g.drawImage(curlOf('kugelkoenig', 1, 2, 2), -32, -80)],
  ['Kugelmauer', 'gerufene Kugelkäfer', (g) => { for (const x of [16, 40, 64, 88]) at(g, curlOf('kugelkaefer', 1, 0, 1), x, 10); }],
]);

const drawBossKuller = loop('bosskuller-anim', 300, 150, (g, t) => {
  // schiebt den Riesenballen, Ballen zerplatzt, Kullerkäfer krabbeln heraus, Phase 2
  const [ph, k] = phase(t, [2600, 1300, 2400]);
  const y = 135, [fx, fy] = footOf('alterwaelzer');
  const boss = (img: HTMLCanvasElement, x: number): void => {
    shadow(g, x, y, shadowSize('alterwaelzer'));
    g.drawImage(img, Math.round(x - fx), Math.round(y - fy));
  };
  if (ph === 0) boss(push('alterwaelzer', frameAt('alterwaelzer', 'move', t), 2), 70 + k * 40);
  else if (ph === 1) {
    boss(bare('alterwaelzer', 'idle', 0, 2), 110);
    g.drawImage(burst(Math.round(k * 10) / 10), Math.round(110 + 62 - fx), Math.round(y - fy));
  } else {
    boss(bare('alterwaelzer', 'move', frameAt('alterwaelzer', 'move', t * 1.4), 2), 110 + k * 30);
    [[180, 120], [210, 140], [240, 128]].forEach(([x, yy], i) => put(g, bare('kullerkaefer', 'move', frameAt('kullerkaefer', 'move', t + i * 120), 2), x + k * 30, yy, 10));
  }
});

const drawBossKugel = loop('bosskugel-anim', 300, 150, (g, t) => {
  const [ph, k] = phase(t, [1800, 2600, 2200]);
  const y = 130, [fx, fy] = footOf('kugelkoenig');
  const boss = (img: HTMLCanvasElement, x: number): void => {
    shadow(g, x, y, shadowSize('kugelkoenig'));
    g.drawImage(img, Math.round(x - fx), Math.round(y - fy));
  };
  // Kugelkäfer rollen sich zur Mauer ein
  const wall = ph >= 1;
  if (wall) for (const [x, yy] of [[220, 96], [224, 116], [228, 136]]) put(g, curlOf('kugelkaefer', ph === 1 ? Math.min(1, k * 3) : 1, 0, 6), x, yy, 10);
  if (ph === 0) boss(sprite('kugelkoenig', 'idle', frameAt('kugelkoenig', 'idle', t), 2), 80);
  else if (ph === 1) boss(curlOf('kugelkoenig', Math.min(1, k * 2), 0, 2), 80);
  else boss(curlOf('kugelkoenig', 1, Math.floor(k * 16), 2), 80 + k * 100);
});

// ---------------------------------------------------------------- Familienbild und Szene

const novice = figureSprite({ ...defaultLook('m'), weapon: 'club' }, 'idle', 0, 0);
const family = document.getElementById('family') as HTMLCanvasElement;
family.width = 560;
family.height = 262;
const fg = family.getContext('2d')!;
const familyGround = makeGround(family.width, family.height, 3);
const scene = document.getElementById('scene') as HTMLCanvasElement;
const sg = scene.getContext('2d')!;
let ground: HTMLCanvasElement | null = null;

/** Totholz in der Szene: liegender Stamm und Stümpfe. */
function log(g: CanvasRenderingContext2D, x: number, y: number, len: number): void {
  g.fillStyle = 'rgba(40,40,24,0.35)';
  g.fillRect(x + 2, y + 3, len, 9);
  g.fillStyle = '#5c4532';
  g.fillRect(x, y, len, 9);
  g.fillStyle = '#7a5e43';
  g.fillRect(x, y + 1, len, 3);
  g.fillStyle = '#6f8a4e';
  for (let i = 0; i < len; i += 7) g.fillRect(x + i + ((i * 3) % 5), y - 1, 4, 2);
  g.fillStyle = '#b39065';
  g.fillRect(x + len - 2, y + 1, 3, 7);
}
function stump(g: CanvasRenderingContext2D, x: number, y: number): void {
  g.fillStyle = 'rgba(40,40,24,0.35)';
  g.fillRect(x - 5, y, 13, 3);
  g.fillStyle = '#5c4532';
  g.fillRect(x - 6, y - 9, 12, 10);
  g.fillStyle = '#b39065';
  g.fillRect(x - 6, y - 11, 12, 3);
  g.fillStyle = '#8a6a48';
  g.fillRect(x - 3, y - 10, 6, 1);
}

const t0 = performance.now();
function frame(now: number): void {
  const t = reduce ? 0 : Math.max(0, now - t0);
  if (KAEFER_KINDS[key].ball) {
    idle.forEach((c, v) => drawCell(c, sprite(key, 'idle', frameAt(key, 'idle', t), v)));
    move.forEach((c, v) => drawCell(c, push(key, frameAt(key, 'move', t), v)));
  } else {
    idle.forEach((c, v) => drawCell(c, sprite(key, 'idle', frameAt(key, 'idle', t), v)));
    move.forEach((c, v) => drawCell(c, sprite(key, 'move', frameAt(key, 'move', t), v)));
  }
  atk.forEach((c, i) => drawCell(c, sprite(key, 'attack', i, 1)));
  hurt.forEach((c, i) => (i < 2 ? drawCell(c, sprite(key, 'hurt', i, 0)) : drawCell(c, sprite(key, 'die', i - 2, 1), key, i === 6 ? 0.55 : 1)));
  drawDig(t);
  drawTunnel(t);
  drawDrop(t);
  drawCurl(t);
  drawBallAtk(t);
  drawRollAtk(t);
  drawBossKuller(t);
  drawBossKugel(t);

  // Beide Familien im Größenvergleich, je eine Reihe
  fg.imageSmoothingEnabled = false;
  fg.drawImage(familyGround, 0, 0);
  const rows: [number, string[]][] = [[118, ['kullerkaefer', 'mooswaelzer', 'dornwaelzer', 'alterwaelzer']], [250, ['kugelkaefer', 'panzerkugler', 'steinkugler', 'kugelkoenig']]];
  const widths: Record<string, number> = { kullerkaefer: 40, mooswaelzer: 66, dornwaelzer: 76, alterwaelzer: 130, kugelkaefer: 40, panzerkugler: 50, steinkugler: 58, kugelkoenig: 90 };
  rows.forEach(([gy, ids], r) => {
    let x = 26;
    shadow(fg, x, gy, 11);
    fg.drawImage(novice, x - OX, gy - OY);
    x += 30;
    for (const id of ids) {
      x += widths[id] / 2;
      const [fx, fy] = footOf(id);
      shadow(fg, x, gy, shadowSize(id));
      fg.drawImage(sprite(id, 'idle', frameAt(id, 'idle', t + x * 11 + r * 500), 1), Math.round(x - fx), Math.round(gy - fy));
      x += widths[id] / 2 + 14;
    }
  });

  // Spielszene auf der Totholzlichtung
  const lw = Math.max(160, Math.floor(scene.clientWidth / 2)), lh = Math.max(140, Math.floor(scene.clientHeight / 2));
  if (scene.width !== lw || scene.height !== lh || !ground) {
    scene.width = lw;
    scene.height = lh;
    ground = makeGround(lw, lh, 11);
  }
  sg.imageSmoothingEnabled = false;
  sg.drawImage(ground, 0, 0);
  const items: [number, () => void][] = [];
  items.push([lh * 0.3 + 9, () => log(sg, lw * 0.3, lh * 0.3, Math.min(160, lw * 0.4))]);
  items.push([lh * 0.86, () => stump(sg, lw * 0.82, lh * 0.86)]);
  items.push([lh * 0.5, () => stump(sg, lw * 0.12, lh * 0.5)]);
  const nx = lw * 0.2, ny = lh * 0.76;
  items.push([ny, () => {
    shadow(sg, nx, ny, 11);
    sg.drawImage(figureSprite({ ...defaultLook('m'), weapon: 'club' }, 'idle', 0, 1), Math.round(nx) - OX, Math.round(ny) - OY);
  }]);
  // Kullerkäfer schieben ihre Bällchen in langen Bögen
  [[0.5, 0.58, 0.16], [0.7, 0.8, 0.12]].forEach(([ax, ay, rr], k) => {
    const a = (t / (11000 + k * 2500)) * Math.PI * 2 + k * 2.4;
    const px = lw * ax + Math.cos(a) * lw * rr, py = lh * ay + Math.sin(a) * lh * rr * 0.5;
    const d8 = (Math.round(Math.atan2(-Math.cos(a) * 0.5, -Math.sin(a)) / (Math.PI / 4)) + 8) % 8;
    items.push([py, () => put(sg, kullerPush(frameAt('kullerkaefer', 'move', t + k * 160), d8), px, py, 7)]);
  });
  // Kugelkäfer: krabbeln ein Stück, halten inne
  [[0.62, 0.42, 18], [0.86, 0.6, 14]].forEach(([ax, ay, r], k) => {
    const period = 8000 + k * 1700, ph = (t + k * 2300) % period, moving = ph < period * 0.55;
    const a = ((t + k * 2300) / period) * Math.PI * 2 * 0.55 + k * 2;
    const px = lw * ax + Math.cos(a) * r, py = lh * ay + Math.sin(a) * r * 0.55;
    const d8 = (Math.round(Math.atan2(-Math.sin(a), Math.cos(a) * 0.55) / (Math.PI / 4)) + 8) % 8;
    const img = moving ? sprite('kugelkaefer', 'move', frameAt('kugelkaefer', 'move', t + k * 170), d8) : sprite('kugelkaefer', 'idle', frameAt('kugelkaefer', 'idle', t + k * 400), d8);
    items.push([py, () => put(sg, img, px, py, 9)]);
  });
  // einer wandert wie ein Maulwurf unter der Erde quer über die Lichtung
  {
    const [ph, k] = phase(t, [1200, 3600, 1200, 2400]);
    const ax = lw * 0.35, bx = lw * 0.75, my = lh * 0.68;
    items.push([my, () => {
      if (ph === 0) sg.drawImage(digImg('kullerkaefer', Math.round((1 - k) * 20) / 20, 2), Math.round(ax - OX), Math.round(my - OY));
      else if (ph === 1) {
        const x = ax + (bx - ax) * k;
        trail(sg, ax, my - 3, x - 6, 1);
        sg.drawImage(moundImg('kullerkaefer', Math.floor(t / 140)), Math.round(x - OX), Math.round(my - OY));
      } else if (ph === 2) {
        trail(sg, ax, my - 3, bx - 6, 1 - k);
        sg.drawImage(digImg('kullerkaefer', Math.round(k * 20) / 20, 6), Math.round(bx - OX), Math.round(my - OY));
      } else put(sg, sprite('kullerkaefer', 'idle', frameAt('kullerkaefer', 'idle', t), 6), bx, my, 10);
    }]);
  }
  // einer gräbt sich immer wieder aus
  const dk = (t % 7000) / 7000;
  const dx = lw * 0.42, dy = lh * 0.86;
  items.push([dy, () => (dk < 0.6 ? sg.drawImage(digImg('kugelkaefer', Math.round((dk / 0.6) * 20) / 20, 1), Math.round(dx - OX), Math.round(dy - OY)) : put(sg, sprite('kugelkaefer', 'idle', frameAt('kugelkaefer', 'idle', t), 1), dx, dy, 9))]);
  items.sort((p, q) => p[0] - q[0]).forEach(([, fn]) => fn());
  if (!reduce) requestAnimationFrame(frame);
}
buildRows();
requestAnimationFrame(frame);
