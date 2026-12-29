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

/** Kleine gemalte Bilder für Zauber, je einmal erzeugt */
const painted = new Map<string, THREE.Texture>();
function paint(id: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  let t = painted.get(id);
  if (!t) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d')!);
    painted.set(id, (t = new THREE.CanvasTexture(c)));
    t.colorSpace = THREE.SRGBColorSpace;
  }
  return t;
}
/** Funkeln: vierzackiger Stern mit weichem Schein */
const glintTexture = (): THREE.Texture => paint('glint', 32, 32, (g) => {
  const px = g.createImageData(32, 32);
  for (let i = 0; i < 1024; i++) {
    const x = Math.abs((i % 32) - 15.5) / 15.5, y = Math.abs(Math.floor(i / 32) - 15.5) / 15.5, d = Math.hypot(x, y);
    const a = Math.max(0, 1 - d) * Math.min(1, 0.035 / (x * y + 0.02)) * 0.75 + Math.max(0, 1 - d * 3.2);
    px.data.set([255, 255, 255, Math.min(255, a * 255)], i * 4);
  }
  g.putImageData(px, 0, 0);
});
/** Lichtbahn: nach allen Seiten weich, unten am hellsten, ohne Kante am Boden */
const shaftTexture = (): THREE.Texture => paint('shaft', 32, 128, (g) => {
  const px = g.createImageData(32, 128);
  for (let i = 0; i < 4096; i++) {
    const x = ((i % 32) - 15.5) / 16, up = 1 - Math.floor(i / 32) / 127;
    const a = Math.exp(-x * x * 7) * (1 - Math.abs(x)) * Math.min(1, up / 0.22) * (1 - up) ** 1.1;
    px.data.set([255, 255, 255, Math.min(255, a * 300)], i * 4);
  }
  g.putImageData(px, 0, 0);
});
/** Feder: heller Bogen mit Kiel */
const featherTexture = (): THREE.Texture => paint('feather', 32, 32, (g) => {
  g.translate(16, 16);
  g.rotate(0.7);
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(0, -14);
  g.bezierCurveTo(8, -7, 6, 5, 0, 9);
  g.bezierCurveTo(-6, 4, -6, -7, 0, -14);
  g.fill();
  g.strokeStyle = '#b9cdb0';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(0, -10);
  g.lineTo(0, 14);
  g.moveTo(1, 2);
  g.lineTo(5, -2);
  g.stroke();
});
const dropTexture = (): THREE.Texture => paint('drop', 32, 32, (g) => {
  const r = g.createLinearGradient(0, 3, 0, 29);
  r.addColorStop(0, 'rgba(255,255,255,0.1)');
  r.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = r;
  g.beginPath();
  g.moveTo(16, 2);
  g.bezierCurveTo(18, 12, 23, 17, 22, 23);
  g.arc(16, 23, 6, 0, Math.PI);
  g.bezierCurveTo(9, 17, 14, 12, 16, 2);
  g.fill();
});
/** Windfaden: ein geschwungener, an den Enden auslaufender Strich */
const wispTexture = (): THREE.Texture => paint('wisp', 128, 32, (g) => {
  for (let i = 0; i < 120; i++) {
    const k = i / 119, x = 6 + k * 116, y = 16 + Math.sin(k * Math.PI * 1.4 - 0.5) * 8, w = Math.sin(k * Math.PI);
    g.fillStyle = `rgba(255,255,255,${(0.5 * w).toFixed(3)})`;
    g.beginPath();
    g.arc(x, y, 0.5 + 1.8 * w, 0, Math.PI * 2);
    g.fill();
  }
});

/** Lichttor: steht wie die Figuren zur Kamera; Tiefe, Strömung und lodernder Rand entstehen im Shader */
function gateMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true, // deckt innen ab und leuchtet außen nur auf
    uniforms: { time: { value: 0 }, tall: { value: 0 }, wide: { value: 0 } },
    vertexShader: `
      varying vec2 at;
      void main() {
        at = vec2(position.x, position.y - 1.28);
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mv.xy += position.xy;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float time, tall, wide;
      varying vec2 at;
      float hash(vec2 v) { return fract(sin(dot(v, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 v) {
        vec2 i = floor(v), f = fract(v);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float cloud(vec2 v) { return noise(v) * 0.55 + noise(v * 2.1 + 7.3) * 0.3 + noise(v * 4.3 + 3.1) * 0.15; }
      void main() {
        vec2 p = (floor(at * 46.86) + 0.5) / 46.86; // Pixelraster der Figuren
        // Mandelform: oben und unten spitz, der Rand züngelt nach oben
        float h = 1.22 * tall + 0.001, v = clamp(p.y / h, -1.0, 1.0);
        float half_ = (0.05 + 0.6 * wide) * pow(1.0 - v * v, 0.8) * tall;
        float lick = cloud(vec2(p.x * 2.6 + sign(p.x) * 4.0, p.y * 2.2 - time * 1.5)) - 0.5;
        float d = abs(p.x) - half_ - lick * 0.24 * (0.3 + 0.7 * wide);
        d = max(d, abs(p.y) - h);
        float inside = smoothstep(0.03, -0.05, d);
        // Sog: Licht strömt in Spiralen zur Mitte, je weiter innen, desto schneller
        vec2 q = p / vec2(0.62, 1.1);
        float r = length(q) + 0.02, turn = 2.2 * log(r) + time * 0.9;
        vec2 w = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * q / r;
        float flow = cloud(w * 1.7 + vec2(log(r) * 1.9 + time * 0.75, time * 0.12));
        float veil = smoothstep(0.42, 0.78, flow);
        vec3 deep = mix(vec3(0.03, 0.05, 0.24), vec3(0.10, 0.26, 0.68), flow);
        vec3 col = mix(deep, vec3(0.36, 0.76, 1.0), veil * 0.85);
        // in der Tiefe wartet helles Licht
        float core = exp(-r * r * 5.5) * (0.85 + 0.15 * sin(time * 2.3));
        col = mix(col, vec3(0.42, 0.78, 1.0), smoothstep(0.0, 0.6, core));
        col = mix(col, vec3(0.93, 0.98, 1.0), clamp(core * 1.15 + veil * core, 0.0, 1.0));
        // glühender Saum nach innen, weicher Schein nach außen
        col += vec3(0.30, 0.66, 1.0) * exp(-abs(d) * 13.0) * 0.8 + vec3(0.80, 0.95, 1.0) * exp(-abs(d) * 42.0) * 0.7;
        float edge = smoothstep(1.6, 0.9, abs(p.x)) * smoothstep(1.8, 1.25, p.y) * smoothstep(-1.28, -0.85, p.y);
        float halo = exp(-max(d, 0.0) * 5.0) * 0.42 * edge * tall;
        float fire = exp(-max(d, 0.0) * 17.0) * (0.55 + lick) * edge * tall;
        vec3 outer = vec3(0.20, 0.46, 1.0) * halo + vec3(0.50, 0.84, 1.0) * fire;
        gl_FragColor = vec4(mix(outer, min(col, 1.0), inside), inside * 0.96);
      }`,
  });
}

/** Punkte rechnen den Blickwinkel der Kamera (32°) nicht ein: so ist `size` eine Größe in Feldern */
const POINT_SCALE = 1 / Math.tan((16 * Math.PI) / 180);

/** Wege für Schwärme: aufsteigen und von außen zu den Händen sammeln */
const RISE = (r0: number, up: number): Swarm['path'] => (u, k, p) => {
  const a = u[0] * 6.28 + k * 0.9, r = r0 * (0.25 + 0.75 * u[1]);
  p.set(Math.cos(a) * r, 0.15 + u[2] * 0.5 + (1 - (1 - k) ** 1.5) * up * (0.6 + 0.4 * u[1]), Math.sin(a) * r * 0.8);
};
const GATHER = (r0: number): Swarm['path'] => (u, k, p) => {
  const a = u[0] * 6.28 + k * 1.8, r = r0 * (0.7 + 0.5 * u[1]) * (1 - k * k);
  p.set(Math.cos(a) * r, 0.85 + (u[2] * 1.7 - 0.7) * (1 - k * k), Math.sin(a) * r * 0.8 + 0.1);
};

type At = () => { x: number; y: number };
/** Ein Schwarm kleiner Bilder; `path` legt den Weg eines Teilchens über seine Lebenszeit k fest (u: drei feste Zufallszahlen) */
interface Swarm {
  n: number;
  colors: number[];
  size: number;
  tex: THREE.Texture;
  /** 0–1: wie stark die Teilchen zeitversetzt starten */
  stagger?: number;
  solid?: boolean;
  alpha?: number;
  path: (u: number[], k: number, p: THREE.Vector3) => void;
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
  private readonly up = new THREE.Vector3(0, 1, 0);
  private silkTex: THREE.Texture | null = null;
  private angerTex: THREE.Texture | null = null;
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
    this.billow(x, y, ms, now, 0xf2fafc, 2.6);
    this.particles(x, y, ms, now, { n: 30, color: 0xf4fbfc, size: 0.14, rise: 2.2, spread: 2.4, base: 0.3, additive: false });
  }

  /** Kreischen: der Schall reißt Windfäden mit sich. */
  scream(x: number, y: number, ms: number, now: number): void {
    // Schall: helle Windfäden schießen in alle Richtungen davon
    this.threads(x, y, ms, now, 0xd8c8f0, 4.5, 16);
  }

  /** Sturmbö der Adler: Windfäden, Schwaden und helle Federn, die davonwirbeln */
  gust(x: number, y: number, ms: number, now: number): void {
    this.threads(x, y, 1250, now, 0xeaf6ff, 5, 20);
    this.billow(x, y, 1300, now, 0xdfe9ee, 4);
    this.particles(x, y, Math.min(ms, 2200), now, { n: 30, color: 0xe8f2fa, size: 0.14, rise: 1.6, spread: 4.5, base: 0.4, additive: false });
  }

  /** Wolfsgeheul: Staub und Windfäden, die weit hinausfegen */
  howl(x: number, y: number, ms: number, now: number): void {
    this.threads(x, y, 1450, now, 0xf2e2b8, 6.5, 22);
    this.billow(x, y, 1450, now, 0xd9c49a, 5);
    this.particles(x, y, ms, now, { n: 22, color: 0xe8d4a0, size: 0.12, rise: 0.9, spread: 5, base: 0.1, additive: false });
  }

  /** Lockduft der Ameisenkönigin: goldrosa Schwaden */
  scent(x: number, y: number, ms: number, now: number): void {
    this.billow(x, y, 1800, now, 0xffb0d0, 4.5);
    this.particles(x, y, Math.min(ms, 3200), now, { n: 46, color: 0xff9ac0, size: 0.17, rise: 1.4, spread: 5, base: 0.3, additive: true });
  }

  /** Grelles Licht der Moorlaterne: ein Blitz in Körperhöhe, Lichtbahnen und Funken, die davonstieben */
  glare(x: number, y: number, ms: number, now: number): void {
    const at = (): { x: number; y: number } => ({ x, y });
    this.bloom(at, ms * 0.6, now, 0xfff0a8, 6, 1.1);
    this.shafts(at, ms * 0.7, now, 0xffe890, { n: 6, h: 2.6, w: 0.6 });
    this.particles(x, y, ms, now, { n: 34, color: 0xfff2b0, size: 0.12, rise: 1.4, spread: 3.2, base: 0.6, additive: true });
  }

  /** Schlammbatzen platzt an einer Figur auf */
  mud(x: number, y: number, now: number): void {
    this.billow(x, y, 700, now, 0x4c3f2c, 1.3);
    this.swarm(() => ({ x, y }), 800, now, { n: 26, colors: [0x4a3b28, 0x6a563a, 0x352a1c], size: 0.24, tex: softTexture(), solid: true, path: (u, k, p) => {
      const a = u[0] * Math.PI * 2, r = 0.2 + u[1] * 0.9 * k;
      p.set(Math.cos(a) * r, 0.9 + u[2] * 0.9 * k * 2 - 2.6 * k * k, Math.sin(a) * r);
    } });
  }

  /** Der Schlammschlucker holt Luft: goldgrünes Glimmen am Kehlsack, Blasen und Halme fliegen auf ihn zu */
  puff(x: number, y: number, ms: number, now: number): void {
    const at = (): { x: number; y: number } => ({ x, y });
    this.bloom(at, ms * 1.25, now, 0xd8e860, 5.5, 1);
    this.swarm(at, ms, now, { n: 44, colors: [0xe8f08a, 0xa8c85a, 0xfff6c0], size: 0.24, tex: glintTexture(), stagger: 0.5, path: GATHER(3.4) });
  }

  /** Bauchklatscher: Schlamm und Wasser spritzen hoch, Schwaden wehen nach außen */
  slam(x: number, y: number, ms: number, now: number): void {
    this.billow(x, y, ms * 1.2, now, 0x6b5a3e, 3.6, 1.9);
    this.swarm(() => ({ x, y }), ms, now, { n: 80, colors: [0x4a3b28, 0x6a563a, 0x7d8a86], size: 0.3, tex: softTexture(), solid: true, path: (u, k, p) => {
      const a = u[0] * Math.PI * 2, r = 0.8 + u[1] * 3 * k;
      p.set(Math.cos(a) * r, 0.2 + (1.4 + u[2] * 2.6) * k * 1.8 - (3 + u[2] * 3) * k * k, Math.sin(a) * r);
    } });
  }

  /** Klapperschlucht: Windfäden ziehen auf, gleich kommt der Flügelschlag; Federn und Staub werden angesaugt */
  galewarn(x: number, y: number, ms: number, now: number): void {
    this.threads(x, y, ms, now, 0xfff8ea, 6.5, 12);
    this.swarm(() => ({ x, y }), ms, now, { n: 40, colors: [0xd8c0a0, 0xf4ead6, 0x8fc8c4], size: 0.2, tex: softTexture(), solid: true, stagger: 0.5, path: GATHER(5.5) });
  }

  /** Flügelschlag der Harpyie: Windfäden, Sandschwaden und Federn fegen weit hinaus */
  gale(x: number, y: number, ms: number, now: number): void {
    this.threads(x, y, ms * 1.1, now, 0xfffaf0, 9, 34);
    this.billow(x, y, ms * 1.3, now, 0xe2c6a2, 7, 1.9);
    this.particles(x, y, ms * 1.4, now, { n: 34, color: 0xb8603c, size: 0.16, rise: 1.8, spread: 7.5, base: 0.5, additive: false });
  }

  /** Schwanzfeger: Sand und Steinchen spritzen ringsum weg */
  sweep(x: number, y: number, ms: number, now: number): void {
    this.billow(x, y, ms * 1.7, now, 0xcfa27a, 2.1, 1.2);
    this.threads(x, y, ms * 1.2, now, 0xfff0d8, 2.4, 9);
    this.particles(x, y, ms * 1.6, now, { n: 24, color: 0x8a5a3c, size: 0.11, rise: 0.8, spread: 2.2, base: 0.1, additive: false });
  }

  /** Knochen purzeln durcheinander oder fügen sich wieder zusammen */
  bones(x: number, y: number, ms: number, now: number): void {
    this.billow(x, y, ms * 1.3, now, 0xdccbb0, 1.4, 1);
    this.swarm(() => ({ x, y }), ms, now, { n: 26, colors: [0xf6eed8, 0xe0d2b0, 0xbfae8c], size: 0.19, tex: softTexture(), solid: true, path: (u, k, p) => {
      const a = u[0] * Math.PI * 2, r = 0.15 + u[1] * 1.1 * k;
      p.set(Math.cos(a) * r, 0.5 + (1 + u[2] * 1.6) * k * 1.6 - 3.6 * k * k, Math.sin(a) * r);
    } });
  }

  /** Aufwind (Harpyienherz): türkise Lichtbahnen und Federn steigen auf, Windfäden schießen davon */
  updraft(x: number, y: number, ms: number, now: number): void {
    const at = (): { x: number; y: number } => ({ x, y });
    this.shafts(at, ms, now, 0xa8ece4, { n: 5, h: 2.6, w: 0.5 });
    this.threads(x, y, ms, now, 0xeafffb, 4, 14);
    this.swarm(at, ms * 1.2, now, { n: 26, colors: [0xe8fffa, 0x7fd0c8, 0xc87a50], size: 0.24, tex: glintTexture(), stagger: 0.3, path: RISE(0.8, 2.6) });
  }

  /** Jemand wird von der Kante geweht oder schlägt unten auf */
  fall(x: number, y: number, ms: number, now: number): void {
    this.threads(x, y, ms, now, 0xfff8ea, 3, 10);
    this.billow(x, y, ms * 1.4, now, 0xdcbc9c, 2.2, 1.4);
  }

  /** Irrlicht erlischt oder flammt wieder auf: blaue Funken stieben hoch */
  wispout(x: number, y: number, ms: number, now: number): void {
    const at = (): { x: number; y: number } => ({ x, y });
    this.bloom(at, ms * 0.7, now, 0x7cc4ff, 2.6, 0.8);
    this.swarm(at, ms, now, { n: 30, colors: [0x9fdcff, 0xe4f8ff, 0x4f9cf0], size: 0.26, tex: glintTexture(), stagger: 0.3, path: RISE(0.7, 1.9) });
  }

  /** Zunge: schnellt zum Ziel und zieht sich mit ihm wieder zurück */
  tongue(from: { x: number; y: number }, to: () => { x: number; y: number }, now: number, height: number): void {
    const mat = new THREE.MeshLambertMaterial({ color: 0xe8788a, emissive: 0x6a2030 }), g = new THREE.Group();
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1, 7).rotateX(Math.PI / 2), mat), tip = new THREE.Mesh(new THREE.SphereGeometry(0.17, 9, 7), mat);
    g.add(rope, tip);
    const a = new THREE.Vector3(from.x, this.world.heightAt(from.x, from.y) + height, from.y), b = new THREE.Vector3(), first = { ...to() };
    this.add(g, 460, now, (_t, k) => {
      // erst hinaus zur alten Stelle, dann mit der Figur zurück
      const c = k < 0.3 ? first : to(), out = k < 0.3 ? k / 0.3 : k > 0.8 ? Math.max(0, (1 - k) / 0.2) : 1;
      b.set(c.x, this.world.heightAt(c.x, c.y) + 0.75, c.y).lerp(a, 1 - out);
      rope.position.copy(a).lerp(b, 0.5);
      rope.scale.set(1, 1, Math.max(0.01, a.distanceTo(b)));
      rope.lookAt(b);
      tip.position.copy(b);
    });
  }

  /** Verbrennung: Glutfunken steigen von der Figur auf */
  burn(x: number, y: number, ms: number, now: number): void {
    this.particles(x, y, ms, now, { n: 16, color: 0xff9030, size: 0.13, rise: 1.5, spread: 0.7, base: 0.3, additive: true });
  }

  glow(x: number, y: number, ms: number, now: number): void {
    this.bloom(() => ({ x, y }), ms, now, 0x9fdcff, 3.4, 0.7);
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
  missile(from: { x: number; y: number }, to: { x: number; y: number }, ms: number, now: number, height = 0.6, kind: 'acorn' | 'acid' | 'bone' = 'acorn'): void {
    const acid = kind === 'acid';
    const geo = kind === 'bone' ? new THREE.CapsuleGeometry(0.055, 0.24, 3, 6) : new THREE.SphereGeometry(acid ? 0.13 : 0.09, 8, 6).scale(1, 1.25, 1);
    const mat = kind === 'bone' ? new THREE.MeshLambertMaterial({ color: 0xf3ead2, emissive: 0x4a4438 }) : acid ? new THREE.MeshLambertMaterial({ color: 0xb8e63a, emissive: 0x5f8a10 }) : new THREE.MeshLambertMaterial({ color: 0x9a5a22 });
    const m = new THREE.Mesh(geo, mat);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x5a4026 }));
    cap.position.y = 0.04;
    if (acid) {
      // ein paar Tropfen hinterher
      for (const [dx, r] of [[-0.2, 0.07], [-0.34, 0.045]]) m.add(new THREE.Mesh(new THREE.SphereGeometry(r, 6, 5).translate(dx, 0.04, 0), mat));
    } else if (kind === 'bone') {
      // Gelenkköpfe an beiden Enden
      for (const [dx, dy] of [[-0.05, 0.16], [0.05, 0.16], [-0.05, -0.16], [0.05, -0.16]]) m.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5).translate(dx, dy, 0), mat));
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

  /** Schwaden, die vom Boden aus unregelmäßig nach außen wehen und verfliegen (bewusst keine Ringe) */
  private billow(x: number, y: number, ms: number, now: number, color: number, radius: number, size = 1.5): void {
    this.puffTex ??= puffTexture();
    this.swarm(() => ({ x, y }), ms, now, { n: Math.round(12 + radius * 5), colors: [color], size, tex: this.puffTex, stagger: 0.35, solid: true, alpha: 0.26, path: (u, k, p) => {
      const a = u[0] * Math.PI * 2, r = 0.3 + (radius - 0.3) * (0.35 + 0.65 * u[1]) * (1 - (1 - k) ** 2);
      p.set(Math.cos(a) * r, 0.65 + u[2] * 0.4 + k * 0.35, Math.sin(a) * r);
    } });
  }

  /**
   * Heilung: ein kurzer, hellgrüner Lichtschein um die Figur – eine weiche Lichtsäule mit ein paar
   * Funken, die nach oben steigen.
   */
  heal(x: number, y: number, now: number, ms = 750): void {
    const at = (): { x: number; y: number } => ({ x, y });
    this.shafts(at, ms, now, 0x9dffa8, { n: 4, h: 2.1, w: 0.55 });
    this.swarm(at, ms * 1.2, now, { n: 16, colors: [0xd8ffd8, 0x8ff0a0], size: 0.24, tex: glintTexture(), stagger: 0.4, path: RISE(0.55, 1.7) });
  }

  /**
   * Flammenstoß: ein Feuerkranz schießt vom Schwertkämpfer über die 3 × 3 Felder nach außen,
   * Funken stieben hoch, danach glimmt der Boden kurz nach.
   */
  flame(x: number, y: number, ms: number, now: number): void {
    const h = this.world.heightAt(x, y);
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
    const at = (): { x: number; y: number } => ({ x, y });
    this.shafts(at, ms, now, 0xffd27a, { n: 5, h: 2, w: 0.5 });
    // Funken fliegen von weit her an die Figur heran
    this.swarm(at, ms * 0.7, now, { n: 26, colors: [0xfff0b0, 0xffc860], size: 0.24, tex: glintTexture(), stagger: 0.35, path: GATHER(1.5) });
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

  private swarm(at: At, ms: number, now: number, o: Swarm, cast?: number): void {
    const pos = new Float32Array(o.n * 3), col = new Float32Array(o.n * 4), p = new THREE.Vector3(), stagger = o.stagger ?? 0;
    const seeds = Array.from({ length: o.n }, () => [Math.random(), Math.random(), Math.random(), Math.random()]);
    seeds.forEach((_, i) => col.set(new THREE.Color(o.colors[i % o.colors.length]).toArray(), i * 4));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: o.tex, size: o.size * POINT_SCALE, vertexColors: true, transparent: true, depthWrite: false, blending: o.solid ? THREE.NormalBlending : THREE.AdditiveBlending }));
    pts.frustumCulled = false;
    this.add(pts, ms, now, (_t, k) => {
      const c = at();
      const h = this.world.heightAt(c.x, c.y);
      seeds.forEach((u, i) => {
        const q = Math.max(0, Math.min(1, (k - u[3] * stagger) / (1 - stagger)));
        o.path(u, q, p);
        pos.set([c.x + p.x + this.up.x * p.y, h + this.up.y * p.y, c.y + p.z + this.up.z * p.y], i * 3);
        col[i * 4 + 3] = Math.min(1, q * 6, (1 - q) * 2.2) * (o.alpha ?? 1);
      });
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    }, cast);
  }

  /** Lichtbahnen: weiche, flackernde Strahlen dicht um eine Figur; mit `fall` senken sie sich von oben herab */
  private shafts(at: At, ms: number, now: number, color: number, o: { n: number; h: number; w: number; fall?: boolean }): void {
    const g = new THREE.Group(), list = Array.from({ length: o.n }, (_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: shaftTexture(), color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.center.set(0.5, 0);
      g.add(s);
      return { s, dx: ((i + 0.5) / o.n - 0.5) * 0.95, dz: ((i * 0.618) % 1) * 0.5 - 0.2, len: 0.7 + ((i * 0.382 + 0.3) % 1) * 0.45, ph: i * 1.9 };
    });
    this.add(g, ms, now, (t, k) => {
      const c = at(), up = Math.min(1, Math.max(0, k) * 4), e = 1 - (1 - up) ** 2;
      g.position.set(c.x, this.world.heightAt(c.x, c.y), c.y);
      for (const b of list) {
        b.s.position.set(b.dx, 0.04, b.dz).addScaledVector(this.up, o.fall ? (1 - e) * 1.6 : 0);
        b.s.scale.set(o.w * (0.8 + 0.2 * Math.sin(t * 0.006 + b.ph)), o.h * b.len * (0.5 + 0.5 * e), 1);
        b.s.material.opacity = up * Math.min(1, (1 - k) * 1.7) * (0.6 + 0.3 * Math.sin(t * 0.011 + b.ph));
      }
    });
  }

  /** Weiches Aufleuchten in Körperhöhe */
  private bloom(at: At, ms: number, now: number, color: number, size: number, height = 0.8): void {
    const mat = new THREE.SpriteMaterial({ map: softTexture(), color, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }), s = new THREE.Sprite(mat);
    s.renderOrder = -1; // vor dem Gelände, hinter den Figuren
    this.add(s, ms, now, (_t, k) => {
      const c = at();
      s.position.set(c.x, this.world.heightAt(c.x, c.y), c.y).addScaledVector(this.up, height);
      s.scale.setScalar(size * (0.6 + 0.4 * Math.min(1, k * 4)));
      mat.opacity = k < 0.15 ? k / 0.15 : (1 - (k - 0.15) / 0.85) ** 1.5;
    });
  }

  /** Windfäden: geschwungene Striche schießen unregelmäßig nach außen */
  private threads(x: number, y: number, ms: number, now: number, color: number, radius: number, n: number): void {
    const g = new THREE.Group(), h = this.world.heightAt(x, y);
    const list = Array.from({ length: n }, (_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: wispTexture(), color, transparent: true, opacity: 0, depthWrite: false }));
      g.add(s);
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      // (im Bild liegt die Tiefe gestaucht: Striche zeigen ungefähr in Flugrichtung)
      s.material.rotation = Math.atan2(-Math.sin(a) * 0.8, Math.cos(a));
      return { s, a, late: Math.random() * 0.45, far: 0.6 + Math.random() * 0.4, up: 0.4 + Math.random() * 0.9 };
    });
    this.add(g, ms, now, (_t, k) => {
      for (const b of list) {
        const q = Math.max(0, Math.min(1, (k - b.late) / (1 - b.late))), r = 0.5 + (radius - 0.5) * b.far * (1 - (1 - q) ** 2);
        b.s.position.set(x + Math.cos(b.a) * r, h + b.up, y + Math.sin(b.a) * r);
        b.s.scale.set(0.8 + q * 1.1, 0.3, 1);
        b.s.material.opacity = 0.85 * Math.min(1, q * 8) * (1 - q);
      }
    });
  }

  /** Beim Zaubern sammeln sich Funken aus der Umgebung in den Händen, dort wächst ein Licht */
  cast(id: number, at: () => { x: number; y: number } | null, ms: number, now: number): void {
    this.endCast(id);
    let last = at() ?? { x: 0, y: 0 };
    const here = (): { x: number; y: number } => (last = at() ?? last);
    this.swarm(here, ms, now, { n: Math.round(14 + ms / 50), colors: [0xffc45a, 0xfff0c0, 0xff9a50], size: 0.26, tex: glintTexture(), stagger: 0.7, path: GATHER(1.25) }, id);
    const mat = new THREE.SpriteMaterial({ map: softTexture(), color: 0xffb850, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }), s = new THREE.Sprite(mat);
    s.renderOrder = -1; // vor dem Gelände, hinter den Figuren
    this.add(s, ms, now, (t, k) => {
      const c = here();
      s.position.set(c.x, this.world.heightAt(c.x, c.y), c.y).addScaledVector(this.up, 0.85);
      s.scale.setScalar(0.35 + 0.85 * k + 0.05 * Math.sin(t * 0.02));
      mat.opacity = Math.min(1, k * 5) * 0.8;
    }, id);
  }

  endCast(id: number): void {
    for (const e of this.list) if (e.cast === id) e.until = 0;
  }

  /** Heilen: warmes Licht hüllt die Figur ein (zusätzlich zum grünen Schein jeder Heilung) */
  lanternHeal(x: number, y: number, now: number): void {
    const at = (): { x: number; y: number } => ({ x, y });
    this.bloom(at, 700, now, 0xffc870, 2.3);
    this.shafts(at, 950, now, 0xffd890, { n: 3, h: 2.6, w: 0.7 });
    this.swarm(at, 1200, now, { n: 14, colors: [0xffe6a8, 0xffc060], size: 0.34, tex: glintTexture(), stagger: 0.45, path: RISE(0.6, 2) });
  }

  /** Segen: goldenes Licht senkt sich herab, Sternenstaub rieselt über die Figur */
  segen(x: number, y: number, ms: number, now: number, at: At = () => ({ x, y })): void {
    this.shafts(at, ms, now, 0xffc860, { n: 5, h: 3.4, w: 0.6, fall: true });
    this.swarm(at, ms * 1.15, now, { n: 34, colors: [0xffe9a8, 0xffc850, 0xffa8c8], size: 0.3, tex: glintTexture(), stagger: 0.5, path: (u, k, p) => {
      const a = u[0] * 6.28 + k * 1.2, r = 0.15 + u[1] * 0.6;
      p.set(Math.cos(a) * r, 2.6 - k * (1.6 + u[2] * 0.9), Math.sin(a) * r);
    } });
    this.bloom(at, ms * 0.7, now + ms * 0.25, 0xffd070, 1.9, 1);
  }

  /** Beschwingen: Federn wirbeln an der Figur hoch, dazu ein Luftzug */
  beschwingen(x: number, y: number, ms: number, now: number, at: At = () => ({ x, y })): void {
    this.swarm(at, ms * 1.25, now, { n: 13, colors: [0xffffff, 0xeaf7d8], size: 0.36, tex: featherTexture(), stagger: 0.4, solid: true, path: (u, k, p) => {
      const a = u[0] * 6.28 + k * 5, r = 0.4 + u[1] * 0.35 + Math.sin(k * 9 + u[2] * 6) * 0.08;
      p.set(Math.cos(a) * r, 0.15 + (1 - (1 - k) ** 1.6) * (1.6 + u[2] * 0.9), Math.sin(a) * r * 0.8);
    } });
    this.shafts(at, ms * 0.7, now, 0xd8f8c0, { n: 4, h: 2.4, w: 0.3 });
    this.swarm(at, ms, now, { n: 16, colors: [0xf6ffe0], size: 0.2, tex: glintTexture(), stagger: 0.5, path: RISE(0.6, 2.4) });
  }

  /** Bleierne Beine: dunkle Schwaden sacken an der Figur herab und bleiben an den Füßen hängen */
  bleibeine(x: number, y: number, ms: number, now: number): void {
    this.puffTex ??= puffTexture();
    const at = (): { x: number; y: number } => ({ x, y });
    this.swarm(at, ms * 1.3, now, { n: 20, colors: [0x4a3a66, 0x33284c, 0x6a4f94], size: 0.7, tex: this.puffTex, stagger: 0.25, solid: true, alpha: 0.75, path: (u, k, p) => {
      const a = u[0] * 6.28, f = Math.min(1, k * 2.4) ** 2, r = u[1] * 0.42;
      p.set(Math.cos(a) * r, 1.3 + u[2] * 0.5 - f * (1.1 + u[2] * 0.2), Math.sin(a) * r * 0.7 + 0.1);
    } });
    this.swarm(at, ms, now, { n: 14, colors: [0xb79cff, 0x8a6ae0], size: 0.22, tex: dropTexture(), stagger: 0.4, path: (u, k, p) => {
      const a = u[0] * 6.28, r = 0.2 + u[1] * 0.45;
      p.set(Math.cos(a) * r, 1.7 - k * k * 1.6, Math.sin(a) * r);
    } });
  }

  /** Gemeinsames Gebet: viele kleine Kerzenlichter steigen auf */
  gebet(x: number, y: number, ms: number, now: number): void {
    const at = (): { x: number; y: number } => ({ x, y });
    this.bloom(at, ms, now, 0xff9a60, 2.6, 0.9);
    this.swarm(at, ms * 1.3, now, { n: 18, colors: [0xffc060, 0xff9a50, 0xffb0c8], size: 0.42, tex: softTexture(), stagger: 0.45, path: RISE(0.95, 1.9) });
    this.swarm(at, ms * 1.2, now, { n: 18, colors: [0xfff0c0], size: 0.24, tex: glintTexture(), stagger: 0.5, path: RISE(0.9, 2.3) });
  }

  /** Läutern: klares Wasser perlt herab und zerstäubt in Funkeln */
  laeutern(x: number, y: number, ms: number, now: number): void {
    const at = (): { x: number; y: number } => ({ x, y });
    this.swarm(at, ms * 0.9, now, { n: 26, colors: [0xbfe8ff, 0x86ccff, 0xffffff], size: 0.3, tex: dropTexture(), stagger: 0.55, path: (u, k, p) => {
      const a = u[0] * 6.28, r = 0.08 + u[1] * 0.5;
      p.set(Math.cos(a) * r, 2.3 - k * k * 2.1, Math.sin(a) * r);
    } });
    this.bloom(at, ms * 0.8, now + ms * 0.2, 0x8fd4ff, 1.9);
    this.swarm(at, ms * 0.9, now + ms * 0.3, { n: 18, colors: [0xe4f7ff], size: 0.28, tex: glintTexture(), stagger: 0.4, path: RISE(0.7, 1.3) });
  }

  /** Lichtstrahl: schießt von oben herab, blitzt auf und zerstiebt */
  strahl(x: number, y: number, ms: number, now: number, height = 0.7): void {
    const h = this.world.heightAt(x, y), at = (): { x: number; y: number } => ({ x, y });
    for (const [r, color, a] of [[0.34, 0xffc050, 0.75], [0.13, 0xfffbe8, 1]] as const) {
      const mat = this.lightMat(color);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.75, 7, 14, 1, true).translate(0, 3.5, 0), mat);
      m.position.set(x, h, y);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.up);
      this.add(m, ms, now, (_t, k) => {
        const s = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
        m.scale.set(0.25 + s * 0.75, 1, 0.25 + s * 0.75);
        mat.opacity = a * s;
      });
    }
    this.bloom(at, ms * 0.9, now, 0xffd070, 2.6, height * 0.6);
    // Splitter aus Licht spritzen vom Einschlag weg
    this.swarm(at, ms, now, { n: 26, colors: [0xfff6d0, 0xffd070], size: 0.34, tex: glintTexture(), stagger: 0.15, path: (u, k, p) => {
      const a = u[0] * 6.28, r = (0.3 + u[1] * 1.1) * (1 - (1 - k) ** 3);
      p.set(Math.cos(a) * r, height * 0.5 + u[2] * 2 * k - 1.9 * k * k, Math.sin(a) * r);
    } });
  }

  /** Laternenschein: ein Licht kreist um die Figur, wandert mit ihr und zieht Funken nach */
  schein(ms: number, now: number, at: () => { x: number; y: number } | null): void {
    const g = new THREE.Group(), core = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true }));
    const glow = (scale: number): THREE.Sprite => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture(), color: 0xffa040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.scale.setScalar(scale);
      g.add(s);
      return s;
    };
    const shell = glow(1.5), tail = Array.from({ length: 9 }, (_, i) => glow(0.62 - i * 0.055));
    g.add(core);
    this.add(g, ms, now, (t, k) => {
      const p = at();
      g.visible = !!p;
      if (!p) return;
      const fade = Math.min(1, k * 20, (1 - k) * 12);
      const put = (o: THREE.Object3D, when: number): void => void o.position.set(Math.cos(when * 0.0042) * 1.05, 0, Math.sin(when * 0.0042) * 0.8).addScaledVector(this.up, 1 + Math.sin(when * 0.004) * 0.15);
      g.position.set(p.x, this.world.heightAt(p.x, p.y), p.y);
      put(core, t);
      put(shell, t);
      core.material.opacity = fade;
      shell.material.opacity = 0.9 * fade;
      tail.forEach((s, i) => {
        put(s, t - (i + 1) * 34);
        s.material.opacity = 0.6 * fade * (1 - i / 9);
      });
    });
  }

  /** Stille Luft: Windfäden treiben träge um die Figur, Staub hängt reglos in der Luft */
  stilleluft(x: number, y: number, ms: number, now: number): void {
    const g = new THREE.Group(), h = this.world.heightAt(x, y);
    const list = Array.from({ length: 16 }, (_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: wispTexture(), color: i % 3 ? 0xe4f6ff : 0xa8dcf4, transparent: true, opacity: 0, depthWrite: false }));
      g.add(s);
      const up = 0.25 + ((i * 0.618) % 1) * 1.5;
      return { s, up, r: 1.5 * Math.sqrt(Math.max(0.1, 1 - (up / 2) ** 2)), a: i * 2.4, v: 0.0004 + (i % 4) * 0.00012 };
    });
    this.add(g, ms, now, (t, k) => {
      const f = Math.min(1, k * 25, (1 - k) * 15);
      for (const b of list) {
        const a = b.a + t * b.v;
        b.s.position.set(x + Math.cos(a) * b.r, h + b.up + Math.sin(t * 0.0012 + b.a) * 0.06, y + Math.sin(a) * b.r);
        b.s.material.rotation = Math.sin(a) > 0 ? -0.35 * Math.cos(a) : 0.35 * Math.cos(a);
        b.s.scale.set(1.15 * (0.45 + 0.55 * Math.abs(Math.sin(a))), 0.34, 1);
        b.s.material.opacity = f * (0.55 + 0.3 * Math.sin(t * 0.0017 + b.a));
      }
    });
    this.swarm(() => ({ x, y }), ms, now, { n: 26, colors: [0xffffff, 0xc4ecff], size: 0.16, tex: glintTexture(), path: (u, k, p) => {
      const a = u[0] * 6.28 + k * 0.4, r = 0.4 + u[1];
      p.set(Math.cos(a) * r, 0.2 + u[2] * 1.5, Math.sin(a) * r);
    } });
  }

  /** Lichttor: ein lodernder Riss aus Licht; er springt als Spalt auf, weitet sich und zieht Funken hinein */
  lichttor(x: number, y: number, ms: number, now: number): void {
    const mat = gateMaterial(), m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.6).translate(0, 1.28, 0), mat);
    m.position.set(x, this.world.heightAt(x, y), y);
    this.add(m, ms, now, (t, k) => {
      const age = k * ms, left = (1 - k) * ms, ease = (q: number): number => 1 - (1 - Math.max(0, Math.min(1, q))) ** 3;
      // erst schießt der Spalt in die Höhe, dann öffnet er sich; am Ende umgekehrt
      mat.uniforms.tall.value = Math.min(ease(age / 260), ease(left / 260));
      mat.uniforms.wide.value = Math.min(ease((age - 180) / 520), ease((left - 160) / 420));
      mat.uniforms.time.value = (t % 600_000) / 1000;
    });
    this.bloom(() => ({ x, y }), 700, now, 0x6ab4ff, 3.4, 1.2);
    this.swarm(() => ({ x, y }), ms, now, { n: Math.round(ms / 110), colors: [0x8fd0ff, 0x5a9cff, 0xeaf8ff], size: 0.24, tex: glintTexture(), stagger: Math.max(0.2, 1 - 1300 / ms), path: (u, k, p) => {
      // in enger werdendem Bogen in die Mitte des Tors
      const a = u[0] * 6.28 + k * k * 3, r = (1.1 + u[1] * 0.6) * (1 - k ** 1.6);
      p.set(Math.cos(a) * r, 1.2 + Math.sin(a) * r * 0.9, 0.15);
    } });
  }

  /** Sprung: die Figur löst sich in aufsteigendes Licht auf */
  sprung(x: number, y: number, ms: number, now: number): void {
    const at = (): { x: number; y: number } => ({ x, y });
    this.shafts(at, ms, now, 0xffe0a0, { n: 5, h: 4, w: 0.55 });
    this.bloom(at, ms * 0.7, now, 0xffd080, 2.4);
    this.swarm(at, ms * 1.3, now, { n: 30, colors: [0xfff0c0, 0xffc860], size: 0.3, tex: glintTexture(), stagger: 0.35, path: (u, k, p) => {
      const a = u[0] * 6.28 + k * 2, r = (0.1 + u[1] * 0.5) * (1 - k * 0.5);
      p.set(Math.cos(a) * r, 0.1 + u[2] * 0.6 + k * k * 3.4, Math.sin(a) * r);
    } });
  }

  /** Alles weg (Kartenwechsel) */
  clear(): void {
    for (const e of this.list) e.until = 0;
    this.update(performance.now());
  }

  /** `up`: Bildoben der Kamera; Zauber richten sich wie die Figuren danach aus */
  update(now: number, up?: THREE.Vector3): void {
    if (up) this.up.copy(up);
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
