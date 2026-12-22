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

/** Lichtsäule: unten hell, nach oben weich auslaufend, mit feinen senkrechten Streifen. */
function healTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 64;
  const g = c.getContext('2d')!;
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 32; x++) {
      const up = y / 63; // 0 oben, 1 unten
      const stripe = 0.65 + 0.35 * Math.sin(x * 1.6 + Math.sin(y * 0.2) * 0.6);
      const a = Math.pow(up, 1.6) * stripe;
      g.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
      g.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Effects {
  private readonly list: Effect[] = [];
  private silkTex: THREE.Texture | null = null;
  private healTex: THREE.Texture | null = null;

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

  /** Aufsteigende oder schwebende Teilchen rund um einen Punkt (Sporen, Gift, Funken). */
  private particles(x: number, y: number, ms: number, now: number, o: { n: number; color: number; size: number; rise: number; spread: number; base?: number; additive?: boolean }): void {
    const pos = new Float32Array(o.n * 3), seed: number[] = [];
    const h = this.world.heightAt(x, y) + (o.base ?? 0.3);
    for (let i = 0; i < o.n; i++) seed.push(Math.random(), Math.random(), Math.random());
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: o.color, size: o.size, transparent: true, depthWrite: false, blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.scene.add(pts);
    this.list.push({
      obj: pts,
      until: now + ms,
      ms,
      update: (_t, k) => {
        for (let i = 0; i < o.n; i++) {
          const a = seed[i * 3] * Math.PI * 2, kk = Math.min(1, k * (0.7 + seed[i * 3 + 2] * 0.6));
          const r = o.spread * (0.3 + seed[i * 3 + 1] * 0.7) * (0.4 + kk * 0.6);
          pos[i * 3] = x + Math.cos(a + kk) * r;
          pos[i * 3 + 1] = h + kk * o.rise * (0.5 + seed[i * 3 + 2]);
          pos[i * 3 + 2] = y + Math.sin(a + kk) * r;
        }
        geo.attributes.position.needsUpdate = true;
        mat.opacity = k < 0.6 ? 0.95 : 0.95 * (1 - (k - 0.6) / 0.4);
      },
    });
  }

  /** Sporenwolke: gelblicher Staub quillt auf. */
  spores(x: number, y: number, ms: number, now: number): void {
    this.particles(x, y, ms, now, { n: 40, color: 0xeedc9a, size: 0.13, rise: 1.3, spread: 1.4, base: 0.4 });
  }

  /** Gift: grüne Bläschen steigen auf. */
  poison(x: number, y: number, ms: number, now: number): void {
    this.particles(x, y, ms, now, { n: 10, color: 0x8fd04a, size: 0.1, rise: 1.1, spread: 0.35, base: 0.5 });
  }

  /** Leuchtling: blasses blaues Licht breitet sich aus. */
  glow(x: number, y: number, ms: number, now: number): void {
    this.ring(x, y, ms, now, 0x9fdcff, 4);
    this.particles(x, y, ms, now, { n: 24, color: 0xc8ecff, size: 0.1, rise: 1.2, spread: 3, base: 0.2, additive: true });
  }

  /** Wurzeln: braune Ranken stoßen rund um die Figur aus dem Boden und halten sie fest. */
  roots(x: number, y: number, ms: number, now: number): void {
    const g = new THREE.Group();
    const h = this.world.heightAt(x, y);
    const mat = new THREE.MeshLambertMaterial({ color: 0x6b4a2c, transparent: true });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + Math.random() * 0.4, r = 0.35 + Math.random() * 0.15;
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.75, 5).translate(0, 0.37, 0), mat);
      m.position.set(x + Math.cos(a) * r, h, y + Math.sin(a) * r);
      m.rotation.set(Math.sin(a) * -0.5, 0, Math.cos(a) * 0.5);
      g.add(m);
    }
    this.scene.add(g);
    this.list.push({
      obj: g,
      until: now + ms,
      ms,
      update: (_t, k) => {
        // schnell heraus, am Ende wieder hinein
        const s = k < 0.12 ? k / 0.12 : k > 0.85 ? (1 - k) / 0.15 : 1;
        g.children.forEach((c) => c.scale.set(1, Math.max(0.01, s), 1));
      },
    });
  }

  /** Flacher Lichtring am Boden, der sich ausbreitet und verblasst. */
  private ring(x: number, y: number, ms: number, now: number, color: number, radius: number): void {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2), mat);
    m.position.set(x, this.world.heightAt(x, y) + 0.05, y);
    this.scene.add(m);
    this.list.push({
      obj: m,
      until: now + ms,
      ms,
      update: (_t, k) => {
        const r = 0.3 + (radius - 0.3) * Math.sqrt(k);
        m.scale.set(r, 1, r);
        mat.opacity = 0.7 * (1 - k);
      },
    });
  }

  /**
   * Heilung: ein kurzer, hellgrüner Lichtschein um die Figur – eine weiche Lichtsäule, ein Ring am
   * Boden und ein paar Funken, die nach oben steigen.
   */
  heal(x: number, y: number, now: number, ms = 750): void {
    const h = this.world.heightAt(x, y);
    this.healTex ??= healTexture();
    const mat = new THREE.MeshBasicMaterial({ map: this.healTex, color: 0x9dffa8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 2.1, 20, 1, true).translate(0, 1.05, 0), mat);
    col.position.set(x, h, y);
    this.scene.add(col);
    this.list.push({
      obj: col,
      until: now + ms,
      ms,
      update: (_t, k) => {
        const s = k < 0.2 ? 0.6 + k * 2 : 1;
        col.scale.set(s, 0.7 + Math.min(1, k * 3) * 0.3, s);
        mat.opacity = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8;
      },
    });
    this.ring(x, y, ms, now, 0x8cff9a, 0.9);
    this.particles(x, y, ms, now, { n: 18, color: 0xd8ffd8, size: 0.09, rise: 1.9, spread: 0.55, base: 0.1, additive: true });
  }

  update(now: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      const k = 1 - (e.until - now) / e.ms;
      if (k >= 1) {
        this.scene.remove(e.obj);
        e.obj.traverse((o) => {
          const m = o as THREE.Mesh | THREE.Points;
          m.geometry?.dispose();
          (m.material as THREE.Material | undefined)?.dispose();
        });
        this.list.splice(i, 1);
        continue;
      }
      e.update?.(now, k);
    }
  }
}
