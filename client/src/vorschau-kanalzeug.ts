// Vorschau: fünf weitere Ausrüstungsteile aus den Abwasserkanälen (Entwurf, noch nicht in ITEMS).
// Gebaut mit: npm run build:vorschau:kanalzeug

import type { ItemIcon } from '../../shared/src/items.js';
import { defaultLook } from '../../shared/src/look.js';
import { figureSprite } from './figure/compose.js';
import { ICON, iconFor } from './figure/icons.js';

interface Piece { id: string; name: string; slot: string; icon: ItemIcon; desc: string; facts: [string, string][] }
const PIECES: Piece[] = [
  { id: 'flederhaube', name: 'Flederhaube', slot: 'Kopf oben · an der Figur sichtbar', icon: { top: 'flederhaube' }, desc: 'Eng anliegende Haube aus dunkelvioletter Schwingenhaut mit schwarzem Fellrand. Über der Stirn ein kleines Nasenblatt, an den Seiten zwei gefaltete Flügel mit Fingerknochen.', facts: [['DEF', '2'], ['AGI', '+1'], ['FLEE', '+3'], ['Sockel', '1'], ['Gewicht', '20'], ['Beute', 'Flederling 0,3 %'], ['Händler zahlen', '700 G']] },
  { id: 'rattenzahnkette', name: 'Rattenzahnkette', slot: 'Accessoire', icon: { shape: 'ratToothChain' }, desc: 'Ein Lederband mit fünf orange angelaufenen Nagezähnen, dazwischen kleine Knochenperlen. Klappert leise beim Laufen.', facts: [['ATK', '+4'], ['STR', '+1'], ['Sockel', '–'], ['Gewicht', '5'], ['Beute', 'Kanalratte 0,2 %'], ['Händler zahlen', '650 G']] },
  { id: 'laeuferschuhe', name: 'Läuferschuhe', slot: 'Schuhe', icon: { shape: 'runnerShoes' }, desc: 'Leichte, flache Schuhe aus grauem Rattenfell auf dünner Ledersohle, geschnürt mit einem Schwanzriemen. Man hört sich selbst kaum.', facts: [['DEF', '1'], ['AGI', '+2'], ['FLEE', '+2'], ['Sockel', '–'], ['Gewicht', '15'], ['Beute', 'Rattenläufer 0,3 %'], ['Händler zahlen', '800 G']] },
  { id: 'schlammstiefel', name: 'Schlammstiefel', slot: 'Schuhe', icon: { shape: 'mudBoots' }, desc: 'Hohe, schwere Lederstiefel, bis über den Knöchel mit trockenem Schlamm verkrustet. Oben eine Schnalle aus grünspanigem Kupfer.', facts: [['DEF', '3'], ['VIT', '+1'], ['Max. HP', '+120'], ['Besonders', 'nicht verlangsambar'], ['Sockel', '–'], ['Gewicht', '60'], ['Beute', 'Schlammwälzer 0,3 %'], ['Händler zahlen', '1100 G']] },
  { id: 'nachtumhang', name: 'Nachtumhang', slot: 'Umhang', icon: { shape: 'nightCloak' }, desc: 'Umhang aus der Flughaut der Alten Nachtschwinge, dunkelviolett mit Fingerknochen als Rippen und gezacktem Saum; am Kragen schwarzes Fell und eine blutrote Fibel.', facts: [['DEF', '2'], ['AGI', '+2'], ['FLEE', '+6'], ['Max. SP', '+30'], ['Sockel', '1'], ['Gewicht', '30'], ['Beute', 'Die Alte Nachtschwinge 3 %'], ['Händler zahlen', '2400 G']] },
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
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  return e;
};

const cards = document.getElementById('cards')!;
const small = document.getElementById('small')!;
for (const p of PIECES) {
  const icon = iconFor(`vorschau:${p.id}`, p.icon);
  const card = el('article');
  card.className = 'card';
  const top = el('div');
  top.className = 'top';
  const box = el('div');
  box.className = 'ico';
  box.append(scaled(icon, Math.floor(96 / ICON)));
  const title = el('div');
  title.append(el('h3', p.name));
  const slot = el('div', p.slot);
  slot.className = 'slot';
  title.append(slot);
  top.append(box, title);
  const dl = el('dl');
  for (const [k, v] of p.facts) dl.append(el('dt', k), el('dd', v));
  card.append(top, el('p', p.desc), dl);
  cards.append(card);
  const f = el('figure');
  f.append(icon.cloneNode(true) as HTMLCanvasElement, el('figcaption', p.name));
  (f.firstChild as HTMLCanvasElement).getContext('2d')!.drawImage(icon, 0, 0);
  small.append(f);
}
for (const [id, sex] of [['figsM', 'm'], ['figsF', 'f']] as const) {
  const row = document.getElementById(id)!;
  const look = { ...defaultLook(sex), top: 'flederhaube' as const, weapon: 'dagger' as const };
  for (let d = 0; d < 8; d++) row.append(scaled(figureSprite(look, 'idle', 0, d), 2));
}
