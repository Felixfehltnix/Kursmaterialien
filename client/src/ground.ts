// Gegenstände auf dem Boden, maßstabsgetreu zur Figur. Flache Dinge (Waffen, Schilde) liegen flach
// im Gras, zufällig gedreht wie hingefallen; runde Dinge (Äpfel, Schleim) stehen aufrecht am Boden.
// Beim Fallenlassen fliegen sie in einem kleinen Bogen von der Figur oder dem Gegner weg,
// drehen sich dabei, prallen kurz auf und bleiben liegen.
//
// Damit auch tausende Gegenstände flüssig bleiben, werden ruhig liegende Dinge gleicher Art
// gebündelt gezeichnet (ein Zeichenaufruf je Art statt je Gegenstand); alle Schatten teilen sich
// einen weiteren. Nur was gerade fliegt, ist ein eigenes Objekt, bis es gelandet ist.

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
const SHADOW_OPACITY = 0.22;

const rand01 = (n: number): number => {
  const h = Math.sin(n * 12.9898) * 43758.5453;
  return h - Math.floor(h);
};

const textures = new Map<string, THREE.Texture>();
/** Ein Bild je Gegenstandsart, von allen geteilt. */
function textureFor(itemId: string): THREE.Texture {
  let tex = textures.get(itemId);
  if (tex) return tex;
  const c = document.createElement('canvas');
  c.width = ICON;
  c.height = ICON;
  c.getContext('2d')!.drawImage(itemIcon(itemId), 0, 0);
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  textures.set(itemId, tex);
  return tex;
}

const isFlat = (itemId: string): boolean => {
  const k = ITEMS[itemId]?.kind;
  return k === 'weapon' || k === 'shield';
};

/**
 * Material für aufrechte Gegenstände: jede Instanz zeigt wie ein Sprite immer zur Kamera.
 * Die Instanzmatrix trägt nur Ort und Größe; gedreht wird im Shader.
 */
function billboardMaterial(map: THREE.Texture): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.5 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      vec2 bbScale = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
      mvPosition.xy += transformed.xy * bbScale;
      gl_Position = projectionMatrix * mvPosition;`,
    );
  };
  m.customProgramCacheKey = () => 'ground-billboard';
  return m;
}

/** Alle ruhig liegenden Gegenstände einer Art in einem Zeichenaufruf. */
class Batch {
  mesh: THREE.InstancedMesh;
  readonly ids: number[] = [];
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.Material;

  constructor(
    readonly itemId: string,
    private readonly scene: THREE.Scene,
  ) {
    const size = iconWorldSize(itemId);
    if (isFlat(itemId)) {
      this.geo = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
      this.mat = new THREE.MeshBasicMaterial({ map: textureFor(itemId), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
    } else {
      // Unterkante des Gegenstands genau auf den Boden
      this.geo = new THREE.PlaneGeometry(size, size).translate(0, size * (0.5 - iconBottomGap(itemId)), 0);
      this.mat = billboardMaterial(textureFor(itemId));
    }
    this.mesh = this.make(64);
  }

  private make(capacity: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(this.geo, this.mat, capacity);
    m.count = 0;
    m.frustumCulled = false;
    this.scene.add(m);
    return m;
  }

  add(id: number, matrix: THREE.Matrix4): number {
    if (this.ids.length >= this.mesh.instanceMatrix.count) {
      // voll: doppelt so groß neu anlegen und alles übernehmen
      const old = this.mesh;
      this.mesh = this.make(old.instanceMatrix.count * 2);
      (this.mesh.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array);
      this.scene.remove(old);
      old.dispose();
    }
    const i = this.ids.length;
    this.ids.push(id);
    this.mesh.setMatrixAt(i, matrix);
    this.mesh.count = this.ids.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    return i;
  }

  /** Entfernt Platz i; der letzte rückt nach. Gibt die Kennung des nachgerückten zurück. */
  removeAt(i: number): number | null {
    const last = this.ids.length - 1;
    let moved: number | null = null;
    if (i !== last) {
      const m = new THREE.Matrix4();
      this.mesh.getMatrixAt(last, m);
      this.mesh.setMatrixAt(i, m);
      moved = this.ids[last];
      this.ids[i] = moved;
    }
    this.ids.pop();
    this.mesh.count = this.ids.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    return moved;
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.dispose();
    this.geo.dispose();
    this.mat.dispose();
  }
}

/** Ein Gegenstand im Flug: eigenes Objekt mit eigenem Schatten, bis er gelandet ist. */
class Flyer {
  readonly obj: THREE.Mesh | THREE.Sprite;
  private readonly group = new THREE.Group();
  private readonly shadow: THREE.Mesh;
  private readonly spin: number;

  constructor(
    readonly item: GroundItem,
    private readonly from: THREE.Vector3,
    private readonly land: THREE.Vector3,
    private readonly bornAt: number,
    private readonly world: World,
    private readonly scene: THREE.Scene,
    yaw: number,
  ) {
    const size = iconWorldSize(item.itemId);
    if (isFlat(item.itemId)) {
      this.obj = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: textureFor(item.itemId), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }));
    } else {
      this.obj = new THREE.Sprite(new THREE.SpriteMaterial({ map: textureFor(item.itemId), transparent: true, alphaTest: 0.5 }));
      this.obj.scale.set(size, size, 1);
      this.obj.center.set(0.5, iconBottomGap(item.itemId));
    }
    this.group.add(this.obj);
    this.group.rotation.y = yaw;
    this.spin = (rand01(item.id + 0.5) > 0.5 ? 1 : -1) * Math.PI * 3;
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(size * 0.36, 14).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x1a2416, transparent: true, opacity: SHADOW_OPACITY, depthWrite: false }),
    );
    scene.add(this.group, this.shadow);
  }

  get position(): THREE.Vector3 {
    return this.group.position;
  }

  /** false, sobald der Gegenstand liegt. */
  update(now: number): boolean {
    const t = now - this.bornAt;
    const g = this.group.position;
    if (t < FLIGHT_MS) {
      // Wurfbogen: waagerecht gleichmäßig, senkrecht als Parabel; dreht sich in der Luft
      const k = t / FLIGHT_MS;
      g.lerpVectors(this.from, this.land, k);
      g.y = THREE.MathUtils.lerp(this.from.y, this.land.y, k) + 4 * PEAK * k * (1 - k);
      this.tumble(this.spin * (1 - k));
    } else if (t < FLIGHT_MS + BOUNCE_MS) {
      // kurzer Aufprall
      const k = (t - FLIGHT_MS) / BOUNCE_MS;
      g.copy(this.land);
      g.y += 4 * BOUNCE * k * (1 - k);
      this.tumble(0);
    } else return false;
    // Schatten bleibt am Boden; je höher der Gegenstand, desto kleiner und blasser
    const ground = this.world.heightAt(g.x, g.z);
    const s = 1 / (1 + Math.max(0, g.y - ground) * 1.6);
    this.shadow.position.set(g.x, ground + 0.012, g.z);
    this.shadow.scale.setScalar(s);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = SHADOW_OPACITY * s;
    return true;
  }

  private tumble(a: number): void {
    if (this.obj instanceof THREE.Sprite) (this.obj.material as THREE.SpriteMaterial).rotation = a;
    else this.obj.rotation.x = -Math.PI / 2 + a;
  }

  dispose(): void {
    this.scene.remove(this.group, this.shadow);
    (this.obj.material as THREE.Material).dispose();
    if (this.obj instanceof THREE.Mesh) this.obj.geometry.dispose();
    this.shadow.geometry.dispose();
    (this.shadow.material as THREE.Material).dispose();
  }
}

interface Entry {
  item: GroundItem;
  /** Liegeplatz (Unterkante bzw. Mitte bei flachen Dingen) */
  land: THREE.Vector3;
  yaw: number;
  size: number;
  /** Platz im Bündel, solange der Gegenstand liegt */
  slot: number;
  flyer: Flyer | null;
}

/** Alle Gegenstände auf dem Boden einer Karte. */
export class GroundLayer {
  private readonly entries = new Map<number, Entry>();
  private readonly batches = new Map<string, Batch>();
  private readonly flying = new Set<Entry>();
  private readonly shadows: ShadowBatch;
  private readonly tmp = new THREE.Matrix4();
  private readonly v = new THREE.Vector3();

  constructor(
    private readonly world: World,
    private readonly scene: THREE.Scene,
  ) {
    // Ein Schatten-Bündel für alle liegenden Gegenstände (Größe über die Instanzmatrix)
    this.shadows = new ShadowBatch(scene);
  }

  get count(): number {
    return this.entries.size;
  }

  has(id: number): boolean {
    return this.entries.has(id);
  }

  get(id: number): GroundItem | undefined {
    return this.entries.get(id)?.item;
  }

  add(item: GroundItem): void {
    if (this.entries.has(item.id)) return;
    const land = new THREE.Vector3(item.x, this.world.heightAt(item.x, item.y) + LIFT, item.y);
    const e: Entry = { item, land, yaw: rand01(item.id) * Math.PI * 2, size: iconWorldSize(item.itemId), slot: -1, flyer: null };
    this.entries.set(item.id, e);
    if (item.toss) {
      const from = new THREE.Vector3(item.toss[0], this.world.heightAt(item.toss[0], item.toss[1]) + START_HEIGHT, item.toss[1]);
      e.flyer = new Flyer(item, from, land, performance.now(), this.world, this.scene, e.yaw);
      this.flying.add(e);
    } else this.settle(e);
  }

  remove(id: number): void {
    const e = this.entries.get(id);
    if (!e) return;
    this.entries.delete(id);
    if (e.flyer) {
      e.flyer.dispose();
      this.flying.delete(e);
      return;
    }
    this.unsettle(e);
  }

  clear(): void {
    for (const id of [...this.entries.keys()]) this.remove(id);
  }

  /** Bewegt fliegende Gegenstände; gelandete wandern ins Bündel. */
  update(now: number): void {
    for (const e of this.flying) {
      if (e.flyer!.update(now)) continue;
      e.flyer!.dispose();
      e.flyer = null;
      this.flying.delete(e);
      this.settle(e);
    }
  }

  /** Name mit Anzahl (für das Schild beim Überfahren mit der Maus). */
  nameOf(id: number): string {
    const it = this.entries.get(id)?.item;
    if (!it) return '';
    return (ITEMS[it.itemId]?.name ?? it.itemId) + (it.count > 1 ? ` × ${it.count}` : '');
  }

  /** Wo der Gegenstand gerade ist (Boden bzw. im Flug). */
  positionOf(id: number): THREE.Vector3 | null {
    const e = this.entries.get(id);
    if (!e) return null;
    return (e.flyer ? e.flyer.position : e.land).clone();
  }

  /**
   * Gegenstand unter dem Mauszeiger: über die Bildschirmposition, damit es auch bei tausenden
   * Dingen schnell bleibt. Bei mehreren gewinnt der, der näher an der Kamera liegt.
   */
  pickAt(px: number, py: number, camera: THREE.PerspectiveCamera, width: number, height: number): number | null {
    let best: number | null = null, bestDepth = Infinity;
    const camPos = camera.position;
    const pxPerUnit = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    for (const e of this.entries.values()) {
      const p = e.flyer ? e.flyer.position : e.land;
      const dist = p.distanceTo(camPos);
      // Mitte des Gegenstands: aufrechte Dinge stehen, flache liegen
      this.v.copy(p);
      if (!isFlat(e.item.itemId)) this.v.y += e.size * 0.3;
      this.v.project(camera);
      if (this.v.z > 1) continue;
      const sx = ((this.v.x + 1) / 2) * width, sy = ((1 - this.v.y) / 2) * height;
      const r = Math.max(10, ((e.size * 0.5) / dist) * pxPerUnit);
      if (Math.hypot(sx - px, sy - py) <= r && dist < bestDepth) {
        bestDepth = dist;
        best = e.item.id;
      }
    }
    return best;
  }

  private settle(e: Entry): void {
    let b = this.batches.get(e.item.itemId);
    if (!b) {
      b = new Batch(e.item.itemId, this.scene);
      this.batches.set(e.item.itemId, b);
    }
    if (isFlat(e.item.itemId)) this.tmp.makeRotationY(e.yaw).setPosition(e.land);
    else this.tmp.makeTranslation(e.land.x, e.land.y, e.land.z);
    e.slot = b.add(e.item.id, this.tmp);
    this.tmp.makeScale(e.size, 1, e.size).setPosition(e.land.x, e.land.y - LIFT + 0.012, e.land.z);
    this.shadows.add(e.item.id, this.tmp);
  }

  private unsettle(e: Entry): void {
    const b = this.batches.get(e.item.itemId);
    if (b && e.slot >= 0) {
      const moved = b.removeAt(e.slot);
      if (moved !== null) this.entries.get(moved)!.slot = e.slot;
    }
    e.slot = -1;
    this.shadows.remove(e.item.id);
  }
}

/** Schatten aller liegenden Gegenstände: ein Kreis, je Gegenstand passend skaliert. */
class ShadowBatch {
  private mesh: THREE.InstancedMesh;
  private readonly ids: number[] = [];
  private readonly slot = new Map<number, number>();
  private readonly geo = new THREE.CircleGeometry(0.36, 14).rotateX(-Math.PI / 2);
  private readonly mat = new THREE.MeshBasicMaterial({ color: 0x1a2416, transparent: true, opacity: SHADOW_OPACITY, depthWrite: false });

  constructor(private readonly scene: THREE.Scene) {
    this.mesh = this.make(64);
  }

  private make(capacity: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(this.geo, this.mat, capacity);
    m.count = 0;
    m.frustumCulled = false;
    this.scene.add(m);
    return m;
  }

  add(id: number, matrix: THREE.Matrix4): void {
    if (this.ids.length >= this.mesh.instanceMatrix.count) {
      const old = this.mesh;
      this.mesh = this.make(old.instanceMatrix.count * 2);
      (this.mesh.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array);
      this.scene.remove(old);
      old.dispose();
    }
    this.slot.set(id, this.ids.length);
    this.ids.push(id);
    this.mesh.setMatrixAt(this.ids.length - 1, matrix);
    this.mesh.count = this.ids.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  remove(id: number): void {
    const i = this.slot.get(id);
    if (i === undefined) return;
    this.slot.delete(id);
    const last = this.ids.length - 1;
    if (i !== last) {
      const m = new THREE.Matrix4();
      this.mesh.getMatrixAt(last, m);
      this.mesh.setMatrixAt(i, m);
      this.ids[i] = this.ids[last];
      this.slot.set(this.ids[i], i);
    }
    this.ids.pop();
    this.mesh.count = this.ids.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
