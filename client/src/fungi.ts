// Pilze der Pilzwelt: Riesenpilze, die dort statt Bäumen stehen (Baumarten 5–7: rot, blau leuchtend,
// braun), und kleine Leuchtpilze mit einem Lichtschein am Boden. Das Leuchten ist reine Farbe
// (keine echten Lampen), damit es auch auf schwachen Rechnern nichts kostet.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash2 } from '../../shared/src/index.js';

/** Hut als Drehkörper: Oberseite von der Spitze bis zum Rand, nach unten eingerollt; mit Schattierung als Farbe. */
export function capTop(r: number, h: number, shape: 'dome' | 'flat' | 'cone', seg = 28): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const n = 8;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = shape === 'cone' ? h * (1 - t ** 1.25) : shape === 'flat' ? h * (1 - t ** 3) * (0.82 + 0.18 * Math.min(1, t * 2.5)) : h * Math.sqrt(Math.max(0, 1 - t * t));
    pts.push(new THREE.Vector2(Math.max(0.001, r * t), y));
  }
  pts.push(new THREE.Vector2(r * 1.01, -h * 0.09), new THREE.Vector2(r * 0.93, -h * 0.13));
  // Lathe erwartet unten nach oben, sonst zeigen die Flächen nach innen
  const g = new THREE.LatheGeometry(pts.reverse(), seg);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), rr = Math.hypot(p.getX(i), p.getZ(i)) / r;
    // leicht unrunder Rand
    const k = 1 + Math.sin(a * 3 + 1) * 0.035 * rr + Math.sin(a * 7) * 0.015 * rr;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) + Math.sin(a * 2 + 0.6) * 0.05 * r * rr, p.getZ(i) * k);
    // Rand dunkler, strahlige Streifen von der Mitte nach außen, matte Ringe
    const v = (1.1 - rr * rr * 0.34) * (1 + Math.sin(a * 11 + Math.sin(rr * 9) * 0.8) * 0.09 * rr + Math.sin(rr * 21) * 0.045);
    col.set([v, v, v], i * 3);
  }
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}

/** Unterseite mit Lamellen: heller und dunkler Fächer */
export function capGills(r: number, stem: number, h: number, seg = 28): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [];
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2, v = i % 2 ? 1 : 0.72;
    const at = (a: number, rr: number, y: number): number[] => [Math.cos(a) * rr, y, Math.sin(a) * rr];
    const o0 = at(a0, r * 0.95, -h * 0.12), o1 = at(a1, r * 0.95, -h * 0.12), i0 = at(a0, stem, h * 0.05), i1 = at(a1, stem, h * 0.05);
    pos.push(...o0, ...o1, ...i0, ...o1, ...i1, ...i0);
    for (let k = 0; k < 6; k++) col.push(v, v, v);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Tupfen auf einem Hut: flache Kugelkappen, die der Wölbung folgen */
function capSpots(r: number, h: number, n: number, size: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, t = 0.2 + 0.68 * Math.sqrt((i + 0.4) / n);
    const y = h * Math.sqrt(1 - t * t);
    const s = size * (0.65 + ((i * 7) % 5) * 0.13) * r;
    const g = new THREE.SphereGeometry(s, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.34, 1);
    // in Richtung der Oberflächennormalen kippen
    const nrm = new THREE.Vector3(Math.cos(a) * t / r, y / (h * h), Math.sin(a) * t / r).normalize();
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), nrm));
    parts.push(g.translate(Math.cos(a) * t * r, y, Math.sin(a) * t * r));
  }
  return mergeGeometries(parts)!;
}

/** Stiel: leicht gebogen, unten bauchig; oben ein Ring aus Haut */
function stem(r0: number, r1: number, h: number, bend: number, ring: boolean): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r1, r0, h, 9, 4).translate(0, h / 2, 0);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / h, belly = 1 + Math.sin(Math.min(1, t * 1.8) * Math.PI) * 0.16;
    p.setXYZ(i, p.getX(i) * belly + Math.sin(t * Math.PI) * bend, p.getY(i), p.getZ(i) * belly);
  }
  g.computeVertexNormals();
  if (!ring) return g;
  const skirt = new THREE.CylinderGeometry(r1 * 1.1, r1 * 2.0, h * 0.1, 12, 1, true).translate(Math.sin(0.76 * Math.PI) * bend, h * 0.76, 0);
  return mergeGeometries([g, skirt])!;
}

type Tree = { x: number; y: number };
type Part = [THREE.BufferGeometry, THREE.Material, (t: Tree) => THREE.Color | null];
const jitter = (h: number, s: number, l: number) => (t: Tree): THREE.Color => {
  const k = hash2(Math.floor(t.x * 3), Math.floor(t.y * 3), 17), k2 = hash2(Math.floor(t.x * 3), Math.floor(t.y * 3), 18);
  return new THREE.Color().setHSL(h + (k - 0.5) * 0.035, s, l + (k2 - 0.5) * 0.08);
};

/** Bauteil ohne eigenen Schatten */
const noShadow = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  g.userData.noShadow = true;
  return g;
};

/** Bauteile eines Riesenpilzes je Baumart (5 rot mit Tupfen, 6 blau leuchtend, 7 breiter brauner Schirm) */
export function giantMushroom(variant: number): Part[] {
  const side = THREE.DoubleSide;
  const skin = new THREE.MeshLambertMaterial({ color: 0xe9dfc8, side });
  const top = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true });
  if (variant === 5) {
    const h = 1.95, r = 1.12, ch = 0.82;
    return [
      [stem(0.25, 0.16, h, 0.08, true), skin, () => null],
      [capTop(r, ch, 'dome').translate(0, h - 0.1, 0), top, jitter(0.005, 0.62, 0.42)],
      [noShadow(capGills(r, 0.16, ch).translate(0, h - 0.1, 0)), new THREE.MeshLambertMaterial({ color: 0xf0e2c4, vertexColors: true, side }), () => null],
      [noShadow(capSpots(r, ch, 13, 0.13).translate(0, h - 0.1, 0)), new THREE.MeshLambertMaterial({ color: 0xfbf3e2 }), () => null],
    ];
  }
  if (variant === 6) {
    // schlanke Glocke mit einem zweiten, kleinen Hut daneben; Rand und Lamellen leuchten
    const glow = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, emissive: 0x1d6f9c, emissiveIntensity: 0.75 });
    const gill = new THREE.MeshLambertMaterial({ color: 0x9fe8ff, vertexColors: true, emissive: 0x3fc4f0, emissiveIntensity: 0.9, side });
    const pale = new THREE.MeshLambertMaterial({ color: 0xc4d6e4, emissive: 0x1a3f58, emissiveIntensity: 0.5, side });
    const small = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.scale(0.55, 0.55, 0.55).rotateZ(-0.12).translate(0.62, 0, 0.3);
    const top1 = (): THREE.BufferGeometry => capTop(0.78, 0.95, 'cone', 18).translate(0, 2.05, 0), gl = (): THREE.BufferGeometry => capGills(0.78, 0.1, 0.95, 20).translate(0, 2.05, 0), st = (): THREE.BufferGeometry => stem(0.17, 0.1, 2.15, 0.12, false);
    const dots = capSpots(0.6, 0.8, 9, 0.08).translate(0, 2.12, 0);
    return [
      [mergeGeometries([st(), small(st())])!, pale, () => null],
      [mergeGeometries([top1(), small(top1())])!, glow, jitter(0.56, 0.6, 0.5)],
      [noShadow(mergeGeometries([gl(), small(gl())])!), gill, () => null],
      [noShadow(dots), new THREE.MeshBasicMaterial({ color: 0xbdf3ff }), () => null],
    ];
  }
  const h = 1.6, r = 1.4, ch = 0.46;
  return [
    [stem(0.32, 0.22, h, -0.06, false), skin, () => null],
    [capTop(r, ch, 'flat').translate(0, h - 0.04, 0), top, jitter(0.07, 0.6, 0.43)],
    // helle Warzen auf dem Schirm
    [noShadow(capSpots(r, ch * 1.02, 17, 0.07).translate(0, h - 0.04, 0)), new THREE.MeshLambertMaterial({ color: 0xdfc08a }), () => null],
    [noShadow(capGills(r, 0.22, ch).translate(0, h - 0.04, 0)), new THREE.MeshLambertMaterial({ color: 0xd9bf94, vertexColors: true, side }), () => null],
    // kleiner Schwesterpilz am Fuß
    [mergeGeometries([capTop(0.42, 0.24, 'dome', 12).translate(0.48, 0.55, 0.32)])!, top, jitter(0.07, 0.6, 0.48)],
    [new THREE.CylinderGeometry(0.07, 0.1, 0.58, 8).translate(0.48, 0.29, 0.32), skin, () => null],
  ];
}

/** Leuchtpilz am Boden: drei schlanke Hütchen und ein weicher Lichtfleck darunter */
export function glowshroomParts(): { geo: THREE.BufferGeometry; mat: THREE.Material }[] {
  const heads: [number, number, number, number][] = [[0, 0.3, 0, 0.12], [0.16, 0.2, 0.07, 0.085], [-0.12, 0.17, 0.1, 0.075]];
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const g = dot.getContext('2d')!;
  const grad = g.createRadialGradient(16, 16, 1, 16, 16, 16);
  grad.addColorStop(0, 'rgba(90,190,255,0.36)');
  grad.addColorStop(0.5, 'rgba(70,140,240,0.13)');
  grad.addColorStop(1, 'rgba(60,120,230,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return [
    { geo: mergeGeometries(heads.map(([x, y, z, r]) => new THREE.CylinderGeometry(r * 0.22, r * 0.32, y, 5, 1, true).translate(x, y / 2, z)))!, mat: new THREE.MeshLambertMaterial({ color: 0xcfe6f2, emissive: 0x2a6a8c }) },
    { geo: mergeGeometries(heads.map(([x, y, z, r]) => new THREE.SphereGeometry(r, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.15, 1).translate(x, y - 0.02, z)))!, mat: new THREE.MeshLambertMaterial({ color: 0x7fdcff, emissive: 0x2fb4ee, emissiveIntensity: 0.85 }) },
    { geo: new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2).translate(0, 0.06, 0), mat: new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }) },
  ];
}
