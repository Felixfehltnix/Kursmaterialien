// Vorschau: alle Fertigkeiten des Heilers mit den echten Effekten und Klängen des Spiels, dazu jeder
// Klang einzeln mit Wellenform. Gebaut mit: npm run build:vorschau:zauber

import * as THREE from 'three';
import { SKILLS, atLevel, generateMap, healAmount } from '../../shared/src/index.js';
import { type Look, defaultLook } from '../../shared/src/look.js';
import type { EntityState } from '../../shared/src/protocol.js';
import { Effects } from './effects.js';
import { EntityView } from './entities.js';
import { skillIconCanvas } from './figure/skill-icons.js';
import { GameSound } from './sound/game-sound.js';
import { type SfxName, renderSfx } from './sound/sfx.js';
import { CastBars } from './trial.js';
import { World } from './world.js';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const stage = $('stage'), overlay = $('overlay');
const renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('game'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb9cfc4);
scene.fog = new THREE.Fog(0xb9cfc4, 26, 62);
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 200);
const map = generateMap('lichtung');
const X = map.playerSpawn.x, Y = map.playerSpawn.y;
// freie Bühne: Bäume weg, die Figuren verdecken würden
map.trees = map.trees.filter((t) => t.x < X - 6 || t.x > X + 7 || t.y < Y - 3 || t.y > Y + 11);
const world = new World(map, scene), fx = new Effects(world, scene), sound = new GameSound(), bars = new CastBars(overlay);

// Beispielwerte: Heilerin mit Base-Level 40 und INT 40, Fertigkeiten auf Höchststufe
const BASE = 40, INT = 40, MATK = [INT + Math.floor(INT / 7) ** 2, INT + Math.floor(INT / 5) ** 2];
const look = (sex: Look['sex'], over: Partial<Look>): Look => ({ ...defaultLook(sex), ...over });
const entities = new Map<number, EntityView>();
function figure(id: number, name: string, dx: number, dy: number, dir: number, over: Partial<EntityState>): EntityView {
  const e = new EntityView({ id, kind: 'player', name, x: X + dx, y: Y + dy, dir, headDir: dir, hp: 1500, maxHp: 1500, sitting: false, dead: false, look: null, walk: null, ...over }, world, scene, overlay);
  entities.set(id, e);
  return e;
}
const MACE = look('f', { outfit: 'heiler', weapon: 'mace', shield: 'round', hair: 'long' }), STAFF: Look = { ...MACE, weapon: 'staff', shield: 'none' };
const hero = figure(1, 'Heilerin', 0, 0, 0, { look: MACE });
const friend = figure(2, 'Schwertkämpfer', -3, 0, 7, { look: look('m', { outfit: 'schwert', weapon: 'sword', shield: 'round' }), hp: 500 });
const near = figure(3, 'Glibber', 1, 0, 2, { kind: 'monster', monster: 'glibber' });
const far = figure(4, 'Kullerkäfer', 4, 0, 2, { kind: 'monster', monster: 'kullerkaefer' });

const up = new THREE.Vector3();
const project = (v: THREE.Vector3): { x: number; y: number; visible: boolean } => {
  v.project(camera);
  return { x: ((v.x + 1) / 2) * stage.clientWidth, y: ((1 - v.y) / 2) * stage.clientHeight, visible: v.z < 1 };
};
function pop(e: EntityView, text: string, kind = ''): void {
  const p = project(e.headPosition(up)), d = document.createElement('div');
  d.className = `dmg ${kind}`;
  d.textContent = text;
  d.style.left = `${p.x}px`;
  d.style.top = `${p.y}px`;
  overlay.append(d);
  setTimeout(() => d.remove(), 1100);
}

// ------------------------------------------------------------ Abläufe wie im Spiel
let timers: number[] = [];
const later = (ms: number, f: (now: number) => void): void => void timers.push(window.setTimeout(() => f(performance.now()), ms));
const face = (e: EntityView): void => {
  const dir = e.pos.x > hero.pos.x ? 6 : 2;
  hero.turn(dir, dir);
};
function strike(l: Look): void {
  hero.setLook(l);
  const now = performance.now();
  hero.attack(6, now, near.pos, 900);
  sound.attack(hero);
  later(hero.impactDelay(), (t) => {
    near.hurt(t);
    sound.hit(hero, near, false, false);
    pop(near, String(38 + Math.floor(Math.random() * 9)), 'hit');
  });
}
const magic = (): string => String(Math.round((MATK[0] + Math.random() * (MATK[1] - MATK[0])) * 1.25));
interface Act { run: (now: number) => void; on: string; tour: number; weapon?: string; sounds: string }
const ACTS: Record<string, Act> = {
  heilen: { on: 'dich oder andere', tour: 2000, sounds: 'Heilen', run: (now) => {
    face(friend);
    const n = healAmount(BASE, INT, 10);
    friend.updateHp(500 + n, 1500);
    fx.heal(friend.pos.x, friend.pos.y, now);
    fx.lanternHeal(friend.pos.x, friend.pos.y, now);
    sound.spell('lichtHeilen', friend.pos);
    pop(friend, `+${n}`, 'heal');
  } },
  segen: { on: 'dich oder andere', tour: 2100, sounds: 'Segen', run: (now) => (face(friend), fx.segen(friend.pos.x, friend.pos.y, 1400, now, () => friend.pos), sound.spell('lichtSegen', friend.pos)) },
  beschwingen: { on: 'dich oder andere', tour: 1900, sounds: 'Schwung', run: (now) => (face(friend), fx.beschwingen(friend.pos.x, friend.pos.y, 1200, now, () => friend.pos), sound.spell('lichtSchwung', friend.pos)) },
  gebet: { on: 'die ganze Gruppe', tour: 2200, sounds: 'Segen', run: (now) => {
    for (const e of [hero, friend]) {
      fx.gebet(e.pos.x, e.pos.y, 1600, now);
      sound.spell('lichtSegen', e.pos);
    }
  } },
  laeutern: { on: 'dich oder andere', tour: 1900, sounds: 'Heilen', run: (now) => (face(friend), fx.laeutern(friend.pos.x, friend.pos.y, 1200, now), sound.spell('lichtHeilen', friend.pos)) },
  lichtstrahl: { on: 'einen Gegner', tour: 2000, sounds: 'Lichtstrahl und Treffer', run: (now) => {
    hero.attack(6, now, far.pos, 500);
    fx.strahl(far.pos.x, far.pos.y, 700, now, far.midHeight());
    sound.spell('lichtStrahl', far.pos);
    later(hero.impactDelay(), (t) => (far.hurt(t), sound.hit(hero, far, false, false, 'lichtstrahl'), pop(far, magic())));
  } },
  bleibeine: { on: 'einen Gegner', tour: 1900, sounds: 'Schwere', run: (now) => (face(far), fx.bleibeine(far.pos.x, far.pos.y, 1200, now), sound.spell('lichtSchwer', far.pos)) },
  laternenschein: { on: 'Verborgene um dich herum', tour: 6200, sounds: 'Flamme, dann Lichtstrahl', run: (now) => {
    near.setForm({ burrow: 'under' }, now);
    fx.schein(6000, now, () => hero.pos);
    sound.spell('flammeAn', hero.pos);
    later(1600, (t) => {
      near.setForm({}, t);
      near.hurt(t);
      fx.strahl(near.pos.x, near.pos.y, 500, t, near.midHeight());
      sound.spell('lichtStrahl', near.pos);
      sound.hit(hero, near, false, false, 'laternenschein');
      pop(near, magic());
    });
  } },
  stilleluft: { on: 'dich oder andere', tour: 5200, sounds: 'Stille Luft', run: (now) => {
    fx.stilleluft(friend.pos.x, friend.pos.y, 5000, now);
    sound.spell('luftStill', friend.pos);
    // drei Geschosse verpuffen am Rand der Kuppel
    for (const at of [900, 2100, 3300]) later(at, (t) => {
      const edge = { x: friend.pos.x + 1.6, y: friend.pos.y + 0.2 };
      fx.missile(far.pos, edge as THREE.Vector2, 520, t, 0.6, false);
      later(520, () => pop(friend, 'verpufft', 'word'));
    });
  } },
  heimweg: { on: 'dich selbst', tour: 2600, sounds: 'Schwung', run: (now) => {
    // wie im Spiel: Licht am alten und am neuen Platz
    fx.sprung(hero.pos.x, hero.pos.y, 800, now);
    sound.spell('lichtSchwung', hero.pos);
    hero.stop(X - 1, Y + 2, 0);
    fx.sprung(X - 0.5, Y + 2.5, 800, now);
    later(1700, (t) => (hero.stop(X, Y, 0), fx.sprung(X + 0.5, Y + 0.5, 800, t)));
  } },
  lichttor: { on: 'ein freies Feld', tour: 4800, sounds: 'Lichttor', run: (now) => (fx.lichttor(X + 2.5, Y + 2.2, 4500, now), sound.spell('lichtTor', hero.pos)) },
  keule: { on: 'einen Gegner', tour: 1500, weapon: 'Keule und Schild', sounds: 'Schwung und Treffer der Keule', run: () => strike(MACE) },
  stab: { on: 'einen Gegner', tour: 1500, weapon: 'Stab', sounds: 'Schwung und Treffer des Stabs', run: () => strike(STAFF) },
};
const nameOf = (id: string): string => SKILLS[id]?.name ?? (id === 'keule' ? 'Hieb mit Keule' : 'Hieb mit Stab');

function reset(): void {
  for (const t of timers) clearTimeout(t);
  timers = [];
  fx.clear();
  bars.clear();
  hero.stop(X, Y, 0);
  hero.pos.set(X + 0.5, Y + 0.5);
  hero.setLook(MACE);
  hero.setSitting(false, performance.now());
  near.setForm({}, performance.now());
  friend.updateHp(500, 1500);
}
/** Löst eine Fertigkeit samt Zauberzeit aus; gibt die Gesamtdauer zurück */
function play(id: string): number {
  reset();
  show(id);
  const cast = SKILLS[id]?.cast ?? 0, act = ACTS[id], now = performance.now();
  if (!cast) act.run(now);
  else {
    if (id === 'lichtstrahl' || id === 'bleibeine') face(far);
    bars.start(1, id, cast, now);
    fx.cast(1, () => hero.pos, cast, now);
    sound.spell('zauberStart', hero.pos);
    later(cast, (t) => (bars.end(1), fx.endCast(1), act.run(t)));
  }
  return cast + act.tour;
}

// ------------------------------------------------------------ Bedienung
const sec = (ms: number): string => (ms >= 60_000 ? `${String(ms / 60_000).replace('.', ',')} min` : `${String(ms / 1000).replace('.', ',')} s`);
function show(id: string): void {
  const s = SKILLS[id], act = ACTS[id];
  for (const b of $('skills').children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.id === id));
  $('name').textContent = nameOf(id);
  $('text').textContent = s?.description ?? (id === 'keule' ? 'Der normale Angriff. Die Fertigkeit Wehrhaft macht ihn stärker.' : 'Auch mit dem Stab kann der Heiler zuschlagen. Wehrhaft zählt hier genauso.');
  const rows: [string, string][] = [['Wirkt auf', act.on]];
  if (act.weapon) rows.push(['Waffe', act.weapon]);
  if (s) rows.push(['Zauberzeit', s.cast ? sec(s.cast) : 'sofort']);
  if (s?.effect && s.maxLevel > 1) rows.push(['Stufe 1', s.effect(1)], [`Stufe ${s.maxLevel}`, s.effect(s.maxLevel)]);
  else if (s?.effect) rows.push(['Wirkung', s.effect(1)]);
  else if (s) rows.push(['Kosten', `${atLevel(s.sp, 1)} SP`]);
  rows.push(['Klang', (s?.cast ? 'Zauberbeginn, dann ' : '') + act.sounds]);
  $('facts').replaceChildren(...rows.flatMap(([k, v]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k;
    dd.textContent = v;
    return [dt, dd];
  }));
}
function icon(id: string): HTMLCanvasElement {
  const c = document.createElement('canvas'), src = skillIconCanvas(id === 'keule' || id === 'stab' ? 'keulenkunde' : id);
  c.width = src.width;
  c.height = src.height;
  c.className = 'icon';
  c.getContext('2d')!.drawImage(src, 0, 0);
  return c;
}
let tour = 0;
const ids = Object.keys(ACTS);
function stopTour(): void {
  clearTimeout(tour);
  tour = 0;
  $('tour').setAttribute('aria-pressed', 'false');
}
function startTour(i = 0): void {
  $('tour').setAttribute('aria-pressed', 'true');
  tour = window.setTimeout(() => startTour((i + 1) % ids.length), play(ids[i]) + 500);
}
$('tour').addEventListener('click', () => (tour ? stopTour() : startTour()));
for (const id of ids) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.id = id;
  b.append(icon(id), nameOf(id));
  b.addEventListener('click', () => (stopTour(), play(id)));
  $('skills').append(b);
}
const vol = $<HTMLInputElement>('vol');
sound.setMuted(false);
vol.value = String(Math.round(sound.volume * 100));
vol.addEventListener('input', () => sound.setVolume(Number(vol.value) / 100));

// ------------------------------------------------------------ Klänge einzeln
type Spell = Parameters<GameSound['spell']>[0];
const swing = (l: Look): void => (hero.setLook(l), sound.attack(hero));
const smack = (l: Look): void => (hero.setLook(l), sound.hit(hero, { pos: hero.pos, monster: null, state: { look: null, dead: false } }, false, false));
const spell = (n: Spell): (() => void) => () => sound.spell(n, hero.pos);
const SOUNDS: [SfxName, string, string, () => void][] = [
  ['zauberStart', 'Zauberbeginn', 'bei jeder Zauberzeit', spell('zauberStart')],
  ['lichtHeilen', 'Heilen', 'Heilen, Läutern', spell('lichtHeilen')],
  ['lichtSegen', 'Segen', 'Segen, Gemeinsames Gebet', spell('lichtSegen')],
  ['lichtSchwung', 'Schwung', 'Beschwingen, Heimweg', spell('lichtSchwung')],
  ['lichtStrahl', 'Lichtstrahl', 'Lichtstrahl, Laternenschein', spell('lichtStrahl')],
  ['lichtSchwer', 'Schwere', 'Bleierne Beine', spell('lichtSchwer')],
  ['flammeAn', 'Flamme', 'Laternenschein', spell('flammeAn')],
  ['luftStill', 'Stille Luft', 'nur bei diesem Zauber', spell('luftStill')],
  ['lichtTor', 'Lichttor', 'nur bei diesem Zauber', spell('lichtTor')],
  ['swingMace', 'Keule, Schwung', 'Hieb mit Keule', () => swing(MACE)],
  ['hitMace', 'Keule, Treffer', 'Hieb mit Keule', () => smack(MACE)],
  ['swingClub', 'Stab, Schwung', 'Hieb mit Stab', () => swing(STAFF)],
  ['hitClub', 'Stab, Treffer', 'Hieb mit Stab', () => smack(STAFF)],
];
const SPAN = 1.4;
async function wave(c: HTMLCanvasElement, name: SfxName): Promise<void> {
  const d = await renderSfx(name, SPAN), g = c.getContext('2d')!, n = 88, step = (SPAN * 44100) / n;
  c.width = 440;
  c.height = 92;
  g.fillStyle = '#7a1c4a';
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (let j = Math.floor(i * step); j < Math.min(d.length, (i + 1) * step); j++) m = Math.max(m, Math.abs(d[j]));
    const h = Math.max(2, Math.min(1, Math.sqrt(m)) * 88);
    g.fillRect(i * 5, 46 - h / 2, 3, h);
  }
}
for (const [name, title, use, run] of SOUNDS) {
  const b = document.createElement('button'), t = document.createElement('span'), s = document.createElement('small'), c = document.createElement('canvas');
  b.type = 'button';
  t.textContent = title;
  s.textContent = use;
  b.append(t, c, s);
  b.addEventListener('click', () => (stopTour(), reset(), run()));
  $('waves').append(b);
  void wave(c, name);
}
for (const id of ['schutzsegen', 'keulenkunde']) {
  const s = SKILLS[id], row = document.createElement('div'), body = document.createElement('p'), b = document.createElement('b');
  b.textContent = s.name;
  body.append(b, `${s.description} Stufe 10: ${s.effect!(10)}.`);
  row.append(icon(id), body);
  const cell = document.createElement('div');
  cell.append(row);
  document.querySelector('#passive .in')!.append(cell);
}

// ------------------------------------------------------------ Bild
function resize(): void {
  renderer.setSize(stage.clientWidth, stage.clientHeight, false);
  camera.aspect = stage.clientWidth / stage.clientHeight;
  camera.updateProjectionMatrix();
}
const sizes = new ResizeObserver(resize);
sizes.observe(stage);
resize();
function frame(now: number): void {
  // schmale Bilder: weiter weg, damit alle vier Figuren hineinpassen
  const dist = Math.max(11.5, 21 / camera.aspect), h = world.heightAt(X + 0.5, Y + 0.5), tx = X + 1, tz = Y - 0.1;
  camera.position.set(tx, h + Math.sin(0.8) * dist, tz + Math.cos(0.8) * dist);
  camera.lookAt(tx, h + 0.5, tz);
  camera.updateMatrixWorld();
  up.setFromMatrixColumn(camera.matrixWorld, 1);
  world.follow(tx, tz);
  world.update(now);
  fx.update(now, up);
  sound.update(now, hero.pos, 0, entities.values());
  for (const e of entities.values()) {
    e.update(now, now, 0);
    const a = project(e.headPosition(up)), b = project(e.footPosition());
    e.label.style.left = `${a.x}px`;
    e.label.style.top = `${a.y - 26}px`;
    e.label.hidden = e === hero && !!document.querySelector('.cast-bar');
    e.hpBar.hidden = e !== friend;
    e.hpBar.style.left = `${b.x}px`;
    e.hpBar.style.top = `${b.y + 6}px`;
  }
  bars.update(now, entities, project, up);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
show('heilen');
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) startTour();
if (import.meta.env.DEV) (window as unknown as { zauber: unknown }).zauber = { play, stopTour, fx, sound, hero };
