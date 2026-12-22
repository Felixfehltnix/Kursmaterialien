// Vorschau: Beute der Pilzfamilie – Materialien, essbare Pilze und Ausrüstung (Pilzhüte, Hutschild,
// Anhänger, Stiefel) als Symbol, am Boden und an der Figur. Herkunft und Chancen aus den Droptabellen.
// Gebaut mit: npm run build:vorschau:pilzbeute

import { type ItemIcon, type ItemShape, MONSTER_DEFS, formatChance } from '../../shared/src/index.js';
import { HAIR_STYLES, LABELS, type Look, defaultLook } from '../../shared/src/look.js';
import { type Anim, OX, OY, SH, SW, figureSprite, frameAt } from './figure/compose.js';
import { ICON, METERS_PER_PIXEL, iconBottomGap, iconFor, iconWorldSize } from './figure/icons.js';

// ---------------------------------------------------------------- Was gezeigt wird (Entwurf)

interface Mat { id: string; name: string; shape: ItemShape; weight: number; sell: number; note: string }
const MATS: Mat[] = [
  { id: 'sporenbeutel', name: 'Sporenbeutel', shape: 'sporePouch', weight: 1, sell: 7, note: 'Material' },
  { id: 'pilzstiel', name: 'Pilzstiel', shape: 'stemPiece', weight: 2, sell: 10, note: 'Material' },
  { id: 'hutlingskappe', name: 'Hutlingskappe', shape: 'capPiece', weight: 2, sell: 14, note: 'Material' },
  { id: 'giftsporen', name: 'Giftsporen', shape: 'poisonVial', weight: 1, sell: 30, note: 'Material' },
  { id: 'leuchtstaub', name: 'Leuchtstaub', shape: 'glowDust', weight: 1, sell: 45, note: 'Material, leuchtet im Dunkeln' },
  { id: 'wurzelfaser', name: 'Wurzelfaser', shape: 'rootFiber', weight: 2, sell: 55, note: 'Material' },
  { id: 'steinpilz', name: 'Steinpilz', shape: 'porcini', weight: 3, sell: 18, note: 'Essbar: heilt 40 HP' },
  { id: 'morchel', name: 'Morchel', shape: 'morel', weight: 4, sell: 45, note: 'Essbar: heilt 90 HP' },
];
interface Gear { id: string; name: string; look: Partial<Look>; icon: ItemIcon; desc: string; facts: [string, string][] }
const chanceOf = (monster: string, item: string): string => formatChance(MONSTER_DEFS[monster].drops.find((d) => d.itemId === item)?.chance ?? 0);
const GEAR: Gear[] = [
  { id: 'pilzhut', name: 'Pilzhut', look: { top: 'pilzhut' }, icon: { top: 'pilzhut' }, desc: 'Der cremig-orange Hut eines Sporlings mit hellen Tupfen, breit über den Kopf gestülpt.', facts: [['Platz', 'Kopf oben'], ['DEF', '2'], ['INT', '+1'], ['Gewicht', '20'], ['Tragbar', 'alle, auch Novice'], ['Beute', `Sporling ${chanceOf('sporling', 'pilzhut')}`], ['Händler zahlen', '100 G']] },
  { id: 'hutschild', name: 'Hutschild', look: { shield: 'hut' }, icon: { shield: 'hut' }, desc: 'Der breite braune Hut eines Hutlings, flach gewölbt und zäh wie Leder; hinten die hellen Lamellen und ein Riemen.', facts: [['Platz', 'Linke Hand'], ['DEF', '3'], ['VIT', '+1'], ['Gewicht', '45'], ['Tragbar', 'alle, auch Novice'], ['Beute', `Hutling ${chanceOf('hutling', 'hutschild')}`], ['Händler zahlen', '250 G']] },
  { id: 'giftlingskappe', name: 'Giftlingskappe', look: { top: 'giftlingskappe' }, icon: { top: 'giftlingskappe' }, desc: 'Violetter, spitz zulaufender Giftlingshut mit giftgrünen Tupfen. Riecht ein wenig.', facts: [['Platz', 'Kopf oben'], ['DEF', '3'], ['DEX', '+1'], ['Gewicht', '20'], ['Tragbar', 'alle, auch Novice'], ['Beute', `Giftling ${chanceOf('giftling', 'giftlingskappe')}`], ['Händler zahlen', '600 G']] },
  { id: 'leuchtanhaenger', name: 'Leuchtpilz-Anhänger', look: {}, icon: { shape: 'glowPendant' }, desc: 'Ein kleiner Leuchtling-Glockenpilz an einem Lederband. Er hört nie ganz auf zu leuchten.', facts: [['Platz', 'Accessoire'], ['INT', '+1'], ['Max. SP', '+20'], ['Gewicht', '5'], ['Tragbar', 'alle, auch Novice'], ['Beute', `Leuchtling ${chanceOf('leuchtling', 'leuchtanhaenger')}`], ['Händler zahlen', '800 G']] },
  { id: 'wurzelstiefel', name: 'Wurzelstiefel', look: {}, icon: { shape: 'rootBoots' }, desc: 'Feste Lederstiefel, von den zähen Wurzeln eines Morchlings umrankt. Man steht damit sehr sicher.', facts: [['Platz', 'Schuhe'], ['DEF', '2'], ['Max. HP', '+80'], ['Gewicht', '40'], ['Tragbar', 'alle, auch Novice'], ['Beute', `Morchling ${chanceOf('morchling', 'wurzelstiefel')}`], ['Händler zahlen', '900 G']] },
  { id: 'myzelkrone', name: 'Myzelkrone', look: { top: 'myzelkrone' }, icon: { top: 'myzelkrone' }, desc: 'Krone des Myzelkönigs aus dunklen, verdrehten Wurzeln, durchzogen von blau leuchtendem Myzel; die Dornen enden in leuchtenden Spitzen, vorn sitzt ein roter Fliegenpilz als Schmuckstück.', facts: [['Platz', 'Kopf oben'], ['DEF', '4'], ['INT', '+2'], ['VIT', '+1'], ['Gewicht', '30'], ['Beute', `Der Myzelkönig ${chanceOf('myzelkoenig', 'myzelkrone')}`], ['Händler zahlen', '2 500 G']] },
];

/** Wer lässt es fallen, mit welcher Chance (aus den Droptabellen). */
function sources(itemId: string): string {
  const out: string[] = [];
  for (const d of Object.values(MONSTER_DEFS)) {
    const e = d.drops.find((x) => x.itemId === itemId);
    if (e) out.push(`${d.name} ${formatChance(e.chance)}${e.min ? ` (${e.min}–${e.max})` : ''}`);
  }
  return out.join(' · ') || '–';
}

const iconOf = (m: Mat): HTMLCanvasElement => iconFor(`vorschau:${m.id}`, { shape: m.shape });
const scaled = (src: HTMLCanvasElement, k: number): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = src.width * k;
  c.height = src.height * k;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
};

// ---------------------------------------------------------------- Tabelle

{
  const t = document.getElementById('mats')!;
  t.innerHTML = '<thead><tr><th>Gegenstand</th><th>Herkunft</th><th class="num">Gewicht</th><th class="num">Marla zahlt</th></tr></thead><tbody></tbody>';
  const tb = t.querySelector('tbody')!;
  for (const m of [...MATS]) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.className = 'ico';
    const slot = document.createElement('div');
    slot.className = 'slotbox';
    slot.append(scaled(iconOf(m), 1));
    const big = scaled(iconOf(m), 3);
    big.style.width = '64px';
    const label = document.createElement('span');
    label.innerHTML = `<b></b><br><small class="muted"></small>`;
    label.querySelector('b')!.textContent = m.name;
    label.querySelector('small')!.textContent = m.note;
    td.append(slot, big, label);
    tr.append(td);
    for (const [v, cls] of [[sources(m.id), ''], [String(m.weight), 'num'], [`${m.sell} G`, 'num']]) {
      const c = document.createElement('td');
      c.textContent = v;
      if (cls) c.className = cls;
      tr.append(c);
    }
    tb.append(tr);
  }
}

// ---------------------------------------------------------------- Am Boden

/** Aufrecht am Boden wie im Spiel: maßstabsgetreu, mit kleinem Schatten. */
function drawUpright(g: CanvasRenderingContext2D, key: string, icon: HTMLCanvasElement, x: number, y: number, k: number): void {
  const size = (iconWorldSize(key) / METERS_PER_PIXEL) * k;
  const bottom = iconBottomGap(key);
  g.fillStyle = 'rgba(26,36,22,0.24)';
  g.beginPath();
  g.ellipse(x, y, size * 0.36, size * 0.36 * Math.sin(0.92), 0, 0, Math.PI * 2);
  g.fill();
  g.drawImage(icon, Math.round(x - size / 2), Math.round(y - size * (1 - bottom)), Math.round(size), Math.round(size));
}
function grassCanvas(w: number, h: number): HTMLCanvasElement {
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
{
  const c = document.getElementById('ground') as HTMLCanvasElement;
  // in Spielgröße gezeichnet, die Anzeige vergrößert das Ganze
  c.width = 520;
  c.height = 104;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.drawImage(grassCanvas(520, 104), 0, 0);
  // Novice zum Größenvergleich
  g.fillStyle = 'rgba(52,66,38,0.32)';
  g.beginPath();
  g.ellipse(30, 96, 11, 4, 0, 0, Math.PI * 2);
  g.fill();
  g.drawImage(figureSprite(defaultLook('m'), 'idle', 0, 0), 30 - OX, 96 - OY);
  MATS.forEach((m, i) => drawUpright(g, `vorschau:${m.id}`, iconOf(m), 66 + i * 22, i % 2 ? 94 : 86, 1));
  GEAR.forEach((h, i) => drawUpright(g, h.id, iconFor(h.id, h.icon), 66 + MATS.length * 22 + 10 + i * 30, i % 2 ? 94 : 86, 1));
  c.style.aspectRatio = '520 / 104';
}

// ---------------------------------------------------------------- Ausrüstung an der Figur

const state = { sex: 'm' as Look['sex'], hair: 'spiky' as Look['hair'], on: true, gear: 0 };
const gear = (): Gear => GEAR[state.gear];
const look = (): Look => ({ ...defaultLook(state.sex), hair: state.hair, weapon: 'club', ...(state.on ? gear().look : {}) });
function showGear(): void {
  const h = gear();
  document.getElementById('gearDesc')!.textContent = h.desc + (Object.keys(h.look).length ? '' : ' Wie im Vorbild an der Figur nicht zu sehen.');
  document.getElementById('facts')!.innerHTML = h.facts.map(([k, v]) => `<span class="fact">${k}: <b>${v}</b></span>`).join('');
  const box = document.getElementById('crownIcons')!;
  box.innerHTML = '';
  const fig = (label: string, el: HTMLElement): void => {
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
  fig('Im Inventar', slot);
  const big = scaled(icon, 4);
  big.style.width = `${ICON * 4}px`;
  fig('Symbol, vierfach', big);
  const gc = grassCanvas(60, 40);
  drawUpright(gc.getContext('2d')!, h.id, icon, 30, 30, 1);
  gc.style.width = '240px';
  gc.style.imageRendering = 'pixelated';
  fig('Am Boden (4×)', gc);
}
{
  const box = document.getElementById('gears')!;
  GEAR.forEach((h, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.v = String(i);
    b.textContent = h.name;
    b.setAttribute('aria-pressed', String(i === state.gear));
    box.append(b);
  });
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
const idle = cells('rowIdle', VIEWS), walk = cells('rowWalk', VIEWS), sit = cells('rowSit', VIEWS);
function draw(c: HTMLCanvasElement, anim: Anim, f: number, v: number): void {
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, SW, SH);
  g.fillStyle = 'rgba(52,66,38,0.32)';
  g.beginPath();
  g.ellipse(OX, OY, 11, 4, 0, 0, Math.PI * 2);
  g.fill();
  g.drawImage(figureSprite(look(), anim, f, v), 0, 0);
}
// Frisuren zur Auswahl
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
  const t = reduce ? 0 : now - t0;
  const fi = frameAt('idle', t, 'club'), fw = frameAt('walk', t, 'club');
  idle.forEach((c, v) => draw(c, 'idle', fi, v));
  walk.forEach((c, v) => draw(c, 'walk', fw, v));
  sit.forEach((c, v) => draw(c, 'sit', 0, v));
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
bind('hairs', (v) => (state.hair = v as Look['hair']));
bind('crownOn', (v) => (state.on = v === 'on'));
bind('gears', (v) => {
  state.gear = Number(v);
  showGear();
});
showGear();
requestAnimationFrame(frame);
