// Vorschau: die Klapperschlucht mit ihren Gegnern. Alles hier ist nur Ansicht, noch nicht im Spiel.
// Gebaut mit: npm run build:vorschau:klapperschlucht

import * as THREE from 'three';
import { CANYON_BRIDGES, CANYON_CABLE, CANYON_ROUTE, KLAMM, defaultLook, findPath, generateKlapperschlucht } from '../../shared/src/index.js';
import { CANYON_HAZE, basketAt, canyonGusts } from './canyon.js';
import { EntityView } from './entities.js';
import { monsterFrame, monsterFrameAt, monsterSprite } from './figure/monster-sprites.js';
import type { MonsterAnim } from './figure/monsters.js';
import { drawMapImage } from './mapimage.js';
import { World } from './world.js';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const labels = document.getElementById('labels')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(CANYON_HAZE);
const fog = new THREE.Fog(CANYON_HAZE, 26, 62);
scene.fog = fog;
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 300);

const map = generateKlapperschlucht();
const world = new World(map, scene);
const hidden = document.createElement('div');
hidden.hidden = true;
document.body.append(hidden);

// ---------------------------------------------------------------- Figuren und Gegner

const INFO: Record<string, { name: string; vals: string; what: string; loot: string }> = {
  geroellechse: { name: 'Geröllechse', vals: 'Level 17 · 820 HP · friedlich', what: 'Drückt sich flach auf den Boden und sieht dann aus wie ein Steinhaufen. Der Panzer schluckt viel Schaden; solange sie sich duckt, sogar noch mehr. Zauber gehen glatt durch.', loot: 'Panzerstein, selten ein Kern mit Abwehr' },
  klapperbein: { name: 'Klapperbein', vals: 'Level 18 · 740 HP · greift an', what: 'Ein Gerippe mit Knochenkeule. Man hört es, bevor man es sieht. Fällt es um, setzt es sich manchmal noch einmal zusammen. Heilzauber tun ihm weh.', loot: 'Klapperknochen, selten das rote Stirnband zum Aufsetzen' },
  knochenschuetze: { name: 'Knochenschütze', vals: 'Level 20 · 690 HP · greift aus der Ferne an', what: 'Schleudert Wirbelknochen über sechs Felder und weicht zurück, wenn du näher kommst. Steht gern hinter den Klapperbeinen.', loot: 'Wirbelknochen, selten der Schlapphut mit Harpyienfeder' },
  kluftwaran: { name: 'Kluftwaran', vals: 'Level 21 · 1350 HP · greift an', what: 'Die große, übel gelaunte Verwandtschaft der Geröllechse. Fegt mit dem Schwanz alles weg, was um ihn herum steht.', loot: 'Glutzacke, selten ein Einhandschwert mit Fassung' },
  schluchtharpyie: { name: 'Schluchtharpyie', vals: 'Level 30 · 21 000 HP · Boss, etwa alle zwei Stunden', what: 'Herrin des Horsts. Steigt auf, kreischt und stürzt sich dann auf den, der am weitesten weg steht. Ihr Flügelschlag schiebt euch Richtung Abgrund: Sobald Windfäden aufziehen, stehen bleiben und festhalten. Bei halben HP ruft sie Klapperbeine herauf.', loot: 'Sturmfeder, Federkrone, Windstab oder Sturmklinge, sehr selten ihr Kern' },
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
add('geroellechse', 60, 38, 7, true); add('geroellechse', 64, 32, 1); add('geroellechse', 38, 38, 1, true); add('geroellechse', 32, 32, 7); add('geroellechse', 12, 33, 7, true); add('geroellechse', 6, 40, 1);
add('kluftwaran', 63, 15, 1, true); add('kluftwaran', 57, 18, 7); add('kluftwaran', 60, 23, 1, true, 2); add('kluftwaran', 9, 15, 7, true);
add('klapperbein', 50, 61, 1, true); add('klapperbein', 45, 59, 7); add('klapperbein', 37, 61, 0, true); add('klapperbein', 25, 60, 7, true); add('klapperbein', 19, 61, 1);
add('knochenschuetze', 41, 60, 0, true); add('knochenschuetze', 28, 61, 7, true);
add('schluchtharpyie', 36, 11, 0, true, 1); add('klapperbein', 32, 12, 7); add('klapperbein', 40, 12, 1);
const me = new EntityView({ id: 1, kind: 'player', name: 'Du', x: 59, y: 36, dir: 2, headDir: 2, hp: 1, maxHp: 1, sitting: false, dead: false, look: defaultLook('m'), walk: null }, world, scene, hidden);
const meTag = tag('Du');
// Eine zweite Figur zeigt auf der langen Brücke, wie eine Böe abläuft
const LONG = CANYON_BRIDGES[2].r, HOLD = LONG[0] + 7;
const demo = new EntityView({ id: 2, kind: 'player', name: 'Bruno', x: LONG[2] + 1, y: LONG[1], dir: 2, headDir: 2, hp: 1, maxHp: 1, sitting: false, dead: false, look: { ...defaultLook('m'), hair: 'spiky', hue: 12 }, walk: null }, world, scene, hidden);
const demoTag = tag('Bruno');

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

/** Bruno geht über die Brücke, hält sich in der Böe fest und läuft danach weiter */
const line = (a: number, b: number): [number, number][] => Array.from({ length: Math.abs(b - a) }, (_, i) => [a + Math.sign(b - a) * (i + 1), LONG[1]]);
const SPEED = 230, FROM = LONG[2] + 1, TO = LONG[0] - 1, T1 = (FROM - HOLD) * SPEED, WARN = T1 - 900, BLOW = T1 + 700, T2 = BLOW + 2900, T3 = T2 + (HOLD - TO) * SPEED, CYCLE = T3 + 2600;
const ramp = (t: number, a: number, b: number, soft: number): number => Math.max(0, Math.min(1, (t - a) / soft, (b - t) / soft));
let phase = -1;
function gustShow(now: number): void {
  const t = now % CYCLE, p = t < T1 ? 0 : t < T2 ? 1 : t < T3 ? 2 : 3;
  if (p !== phase) {
    phase = p;
    if (p === 0) { demo.stop(FROM, LONG[1], 2); demo.startWalk({ from: [FROM, LONG[1]], path: line(FROM, HOLD), msPerCell: SPEED, startedAt: now }); }
    if (p === 2) demo.startWalk({ from: [HOLD, LONG[1]], path: line(HOLD, TO), msPerCell: SPEED, startedAt: now });
  }
  demoTag.textContent = t < WARN ? 'Bruno' : t < T1 ? 'Es klappert …' : t < T2 ? 'Bruno hält sich fest' : 'Bruno';
  for (const g of canyonGusts) { g.warn = ramp(t, WARN, T2, 350); g.blow = ramp(t, BLOW, T2 + 300, 300); }
}
if (import.meta.env.DEV) Object.assign(window, { __gust: [T1 + 1800, CYCLE] });

// ---------------------------------------------------------------- Kamera

const cam = { yaw: 0, pitch: 0.7, dist: 34, target: new THREE.Vector3() };
type Preset = [string, number, number, number, number, number, number];
const PRESETS: Preset[] = [
  ['Wie im Spiel', 0, 0.92, 21, 55.5, 0.2, 36],
  ['Ganze Schlucht', 0, 0.86, 96, 36, -1, 38],
  ['Lange Brücke', 0.35, 0.5, 20, 22.5, -0.6, 38],
  ['Blick in die Tiefe', -0.12, 0.62, 30, 49.5, -3.5, 34],
  ['Seilkorb', -0.35, 0.34, 17, 57, 0.8, 4],
  ['Seilerlager', 0.2, 0.55, 15, 63.5, 0.4, 31.5],
  ['Klamm', 0.1, 0.62, 19, 40, -3.6, 60],
  ['Wasserfall', 0.12, 0.5, 19, 41.5, -2.8, 20],
  ['Horst', 0, 0.55, 19, 36, 0.9, 9.5],
];
const camBox = document.getElementById('cams')!;
const press = (box: HTMLElement, b: Element | null): void => box.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
let ride = false;
function setCam([name, yaw, pitch, dist, x, y, z]: Preset): void {
  Object.assign(cam, { yaw, pitch, dist });
  cam.target.set(x, y, z);
  ride = name === 'Seilkorb';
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
  path(KLAMM, '#ffb35c');
  path(CANYON_CABLE, '#f4f0e4', [16, 14]);
  path([[36, 35], [35.5, 30], [36, 25], [36, 12]], '#ff7a68');
  path(CANYON_ROUTE, '#6cc4ff');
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
  ([['1', 49.3, 32.8], ['2', 22.5, 41], ['3', 57.5, 2], ['3', 13.5, 2], ['4', 65.8, 27.6], ['5', 36, 63], ['6', 41, 21.6], ['7', 32, 8]] as const).forEach(badge);
  g.font = '700 24px system-ui, sans-serif';
  for (const [t, x, y, al] of [['Irrlichtmoor →', 71, 38.6, 'right'], ['← Schwebende Weiden', 1, 33, 'left']] as const) {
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
  const card = document.createElement('div'), boss = id === 'schluchtharpyie';
  card.className = `card foe${boss ? ' boss' : ''}`;
  card.innerHTML = `<h3>${i.name}</h3><canvas role="img" aria-label="${i.name} von vorn, der Seite und hinten"></canvas><p class="vals">${i.vals}</p><p>${i.what}</p><p><b>Beute:</b> ${i.loot}</p>`;
  document.getElementById('foes')!.append(card);
  const c = card.querySelector('canvas')!, fr = monsterFrame(id), cw = boss ? 200 : 110, ch = boss ? 150 : 88, n = boss ? 3 : 3;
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
      g.ellipse(cw * (k + 0.5), ch - 12, fr.w * (id === 'schluchtharpyie' ? 0.12 : 0.13), id === 'schluchtharpyie' ? 7 : 3, 0, 0, 7);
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
  if (ride && basketAt.x) cam.target.set(basketAt.x, basketAt.y - 1.5, basketAt.z);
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
  if (!reduce) { gustShow(now); for (const m of mobs) roam(m, now); }
  for (const m of mobs) place(m.v, m.el, now, w, h);
  place(me, meTag, now, w, h);
  place(demo, demoTag, now, w, h);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
