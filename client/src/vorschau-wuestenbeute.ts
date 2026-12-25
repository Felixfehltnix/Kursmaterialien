// Vorschau: Beute von Adlern, Wüstenwölfen und Ameisen (Entwurf, noch nicht in ITEMS).
// Gebaut mit: npm run build:vorschau:wuestenbeute

import type { ItemIcon } from '../../shared/src/items.js';
import { type Look, defaultLook } from '../../shared/src/look.js';
import { type Anim, OX, OY, SH, SW, figureSprite, frameAt } from './figure/compose.js';
import { iconFor } from './figure/icons.js';

interface Piece { id: string; name: string; slot: string; icon: ItemIcon; desc: string; facts: [string, string][] }

const FOOD: Piece[] = [
  { id: 'adlerei', name: 'Adlerei', slot: 'Zum Essen', icon: { shape: 'eagleEgg' }, desc: 'Ein großes, gesprenkeltes Ei samt ein paar Zweigen vom Horst. Macht richtig satt.', facts: [['Heilt', '140 HP'], ['Gewicht', '5'], ['Beute', 'Jungadler 5 %, Felsadler 9 %, Seeadler 12 %'], ['Händler zahlen', '70 G']] },
  { id: 'kaktusfeige', name: 'Kaktusfeige', slot: 'Zum Essen', icon: { shape: 'cactusFig' }, desc: 'Süß und saftig, wenn man die Stacheln überlebt. Gut gegen Durst und müde Arme.', facts: [['Heilt', '90 HP und 8 SP'], ['Gewicht', '3'], ['Beute', 'Dünenschakal 15 %, Wüstenwolf 12 %, Glutwolf 12 %'], ['Händler zahlen', '60 G']] },
  { id: 'honigtau', name: 'Honigtau', slot: 'Zum Trinken', icon: { shape: 'honeydew' }, desc: 'Klarer, kühler Tau aus dem Vorrat der Ameisen. Leichter als ein Manatrank, den man sonst schleppen müsste.', facts: [['Gibt', '25 SP'], ['Gewicht', '4 (Manatrank: 15)'], ['Beute', 'Sandameise 6 %, Säureameise 8 %, Brutpflegerin 15 %'], ['Händler zahlen', '80 G']] },
  { id: 'koeniginnengelee', name: 'Königinnengelee', slot: 'Zum Essen', icon: { shape: 'queenJelly' }, desc: 'Damit ziehen Ameisen ihre Königinnen groß. Ein Löffel, und man könnte Bäume ausreißen.', facts: [['Heilt', '300 HP und 60 SP'], ['Gewicht', '5'], ['Beute', 'Brutpflegerin 1 %, Soldatenameise 0,5 %, Königin 2–3 Stück sicher'], ['Händler zahlen', '450 G']] },
];
const GEAR: Piece[] = [
  { id: 'fahlzahn', name: 'Fahlzahn', slot: 'Einhandschwert · an der Figur sichtbar', icon: { weapon: 'fahlzahn' }, desc: 'Geschwungene, mondhelle Klinge mit dunklem Rücken. Zwei Wolfsfänge bilden die Parierstange, darunter sitzt ein Kragen aus Fahlmähnes Fell.', facts: [['ATK', '62 (Kurzschwert: 25)'], ['AGI', '+2'], ['Tempo', 'etwas schneller als andere Schwerter'], ['Sockel', '2'], ['Gewicht', '60'], ['Tragbar', 'ab der ersten Klasse, Schwertkunde wirkt'], ['Beute', 'Fahlmähne 3 %'], ['Händler zahlen', '3200 G']] },
  { id: 'bernsteinzepter', name: 'Bernsteinzepter', slot: 'Zauberstab · an der Figur sichtbar', icon: { weapon: 'zepter' }, desc: 'Schaft aus dunklem Chitin mit Goldringen. Oben halten zwei Ameisenzangen einen leuchtenden Bernstein fest.', facts: [['ATK', '45'], ['INT', '+5'], ['Max. SP', '+80'], ['Sockel', '2'], ['Gewicht', '70'], ['Tragbar', 'ab der ersten Klasse'], ['Beute', 'Die Ameisenkönigin 3 %'], ['Händler zahlen', '4000 G']] },
  { id: 'sturmfeder', name: 'Sturmfeder', slot: 'Accessoire', icon: { shape: 'stormFeather' }, desc: 'Eine blaue Schwungfeder des Sturmkönigs in goldener Fassung. Sie zeigt immer in den Wind.', facts: [['AGI', '+2'], ['DEX', '+2'], ['FLEE', '+4'], ['Sockel', '1'], ['Gewicht', '3'], ['Tragbar', 'alle'], ['Beute', 'Der Sturmkönig 4 %'], ['Händler zahlen', '2600 G']] },
];
const CORES: Piece[] = [
  { id: 'adlerkern', name: 'Adlerkern', slot: 'Passt in Kopfschmuck', icon: { shape: 'coreEagle' }, desc: 'Sturzangriff: Dein erster Schlag auf einen unverletzten Gegner trifft immer und macht 50 % mehr Schaden.', facts: [['Löst aus', 'beim ersten Schlag'], ['Von', 'Felsadler']] },
  { id: 'wolfskern', name: 'Wolfskern', slot: 'Passt in Waffe', icon: { shape: 'coreWolf' }, desc: 'Blutrausch: Fällt ein Gegner durch deine Hand, schlägst du 6 Sekunden lang 20 % schneller zu. Jeder weitere Sieg verlängert den Rausch.', facts: [['Löst aus', 'bei jedem Sieg'], ['Von', 'Wüstenwolf']] },
  { id: 'glutkern', name: 'Glutkern', slot: 'Passt in Waffe', icon: { shape: 'coreEmber' }, desc: 'Glimmt, als läge er noch im Feuer, und macht mehr Schaden. Schlecht für alles mit sechs Beinen.', facts: [['Gegen Insekten', '+10 %'], ['Von', 'Feuerameise']] },
  { id: 'ameisenkern', name: 'Ameisenkern', slot: 'Passt in Rüstung', icon: { shape: 'coreAnt' }, desc: 'Säurepanzer: Wer dich im Nahkampf trifft, verätzt sich. 15 % des Schadens gehen an ihn zurück.', facts: [['Löst aus', 'bei jedem Nahkampftreffer'], ['Von', 'Soldatenameise']] },
  { id: 'sturmherz', name: 'Sturmherz', slot: 'Bosskern · passt in Schuhe', icon: { shape: 'coreStorm' }, desc: 'Windstoß: Wirst du getroffen, fegt manchmal eine Böe alle Gegner um dich 2 Felder weg, und du läufst 4 Sekunden lang 30 % schneller.', facts: [['Chance', '10 %'], ['Pause', '8 Sekunden'], ['Von', 'Der Sturmkönig']] },
  { id: 'maehnenherz', name: 'Mähnenherz', slot: 'Bosskern · passt in Waffe', icon: { shape: 'coreMane' }, desc: 'Geheul: Beim Zuschlagen heult manchmal der Wolf in der Klinge. Gegner im Umkreis von 3 Feldern erstarren 2 Sekunden vor Angst. Bosse lässt das kalt.', facts: [['Chance', '6 %'], ['Von', 'Fahlmähne']] },
  { id: 'koeniginnenherz', name: 'Königinnenherz', slot: 'Bosskern · passt in Accessoire', icon: { shape: 'coreQueen' }, desc: 'Leibwache: Wirst du getroffen, gräbt sich manchmal eine Soldatenameise aus dem Boden und kämpft 15 Sekunden für dich.', facts: [['Chance', '5 %'], ['Höchstens', 'eine Ameise zugleich'], ['Von', 'Die Ameisenkönigin']] },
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

// ---- Waffen an der Figur
let weapon: 'fahlzahn' | 'zepter' = 'fahlzahn';
const looks = (): Look[] => (['m', 'f'] as const).map((sex) => ({ ...defaultLook(sex), outfit: weapon === 'fahlzahn' ? 'schwert' : undefined, weapon }) as Look);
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
    g.drawImage(figureSprite(L[sex], anim, still ? 1 : frameAt(anim, now, weapon), dir), 0, 0);
  }
  if (!still) requestAnimationFrame(draw);
}
document.getElementById('weapons')!.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  weapon = b.dataset.v as typeof weapon;
  document.querySelectorAll('#weapons button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  if (still) draw(0);
});
draw(0);
