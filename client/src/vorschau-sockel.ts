// Vorschau: Sockelsystem und Beute der Abwasserkanäle. Waffen aus dem Laden haben einen Sockel,
// dieselben Waffen als Beute zwei oder drei. In die Sockel kommen Kerne (seltene Beute jeder
// Gegnerart). Dazu vier neue Ausrüstungsteile an der Figur und die zehn Kerne der Kanäle.
// Gebaut mit: npm run build:vorschau:sockel

import type { ItemIcon, ItemShape } from '../../shared/src/items.js';
import { type Look, defaultLook } from '../../shared/src/look.js';
import { type Anim, OX, OY, SH, SW, figureSprite, frameAt } from './figure/compose.js';
import { ICON, METERS_PER_PIXEL, iconBottomGap, iconFor, iconWorldSize } from './figure/icons.js';

// ---------------------------------------------------------------- Entwurf: Kerne

type Fits = 'Waffe' | 'Schild' | 'Kopf';
interface Core { id: string; name: string; shape: ItemShape; fits: Fits; effect: string; bonus: Record<string, number>; suffix: string; adj: string; from: string }
const CORES: Core[] = [
  { id: 'rattenkern', name: 'Rattenkern', shape: 'coreRat', fits: 'Waffe', effect: 'ATK +5, AGI +1', bonus: { ATK: 5, AGI: 1 }, suffix: 'des Nagers', adj: 'nagend', from: 'Kanalratte 0,01 %' },
  { id: 'pestkern', name: 'Pestkern', shape: 'corePest', fits: 'Waffe', effect: 'Treffer vergiften mit 8 % Chance (5 s)', bonus: {}, suffix: 'der Pest', adj: 'verpestet', from: 'Pestratte 0,01 %' },
  { id: 'saugkern', name: 'Saugkern', shape: 'coreBlood', fits: 'Waffe', effect: '3 % des Schadens kommen als HP zurück', bonus: {}, suffix: 'des Blutsaugers', adj: 'durstig', from: 'Saugflatterer 0,01 %' },
  { id: 'schlammkern', name: 'Schlammkern', shape: 'coreMud', fits: 'Waffe', effect: 'Treffer verlangsamen mit 8 % Chance (3 s)', bonus: {}, suffix: 'des Schlamms', adj: 'zäh', from: 'Schlammwälzer 0,01 %' },
  { id: 'koenigsherz', name: 'Königsherz', shape: 'coreKing', fits: 'Waffe', effect: 'STR +2, ATK +12, gegen Ratten +15 % Schaden', bonus: { STR: 2, ATK: 12 }, suffix: 'des Rattenkönigs', adj: 'königlich', from: 'Der Rattenkönig 0,5 %' },
  { id: 'rohrkern', name: 'Rohrkern', shape: 'corePipe', fits: 'Schild', effect: 'DEF +2, Max. HP +80', bonus: { DEF: 2, 'Max. HP': 80 }, suffix: 'des Rohrs', adj: 'beschlagen', from: 'Rohrkugler 0,01 %' },
  { id: 'laeuferkern', name: 'Läuferkern', shape: 'coreRunner', fits: 'Schild', effect: 'FLEE +4, AGI +1', bonus: { FLEE: 4, AGI: 1 }, suffix: 'des Läufers', adj: 'flink', from: 'Rattenläufer 0,01 %' },
  { id: 'flederkern', name: 'Flederkern', shape: 'coreBat', fits: 'Kopf', effect: 'FLEE +5', bonus: { FLEE: 5 }, suffix: 'des Flatterers', adj: 'flatternd', from: 'Flederling 0,01 %' },
  { id: 'kreischkern', name: 'Kreischkern', shape: 'coreScream', fits: 'Kopf', effect: 'DEX +2, schützt vor Verwirrung', bonus: { DEX: 2 }, suffix: 'des Lauschers', adj: 'hellhörig', from: 'Kreischer 0,01 %' },
  { id: 'nachtherz', name: 'Nachtherz', shape: 'coreNight', fits: 'Kopf', effect: 'AGI +2, FLEE +8, Max. SP +30', bonus: { AGI: 2, FLEE: 8, 'Max. SP': 30 }, suffix: 'der Nacht', adj: 'nächtlich', from: 'Die Alte Nachtschwinge 0,5 %' },
];

// ---------------------------------------------------------------- Entwurf: Ausrüstung

interface Piece { key: string; g: 'm' | 'n' | 'pl'; name: string; icon: ItemIcon; fits: Fits; sockets: number; base: Record<string, number>; note: string }
const PIECES: Piece[] = [
  { key: 'dolch1', g: 'm', name: 'Dolch', icon: { weapon: 'dagger' }, fits: 'Waffe', sockets: 1, base: { ATK: 17 }, note: 'aus Broms Laden' },
  { key: 'dolch2', g: 'm', name: 'Dolch', icon: { weapon: 'dagger' }, fits: 'Waffe', sockets: 2, base: { ATK: 17 }, note: 'Beute einer Kanalratte' },
  { key: 'kolben3', g: 'm', name: 'Streitkolben', icon: { weapon: 'mace' }, fits: 'Waffe', sockets: 3, base: { ATK: 37 }, note: 'Beute des Rattenkönigs' },
  { key: 'zahn', g: 'm', name: 'Rattenzahndolch', icon: { weapon: 'zahndolch' }, fits: 'Waffe', sockets: 2, base: { ATK: 32, AGI: 2 }, note: 'Beute des Rattenkönigs' },
  { key: 'rohr', g: 'm', name: 'Rohrschild', icon: { shield: 'rohr' }, fits: 'Schild', sockets: 1, base: { DEF: 5, VIT: 1 }, note: 'Beute eines Rohrkuglers' },
  { key: 'lauscher', g: 'pl', name: 'Lauscherohren', icon: { top: 'lauscher' }, fits: 'Kopf', sockets: 1, base: { DEF: 1, DEX: 2 }, note: 'Beute eines Kreischers' },
];

interface Gear { id: string; name: string; look: Partial<Look>; icon: ItemIcon; desc: string; facts: [string, string][] }
const GEAR: Gear[] = [
  { id: 'rattenzahndolch', name: 'Rattenzahndolch', look: { weapon: 'zahndolch' }, icon: { weapon: 'zahndolch' }, desc: 'Ein ausgeschlagener Nagezahn des Rattenkönigs als Klinge: an der Wurzel breit, zur Spitze schmal und meißelscharf abgeschrägt, nur ganz leicht gebogen. Elfenbein mit feinen Rissen, an der Schneide ein Streifen orangefarbener Schmelz. Der Zahn steckt in einer Eisenzwinge mit zwei kleinen Zähnen als Parierstange, der Griff ist mit Leder umwickelt, als Knauf ein Knoten aus Rattenschwanz.', facts: [['Platz', 'Rechte Hand (Dolch)'], ['ATK', '32'], ['AGI', '+2'], ['Sockel', '2'], ['Gewicht', '40'], ['Tragbar', 'alle, auch Novice'], ['Beute', 'Der Rattenkönig 3 %'], ['Händler zahlen', '1 800 G']] },
  { id: 'rohrschild', name: 'Rohrschild', look: { shield: 'rohr', weapon: 'dagger' }, icon: { shield: 'rohr' }, desc: 'Runde, leicht gewölbte Platte aus altem Kupfer, grünspanig mit einer Lötnaht, der Rand rostig und vernietet. In der Mitte steht ein Rohrstutzen mit Flansch heraus.', facts: [['Platz', 'Linke Hand'], ['DEF', '5'], ['VIT', '+1'], ['Sockel', '1'], ['Gewicht', '90'], ['Tragbar', 'alle, auch Novice'], ['Beute', 'Rohrkugler 0,4 %'], ['Händler zahlen', '850 G']] },
  { id: 'lauscherohren', name: 'Lauscherohren', look: { top: 'lauscher' }, icon: { top: 'lauscher' }, desc: 'Schmaler Lederreif mit zwei großen Fledermausohren: außen dunkel mit Rippen, innen rosig, die Spitzen nach außen gebogen.', facts: [['Platz', 'Kopf oben'], ['DEF', '1'], ['DEX', '+2'], ['Sockel', '1'], ['Gewicht', '10'], ['Tragbar', 'alle, auch Novice'], ['Beute', 'Kreischer 0,4 % · Nachtschwinge 3 %'], ['Händler zahlen', '700 G']] },
  { id: 'pestmaske', name: 'Pestmaske', look: { low: 'pestmaske' }, icon: { low: 'pestmaske' }, desc: 'Lederner Schnabel über Nase und Mund, mit heller Naht, gefüllt mit Kräutern gegen den Gestank. Ein Riemen mit Messingschnalle hält sie am Kopf.', facts: [['Platz', 'Kopf unten'], ['DEF', '1'], ['VIT', '+1'], ['Besonders', 'halbiert Giftschaden'], ['Sockel', '–'], ['Gewicht', '15'], ['Tragbar', 'alle, auch Novice'], ['Beute', 'Pestratte 0,3 %'], ['Händler zahlen', '600 G']] },
];

const LOOT: [string, ItemIcon, string, string, string][] = [
  ['Dolch', { weapon: 'dagger' }, '1 · 50 G', 'Kanalratte 0,5 % · Flederling 0,4 %', 'Die Alte Nachtschwinge 5 %'],
  ['Kurzschwert', { weapon: 'sword' }, '1 · 100 G', 'Rattenläufer 0,4 % · Saugflatterer 0,3 %', 'Der Rattenkönig 5 %'],
  ['Streitkolben', { weapon: 'mace' }, '1 · 620 G', 'Pestratte 0,3 %', 'Der Rattenkönig 5 %'],
  ['Beil', { weapon: 'axe' }, '1 · 500 G', 'Schlammwälzer 0,3 %', 'Die Alte Nachtschwinge 5 %'],
  ['Holzschild', { shield: 'round' }, '0 · 120 G', '1 Sockel: Rohrkugler 1 %', '–'],
];

// ---------------------------------------------------------------- Hilfen

const scaled = (src: HTMLCanvasElement, k: number): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = src.width * k;
  c.height = src.height * k;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
};
const iconOf = (key: string, spec: ItemIcon): HTMLCanvasElement => iconFor(`vorschau:${key}`, spec);
const coreIcon = (c: Core): HTMLCanvasElement => iconOf(c.id, { shape: c.shape });
const esc = (t: string): string => t.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch]!);

// ---------------------------------------------------------------- Info-Fenster zum Ausprobieren

const state = { piece: 1, cores: [] as Core[], msg: '' };
const piece = (): Piece => PIECES[state.piece];
/**
 * Name mit Kernen: Der häufigste Kern (bei Gleichstand der zuerst eingesetzte) gibt den Beinamen,
 * mehrfach eingesetzt mit „zweifach“ oder „dreifach“. Jeder weitere Kern wird ein Eigenschaftswort
 * vor dem Namen. Beispiele: „Dolch des Nagers“, „Dolch des zweifachen Nagers“,
 * „Zäher Dolch des Nagers“, „Verpesteter, zäher Streitkolben des Rattenkönigs“.
 */
function displayName(p: Piece, cores: Core[]): string {
  const groups: { c: Core; n: number }[] = [];
  for (const c of cores) {
    const g = groups.find((x) => x.c.id === c.id);
    if (g) g.n++;
    else groups.push({ c, n: 1 });
  }
  const sorted = [...groups].sort((a, b) => b.n - a.n);
  const main = sorted[0];
  const ending = { m: 'er', n: 'es', pl: 'e' }[p.g];
  const adjs = sorted.slice(1).map((x) => x.c.adj + (x.c.adj.endsWith('e') ? ending.slice(1) : ending));
  const pre = adjs.map((a, i) => (i ? a : a[0].toUpperCase() + a.slice(1))).join(', ');
  let suf = '';
  if (main) {
    const [art, ...rest] = main.c.suffix.split(' ');
    suf = main.n > 1 ? ` ${art} ${main.n === 2 ? 'zweifachen' : 'dreifachen'} ${rest.join(' ')}` : ` ${main.c.suffix}`;
  }
  return `${pre ? `${pre} ` : ''}${p.name}${suf} [${p.sockets}]`;
}
function renderInfo(): void {
  const p = piece();
  const box = document.getElementById('info')!;
  const sum: Record<string, number> = { ...p.base };
  const extra: string[] = [];
  for (const c of state.cores) {
    for (const [k, v] of Object.entries(c.bonus)) sum[k] = (sum[k] ?? 0) + v;
    if (!Object.keys(c.bonus).length || /Chance|zurück|schützt|gegen/.test(c.effect)) extra.push(c.effect.replace(/^(STR|ATK|DEF|AGI|DEX|FLEE)[^,]*, ?/g, ''));
  }
  const fmt = (k: string, v: number): string => (['ATK', 'DEF'].includes(k) ? String(v) : `+${v}`);
  box.innerHTML = `
    <div class="info-top"><div class="info-icon"></div><div><b class="info-name"></b><small class="muted">${p.fits === 'Waffe' ? 'Waffe' : p.fits === 'Schild' ? 'Schild' : 'Kopfschmuck'} · ${esc(p.note)}</small></div></div>
    <div class="sockets" aria-label="Sockel"></div>
    <dl class="info-stats">${Object.entries(sum).map(([k, v]) => `<dt>${k}</dt><dd>${fmt(k, v)}</dd>`).join('')}${extra.map((e) => `<dt>Kern</dt><dd>${esc(e)}</dd>`).join('')}</dl>`;
  box.querySelector('.info-name')!.textContent = displayName(p, state.cores);
  const ic = scaled(iconOf(p.key, p.icon), 2);
  ic.className = 'info-icon-canvas';
  box.querySelector('.info-icon')!.append(ic);
  const so = box.querySelector('.sockets')!;
  for (let i = 0; i < p.sockets; i++) {
    const s = document.createElement('div');
    s.className = 'socket';
    const c = state.cores[i];
    if (c) {
      s.append(scaled(coreIcon(c), 1));
      s.title = `${c.name}: ${c.effect}`;
    } else s.title = 'freier Sockel';
    so.append(s);
  }
  if (!p.sockets) so.textContent = 'keine Sockel';
  document.getElementById('msg')!.textContent = state.msg;
}
{
  const box = document.getElementById('pieces')!;
  PIECES.forEach((p, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `${p.name} [${p.sockets}]`;
    b.title = p.note;
    b.setAttribute('aria-pressed', String(i === state.piece));
    b.addEventListener('click', () => {
      state.piece = i;
      state.cores = [];
      state.msg = '';
      box.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      renderInfo();
    });
    box.append(b);
  });
  const inv = document.getElementById('coreInv')!;
  for (const c of CORES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'coreBtn';
    b.title = `${c.name} – passt in: ${c.fits}`;
    b.append(scaled(coreIcon(c), 1));
    const l = document.createElement('span');
    l.textContent = c.name;
    b.append(l);
    b.addEventListener('click', () => {
      const p = piece();
      if (c.fits !== p.fits) state.msg = `${c.name} passt nur in ${c.fits === 'Kopf' ? 'Kopfschmuck' : c.fits === 'Schild' ? 'Schilde' : 'Waffen'}.`;
      else if (state.cores.length >= p.sockets) state.msg = p.sockets ? 'Alle Sockel sind belegt.' : 'Dieser Gegenstand hat keine Sockel.';
      else {
        state.cores.push(c);
        state.msg = `${c.name} sitzt fest im ${p.name}. Herausnehmen geht nicht mehr.`;
      }
      renderInfo();
    });
    inv.append(b);
  }
  document.getElementById('reset')!.addEventListener('click', () => {
    state.cores = [];
    state.msg = '';
    renderInfo();
  });
  renderInfo();
}

// ---------------------------------------------------------------- Tabellen

{
  const t = document.getElementById('loot')!;
  t.innerHTML = '<thead><tr><th>Gegenstand</th><th>Im Laden (Sockel · Preis)</th><th>Beute mit 2 Sockeln</th><th>Beute mit 3 Sockeln</th></tr></thead><tbody></tbody>';
  const tb = t.querySelector('tbody')!;
  for (const [name, icon, shop, two, three] of LOOT) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.className = 'ico';
    const slot = document.createElement('div');
    slot.className = 'slotbox';
    slot.append(iconOf(name, icon));
    const b = document.createElement('b');
    b.textContent = name;
    const iw = document.createElement('div');
    iw.className = 'iw';
    iw.append(slot, b);
    td.append(iw);
    tr.append(td);
    for (const v of [shop, two, three]) {
      const c = document.createElement('td');
      c.textContent = v;
      tr.append(c);
    }
    tb.append(tr);
  }
}
{
  const t = document.getElementById('cores')!;
  t.innerHTML = '<thead><tr><th>Kern</th><th>Passt in</th><th>Wirkung</th><th>Name danach</th><th>Herkunft</th></tr></thead><tbody></tbody>';
  const tb = t.querySelector('tbody')!;
  for (const c of CORES) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.className = 'ico';
    const slot = document.createElement('div');
    slot.className = 'slotbox';
    slot.append(coreIcon(c));
    const big = scaled(coreIcon(c), 2);
    big.style.width = '48px';
    const b = document.createElement('b');
    b.textContent = c.name;
    const iw = document.createElement('div');
    iw.className = 'iw';
    iw.append(slot, big, b);
    td.append(iw);
    tr.append(td);
    for (const v of [c.fits, c.effect, `… ${c.suffix}`, c.from]) {
      const x = document.createElement('td');
      x.textContent = v;
      tr.append(x);
    }
    tb.append(tr);
  }
}

// ---------------------------------------------------------------- Am Boden

function floorCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#4a4740';
  g.fillRect(0, 0, w, h);
  let s = 11;
  const r = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < h; y += 6) {
    const off = ((y / 6) % 2) * 4;
    for (let x = -off; x < w; x += 9) {
      const k = r();
      g.fillStyle = k > 0.7 ? '#57534a' : k > 0.35 ? '#504c44' : '#47443d';
      g.fillRect(x + 1, y + 1, 8, 5);
    }
  }
  return c;
}
function drawUpright(g: CanvasRenderingContext2D, key: string, icon: HTMLCanvasElement, x: number, y: number): void {
  const size = iconWorldSize(key) / METERS_PER_PIXEL;
  const bottom = iconBottomGap(key);
  g.fillStyle = 'rgba(10,12,8,0.25)';
  g.beginPath();
  g.ellipse(x, y, size * 0.22, size * 0.22 * Math.sin(0.92) * 0.6, 0, 0, Math.PI * 2);
  g.fill();
  g.drawImage(icon, Math.round(x - size / 2), Math.round(y - size * (1 - bottom)), Math.round(size), Math.round(size));
}
{
  const c = document.getElementById('ground') as HTMLCanvasElement;
  c.width = 420;
  c.height = 100;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.drawImage(floorCanvas(420, 100), 0, 0);
  g.fillStyle = 'rgba(10,12,8,0.35)';
  g.beginPath();
  g.ellipse(28, 92, 11, 4, 0, 0, Math.PI * 2);
  g.fill();
  g.drawImage(figureSprite(defaultLook('m'), 'idle', 0, 0), 28 - OX, 92 - OY);
  GEAR.forEach((h, i) => drawUpright(g, h.id, iconFor(h.id, h.icon), 70 + i * 34, i % 2 ? 90 : 82));
  CORES.forEach((k, i) => drawUpright(g, `vorschau:${k.id}`, coreIcon(k), 214 + i * 19, i % 2 ? 90 : 82));
}

// ---------------------------------------------------------------- An der Figur

const fig = { gear: 0, sex: 'm' as Look['sex'], all: false };
const look = (): Look => {
  const base: Look = { ...defaultLook(fig.sex), weapon: 'dagger' };
  if (fig.all) return { ...base, ...GEAR.reduce((a, gr) => ({ ...a, ...gr.look }), {} as Partial<Look>), weapon: 'zahndolch' };
  return { ...base, ...GEAR[fig.gear].look };
};
function showGear(): void {
  const h = GEAR[fig.gear];
  document.getElementById('gearDesc')!.textContent = fig.all ? 'Alle vier Teile zusammen: Lauscherohren, Pestmaske, Rattenzahndolch und Rohrschild.' : h.desc;
  document.getElementById('facts')!.innerHTML = fig.all ? '' : h.facts.map(([k, v]) => `<span class="fact">${esc(k)}: <b>${esc(v)}</b></span>`).join('');
  const box = document.getElementById('gearIcons')!;
  box.innerHTML = '';
  if (fig.all) return;
  const add = (label: string, el: HTMLElement): void => {
    const f = document.createElement('figure');
    const cap = document.createElement('figcaption');
    cap.textContent = label;
    f.append(el, cap);
    box.append(f);
  };
  const icon = iconFor(h.id, h.icon);
  const slot = document.createElement('div');
  slot.className = 'slotbox';
  slot.append(scaled(icon, 1));
  add('Im Inventar', slot);
  const big = scaled(icon, 4);
  big.style.width = `${ICON * 4}px`;
  add('Symbol, vierfach', big);
}
{
  const box = document.getElementById('gears')!;
  const mk = (label: string, on: () => void, pressed: boolean): void => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.setAttribute('aria-pressed', String(pressed));
    b.addEventListener('click', () => {
      on();
      box.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      showGear();
    });
    box.append(b);
  };
  GEAR.forEach((h, i) => mk(h.name, () => Object.assign(fig, { gear: i, all: false }), i === 0));
  mk('Alles zusammen', () => (fig.all = true), false);
  const sb = document.getElementById('sexes')!;
  for (const [v, l] of [['m', 'Männlich'], ['f', 'Weiblich']] as const) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = l;
    b.setAttribute('aria-pressed', String(v === fig.sex));
    b.addEventListener('click', () => {
      fig.sex = v;
      sb.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    });
    sb.append(b);
  }
}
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
const idle = cells('rowIdle', VIEWS), walk = cells('rowWalk', VIEWS), atk = cells('rowAtk', ['Ausholen', 'Zustoßen', 'Treffer', 'Zurück']);
function draw(c: HTMLCanvasElement, anim: Anim, f: number, v: number): void {
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, SW, SH);
  g.fillStyle = 'rgba(10,12,8,0.35)';
  g.beginPath();
  g.ellipse(OX, OY, 11, 4, 0, 0, Math.PI * 2);
  g.fill();
  g.drawImage(figureSprite(look(), anim, f, v), 0, 0);
}
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const t0 = performance.now();
function frame(now: number): void {
  const t = reduce ? 0 : now - t0;
  const w = look().weapon;
  const fi = frameAt('idle', t, w), fw = frameAt('walk', t, w);
  idle.forEach((c, v) => draw(c, 'idle', fi, v));
  walk.forEach((c, v) => draw(c, 'walk', fw, v));
  atk.forEach((c, i) => draw(c, 'attack', i, 1));
  if (!reduce) requestAnimationFrame(frame);
}
showGear();
requestAnimationFrame(frame);
