// Soundboard: alle im Browser erzeugten Geräusche zum Anhören, nach Gruppen sortiert, dazu
// Kampfabläufe je Waffe und Umgebungsgeräusche als Schleife.
// Gebaut mit: npm run build:vorschau:sound

import { Ambience, type AmbienceLayer } from './sound/ambience.js';
import { Sfx, type SfxName } from './sound/sfx.js';

const sfx = new Sfx();
const amb = new Ambience();

const GROUPS: [string, string, [SfxName, string, string][]][] = [
  ['Waffen: Schwung', 'Der Luftzug beim Ausholen – bei einem Fehlschlag ist nur das zu hören.', [
    ['swingDagger', 'Dolch', 'kurz und hell'],
    ['swingSword', 'Kurzschwert', 'länger, sirrend'],
    ['swingClub', 'Keule', 'tief, schwer'],
    ['swingMace', 'Streitkolben', 'am tiefsten, wuchtig'],
    ['swingAxe', 'Beil', 'kräftiger Hieb'],
    ['swingFist', 'Faust', 'ohne Waffe'],
  ]],
  ['Waffen: Treffer', 'Was man hört, wenn der Schlag sitzt.', [
    ['hitDagger', 'Dolch', 'kurzer, heller Schnitt'],
    ['hitSword', 'Kurzschwert', 'scharfer Schnitt, satter Einschlag'],
    ['hitClub', 'Keule', 'dicker, dumpfer Schlag'],
    ['hitMace', 'Streitkolben', 'schwer, mit Knirschen'],
    ['hitAxe', 'Beil', 'Hacken und Reißen'],
    ['hitFist', 'Faust', 'Faustschlag'],
    ['crit', 'Kritisch', 'krachender Einschlag'],
    ['miss', 'Verfehlt', 'Luftzug ins Leere'],
  ]],
  ['Fertigkeiten: Schwertkämpfer', 'Neu: eigene Geräusche für die Fertigkeiten.', [
    ['wuchtSwing', 'Wuchtschlag: Ausholen', 'langer, tiefer Luftzug'],
    ['wuchtHit', 'Wuchtschlag: Treffer', 'schwerer Einschlag, Brocken fliegen'],
    ['flammenstoss', 'Flammenstoß', 'Knall, Fauchen, Knistern'],
    ['schildschlag', 'Herausfordern: Schild', 'zwei Schläge auf den Schild'],
    ['herausfordern', 'Herausfordern: Ruf', 'tiefes Grollen'],
    ['standhaft', 'Standhaft', 'Rüstung, Gong, Schimmer'],
  ]],
  ['Glibber', 'Weich, glitschig, ein bisschen albern.', [
    ['glibberHop', 'Hüpfen', 'Absprung und Landung'],
    ['glibberHurt', 'Getroffen', 'Glitsch'],
    ['glibberDie', 'Zerfließen', 'blubbert weg'],
    ['glibberEmerge', 'Zusammenfließen', 'beim Erscheinen'],
  ]],
  ['Raupen und Falter', 'Leise und fein.', [
    ['raupeCrawl', 'Kriechen', 'Rascheln im Gras'],
    ['raupeHurt', 'Getroffen', 'kleines Quieken'],
    ['raupeDie', 'Umfallen', 'Quieken, das verebbt'],
    ['kokonPulse', 'Kokon pulsiert', 'leiser Herzschlag'],
    ['falterFlutter', 'Falter flattert', 'Flügelschläge'],
  ]],
  ['Käfer und Holzwesen', 'Panzer, Rinde, Krabbeln, Erde.', [
    ['kaeferWalk', 'Krabbeln', 'Tippeln der Beinchen'],
    ['kaeferHurt', 'Getroffen', 'Schale knackt'],
    ['holzHurt', 'Holzwesen getroffen', 'Rinde splittert'],
    ['kaeferDie', 'Umfallen', 'kippt und strampelt'],
    ['kaeferDig', 'Graben', 'Erde krümelt'],
    ['kaeferCurl', 'Einrollen', 'Platten schließen sich'],
    ['ballRoll', 'Ballen rollt', 'Rumpeln'],
  ]],
  ['Oberfläche', 'Kurz und unaufdringlich.', [
    ['click', 'Klick', ''],
    ['open', 'Fenster auf', ''],
    ['close', 'Fenster zu', ''],
    ['error', 'Geht nicht', ''],
  ]],
];

/** Ganze Abläufe: Schwung, dann der Treffer im Trefferbild. */
const COMBOS: [string, string, () => void][] = [
  ['Wuchtschlag gegen Glibber', 'Ausholen, Einschlag, Glibber getroffen', () => { sfx.play('wuchtSwing'); sfx.play('hitSword', { delay: 0.3 }); sfx.play('wuchtHit', { delay: 0.3 }); sfx.play('glibberHurt', { delay: 0.34 }); }],
  ['Schlag, Wuchtschlag, Schlag', 'so klingt es im Wechsel', () => { sfx.play('swingSword'); sfx.play('hitSword', { delay: 0.16 }); sfx.play('wuchtSwing', { delay: 0.5 }); sfx.play('hitSword', { delay: 0.8 }); sfx.play('wuchtHit', { delay: 0.8 }); sfx.play('swingSword', { delay: 1.2 }); sfx.play('hitSword', { delay: 1.36 }); }],
  ['Flammenstoß in drei Glibber', 'Knall, dann drei Treffer', () => { sfx.play('flammenstoss'); [0.1, 0.13, 0.17].forEach((d, i) => sfx.play('glibberHurt', { delay: d, pan: -0.6 + i * 0.6 })); }],
  ['Dolch: drei schnelle Stiche', 'Schwung und Treffer, mehrmals', () => [0, 0.32, 0.64].forEach((d) => { sfx.play('swingDagger', { delay: d }); sfx.play('hitDagger', { delay: d + 0.1 }); })],
  ['Schwert gegen Glibber', 'Klinge, Glibber getroffen', () => { sfx.play('swingSword'); sfx.play('hitSword', { delay: 0.16 }); sfx.play('glibberHurt', { delay: 0.2 }); }],
  ['Keule gegen Käfer', 'Holz auf Panzer', () => { sfx.play('swingClub'); sfx.play('hitClub', { delay: 0.18 }); sfx.play('kaeferHurt', { delay: 0.2 }); }],
  ['Streitkolben, kritisch', 'Wumms mit Krachen', () => { sfx.play('swingMace'); sfx.play('hitMace', { delay: 0.22 }); sfx.play('crit', { delay: 0.24 }); }],
  ['Beil, daneben, dann Treffer', 'Luftzug, dann Hieb', () => { sfx.play('swingAxe'); sfx.play('miss', { delay: 0.12 }); sfx.play('swingAxe', { delay: 0.6 }); sfx.play('hitAxe', { delay: 0.78 }); }],
  ['Glibber hüpft vorbei', 'dreimal hüpfen, links nach rechts', () => [0, 0.55, 1.1].forEach((d, i) => sfx.play('glibberHop', { delay: d, pan: -0.7 + i * 0.7, vol: 0.7 + i * 0.15 }))],
  ['Käfer gräbt sich aus und krabbelt los', '', () => { sfx.play('kaeferDig'); [0.9, 1.1, 1.3, 1.5].forEach((d) => sfx.play('kaeferWalk', { delay: d })); }],
  ['Ballenstoß', 'Ballen rollt heran, Treffer', () => { sfx.play('ballRoll'); sfx.play('hitClub', { delay: 0.65 }); }],
];

const box = document.getElementById('groups')!;
const mkBtn = (label: string, sub: string, fn: () => void): HTMLButtonElement => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'snd';
  const s1 = document.createElement('b');
  s1.textContent = label;
  b.append(s1);
  if (sub) {
    const s2 = document.createElement('small');
    s2.textContent = sub;
    b.append(s2);
  }
  b.addEventListener('click', () => {
    fn();
    b.classList.remove('hit');
    void b.offsetWidth;
    b.classList.add('hit');
  });
  return b;
};
for (const [title, desc, items] of GROUPS) {
  const sec = document.createElement('section');
  const h = document.createElement('h2');
  h.textContent = title;
  const p = document.createElement('p');
  p.className = 'muted';
  p.textContent = desc;
  const grid = document.createElement('div');
  grid.className = 'grid';
  for (const [name, label, sub] of items) grid.append(mkBtn(label, sub, () => sfx.play(name)));
  sec.append(h, p, grid);
  box.append(sec);
}
{
  const grid = document.getElementById('combos')!;
  for (const [label, sub, fn] of COMBOS) grid.append(mkBtn(label, sub, fn));
}
// Umgebung: Schalter je Schicht
{
  const grid = document.getElementById('amb')!;
  const LAYERS: [AmbienceLayer, string, string][] = [['birds', 'Vögel im Wald', 'zufällige Rufe von links und rechts'], ['stream', 'Bach', 'Plätschern, z. B. nahe am Moosbach'], ['wind', 'Wind', 'leises An- und Abschwellen']];
  for (const [layer, label, sub] of LAYERS) {
    const b = mkBtn(label, sub, () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(on));
      amb.set(layer, on ? 1 : 0);
    });
    b.setAttribute('aria-pressed', 'false');
    grid.append(b);
  }
}
const vol = document.getElementById('vol') as HTMLInputElement;
vol.addEventListener('input', () => (sfx.volume = Number(vol.value) / 100));
