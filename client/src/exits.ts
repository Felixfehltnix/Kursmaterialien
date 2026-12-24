// Eingänge und Kartenübergänge: ein sanftes, warmes Leuchten am Boden mit ein paar aufsteigenden
// Funken, damit man sieht, wo es weitergeht. Dazu eine großzügige unsichtbare Klickfläche: Wer auf
// die Tür, den Torbogen oder die Wand daneben klickt, läuft hinein.

import * as THREE from 'three';
import { type MapData, type MapExit, heightAt, isWalkable } from '../../shared/src/index.js';

/** Funken je Eingang */
const SPARKS = 10;
/** So hoch steigt ein Funke, bevor er verlischt */
const SPARK_RISE = 3.4;

let glowTex: THREE.CanvasTexture | null = null;
/** weicher, runder Lichtfleck (zur Mitte hell, nach außen ganz aus) */
function glowTexture(): THREE.CanvasTexture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,214,110,0.95)');
  r.addColorStop(0.5, 'rgba(255,186,70,0.5)');
  r.addColorStop(1, 'rgba(255,160,50,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

interface ExitView {
  exit: MapExit;
  box: THREE.Box3;
  glow: THREE.Mesh;
  sparks: THREE.Points;
  seeds: number[];
  base: THREE.Vector3[];
}

export class ExitMarkers {
  readonly group = new THREE.Group();
  private views: ExitView[] = [];
  private map: MapData | null = null;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  setMap(map: MapData): void {
    for (const v of this.views) {
      v.glow.geometry.dispose();
      (v.glow.material as THREE.Material).dispose();
      v.sparks.geometry.dispose();
      (v.sparks.material as THREE.Material).dispose();
    }
    this.group.clear();
    this.views = [];
    this.map = map;
    for (const exit of map.exits) {
      const cx = (exit.x0 + exit.x1 + 1) / 2, cz = (exit.y0 + exit.y1 + 1) / 2;
      const w = exit.x1 - exit.x0 + 1, d = exit.y1 - exit.y0 + 1;
      const h = heightAt(map, cx, cz);
      // Lichtfleck am Boden, etwas größer als der Übergang selbst
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(w + 1.4, d + 1.4),
        new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, opacity: 0.6 }),
      );
      glow.rotation.x = -Math.PI / 2;
      glow.position.set(cx, h + 0.04, cz);
      glow.renderOrder = 2;
      // Funken, die langsam aufsteigen
      const n = SPARKS * Math.max(1, Math.round(Math.sqrt(w * d)));
      const pos = new Float32Array(n * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const sparks = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffc860, size: 0.12, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
      sparks.frustumCulled = false;
      const seeds: number[] = [], base: THREE.Vector3[] = [];
      for (let i = 0; i < n; i++) {
        const s = (i * 0.618034 + exit.x0 * 0.13 + exit.y0 * 0.29) % 1;
        seeds.push(s);
        const x = exit.x0 + 0.1 + ((i * 0.7548777 + 0.3) % 1) * (w - 0.2);
        const z = exit.y0 + 0.1 + ((i * 0.5698403 + 0.6) % 1) * (d - 0.2);
        base.push(new THREE.Vector3(x, heightAt(map, x, z) + 0.1, z));
      }
      // Klickfläche: über dem Übergang bis in Türhöhe, ringsum ein halbes Feld mehr
      const box = new THREE.Box3(new THREE.Vector3(exit.x0 - 0.5, h - 0.3, exit.y0 - 0.5), new THREE.Vector3(exit.x1 + 1.5, h + 2.8, exit.y1 + 1.5));
      this.group.add(glow, sparks);
      this.views.push({ exit, box, glow, sparks, seeds, base });
    }
  }

  update(now: number): void {
    const t = now / 1000;
    for (const v of this.views) {
      (v.glow.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.2 * Math.sin(t * 2.1 + v.exit.x0);
      const pos = v.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < v.seeds.length; i++) {
        const q = (t * 0.22 + v.seeds[i]) % 1;
        const b = v.base[i];
        pos.setXYZ(i, b.x + Math.sin(t * 1.7 + i) * 0.12, b.y + q * SPARK_RISE, b.z + Math.cos(t * 1.3 + i) * 0.12);
      }
      pos.needsUpdate = true;
    }
  }

  /**
   * Welcher Eingang ist gemeint, wenn der Klick auf etwas fällt, das man nicht betreten kann (Wand,
   * Tür, Dach)? Erst die Klickfläche über dem Übergang, dann ein Eingang höchstens zwei Felder daneben.
   */
  pick(ray: THREE.Ray, cell: [number, number] | null): MapExit | null {
    // Wer auf begehbaren Boden klickt, will dorthin laufen (auf dem Übergang selbst geht es ohnehin hinüber)
    if (!this.map || (cell && isWalkable(this.map, cell[0], cell[1]))) return null;
    let best: MapExit | null = null, bestD = Infinity;
    const hit = new THREE.Vector3();
    for (const v of this.views) {
      if (ray.intersectBox(v.box, hit)) {
        const d = hit.distanceTo(ray.origin);
        if (d < bestD) {
          bestD = d;
          best = v.exit;
        }
      }
    }
    if (best || !cell) return best;
    let near = Infinity;
    for (const v of this.views) {
      const e = v.exit;
      const dx = Math.max(e.x0 - cell[0], 0, cell[0] - e.x1), dy = Math.max(e.y0 - cell[1], 0, cell[1] - e.y1);
      const d = Math.max(dx, dy);
      if (d <= 2 && d < near) {
        near = d;
        best = e;
      }
    }
    return best;
  }

  /** Die Zelle des Eingangs, die am nächsten an (x, y) liegt und betretbar ist */
  cellOf(exit: MapExit, x: number, y: number): [number, number] | null {
    if (!this.map) return null;
    let best: [number, number] | null = null, bestD = Infinity;
    for (let cy = exit.y0; cy <= exit.y1; cy++) {
      for (let cx = exit.x0; cx <= exit.x1; cx++) {
        if (!isWalkable(this.map, cx, cy)) continue;
        const d = Math.hypot(cx - x, cy - y);
        if (d < bestD) {
          bestD = d;
          best = [cx, cy];
        }
      }
    }
    return best;
  }
}
