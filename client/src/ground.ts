// Gegenstände auf dem Boden, maßstabsgetreu zur Figur. Flache Dinge (Waffen, Schilde) liegen flach
// im Gras, zufällig gedreht wie hingefallen; runde Dinge (Äpfel) stehen aufrecht am Boden.
// Beim Fallenlassen fliegen sie in einem kleinen Bogen von der Figur oder dem Gegner weg,
// drehen sich dabei, prallen kurz auf und bleiben liegen.

import * as THREE from 'three';
import { type GroundItem, ITEMS } from '../../shared/src/index.js';
import { ICON, iconBottomGap, iconWorldSize, itemIcon } from './figure/icons.js';
import type { World } from './world.js';

const LIFT = 0.03; // knapp über dem Boden, damit nichts im Gelände verschwindet
const FLIGHT_MS = 520;
const BOUNCE_MS = 170;
const START_HEIGHT = 0.9; // aus Handhöhe geworfen
const PEAK = 0.55; // zusätzliche Höhe des Bogens
const BOUNCE = 0.1;

const rand01 = (n: number): number => {
  const h = Math.sin(n * 12.9898) * 43758.5453;
  return h - Math.floor(h);
};

export class GroundView {
  /** Wird für das Anklicken getroffen */
  readonly pick: THREE.Mesh | THREE.Sprite;
  /** Liegt flach (Waffen, Schilde) oder steht aufrecht (runde Dinge) */
  private readonly flat: boolean;
  private readonly size: number;
  private readonly group = new THREE.Group();
  private readonly shadow: THREE.Mesh;
  private readonly land: THREE.Vector3;
  private readonly from: THREE.Vector3 | null;
  private readonly bornAt = performance.now();
  private readonly spin: number;

  constructor(
    readonly item: GroundItem,
    private readonly world: World,
    private readonly scene: THREE.Scene,
  ) {
    const c = document.createElement('canvas');
    c.width = ICON;
    c.height = ICON;
    c.getContext('2d')!.drawImage(itemIcon(item.itemId), 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    const def = ITEMS[item.itemId];
    this.flat = def?.kind === 'weapon' || def?.kind === 'shield';
    this.size = iconWorldSize(item.itemId);
    if (this.flat) {
      this.pick = new THREE.Mesh(
        new THREE.PlaneGeometry(this.size, this.size),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }),
      );
      this.pick.rotation.x = -Math.PI / 2; // flach hingelegt
    } else {
      this.pick = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.5 }));
      this.pick.scale.set(this.size, this.size, 1);
      // Unterkante des Gegenstands genau auf den Boden
      this.pick.center.set(0.5, iconBottomGap(item.itemId));
    }
    this.pick.userData.groundId = item.id;
    this.group.add(this.pick);
    // zufällig gedreht, wie es eben hinfällt (fest je Gegenstand, damit alle dasselbe sehen)
    this.group.rotation.y = rand01(item.id) * Math.PI * 2;
    this.spin = (rand01(item.id + 0.5) > 0.5 ? 1 : -1) * Math.PI * 3;

    this.land = new THREE.Vector3(item.x, world.heightAt(item.x, item.y) + LIFT, item.y);
    this.from = item.toss ? new THREE.Vector3(item.toss[0], world.heightAt(item.toss[0], item.toss[1]) + START_HEIGHT, item.toss[1]) : null;

    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(this.size * 0.36, 14).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x1a2416, transparent: true, opacity: 0.22, depthWrite: false }),
    );
    scene.add(this.group, this.shadow);
    this.update(this.bornAt);
  }

  get name(): string {
    const d = ITEMS[this.item.itemId];
    return (d?.name ?? this.item.itemId) + (this.item.count > 1 ? ` × ${this.item.count}` : '');
  }

  /** Mitte des liegenden Gegenstands (für das Namensschild). */
  get position(): THREE.Vector3 {
    return this.group.position;
  }

  update(now: number): void {
    const t = now - this.bornAt;
    const g = this.group.position;
    if (this.from && t < FLIGHT_MS) {
      // Wurfbogen: waagerecht gleichmäßig, senkrecht als Parabel; dreht sich in der Luft
      const k = t / FLIGHT_MS;
      g.lerpVectors(this.from, this.land, k);
      g.y = THREE.MathUtils.lerp(this.from.y, this.land.y, k) + 4 * PEAK * k * (1 - k);
      this.setTumble(this.spin * (1 - k));
      this.placeShadow(g.x, g.z, g.y);
      return;
    }
    if (this.from && t < FLIGHT_MS + BOUNCE_MS) {
      // kurzer Aufprall
      const k = (t - FLIGHT_MS) / BOUNCE_MS;
      g.copy(this.land);
      g.y += 4 * BOUNCE * k * (1 - k);
      this.setTumble(0);
      this.placeShadow(g.x, g.z, g.y);
      return;
    }
    if (g.equals(this.land)) return;
    g.copy(this.land);
    this.setTumble(0);
    this.placeShadow(g.x, g.z, g.y);
  }

  /** Drehung in der Luft; bei 0 liegt bzw. steht der Gegenstand ruhig. */
  private setTumble(a: number): void {
    if (this.pick instanceof THREE.Sprite) (this.pick.material as THREE.SpriteMaterial).rotation = a;
    else this.pick.rotation.x = -Math.PI / 2 + a;
  }

  /** Schatten bleibt am Boden; je höher der Gegenstand, desto kleiner und blasser. */
  private placeShadow(x: number, z: number, y: number): void {
    const ground = this.world.heightAt(x, z);
    const h = Math.max(0, y - ground);
    this.shadow.position.set(x, ground + 0.012, z);
    const s = 1 / (1 + h * 1.6);
    this.shadow.scale.setScalar(s);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.22 * s;
  }

  dispose(): void {
    this.scene.remove(this.group, this.shadow);
    const m = this.pick.material as THREE.MeshBasicMaterial | THREE.SpriteMaterial;
    m.map?.dispose();
    m.dispose();
    if (this.pick instanceof THREE.Mesh) this.pick.geometry.dispose();
    this.shadow.geometry.dispose();
    (this.shadow.material as THREE.Material).dispose();
  }
}
