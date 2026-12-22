// Kurze Wirkungen in der Welt: klebrige Seidenflecken am Boden (Seidenspucke) und herabrieselnder
// Flügelstaub. Beide verschwinden nach ihrer Dauer von selbst; zum Schluss blenden sie aus.

import * as THREE from 'three';
import type { World } from './world.js';

interface Effect {
  obj: THREE.Object3D;
  until: number;
  ms: number;
  update?: (now: number, k: number) => void;
}

/** Bild eines Seidenflecks: unregelmäßig, hell, mit ein paar Spritzern (Pixel). */
function silkTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const g = c.getContext('2d')!;
  let s = 5;
  const r = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const dx = (x - 15.5) / 15, dy = (y - 15.5) / 15, d = Math.hypot(dx, dy);
      const edge = 0.72 + 0.16 * Math.sin(Math.atan2(dy, dx) * 5 + 1) + 0.06 * Math.sin(Math.atan2(dy, dx) * 11);
      if (d < edge) {
        g.fillStyle = d > edge - 0.12 ? '#d6cbb0' : r() > 0.85 ? '#fffaf0' : '#efe6cf';
        g.fillRect(x, y, 1, 1);
      } else if (d < 1 && r() > 0.93) {
        g.fillStyle = '#e4dac0';
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

export class Effects {
  private readonly list: Effect[] = [];
  private silkTex: THREE.Texture | null = null;

  constructor(
    private readonly world: World,
    private readonly scene: THREE.Scene,
  ) {}

  /** Seidenfleck unter einer Figur (Weltkoordinaten, Zellen + Bruchteil). */
  silk(x: number, y: number, ms: number, now: number): void {
    this.silkTex ??= silkTexture();
    const mat = new THREE.MeshBasicMaterial({ map: this.silkTex, transparent: true, alphaTest: 0.4, depthWrite: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2), mat);
    m.position.set(x, this.world.heightAt(x, y) + 0.02, y);
    m.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(m);
    this.list.push({ obj: m, until: now + ms, ms, update: (_n, k) => (mat.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3) });
  }

  /** Flügelstaub: helle Pünktchen rieseln rund um einen Punkt herab. */
  dust(x: number, y: number, ms: number, now: number): void {
    const n = 70, pos = new Float32Array(n * 3), seed: number[] = [];
    const h = this.world.heightAt(x, y);
    for (let i = 0; i < n; i++) seed.push(Math.random(), Math.random(), Math.random());
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xf0d58a, size: 0.09, transparent: true, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.scene.add(pts);
    const start = now;
    this.list.push({
      obj: pts,
      until: now + ms,
      ms,
      update: (t, k) => {
        for (let i = 0; i < n; i++) {
          const a = seed[i * 3] * Math.PI * 2, r = 0.4 + seed[i * 3 + 1] * 2.8;
          // jedes Körnchen fällt in eigener Schleife langsam von oben herab
          const fall = ((t - start) / 2200 + seed[i * 3 + 2]) % 1;
          pos[i * 3] = x + Math.cos(a + fall * 0.8) * r;
          pos[i * 3 + 1] = h + 2.6 - fall * 2.5;
          pos[i * 3 + 2] = y + Math.sin(a + fall * 0.8) * r;
        }
        geo.attributes.position.needsUpdate = true;
        mat.opacity = k < 0.8 ? 0.9 : 0.9 * (1 - (k - 0.8) / 0.2);
      },
    });
  }

  /** Bluten: ein paar rote Tropfen fallen an einer Figur herab. */
  bleed(x: number, y: number, ms: number, now: number): void {
    const n = 8, pos = new Float32Array(n * 3), seed: number[] = [];
    const h = this.world.heightAt(x, y);
    for (let i = 0; i < n; i++) seed.push(Math.random(), Math.random(), Math.random());
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xc23a30, size: 0.08, transparent: true, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.scene.add(pts);
    const start = now;
    this.list.push({
      obj: pts,
      until: now + ms,
      ms,
      update: (t, k) => {
        for (let i = 0; i < n; i++) {
          const fall = Math.min(1, (t - start) / ms + seed[i * 3 + 2] * 0.3);
          pos[i * 3] = x + (seed[i * 3] - 0.5) * 0.5;
          pos[i * 3 + 1] = h + 1.2 - fall * fall * 1.1;
          pos[i * 3 + 2] = y + (seed[i * 3 + 1] - 0.5) * 0.3;
        }
        geo.attributes.position.needsUpdate = true;
        mat.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      },
    });
  }

  update(now: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      const k = 1 - (e.until - now) / e.ms;
      if (k >= 1) {
        this.scene.remove(e.obj);
        const o = e.obj as THREE.Mesh | THREE.Points;
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
        this.list.splice(i, 1);
        continue;
      }
      e.update?.(now, k);
    }
  }
}
