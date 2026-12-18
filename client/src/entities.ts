// Figuren in der Welt: 2D-Sprites, die immer zur Kamera zeigen, auf der 3D-Karte.

import * as THREE from 'three';
import type { EntityState, WalkState } from '../../shared/src/index.js';
import { FRAME_H, FRAME_W, POSE_FRAMES, type Pose, type SpriteSheet, type View, dummySheet, noviceSheet } from './sprites.js';
import type { World } from './world.js';

const SPRITE_HEIGHT = 1.75; // Welteinheiten
const sheetCache = new Map<string, THREE.Texture>();

function sheetTexture(key: string, make: () => SpriteSheet): { tex: THREE.Texture; sheet: SpriteSheet } {
  const sheet = make();
  let base = sheetCache.get(key);
  if (!base) {
    base = new THREE.CanvasTexture(sheet.canvas);
    base.colorSpace = THREE.SRGBColorSpace;
    base.magFilter = THREE.NearestFilter;
    base.minFilter = THREE.NearestFilter;
    base.generateMipmaps = false;
    sheetCache.set(key, base);
  }
  // Jede Figur braucht eigene Ausschnitt-Werte, teilt aber das Bild
  const tex = base.clone();
  tex.needsUpdate = true;
  return { tex, sheet };
}

/** Richtung 0–7 (0 = Süden, im Uhrzeigersinn) als Vektor in der Welt (x, z). */
const DIR_VEC: [number, number][] = [
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
];

export class EntityView {
  readonly id: number;
  state: EntityState;
  readonly sprite: THREE.Sprite;
  private readonly shadow: THREE.Mesh;
  private readonly tex: THREE.Texture;
  private readonly sheet: SpriteSheet;
  /** Aktuelle Position (Zellkoordinaten, fließend) */
  pos = new THREE.Vector2();
  private walk: WalkState | null = null;
  private pose: Pose = 'idle';
  private poseStart = 0;
  private dir = 0;
  readonly label: HTMLDivElement;
  readonly hpBar: HTMLDivElement;
  private hpFill: HTMLDivElement;

  constructor(
    state: EntityState,
    private readonly world: World,
    scene: THREE.Scene,
    overlay: HTMLElement,
  ) {
    this.id = state.id;
    this.state = state;
    const made = state.kind === 'dummy' ? sheetTexture('dummy', dummySheet) : sheetTexture(`novice-${state.hue}`, () => noviceSheet(state.hue));
    this.tex = made.tex;
    this.sheet = made.sheet;
    this.tex.repeat.set(1 / this.sheet.cols, 1 / this.sheet.rows);
    const mat = new THREE.SpriteMaterial({ map: this.tex, transparent: true, alphaTest: 0.5 });
    this.sprite = new THREE.Sprite(mat);
    this.sprite.center.set(0.5, 0.04);
    this.sprite.scale.set((SPRITE_HEIGHT * FRAME_W) / FRAME_H, SPRITE_HEIGHT, 1);
    this.sprite.userData.entityId = state.id;
    scene.add(this.sprite);

    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.32, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x1a2416, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    scene.add(this.shadow);

    this.label = document.createElement('div');
    this.label.className = 'name-label';
    this.label.textContent = state.name;
    overlay.append(this.label);
    this.hpBar = document.createElement('div');
    this.hpBar.className = 'hp-bar';
    this.hpFill = document.createElement('div');
    this.hpBar.append(this.hpFill);
    overlay.append(this.hpBar);

    this.pos.set(state.x + 0.5, state.y + 0.5);
    this.dir = state.dir;
    this.walk = state.walk;
    if (state.sitting) this.setPose('sit', 0);
    if (state.dead) this.setPose('dead', 0);
    this.updateHp(state.hp, state.maxHp);
  }

  // ---------------------------------------------------------------- Ereignisse vom Server

  startWalk(walk: WalkState): void {
    this.walk = walk;
    if (this.pose === 'sit') this.pose = 'idle';
  }

  stop(x: number, y: number, dir: number): void {
    this.walk = null;
    this.state.x = x;
    this.state.y = y;
    this.dir = dir;
    // Kleine Abweichungen weich ausgleichen, große springen
    if (this.pos.distanceTo(new THREE.Vector2(x + 0.5, y + 0.5)) > 1.5) this.pos.set(x + 0.5, y + 0.5);
  }

  attack(dir: number, now: number): void {
    this.dir = dir;
    this.setPose('attack', now);
  }

  hurt(now: number): void {
    if (this.pose !== 'dead') this.setPose('hurt', now);
  }

  setSitting(sitting: boolean, now: number): void {
    this.setPose(sitting ? 'sit' : 'idle', now);
  }

  setDead(dead: boolean, now: number): void {
    this.state.dead = dead;
    this.setPose(dead ? 'dead' : 'idle', now);
  }

  updateHp(hp: number, maxHp: number): void {
    this.state.hp = hp;
    this.state.maxHp = maxHp;
    this.hpFill.style.width = `${Math.max(0, Math.min(100, (hp / maxHp) * 100))}%`;
    this.hpFill.className = hp / maxHp < 0.3 ? 'low' : '';
  }

  private setPose(pose: Pose, now: number): void {
    this.pose = pose;
    this.poseStart = now;
  }

  // ---------------------------------------------------------------- Pro Bild

  update(now: number, serverNow: number, cameraYaw: number): void {
    // Laufen: Position aus dem Weg und der Serverzeit berechnen
    let moving = false;
    if (this.walk) {
      const p = walkPosition(this.walk, serverNow);
      this.pos.set(p.x + 0.5, p.y + 0.5);
      if (p.dir >= 0) this.dir = p.dir;
      moving = !p.done;
      if (p.done) {
        const last = this.walk.path[this.walk.path.length - 1] ?? this.walk.from;
        this.state.x = last[0];
        this.state.y = last[1];
        this.walk = null;
      }
    } else {
      // Sanft auf die Zelle zurückgleiten
      this.pos.lerp(new THREE.Vector2(this.state.x + 0.5, this.state.y + 0.5), 0.2);
    }

    // Pose bestimmen
    let pose = this.pose;
    const elapsed = now - this.poseStart;
    if (pose === 'attack' && elapsed > 330) pose = this.pose = 'idle';
    if (pose === 'hurt' && elapsed > 260) pose = this.pose = 'idle';
    if (moving && pose !== 'attack') pose = 'walk';
    const frameMs = pose === 'walk' ? 130 : pose === 'attack' ? 110 : pose === 'hurt' ? 90 : 600;
    const frame = Math.floor((pose === 'walk' || pose === 'idle' ? now : elapsed) / frameMs) % POSE_FRAMES[pose];

    // Ansicht relativ zur Kamera wählen
    const { view, mirror } = viewFor(this.dir, cameraYaw);
    const { col, row } = this.sheet.cell(view, pose, Math.min(frame, POSE_FRAMES[pose] - 1));
    const rx = 1 / this.sheet.cols;
    this.tex.repeat.x = mirror ? -rx : rx;
    this.tex.offset.x = mirror ? (col + 1) * rx : col * rx;
    this.tex.offset.y = 1 - (row + 1) / this.sheet.rows;

    const h = this.world.heightAt(this.pos.x, this.pos.y);
    this.sprite.position.set(this.pos.x, h, this.pos.y);
    this.shadow.position.set(this.pos.x, h + 0.02, this.pos.y);
  }

  /** Bildschirmposition für Namen, Balken und Schadenszahlen. */
  headPosition(): THREE.Vector3 {
    return this.sprite.position.clone().add(new THREE.Vector3(0, SPRITE_HEIGHT * 0.92, 0));
  }

  footPosition(): THREE.Vector3 {
    return this.sprite.position.clone();
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.sprite);
    scene.remove(this.shadow);
    this.label.remove();
    this.hpBar.remove();
    this.tex.dispose();
    (this.sprite.material as THREE.SpriteMaterial).dispose();
  }
}

/** Position auf einem Weg zu einer bestimmten Serverzeit. */
export function walkPosition(walk: WalkState, serverNow: number): { x: number; y: number; dir: number; done: boolean } {
  let t = serverNow - walk.startedAt;
  let [px, py] = walk.from;
  for (const [nx, ny] of walk.path) {
    const diag = nx !== px && ny !== py;
    const cost = diag ? Math.round(walk.msPerCell * Math.SQRT2) : walk.msPerCell;
    const dir = DIR_VEC.findIndex(([dx, dz]) => dx === Math.sign(nx - px) && dz === Math.sign(ny - py));
    if (t < cost) {
      const f = Math.max(0, t / cost);
      return { x: px + (nx - px) * f, y: py + (ny - py) * f, dir, done: false };
    }
    t -= cost;
    px = nx;
    py = ny;
  }
  return { x: px, y: py, dir: -1, done: true };
}

/**
 * Welche Ansicht zeigt eine Figur, die in Richtung `dir` schaut, für eine Kamera mit Drehung `yaw`?
 * Schaut sie zur Kamera: vorn; weg: hinten; sonst seitlich (gespiegelt nach rechts).
 */
export function viewFor(dir: number, yaw: number): { view: View; mirror: boolean } {
  const [dx, dz] = DIR_VEC[dir] ?? DIR_VEC[0];
  // Richtung in Kamerakoordinaten drehen (Kamera blickt bei yaw = 0 nach Norden, also -z)
  const cx = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  const cz = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const angle = Math.atan2(cx, cz); // 0 = zur Kamera
  const a = Math.abs(angle);
  if (a < Math.PI * 0.27) return { view: 'front', mirror: cx > 0.3 };
  if (a > Math.PI * 0.73) return { view: 'back', mirror: cx < -0.3 };
  return { view: 'side', mirror: cx > 0 };
}
