// Vorschau: Beute aus dem Irrlichtmoor.
// Gebaut mit: npm run build:vorschau:moorbeute

import type { ItemIcon } from '../../shared/src/items.js';
import { type Look, defaultLook } from '../../shared/src/look.js';
import { type Anim, OX, OY, SH, SW, figureSprite, frameAt } from './figure/compose.js';
import { iconFor } from './figure/icons.js';

interface Piece { id: string; name: string; slot: string; icon: ItemIcon; desc: string; facts: [string, string][] }

const FOOD: Piece[] = [
  { id: 'seerosentrank', name: 'Seerosentrank', slot: 'Zum Trinken', icon: { shape: 'lilyPotion' }, desc: 'Aus Blüten vom Moorrand angesetzt, süß und kühl.', facts: [['Heilt', '110 HP und 15 SP'], ['Beute', 'Moorkröte']] },
  { id: 'irrlichtfunke', name: 'Irrlichtfunke', slot: 'Zum Schlucken', icon: { shape: 'wispSpark' }, desc: 'Kribbelt auf der Zunge und leuchtet kurz durch die Backen.', facts: [['Gibt', '22 SP'], ['Beute', 'Irrlicht']] },
  { id: 'kroetenschleim', name: 'Krötenschleim', slot: 'Sammelsache', icon: { shape: 'toadSlime' }, desc: 'Zäh, olivgrün und gut gegen Warzen, sagt Wiebke.', facts: [['Beute', 'Moorkröte']] },
  { id: 'unkengift', name: 'Unkengift', slot: 'Sammelsache', icon: { shape: 'unkeVial' }, desc: 'Brennt schon beim Hinsehen. Nur mit Handschuhen anfassen.', facts: [['Beute', 'Feuerunke']] },
  { id: 'laternenglas', name: 'Altes Laternenglas', slot: 'Sammelsache', icon: { shape: 'lanternGlass' }, desc: 'Eine grünliche Scherbe, in der noch ein Rest Licht hängt.', facts: [['Beute', 'Moorlaterne']] },
];
const GEAR: Piece[] = [
  { id: 'schilfstab', name: 'Schilfstab', slot: 'Zauberstab · Magier und Heiler', icon: { weapon: 'schilfstab' }, desc: 'Drei Schilfrohre, mit Bast umwickelt. Oben halten sie ein Irrlicht fest, das nicht mehr weg will.', facts: [['ATK', '40'], ['INT', '+4'], ['Max. SP', '+60'], ['Sockel', '2'], ['Beute', 'Schlammschlucker 4 %']] },
  { id: 'kopflaterne', name: 'Kopflaterne', slot: 'Kopf oben', icon: { top: 'kopflaterne' }, desc: 'Lederkappe mit einer kleinen Laterne über der Stirn. Man sieht, wohin man schlägt.', facts: [['DEF', '2'], ['DEX', '+2'], ['HIT', '+5'], ['Beute', 'Moorlaterne 0,4 %']] },
  { id: 'mooskrone', name: 'Mooskrone', slot: 'Kopf oben', icon: { top: 'mooskrone' }, desc: 'Ein dichter Moosreif mit Rohrkolben und einer Seerose, die nie welkt.', facts: [['DEF', '4'], ['INT', '+2'], ['VIT', '+1'], ['Max. SP', '+50'], ['Beute', 'Schlammschlucker 5 %']] },
];
const CORES: Piece[] = [
  { id: 'kroetenkern', name: 'Krötenkern', slot: 'Passt in Rüstung', icon: { shape: 'coreToad' }, desc: 'Warzig, zäh und erstaunlich beruhigend.', facts: [['VIT', '+2'], ['Max. HP', '+60'], ['Von', 'Moorkröte']] },
  { id: 'irrlichtkern', name: 'Irrlichtkern', slot: 'Passt in Accessoire', icon: { shape: 'coreWisp' }, desc: 'Flackert im Takt deines Atems.', facts: [['SP-Erholung', '+40 %'], ['Von', 'Irrlicht']] },
  { id: 'unkenkern', name: 'Unkenkern', slot: 'Passt in Waffe', icon: { shape: 'coreUnke' }, desc: 'Deine Treffer setzen Gegner manchmal in Brand.', facts: [['Chance', '8 %'], ['Brennt', '4 s, 24 HP je Sekunde'], ['Von', 'Feuerunke']] },
  { id: 'laternenkern', name: 'Laternenkern', slot: 'Passt in Kopfschmuck', icon: { shape: 'coreLantern' }, desc: 'Klarer Blick: Staub, Sporen und grelles Licht blenden dich nicht mehr.', facts: [['INT', '+1'], ['Von', 'Moorlaterne']] },
  { id: 'schlundherz', name: 'Schlundherz', slot: 'Bosskern · passt in Umhang', icon: { shape: 'coreGulp' }, desc: 'Zungenschlag: Greifst du einen Gegner aus 2 bis 4 Feldern an, zieht ihn eine Zunge zu dir heran. Bosse nicht.', facts: [['Pause', '8 s'], ['Von', 'Alter Schlammschlucker']] },
];

const scaled = (src: HTMLCanvasElement, k: number): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = src.width * k;
  c.height = src.height * k;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
};
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};

for (const [boxId, list] of [['food', FOOD], ['gear', GEAR], ['cores', CORES]] as const) for (const p of list) {
  const icon = iconFor(`vorschau:${p.id}`, p.icon);
  const card = el('article', undefined, 'card'), top = el('div', undefined, 'top'), box = el('div', undefined, 'ico'), title = el('div');
  box.append(scaled(icon, 3));
  title.append(el('h3', p.name), el('div', p.slot, 'slot'));
  top.append(box, title);
  const dl = el('dl');
  for (const [k, v] of p.facts) dl.append(el('dt', k), el('dd', v));
  card.append(top, el('p', p.desc), dl);
  document.getElementById(boxId)!.append(card);
  const f = el('figure');
  f.append(scaled(icon, 1), el('figcaption', p.name));
  document.getElementById('small')!.append(f);
}

// ---- An der Figur
let outfit: 'magier' | 'heiler' = 'magier';
const looks = (): Look[] => (['m', 'f'] as const).map((sex) => ({ ...defaultLook(sex), outfit, weapon: 'schilfstab', top: outfit === 'magier' ? 'kopflaterne' : 'mooskrone' }) as Look);
const row = (id: string, dirs: number[]): { c: HTMLCanvasElement; sex: number; dir: number }[] => dirs.map((dir, i) => {
  const c = el('canvas');
  c.width = SW;
  c.height = SH;
  document.getElementById(id)!.append(c);
  return { c, sex: i % 2, dir };
});
const rows: [Anim, ReturnType<typeof row>][] = [['idle', row('rowIdle', [0, 1, 2, 3, 4, 7])], ['walk', row('rowWalk', [0, 1, 2, 3, 4, 7])], ['attack', row('rowAttack', [0, 1, 2, 3, 4, 7])]];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
function draw(now: number): void {
  const L = looks();
  for (const [anim, cells] of rows) for (const { c, sex, dir } of cells) {
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, SW, SH);
    g.fillStyle = 'rgba(20,18,14,0.35)';
    g.beginPath();
    g.ellipse(OX, OY, 11, 4, 0, 0, Math.PI * 2);
    g.fill();
    g.drawImage(figureSprite(L[sex], anim, still ? 1 : frameAt(anim, now, 'schilfstab'), dir), 0, 0);
  }
  if (!still) requestAnimationFrame(draw);
}
document.getElementById('weapons')!.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  outfit = b.dataset.v as typeof outfit;
  document.querySelectorAll('#weapons button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  if (still) draw(0);
});
draw(0);
