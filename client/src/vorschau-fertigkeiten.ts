// Vorschau: Effekte der Schwertkämpfer-Fertigkeiten in einer kleinen 3D-Szene, dazu das Gesicht beim Zurückzucken.

import * as THREE from 'three';
import { SKILLS, atLevel, skillsOf } from '../../shared/src/index.js';
import { type Look, defaultLook } from '../../shared/src/look.js';
import { Effects } from './effects.js';
import { OX, OY, SH, SW, figureSprite } from './figure/compose.js';
import { monsterFrame, monsterSprite } from './figure/monster-sprites.js';
import type { World } from './world.js';

const SCALE = 1.75 / 82;
const look: Look = { ...defaultLook('m'), outfit: 'schwert', weapon: 'sword', shield: 'round' };

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb383);
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 100);
camera.position.set(0, 9.5, 11.5);
camera.lookAt(0, 0.4, 0);
scene.add(new THREE.AmbientLight(0xffffff, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 1.2);
sun.position.set(3, 8, 4);
scene.add(sun);
// Boden mit Feldraster (3 × 3 um die Figur hervorgehoben)
const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x8fa86e }));
scene.add(ground);
const grid = new THREE.GridHelper(20, 20, 0x6f8754, 0x7d9660);
grid.position.set(0.5, 0.01, 0.5);
scene.add(grid);
const area = new THREE.Mesh(new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.08 }));
area.position.set(0.5, 0.02, 0.5);
scene.add(area);

const world = { heightAt: () => 0 } as unknown as World;
const fx = new Effects(world, scene);

function spriteOf(c: HTMLCanvasElement, w: number, h: number, fx0: number, fy0: number): THREE.Sprite {
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.5 }));
  s.center.set(fx0 / w, 1 - fy0 / h);
  s.scale.set(w * SCALE, h * SCALE, 1);
  return s;
}

const hero = spriteOf(figureSprite(look, 'idle', 0, 0), SW, SH, OX, OY);
hero.position.set(0.5, 0, 0.5);
scene.add(hero);
function setHero(anim: 'idle' | 'attack' | 'hurt', f = 0): void {
  const m = hero.material as THREE.SpriteMaterial;
  m.map!.dispose();
  const tex = new THREE.CanvasTexture(figureSprite(look, anim, f, 0));
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  m.map = tex;
  m.needsUpdate = true;
}

// Gegner rundum: drei im 3 × 3-Feld, einer weiter weg (der Herausgeforderte)
const mobs: { s: THREE.Sprite; home: THREE.Vector2; pos: THREE.Vector2; push?: { from: THREE.Vector2; to: THREE.Vector2; at: number } }[] = [];
for (const [x, y, id] of [[-0.5, 1.5, 'glibber'], [1.5, 0.5, 'moosglibber'], [0.5, -0.5, 'bachglibber'], [-3.5, -1.5, 'glutglibber']] as [number, number, string][]) {
  const fr = monsterFrame(id);
  const s = spriteOf(monsterSprite(id, 'idle', 0, 0), fr.w, fr.h, fr.footX, fr.footY);
  s.position.set(x, 0, y);
  scene.add(s);
  mobs.push({ s, home: new THREE.Vector2(x, y), pos: new THREE.Vector2(x, y) });
}

function resize(): void {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let heroPoseUntil = 0;
const ACTIONS: Record<string, () => void> = {
  wuchtschlag: () => {
    // voller Schwung: ausholen, durchziehen; der Treffer kommt beim Durchziehen
    const steps: [number, number][] = [[0, 0], [1, 90], [2, 170], [3, 260]];
    for (const [f, at] of steps) setTimeout(() => setHero('attack', f), at);
    heroPoseUntil = performance.now() + 1e9;
    setTimeout(() => {
      const t = performance.now();
      const m = mobs[1];
      fx.smash(m.pos.x, m.pos.y, t, 0.45);
      m.push = { from: m.home.clone(), to: m.home.clone().add(new THREE.Vector2(0.15, 0)), at: t };
    }, 170);
    setTimeout(() => (heroPoseUntil = 1), 480);
  },
  flammenstoss: () => {
    const now = performance.now();
    setHero('attack', 2);
    heroPoseUntil = now + 500;
    fx.flame(0.5, 0.5, 900, now);
    // Gegner im 3 × 3-Feld: ein Feld zurückgestoßen
    for (const m of mobs) {
      const d = m.home.clone().sub(new THREE.Vector2(0.5, 0.5));
      if (Math.max(Math.abs(d.x), Math.abs(d.y)) > 1) continue;
      const step = new THREE.Vector2(Math.sign(d.x), Math.sign(d.y)).multiplyScalar(1);
      m.push = { from: m.home.clone(), to: m.home.clone().add(step), at: now };
    }
  },
  herausfordern: () => {
    const now = performance.now();
    setHero('attack', 1);
    heroPoseUntil = now + 400;
    const m = mobs[3];
    fx.provoke(m.pos.x, m.pos.y, 1400, now, 0.9);
  },
  standhaft: () => {
    const now = performance.now();
    fx.endure(0.5, 0.5, 1000, now);
  },
  zurueckzucken: () => {
    setHero('hurt');
    heroPoseUntil = performance.now() + 260;
  },
};
const LABEL: Record<string, string> = { wuchtschlag: '💥 Wuchtschlag', flammenstoss: '🔥 Flammenstoß', herausfordern: '💢 Herausfordern', standhaft: '🛡️ Standhaft', zurueckzucken: 'Zurückzucken' };
const buttons = document.getElementById('buttons')!;
for (const id of Object.keys(ACTIONS)) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = LABEL[id];
  b.addEventListener('click', () => ACTIONS[id]());
  buttons.append(b);
}
let auto = true;
const autoBtn = document.getElementById('auto')!;
autoBtn.addEventListener('click', () => {
  auto = !auto;
  autoBtn.setAttribute('aria-pressed', String(auto));
});
const ORDER = ['wuchtschlag', 'herausfordern', 'wuchtschlag', 'standhaft', 'flammenstoss', 'zurueckzucken'];
let step = 0;
setInterval(() => {
  if (!auto) return;
  ACTIONS[ORDER[step++ % ORDER.length]]();
}, 1900);

function frame(now: number): void {
  if (heroPoseUntil && now > heroPoseUntil) {
    heroPoseUntil = 0;
    setHero('idle');
  }
  for (const m of mobs) {
    if (m.push) {
      const k = (now - m.push.at) / 220;
      if (k < 1) m.pos.lerpVectors(m.push.from, m.push.to, 1 - (1 - k) ** 2);
      else if (k < 6) m.pos.copy(m.push.to);
      else if (k < 9) m.pos.lerpVectors(m.push.to, m.home, (k - 6) / 3);
      else {
        m.pos.copy(m.home);
        m.push = undefined;
      }
    }
    m.s.position.set(m.pos.x, 0, m.pos.y);
  }
  fx.update(now);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Gesichter: normal und getroffen, groß
const faces = document.getElementById('faces')!;
for (const [l, cap] of [
  [look, 'Mann'],
  [{ ...look, sex: 'f', hair: 'long' } as Look, 'Frau'],
] as [Look, string][]) {
  for (const anim of ['idle', 'hurt'] as const) {
    const src = figureSprite(l, anim, 0, 0);
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 50;
    c.getContext('2d')!.drawImage(src, OX - 24, 8, 48, 50, 0, 0, 48, 50);
    const f = document.createElement('figure');
    f.append(c);
    const fc = document.createElement('figcaption');
    fc.textContent = `${cap}: ${anim === 'hurt' ? 'getroffen' : 'normal'}`;
    f.append(fc);
    faces.append(f);
  }
}

// Tabelle der Fertigkeiten mit Stufe 1 und Höchststufe
document.getElementById('table')!.innerHTML =
  '<tr><th>Fertigkeit</th><th>Art</th><th>SP</th><th>Stufe 1</th><th>Höchststufe</th></tr>' +
  skillsOf('Schwertkämpfer')
    .filter((s) => s.job === 'Schwertkämpfer')
    .map((s) => `<tr><td>${s.icon} <b>${s.name}</b></td><td>${{ attack: 'Angriff', self: 'auf sich', area: 'Fläche', provoke: 'Reizen', passive: 'passiv', support: 'für andere', magic: 'Zauber', menu: 'Reise' }[s.kind]}</td><td>${s.kind === 'passive' ? '–' : atLevel(s.sp, 1) === atLevel(s.sp, s.maxLevel) ? atLevel(s.sp, 1) : `${atLevel(s.sp, 1)}–${atLevel(s.sp, s.maxLevel)}`}</td><td>${s.effect?.(1) ?? ''}</td><td>${s.effect?.(s.maxLevel) ?? ''}</td></tr>`)
    .join('');
void SKILLS;
