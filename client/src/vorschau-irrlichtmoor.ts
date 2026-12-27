// Vorschau: das Irrlichtmoor mit seinen Gegnern. Alles hier ist nur Ansicht, noch nicht im Spiel.
// Gebaut mit: npm run build:vorschau:irrlichtmoor

import * as THREE from 'three';
import { MOOR_DECK, MOOR_LURES, MOOR_PIERS, MOOR_ROUTE, defaultLook, findPath, generateIrrlichtmoor } from '../../shared/src/index.js';
import { EntityView } from './entities.js';
import { monsterFrame, monsterFrameAt, monsterSprite } from './figure/monster-sprites.js';
import type { MonsterAnim } from './figure/monsters.js';
import { drawMapImage } from './mapimage.js';
import { MOOR_HAZE, plankLoad } from './moor.js';
import { World } from './world.js';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const labels = document.getElementById('labels')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(MOOR_HAZE);
const fog = new THREE.Fog(MOOR_HAZE, 26, 62);
scene.fog = fog;
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 300);

const map = generateIrrlichtmoor();
const world = new World(map, scene);
const hidden = document.createElement('div');
hidden.hidden = true;
document.body.append(hidden);

// ---------------------------------------------------------------- Figuren und Gegner

const INFO: Record<string, { name: string; vals: string; what: string; loot: string }> = {
  moorkroete: { name: 'Moorkröte', vals: 'Level 11 · 420 HP · friedlich', what: 'Sitzt am Weg und quakt. Wer sie ärgert, bekommt die Zunge aus drei Feldern Entfernung ab und wird ein Stück herangezogen.', loot: 'Krötenschleim, Seerosentrank (HP und SP)' },
  irrlicht: { name: 'Irrlicht', vals: 'Level 13 · 340 HP · lockt, dann greift es an', what: 'Weicht Schlägen gut aus. Verlischt bei halben HP kurz und taucht ein paar Felder weiter wieder auf.', loot: 'Irrlichtfunke, selten ein Kern mit SP-Regeneration' },
  feuerunke: { name: 'Feuerunke', vals: 'Level 15 · 560 HP · greift an', what: 'Klein, schnell und giftig: Der feurige Bauch ist eine Warnung. Treffer brennen ein paar Sekunden nach.', loot: 'Unkengift, selten ein Dolch mit zwei Fassungen' },
  moorlaterne: { name: 'Moorlaterne', vals: 'Level 17 · 780 HP · greift an', what: 'Ein Irrlicht, das in eine alte Grubenlaterne gezogen ist. Blendet dich, dann triffst du schlechter, und ruft Irrlichter in der Nähe zu Hilfe.', loot: 'Altes Laternenglas, selten eine Kopflaterne zum Aufsetzen' },
  schlammschlucker: { name: 'Der Alte Schlammschlucker', vals: 'Level 27 · 17 000 HP · Boss, etwa alle zwei Stunden', what: 'Schläft so lange im Schlamm, dass auf seinem Rücken ein Stück Moor gewachsen ist. Bläht seine leuchtende Kehle, bevor er zuschlägt: dann ausweichen. Zieht dich mit der Zunge heran, schleudert Schlamm, der langsam macht, und ruft Kröten aus dem Laich.', loot: 'Schilfstab für Magier und Heiler, Mooskrone, sehr selten sein Kern' },
};
interface Mob { v: EntityView; el: HTMLElement | null; home: [number, number]; at: [number, number]; next: number; busy: number; roam: number }
const mobs: Mob[] = [];
let seed = 7;
const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
function tag(text: string): HTMLElement {
  const el = document.createElement('div');
  el.className = 'lbl';
  el.textContent = text;
  labels.append(el);
  return el;
}
const add = (id: string, x: number, y: number, dir: number, named = false, roam = 3): void => {
  const v = new EntityView({ id: 100 + mobs.length, kind: 'monster', name: INFO[id].name, x, y, dir, headDir: dir, hp: 1, maxHp: 1, sitting: false, dead: false, look: null, monster: id, walk: null }, world, scene, hidden);
  mobs.push({ v, el: named ? tag(INFO[id].name) : null, home: [x, y], at: [x, y], next: 800 + rnd() * 4000, busy: 0, roam });
};
add('moorkroete', 47, 38, 7, true); add('moorkroete', 52, 34, 1); add('moorkroete', 31, 31, 7); add('moorkroete', 21, 39, 1, true); add('moorkroete', 65, 39, 1);
add('irrlicht', 57, 15, 0, true); add('irrlicht', 55, 13, 7); add('irrlicht', 59, 57, 1, true); add('irrlicht', 62, 58, 1); add('irrlicht', 36, 14, 7, true);
add('moorlaterne', 58, 13, 1, true); add('moorlaterne', 61, 56, 1, true); add('moorlaterne', 34, 13, 7, true);
add('feuerunke', 40, 57, 7, true); add('feuerunke', 44, 54, 1); add('feuerunke', 38, 55, 0); add('moorkroete', 46, 57, 1, true);
add('schlammschlucker', 16, 60, 0, true, 0); add('moorkroete', 12, 57, 0); add('feuerunke', 21, 62, 1);
const me = new EntityView({ id: 1, kind: 'player', name: 'Du', x: 56, y: 36, dir: 2, headDir: 2, hp: 1, maxHp: 1, sitting: false, dead: false, look: defaultLook('m'), walk: null }, world, scene, hidden);
const meTag = tag('Du');
// Eine zweite Figur zeigt auf der morschen Abkürzung, wie die Bohlen nachgeben
const PIER = MOOR_PIERS.find((p) => p.sink)!.r, STOP = PIER[0] + 11;
const demo = new EntityView({ id: 2, kind: 'player', name: 'Bruno', x: PIER[2], y: PIER[1], dir: 2, headDir: 2, hp: 1, maxHp: 1, sitting: false, dead: false, look: { ...defaultLook('m'), hair: 'spiky', hue: 12 }, walk: null }, world, scene, hidden);
const demoTag = tag('Bruno trödelt');

function roam(m: Mob, now: number): void {
  if (now < m.next || now < m.busy) return;
  m.next = now + 2600 + rnd() * 4200;
  if (!m.roam || rnd() < 0.3) { m.v.attack(Math.floor(rnd() * 3 + 7) % 8, now); m.busy = now + 1500; return; }
  const x = m.home[0] + Math.round((rnd() * 2 - 1) * m.roam), y = m.home[1] + Math.round((rnd() * 2 - 1) * m.roam);
  const path = findPath(map, m.at[0], m.at[1], x, y);
  if (!path?.length || path.length > 7) return;
  const ms = 360;
  m.v.startWalk({ from: m.at, path, msPerCell: ms, startedAt: now });
  m.at = path[path.length - 1];
  m.busy = now + path.length * ms * 1.45;
}

/** Bruno läuft los, bleibt stehen, sinkt ein und rettet sich im letzten Moment */
const line = (a: number, b: number): [number, number][] => Array.from({ length: Math.abs(b - a) }, (_, i) => [a + Math.sign(b - a) * (i + 1), PIER[1]]);
const SPEED = 230, T1 = (PIER[2] - STOP) * SPEED, T2 = T1 + 4600, T3 = T2 + (STOP - PIER[0]) * SPEED, T4 = T3 + 1400;
let phase = -1;
const decks = map.decks!.filter((d) => d.y0 === PIER[1] + 0.1 && d.x1 - d.x0 === 1 && d.x0 >= PIER[0] && d.x0 <= PIER[2]);
function bruno(now: number): void {
  const t = now % (T4 + 600), p = t < T1 ? 0 : t < T2 ? 1 : t < T3 ? 2 : 3;
  if (p !== phase) {
    phase = p;
    if (p === 0) { demo.stop(PIER[2], PIER[1], 2); demo.startWalk({ from: [PIER[2], PIER[1]], path: line(PIER[2], STOP), msPerCell: SPEED, startedAt: now }); }
    if (p === 2) demo.startWalk({ from: [STOP, PIER[1]], path: line(STOP, PIER[0]), msPerCell: SPEED, startedAt: now });
    demoTag.textContent = p === 1 ? 'Bruno sinkt ein …' : p === 2 ? 'Bruno rennt!' : 'Bruno';
  }
  for (const d of decks) {
    const k = `${d.x0}|${PIER[1]}`, dist = Math.abs(demo.pos.x - d.x0 - 0.5), old = plankLoad.get(k) ?? 0;
    const want = dist < 1.6 ? (p === 1 ? Math.min(1, (t - T1) / 4000) * (dist < 0.8 ? 1 : 0.55) : dist < 0.8 ? 0.16 : 0.06) : 0;
    const v = old + (want - old) * 0.12;
    plankLoad.set(k, v);
    d.h = MOOR_DECK - 0.08 - v * 0.42;
  }
}

// ---------------------------------------------------------------- Kamera

const cam = { yaw: 0, pitch: 0.7, dist: 34, target: new THREE.Vector3() };
type Preset = [string, number, number, number, number, number, number];
const PRESETS: Preset[] = [
  ['Wie im Spiel', 0, 0.92, 21, 51.5, 0.3, 36],
  ['Ganzes Moor', 0, 0.86, 96, 36, 0, 38],
  ['Wiebkes Hütte', 0.12, 0.42, 13.5, 47.2, 1, 32],
  ['Alte Weide', -0.3, 0.34, 21, 34, 2, 30],
  ['Glockenturm', -0.5, 0.3, 19, 38, 2.4, 11],
  ['Irrlichtnest', -0.35, 0.45, 17, 57, 0.6, 15],
  ['Morsche Bohlen', 0.45, 0.42, 12, STOP + 0.5, 0.2, PIER[1] + 0.5],
  ['Laichgrund', 0.75, 0.8, 18, 42, 0.4, 56],
  ['Schlammloch', -0.15, 0.55, 17, 16, 0.8, 60],
];
const camBox = document.getElementById('cams')!;
const press = (box: HTMLElement, b: Element | null): void => box.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
function setCam([, yaw, pitch, dist, x, y, z]: Preset): void {
  Object.assign(cam, { yaw, pitch, dist });
  cam.target.set(x, y, z);
}
function button(box: HTMLElement, text: string, on: () => void): void {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.addEventListener('click', () => { on(); press(box, b); });
  box.append(b);
}
// Nur beim Entwickeln: beliebige Stellen für Bildschirmfotos ansteuern
if (import.meta.env.DEV) Object.assign(window, { __cam: setCam });
for (const p of PRESETS) button(camBox, p[0], () => setCam(p));
setCam(PRESETS[0]);
press(camBox, camBox.firstElementChild);

let drag: { x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  cam.yaw -= (e.clientX - drag.x) * 0.007;
  if (e.pointerType === 'mouse') cam.pitch = Math.max(0.1, Math.min(1.35, cam.pitch + (e.clientY - drag.y) * 0.005));
  drag = { x: e.clientX, y: e.clientY };
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => (drag = null));
canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist = Math.max(6, Math.min(100, cam.dist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });

const up = new THREE.Vector3();
function place(v: EntityView, el: HTMLElement | null, now: number, w: number, h: number): void {
  v.update(now, now, cam.yaw);
  if (!el) return;
  const p = v.headPosition(up).project(camera);
  el.hidden = cam.dist > 40 || Math.abs(p.x) > 0.96 || Math.abs(p.y) > 0.96 || p.z > 1;
  el.style.left = `${((p.x + 1) / 2) * w}px`;
  el.style.top = `${((1 - p.y) / 2) * h - 4}px`;
}

// ---------------------------------------------------------------- Übersichtskarte

function drawPlan(): void {
  const c = document.getElementById('plan') as HTMLCanvasElement, px = 14, g = c.getContext('2d')!;
  c.width = map.width * px;
  c.height = map.height * px;
  g.drawImage(drawMapImage(map, px), 0, 0);
  const path = (pts: [number, number][], color: string, dash: number[] = []): void => {
    for (const [w, col] of [[11, 'rgb(12 20 18 / 0.6)'], [6, color]] as const) {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x * px, y * px) : g.moveTo(x * px, y * px)));
      Object.assign(g, { lineWidth: w, strokeStyle: col, lineJoin: 'round', lineCap: 'round' });
      g.setLineDash(dash);
      g.stroke();
    }
    g.setLineDash([]);
  };
  for (const { r, sink } of MOOR_PIERS) if (sink) path([[r[0], r[1] + 1], [r[2] + 1, r[1] + 1]], '#ffb35c', [14, 14]);
  for (const l of MOOR_LURES) path(l, '#58e08e');
  path(MOOR_ROUTE, '#6cc4ff');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const badge = ([t, x, y]: readonly [string, number, number]): void => {
    g.font = '700 26px system-ui, sans-serif';
    g.fillStyle = '#e9b76a';
    g.beginPath();
    g.roundRect(x * px - 19, y * px - 19, 38, 38, 9);
    g.fill();
    g.fillStyle = '#2b1e0c';
    g.fillText(t, x * px, y * px + 2);
  };
  ([['1', 46.5, 30], ['2', 34.5, 27], ['3', 21, 38], ['4', 39.5, 8.5], ['5', 57.5, 12], ['5', 61, 59], ['6', 42, 58], ['7', 16, 63]] as const).forEach(badge);
  g.font = '700 24px system-ui, sans-serif';
  for (const [t, x, y, al] of [['Käferwald →', 71, 33, 'right'], ['← Klapperschlucht', 1, 35, 'left']] as const) {
    g.textAlign = al;
    Object.assign(g, { lineWidth: 6, strokeStyle: 'rgb(12 20 18 / 0.85)', fillStyle: '#fff' });
    g.strokeText(t, x * px, y * px);
    g.fillText(t, x * px, y * px);
  }
}
drawPlan();

// ---------------------------------------------------------------- Gegnerkarten

const ANIMS: [MonsterAnim, string][] = [['idle', 'Stehen'], ['move', 'Laufen'], ['attack', 'Angreifen'], ['hurt', 'Getroffen'], ['die', 'Umfallen']];
let anim: MonsterAnim = 'idle', since = 0;
const animBox = document.getElementById('anims')!;
for (const [a, n] of ANIMS) button(animBox, n, () => { anim = a; since = performance.now(); });
press(animBox, animBox.firstElementChild);
const cards = Object.entries(INFO).map(([id, i]) => {
  const card = document.createElement('div'), boss = id === 'schlammschlucker';
  card.className = `card foe${boss ? ' boss' : ''}`;
  card.innerHTML = `<h3>${i.name}</h3><canvas role="img" aria-label="${i.name} von vorn, der Seite und hinten"></canvas><p class="vals">${i.vals}</p><p>${i.what}</p><p><b>Beute:</b> ${i.loot}</p>`;
  document.getElementById('foes')!.append(card);
  const c = card.querySelector('canvas')!, fr = monsterFrame(id), cw = boss ? 200 : 84, ch = boss ? 150 : 88, n = boss ? 3 : 3;
  c.width = cw * n;
  c.height = ch;
  return { id, c, g: c.getContext('2d')!, fr, cw, ch, n };
});
function drawCards(now: number): void {
  for (const { id, c, g, fr, cw, ch, n } of cards) {
    g.clearRect(0, 0, c.width, c.height);
    // kurze Pause nach jedem Durchlauf, damit man Treffer und Umfallen erkennt
    const f = monsterFrameAt(id, anim, now - since);
    for (let k = 0; k < n; k++) {
      const img = monsterSprite(id, anim, f, k === 2 ? 3 : k);
      g.fillStyle = 'rgb(20 28 20 / 0.28)';
      g.beginPath();
      g.ellipse(cw * (k + 0.5), ch - 12, fr.w * (id === 'schlammschlucker' ? 0.24 : 0.13), id === 'schlammschlucker' ? 7 : 3, 0, 0, 7);
      g.fill();
      g.drawImage(img, Math.round(cw * (k + 0.5) - fr.footX), Math.round(ch - 12 - fr.footY));
    }
  }
}

// ---------------------------------------------------------------- Schleife

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let seen = true;
new IntersectionObserver(([e]) => (seen = e.isIntersecting)).observe(canvas);
function frame(now: number): void {
  requestAnimationFrame(frame);
  drawCards(reduce ? since : now);
  if (!seen) return;
  const w = canvas.clientWidth, h = canvas.clientHeight, pr = renderer.getPixelRatio();
  if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  // Der Nebel rückt mit der Kamera, sonst verschluckt er auf dem Handy und in der Übersicht alles
  const far = Math.max(1, 1.25 / camera.aspect), dist = cam.dist * far, horiz = Math.cos(cam.pitch) * dist;
  fog.near = dist * 0.78 + 3;
  fog.far = dist * 1.6 + 26;
  camera.position.set(cam.target.x + Math.sin(cam.yaw) * horiz, cam.target.y + Math.sin(cam.pitch) * dist, cam.target.z + Math.cos(cam.yaw) * horiz);
  camera.lookAt(cam.target);
  camera.updateMatrixWorld();
  up.setFromMatrixColumn(camera.matrixWorld, 1);
  world.follow(cam.target.x, cam.target.z);
  world.update(now);
  if (!reduce) { bruno(now); for (const m of mobs) roam(m, now); }
  for (const m of mobs) place(m.v, m.el, now, w, h);
  place(me, meTag, now, w, h);
  place(demo, demoTag, now, w, h);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
