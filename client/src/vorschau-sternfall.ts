// Vorschau: Sternfall, die Stadt der Magier im Krater.
// Gebaut mit: npm run build:vorschau:sternfall

import * as THREE from 'three';
import { CRATER, type Look, defaultLook, generateSternfall, generateSternfallRoom } from '../../shared/src/index.js';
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
const fog = new THREE.Fog(DAY.getHex(), 70, 150);
scene.fog = fog;
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 300);

// ---------------------------------------------------------------- Karte und Figuren

const city = generateSternfall();
const world = new World(city, scene);
const look = (l: Partial<Look> & Pick<Look, 'sex' | 'hair' | 'hue'>): Look => ({ ...defaultLook(l.sex), weapon: 'none', outfit: 'magier', ...l });
interface Guest { name: string; x: number; y: number; dir: number; look: Look }
const orsina = look({ sex: 'f', hair: 'bun', hue: 230, outfit: 'erzmagier', weapon: 'staff' });
const quint = look({ sex: 'm', hair: 'mane', hue: 40, mid: 'glasses' });
const jorin = look({ sex: 'm', hair: 'spiky', hue: 12 });
const me = defaultLook('m');
type Place = 'stadt' | 'sternwarte' | 'trankstube' | 'stabmacherei';
const PLACES: Place[] = ['stadt', 'sternwarte', 'trankstube', 'stabmacherei'];
const maps = { stadt: city, sternwarte: generateSternfallRoom('sternwarte'), trankstube: generateSternfallRoom('trankstube'), stabmacherei: generateSternfallRoom('stabmacherei') };
const spot = (p: Place, k: number): { x: number; y: number; dir: number } => { const n = maps[p].npcs[k]; return { x: n.x, y: n.y, dir: n.dir }; };
const GUESTS: Record<Place, Guest[]> = {
  stadt: [
    { name: 'Jorin · Schüler', x: 35, y: 48, dir: 7, look: jorin },
    { name: 'Du', x: 38, y: 49, dir: 4, look: me },
  ],
  sternwarte: [
    { name: 'Meisterin Orsina · Leiterin der Sternwarte', ...spot('sternwarte', 0), look: orsina },
    { name: 'Magister Quint · Prüfer', ...spot('sternwarte', 1), look: quint },
    { name: 'Jorin · Schüler', ...spot('sternwarte', 2), look: jorin },
    { name: 'Du', x: 11, y: 11, dir: 4, look: me },
  ],
  trankstube: [
    { name: 'Tilda · Tränke', ...spot('trankstube', 0), look: look({ sex: 'f', hair: 'twin', hue: 330, outfit: undefined }) },
    { name: 'Gast', ...spot('trankstube', 1), look: look({ sex: 'm', hair: 'long', hue: 200 }) },
    { name: 'Du', x: 5, y: 5, dir: 4, look: me },
  ],
  stabmacherei: [
    { name: 'Ferrin · Stabmacher', ...spot('stabmacherei', 0), look: look({ sex: 'm', hair: 'short', hue: 28, outfit: undefined, mid: 'glasses' }) },
    { name: 'Du', x: 6, y: 5, dir: 4, look: me },
  ],
};
const hidden = document.createElement('div');
hidden.hidden = true;
document.body.append(hidden);
let tags: [EntityView, HTMLElement][] = [];

// ---------------------------------------------------------------- Ansicht

const state = { place: 'stadt' as Place, time: 'day' as 'day' | 'night' };
const cam = { yaw: 0, pitch: 0.7, dist: 34, target: new THREE.Vector3() };
type Preset = [string, number, number, number, number, number, number];
const { x: cx, y: cz } = CRATER;
// Name, Drehung, Neigung, Abstand, Ziel
const PRESETS: Record<Place, Preset[]> = { stadt: [
  ['Ganze Stadt', -0.35, 0.5, 66, cx, -2, cz - 1],
  ['Wie im Spiel', 0, 0.92, 21, cx + 0.5, -3, 47],
  ['Sternsplitter', 0.06, 0.2, 14.5, cx, 0.6, cz],
  ['Sternwarte', -0.25, 0.3, 31, cx, 1.4, 18],
  ['Häuser', -2.45, 0.34, 18.5, 51, -0.4, 51],
  ['Quints Häuschen', 0.25, 0.2, 17, 29, 2, 30],
  ['Weg herein', 1.6, 0.34, 25, 57, -1.2, 37],
], sternwarte: [
  ['Ganze Halle', 0, 0.82, 34, 11.5, 0, 8.2],
  ['Wie im Spiel', 0, 0.92, 20, 11.5, 0, 9.5],
  ['Fernrohr', 0.3, 0.3, 13, 11.5, 2, 5],
  ['Kellertreppe', 0.35, 0.75, 13, 4, 0.4, 6.5],
  ['Schreibtische', -0.4, 0.6, 14, 18, 0.6, 9],
], trankstube: [
  ['Ganzer Raum', 0, 0.8, 21, 6.5, 0.2, 5],
  ['Theke', 0.15, 0.3, 11, 5, 1.4, 3.5],
  ['Destille', -0.3, 0.3, 9, 9.8, 1.2, 2.5],
], stabmacherei: [
  ['Ganzer Raum', 0, 0.8, 21, 6.5, 0.2, 5],
  ['Stäbe', 0.2, 0.25, 9, 3.2, 1.3, 2],
  ['Werkbank', 0.6, 0.55, 9, 2.8, 0.6, 5.8],
] };

function applyLight(): void {
  const night = state.time === 'night', inn = state.place !== 'stadt';
  const hemi = scene.children.find((o): o is THREE.HemisphereLight => o instanceof THREE.HemisphereLight)!;
  hemi.intensity = night ? (inn ? 0.62 : 0.46) : 1;
  hemi.color.set(night ? 0x8fa4e0 : 0xdcebff);
  world.sun.intensity = night ? (inn ? 0.5 : 0.4) : inn ? 1.45 : 1.7;
  world.sun.color.set(night ? 0x9fb4ff : 0xfff0d2);
  if (!inn) scene.background = (night ? NIGHT : DAY).clone();
  fog.color.copy(night ? NIGHT : DAY);
}

function setCam([, yaw, pitch, dist, x, y, z]: Preset): void {
  Object.assign(cam, { yaw, pitch, dist });
  cam.target.set(x, y, z);
}

const pressed = (box: HTMLElement, on: (b: HTMLButtonElement) => boolean): void => box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(on(b))));
const camBox = document.getElementById('cams')!, timeBox = document.getElementById('time')!, placeBox = document.getElementById('place')!;

function enter(place: Place): void {
  state.place = place;
  for (const [v, el] of tags) { v.dispose(scene); el.remove(); }
  world.setMap(maps[place]);
  tags = GUESTS[place].map((g, k) => {
    const v = new EntityView({ id: k + 1, kind: 'player', name: g.name, x: g.x, y: g.y, dir: g.dir, headDir: g.dir, hp: 1, maxHp: 1, sitting: false, dead: false, look: g.look, walk: null }, world, scene, hidden);
    const el = document.createElement('div');
    el.className = 'lbl';
    // schmale Bildschirme: nur der Name, sonst überdecken sich die Schilder
    el.textContent = canvas.clientWidth < 600 ? g.name.split(' · ')[0] : g.name;
    labels.append(el);
    return [v, el];
  });
  camBox.replaceChildren(...PRESETS[place].map((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = p[0];
    b.addEventListener('click', () => { setCam(p); pressed(camBox, (o) => o === b); });
    return b;
  }));
  applyLight();
  setCam(PRESETS[place][0]);
  pressed(camBox, (b) => b === camBox.firstChild);
  pressed(placeBox, (o) => o.dataset.v === place);
}
placeBox.addEventListener('click', (e) => {
  const v = (e.target as HTMLElement).dataset.v as Place | undefined;
  if (v && PLACES.includes(v) && v !== state.place) enter(v);
});
enter('stadt');
timeBox.addEventListener('click', (e) => {
  const v = (e.target as HTMLElement).dataset.v;
  if (!v) return;
  state.time = v as 'day' | 'night';
  applyLight();
  pressed(timeBox, (b) => b.dataset.v === v);
});
pressed(timeBox, (b) => b.dataset.v === 'day');

let drag: { x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  cam.yaw -= (e.clientX - drag.x) * 0.007;
  if (e.pointerType === 'mouse') cam.pitch = Math.max(0.06, Math.min(1.35, cam.pitch + (e.clientY - drag.y) * 0.005));
  drag = { x: e.clientX, y: e.clientY };
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => (drag = null));
canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist = Math.max(5, Math.min(80, cam.dist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });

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
  // Hochkant steht die Kamera weiter weg, der Nebel rückt mit
  const far = Math.max(1, 1.35 / camera.aspect);
  fog.near = 70 * far;
  fog.far = 150 * far;
  const dist = cam.dist * far, horiz = Math.cos(cam.pitch) * dist;
  camera.position.set(cam.target.x + Math.sin(cam.yaw) * horiz, cam.target.y + Math.sin(cam.pitch) * dist, cam.target.z + Math.cos(cam.yaw) * horiz);
  camera.lookAt(cam.target);
  camera.updateMatrixWorld();
  up.setFromMatrixColumn(camera.matrixWorld, 1);
  world.follow(cam.target.x, cam.target.z);
  world.update(now);
  for (const [v, el] of tags) {
    v.update(now, now, cam.yaw);
    // aus der Ferne stören die Schilder nur
    el.hidden = cam.dist > 45;
    const p = v.headPosition(up).project(camera);
    el.style.left = `${((p.x + 1) / 2) * w}px`;
    el.style.top = `${((1 - p.y) / 2) * h - 4}px`;
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
