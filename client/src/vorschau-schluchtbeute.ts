// Vorschau: Beute aus der Klapperschlucht.
// Gebaut mit: npm run build:vorschau:schluchtbeute

import type { ItemIcon } from '../../shared/src/items.js';
import { type Look, defaultLook } from '../../shared/src/look.js';
import { type Anim, OX, OY, SH, SW, figureSprite, frameAt } from './figure/compose.js';
import { iconFor } from './figure/icons.js';

interface Piece { id: string; name: string; slot: string; icon: ItemIcon; desc: string; facts: [string, string][] }

const GEAR: Piece[] = [
  { id: 'zackenklinge', name: 'Zackenklinge', slot: 'Einhandschwert · ab der ersten Klasse', icon: { weapon: 'zackenklinge' }, desc: 'Schwarzer Basalt, in dem noch Glut steckt. Die Zacken an der Schneide saßen einmal auf dem Rücken eines Warans.', facts: [['ATK', '52'], ['STR', '+2'], ['Sockel', '2'], ['Beute', 'Kluftwaran 0,4 %']] },
  { id: 'sturmklinge', name: 'Sturmklinge', slot: 'Zweihandschwert · Schwertkämpfer', icon: { weapon: 'sturmklinge' }, desc: 'Eine Schwungfeder aus blauem Stahl. Länger als dein Arm, und sie pfeift bei jedem Schwung.', facts: [['ATK', '96'], ['STR', '+2'], ['AGI', '+2'], ['Sockel', '2'], ['Beute', 'Schluchtharpyie 4 %']] },
  { id: 'windstab', name: 'Windstab', slot: 'Zauberstab · Magier und Heiler', icon: { weapon: 'windstab' }, desc: 'Ein vom Wind gedrehter Ast. Die Harpyienkralle oben lässt den Stein nicht los, auch nicht für dich.', facts: [['ATK', '46'], ['INT', '+4'], ['DEX', '+2'], ['Zauberzeit', '−8 %'], ['Sockel', '2'], ['Beute', 'Schluchtharpyie 4 %']] },
  { id: 'raeuberband', name: 'Räuberband', slot: 'Kopf oben', icon: { top: 'raeuberband' }, desc: 'Rotes Tuch mit Punkten, seitlich geknotet. Die Vorbesitzer brauchen es nicht mehr.', facts: [['DEF', '1'], ['STR', '+1'], ['AGI', '+1'], ['FLEE', '+4'], ['Beute', 'Klapperbein 0,4 %']] },
  { id: 'schlapphut', name: 'Schlapphut', slot: 'Kopf oben', icon: { top: 'schlapphut' }, desc: 'Breite Krempe gegen die Sonne, Harpyienfeder für den Stil.', facts: [['DEF', '2'], ['DEX', '+2'], ['LUK', '+2'], ['Beute', 'Knochenschütze 0,4 %']] },
  { id: 'federkrone', name: 'Federkrone', slot: 'Kopf oben', icon: { top: 'federkrone' }, desc: 'Goldreif mit zwei kleinen Harpyienschwingen. Sie zittern, bevor eine Böe kommt.', facts: [['DEF', '4'], ['AGI', '+2'], ['DEX', '+2'], ['Max. HP', '+80'], ['Beute', 'Schluchtharpyie 5 %']] },
];
const CORES: Piece[] = [
  { id: 'geroellkern', name: 'Geröllkern', slot: 'Passt in Rüstung', icon: { shape: 'coreScree' }, desc: 'Schwer wie ein Kiesel aus dem Bach, nur sturer.', facts: [['DEF', '+2'], ['VIT', '+1'], ['Von', 'Geröllechse']] },
  { id: 'klapperkern', name: 'Klapperkern', slot: 'Passt in Schild', icon: { shape: 'coreRattle' }, desc: 'Noch mal zusammensetzen: Ein tödlicher Treffer lässt dich mit 20 % HP stehen.', facts: [['Pause', '5 Minuten'], ['Von', 'Klapperbein']] },
  { id: 'schuetzenkern', name: 'Schützenkern', slot: 'Passt in Umhang', icon: { shape: 'coreMarrow' }, desc: 'Du siehst Geschosse kommen, bevor sie losfliegen.', facts: [['Fernschaden', '−20 %'], ['Von', 'Knochenschütze']] },
  { id: 'warankern', name: 'Warankern', slot: 'Passt in Waffe', icon: { shape: 'coreMonitor' }, desc: 'Schwanzfeger: Deine Treffer erwischen manchmal auch alle Gegner direkt neben dir.', facts: [['Chance', '10 %'], ['Schaden', '60 % des Treffers'], ['Von', 'Kluftwaran']] },
  { id: 'harpyienherz', name: 'Harpyienherz', slot: 'Bosskern · passt in Schuhe', icon: { shape: 'coreHarpy' }, desc: 'Aufwind: Fallen deine HP unter 30 %, trägt dich eine Böe vier Felder vom Gegner weg, und du läufst kurz viel schneller.', facts: [['Schneller', '+40 % für 5 s'], ['Pause', '45 s'], ['Von', 'Schluchtharpyie']] },
];
const FOOD: Piece[] = [
  { id: 'raeuberzwieback', name: 'Räuberzwieback', slot: 'Zum Essen', icon: { shape: 'hardtack' }, desc: 'Hart wie die Schlucht und mindestens so alt. Macht trotzdem satt.', facts: [['Heilt', '150 HP'], ['Beute', 'Klapperbein, Knochenschütze']] },
  { id: 'panzerstein', name: 'Panzerstein', slot: 'Sammelsache', icon: { shape: 'scaleStone' }, desc: 'Rückenplatte einer Geröllechse mit einer türkisen Ader.', facts: [['Beute', 'Geröllechse']] },
  { id: 'klapperknochen', name: 'Klapperknochen', slot: 'Sammelsache', icon: { shape: 'rattleBone' }, desc: 'Klappert auch dann, wenn niemand ihn hält.', facts: [['Beute', 'Klapperbein, Knochenschütze']] },
  { id: 'glutzacke', name: 'Glutzacke', slot: 'Sammelsache', icon: { shape: 'emberSpike' }, desc: 'Innen noch warm. Nicht in die Hosentasche stecken.', facts: [['Beute', 'Kluftwaran']] },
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

for (const [boxId, list] of [['gear', GEAR], ['cores', CORES], ['food', FOOD]] as const) for (const p of list) {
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
interface Set { name: string; look: Partial<Look> }
const SETS: Set[] = [
  { name: 'Sturmklinge und Federkrone', look: { outfit: 'schwert', weapon: 'sturmklinge', top: 'federkrone' } },
  { name: 'Zackenklinge und Räuberband', look: { outfit: 'schwert', weapon: 'zackenklinge', top: 'raeuberband' } },
  { name: 'Heiler: Windstab und Schlapphut', look: { outfit: 'heiler', weapon: 'windstab', top: 'schlapphut' } },
  { name: 'Magier: Windstab und Federkrone', look: { outfit: 'magier', weapon: 'windstab', top: 'federkrone' } },
];
let set = SETS[0];
const row = (id: string, dirs: number[]): { c: HTMLCanvasElement; sex: 'm' | 'f'; dir: number }[] => dirs.map((dir, i) => {
  const c = el('canvas');
  c.width = SW;
  c.height = SH;
  document.getElementById(id)!.append(c);
  return { c, sex: i % 2 ? 'f' : 'm', dir };
});
const rows: [Anim, ReturnType<typeof row>][] = [['idle', row('rowIdle', [0, 1, 2, 3, 4, 7])], ['walk', row('rowWalk', [0, 1, 2, 3, 4, 7])], ['attack', row('rowAttack', [0, 1, 2, 3, 4, 7])]];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
function draw(now: number): void {
  for (const [anim, cells] of rows) for (const { c, sex, dir } of cells) {
    const look: Look = { ...defaultLook(sex), ...set.look }, g = c.getContext('2d')!;
    g.clearRect(0, 0, SW, SH);
    g.fillStyle = 'rgba(20,18,14,0.35)';
    g.beginPath();
    g.ellipse(OX, OY, 11, 4, 0, 0, Math.PI * 2);
    g.fill();
    g.drawImage(figureSprite(look, anim, still ? 1 : frameAt(anim, now, look.weapon), dir), 0, 0);
  }
  if (!still) requestAnimationFrame(draw);
}
for (const s of SETS) {
  const b = el('button', s.name);
  b.type = 'button';
  b.setAttribute('aria-pressed', String(s === set));
  b.addEventListener('click', () => {
    set = s;
    document.querySelectorAll('#weapons button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (still) draw(0);
  });
  document.getElementById('weapons')!.append(b);
}
draw(0);
