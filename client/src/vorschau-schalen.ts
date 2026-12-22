// Vorschau: Beute der Käfer – Materialien und Ausrüstung aus den Schalen (Schilde, Kopfschmuck,
// Brustpanzer) als Symbol, am Boden und an der Figur. Herkunft und Chancen aus den Droptabellen.
// Gebaut mit: npm run build:vorschau:schalen

import { type ItemIcon, type ItemShape, MONSTER_DEFS, formatChance } from '../../shared/src/index.js';
import { HAIR_STYLES, LABELS, type Look, defaultLook } from '../../shared/src/look.js';
import { type Anim, OX, OY, SH, SW, figureSprite, frameAt } from './figure/compose.js';
import { ICON, METERS_PER_PIXEL, iconBottomGap, iconFor, iconWorldSize } from './figure/icons.js';

// ---------------------------------------------------------------- Was gezeigt wird (Entwurf)

interface Mat { id: string; name: string; shape: ItemShape; weight: number; sell: number; note: string }
const MATS: Mat[] = [
  { id: 'moosbaellchen', name: 'Moosbällchen', shape: 'mossBall', weight: 1, sell: 6, note: 'Material' },
  { id: 'chitinsplitter', name: 'Chitinsplitter', shape: 'chitinShard', weight: 1, sell: 10, note: 'Material, von allen Käfern' },
  { id: 'panzerschale', name: 'Panzerschale', shape: 'shellPiece', weight: 2, sell: 9, note: 'Material' },
  { id: 'waelzerballen', name: 'Wälzerballen', shape: 'waelzerBall', weight: 4, sell: 40, note: 'Material' },
  { id: 'panzerplatte', name: 'Panzerplatte', shape: 'plateBlue', weight: 3, sell: 45, note: 'Material' },
  { id: 'klette', name: 'Klette', shape: 'burr', weight: 1, sell: 110, note: 'Material' },
  { id: 'steinplatte', name: 'Steinplatte', shape: 'plateStone', weight: 5, sell: 120, note: 'Material' },
];
interface Gear { id: string; name: string; look: Partial<Look>; icon: ItemIcon; desc: string; facts: [string, string][] }
const chanceOf = (monster: string, item: string): string => formatChance(MONSTER_DEFS[monster].drops.find((d) => d.itemId === item)?.chance ?? 0);
const GEAR: Gear[] = [
  { id: 'fuehlerreif', name: 'Fühlerreif', look: { top: 'fuehlerreif' }, icon: { top: 'fuehlerreif' }, desc: 'Schmaler Reif aus Kullerkäfer-Chitin, vorn zwei Fühler mit Fächerkeule.', facts: [['Platz', 'Kopf oben'], ['DEF', '1'], ['DEX', '+1'], ['Gewicht', '10'], ['Tragbar', 'alle, auch Novice'], ['Beute', `Kullerkäfer ${chanceOf('kullerkaefer', 'fuehlerreif')}`], ['Händler zahlen', '80 G']] },
  { id: 'chitinschild', name: 'Chitinschild', look: { shield: 'chitin' }, icon: { shield: 'chitin' }, desc: 'Ovale, gewölbte Schale eines Kugelkäfers mit quer laufenden Platten, hinten ein Lederriemen.', facts: [['Platz', 'Linke Hand'], ['DEF', '4'], ['Gewicht', '60'], ['Tragbar', 'alle, auch Novice'], ['Beute', `Kugelkäfer ${chanceOf('kugelkaefer', 'chitinschild')}`], ['Händler zahlen', '150 G']] },
  { id: 'moospanzer', name: 'Moospanzer', look: {}, icon: { shape: 'armorMoss' }, desc: 'Brustpanzer aus den schwarzgrünen Schalen eines Mooswälzers, auf den Platten wächst noch Moos.', facts: [['Platz', 'Rüstung'], ['DEF', '4'], ['VIT', '+1'], ['Gewicht', '90'], ['Tragbar', 'alle, auch Novice'], ['Beute', `Mooswälzer ${chanceOf('mooswaelzer', 'moospanzer')}`], ['Händler zahlen', '400 G']] },
  { id: 'asselhelm', name: 'Asselhelm', look: { top: 'asselhelm' }, icon: { top: 'asselhelm' }, desc: 'Haube aus stahlblauen Panzerplatten, die wie bei einer Assel übereinanderliegen.', facts: [['Platz', 'Kopf oben'], ['DEF', '4'], ['Max. HP', '+60'], ['Gewicht', '35'], ['Tragbar', 'alle, auch Novice'], ['Beute', `Panzerkugler ${chanceOf('panzerkugler', 'asselhelm')}`], ['Händler zahlen', '450 G']] },
  { id: 'dornenschild', name: 'Dornenschild', look: { shield: 'dorn' }, icon: { shield: 'dorn' }, desc: 'Zwei rostrote Deckflügel eines Dornwälzers mit dunkler Naht, rundum ein Kranz kurzer Dornen.', facts: [['Platz', 'Linke Hand'], ['DEF', '5'], ['STR', '+1'], ['Gewicht', '80'], ['Tragbar', 'alle, auch Novice'], ['Beute', `Dornwälzer ${chanceOf('dornwaelzer', 'dornenschild')}`], ['Händler zahlen', '900 G']] },
  { id: 'steinpanzer', name: 'Steinpanzer', look: {}, icon: { shape: 'armorStone' }, desc: 'Schwerer Brustpanzer aus den Platten eines Steinkuglers, grau gesprenkelt, Moos in den Fugen.', facts: [['Platz', 'Rüstung'], ['DEF', '8'], ['Gewicht', '200'], ['Tragbar', 'alle, auch Novice'], ['Beute', `Steinkugler ${chanceOf('steinkugler', 'steinpanzer')}`], ['Händler zahlen', '1 100 G']] },
  { id: 'waelzerhelm', name: 'Wälzerhelm', look: { top: 'waelzerhelm' }, icon: { top: 'waelzerhelm' }, desc: 'Uralte Käferhaube des Alten Wälzers voller Flechten, mit Stirnkamm, zwei Fächerfühlern und einem kleinen Pilz obendrauf.', facts: [['Platz', 'Kopf oben'], ['DEF', '5'], ['STR', '+2'], ['VIT', '+1'], ['Gewicht', '40'], ['Beute', `Der Alte Wälzer ${chanceOf('alterwaelzer_wild', 'waelzerhelm')}`], ['Händler zahlen', '2 500 G']] },
  { id: 'schalenhelm', name: 'Schalenhelm', look: { top: 'schalenhelm' }, icon: { top: 'schalenhelm' }, desc: 'Runde Haube aus Kugelkäfer-Schalen mit quer umlaufenden Platten, kurzem Schirm, Knauf und Lederriemen. Hutmacher Kuno fertigt sie aus 30 Panzerschalen.', facts: [['Platz', 'Kopf oben'], ['DEF', '2'], ['Gewicht', '25'], ['Tragbar', 'alle, auch Novice'], ['Herkunft', 'Kuno im Moderbruch, gegen 30 Panzerschalen'], ['Händler zahlen', '200 G']] },
  { id: 'koenigspanzer', name: 'Königspanzer', look: {}, icon: { shape: 'armorRoyal' }, desc: 'Brustpanzer aus den bronzegrünen Platten des Kugelkönigs, die Kanten golden.', facts: [['Platz', 'Rüstung'], ['DEF', '10'], ['VIT', '+2'], ['Max. HP', '+150'], ['Gewicht', '180'], ['Beute', `Der Kugelkönig ${chanceOf('kugelkoenig', 'koenigspanzer')}`], ['Händler zahlen', '3 000 G']] },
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
  c.width = 460;
  c.height = 104;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.drawImage(grassCanvas(460, 104), 0, 0);
  // Novice zum Größenvergleich
  g.fillStyle = 'rgba(52,66,38,0.32)';
  g.beginPath();
  g.ellipse(30, 96, 11, 4, 0, 0, Math.PI * 2);
  g.fill();
  g.drawImage(figureSprite(defaultLook('m'), 'idle', 0, 0), 30 - OX, 96 - OY);
  MATS.forEach((m, i) => drawUpright(g, `vorschau:${m.id}`, iconOf(m), 66 + i * 22, i % 2 ? 94 : 86, 1));
  GEAR.forEach((h, i) => drawUpright(g, h.id, iconFor(h.id, h.icon), 66 + MATS.length * 22 + 10 + i * 30, i % 2 ? 94 : 86, 1));
  c.style.aspectRatio = '460 / 104';
}

// ---------------------------------------------------------------- Borstenkrone an der Figur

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
