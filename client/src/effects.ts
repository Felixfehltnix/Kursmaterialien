// Kurze Wirkungen in der Welt: klebrige Seidenflecken am Boden (Seidenspucke) und herabrieselnder
// Flügelstaub. Beide verschwinden nach ihrer Dauer von selbst; zum Schluss blenden sie aus.

import * as THREE from 'three';
import type { World } from './world.js';

interface Effect {
  /** Zauberkreis dieser Figur (endet mit dem Zauber) */
  cast?: number;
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

let softTex: THREE.Texture | null = null;
/** Weicher runder Lichtfleck */
function softTexture(): THREE.Texture {
  if (softTex) return softTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.3, 'rgba(255,255,255,0.45)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return (softTex = new THREE.CanvasTexture(c));
}

/** Zornzeichen über einem herausgeforderten Gegner: vier rote Bögen wie ein Kreuz, mit dunklem Rand. */
function angerTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const g = c.getContext('2d')!;
  // Pixelmuster: 1 Rand, 2 Rot, 3 Hellrot
  const P = [
    '....11....11....',
    '...1221..1221...',
    '...1231..1321...',
    '....121..121....',
    '.11..11..11..11.',
    '1221........1221',
    '1332........2331',
    '.111........111.',
    '.111........111.',
    '1332........2331',
    '1221........1221',
    '.11..11..11..11.',
    '....121..121....',
    '...1231..1321...',
    '...1221..1221...',
    '....11....11....',
  ];
  const C: Record<string, string> = { '1': '#5a0f12', '2': '#d8262b', '3': '#ff7a6a' };
  P.forEach((row, y) => [...row].forEach((ch, x) => {
    if (C[ch]) {
      g.fillStyle = C[ch];
      g.fillRect(x, y, 1, 1);
    }
  }));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

/** Feuerboden: glühende Mitte, flackernder Rand mit Zungen nach außen. */
function flameTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const dx = (x - 31.5) / 31.5, dy = (y - 31.5) / 31.5, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      const edge = 0.86 + 0.1 * Math.sin(a * 9) + 0.05 * Math.sin(a * 23 + 2);
      if (d > edge) continue;
      const k = d / edge; // 0 Mitte, 1 Rand
      const ring = Math.exp(-(((k - 0.8) / 0.22) ** 2));
      const al = Math.min(1, 0.25 + ring * 0.9);
      const r = 255, gg = Math.round(70 + 90 * (1 - ring) * (1 - k * 0.5)), b = Math.round(20 * (1 - k));
      g.fillStyle = `rgba(${r},${gg},${b},${al.toFixed(3)})`;
      g.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Hiebbogen: eine helle Sichel, innen weiß, zum Rand gelb-orange; läuft an den Spitzen spitz aus. */
function slashTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const dx = x - 32, dy = y - 40;
      const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx); // Bogen oben: a um -π/2
      const span = 1 - Math.abs(a + Math.PI / 2) / 1.35; // 1 Mitte, 0 Spitzen
      if (span <= 0) continue;
      const thick = 7 * span ** 0.8;
      const d = Math.abs(r - 26 + (1 - span) * 3);
      if (d > thick) continue;
      const k = d / thick;
      const core = k < 0.35 ? 1 : 1 - (k - 0.35) / 0.65;
      const col = k < 0.3 ? [255, 255, 245] : k < 0.65 ? [255, 226, 130] : [255, 150, 60];
      g.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${(core * (0.4 + 0.6 * span)).toFixed(3)})`;
      g.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Aufprallstern: acht Zacken, weiße Mitte, gelber Rand. */
function starTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const g = c.getContext('2d')!;
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const dx = (x - 15.5) / 15.5, dy = (y - 15.5) / 15.5, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      const spike = 0.32 + 0.68 * Math.abs(Math.cos(a * 4)) ** 6 + 0.25 * Math.abs(Math.cos(a * 4 + Math.PI / 4)) ** 10;
      if (d > spike) continue;
      const k = d / spike;
      g.fillStyle = k < 0.4 ? '#ffffff' : k < 0.75 ? '#fff1a8' : '#ffb347';
      g.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

/** Feuerball: weiße Mitte, gelb, orange, roter weicher Rand. */
function fireballTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,240,1)');
  gr.addColorStop(0.25, 'rgba(255,220,120,0.95)');
  gr.addColorStop(0.55, 'rgba(255,120,30,0.7)');
  gr.addColorStop(0.8, 'rgba(200,50,10,0.3)');
  gr.addColorStop(1, 'rgba(120,20,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Rauchballen: weiche, wolkige Kugel aus mehreren Klecksen, oben heller als unten. */
function puffTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  let s = 11;
  const r = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 14; i++) {
    const a = r() * Math.PI * 2, d = r() * 14, rad = 9 + r() * 10;
    const cx = 32 + Math.cos(a) * d, cy = 32 + Math.sin(a) * d;
    const gr = g.createRadialGradient(cx, cy - rad * 0.3, 0, cx, cy, rad);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.6, 'rgba(225,225,225,0.35)');
    gr.addColorStop(1, 'rgba(200,200,200,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(cx, cy, rad, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Feuerballen: deckender, heller Kern, zum Rand dunkler; mehrere Kleckse für eine wolkige Form. */
function firePuffTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  let s = 23;
  const r = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  // zuerst die dunkleren Ränder, dann die hellen Kerne darüber
  for (const pass of [0, 1]) {
    s = 23;
    for (let i = 0; i < 9; i++) {
      const a = r() * Math.PI * 2, d = r() * 11, rad = 10 + r() * 8;
      const cx = 32 + Math.cos(a) * d, cy = 32 + Math.sin(a) * d;
      const gr = g.createRadialGradient(cx - rad * 0.2, cy - rad * 0.3, 0, cx, cy, rad * (pass ? 0.75 : 1));
      if (pass) {
        gr.addColorStop(0, 'rgba(255,255,255,0.9)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
      } else {
        gr.addColorStop(0, 'rgba(190,190,190,1)');
        gr.addColorStop(0.75, 'rgba(150,150,150,0.9)');
        gr.addColorStop(1, 'rgba(120,120,120,0)');
      }
      g.fillStyle = gr;
      g.beginPath();
      g.arc(cx, cy, rad, 0, Math.PI * 2);
      g.fill();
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
  private angerTex: THREE.Texture | null = null;
  private flameTex: THREE.Texture | null = null;
  private slashTex: THREE.Texture | null = null;
  private fireTex: THREE.Texture | null = null;
  private puffTex: THREE.Texture | null = null;
  private firePuffTex: THREE.Texture | null = null;
  private starTex: THREE.Texture | null = null;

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
  /** Brecher: weiße Gischt spritzt hoch und fällt zurück */
  splash(x: number, y: number, ms: number, now: number): void {
    this.ring(x, y, ms, now, 0xe8f6fa, 3);
    this.particles(x, y, ms, now, { n: 30, color: 0xf4fbfc, size: 0.14, rise: 2.2, spread: 2.4, base: 0.3, additive: false });
  }

  /** Kreischen: drei Schallringe laufen nacheinander nach außen. */
  scream(x: number, y: number, ms: number, now: number): void {
    for (let i = 0; i < 3; i++) this.ring(x, y, ms - i * 250, now + i * 250, 0xd8c8f0, 4.5);
  }

  /** Sturmbö der Adler: schnelle, weite Ringe und helle Federn, die davonwirbeln */
  gust(x: number, y: number, ms: number, now: number): void {
    for (let i = 0; i < 3; i++) this.ring(x, y, 900, now + i * 180, 0xdff0ff, 5);
    this.particles(x, y, Math.min(ms, 2200), now, { n: 30, color: 0xe8f2fa, size: 0.14, rise: 1.6, spread: 4.5, base: 0.4, additive: false });
  }

  /** Wolfsgeheul: fahle Ringe, die weit hinausrollen */
  howl(x: number, y: number, ms: number, now: number): void {
    for (let i = 0; i < 4; i++) this.ring(x, y, 1000, now + i * 150, 0xf2e2b8, 7);
    this.particles(x, y, ms, now, { n: 22, color: 0xe8d4a0, size: 0.12, rise: 0.9, spread: 5, base: 0.1, additive: false });
  }

  /** Lockduft der Ameisenkönigin: goldrosa Schwaden */
  scent(x: number, y: number, ms: number, now: number): void {
    this.ring(x, y, 1200, now, 0xffb0d0, 5);
    this.particles(x, y, Math.min(ms, 3200), now, { n: 46, color: 0xff9ac0, size: 0.17, rise: 1.4, spread: 5, base: 0.3, additive: true });
  }

  /** Verbrennung: Glutfunken steigen von der Figur auf */
  burn(x: number, y: number, ms: number, now: number): void {
    this.particles(x, y, ms, now, { n: 16, color: 0xff9030, size: 0.13, rise: 1.5, spread: 0.7, base: 0.3, additive: true });
  }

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

  /** Wurzelschlag: eine Wurzel bricht an einer Zelle der Linie kurz aus dem Boden. */
  rootline(x: number, y: number, ms: number, now: number): void {
    const g = new THREE.Group();
    const h = this.world.heightAt(x, y);
    const mat = new THREE.MeshLambertMaterial({ color: 0x5e4026, transparent: true });
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 0.3, len = 0.6 + Math.random() * 0.5;
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.1, len, 5).translate(0, len / 2, 0), mat);
      m.position.set(x + Math.cos(a) * r, h, y + Math.sin(a) * r);
      m.rotation.set(Math.sin(a) * 0.5, 0, Math.cos(a) * -0.5);
      g.add(m);
    }
    this.scene.add(g);
    this.particles(x, y, 500, now, { n: 8, color: 0x6a5238, size: 0.09, rise: 0.6, spread: 0.6, base: 0.05 });
    this.list.push({
      obj: g,
      until: now + ms,
      ms,
      update: (_t, k) => {
        const s = k < 0.1 ? k / 0.1 : k > 0.75 ? (1 - k) / 0.25 : 1;
        g.children.forEach((c) => c.scale.set(1, Math.max(0.01, s), 1));
      },
    });
  }

  /** Laubsturm: bunte Blätter wirbeln im Kreis um einen Punkt. */
  leaves(x: number, y: number, ms: number, now: number): void {
    const n = 140, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), seed: number[] = [];
    const h = this.world.heightAt(x, y);
    const pal = [0xd08a3a, 0xe0b048, 0xa8642a, 0x8a9a40, 0xc87a30, 0x6f8a3a].map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) {
      seed.push(Math.random(), Math.random(), Math.random());
      const c = pal[i % pal.length];
      col.set([c.r, c.g, c.b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({ size: 0.3, vertexColors: true, transparent: true, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.scene.add(pts);
    const start = now;
    this.list.push({
      obj: pts,
      until: now + ms,
      ms,
      update: (t, k) => {
        const grow = Math.min(1, k * 5);
        for (let i = 0; i < n; i++) {
          const s = seed[i * 3], r = (0.6 + seed[i * 3 + 1] * 3.4) * grow;
          const a = s * Math.PI * 2 + ((t - start) / 1000) * (1.6 + seed[i * 3 + 2]) * (2.2 / (0.6 + r * 0.5));
          pos[i * 3] = x + Math.cos(a) * r;
          pos[i * 3 + 1] = h + 0.2 + (((t - start) / 1400 + seed[i * 3 + 2]) % 1) * 2.6 + Math.sin(a * 3) * 0.15;
          pos[i * 3 + 2] = y + Math.sin(a) * r;
        }
        geo.attributes.position.needsUpdate = true;
        mat.opacity = k < 0.8 ? 1 : 1 - (k - 0.8) / 0.2;
      },
    });
  }

  /** Geworfene Eichel oder ein Schwall Säure: fliegt im Bogen von `from` nach `to` (Weltkoordinaten in Zellen). */
  missile(from: { x: number; y: number }, to: { x: number; y: number }, ms: number, now: number, height = 0.6, acid = false): void {
    const geo = new THREE.SphereGeometry(acid ? 0.13 : 0.09, 8, 6).scale(1, 1.25, 1);
    const mat = acid ? new THREE.MeshLambertMaterial({ color: 0xb8e63a, emissive: 0x5f8a10 }) : new THREE.MeshLambertMaterial({ color: 0x9a5a22 });
    const m = new THREE.Mesh(geo, mat);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x5a4026 }));
    cap.position.y = 0.04;
    if (acid) {
      // ein paar Tropfen hinterher
      for (const [dx, r] of [[-0.2, 0.07], [-0.34, 0.045]]) m.add(new THREE.Mesh(new THREE.SphereGeometry(r, 6, 5).translate(dx, 0.04, 0), mat));
    } else m.add(cap);
    this.scene.add(m);
    const h0 = this.world.heightAt(from.x, from.y) + height, h1 = this.world.heightAt(to.x, to.y) + 0.7;
    const d = Math.hypot(to.x - from.x, to.y - from.y);
    this.list.push({
      obj: m,
      until: now + ms,
      ms,
      update: (_t, k) => {
        m.position.set(from.x + (to.x - from.x) * k, h0 + (h1 - h0) * k + Math.sin(k * Math.PI) * (0.25 + d * 0.12), from.y + (to.y - from.y) * k);
        m.rotation.z = k * 12;
      },
    });
  }

  /** Flacher Lichtring am Boden, der sich ausbreitet und verblasst. */
  /** Flaches auf den Boden legen, am Hang entlang geneigt (sonst verschwindet die Hälfte im Gelände) */
  private lay(o: THREE.Object3D, x: number, y: number, reach = 1): void {
    const h = (dx: number, dy: number): number => this.world.heightAt(x + dx * reach, y + dy * reach);
    const n = new THREE.Vector3((h(-1, 0) - h(1, 0)) / (2 * reach), 1, (h(0, -1) - h(0, 1)) / (2 * reach)).normalize();
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    o.position.set(x, Math.max(h(0, 0), (h(-1, 0) + h(1, 0) + h(0, -1) + h(0, 1)) / 4) + 0.06, y);
  }

  private ring(x: number, y: number, ms: number, now: number, color: number, radius: number): void {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2), mat);
    this.lay(m, x, y, Math.min(1.5, radius * 0.6));
    this.scene.add(m);
    this.list.push({
      obj: m,
      until: now + ms,
      ms,
      update: (_t, k) => {
        // (verzögert gestartete Ringe: k ist anfangs negativ)
        const r = 0.3 + (radius - 0.3) * Math.sqrt(Math.max(0, k));
        m.scale.set(r, 1, r);
        mat.opacity = k < 0 ? 0 : 0.7 * (1 - k);
      },
    });
  }

  /**
   * Heilung: ein kurzer, hellgrüner Lichtschein um die Figur – eine weiche Lichtsäule mit ein paar
   * Funken, die nach oben steigen.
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
    this.particles(x, y, ms, now, { n: 18, color: 0xd8ffd8, size: 0.09, rise: 1.9, spread: 0.55, base: 0.1, additive: true });
  }

  /**
   * Flammenstoß: ein Feuerkranz schießt vom Schwertkämpfer über die 3 × 3 Felder nach außen,
   * Funken stieben hoch, danach glimmt der Boden kurz nach.
   */
  flame(x: number, y: number, ms: number, now: number): void {
    const h = this.world.heightAt(x, y);
    this.flameTex ??= flameTexture();
    const mat = new THREE.MeshBasicMaterial({ map: this.flameTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
    m.position.set(x, h + 0.06, y);
    this.scene.add(m);
    this.list.push({
      obj: m,
      until: now + ms,
      ms,
      update: (_t, k) => {
        const s = 0.5 + 2.7 * (1 - (1 - Math.min(1, k * 2.2)) ** 3);
        m.scale.set(s, 1, s);
        m.rotation.y = k * 0.6;
        mat.opacity = 0.7 * (k < 0.3 ? 1 : 1 - (k - 0.3) / 0.7);
      },
    });
    // Feuerball: greller Blitz in der Mitte, bläht kurz auf
    this.fireTex ??= fireballTexture();
    const bm = new THREE.SpriteMaterial({ map: this.fireTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const ball = new THREE.Sprite(bm);
    ball.position.set(x, h + 0.6, y);
    this.scene.add(ball);
    this.list.push({
      obj: ball,
      until: now + ms * 0.4,
      ms: ms * 0.4,
      update: (_t, k) => {
        const s = 0.5 + 1.9 * (1 - (1 - k) ** 3);
        ball.scale.set(s, s * 0.85, 1);
        bm.opacity = k < 0.25 ? 1 : 1 - (k - 0.25) / 0.75;
      },
    });
    // Feuerballen: weiche Flammenwolken schießen aus der Mitte nach außen, bremsen ab, quellen auf
    // und färben sich von Gelb über Orange zu Dunkelrot, bevor sie verlöschen
    this.puffTex ??= puffTexture();
    this.firePuffTex ??= firePuffTexture();
    const FIRE = ['#fff6c0', '#ffa61e', '#f2470c', '#5c1206'].map((c) => new THREE.Color(c));
    const fireMs = ms * 0.75;
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 0.6 + Math.random() * 0.7, lift = 0.2 + Math.random() * 0.8, y0 = 0.15 + Math.random() * 0.6;
      const start = Math.random() * 0.12, size = 0.45 + Math.random() * 0.45, spin = (Math.random() - 0.5) * 4;
      const fm = new THREE.SpriteMaterial({ map: this.firePuffTex, transparent: true, depthWrite: false, color: FIRE[0].clone() });
      const f = new THREE.Sprite(fm);
      f.visible = false;
      // Glut: leuchtender Schein um den Ballen, solange er heiß ist
      const gm = new THREE.SpriteMaterial({ map: this.fireTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color('#ff8a2a') });
      const glow = new THREE.Sprite(gm);
      f.add(glow);
      glow.scale.set(1.5, 1.5, 1);
      this.scene.add(f);
      this.list.push({
        obj: f,
        until: now + fireMs,
        ms: fireMs,
        update: (_t, k0) => {
          const k = (k0 - start) / (1 - start);
          f.visible = k > 0;
          if (k <= 0) return;
          const e = 1 - (1 - k) ** 3; // schnell raus, dann abbremsen
          const r = 0.1 + speed * e;
          f.position.set(x + Math.cos(a) * r, h + y0 + lift * e + 0.3 * k * k, y + Math.sin(a) * r);
          const sc = size * (0.35 + 1.1 * e);
          f.scale.set(sc, sc, 1);
          fm.rotation = spin * e;
          // Farbe über die Lebenszeit
          const c = Math.min(2.999, k * 3), j = Math.floor(c);
          fm.color.copy(FIRE[j]).lerp(FIRE[j + 1], c - j);
          fm.opacity = k < 0.1 ? k / 0.1 : 1 - ((k - 0.1) / 0.9) ** 1.6;
          gm.opacity = k < 0.1 ? (k / 0.1) * 0.9 : 0.9 * Math.max(0, 1 - (k - 0.1) / 0.45);
        },
      });
    }
    // Rauch: graue Schwaden quellen nach dem Blitz auf, steigen und verziehen sich
    const smokeMs = ms * 2;
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + Math.random() * 0.5, r0 = 0.15 + Math.random() * 0.3;
      const drift = 0.35 + Math.random() * 0.45, rise = 1 + Math.random() * 0.8, start = 0.03 + Math.random() * 0.08;
      const size = 1 + Math.random() * 0.6, spin = (Math.random() - 0.5) * 1.5, shade = 0.38 + Math.random() * 0.2;
      const sm = new THREE.SpriteMaterial({ map: this.puffTex, transparent: true, depthWrite: false, color: new THREE.Color(shade, shade * 0.97, shade * 0.94) });
      const puff = new THREE.Sprite(sm);
      this.scene.add(puff);
      this.list.push({
        obj: puff,
        until: now + smokeMs,
        ms: smokeMs,
        update: (_t, k0) => {
          const k = Math.max(0, (k0 - start) / (1 - start));
          const e = 1 - (1 - k) ** 2;
          const r = r0 + drift * e;
          puff.position.set(x + Math.cos(a) * r, h + 0.35 + rise * e, y + Math.sin(a) * r);
          const sc = size * (0.4 + 0.9 * e);
          puff.scale.set(sc, sc, 1);
          sm.rotation = spin * e;
          // zuerst vom Feuer angeglüht, dann grau
          const glow = Math.max(0, 1 - k * 4);
          sm.color.setRGB(shade + glow * 0.45, shade * 0.97 + glow * 0.2, shade * 0.94);
          sm.opacity = k <= 0 ? 0 : k < 0.12 ? (k / 0.12) * 0.65 : 0.65 * (1 - ((k - 0.12) / 0.88) ** 1.4);
        },
      });
    }
    this.particles(x, y, ms, now, { n: 36, color: 0xffa040, size: 0.1, rise: 1.6, spread: 1.6, base: 0.3, additive: true });
    this.particles(x, y, ms, now, { n: 12, color: 0xff5a2a, size: 0.15, rise: 0.8, spread: 1, base: 0.1, additive: true });
  }

  /** Herausfordern: ein rotes Zornzeichen springt über dem Gegner auf und wippt. */
  provoke(x: number, y: number, ms: number, now: number, height = 1.4): void {
    this.angerTex ??= angerTexture();
    const mat = new THREE.SpriteMaterial({ map: this.angerTex, transparent: true, depthTest: false });
    const s = new THREE.Sprite(mat);
    s.renderOrder = 10;
    const h = this.world.heightAt(x, y);
    this.scene.add(s);
    this.list.push({
      obj: s,
      until: now + ms,
      ms,
      update: (t, k) => {
        // aufpoppen, dann im Takt pochen
        const pop = k < 0.12 ? 0.4 + (k / 0.12) * 0.8 : 1.2 - Math.min(0.2, (k - 0.12) * 2);
        const pulse = 1 + 0.1 * Math.sin(t / 70);
        const sc = 0.62 * pop * pulse;
        s.scale.set(sc, sc, 1);
        s.position.set(x + 0.18, h + height + 0.15 + Math.min(1, k * 6) * 0.15, y);
        mat.opacity = k > 0.8 ? (1 - k) / 0.2 : 1;
      },
    });
  }

  /** Standhaft: ein stählern-goldener Schein legt sich um die Figur, Funken steigen auf. */
  endure(x: number, y: number, ms: number, now: number): void {
    const h = this.world.heightAt(x, y);
    this.healTex ??= healTexture();
    const mat = new THREE.MeshBasicMaterial({ map: this.healTex, color: 0xffd27a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 2, 8, 1, true).translate(0, 1, 0), mat);
    col.position.set(x, h, y);
    this.scene.add(col);
    this.list.push({
      obj: col,
      until: now + ms,
      ms,
      update: (_t, k) => {
        // schnell zusammenziehen: von weit nach eng an die Figur
        const s = 1.6 - 0.75 * Math.min(1, k * 2.5);
        col.scale.set(s, 1, s);
        col.rotation.y = k * 1.2;
        mat.opacity = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
      },
    });
    this.particles(x, y, ms, now, { n: 28, color: 0xfff0b0, size: 0.1, rise: 2, spread: 0.7, base: 0.1, additive: true });
  }

  /**
   * Wuchtschlag: ein greller Hiebbogen fegt schräg über das Ziel, ein Aufprallstern blitzt auf,
   * und Erdbrocken spritzen.
   */
  smash(x: number, y: number, now: number, height = 0.7): void {
    const h = this.world.heightAt(x, y);
    this.slashTex ??= slashTexture();
    this.starTex ??= starTexture();
    const ms = 420;
    // Hiebbogen: schräg von oben, dreht beim Durchziehen ein Stück weiter
    const sm = new THREE.SpriteMaterial({ map: this.slashTex, transparent: true, depthTest: false, blending: THREE.AdditiveBlending });
    const slash = new THREE.Sprite(sm);
    slash.renderOrder = 11;
    slash.position.set(x, h + height, y);
    this.scene.add(slash);
    this.list.push({
      obj: slash,
      until: now + ms * 0.7,
      ms: ms * 0.7,
      update: (_t, k) => {
        const s = 1.1 + 0.9 * Math.min(1, k * 3);
        slash.scale.set(s, s, 1);
        sm.rotation = 0.9 - 1.5 * (1 - (1 - k) ** 3);
        sm.opacity = k < 0.25 ? 1 : 1 - (k - 0.25) / 0.75;
      },
    });
    // Aufprallstern
    const stm = new THREE.SpriteMaterial({ map: this.starTex, transparent: true, depthTest: false });
    const star = new THREE.Sprite(stm);
    star.renderOrder = 12;
    star.position.set(x, h + height * 0.9, y);
    this.scene.add(star);
    this.list.push({
      obj: star,
      until: now + 260,
      ms: 260,
      update: (_t, k) => {
        const s = k < 0.2 ? 0.3 + (k / 0.2) * 0.75 : 1.05 - (k - 0.2) * 0.5;
        star.scale.set(s, s, 1);
        stm.rotation = k * 0.5;
        stm.opacity = k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5;
      },
    });
    // Brocken und Funken
    this.particles(x, y, 520, now, { n: 14, color: 0x8a6a48, size: 0.1, rise: 0.5, spread: 0.9, base: 0.05 });
    this.particles(x, y, 380, now, { n: 16, color: 0xfff0b0, size: 0.08, rise: 0.9, spread: 0.7, base: height * 0.8, additive: true });
  }

  // ---------------------------------------------------------------- Zauber der Heiler: warmes Laternenlicht

  private add(obj: THREE.Object3D, ms: number, now: number, update: (t: number, k: number) => void, cast?: number): void {
    this.scene.add(obj);
    this.list.push({ obj, until: now + ms, ms, update, cast });
  }

  private lightMat(color: number, map?: THREE.Texture): THREE.MeshBasicMaterial {
    return new THREE.MeshBasicMaterial({ color, map: map ?? null, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  }

  /** Lichtsäule um eine Figur */
  private pillarOfLight(x: number, y: number, ms: number, now: number, color: number, r = 0.55, h = 2.2): void {
    this.healTex ??= healTexture();
    const mat = this.lightMat(color, this.healTex);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.2, r, h, 20, 1, true).translate(0, h / 2, 0), mat);
    col.position.set(x, this.world.heightAt(x, y), y);
    this.add(col, ms, now, (_t, k) => {
      const s = k < 0.2 ? 0.6 + k * 2 : 1;
      col.scale.set(s, 0.7 + Math.min(1, k * 3) * 0.3, s);
      mat.opacity = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8;
    });
  }

  /** Reif, der an einer Figur auf- oder abwärts gleitet */
  private hoop(at: () => { x: number; y: number }, ms: number, now: number, color: number, r: number, from: number, to: number, delay = 0): void {
    const mat = this.lightMat(color);
    mat.blending = THREE.NormalBlending;
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.03, 6, 36).rotateX(Math.PI / 2), mat);
    this.add(m, ms, now + delay, (_t, k) => {
      const p = at(), q = Math.max(0, k), e = 1 - (1 - q) ** 2;
      m.position.set(p.x, this.world.heightAt(p.x, p.y) + from + (to - from) * e, p.y);
      mat.opacity = k < 0 ? 0 : Math.sin(Math.min(1, q) * Math.PI) * 0.95;
    });
  }

  /** Zauberkreis am Boden, solange jemand zaubert */
  cast(id: number, at: () => { x: number; y: number } | null, ms: number, now: number): void {
    this.endCast(id);
    const g = new THREE.Group(), mat = this.lightMat(0xffc45a), rays: THREE.BufferGeometry[] = [];
    mat.blending = THREE.NormalBlending;
    g.add(new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 40).rotateX(-Math.PI / 2), mat), new THREE.Mesh(new THREE.RingGeometry(0.6, 0.64, 40).rotateX(-Math.PI / 2), mat));
    for (let i = 0; i < 8; i++) rays.push(new THREE.PlaneGeometry(0.05, 0.24).rotateX(-Math.PI / 2).translate(0, 0, 0.78).rotateY((i / 8) * Math.PI * 2));
    for (const r of rays) g.add(new THREE.Mesh(r, mat));
    const base = new THREE.Group();
    base.add(g);
    this.add(base, ms, now, (t, k) => {
      const p = at();
      if (p) this.lay(base, p.x, p.y);
      g.rotation.y = t * 0.0016;
      g.scale.setScalar(0.7 + 0.3 * Math.min(1, k * 3));
      mat.opacity = Math.min(1, k * 4) * 0.8;
    }, id);
  }

  endCast(id: number): void {
    for (const e of this.list) if (e.cast === id) e.until = 0;
  }

  /** Heilen: warmes Licht schließt sich um die Figur (zusätzlich zum grünen Schein jeder Heilung) */
  lanternHeal(x: number, y: number, now: number): void {
    this.pillarOfLight(x, y, 900, now, 0xffd890, 0.62, 2.4);
    for (let i = 0; i < 2; i++) this.hoop(() => ({ x, y }), 700, now, 0xffe6a8, 0.55, 0.1, 1.7, i * 140);
  }

  segen(x: number, y: number, ms: number, now: number, at = (): { x: number; y: number } => ({ x, y })): void {
    this.pillarOfLight(x, y, ms * 0.8, now, 0xffc860, 0.5, 2.6);
    for (let i = 0; i < 3; i++) this.hoop(at, ms * 0.7, now, i === 1 ? 0xff9ac0 : 0xffd870, 0.62 - i * 0.08, 2.5, 0.1, i * 180);
    this.particles(x, y, ms, now, { n: 30, color: 0xffe9a8, size: 0.11, rise: 1.4, spread: 0.8, base: 0.6, additive: true });
  }

  beschwingen(x: number, y: number, ms: number, now: number, at = (): { x: number; y: number } => ({ x, y })): void {
    for (let i = 0; i < 4; i++) this.hoop(at, 520, now, 0xe8fbd0, 0.42 + i * 0.07, 0.05, 1.9, i * 110);
    this.particles(x, y, ms, now, { n: 26, color: 0xf6ffe0, size: 0.13, rise: 2.4, spread: 0.6, base: 0.1, additive: true });
  }

  bleibeine(x: number, y: number, ms: number, now: number): void {
    const mat = new THREE.MeshBasicMaterial({ color: 0x4a3a66, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.RingGeometry(0.55, 1, 32).rotateX(-Math.PI / 2), mat);
    this.lay(m, x, y);
    this.add(m, ms, now, (_t, k) => {
      m.scale.setScalar(1.7 - 1.1 * Math.min(1, k * 2));
      mat.opacity = 0.75 * (1 - k);
    });
    for (let i = 0; i < 3; i++) this.hoop(() => ({ x, y }), 500, now, 0xa98cf0, 0.6, 1.2, 0.08, i * 130);
  }

  gebet(x: number, y: number, ms: number, now: number): void {
    this.ring(x, y, ms * 0.7, now, 0xffc060, 2.6);
    this.ring(x, y, ms * 0.7, now + 180, 0xe86a98, 2.2);
    this.particles(x, y, ms, now, { n: 34, color: 0xffd48a, size: 0.12, rise: 1.9, spread: 1.1, base: 0.1, additive: true });
  }

  laeutern(x: number, y: number, ms: number, now: number): void {
    this.pillarOfLight(x, y, ms * 0.8, now, 0x9fd8ff, 0.5, 2);
    this.hoop(() => ({ x, y }), 600, now, 0xd8f4ff, 0.6, 1.9, 0.05);
    this.particles(x, y, ms, now, { n: 24, color: 0xe4f7ff, size: 0.1, rise: 1.2, spread: 0.7, base: 0.2, additive: true });
  }

  /** Lichtstrahl: schießt von oben herab, blitzt auf und zerstiebt */
  strahl(x: number, y: number, ms: number, now: number, height = 0.7): void {
    const h = this.world.heightAt(x, y);
    for (const [r, color, a] of [[0.34, 0xffc050, 0.75], [0.13, 0xfffbe8, 1]] as const) {
      const mat = this.lightMat(color);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.75, 7, 14, 1, true).translate(0, 3.5, 0), mat);
      m.position.set(x, h, y);
      this.add(m, ms, now, (_t, k) => {
        const s = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
        m.scale.set(0.25 + s * 0.75, 1, 0.25 + s * 0.75);
        mat.opacity = a * s;
      });
    }
    this.ring(x, y, ms * 0.7, now, 0xffe09a, 1.4);
    this.particles(x, y, ms, now, { n: 26, color: 0xfff0b8, size: 0.1, rise: 1, spread: 1.1, base: height * 0.6, additive: true });
  }

  /** Laternenschein: ein Licht kreist um die Figur und wandert mit ihr */
  schein(ms: number, now: number, at: () => { x: number; y: number } | null): void {
    const g = new THREE.Group(), core = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true }));
    const shell = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture(), color: 0xffa040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    shell.scale.setScalar(1.3);
    const floorMat = this.lightMat(0xffb850), floor = new THREE.Mesh(new THREE.RingGeometry(2.4, 2.5, 48).rotateX(-Math.PI / 2), floorMat);
    floorMat.blending = THREE.NormalBlending;
    g.add(core, shell, floor);
    this.add(g, ms, now, (t, k) => {
      const p = at();
      g.visible = !!p;
      if (!p) return;
      const fade = Math.min(1, k * 20, (1 - k) * 12), a = t * 0.0042;
      g.position.set(p.x, this.world.heightAt(p.x, p.y), p.y);
      core.position.set(Math.cos(a) * 1.15, 1.1 + Math.sin(t * 0.004) * 0.15, Math.sin(a) * 1.15);
      shell.position.copy(core.position);
      core.material.opacity = fade;
      shell.material.opacity = 0.9 * fade;
      this.lay(floor, p.x, p.y, 1.8);
      floor.position.sub(g.position);
      floor.position.y += 0.12;
      floorMat.opacity = 0.28 * fade;
    });
  }

  /** Stille Luft: eine flache, schimmernde Kuppel über drei mal drei Feldern */
  stilleluft(x: number, y: number, ms: number, now: number): void {
    const g = new THREE.Group(), dome = this.lightMat(0x8fc8e8), edge = this.lightMat(0xd0f0ff);
    dome.side = THREE.FrontSide;
    edge.blending = THREE.NormalBlending;
    g.add(new THREE.Mesh(new THREE.SphereGeometry(1.75, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.85, 1), dome), new THREE.Mesh(new THREE.RingGeometry(1.68, 1.76, 48).rotateX(-Math.PI / 2).translate(0, 0.05, 0), edge));
    this.lay(g, x, y, 1.4);
    this.add(g, ms, now, (t, k) => {
      const f = Math.min(1, k * 25, (1 - k) * 15);
      dome.opacity = (0.16 + 0.04 * Math.sin(t * 0.003)) * f;
      edge.opacity = 0.75 * f;
    });
  }

  /** Lichttor: ein goldenes Oval mit wirbelndem Licht; man geht einfach hinein */
  lichttor(x: number, y: number, ms: number, now: number): void {
    const g = new THREE.Group(), stand = new THREE.Group(), face = new THREE.Quaternion();
    const rim = new THREE.MeshBasicMaterial({ color: 0xffd070, transparent: true }), fill = this.lightMat(0xe07a30), back = new THREE.MeshBasicMaterial({ color: 0x6a2440, transparent: true, depthWrite: false, side: THREE.DoubleSide }), floor = this.lightMat(0xffc060, softTexture());
    const oval = new THREE.CircleGeometry(0.7, 40).scale(1, 1.45, 1).translate(0, 1.12, 0);
    const glow = new THREE.Mesh(oval, fill), pool = new THREE.Mesh(new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2), floor);
    // das Oval dreht sich wie die Figuren zur Kamera (deren Lage liefert das vorige Bild)
    glow.onBeforeRender = (_r, _s, cam): void => void face.copy(cam.quaternion);
    glow.position.z = 0.02;
    stand.add(new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.06, 8, 40).scale(1, 1.45, 1).translate(0, 1.12, 0), rim), new THREE.Mesh(oval, back), glow);
    g.add(stand, pool);
    const arms: THREE.Mesh[] = [], armMat = this.lightMat(0xffe0a0);
    for (let i = 0; i < 3; i++) {
      const pts = Array.from({ length: 16 }, (_, j) => new THREE.Vector3(Math.cos(j * 0.28) * (0.08 + j * 0.036), Math.sin(j * 0.28) * (0.08 + j * 0.036), 0.04));
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.022, 5), armMat);
      arms.push(m);
      const hold = new THREE.Group();
      hold.scale.y = 1.45;
      hold.position.y = 1.12;
      hold.add(m);
      stand.add(hold);
    }
    g.position.set(x, this.world.heightAt(x, y), y);
    this.add(g, ms, now, (t, k) => {
      const f = Math.min(1, (k * ms) / 400, ((1 - k) * ms) / 700);
      stand.quaternion.copy(face);
      stand.scale.set(f, 0.3 + 0.7 * f, f);
      this.lay(pool, x, y);
      pool.position.sub(g.position);
      back.opacity = 0.75 * f;
      rim.opacity = f;
      fill.opacity = (0.5 + 0.1 * Math.sin(t * 0.004)) * f;
      armMat.opacity = 0.8 * f;
      floor.opacity = 0.7 * f;
      arms.forEach((m, i) => (m.rotation.z = -t * 0.0024 + (i / 3) * Math.PI * 2));
    });
  }

  sprung(x: number, y: number, ms: number, now: number): void {
    this.pillarOfLight(x, y, ms, now, 0xffe0a0, 0.5, 3.2);
    this.ring(x, y, ms * 0.8, now, 0xffd080, 1.5);
    this.particles(x, y, ms, now, { n: 26, color: 0xfff0c0, size: 0.11, rise: 2.6, spread: 0.5, base: 0.1, additive: true });
  }

  /** Alles weg (Kartenwechsel) */
  clear(): void {
    for (const e of this.list) e.until = 0;
    this.update(performance.now());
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
