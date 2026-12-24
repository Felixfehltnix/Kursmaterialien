// Vorschau der Abwasserkanäle: beide Ebenen in 3D mit dem echten Spielcode, die neuen Gegner
// (Ratten, Fledermäuse, zwei Kanalkäfer) im Größenvergleich, mit Werten und Beute als Entwurf,
// und jede Art einzeln in allen Haltungen.
// Gebaut mit: npm run build:vorschau:kanal

import * as THREE from 'three';
import type { EntityState } from '../../shared/src/index.js';
import { KANAL_AREAS, generateKanal1, generateKanal2 } from '../../shared/src/kanal.js';
import { defaultLook } from '../../shared/src/look.js';
import { EntityView } from './entities.js';
import { OX, OY, SH, SW, figureSprite } from './figure/compose.js';
import { MONSTERS, type MonsterAnim, type MonsterDef } from './figure/monsters.js';
import { renderSprite } from './figure/render.js';
import { World } from './world.js';

type Kind = 'kanalratte' | 'rattenlaeufer' | 'pestratte' | 'rattenkoenig' | 'flederling' | 'kreischer' | 'saugflatterer' | 'nachtschwinge' | 'schlammwaelzer' | 'rohrkugler';
interface Info { name: string; family: string; level: number; hp: string; behaviour: string; area: string; special: string; loot: string; exp: string }
const INFO: Record<Kind, Info> = {
  kanalratte: { name: 'Kanalratte', family: 'Ratten', level: 11, hp: '380', behaviour: 'greift an, wer ins Nest kommt; sonst friedlich', area: 'Ebene 1, überall', special: 'Rudel: Wird eine angegriffen, kommen die Ratten im Umkreis von 5 Feldern dazu', loot: 'Rattenschwanz 55 % · Käserinde (heilt 40 HP) 12 % · Rattenzahnkette (Schmuck, Agi +1) 0,4 % · Rattenkern 0,01 %', exp: '150 / 105' },
  rattenlaeufer: { name: 'Rattenläufer', family: 'Ratten', level: 13, hp: '430', behaviour: 'friedlich, flink, schleppt ein Bündel', area: 'Ebene 1, Gänge', special: 'Langfinger: hebt liegende Beute auf und läuft weg. Wer ihn erwischt, bekommt alles zurück', loot: 'Diebesbündel (zufällige Kleinigkeit) 40 % · Rattenschwanz 35 % · Läuferschuhe (Schuhe, Flee +4) 0,4 % · Läuferkern 0,01 %', exp: '180 / 125' },
  pestratte: { name: 'Pestratte', family: 'Ratten', level: 17, hp: '820', behaviour: 'greift an (4 Felder)', area: 'Ebene 2', special: 'Pestbiss: 20 % Chance auf Gift (5 s, 2 % HP je Sekunde)', loot: 'Pestfell 45 % · Gegengift 10 % · Pestmaske (Kopf unten, Vit +1, schützt vor Gift) 0,3 % · Pestkern 0,01 %', exp: '320 / 220' },
  rattenkoenig: { name: 'Der Rattenkönig', family: 'Ratten', level: 26, hp: '16 000', behaviour: 'Familienboss, greift an', area: 'Ebene 2: Thronkammer, etwa alle 2 Stunden', special: 'Ruft das Rudel (6 Kanalratten) · Pestwolke rundum (Gift) · Knäuelrollen: rollt auf ein Ziel zu und stößt es 3 Felder zurück', loot: 'Königsknoten 100 % (3–5) · Rattenkrone (Kopf) 3 % · Rattenzahndolch (Dolch) 2 % · Königsherz 0,5 %', exp: '4 400 / 3 100' },
  flederling: { name: 'Flederling', family: 'Fledermäuse', level: 10, hp: '240', behaviour: 'flattert friedlich umher, oft zu viert', area: 'Ebene 1 und 2 · später Höhlen', special: 'Flatterhaft: sehr schwer zu treffen (Flee 40)', loot: 'Fledermausflügel 55 % · Fledermauszahn 20 % · Flederhaube (Kopf) 0,5 % · Flederkern 0,01 %', exp: '120 / 85' },
  kreischer: { name: 'Kreischer', family: 'Fledermäuse', level: 15, hp: '520', behaviour: 'greift an (5 Felder)', area: 'Ebene 2 · später Höhlen', special: 'Kreischen: verwirrt 3 s (man läuft in zufällige Richtungen)', loot: 'Fledermausflügel 50 % · Hufeisennase 15 % · Lauscherohren (Kopf oben, Dex +2) 0,4 % · Kreischkern 0,01 %', exp: '240 / 170' },
  saugflatterer: { name: 'Saugflatterer', family: 'Fledermäuse', level: 19, hp: '760', behaviour: 'greift an, besonders Verletzte', area: 'Ebene 2: Fledermausquartier · später Höhlen', special: 'Blutsauger: heilt sich um die Hälfte des Schadens, den er macht', loot: 'Blutzahn 45 % · Rote Tinktur (heilt 150 HP) 8 % · Nachtumhang (Umhang, Flee +3) 0,3 % · Saugkern 0,01 %', exp: '380 / 265' },
  nachtschwinge: { name: 'Die Alte Nachtschwinge', family: 'Fledermäuse', level: 28, hp: '18 000', behaviour: 'Familienboss, greift an', area: 'Ebene 2: Fledermausquartier · später auch tief in Höhlen', special: 'Ultraschall rundum: betäubt 1,5 s · Sturzflug auf ein entferntes Ziel · ruft einen Schwarm Flederlinge', loot: 'Nachtschwingenfeder 100 % (3–5) · Schwingenmantel (Umhang) 3 % · Echostab (Stab) 2 % · Nachtherz 0,5 %', exp: '5 200 / 3 600' },
  schlammwaelzer: { name: 'Schlammwälzer', family: 'Kullerkäfer', level: 13, hp: '520', behaviour: 'friedlich, rollt seinen Ballen', area: 'Ebene 1, an den Rinnen', special: 'Schlammballen: wer davon getroffen wird, läuft 3 s langsamer', loot: 'Schlammklumpen 55 % · Kullerpanzer 15 % · Schlammstiefel (Schuhe, Vit +2) 0,4 % · Schlammkern 0,01 %', exp: '190 / 130' },
  rohrkugler: { name: 'Rohrkugler', family: 'Kugelkäfer', level: 15, hp: '600', behaviour: 'friedlich; eingerollt sehr hart', area: 'Ebene 1 und 2', special: 'Rollt sich ein (Verteidigung ×2) und kugelt durch die Rinnen davon', loot: 'Grünspanplatte 50 % · Kupferdraht 20 % · Rohrschild (Schild) 0,4 % · Rohrkern 0,01 %', exp: '230 / 160' },
};
const ORDER = Object.keys(INFO) as Kind[];
let key: Kind = 'kanalratte';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- Bilder

const DEF = (id: Kind): MonsterDef => MONSTERS[id];
const cache = new Map<string, HTMLCanvasElement>();
function sprite(id: Kind, anim: MonsterAnim, f: number, dir8: number): HTMLCanvasElement {
  const ck = `${id}|${anim}|${f}|${dir8}`;
  let c = cache.get(ck);
  if (c) return c;
  const i = ((dir8 % 8) + 8) % 8, view = i <= 4 ? i : 8 - i, mirror = i > 4;
  const base = renderSprite(DEF(id).build(anim, f), view, DEF(id).size ?? {});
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
const footOf = (id: Kind): [number, number] => {
  const z = DEF(id).size;
  return z ? [z.originX, z.h - (SH - OY)] : [OX, OY];
};
const frameAt = (id: Kind, anim: MonsterAnim, t: number): number => {
  const ms = DEF(id).ms[anim], total = ms.reduce((a, b) => a + b, 0);
  let r = t % total;
  for (let i = 0; i < ms.length; i++) {
    if (r < ms[i]) return i;
    r -= ms[i];
  }
  return 0;
};
const flies = (id: Kind): boolean => INFO[id].family === 'Fledermäuse';
function shadow(g: CanvasRenderingContext2D, x: number, y: number, rx: number, alpha = 0.4): void {
  g.fillStyle = `rgba(10,12,8,${alpha})`;
  for (let dy = -2; dy <= 2; dy++) {
    const w = Math.round(rx * Math.sqrt(1 - (dy / 2.6) ** 2));
    g.fillRect(Math.round(x) - w, Math.round(y) + dy, w * 2, 1);
  }
}
const shadowSize = (id: Kind): number => Math.round((DEF(id).shadow ?? 1) * 3.6 * (flies(id) ? 0.7 : 1));
/** Nasser Kanalboden: dunkle Pflastersteine mit Fugen und Pfützen */
function makeGround(w: number, h: number, seed = 5): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#4a4740';
  g.fillRect(0, 0, w, h);
  let s = seed;
  const r = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < h; y += 6) {
    const off = ((y / 6) % 2) * 4;
    for (let x = -off; x < w; x += 9) {
      const k = r();
      g.fillStyle = k > 0.7 ? '#57534a' : k > 0.35 ? '#504c44' : '#47443d';
      g.fillRect(x + 1, y + 1, 8, 5);
    }
  }
  for (let i = 0; i < (w * h) / 1400; i++) {
    g.fillStyle = 'rgba(70,100,80,0.45)';
    const px = r() * w, py = r() * h;
    g.fillRect(Math.floor(px), Math.floor(py), 6 + Math.floor(r() * 10), 2);
  }
  return c;
}
const put = (g: CanvasRenderingContext2D, id: Kind, img: HTMLCanvasElement, x: number, y: number, alpha = 1): void => {
  const [fx, fy] = footOf(id);
  shadow(g, x, y, shadowSize(id), 0.4 * alpha);
  g.globalAlpha = alpha;
  g.drawImage(img, Math.round(x - fx), Math.round(y - fy));
  g.globalAlpha = 1;
};

// ---------------------------------------------------------------- Tabelle

document.getElementById('table')!.innerHTML =
  '<thead><tr><th>Art</th><th>Familie</th><th>Lvl</th><th>HP</th><th>Verhalten</th><th>Wo</th><th>Besonderheit</th><th>Beute (Entwurf)</th><th>EXP</th></tr></thead><tbody>' +
  ORDER.map((id) => {
    const i = INFO[id];
    return `<tr><td><b>${i.name}</b></td><td>${i.family}</td><td>${i.level}</td><td>${i.hp}</td><td>${i.behaviour}</td><td>${i.area}</td><td>${i.special}</td><td>${i.loot}</td><td>${i.exp}</td></tr>`;
  }).join('') +
  '</tbody>';

// ---------------------------------------------------------------- Einzelansicht

const vbOf = (id: Kind): { w: number; h: number } => {
  const z = DEF(id).size;
  return z ? { w: z.w, h: z.h - 10 } : { w: SW, h: 100 };
};
function makeCells(rowId: string, names: string[]): HTMLCanvasElement[] {
  const row = document.getElementById(rowId)!;
  row.innerHTML = '';
  const VB = vbOf(key);
  return names.map((n) => {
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
    row.append(cell);
    return c;
  });
}
function drawCell(c: HTMLCanvasElement, img: HTMLCanvasElement, alpha = 1): void {
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, c.width, c.height);
  const [fx, fy] = footOf(key);
  shadow(g, fx, fy, shadowSize(key), 0.4 * alpha);
  g.globalAlpha = alpha;
  g.drawImage(img, 0, 0);
  g.globalAlpha = 1;
}
const VIEWS = ['Vorn', 'Schräg vorn', 'Seite', 'Schräg hinten', 'Hinten'];
let idle: HTMLCanvasElement[] = [], move: HTMLCanvasElement[] = [], atk: HTMLCanvasElement[] = [], hurt: HTMLCanvasElement[] = [];
function buildRows(): void {
  idle = makeCells('rowIdle', VIEWS);
  move = makeCells('rowMove', VIEWS);
  atk = makeCells('rowAtk', ['Bereit', 'Ausholen', 'Zuschlagen', 'Treffer']);
  hurt = makeCells('rowHurt', ['Getroffen', 'Nachzucken', 'Fallen 1', '2', '3', '4', 'Liegen']);
  const i = INFO[key];
  document.getElementById('facts')!.innerHTML = ([['Familie', i.family], ['Level', String(i.level)], ['HP', i.hp], ['Verhalten', i.behaviour], ['EXP', i.exp]] as const).map(([a, b]) => `<span class="fact">${a}: <b>${b}</b></span>`).join('');
}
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
      if (reduce) drawSprites(0);
    });
    box.append(b);
  }
}

// ---------------------------------------------------------------- Familienbilder

function familyCanvas(id: string, ids: Kind[], widths: number[], h: number): (t: number) => void {
  const c = document.getElementById(id) as HTMLCanvasElement;
  const W = 40 + widths.reduce((a, b) => a + b + 14, 0);
  c.width = W;
  c.height = h;
  const g = c.getContext('2d')!;
  const bg = makeGround(W, h, id.length * 13);
  const novice = figureSprite({ ...defaultLook('m'), weapon: 'club' }, 'idle', 0, 0);
  return (t) => {
    g.imageSmoothingEnabled = false;
    g.drawImage(bg, 0, 0);
    const gy = h - 10;
    let x = 22;
    shadow(g, x, gy, 11);
    g.drawImage(novice, x - OX, gy - OY);
    x += 26;
    ids.forEach((k, i) => {
      x += widths[i] / 2;
      put(g, k, sprite(k, 'idle', frameAt(k, 'idle', t + x * 9), 1), x, gy);
      x += widths[i] / 2 + 14;
    });
  };
}
const famRats = familyCanvas('fam-rats', ['kanalratte', 'rattenlaeufer', 'pestratte', 'rattenkoenig'], [64, 64, 74, 200], 190);
const famBats = familyCanvas('fam-bats', ['flederling', 'kreischer', 'saugflatterer', 'nachtschwinge'], [80, 90, 100, 230], 220);
const famBeetles = familyCanvas('fam-beetles', ['schlammwaelzer', 'rohrkugler'], [80, 64], 110);

function drawSprites(t: number): void {
  idle.forEach((c, v) => drawCell(c, sprite(key, 'idle', frameAt(key, 'idle', t), v)));
  move.forEach((c, v) => drawCell(c, sprite(key, 'move', frameAt(key, 'move', t), v)));
  atk.forEach((c, i) => drawCell(c, sprite(key, 'attack', i, 1)));
  hurt.forEach((c, i) => (i < 2 ? drawCell(c, sprite(key, 'hurt', i, 0)) : drawCell(c, sprite(key, 'die', i - 2, 1), i === 6 ? 0.55 : 1)));
  famRats(t);
  famBats(t);
  famBeetles(t);
}

// ---------------------------------------------------------------- 3D: die Kanäle mit dem Spielcode

const canvas = document.getElementById('world') as HTMLCanvasElement;
const labels = document.getElementById('labels')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0b09);
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 300);
const LEVELS = { kanal1: generateKanal1(), kanal2: generateKanal2() };
let level: keyof typeof LEVELS = 'kanal1';
const world = new World(LEVELS.kanal1, scene);
const hidden = document.createElement('div');
hidden.hidden = true;
document.body.append(hidden);

interface Walker { view: EntityView; id: Kind | 'novice'; label: HTMLDivElement; area: [number, number, number, number]; x: number; y: number; tx: number; ty: number; wait: number }
let walkers: Walker[] = [];
let nextId = 1;
const POP: Record<keyof typeof LEVELS, [Kind | 'novice', keyof typeof KANAL_AREAS | [number, number, number, number]][]> = {
  kanal1: [
    ['novice', [4, 3, 7, 6]],
    ['kanalratte', 'k1Nest'], ['kanalratte', 'k1Nest'], ['kanalratte', 'k1Nest'], ['kanalratte', 'k1TunnelA'], ['kanalratte', 'k1TunnelB'],
    ['rattenlaeufer', 'k1TunnelA'], ['rattenlaeufer', 'k1Middle'],
    ['schlammwaelzer', 'k1TunnelA'], ['schlammwaelzer', 'k1TunnelB'], ['rohrkugler', 'k1Pump'], ['rohrkugler', 'k1TunnelB'],
    ['flederling', 'k1Middle'], ['flederling', 'k1Middle'], ['flederling', 'k1TunnelA'],
  ],
  kanal2: [
    ['novice', [3, 44, 8, 48]],
    ['rattenkoenig', [29, 5, 34, 7]], ['pestratte', 'k2Lair'], ['pestratte', 'k2Lair'], ['kanalratte', 'k2Lair'],
    ['pestratte', 'k2Hall'], ['rohrkugler', 'k2Hall'], ['rohrkugler', 'k2East'],
    ['nachtschwinge', [47, 5, 52, 8]], ['saugflatterer', 'k2Roost'], ['saugflatterer', 'k2East'], ['kreischer', 'k2Crypt'], ['kreischer', 'k2Hall'], ['flederling', 'k2Hall'], ['flederling', 'k2Hall'],
  ],
};
function freeCell(area: [number, number, number, number]): [number, number] {
  const m = LEVELS[level];
  for (let t = 0; t < 200; t++) {
    const x = area[0] + Math.floor(Math.random() * (area[2] - area[0] + 1)), y = area[1] + Math.floor(Math.random() * (area[3] - area[1] + 1));
    if (m.walkable[y * m.width + x]) return [x, y];
  }
  return [area[0], area[1]];
}
function populate(): void {
  for (const w of walkers) {
    w.view.dispose(scene);
    w.label.remove();
  }
  walkers = [];
  for (const [id, a] of POP[level]) {
    const area = typeof a === 'string' ? KANAL_AREAS[a] : a;
    const [x, y] = freeCell(area);
    const base: EntityState = { id: nextId++, kind: 'monster', name: '', x, y, dir: 0, headDir: 0, hp: 1, maxHp: 1, sitting: false, dead: false, look: null, walk: null };
    const st: EntityState = id === 'novice' ? { ...base, kind: 'player', name: 'Novice', look: { ...defaultLook('m'), weapon: 'club' } } : { ...base, monster: id, name: INFO[id].name };
    const view = new EntityView(st, world, scene, hidden);
    const label = document.createElement('div');
    label.className = `lbl${id !== 'novice' && /König|Nachtschwinge/.test(INFO[id].name) ? ' boss' : ''}`;
    label.textContent = id === 'novice' ? 'Novice' : `${INFO[id].name} · Lv ${INFO[id].level}`;
    labels.append(label);
    walkers.push({ view, id, label, area, x, y, tx: x, ty: y, wait: performance.now() + Math.random() * 3000 });
  }
}

const SPOTS: Record<keyof typeof LEVELS, [string, number, number][]> = {
  kanal1: [['Einstieg (Leiter)', 6, 8], ['Rattennest', 17, 22], ['Hauptrinne', 30, 22], ['Pumpenraum', 42, 22], ['Treppe hinunter', 53, 38], ['Ganze Ebene', 30, 22]],
  kanal2: [['Ankunft (Treppe)', 7, 45], ['Zisterne', 31, 30], ['Überflutete Gruft', 7, 20], ['Fledermausquartier', 50, 7], ['Thronkammer', 31, 8], ['Ganze Ebene', 29, 26]],
};
const cam = { yaw: 0, pitch: 0.92, dist: 20, target: new THREE.Vector3(6, 0, 8) };
function spotButtons(): void {
  const box = document.getElementById('spots')!;
  box.innerHTML = '<span>Ort</span>';
  SPOTS[level].forEach(([name, x, z], i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    b.setAttribute('aria-pressed', String(i === 0));
    b.addEventListener('click', () => {
      const all = name === 'Ganze Ebene';
      Object.assign(cam, { yaw: 0, pitch: all ? 1.2 : 0.92, dist: all ? 82 : 20 });
      cam.target.set(x, 0, z);
      box.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    });
    box.append(b);
  });
  const [, x, z] = SPOTS[level][0];
  Object.assign(cam, { yaw: 0, pitch: 0.92, dist: 20 });
  cam.target.set(x, 0, z);
}
{
  const box = document.getElementById('levels')!;
  for (const [id, name] of [['kanal1', 'Ebene 1: Obere Kanäle'], ['kanal2', 'Ebene 2: Alte Zisterne']] as const) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    b.setAttribute('aria-pressed', String(id === level));
    b.addEventListener('click', () => {
      level = id;
      world.setMap(LEVELS[id]);
      populate();
      spotButtons();
      box.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    });
    box.append(b);
  }
}
populate();
spotButtons();

let drag: { x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (e) => {
  drag = { x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (e.shiftKey || e.buttons === 2) {
    // verschieben
    const s = cam.dist * 0.0022;
    cam.target.x -= (e.clientX - drag.x) * s * Math.cos(cam.yaw) + (e.clientY - drag.y) * s * Math.sin(cam.yaw);
    cam.target.z -= (e.clientY - drag.y) * s * Math.cos(cam.yaw) - (e.clientX - drag.x) * s * Math.sin(cam.yaw);
  } else cam.yaw -= (e.clientX - drag.x) * 0.008;
  drag = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointerup', () => (drag = null));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    cam.dist = Math.max(6, Math.min(110, cam.dist * (e.deltaY > 0 ? 1.1 : 0.9)));
  },
  { passive: false },
);

/** Gegner laufen in ihrem Gebiet umher wie im Spiel: Zelle für Zelle mit der Laufmechanik der Figuren */
function wander(w: Walker, now: number): void {
  const m = LEVELS[level];
  if (w.id === 'novice' || now < w.wait) return;
  if (w.tx !== w.x || w.ty !== w.y) {
    // angekommen
    w.x = w.tx;
    w.y = w.ty;
    w.view.stop(w.x, w.y, w.view.state.dir);
    w.wait = now + 1200 + Math.random() * 3500;
    return;
  }
  const [gx, gy] = freeCell([Math.max(w.area[0], w.x - 4), Math.max(w.area[1], w.y - 4), Math.min(w.area[2], w.x + 4), Math.min(w.area[3], w.y + 4)]);
  const path: [number, number][] = [];
  let cx = w.x, cy = w.y;
  while ((cx !== gx || cy !== gy) && path.length < 8) {
    const nx = cx + Math.sign(gx - cx), ny = cy + Math.sign(gy - cy);
    if (!m.walkable[ny * m.width + nx]) break;
    path.push([nx, ny]);
    cx = nx;
    cy = ny;
  }
  if (!path.length) {
    w.wait = now + 800;
    return;
  }
  const ms = flies(w.id) ? 260 : w.id === 'rattenlaeufer' ? 240 : w.id === 'rattenkoenig' || w.id === 'nachtschwinge' ? 600 : 400;
  w.view.startWalk({ from: [w.x, w.y], path, msPerCell: ms, startedAt: now });
  w.tx = cx;
  w.ty = cy;
  w.wait = now + path.length * ms * 1.42;
}

const camUp = new THREE.Vector3();
const t0 = performance.now();
function frame(now: number): void {
  const t = reduce ? 0 : now - t0;
  drawSprites(t);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const horiz = Math.cos(cam.pitch) * cam.dist;
  camera.position.set(cam.target.x + Math.sin(cam.yaw) * horiz, cam.target.y + Math.sin(cam.pitch) * cam.dist, cam.target.z + Math.cos(cam.yaw) * horiz);
  camera.lookAt(cam.target.x, cam.target.y + 0.6, cam.target.z);
  camera.updateMatrixWorld();
  camUp.setFromMatrixColumn(camera.matrixWorld, 1);
  world.follow(cam.target.x, cam.target.z);
  world.update(now);
  for (const wk of walkers) {
    if (!reduce) wander(wk, now);
    wk.view.update(now, now, cam.yaw);
    const p = wk.view.headPosition(camUp).project(camera);
    wk.label.hidden = cam.dist > 40 || p.z > 1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05;
    wk.label.style.left = `${((p.x + 1) / 2) * w}px`;
    wk.label.style.top = `${((1 - p.y) / 2) * h - 4}px`;
  }
  renderer.render(scene, camera);
  if (!reduce) requestAnimationFrame(frame);
}
buildRows();
requestAnimationFrame(frame);
