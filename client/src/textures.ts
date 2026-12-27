// Gemalte Oberflächen für Bauwerke und Bäume: Mauerwerk, Putz, Dachziegel, Holzmaserung, Stroh,
// Fels, Rinde und Laub. Alle Texturen sind grau (hell um 1.0) und werden mit der Materialfarbe
// multipliziert, so bleibt die Farbwahl der Bauteile erhalten. Prozedural, deterministisch.

import * as THREE from 'three';
import { hash2, valueNoise } from '../../shared/src/index.js';

const N = 64; // Pixel je Kachel (eine Kachel = 1 Weltmaß, siehe TEX_SCALE)

type Painter = (set: (x: number, y: number, v: number) => void, get: (x: number, y: number) => number) => void;

function make(paint: Painter, size = N): THREE.CanvasTexture {
  const buf = new Float32Array(size * size).fill(1);
  const wrap = (v: number): number => ((v % size) + size) % size;
  paint(
    (x, y, v) => { buf[wrap(Math.round(y)) * size + wrap(Math.round(x))] = v; },
    (x, y) => buf[wrap(Math.round(y)) * size + wrap(Math.round(x))],
  );
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(buf[i] * 255)));
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  return tex;
}

/** kachelbares Rauschen (Periode = size) */
const tn = (x: number, y: number, f: number, seed: number): number => valueNoise((x / N) * f, (y / N) * f, seed);

/** Quadermauerwerk: versetzte Steinreihen, Fugen, je Stein eigene Helligkeit, Kanten betont */
const masonry: Painter = (set) => {
  const rowH = 16;
  for (let y = 0; y < N; y++) {
    const row = Math.floor(y / rowH);
    const off = row % 2 ? 13 : 0;
    // Steinlängen je Reihe: 2 Steine pro Kachel mit leicht verschobener Fuge
    const cut = 30 + Math.round((hash2(row, 1, 5) - 0.5) * 8);
    for (let x = 0; x < N; x++) {
      const sx = (x + off) % N;
      const stone = sx < cut ? 0 : 1;
      const ly = y % rowH, lx = stone ? sx - cut : sx;
      const len = stone ? N - cut : cut;
      const fuge = ly === 0 || lx === 0;
      const tone = 0.86 + hash2(row, stone, 7) * 0.12;
      let v = tone + (tn(x, y, 8, 3) - 0.5) * 0.08 + (hash2(x, y, 9) - 0.5) * 0.05;
      if (ly === 1 || lx === 1) v += 0.05; // Lichtkante oben links
      if (ly === rowH - 1 || lx === len - 1) v -= 0.07; // Schattenkante
      set(x, y, fuge ? 0.62 : v);
    }
  }
};

/** Putz: weiche Flecken, feine Körnung, hier und da ein freiliegender Ziegel */
const plaster: Painter = (set) => {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0.93 + (tn(x, y, 4, 11) - 0.5) * 0.1 + (tn(x, y, 16, 12) - 0.5) * 0.04 + (hash2(x, y, 13) - 0.5) * 0.04;
    // Abplatzer: kleine Ziegelfelder
    const bx = Math.floor(x / 10), by = Math.floor(y / 5);
    if (hash2(Math.floor(x / 20), Math.floor(y / 15), 14) > 0.82 && x % 20 > 2 && y % 15 > 3 && y % 15 < 12) {
      v = y % 5 === 0 || (x + (by % 2) * 5) % 10 === 0 ? 0.6 : 0.78 + hash2(bx, by, 15) * 0.08;
    }
    set(x, y, v);
  }
};

/** Dachziegel: Reihen überlappender Ziegel (v läuft hangabwärts), runde Unterkante, Schatten */
const tiles: Painter = (set) => {
  const rowH = 10, w = 8;
  for (let y = 0; y < N; y++) {
    const row = Math.floor(y / rowH), ly = y % rowH;
    const off = row % 2 ? w / 2 : 0;
    for (let x = 0; x < N; x++) {
      const lx = (x + off) % w;
      const t = hash2(Math.floor((x + off) / w), row, 21);
      // gewölbter Ziegel: Mitte heller, Ränder dunkler
      const arc = 1 - Math.pow((lx - w / 2 + 0.5) / (w / 2), 2);
      let v = 0.78 + arc * 0.18 + t * 0.08 - (ly / rowH) * 0.05;
      if (ly < 2) v -= 0.22; // Schatten unter der Kante der Reihe darüber
      if (lx === 0) v -= 0.12;
      set(x, y, v + (hash2(x, y, 22) - 0.5) * 0.04);
    }
  }
};

/** Holz: Maserung entlang u, Bretterfugen, Astlöcher */
const wood: Painter = (set) => {
  const board = 16;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const b = Math.floor(y / board);
    const grain = Math.sin((y + tn(x, y, 6, 31 + b) * 6) * 1.7) * 0.05;
    let v = 0.86 + hash2(b, 0, 32) * 0.1 + grain + (tn(x, y, 24, 33) - 0.5) * 0.06;
    if (y % board === 0) v = 0.62;
    if (y % board === board - 1) v -= 0.06;
    // Astloch
    const kx = 20 + b * 23, ky = b * board + 8;
    const dk = Math.hypot(((x - kx + N * 4) % N) - 0, (y - ky) * 1.8);
    if (hash2(b, 1, 34) > 0.5 && dk < 3) v = 0.6 + dk * 0.06;
    set(x, y, v);
  }
};

/** Stroh: dichte Halme hangabwärts (v), Bündelreihen */
const thatch: Painter = (set) => {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const strand = hash2(x, Math.floor(y / 6), 41);
    let v = 0.8 + strand * 0.2 + (tn(x, y, 6, 42) - 0.5) * 0.08;
    if (y % 16 > 13) v -= 0.16;
    set(x, y, v);
  }
};

/** Fels: Platten mit Rissen und Sprenkeln */
const rock: Painter = (set) => {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0.84 + tn(x, y, 4, 51) * 0.16 + (tn(x, y, 12, 52) - 0.5) * 0.08;
    if (Math.abs(tn(x, y, 5, 53) - 0.5) < 0.018) v -= 0.18;
    const n = hash2(x, y, 54);
    if (n > 0.95) v += 0.07;
    else if (n < 0.05) v -= 0.08;
    set(x, y, v);
  }
};

/** Rinde: senkrechte Furchen (v = Höhe), Borkenplatten */
const bark: Painter = (set) => {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const ridge = Math.abs(Math.sin((x + tn(x, y, 4, 61) * 10) * 0.42));
    let v = 0.68 + ridge * 0.3 + (tn(x, y, 10, 62) - 0.5) * 0.08;
    if (hash2(Math.floor(x / 5), Math.floor(y / 9), 63) > 0.9) v -= 0.1;
    set(x, y, v);
  }
};

/** Laub: viele kleine Blätterbüschel, jedes oben hell und unten dunkel */
const leaves: Painter = (set, get) => {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) set(x, y, 0.42 + tn(x, y, 6, 71) * 0.1);
  for (let k = 0; k < 300; k++) {
    const cx = hash2(k, 1, 72) * N, cy = hash2(k, 2, 72) * N;
    const r = 2 + hash2(k, 3, 72) * 2.6;
    const tone = 0.7 + hash2(k, 4, 72) * 0.32;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const d = (dx * dx) / (r * r) + (dy * dy) / (r * r * 0.7);
      if (d > 1) continue;
      const v = tone + (-dy / r) * 0.16 - d * 0.14;
      if (v > get(cx + dx, cy + dy) - 0.05) set(cx + dx, cy + dy, v);
    }
  }
};

/** Nadeln: kurze, schräge Striche in Reihen */
const needles: Painter = (set) => {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) set(x, y, 0.6 + tn(x, y, 8, 81) * 0.08);
  for (let k = 0; k < 520; k++) {
    const cx = hash2(k, 1, 82) * N, cy = hash2(k, 2, 82) * N, len = 3 + hash2(k, 3, 82) * 3, dir = hash2(k, 4, 82) > 0.5 ? 1 : -1;
    const tone = 0.8 + hash2(k, 5, 82) * 0.22;
    for (let t = 0; t < len; t++) set(cx + t * 0.7 * dir, cy + t, tone - t * 0.03);
  }
};

let cache: Record<string, THREE.CanvasTexture> | null = null;
export function textures(): Record<string, THREE.CanvasTexture> {
  if (!cache) cache = { masonry: make(masonry), plaster: make(plaster), tiles: make(tiles), wood: make(wood), thatch: make(thatch), rock: make(rock), bark: make(bark), leaves: make(leaves), needles: make(needles) };
  return cache;
}

/** Welche Bauteil-Farbe welche Oberfläche bekommt; die Zahl ist die Kachelgröße in Weltmaß */
export const SURFACE: Record<string, [string, number]> = {
  stone: ['masonry', 1.4], stoneLight: ['masonry', 1.4], stoneDark: ['masonry', 1.4],
  plaster0: ['plaster', 2], plaster1: ['plaster', 2], plaster2: ['plaster', 2], plasterSage: ['plaster', 2],
  churchStone: ['masonry', 1.6], roofBerry: ['tiles', 1.2], moonStone: ['masonry', 1.6], roofViolet: ['tiles', 1.2],
  roofRed: ['tiles', 1.2], roofSlate: ['tiles', 1.2], roofBrown: ['tiles', 1.2], slate: ['tiles', 1.2], slateDark: ['tiles', 1.2], slateDeep: ['tiles', 1.2],
  wood: ['wood', 1.2], woodDark: ['wood', 1.2], plank: ['wood', 1.2], timber: ['wood', 1.6], door: ['wood', 0.9], log: ['bark', 1], gondola: ['wood', 1.2],
  hullTar: ['wood', 1.4], hullBlue: ['wood', 1.4], hullCream: ['wood', 1.4],
  thatch: ['thatch', 1.2], thatchDark: ['thatch', 1.2], reedStraw: ['thatch', 1.2], driftwood: ['wood', 1.2], driftDark: ['wood', 1.4],
  rock: ['rock', 2], rockDark: ['rock', 2], rockLight: ['rock', 2], mossy: ['rock', 1.5],
  bark: ['bark', 1.2], barkDark: ['bark', 1.2],
};

/**
 * Texturkoordinaten per Würfelprojektion: jede Fläche nimmt die beiden Achsen quer zu ihrer
 * Normalen. Bei liegenden Flächen (Dächer) läuft v hangabwärts, damit die Ziegelreihen dem First
 * folgen. Erwartet eine nicht-indizierte Geometrie.
 */
export function boxUV(g: THREE.BufferGeometry, scale: number): void {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const uv = new Float32Array(p.count * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i + 2 < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    n.subVectors(c, b).cross(b.clone().sub(a)).normalize();
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (let k = 0; k < 3; k++) {
      const v = [a, b, c][k];
      let u = 0, w = 0;
      if (ay >= ax && ay >= az) {
        // liegend oder Dach: v entlang der stärker geneigten Achse
        if (az >= ax) { u = v.x; w = v.z * Math.sign(n.z || 1); } else { u = v.z; w = v.x * Math.sign(n.x || 1); }
      } else if (ax >= az) { u = v.z; w = -v.y; } else { u = v.x; w = -v.y; }
      uv[(i + k) * 2] = u / scale;
      uv[(i + k) * 2 + 1] = w / scale;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
