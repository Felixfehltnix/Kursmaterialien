// Vorschau: die Laternenkirche in Perseia, außen auf dem Tempel-Bauplatz und innen als eigener Raum.
// Gebaut mit: npm run build:vorschau:kirche

import * as THREE from 'three';
import { LATERNENKIRCHE, type Look, defaultLook, generateInterior, generatePerseia } from '../../shared/src/index.js';
import { storyTexture } from './church.js';
import { EntityView } from './entities.js';
import { World } from './world.js';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const labels = document.getElementById('labels')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const DAY = new THREE.Color(0xb9cfc4), NIGHT = new THREE.Color(0x141a30);
scene.background = DAY.clone();
const fog = new THREE.Fog(DAY.getHex(), 40, 90);
scene.fog = fog;
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 300);

// ---------------------------------------------------------------- Karten und Figuren

const city = generatePerseia();
const plot = city.structures.find((s) => s.kind === 'site' && s.label === 'Tempel')!;
Object.assign(plot, { kind: 'church', label: 'Laternenkirche' });
const inside = generateInterior('laternenkirche', LATERNENKIRCHE);
const world = new World(city, scene);

const look = (l: Partial<Look> & Pick<Look, 'sex' | 'hair' | 'hue'>): Look => ({ ...defaultLook(l.sex), weapon: 'none', outfit: 'heiler', ...l });
const isolde = look({ sex: 'f', hair: 'bun', hue: 42 });
const anselm = look({ sex: 'm', hair: 'parted', hue: 22, mid: 'glasses' });
const fenja = look({ sex: 'f', hair: 'twin', hue: 14 });
interface Guest { name: string; x: number; y: number; dir: number; look: Look }
const door = { x: plot.x + Math.floor(plot.w / 2), y: plot.y + plot.h };
const GUESTS: Record<'out' | 'in', Guest[]> = {
  out: [
    { name: 'Fenja', x: door.x + 6, y: door.y, dir: 1, look: fenja },
    { name: 'Du', x: door.x, y: door.y + 1, dir: 4, look: defaultLook('m') },
  ],
  in: [
    { name: 'Mutter Isolde · Hüterin der Flamme', x: inside.npcs[0].x, y: inside.npcs[0].y, dir: 0, look: isolde },
    { name: 'Bruder Anselm · Prüfer', x: inside.npcs[1].x, y: inside.npcs[1].y, dir: inside.npcs[1].dir, look: anselm },
    { name: 'Fenja · Schülerin', x: inside.npcs[2].x, y: inside.npcs[2].y, dir: inside.npcs[2].dir, look: fenja },
    { name: 'Du', x: 7, y: 8, dir: 4, look: defaultLook('m') },
  ],
};
const hidden = document.createElement('div');
hidden.hidden = true;
document.body.append(hidden);
let tags: [EntityView, HTMLElement][] = [];

// ---------------------------------------------------------------- Ansicht

const state = { place: 'out' as 'out' | 'in', time: 'day' as 'day' | 'night' };
const cam = { yaw: 0, pitch: 0.7, dist: 34, target: new THREE.Vector3() };
type Preset = [string, number, number, number, number, number, number];
const cx = plot.x + plot.w / 2, cz = plot.y + plot.h / 2;
// Name, Drehung, Neigung, Abstand, Ziel
const PRESETS: Record<'out' | 'in', Preset[]> = {
  out: [
    ['Ganze Kirche', -0.35, 0.42, 39, cx, 5.6, cz],
    ['Wie im Spiel', 0, 0.92, 20, door.x + 0.5, 0, door.y + 3],
    ['Turm', -0.6, 0.12, 15, plot.x + 1.9, 9.4, plot.y + 7.9],
    ['Portal', 0.2, 0.3, 11, door.x + 0.5, 2, door.y],
    ['Krankenstube', 0.9, 0.45, 19, plot.x + 10.5, 1.6, plot.y + 6],
  ],
  in: [
    ['Ganzer Raum', 0, 0.85, 31, 10.5, 0, 8],
    ['Wie im Spiel', 0, 0.92, 20, 7.5, 0, 8],
    ['Altar', 0, 0.28, 13, 7.5, 1.7, 2],
    ['Krankenstube', -0.45, 0.75, 13, 17, 0.4, 7.5],
    ['Luke', 0.45, 0.75, 9, 3, 0.4, 4.5],
  ],
};

function applyLight(): void {
  const night = state.time === 'night', inn = state.place === 'in';
  const hemi = scene.children.find((o): o is THREE.HemisphereLight => o instanceof THREE.HemisphereLight)!;
  hemi.intensity = night ? (inn ? 0.62 : 0.42) : 1;
  hemi.color.set(night ? 0x8fa4e0 : 0xdcebff);
  world.sun.intensity = night ? (inn ? 0.5 : 0.35) : inn ? 1.45 : 1.7;
  world.sun.color.set(night ? 0x9fb4ff : 0xfff0d2);
  if (!inn) scene.background = (night ? NIGHT : DAY).clone();
  fog.color.copy(night ? NIGHT : DAY);
}

function setCam([, yaw, pitch, dist, x, y, z]: Preset): void {
  Object.assign(cam, { yaw, pitch, dist });
  cam.target.set(x, y, z);
}

const pressed = (box: HTMLElement, on: (b: HTMLButtonElement) => boolean): void => box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(on(b))));
const camBox = document.getElementById('cams')!, placeBox = document.getElementById('place')!, timeBox = document.getElementById('time')!;

function enter(place: 'out' | 'in'): void {
  state.place = place;
  for (const [v, el] of tags) { v.dispose(scene); el.remove(); }
  world.setMap(place === 'out' ? city : inside);
  tags = GUESTS[place].map((g, k) => {
    const v = new EntityView({ id: k + 1, kind: 'player', name: g.name, x: g.x, y: g.y, dir: g.dir, headDir: g.dir, hp: 1, maxHp: 1, sitting: false, dead: false, look: g.look, walk: null }, world, scene, hidden);
    const el = document.createElement('div');
    el.className = 'lbl';
    // schmale Bildschirme: nur der Name, sonst überdecken sich die Schilder
    el.textContent = canvas.clientWidth < 600 ? g.name.split(' · ')[0] : g.name;
    labels.append(el);
    return [v, el];
  });
  applyLight();
  setCam(PRESETS[place][0]);
  camBox.replaceChildren(...PRESETS[place].map((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = p[0];
    b.addEventListener('click', () => { setCam(p); pressed(camBox, (o) => o === b); });
    return b;
  }));
  pressed(camBox, (b) => b === camBox.firstChild);
  pressed(placeBox, (b) => b.dataset.v === place);
}
placeBox.addEventListener('click', (e) => {
  const v = (e.target as HTMLElement).dataset.v;
  if (v && v !== state.place) enter(v as 'out' | 'in');
});
timeBox.addEventListener('click', (e) => {
  const v = (e.target as HTMLElement).dataset.v;
  if (!v) return;
  state.time = v as 'day' | 'night';
  applyLight();
  pressed(timeBox, (b) => b.dataset.v === v);
});
pressed(timeBox, (b) => b.dataset.v === 'day');
enter('out');

let drag: { x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  cam.yaw -= (e.clientX - drag.x) * 0.007;
  if (e.pointerType === 'mouse') cam.pitch = Math.max(0.06, Math.min(1.35, cam.pitch + (e.clientY - drag.y) * 0.005));
  drag = { x: e.clientX, y: e.clientY };
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => (drag = null));
canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist = Math.max(5, Math.min(60, cam.dist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });

const up = new THREE.Vector3();
function frame(now: number): void {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const pr = renderer.getPixelRatio();
  if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  // schmale Bildschirme: weiter weg, damit alles hineinpasst
  const dist = cam.dist * Math.max(1, 1.35 / camera.aspect), horiz = Math.cos(cam.pitch) * dist;
  camera.position.set(cam.target.x + Math.sin(cam.yaw) * horiz, cam.target.y + Math.sin(cam.pitch) * dist, cam.target.z + Math.cos(cam.yaw) * horiz);
  camera.lookAt(cam.target);
  camera.updateMatrixWorld();
  up.setFromMatrixColumn(camera.matrixWorld, 1);
  world.follow(cam.target.x, cam.target.z);
  world.update(now);
  for (const [v, el] of tags) {
    v.update(now, now, cam.yaw);
    const p = v.headPosition(up).project(camera);
    el.style.left = `${((p.x + 1) / 2) * w}px`;
    el.style.top = `${((1 - p.y) / 2) * h - 4}px`;
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- Die vier Fenster groß

const TEXTS: [string, string][] = [
  ['Der Nebel', 'Drei Tage lang verschluckt er die Stadt. Der Moosbach tritt über die Ufer, das Fieber geht um.'],
  ['Alma', 'Die Hebamme nimmt ihre Laterne und geht hinaus.'],
  ['Von Tür zu Tür', 'In jedem Haus lässt sie eine Flamme zurück, und ihre eigene wird nicht kleiner.'],
  ['Der Morgen', 'Der Nebel reißt auf. Almas Laterne brennt noch.'],
];
TEXTS.forEach(([title, text], k) => {
  const f = document.createElement('figure'), cap = document.createElement('figcaption'), b = document.createElement('b');
  b.textContent = title;
  cap.append(b, text);
  f.append(storyTexture(k).image as HTMLCanvasElement, cap);
  document.getElementById('windows')!.append(f);
});
