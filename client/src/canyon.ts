// Klapperschlucht: geschichtete Felswände bis tief hinunter zum Fluss, Hängebrücken aus Seil und
// Bohlen, Seilkorb, Horst der Harpyie, Klangspiele aus Knochen und die Böen. Eine Böe besteht nur aus
// Windfäden, Staub und Bewegung (Brücken schwanken, Knochen klappern), nie aus Zeichen am Boden.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BASKET_LANE, CABLE_LINE, CANYON_RIVER, type MapData, type Structure, basketPlace, basketSpot, canyonHeight, canyonOf, hash2 } from '../../shared/src/index.js';
import { Parts, pixelTexture } from './parts.js';
import { lumpyStone } from './scatter.js';

type Tick = (t: number) => void;
const TAU = Math.PI * 2;
type V3 = [number, number, number];
export const CANYON_HAZE = 0xdcbc9c;

/** Böen je Schlucht (0 Ost, 1 West): warn 0–1 kündigt an, blow 0–1 weht */
export const canyonGusts = [{ warn: 0, blow: 0 }, { warn: 0, blow: 0 }];
/** Wo der Korb am Seil gerade hängt */
export const basketAt = new THREE.Vector3();
/** Uhr für die Körbe: im Spiel die des Servers, damit alle dasselbe sehen; in der Vorschau die Bildzeit */
let clock: (t: number) => number = (t) => t;
export function setCanyonClock(f: () => number): void {
  clock = f;
}
const gustNear = (x: number): { warn: number; blow: number } => canyonGusts[canyonOf(x)];

function tint(g: THREE.BufferGeometry, color: number, shade: (y: number) => number = () => 1): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute('uv');
  n.computeVertexNormals();
  const p = n.getAttribute('position'), c = new THREE.Color(color), col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = shade(p.getY(i)); col.set([c.r * k, c.g * k, c.b * k], i * 3); }
  n.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return n;
}
function limb(pts: V3[], r0: number, r1: number, seg = 6): THREE.BufferGeometry[] {
  const up = new THREE.Vector3(0, 1, 0), n = pts.length - 1;
  return pts.slice(1).map((q, i) => {
    const a = new THREE.Vector3(...pts[i]), d = new THREE.Vector3(...q).sub(a), l = d.length();
    return new THREE.CylinderGeometry(r0 + ((r1 - r0) * (i + 1)) / n, r0 + ((r1 - r0) * i) / n, l * 1.05, seg).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())).translate(a.x, a.y, a.z);
  });
}
const painted = (side: THREE.Side = THREE.FrontSide): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true, side });
function mesh(P: Parts, geos: THREE.BufferGeometry[], x: number, y: number, z: number, mat = painted()): THREE.Mesh {
  const m = new THREE.Mesh(mergeGeometries(geos)!, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  P.extra.push(m);
  return m;
}

// ---------------------------------------------------------------- Gelände

/** Farben der Gesteinsschichten, von oben nach unten */
const BANDS = [0xd9a878, 0xc68a5c, 0xe2b98c, 0xb8714a, 0xcf9466, 0xa9623f, 0xdaa070, 0x9c5a3e, 0xc48a68, 0xb06c48].map((c) => new THREE.Color(c));
const FLAT_OUT = new THREE.Color(0xb39a5c);
/** So viele Einheiten Höhe deckt die Schichtentextur ab, bevor sie sich wiederholt */
const ROCK_H = 7;
let rockTex: THREE.Texture | null = null;
/** Sandsteinwand: waagerechte, leicht gewellte Schichten mit dunklen Fugen und einzelnen Rissen */
function strataTexture(): THREE.Texture {
  if (rockTex) return rockTex;
  const W = 256, H = 256, edges = [0, 0.1, 0.17, 0.3, 0.36, 0.5, 0.58, 0.7, 0.78, 0.9, 1];
  rockTex = pixelTexture(W, H, (g) => {
    const img = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const a = (x / W) * Math.PI * 2, v = (((y / H + Math.sin(a) * 0.012 + Math.sin(a * 3 + 1) * 0.006) % 1) + 1) % 1;
      let i = 0;
      while (i < 9 && v >= edges[i + 1]) i++;
      const d = (v - edges[i]) * H, c = BANDS[i], n = hash2(x >> 1, y >> 1, 81);
      let f = 0.96 + (n - 0.5) * 0.1 + (hash2(x >> 4, y >> 2, 82) - 0.5) * 0.09;
      if (d < 1.6) f *= 0.74; else if (d < 3.4) f *= 1.1;
      // Risse: kurze senkrechte Fugen, je Schicht versetzt
      const s = 22 + i * 5, o = Math.floor(hash2(i, Math.floor(x / s), 83) * (s - 3));
      if (x % s === o && hash2(i, Math.floor(x / s), 84) > 0.4) f *= 0.8;
      const k = f * 255, t = c.clone().convertLinearToSRGB();
      img.data.set([Math.min(255, t.r * k), Math.min(255, t.g * k), Math.min(255, t.b * k), 255], (y * W + x) * 4);
    }
    g.putImageData(img, 0, 0);
  });
  rockTex.wrapS = rockTex.wrapT = THREE.RepeatWrapping;
  rockTex.generateMipmaps = true;
  rockTex.minFilter = THREE.LinearMipmapLinearFilter;
  rockTex.anisotropy = 4;
  return rockTex;
}
const rockUV = (x: number, y: number, z: number): [number, number] => [(x + z * 0.8) / 8, y / ROCK_H + Math.sin(x * 0.17 + z * 0.12) * 0.05];
/** Tief unten wird es schattig und kühl */
function depth(y: number, out: THREE.Color): THREE.Color {
  const deep = Math.min(1, Math.max(0, (-y - 1) / 9));
  return out.setScalar(1.04 - deep * 0.34).lerp(new THREE.Color(0x8078a0), deep * 0.22);
}

/** Flächen aus der Höhenfunktion: Flaches mit Bodentextur (Gruppe 0), Steiles als geschichteter Fels (Gruppe 1) */
function surface(x0: number, z0: number, x1: number, z1: number, step: number, skip: ((x: number, z: number) => boolean) | null, map: MapData): THREE.BufferGeometry {
  const w = Math.round((x1 - x0) / step), h = Math.round((z1 - z0) / step), H = new Float32Array((w + 1) * (h + 1)), hw = w + 1;
  for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) H[j * hw + i] = canyonHeight(x0 + i * step, z0 + j * step);
  // Am Kartenrand auf das gröbere Umland einrasten, sonst klaffen dort Spalten
  if (!skip) {
    for (const j of [0, h]) for (let i = 1; i < w; i += 2) H[j * hw + i] = (H[j * hw + i - 1] + H[j * hw + i + 1]) / 2;
    for (const i of [0, w]) for (let j = 1; j < h; j += 2) H[j * hw + i] = (H[(j - 1) * hw + i] + H[(j + 1) * hw + i]) / 2;
  }
  const flat: number[] = [], steep: number[] = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + i * step, z = z0 + j * step;
    if (skip?.(x, z)) continue;
    const a = H[j * hw + i], b = H[j * hw + i + 1], c = H[(j + 1) * hw + i], d = H[(j + 1) * hw + i + 1];
    const out = Math.max(a, b, c, d) - Math.min(a, b, c, d) > step * 0.62 || (Math.min(a, b, c, d) < -1 && z < 40) ? steep : flat;
    const X = x + step, Z = z + step;
    // Diagonale entlang der flacheren Richtung: ruhigere Kanten
    if (Math.abs(a - d) < Math.abs(b - c)) out.push(x, a, z, X, d, Z, X, b, z, x, a, z, x, c, Z, X, d, Z);
    else out.push(x, a, z, x, c, Z, X, b, z, X, b, z, x, c, Z, X, d, Z);
  }
  const nf = flat.length / 3, ns = steep.length / 3, pos = new Float32Array(flat.length + steep.length), uv = new Float32Array((nf + ns) * 2), col = new Float32Array((nf + ns) * 3).fill(1), nor = new Float32Array((nf + ns) * 3);
  pos.set(flat);
  pos.set(steep, flat.length);
  const c = new THREE.Color(), e = 0.4, n = new THREE.Vector3();
  for (let i = 0; i < nf + ns; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    if (i < nf) {
      uv[i * 2] = x / map.width;
      uv[i * 2 + 1] = 1 - z / map.height;
      n.set(canyonHeight(x - e, z) - canyonHeight(x + e, z), 2 * e, canyonHeight(x, z - e) - canyonHeight(x, z + e)).normalize();
      nor.set([n.x, n.y, n.z], i * 3);
      if (skip) { const k = 0.9 + hash2(Math.round(x), Math.round(z), 31) * 0.2; c.copy(FLAT_OUT).multiplyScalar(k); } else c.setScalar(1);
    } else {
      const o = i - ((i - nf) % 3);
      uv.set(rockUV(x, y, z), i * 2);
      depth(y, c).multiplyScalar(0.94 + hash2(Math.round(pos[o * 3] * 2), Math.round(pos[o * 3 + 2] * 2), 32) * 0.12);
    }
    col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.addGroup(0, nf, 0);
  g.addGroup(nf, ns, 1);
  return g;
}
const cliffMat = (): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true, map: strataTexture() });

/** Das Gelände der Karte, doppelt so fein wie die Zellen, damit die Wände Gesimse haben */
export function canyonTerrain(map: MapData, ground: THREE.Texture): THREE.Mesh {
  const m = new THREE.Mesh(surface(0, 0, map.width, map.height, 0.5, null, map), [new THREE.MeshLambertMaterial({ map: ground }), cliffMat()]);
  m.receiveShadow = m.castShadow = true;
  return m;
}

/** Umland, Fluss, Dunst in der Tiefe und die Windfäden der Böen */
function canyonshell(P: Parts): void {
  const W = 72, O = 40;
  const out = new THREE.Mesh(surface(-O, -O, W + O, W + O, 1, (x, z) => x >= 0 && z >= 0 && x < W && z < W, { width: W, height: W } as MapData), [new THREE.MeshLambertMaterial({ vertexColors: true }), cliffMat()]);
  out.receiveShadow = true;
  P.extra.push(out);

  const flow = pixelTexture(64, 64, (g) => {
    g.fillStyle = '#5f9c9a';
    g.fillRect(0, 0, 64, 64);
    for (let k = 0; k < 70; k++) {
      g.fillStyle = k % 4 ? 'rgb(168 214 206 / 0.5)' : 'rgb(236 250 244 / 0.8)';
      g.fillRect(Math.floor(hash2(k, 1, 5) * 62), Math.floor(hash2(k, 2, 5) * 54), 1 + (k % 2), 4 + (k % 6));
    }
  });
  flow.wrapS = flow.wrapT = THREE.RepeatWrapping;
  flow.repeat.set(18, 34);
  const river = new THREE.Mesh(new THREE.PlaneGeometry(56, 101).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: flow }));
  river.position.set(36, CANYON_RIVER, 10.5);
  river.userData.tick = ((t) => { flow.offset.y = (t * 0.00035) % 1; }) as Tick;
  P.extra.push(river);

  const soft = pixelTexture(128, 64, (g) => {
    for (let k = 0; k < 14; k++) {
      const x = 26 + ((k * 37) % 76), y = 24 + ((k * 13) % 16), r = 14 + (k % 5) * 2, q = g.createRadialGradient(x, y, 0, x, y, r);
      q.addColorStop(0, 'rgb(255 255 255 / 0.3)');
      q.addColorStop(1, 'rgb(255 255 255 / 0)');
      g.fillStyle = q;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  soft.magFilter = soft.minFilter = THREE.LinearFilter;
  for (let k = 0; k < 16; k++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0xf0dccb, transparent: true, depthWrite: false, opacity: 0.4 })), west = k % 2, z = -6 + k * 3.9;
    m.scale.set(8 + (k % 3) * 1.5, 3, 1);
    m.userData.tick = ((t) => {
      m.position.set((west ? 22 : 49.5) + Math.sin(t * 0.00009 + k * 2.1) * 1.2, -6.4 + Math.sin(t * 0.0002 + k) * 0.35, z + Math.sin(t * 0.00005 + k) * 2);
      m.material.opacity = 0.34 + Math.sin(t * 0.0002 + k * 1.7) * 0.12;
    }) as Tick;
    P.extra.push(m);
  }

  // Windfäden: geschwungene Bänder, die flussabwärts durch die Schlucht schießen
  const streak = pixelTexture(64, 4, (g) => {
    const q = g.createLinearGradient(0, 0, 64, 0);
    q.addColorStop(0, 'rgb(255 255 255 / 0)');
    q.addColorStop(0.75, 'rgb(255 255 255 / 1)');
    q.addColorStop(1, 'rgb(255 255 255 / 0)');
    g.fillStyle = q;
    g.fillRect(0, 0, 64, 4);
  });
  streak.magFilter = streak.minFilter = THREE.LinearFilter;
  const N = 14, L = 3.4, geo = new THREE.PlaneGeometry(1, 1, N, 1), p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, v = p.getY(i);
    p.setXYZ(i, Math.sin(u * 7) * 0.13 + v * 0.085, Math.sin(u * 5 + 1) * 0.1 + v * 0.05, (u - 0.5) * L);
  }
  for (const c of [0, 1]) for (let k = 0; k < 34; k++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: streak, color: 0xfff8ea, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    const x = (c ? 22.4 : 49.6) + (hash2(k, c, 7) - 0.5) * (c ? 13 : 13), y = 0.15 + hash2(k, c, 8) * 1.7, ph = hash2(k, c, 9);
    m.renderOrder = 4;
    m.visible = false;
    m.userData.tick = ((t) => {
      const { warn, blow } = canyonGusts[c], on = Math.max(warn * (k % 3 === 0 ? 0.75 : k % 3 === 1 ? 0.3 : 0), blow);
      m.visible = on > 0.02;
      if (!m.visible) return;
      const u = (t * (0.00055 + ph * 0.0003) + ph * 7) % 1;
      m.position.set(x + Math.sin(u * 6 + ph * 9) * 0.5, y, 20 + u * 32);
      m.material.opacity = on * 0.85 * Math.sin(u * Math.PI);
    }) as Tick;
    P.extra.push(m);
  }
}

// ---------------------------------------------------------------- Bauten

/** Hängebrücke: die Bohlen folgen genau der Laufhöhe; in einer Böe schwankt sie um ihre Achse. */
function ropebridge(P: Parts, s: Structure): void {
  const along = s.w > s.h, len = (along ? s.w : s.h) - 1, h = s.z ?? 0, sag = s.z2 ?? 0, Q = new Parts(), a = along ? 0 : -Math.PI / 2;
  const y = (t: number): number => h - sag * 4 * t * (1 - t);
  const put = (mat: string, u: number, v: number, w: number, sx: number, sy: number, sz: number, ry = 0, rz = 0): void => Q.box(mat, u, v, w, sx, sy, sz, ry, 0, rz);
  const n = Math.round(len / 0.31);
  for (let i = 0; i <= n; i++) {
    const t = i / n, k = hash2(i, s.x + s.y, 41), slope = -(sag * 4 * (1 - 2 * t)) / len;
    put(k > 0.7 ? 'driftwood' : k > 0.35 ? 'plank' : 'wood', (t - 0.5) * len, y(t) - 0.04, (k - 0.5) * 0.1, 0.25, 0.06, 1.72 + hash2(i, 3, 42) * 0.2, (hash2(i, 4, 42) - 0.5) * 0.09, slope);
  }
  // Tragseile, Handseile und Knoten
  const m = Math.max(8, Math.round(len * 1.6)), rope = (off: number, dy: (t: number) => number, r: number, mat = 'rope'): void => {
    const pts: V3[] = Array.from({ length: m + 1 }, (_, i) => [(i / m - 0.5) * len, dy(i / m), off]);
    for (const g of limb(pts, r, r, 5)) Q.add(mat, g, 0, 0, 0);
  };
  for (const sd of [-1, 1]) {
    rope(sd * 0.74, (t) => y(t) - 0.1, 0.045);
    const rail = (t: number): number => y(t) + 0.82 - 0.16 * Math.sin(t * Math.PI);
    rope(sd * 0.98, rail, 0.036);
    rope(sd * 0.95, (t) => y(t) + 0.42 - 0.08 * Math.sin(t * Math.PI), 0.022);
    for (let i = 1; i < m; i++) { const t = i / m; for (const g of limb([[(t - 0.5) * len, y(t) - 0.08, sd * 0.84], [(t - 0.5) * len, rail(t), sd * 0.98]], 0.02, 0.02, 4)) Q.add('rope', g, 0, 0, 0); }
  }
  const g = Q.finish(), cx = s.x + s.w / 2, cz = s.y + s.h / 2;
  g.position.set(cx, 0, cz);
  g.rotation.y = a;
  const inner = new THREE.Group();
  inner.add(...g.children.slice());
  g.add(inner);
  g.userData.tick = ((t) => { const { warn, blow } = gustNear(cx); inner.rotation.x = Math.sin(t * 0.0011 + cx) * 0.008 + Math.sin(t * 0.0075) * (0.012 * warn + 0.05 * blow); }) as Tick;
  P.extra.push(g);
  // Pfosten, fest im Fels verkeilt, mit Seilwicklung und Wimpel
  for (const e of [-1, 1]) for (const sd of [-1, 1]) {
    const u = e * (len / 2 + 0.05), w = sd * 1.04, x = cx + (along ? u : w), z = cz + (along ? w : u), b = canyonHeight(x, z);
    P.cyl('timber', x, b - 0.3, z, 0.13, 0.1, 1.5, 7);
    P.cyl('rope', x, b + 0.72, z, 0.135, 0.135, 0.2, 7);
    P.add('rock', lumpyStone(0.24, x + z, 1, 0.7, 1), x + sd * 0.1, b + 0.05, z + 0.12);
  }
}

/** Zwei Tragseile quer über alles, daran pendelt der Korb hin und her. */
function cableway(P: Parts): void {
  const c = CABLE_LINE, n = 40, X0 = c.x0 + 0.8, X1 = c.x1 - 0.8;
  // je Korb ein Tragseil und darüber das Zugseil, an beiden Enden bis in den Bock der Station
  const line = (t: number): number => { const u = Math.max(0, Math.min(1, ((X0 + (X1 - X0) * t) - c.x0) / (c.x1 - c.x0))); return c.h - c.sag * 4 * u * (1 - u); };
  for (const lane of [-BASKET_LANE, BASKET_LANE]) for (const up of [0, 0.22]) for (const g of limb(Array.from({ length: n + 1 }, (_, i): V3 => [X0 + ((X1 - X0) * i) / n, line(i / n) + up, c.y + lane]), 0.035, 0.035, 5)) P.add(up ? 'rope' : 'cable', g, 0, 0, 0);
  for (const k of [0, 1]) basket(P, k);
}

function basket(P: Parts, nr: number): void {
  const Q = new Parts();
  // Korb aus Weidengeflecht: Rippen, Bänder, Rand und vier Halteseile
  Q.cyl('reedStraw', 0, -2.08, 0, 0.52, 0.66, 0.1, 14);
  for (let i = 0; i < 4; i++) Q.cyl(i % 2 ? 'thatchDark' : 'thatch', 0, -2 + i * 0.17, 0, 0.6 + i * 0.03, 0.63 + i * 0.03, 0.16, 14);
  Q.cyl('timber', 0, -1.33, 0, 0.75, 0.75, 0.09, 14);
  Q.cyl('hole', 0, -1.25, 0, 0.6, 0.6, 0.02, 14);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.78; for (const g of limb([[Math.cos(a) * 0.7, -1.3, Math.sin(a) * 0.7], [0, -0.22, 0]], 0.022, 0.022, 4)) Q.add('rope', g, 0, 0, 0); }
  Q.box('iron', 0, -0.12, 0, 0.1, 0.26, 0.12);
  Q.add('iron', new THREE.CylinderGeometry(0.13, 0.13, 0.07, 10).rotateX(Math.PI / 2), 0, 0.03, 0);
  Q.box(nr ? 'cloth1' : 'cloth3', 0.5, -1.62, 0.52, 0.34, 0.3, 0.03, Math.PI / 4);
  const g = Q.finish();
  g.userData.tick = ((t) => {
    const at = basketSpot(nr, clock(t)), far = basketPlace(nr, clock(t));
    g.position.set(at.x, at.h, at.y);
    if (!nr) basketAt.copy(g.position);
    g.rotation.x = Math.sin(t * 0.0013 + nr) * 0.05 + Math.sin(t * 0.006) * 0.14 * Math.max(canyonGusts[0].blow * (far < 0.4 ? 1 : 0), canyonGusts[1].blow * (far > 0.6 ? 1 : 0));
    g.rotation.z = Math.sin(t * 0.0009) * 0.03;
  }) as Tick;
  P.extra.push(g);
}

/** Station des Seilkorbs: Bohlenplatte, Bock mit Seilrad, Kurbel und Dach */
function basketpost(P: Parts, s: Structure, base: number): void {
  const cx = s.x + 1.5, cz = s.y + 1.5, d = s.face === 2 ? -1 : 1;
  for (let i = 0; i < 9; i++) P.box(i % 3 ? 'wood' : 'plank', cx - 1.33 + i * 0.33, base + 0.12, cz, 0.3, 0.1, 2.9);
  for (const z of [-1.2, 1.2]) {
    P.box('timber', cx, base + 0.04, cz + z, 3, 0.14, 0.18);
    for (const x of [-1, 1]) for (const g of limb([[cx + x * 1.05, base, cz + z], [cx + x * 0.12, base + 2.95, cz + z * 0.8]], 0.1, 0.08, 7)) P.add('timber', g, 0, 0, 0);
  }
  P.box('timber', cx, base + 2.85, cz, 0.24, 0.2, 2.5);
  P.box('woodDark', cx, base + 1.35, cz - 1.12, 1.4, 0.12, 0.1);
  const wheel = new THREE.Mesh(mergeGeometries([
    tint(new THREE.TorusGeometry(0.42, 0.06, 6, 18), 0x5a4a3c),
    ...[0, 1, 2].map((k) => tint(new THREE.BoxGeometry(0.8, 0.07, 0.06).rotateZ((k * Math.PI) / 3), 0x7a5a3c)),
  ])!, painted());
  wheel.position.set(cx, base + 2.55, cz + 0.12);
  wheel.castShadow = true;
  wheel.userData.tick = ((t) => { wheel.rotation.z = basketPlace(0, clock(t)) * 50; }) as Tick;
  P.extra.push(wheel);
  // Spitzdach aus Schindeln, Vorräte
  for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) P.box(i % 2 ? 'roofBrown' : 'woodDark', cx + sd * (0.28 + i * 0.36), base + 3.42 - i * 0.24, cz, 0.44, 0.07, 2.9, 0, 0, -sd * 0.58);
  P.add('rope', new THREE.TorusGeometry(0.26, 0.08, 6, 14).rotateX(Math.PI / 2), cx - d * 0.9, base + 0.24, cz + 0.9);
  P.add('rope', new THREE.TorusGeometry(0.23, 0.08, 6, 14).rotateX(Math.PI / 2), cx - d * 0.9, base + 0.38, cz + 0.9);
  P.box('wood', cx - d * 0.95, base + 0.43, cz - 0.7, 0.6, 0.54, 0.6, 0.2);
}

/** Lager der Seilerin: Zelt, Seilrollen, ein halb fertiges Tau auf dem Bock, Kochstelle */
function ropecamp(P: Parts, s: Structure, base: number): void {
  const x = s.x, z = s.y, W = 2.3;
  for (const sd of [-1, 1]) {
    const g = new THREE.PlaneGeometry(1.75, 2.5, 5, 4).rotateX(-Math.PI / 2), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, Math.sin((p.getZ(i) / 2.5 + 0.5) * Math.PI) * -0.1);
    const cloth = tint(g.rotateZ(-sd * 0.98), sd > 0 ? 0xc98a4a : 0xb87a40);
    mesh(P, [cloth], x + W / 2 + sd * 0.5, base + 0.76, z + 1.3, painted(THREE.DoubleSide));
  }
  for (const dz of [0, 2.6]) P.cyl('timber', x + W / 2, base, z + dz, 0.06, 0.05, 1.62, 6);
  P.box('cloth1', x + W / 2, base + 0.08, z + 1.5, 0.9, 0.1, 1.9);
  P.box('clothLight', x + W / 2, base + 0.2, z + 0.75, 0.6, 0.14, 0.36);
  // Seilrollen
  for (const [dx, dz, n] of [[2.9, 0.5, 3], [3.55, 0.8, 2], [3.1, 1.25, 1]] as const) for (let k = 0; k < n; k++) P.add(k % 2 ? 'thatch' : 'rope', new THREE.TorusGeometry(0.24, 0.085, 6, 14).rotateX(Math.PI / 2), x + dx, base + 0.09 + k * 0.15, z + dz);
  // Seilerbock mit gespanntem Tau
  for (const dx of [2.5, 3.9]) { P.box('timber', x + dx, base + 0.45, z + 2.4, 0.1, 0.95, 0.1); P.box('timber', x + dx, base + 0.88, z + 2.4, 0.12, 0.1, 0.5); }
  for (const o of [-0.12, 0, 0.12]) P.box('rope', x + 3.2, base + 0.96, z + 2.4 + o, 1.45, 0.05, 0.05);
  const pennant = mesh(P, [tint(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0.16, 0, 0, -0.16, 0, 0.85, 0, 0], 3)), 0xc6503c)], x + W / 2, base + 1.72, z, painted(THREE.DoubleSide));
  pennant.userData.tick = ((t) => { pennant.rotation.y = -1.1 + Math.sin(t * 0.004) * 0.25; }) as Tick;
}

/** Horst der Schluchtharpyie: Reisig, Knochen und geraubte Bänder auf einem Felsklotz */
function harpynest(P: Parts, s: Structure, base: number): void {
  const geos: THREE.BufferGeometry[] = [];
  const stone = (r: number, sd: number, x: number, y: number, z: number, sy: number, c: number): void => { const g = lumpyStone(r, sd, 1, sy, 1, 2); geos.push(tint(g.translate(x, y, z), c, (yy) => 0.82 + Math.max(0, yy) * 0.1 + (Math.floor(yy * 3.2) % 2 ? 0.07 : 0))); };
  stone(2.3, 1, 0, 0.5, 0, 0.62, 0xb8744c); stone(1.2, 4, -1.9, 0.4, 0.7, 0.8, 0xc4875a); stone(1.1, 7, 1.9, 0.4, 0.5, 0.75, 0xa9623f); stone(1.5, 9, 1.3, 1.2, -1.5, 1.3, 0xb06a46); stone(1.2, 11, -1.4, 1.1, -1.5, 1.2, 0xc07d54);
  const Y = 1.75;
  for (let i = 0; i < 120; i++) {
    const a = i * 2.39996, l = 0.8 + hash2(i, 1, 51) * 0.7, r = 1.25 + hash2(i, 2, 51) * 0.45, y = Y + (i % 5) * 0.12 + (r - 1.2) * 0.35;
    geos.push(tint(new THREE.CylinderGeometry(0.018, 0.04, l, 4).rotateZ(Math.PI / 2 + (hash2(i, 3, 51) - 0.5) * 0.6).rotateY(-a + Math.PI / 2 + (hash2(i, 4, 51) - 0.5) * 0.9).translate(Math.cos(a) * r, y, Math.sin(a) * r), [0x7b5a36, 0x9a774a, 0x5c4228, 0xb08c5c][i % 4]));
  }
  // Drei gesprenkelte Eier, Knochen, Federn und bunte Bänder
  for (const [x, z, c] of [[-0.35, 0.1, 0x8fc0b8], [0.35, 0.2, 0x9accc0], [0.05, -0.4, 0x86b6b0]]) geos.push(tint(new THREE.SphereGeometry(0.3, 10, 8).scale(1, 1.3, 1).translate(x, Y + 0.35, z), c, (yy) => 0.55 + (yy - Y) * 0.7));
  for (let i = 0; i < 9; i++) { const a = i * 0.71 + 0.2, x = Math.cos(a) * 1.65, z = Math.sin(a) * 1.65; geos.push(...limb([[x * 0.8, Y + 0.2, z * 0.8], [x * 1.05, Y + 0.8 + (i % 3) * 0.2, z * 1.05], [x * 0.95, Y + 1.3 + (i % 3) * 0.24, z * 0.95]], 0.07, 0.025, 5).map((g) => tint(g, 0xeee3c8))); }
  for (let i = 0; i < 16; i++) { const a = i * 1.3, x = Math.cos(a) * 1.55, z = Math.sin(a) * 1.55; geos.push(tint(new THREE.ConeGeometry(0.09, 0.62, 4).scale(1, 1, 0.25).rotateX(0.4 * Math.sin(a)).rotateZ(-0.5 * Math.cos(a)).translate(x, Y + 0.8, z), [0xb8452f, 0x2f8f8a, 0xe8b04a][i % 3])); }
  const m = mesh(P, geos, s.x, base - 0.25, s.y);
  (m.material as THREE.Material).transparent = true;
  m.userData.fade = { x0: s.x - 2.6, y0: s.y - 5, x1: s.x + 2.6, y1: s.y - 1.4 };
}

/** Natürliche Felsbrücke über der Klamm; wird durchscheinend, wenn man darunter steht. */
function rockbridge(P: Parts, s: Structure): void {
  const v = s.variant ?? 0, n = 22, seg = 14, cx = s.x + s.w / 2, pos: number[] = [], uv: number[] = [], col: number[] = [], c = new THREE.Color();
  // Querschnitt entlang des Bogens: oben flach, unten gewölbt, an den Enden breit in die Wand gewachsen
  const at = (i: number, k: number): V3 => {
    const t = i / n, a = (k / seg) * TAU, end = Math.abs(t - 0.5) * 2, w = (s.w / 2) * (0.86 + end ** 3 * 0.3), up = 0.55 - end ** 4 * 0.62, dn = 0.8 + end ** 3 * 3.4;
    const lump = 1 + (hash2(i, k % seg, 91 + v) - 0.5) * 0.2, sx = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.7, sy = Math.sin(a);
    return [cx + sx * w * lump + Math.sin(i * 0.5 + v * 2) * 0.22, -0.75 - t * 1.75 + Math.sin(t * Math.PI) * (0.75 + v * 0.3) + sy * (sy > 0 ? up : dn) * lump, s.y - 0.4 + t * (s.h + 0.8)];
  };
  for (let i = 0; i < n; i++) for (let k = 0; k < seg; k++) {
    const a = at(i, k), b = at(i, k + 1), d = at(i + 1, k), e = at(i + 1, k + 1);
    for (const p of [a, b, d, b, e, d]) { pos.push(...p); uv.push(...rockUV(...p)); depth(p[1], c); col.push(c.r, c.g, c.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const mat = cliffMat(), m = new THREE.Mesh(g, mat);
  mat.transparent = true;
  mat.side = THREE.DoubleSide;
  m.castShadow = m.receiveShadow = true;
  m.userData.fade = { x0: s.x - 0.8, y0: s.y - 0.5, x1: s.x + s.w + 0.8, y1: s.y + s.h };
  m.userData.fadeTo = 0.3;
  P.extra.push(m);
}

/** Knochenhaufen: Schädel, Rippen, Stäbe; hier rappeln sich die Klapperbeine auf */
function bonepile(P: Parts, s: Structure, base: number): void {
  const v = (s.variant ?? 0) * 7 + 3, geos: THREE.BufferGeometry[] = [], bone = 0xe9dfc6;
  for (let i = 0; i < 26; i++) {
    const a = hash2(i, v, 61) * 6.28, r = hash2(i, v, 62) * 0.7, l = 0.35 + hash2(i, v, 63) * 0.4, y = 0.05 + (0.7 - r) * hash2(i, v, 64) * 0.55;
    geos.push(tint(mergeGeometries([new THREE.CylinderGeometry(0.03, 0.03, l, 5), ...[-1, 1].map((e) => new THREE.SphereGeometry(0.052, 5, 4).translate(0, (e * l) / 2, 0))])!.rotateZ(Math.PI / 2 + (hash2(i, v, 65) - 0.5) * 0.9).rotateY(a).translate(Math.cos(a * 3) * r, y, Math.sin(a * 3) * r), i % 3 ? bone : 0xd2c4a2));
  }
  for (const [x, y, z, r] of [[0.05, 0.5, 0.1, 0.2], [-0.45, 0.16, 0.35, 0.18], [0.5, 0.15, 0.25, 0.17]]) {
    geos.push(tint(new THREE.SphereGeometry(r, 9, 7).translate(x, y, z), 0xf2e9d2), tint(new THREE.BoxGeometry(r * 1.1, r * 0.6, r * 0.9).translate(x, y - r * 0.75, z + r * 0.35), 0xe2d6b8));
    for (const e of [-1, 1]) geos.push(tint(new THREE.SphereGeometry(r * 0.27, 6, 5).translate(x + e * r * 0.42, y + r * 0.04, z + r * 0.84), 0x2a1c18));
  }
  mesh(P, geos, s.x + 0.5, base, s.y + 0.5);
}

/** Wasserfall: ein Band, das der Felswand folgt, mit Gischt unten */
function canyonfall(P: Parts, s: Structure): void {
  const tex = pixelTexture(32, 64, (g) => {
    g.fillStyle = 'rgb(176 218 214 / 0.8)';
    g.fillRect(0, 0, 32, 64);
    for (let k = 0; k < 46; k++) { g.fillStyle = k % 3 ? 'rgb(240 252 250 / 0.9)' : 'rgb(120 180 182 / 0.8)'; g.fillRect((k * 11) % 32, (k * 23) % 52, 1 + (k % 2), 7 + (k % 7)); }
    g.clearRect(0, 6, 1, 20); g.clearRect(31, 30, 1, 22); g.clearRect(0, 44, 2, 9);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 0.28);
  const n = 26, x0 = s.x, z0 = s.y, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let y = 0, z = z0, l = 0, top = 1e9;
  for (let i = 0; i <= n; i++) {
    const zz = z0 + (i / n) * 3.6, yy = Math.min(top, Math.max(canyonHeight(x0 - 0.5, zz), canyonHeight(x0, zz), canyonHeight(x0 + 0.5, zz)) + 0.12);
    top = yy;
    if (i) l += Math.hypot(yy - y, zz - z);
    y = yy; z = zz;
    for (const e of [-1, 1]) { pos.push(x0 + e * s.w * (0.38 + (i / n) * 0.2), yy, zz + 0.16); uv.push((e + 1) / 2, -l); }
    if (i) { const o = i * 2; idx.push(o - 2, o, o - 1, o - 1, o, o + 1); }
    if (yy < CANYON_RIVER) break;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, emissive: 0x3a5a58 }));
  m.userData.tick = ((t) => { tex.offset.y = (t * 0.0009) % 1; }) as Tick;
  P.extra.push(m);
  for (const e of [-1, 1]) P.add('rock', lumpyStone(0.5, e + 3, 1, 0.8, 1), x0 + e * 0.95, canyonHeight(x0 + e, z0) + 0.15, z0 - 0.1);
}

/** Klangspiel aus Knochen: Pfahl mit Querholz; klappert, bevor die Böe kommt */
function bonechime(P: Parts, s: Structure, base: number): void {
  const x = s.x + 0.5, z = s.y + 0.5, side = s.variant ? -1 : 1;
  P.cyl('driftwood', x, base - 0.1, z, 0.09, 0.06, 2.25, 7);
  for (const g of limb([[x - side * 0.25, base + 2, z], [x + side * 0.5, base + 2.08, z], [x + side * 1.05, base + 1.96, z]], 0.055, 0.035, 6)) P.add('driftwood', g, 0, 0, 0);
  P.add('rock', lumpyStone(0.2, x, 1, 0.7, 1), x + 0.14, base + 0.06, z + 0.1);
  P.add('bone', lumpyStone(0.15, 2, 0.9, 1, 1), x, base + 2.24, z);
  for (let k = 0; k < 5; k++) {
    const l = 0.42 + ((k * 3) % 5) * 0.09, g = mesh(P, [
      tint(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 3).translate(0, -0.1, 0), 0x8a7452),
      tint(new THREE.CylinderGeometry(0.03, 0.03, l, 5).translate(0, -0.2 - l / 2, 0), 0xefe5cc),
      ...[0, 1].map((e) => tint(new THREE.SphereGeometry(0.05, 5, 4).translate(0, -0.2 - e * l, 0), 0xfaf2dc)),
      ...(k === 2 ? [tint(new THREE.ConeGeometry(0.07, 0.4, 4).scale(1, 1, 0.3).rotateX(Math.PI).translate(0, -0.45 - l, 0), 0xb8452f)] : []),
    ], x + side * (0.2 + k * 0.2), base + 2.02, z);
    g.userData.tick = ((t) => {
      const w = gustNear(x), amp = 0.06 + w.warn * 0.34 + w.blow * 0.5;
      g.rotation.x = -w.blow * 0.5 + Math.sin(t * (0.002 + w.warn * 0.012 + w.blow * 0.014) + k * 1.7) * amp;
      g.rotation.z = Math.sin(t * 0.0017 + k * 2.3) * amp * 0.5;
    }) as Tick;
  }
}

export const CANYON_BUILDERS: Partial<Record<Structure['kind'], (P: Parts, s: Structure, base: number) => void>> = { canyonshell, ropebridge, cableway, basketpost, ropecamp, harpynest, rockbridge, bonepile, canyonfall, bonechime };

// ---------------------------------------------------------------- Bewuchs

/** Windkiefer (14): krummer Stamm, die Krone vom Wind nach einer Seite gekämmt */
export function canyonTree(): [THREE.BufferGeometry, THREE.Material][] {
  const dark = (y: number): number => 0.72 + Math.max(0, y) * 0.16, trunk: V3[] = [[0, -0.4, 0], [-0.1, 0.35, 0], [0.04, 0.85, 0.05], [0.34, 1.3, 0.04], [0.72, 1.62, 0]];
  const wood = [...limb(trunk, 0.2, 0.08, 8), ...limb([[0.04, 0.85, 0.05], [-0.28, 1.2, 0.18], [-0.42, 1.42, 0.24]], 0.09, 0.04), ...limb([[0.34, 1.3, 0.04], [0.42, 1.65, -0.3], [0.6, 1.85, -0.5]], 0.07, 0.03), ...limb([[0, -0.1, 0], [0.3, 0.02, 0.2], [0.5, -0.2, 0.32]], 0.09, 0.04), ...limb([[0, -0.1, 0], [-0.32, 0, 0.08], [-0.52, -0.2, 0.1]], 0.09, 0.04)].map((g) => tint(g, 0x8a5e44, dark));
  const leaf: THREE.BufferGeometry[] = [];
  // flache Nadelpolster aus vielen Büscheln
  ([[0.95, 1.78, 0, 0.82], [0.45, 2.06, -0.32, 0.66], [-0.4, 1.56, 0.26, 0.5], [1.5, 1.62, 0.12, 0.46], [0.5, 1.92, 0.42, 0.5]] as const).forEach(([x, y, z, r], k) => {
    leaf.push(tint(lumpyStone(r, k * 2.3, 1.15, 0.3, 0.85, 2).translate(x, y, z), k % 2 ? 0x4f7550 : 0x426a4a, (yy) => 0.72 + (yy - y + 0.2) * 0.9));
    for (let i = 0; i < 22; i++) {
      const a = i * 2.39996, q = Math.sqrt((i + 0.5) / 22) * r;
      leaf.push(tint(new THREE.ConeGeometry(0.1, 0.27, 5).rotateZ(-0.55).translate(x + Math.cos(a) * q * 1.12, y + 0.12 + (1 - q / r) * r * 0.24, z + Math.sin(a) * q * 0.84), [0x5d8656, 0x6f9760, 0x4b734c][i % 3], (yy) => 0.8 + (yy - y) * 0.55));
    }
  });
  return [[mergeGeometries(wood)!, painted()], [mergeGeometries(leaf)!, painted()]];
}

type Decor = { geo: THREE.BufferGeometry; mat: THREE.Material; color?: (i: number) => THREE.Color };
/** Kleinkram: rote Felsen, Geröll, Federgras, Thymian, Knochen */
export function canyonDecor(): Record<string, Decor[]> {
  const grass: number[] = [];
  for (let k = 0; k < 16; k++) {
    const a = k * 2.39996, l = 0.1 + (k % 4) * 0.05, h = 0.32 + ((k * 5) % 7) * 0.04, c = Math.cos(a), s = Math.sin(a);
    grass.push(-s * 0.02, 0, c * 0.02, s * 0.02, 0, -c * 0.02, c * l + 0.09, h, s * l);
  }
  const tuft = new THREE.BufferGeometry();
  tuft.setAttribute('position', new THREE.Float32BufferAttribute(grass, 3));
  const plumes = Array.from({ length: 5 }, (_, k) => tint(new THREE.ConeGeometry(0.03, 0.2, 4).rotateZ(-0.7).translate(Math.cos(k * 1.3) * 0.14 + 0.16, 0.5 + (k % 3) * 0.05, Math.sin(k * 1.3) * 0.14), 0xf4e8cc));
  const thyme = Array.from({ length: 12 }, (_, k) => tint(new THREE.IcosahedronGeometry(0.075, 0).scale(1, 0.8, 1).translate(Math.cos(k * 2.4) * 0.05 * Math.sqrt(k), 0.07, Math.sin(k * 2.4) * 0.05 * Math.sqrt(k)), k % 3 ? 0x7f8a54 : k % 2 ? 0xc07ab0 : 0xa868a8));
  const rubble = Array.from({ length: 6 }, (_, k) => tint(lumpyStone(0.07 + (k % 3) * 0.035, k * 3, 1, 0.75, 1).translate(Math.cos(k * 2.1) * 0.22, 0.05, Math.sin(k * 2.1) * 0.2), k % 2 ? 0xc48a62 : 0xa8694a));
  const layered = (y: number): number => 0.84 + (Math.floor((y + 1) * 7) % 2 ? 0.1 : 0) + y * 0.16;
  return {
    redrock: [{ geo: mergeGeometries([tint(lumpyStone(0.52, 4, 1.1, 0.95, 0.95, 2).translate(0, 0.3, 0), 0xffffff, layered), tint(lumpyStone(0.28, 7, 1, 0.85, 1).translate(0.46, 0.12, 0.24), 0xffffff, layered)])!, mat: painted(), color: (i) => new THREE.Color().setHSL(0.05 + hash2(i, 71, 2) * 0.025, 0.42, 0.47 + hash2(i, 72, 2) * 0.1) }],
    featherhay: [{ geo: mergeGeometries([tint(tuft, 0xc9b268, (y) => 0.7 + y), ...plumes])!, mat: painted(THREE.DoubleSide) }],
    thyme: [{ geo: mergeGeometries(thyme)!, mat: painted() }],
    rubble: [{ geo: mergeGeometries(rubble)!, mat: painted() }],
    bone: [{ geo: mergeGeometries([tint(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 5).rotateZ(Math.PI / 2).translate(0, 0.045, 0), 0xeee3c8), ...[-0.21, 0.21].flatMap((x) => [0.035, -0.035].map((z) => tint(new THREE.IcosahedronGeometry(0.048, 0).translate(x, 0.05, z), 0xf4ead2)))])!, mat: painted() }],
  };
}
