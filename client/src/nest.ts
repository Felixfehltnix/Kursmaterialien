// Ameisenhölle: Gänge und Kammern in Erde und Sandstein. Die Wände sind ein einziges, unregelmäßiges
// Relief, das aus der Karte entsteht: Am Rand der Gänge steigt es steil an und zeigt helle und dunkle
// Schichten, dahinter verliert es sich im Dunkeln. Wo die Wand zwischen Kamera und Gang läge
// (südlich eines Gangs), bleibt sie niedrig. Dazu Eier, Larven, Kornhaufen, Honigtöpfe und der Thron.

import * as THREE from 'three';
import { Ground, type MapData, type Structure, hash2 } from '../../shared/src/index.js';
import { COLORS, Parts } from './parts.js';
import { lumpyStone } from './scatter.js';
import { glowDisc } from './sewer.js';

/** Dunkel zwischen den Gängen */
export const NEST_DARK = 0x120b07;
const HIGH = 2.7, LOW = 0.55;

Object.assign(COLORS, {
  nestEarth: 0x8a5c38,
  nestEarthDark: 0x5d3b22,
  eggShell: 0xf3e8cc,
  eggShade: 0xd9c596,
  larva: 0xf0dcae,
  larvaRing: 0xd4b67c,
  larvaHead: 0x9a5a2c,
  grain: 0xd8a84a,
  grainDark: 0xa87530,
  seed: 0x8a4a2a,
  wax: 0xc98a34,
  chitin: 0x5a1c22,
  chitinDark: 0x34101a,
});

/** Wandrelief aus der Karte */
export function buildNestShell(map: MapData): THREE.Mesh {
  const W = map.width, H = map.height;
  const wall = (x: number, y: number): boolean => x < 0 || y < 0 || x >= W || y >= H || map.ground[y * W + x] === Ground.Stone;
  const R = 2, cols = W * R + 1, rows = H * R + 1;
  /** Abstand zur nächsten offenen Zelle (0 = am Gang) und ob die Wand niedrig bleibt */
  const probe = (x: number, y: number): { d: number; low: number } => {
    let d = 9, north = 9;
    const cx = Math.floor(x), cy = Math.floor(y);
    for (let j = cy - 4; j <= cy + 4; j++) for (let i = cx - 4; i <= cx + 4; i++) {
      if (wall(i, j)) continue;
      const dx = Math.max(i - x, 0, x - i - 1), dy = Math.max(j - y, 0, y - j - 1), q = Math.hypot(dx, dy);
      d = Math.min(d, q);
      // Gang im Norden: von der Kamera aus läge diese Wand davor
      if (j + 1 <= y + 0.01 && dx < 0.8) north = Math.min(north, y - j - 1);
    }
    return { d, low: north < 1.6 ? 1 : north < 3 ? (3 - north) / 1.4 : 0 };
  };
  const pos = new Float32Array(cols * rows * 3), top = new Float32Array(cols * rows), dist = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i, x = i / R, y = j / R;
    const { d, low } = probe(x, y);
    const full = HIGH + (LOW - HIGH) * low;
    const rise = Math.min(1, d / 0.62);
    const lump = Math.sin(x * 2.3 + y * 1.1) * 0.16 + Math.sin(y * 3.1 - x * 0.7) * 0.13 + (hash2(i, j, 71) - 0.5) * 0.24;
    top[k] = d <= 0.001 ? -0.9 : Math.pow(rise, 0.55) * full + lump * (low > 0.5 ? 0.4 : 1) * Math.min(1, d);
    dist[k] = d;
    // Ecken leicht versetzen, damit keine Kante gerade läuft
    const j0 = d > 0.001 && d < 2 ? 0.17 : 0;
    pos.set([x + (hash2(i, j, 72) - 0.5) * j0 * 2, top[k], y + (hash2(i, j, 73) - 0.5) * j0 * 2], k * 3);
  }
  const v: number[] = [], c: number[] = [];
  const band = ['#a06c42', '#8a5a36', '#b98352', '#7a4e2f', '#97643d'].map((h) => new THREE.Color(h)), dark = new THREE.Color(NEST_DARK);
  const col = new THREE.Color();
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    const q = [j * cols + i, (j + 1) * cols + i, j * cols + i + 1, (j + 1) * cols + i + 1];
    if (q.every((k) => dist[k] <= 0.001)) continue;
    const deep = Math.min(...q.map((k) => dist[k]));
    for (const tri of [[q[0], q[1], q[2]], [q[2], q[1], q[3]]]) for (const k of tri) {
      v.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
      // Schichten nach Höhe; nach hinten und oben ins Dunkel
      const h = pos[k * 3 + 1] + Math.sin(pos[k * 3] * 0.7) * 0.15;
      col.copy(band[Math.abs(Math.floor(h * 3.4)) % band.length]).multiplyScalar(0.62 + Math.min(1, Math.max(0, h) / 2) * 0.45);
      col.lerp(dark, Math.min(1, Math.max(0, (deep - 0.15) / 1.1)));
      c.push(col.r, col.g, col.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }));
  m.receiveShadow = true;
  return m;
}

/** Bernsteinknollen an der Wand: leuchten warm und pulsieren leicht (Lichtquelle der Gänge) */
function nestGlow(P: Parts, s: Structure, base: number): void {
  const x = s.x + 0.5, z = s.y + 0.28, v = s.variant ?? 0;
  const amber = new THREE.MeshLambertMaterial({ color: 0xffb43c, emissive: 0xff8a10, emissiveIntensity: 0.85 });
  const g = new THREE.Group();
  for (const [dx, y, dz, r] of [[0, 0.5, 0, 0.24], [0.25, 0.28, 0.12, 0.17], [-0.24, 0.32, 0.08, 0.19], [0.08, 0.95, -0.08, 0.17], [-0.12, 1.3, -0.12, 0.12]].slice(0, 3 + v)) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8).scale(1, 1.2, 1), amber);
    m.position.set(dx, y, dz);
    g.add(m);
  }
  g.position.set(x, base, z);
  P.add('nestEarthDark', lumpyStone(0.42, s.x, 1.15, 0.6, 0.8, 1), x, base + 0.08, z - 0.05);
  const pool = glowDisc(2.7, 0xff9a30, 0.34);
  pool.position.set(x, base + 0.06, z + 0.75);
  const seed = s.x * 3 + s.y;
  g.userData.tick = (t: number): void => {
    const k = Math.sin(t * 0.0016 + seed);
    amber.emissiveIntensity = 0.8 + k * 0.18;
    (pool.material as THREE.MeshBasicMaterial).opacity = 0.32 + k * 0.05;
  };
  // Lichtpunkt für die wandernden Lampen (gleiche Technik wie die Fackeln der Kanäle)
  const lamp = new THREE.Object3D();
  lamp.position.set(x, base + 1.4, z + 0.5);
  lamp.userData.torch = true;
  P.extra.push(g, pool, lamp);
}

/** Eierhaufen: matt schimmernde Eier in einer Mulde */
function eggs(P: Parts, s: Structure, base: number): void {
  const cx = s.x + s.w / 2, cz = s.y + s.h / 2, n = Math.round(s.w * s.h * 3.4) + 3;
  P.add('nestEarthDark', lumpyStone(0.5, s.x, s.w * 0.98, 0.28, s.h * 0.98, 2), cx, base + 0.02, cz);
  for (let k = 0; k < n; k++) {
    const a = k * 2.39996, q = Math.sqrt((k + 0.3) / n), h = (1 - q) * 0.42, r = 0.19 + hash2(s.x, k, 61) * 0.07;
    P.add(k % 4 === 3 ? 'eggShade' : 'eggShell', new THREE.SphereGeometry(r, 9, 7).scale(1, 1.35, 1), cx + Math.cos(a) * q * s.w * 0.42, base + 0.2 + h, cz + Math.sin(a) * q * s.h * 0.4, hash2(k, 1, 62) * 3, (hash2(k, 2, 62) - 0.5) * 0.9, (hash2(k, 3, 62) - 0.5) * 0.9);
  }
  const shine = glowDisc(Math.max(s.w, s.h) * 0.85, 0xffe0a0, 0.2);
  shine.position.set(cx, base + 0.05, cz);
  P.extra.push(shine);
}

/** Larven: dicke, geringelte Maden, die sich langsam winden */
function larvae(P: Parts, s: Structure, base: number): void {
  P.add('nestEarthDark', lumpyStone(0.5, s.y, s.w, 0.24, s.h, 2), s.x + s.w / 2, base + 0.02, s.y + s.h / 2);
  const mats = { a: new THREE.MeshLambertMaterial({ color: COLORS.larva }), b: new THREE.MeshLambertMaterial({ color: COLORS.larvaRing }), h: new THREE.MeshLambertMaterial({ color: COLORS.larvaHead }) };
  const n = s.w * s.h;
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 6; k++) {
      const r = 0.12 + Math.sin(((k + 1) / 7) * Math.PI) * 0.14, a = k * 0.42;
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), k === 5 ? mats.h : k % 2 ? mats.b : mats.a);
      if (k === 5) m.scale.setScalar(0.75);
      m.position.set(Math.cos(a) * 0.42 - 0.2, 0.16 + Math.sin((k / 5) * Math.PI) * 0.06, Math.sin(a) * 0.42 - 0.2);
      m.castShadow = true;
      g.add(m);
    }
    const seed = hash2(s.x + i, s.y, 63) * 6.28;
    g.position.set(s.x + 0.5 + (i % s.w), base + 0.08, s.y + 0.5 + Math.floor(i / s.w));
    g.userData.tick = (t: number): void => {
      g.rotation.y = seed + Math.sin(t * 0.0011 + seed) * 0.22;
      g.scale.set(1 + Math.sin(t * 0.003 + seed) * 0.05, 1, 1 - Math.sin(t * 0.003 + seed) * 0.05);
    };
    P.extra.push(g);
  }
}

/** Kornkammer: Haufen aus Körnern, Samen und einem Blatt */
function seedStore(P: Parts, s: Structure, base: number): void {
  const cx = s.x + s.w / 2, cz = s.y + s.h / 2;
  P.add('grain', lumpyStone(0.52, s.x + s.y, s.w * 0.95, 0.72, s.h * 0.95, 2), cx, base + 0.02, cz);
  for (let k = 0; k < 26; k++) {
    const a = k * 2.39996, q = Math.sqrt((k + 0.5) / 26);
    P.add(k % 5 === 0 ? 'seed' : k % 2 ? 'grain' : 'grainDark', new THREE.SphereGeometry(k % 5 === 0 ? 0.13 : 0.085, 7, 5).scale(1, 0.75, 1.5), cx + Math.cos(a) * q * s.w * 0.52, base + 0.06 + (1 - q * q) * 0.42, cz + Math.sin(a) * q * s.h * 0.52, a * 3, 0.4);
  }
  P.add('leaf', new THREE.CircleGeometry(0.34, 7).scale(1.5, 1, 1).rotateX(-Math.PI / 2), cx + s.w * 0.36, base + 0.16, cz + s.h * 0.42, 0.7, 0.18);
}

/** Honigtopf: bauchiger Wachskrug voll leuchtendem Honigtau */
function honeyPot(P: Parts, s: Structure, base: number): void {
  const x = s.x + 0.5, z = s.y + 0.5;
  P.add('wax', new THREE.LatheGeometry([[0.2, 0], [0.4, 0.16], [0.46, 0.4], [0.36, 0.66], [0.26, 0.76], [0.32, 0.86]].map(([a, b]) => new THREE.Vector2(a, b)), 12), x, base, z);
  const honey = new THREE.Mesh(new THREE.CircleGeometry(0.27, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb428 }));
  honey.position.set(x, base + 0.79, z);
  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.09, 7, 6).scale(1, 2.2, 0.7), new THREE.MeshLambertMaterial({ color: 0xffb428, emissive: 0x9a5a00 }));
  drop.position.set(x + 0.12, base + 0.62, z + 0.34);
  const pool = glowDisc(1.0, 0xffa830, 0.3);
  pool.position.set(x, base + 0.05, z);
  P.extra.push(honey, drop, pool);
}

/** Schacht nach oben: Lichtkegel und in die Wand getretene Stufen */
function nestShaft(P: Parts, s: Structure, base: number): void {
  const x = s.x + 0.5, z = s.y + 0.5;
  for (let k = 0; k < 6; k++) P.add(k % 2 ? 'nestEarth' : 'nestEarthDark', lumpyStone(0.3, k, 1.3, 0.35, 0.8, 1), x + Math.sin(k * 0.9) * 0.3, base + 0.18 + k * 0.42, z - 0.45 - k * 0.07);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.25, 3.6, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe6b0, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  shaft.position.set(x, base + 1.8, z + 0.2);
  const pool = glowDisc(1.7, 0xffe6b0, 0.42);
  pool.position.set(x, base + 0.06, z + 0.3);
  const lamp = new THREE.Object3D();
  lamp.position.set(x, base + 2, z + 0.5);
  lamp.userData.torch = true;
  P.extra.push(shaft, pool, lamp);
}

/** Loch in die nächste Ebene: Wulst aus Erde, darin eine Spirale hinab ins Dunkle */
function nestHole(P: Parts, s: Structure, base: number): void {
  const x = s.x + s.w / 2, z = s.y + s.h / 2, r = s.w / 2;
  P.add('hole', new THREE.CircleGeometry(r * 1.02, 20).rotateX(-Math.PI / 2), x, base + 0.07, z);
  for (let k = 0; k < 9; k++) {
    const a = k * 0.62 + 0.5, q = r * (0.86 - k * 0.07);
    P.add(k % 2 ? 'nestEarth' : 'nestEarthDark', new THREE.BoxGeometry(0.46 - k * 0.03, 0.03, 0.3 - k * 0.02), x + Math.cos(a) * q, base + 0.1 - k * 0.002, z + Math.sin(a) * q, -a);
  }
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    P.add(k % 3 ? 'nestEarth' : 'nestEarthDark', lumpyStone(0.24 + (k % 4) * 0.03, k, 1.1, 0.6, 1, 1), x + Math.cos(a) * (r + 0.16), base + 0.05, z + Math.sin(a) * (r + 0.16));
  }
}

/** Thron der Ameisenkönigin: Wabenlehne aus Gold und Bernstein, Zangenbögen, Stufen aus Chitin */
function antThrone(P: Parts, s: Structure, base: number): void {
  const x = s.x + s.w / 2, z = s.y + s.h / 2;
  for (let k = 0; k < 3; k++) P.cyl(k % 2 ? 'chitin' : 'chitinDark', x, base + k * 0.22, z + 0.15, 2.4 - k * 0.42, 2.25 - k * 0.42, 0.24, 18);
  P.add('chitin', lumpyStone(0.75, 2, 1.25, 0.6, 0.9, 2), x, base + 0.95, z);
  // Wabenlehne
  const hex = (hx: number, hy: number, r: number, mat: string, dz = 0): void => P.add(mat, new THREE.CylinderGeometry(r, r, 0.2, 6).rotateX(Math.PI / 2), x + hx, base + hy, z - 0.75 + dz);
  const rows: [number, number][] = [[5, 1.35], [6, 1.95], [5, 2.55], [4, 3.15], [3, 3.75], [2, 4.35]];
  for (const [n, y] of rows) for (let k = 0; k < n; k++) {
    const hx = (k - (n - 1) / 2) * 0.7;
    hex(hx, y, 0.4, 'gold');
    hex(hx, y, 0.27, (k + n) % 3 ? 'wax' : 'chitinDark', 0.05);
  }
  const glow = new THREE.MeshBasicMaterial({ color: 0xffb030 });
  for (const [n, y] of rows) for (let k = 0; k < n; k++) if ((k + n) % 3) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.17, 6), glow);
    m.position.set(x + (k - (n - 1) / 2) * 0.7, base + y, z - 0.58);
    P.extra.push(m);
  }
  // zwei gewaltige Zangen rahmen den Sitz
  for (const sd of [-1, 1]) {
    let last: [number, number] = [x + sd * 2.1, base + 0.3];
    for (let k = 1; k <= 9; k++) {
      const t = k / 9, px = x + sd * (2.1 + Math.sin(t * Math.PI) * 0.9 - t * 1.5), py = base + 0.3 + t * 4.7;
      const len = Math.hypot(px - last[0], py - last[1]);
      P.add('chitin', new THREE.CylinderGeometry(0.3 * (1 - t * 0.85), 0.3 * (1 - (t - 0.11) * 0.85), len * 1.15, 8), (px + last[0]) / 2, (py + last[1]) / 2, z - 0.35, 0, 0, -Math.atan2(px - last[0], py - last[1]));
      last = [px, py];
    }
  }
  const pool = glowDisc(4.2, 0xffa030, 0.4);
  pool.position.set(x, base + 0.08, z + 1.4);
  for (const dx of [-1.8, 1.8]) {
    const lamp = new THREE.Object3D();
    lamp.position.set(x + dx, base + 2.2, z + 1);
    lamp.userData.torch = true;
    P.extra.push(lamp);
  }
  P.extra.push(pool);
}

export const NEST_BUILDERS: Partial<Record<Structure['kind'], (P: Parts, s: Structure, base: number, heightAt: (x: number, y: number) => number) => void>> = {
  nestglow: nestGlow, eggs, larvae, seedstore: seedStore, honeypot: honeyPot, nestshaft: nestShaft, nesthole: nestHole, antthrone: antThrone,
};
