// Einstiegspunkt des Clients: Szene, Kamera, Eingabe, Server-Nachrichten und Bildschleife.

import * as THREE from 'three';
import { type EntityState, SKILLS, type ServerMessage, directionToward, generateForestClearing } from '../../shared/src/index.js';
import { type Character, createCharacter, loadCharacter, saveCharacter } from './create.js';
import { EntityView } from './entities.js';
import { EquipWindow } from './equip.js';
import { Hud } from './hud.js';
import { LocalNet } from './localnet.js';
import { Net } from './net.js';
import { World } from './world.js';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const overlay = document.getElementById('overlay') as HTMLDivElement;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Ohne Tone-Mapping bleiben die Farben satt und gemalt

const scene = new THREE.Scene();
const FOG = 0xb9cfc4;
scene.background = new THREE.Color(FOG);
scene.fog = new THREE.Fog(FOG, 26, 62);

const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 200);
const cam = { yaw: 0, pitch: 0.92, dist: 20, target: new THREE.Vector3(36, 0, 60) };

let world: World | null = null;
let myId = -1;
const entities = new Map<number, EntityView>();
let target: number | null = null;
/** Sitzt die eigene Figur? Dann dreht ein Klick auf den Boden nur Kopf und Körper. */
let meSitting = false;

const hud = new Hud({
  skill: (id) => useSkill(id),
  sit: () => net.send({ t: 'sit' }),
  raiseStat: (stat) => net.send({ t: 'stat', stat }),
});

let character: Character | null = null;
// Einzelspieler-Bau (npm run build:offline) oder ?offline: Server läuft im Browser
const OFFLINE = import.meta.env.MODE === 'offline' || new URLSearchParams(location.search).has('offline');
const net = new (OFFLINE ? LocalNet : Net)(handle, (online) => hud.setOnline(online), () => {
  // Bei jeder (Wieder-)Verbindung betritt die Figur die Welt neu
  if (character) net.send({ t: 'join', name: character.name, look: character.look });
});

const equip = new EquipWindow((look) => {
  net.send({ t: 'look', look });
  if (character) {
    character.look = look;
    saveCharacter(character);
  }
});

// ------------------------------------------------------------ Nachrichten

function handle(msg: ServerMessage): void {
  const now = performance.now();
  switch (msg.t) {
    case 'welcome': {
      for (const e of entities.values()) e.dispose(scene);
      entities.clear();
      if (!world) {
        world = new World(generateForestClearing(msg.seed), scene);
      }
      myId = msg.you;
      for (const e of msg.entities) addEntity(e);
      hud.setSelf(msg.self);
      const me = entities.get(myId);
      if (me) cam.target.set(me.pos.x, 0, me.pos.y);
      if (me?.state.look) equip.setLook(me.state.look);
      hud.info('Willkommen auf der Lichtung am Moosbach.');
      return;
    }
    case 'spawn':
      addEntity(msg.e);
      return;
    case 'despawn':
      entities.get(msg.id)?.dispose(scene);
      entities.delete(msg.id);
      return;
    case 'walk':
      entities.get(msg.id)?.startWalk(msg.walk);
      return;
    case 'stop':
      entities.get(msg.id)?.stop(msg.x, msg.y, msg.dir);
      return;
    case 'face':
      entities.get(msg.id)?.turn(msg.dir, msg.head);
      return;
    case 'attack': {
      entities.get(msg.id)?.attack(msg.dir, now, entities.get(msg.target)?.pos);
      if (msg.skill && msg.id === myId) hud.info(`${SKILLS[msg.skill].icon} ${SKILLS[msg.skill].name}!`);
      return;
    }
    case 'hit': {
      const t = entities.get(msg.dst);
      if (!t) return;
      // Treffer erst, wenn der Schlag im Trefferbild ankommt
      const delay = entities.get(msg.src)?.impactDelay() ?? 140;
      setTimeout(() => {
        t.updateHp(msg.hp, msg.maxHp);
        if (!msg.miss) t.hurt(performance.now());
        const p = project(t.headPosition(camUp));
        const text = msg.miss ? 'Daneben' : String(msg.damage);
        const kind = msg.miss ? 'miss' : msg.crit ? 'crit' : msg.skill ? 'skill' : 'normal';
        hud.damageNumber(p.x, p.y, text, kind);
      }, delay);
      return;
    }
    case 'dead': {
      const e = entities.get(msg.id);
      e?.setDead(true, now);
      if (msg.id === target) target = null;
      if (e) hud.info(`${e.state.name} fällt um.`);
      return;
    }
    case 'revive':
      entities.get(msg.id)?.setDead(false, now);
      entities.get(msg.id)?.updateHp(msg.hp, msg.maxHp);
      return;
    case 'sit':
      if (msg.id === myId) meSitting = msg.sitting;
      entities.get(msg.id)?.setSitting(msg.sitting, now);
      return;
    case 'heal': {
      const t = entities.get(msg.id);
      if (!t) return;
      t.updateHp(msg.hp, msg.maxHp);
      if (msg.amount > 0) {
        const p = project(t.headPosition(camUp));
        hud.damageNumber(p.x, p.y, `+${msg.amount}`, 'heal');
      }
      if (msg.skill && msg.id === myId) hud.info(`${SKILLS[msg.skill].icon} ${SKILLS[msg.skill].name}: +${msg.amount} HP`);
      return;
    }
    case 'levelup': {
      const t = entities.get(msg.id);
      if (!t) return;
      // Base oben, Job etwas darunter und kurz danach, damit sich beide nicht überdecken
      const show = (): void => {
        const p = project(t.headPosition(camUp));
        if (msg.kind === 'base') hud.banner(p.x, p.y - 22, 'Level Up!', 'level');
        else hud.banner(p.x, p.y + 10, 'Job Level Up!', 'job');
      };
      if (msg.kind === 'base') show();
      else setTimeout(show, 350);
      if (msg.id === myId) hud.info(msg.kind === 'base' ? `Du bist jetzt Base-Level ${msg.level}. Neue Statuspunkte!` : `Du bist jetzt Job-Level ${msg.level}.`);
      return;
    }
    case 'exp':
      hud.info(`+${msg.base} Base-EXP · +${msg.job} Job-EXP`);
      return;
    case 'look':
      entities.get(msg.id)?.setLook(msg.look);
      if (msg.id === myId) equip.setLook(msg.look);
      return;
    case 'self':
      meSitting = msg.self.sitting;
      hud.setSelf(msg.self);
      entities.get(msg.self.id)?.updateHp(msg.self.hp, msg.self.maxHp);
      return;
    case 'info':
      hud.info(msg.text);
      return;
  }
}

function addEntity(e: EntityState): void {
  if (!world || entities.has(e.id)) return;
  const view = new EntityView(e, world, scene, overlay);
  if (e.id === myId) view.label.classList.add('self');
  entities.set(e.id, view);
}

// ------------------------------------------------------------ Eingabe

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function pick(clientX: number, clientY: number): { entity: EntityView | null; cell: [number, number] | null } {
  const r = canvas.getBoundingClientRect();
  pointer.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const sprites = [...entities.values()].filter((e) => e.id !== myId && !e.state.dead).map((e) => e.sprite);
  const hitSprite = raycaster.intersectObjects(sprites, false)[0];
  const entity = hitSprite ? (entities.get(hitSprite.object.userData.entityId as number) ?? null) : null;
  let cell: [number, number] | null = null;
  if (world) {
    const hit = raycaster.intersectObject(world.terrain, false)[0];
    if (hit) cell = [Math.floor(hit.point.x), Math.floor(hit.point.z)];
  }
  return { entity, cell };
}

let dragging = false;
let lastX = 0;
// Linke Maustaste gedrückt halten: Die Figur folgt laufend dem Mauszeiger
const hold = { active: false, x: 0, y: 0, cell: '', sentAt: 0 };
const HOLD_RESEND_MS = 160;
function followPointer(now: number): void {
  if (!hold.active || now - hold.sentAt < HOLD_RESEND_MS) return;
  const { cell } = pick(hold.x, hold.y);
  if (!cell) return;
  const key = `${cell[0]},${cell[1]}`;
  if (key === hold.cell) return;
  hold.cell = key;
  hold.sentAt = now;
  net.send({ t: 'move', x: cell[0], y: cell[1] });
}
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  if (e.button === 2) {
    dragging = true;
    lastX = e.clientX;
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  if (e.button !== 0) return;
  const { entity, cell } = pick(e.clientX, e.clientY);
  if (entity && entity.state.kind === 'dummy') {
    target = entity.id;
    if (hud.armed) {
      net.send({ t: 'skill', skill: hud.armed, target: entity.id });
      hud.setArmedSkill(null);
    } else {
      net.send({ t: 'attack', target: entity.id });
    }
    return;
  }
  hud.setArmedSkill(null);
  const me = entities.get(myId);
  if (cell && me && (meSitting || e.shiftKey)) {
    // Umschauen statt Laufen: erster Klick dreht den Kopf, ein weiterer den Körper
    net.send({ t: 'face', dir: directionToward(me.state.x, me.state.y, cell[0], cell[1]) });
    return;
  }
  if (cell) {
    target = null;
    net.send({ t: 'move', x: cell[0], y: cell[1] });
    showMarker(cell);
    Object.assign(hold, { active: true, x: e.clientX, y: e.clientY, cell: `${cell[0]},${cell[1]}`, sentAt: performance.now() });
    canvas.setPointerCapture(e.pointerId);
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (hold.active) {
    hold.x = e.clientX;
    hold.y = e.clientY;
  }
  if (dragging) {
    cam.yaw -= (e.clientX - lastX) * 0.008;
    lastX = e.clientX;
    return;
  }
  const { entity } = pick(e.clientX, e.clientY);
  document.body.classList.toggle('over-target', entity !== null);
  hovered = entity?.id ?? null;
});
canvas.addEventListener('pointerup', (e) => {
  if (e.button === 2) dragging = false;
  if (e.button === 0) hold.active = false;
});
canvas.addEventListener('lostpointercapture', () => {
  hold.active = false;
  dragging = false;
});
window.addEventListener('blur', () => (hold.active = false));
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    cam.dist = Math.max(9, Math.min(34, cam.dist * Math.exp(e.deltaY * 0.001)));
  },
  { passive: false },
);
window.addEventListener('keydown', (e) => {
  if (e.repeat || !character || e.target instanceof HTMLInputElement) return;
  const byKey = Object.values(SKILLS).find((s) => s.key === e.key);
  if (byKey) useSkill(byKey.id);
  else if (e.key === 'x' || e.key === 'X') net.send({ t: 'sit' });
  else if (e.key === 'a' || e.key === 'A') hud.toggleStats();
  else if (e.key === 'e' || e.key === 'E') equip.toggle();
  else if (e.key === 'Escape') {
    hud.setArmedSkill(null);
    hud.toggleStats(false);
    equip.toggle(false);
  }
});

let hovered: number | null = null;

/** Fähigkeit: auf das aktuelle Ziel anwenden oder auf den nächsten Klick warten. */
function useSkill(id: string): void {
  if (SKILLS[id]?.kind === 'self') {
    net.send({ t: 'skill', skill: id, target: myId });
    return;
  }
  if (target !== null && entities.get(target) && !entities.get(target)!.state.dead) {
    net.send({ t: 'skill', skill: id, target });
  } else {
    hud.setArmedSkill(hud.armed === id ? null : id);
  }
}

// Markierung für das Laufziel
const marker = new THREE.Mesh(
  new THREE.RingGeometry(0.22, 0.34, 24).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xfff1c2, transparent: true, opacity: 0, depthWrite: false }),
);
scene.add(marker);
let markerAt = 0;
function showMarker([x, y]: [number, number]): void {
  if (!world) return;
  marker.position.set(x + 0.5, world.heightAt(x + 0.5, y + 0.5) + 0.04, y + 0.5);
  markerAt = performance.now();
}

// ------------------------------------------------------------ Bildschleife

function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const tmp = new THREE.Vector3();
const camUp = new THREE.Vector3(0, 1, 0);
function project(v: THREE.Vector3): { x: number; y: number; visible: boolean } {
  tmp.copy(v).project(camera);
  return {
    x: ((tmp.x + 1) / 2) * window.innerWidth,
    y: ((1 - tmp.y) / 2) * window.innerHeight,
    visible: tmp.z < 1 && Math.abs(tmp.x) < 1.2 && Math.abs(tmp.y) < 1.2,
  };
}

function frame(now: number): void {
  const serverNow = net.serverNow();
  const me = entities.get(myId);
  if (me && world) {
    // Kamera folgt weich der eigenen Figur
    cam.target.lerp(new THREE.Vector3(me.pos.x, world.heightAt(me.pos.x, me.pos.y), me.pos.y), 0.12);
    world.follow(cam.target.x, cam.target.z);
  }
  const horiz = Math.cos(cam.pitch) * cam.dist;
  camera.position.set(
    cam.target.x + Math.sin(cam.yaw) * horiz,
    cam.target.y + Math.sin(cam.pitch) * cam.dist,
    cam.target.z + Math.cos(cam.yaw) * horiz,
  );
  camera.lookAt(cam.target.x, cam.target.y + 0.6, cam.target.z);

  camera.updateMatrixWorld();
  followPointer(now);
  camUp.setFromMatrixColumn(camera.matrixWorld, 1);
  world?.update(now);
  for (const e of entities.values()) {
    e.update(now, serverNow, cam.yaw);
    // Namen bei Ziel, Maus und eigener Figur; HP-Balken bei Puppen und eigener Figur
    const showName = e.id === myId || e.id === hovered || e.id === target;
    const head = project(e.headPosition(camUp));
    const foot = project(e.footPosition());
    e.label.hidden = !showName || !head.visible;
    e.label.style.left = `${head.x}px`;
    e.label.style.top = `${head.y - 26}px`;
    const showHp = (e.state.kind === 'dummy' && e.state.hp < e.state.maxHp) || e.id === myId || e.id === target;
    e.hpBar.hidden = !showHp || e.state.dead || !foot.visible;
    e.hpBar.style.left = `${foot.x}px`;
    e.hpBar.style.top = `${foot.y + 6}px`;
  }
  const mt = (now - markerAt) / 700;
  (marker.material as THREE.MeshBasicMaterial).opacity = mt < 1 ? 0.9 * (1 - mt) : 0;
  marker.scale.setScalar(1 + mt * 0.4);

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
// Erst die Figur erstellen (oder die letzte übernehmen), dann verbinden
void createCharacter(loadCharacter()).then((c) => {
  character = c;
  saveCharacter(c);
  net.connect();
});

// Nur im Entwicklungsmodus: Zugriff für automatische Tests und die Browser-Konsole
if (import.meta.env.DEV) {
  (window as unknown as { swift: unknown }).swift = { net, entities, cam, useSkill, get myId() { return myId; } };
}
