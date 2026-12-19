// Gegenstände auf dem Boden: kleine Pixel-Symbole, die leicht über dem Gras schweben.
// Ein Klick darauf hebt sie auf (die Figur läuft hin, falls nötig).

import * as THREE from 'three';
import { type GroundItem, ITEMS } from '../../shared/src/index.js';
import { ICON, itemIcon } from './figure/icons.js';
import type { World } from './world.js';

const SIZE = 0.62; // Welteinheiten

export class GroundView {
  readonly sprite: THREE.Sprite;
  private readonly shadow: THREE.Mesh;
  private readonly base: THREE.Vector3;
  private readonly phase: number;

  constructor(
    readonly item: GroundItem,
    world: World,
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
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.5 }));
    this.sprite.scale.set(SIZE, SIZE, 1);
    this.sprite.center.set(0.5, 0);
    this.sprite.userData.groundId = item.id;
    // mehrere Dinge auf einer Zelle leicht versetzen
    const h = Math.sin(item.id * 12.9898) * 43758.5453;
    const jx = ((h - Math.floor(h)) - 0.5) * 0.5;
    const jz = ((h * 7 - Math.floor(h * 7)) - 0.5) * 0.5;
    const x = item.x + 0.5 + jx, z = item.y + 0.5 + jz;
    this.base = new THREE.Vector3(x, world.heightAt(x, z) + 0.06, z);
    this.phase = item.id * 1.7;
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.18, 12).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x1a2416, transparent: true, opacity: 0.28, depthWrite: false }),
    );
    this.shadow.position.copy(this.base).setY(this.base.y - 0.04);
    scene.add(this.sprite, this.shadow);
  }

  get name(): string {
    const d = ITEMS[this.item.itemId];
    return (d?.name ?? this.item.itemId) + (this.item.count > 1 ? ` × ${this.item.count}` : '');
  }

  update(now: number): void {
    this.sprite.position.copy(this.base).setY(this.base.y + 0.05 + Math.sin(now / 600 + this.phase) * 0.04);
  }

  dispose(): void {
    this.scene.remove(this.sprite, this.shadow);
    (this.sprite.material as THREE.SpriteMaterial).map?.dispose();
    (this.sprite.material as THREE.SpriteMaterial).dispose();
    this.shadow.geometry.dispose();
  }
}
