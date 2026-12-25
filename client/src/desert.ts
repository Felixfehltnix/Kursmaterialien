// Wüste: Palmen, Kakteen, Schirmakazien und tote Bäume (Baumarten 8–11), Kleinkram im Sand,
// Tafelberge und Felsbögen aus geschichtetem Sandstein, ein Riesengerippe und die Ameisenhügel.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Structure, hash2 } from '../../shared/src/index.js';
import { COLORS, Parts } from './parts.js';
import { lumpyStone } from './scatter.js';

Object.assign(COLORS, {
  antSoil: 0xb4753f,
  antSoilLight: 0xcb8f52,
  antSoilDark: 0x8a5429,
  ribBone: 0xf0e6cc,
  ribBoneDark: 0xd2c2a0,
});

const flatten = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute('uv');
  n.computeVertexNormals();
  return n;
};
/** Geometrie einfarbig einfärben (Eckfarben), damit mehrere Farben in einem Mesh Platz haben */
const tint = (g: THREE.BufferGeometry, color: number, shade: (y: number) => number = () => 1): THREE.BufferGeometry => {
  const n = flatten(g), c = new THREE.Color(color), p = n.getAttribute('position') as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const s = shade(p.getY(i));
    col.set([c.r * s, c.g * s, c.b * s], i * 3);
  }
  n.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return n;
};
/** Ast oder Stamm entlang einer Punktfolge */
const limb = (pts: [number, number, number][], r0: number, r1: number, seg = 6): THREE.BufferGeometry[] => {
  const out: THREE.BufferGeometry[] = [];
  const n = pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = new THREE.Vector3(...pts[i]), b = new THREE.Vector3(...pts[i + 1]), d = b.clone().sub(a), len = d.length();
    const g = new THREE.CylinderGeometry(r0 + ((r1 - r0) * (i + 1)) / n, r0 + ((r1 - r0) * i) / n, len * 1.06, seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    const m = a.add(b).multiplyScalar(0.5);
    out.push(g.translate(m.x, m.y, m.z));
  }
  return out;
};

/** Kaktussäule mit Rippen und runder Kuppe */
function column(r: number, h: number): THREE.BufferGeometry {
  const pts = [new THREE.Vector2(r * 0.86, 0), new THREE.Vector2(r, h * 0.3), new THREE.Vector2(r, h * 0.8), new THREE.Vector2(r * 0.8, h * 0.93), new THREE.Vector2(r * 0.4, h * 0.99), new THREE.Vector2(0.001, h)];
  const g = new THREE.LatheGeometry(pts, 14);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.cos(a * 7) * 0.13;
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
  }
  return g;
}

/** Palmwedel: gebogenes, gefiedertes Blatt, das nach außen überhängt */
function frond(len: number, droop: number): THREE.BufferGeometry {
  const v: number[] = [];
  const n = 7;
  const at = (t: number): [number, number] => [t * len * (1 - droop * t * 0.25), Math.sin(t * 1.9) * 0.28 - t * t * droop];
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, [x0, y0] = at(t0), [x1, y1] = at(t1);
    const w = Math.sin(Math.min(1, t0 * 0.9 + 0.14) * Math.PI) * 0.3 * len * 0.72;
    for (const s of [-1, 1]) {
      // jede Fieder ein Dreieck, das nach außen hängt
      v.push(x0, y0, 0, x1, y1, 0, x0 + (x1 - x0) * 1.5, y0 - w * 0.45, s * w);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

/** leichte Farbabweichung von Baum zu Baum */
export function sunTint(t: { x: number; y: number }): THREE.Color {
  const k = hash2(Math.floor(t.x * 3), Math.floor(t.y * 3), 27);
  return new THREE.Color().setRGB(0.88 + k * 0.2, 0.9 + hash2(Math.floor(t.x * 3), Math.floor(t.y * 3), 28) * 0.16, 0.86 + k * 0.14);
}

/** Bauteile je Baumart: 8 Palme, 9 Säulenkaktus, 10 Schirmakazie, 11 toter Baum */
export function desertTree(variant: number): [THREE.BufferGeometry, THREE.Material][] {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  const parts: THREE.BufferGeometry[] = [];
  if (variant === 8) {
    const trunk: [number, number, number][] = [[0, 0, 0], [0.06, 0.6, 0], [0.18, 1.2, 0.02], [0.36, 1.8, 0.03], [0.5, 2.3, 0.03]];
    parts.push(...limb(trunk, 0.15, 0.09, 8).map((g, i) => tint(g, i % 2 ? 0x9a7448 : 0x87633c)));
    for (let k = 0; k < 6; k++) parts.push(tint(new THREE.TorusGeometry(0.135 - k * 0.008, 0.02, 4, 8).rotateX(Math.PI / 2).translate(0.02 + (k * k) * 0.0145, 0.3 + k * 0.36, 0), 0x6d4e2c));
    for (let k = 0; k < 11; k++) parts.push(tint(frond(k % 2 ? 1.15 : 1.3, k % 2 ? 0.35 : 0.95).rotateY((k / 11) * Math.PI * 2).translate(0.5, 2.3 + (k % 2) * 0.05, 0.03), k % 2 ? 0x6fae45 : 0x4f8d38, (y) => 0.72 + Math.max(0, y - 1.6) * 0.42));
    for (let k = 0; k < 4; k++) parts.push(tint(new THREE.IcosahedronGeometry(0.085, 1).translate(0.5 + Math.cos(k * 1.7) * 0.13, 2.18, 0.03 + Math.sin(k * 1.7) * 0.13), 0x7a4e26));
  } else if (variant === 9) {
    const green = 0x5c9a58, shade = (y: number): number => 0.72 + Math.min(0.42, y * 0.2);
    parts.push(tint(column(0.24, 2.1), green, shade));
    for (const [s, y, len, rot] of [[1, 0.75, 0.85, 0.25], [-1, 1.05, 0.6, -0.3]] as const) {
      const arm = mergeGeometries([flatten(column(0.15, len).translate(s * 0.5, y + 0.08, 0)), flatten(new THREE.CylinderGeometry(0.14, 0.14, 0.44, 8).rotateZ(Math.PI / 2).translate(s * 0.3, y + 0.1, 0)), flatten(new THREE.SphereGeometry(0.15, 8, 6).translate(s * 0.5, y + 0.1, 0))])!;
      parts.push(tint(arm.rotateY(rot), green, shade));
    }
    // Stacheln und rosa Blüten
    for (let k = 0; k < 30; k++) {
      const a = (Math.floor(k * 2.3) / 7) * Math.PI * 2, y = 0.25 + (k / 30) * 1.7;
      parts.push(tint(new THREE.ConeGeometry(0.012, 0.09, 3).rotateZ(-Math.PI / 2).translate(0.29, y, 0).rotateY(a), 0xf4ecd0));
    }
    for (const [x, y, z] of [[0.03, 2.13, 0.05], [0.12, 2.06, -0.08], [-0.46, 1.74, 0.12]]) parts.push(tint(new THREE.IcosahedronGeometry(0.075, 0).translate(x, y, z), 0xf07aa0));
  } else if (variant === 10) {
    const bark = 0x7a5a3c;
    for (const l of [limb([[0, 0, 0], [0.05, 0.6, 0], [-0.03, 1.05, 0.02]], 0.16, 0.11), limb([[-0.03, 1.0, 0], [0.4, 1.55, 0.1], [0.75, 1.9, 0.12]], 0.09, 0.04), limb([[-0.03, 1.0, 0], [-0.42, 1.5, -0.1], [-0.78, 1.85, -0.18]], 0.09, 0.04), limb([[0, 1.02, 0], [0.02, 1.6, -0.35], [0.05, 1.9, -0.55]], 0.07, 0.03)]) parts.push(...l.map((g) => tint(g, bark)));
    // flache Schirme aus Laub in Etagen
    for (const [x, y, z, r, i] of [[0, 2.08, -0.05, 0.95, 0], [0.75, 1.95, 0.12, 0.6, 1], [-0.78, 1.92, -0.15, 0.62, 2], [0.15, 1.98, 0.5, 0.5, 3], [0.05, 2.24, -0.35, 0.55, 4]] as const) parts.push(tint(lumpyStone(r, i * 2.1, 1, 0.24, 0.85, 2).translate(x, y, z), i % 2 ? 0x8fa04a : 0x7c9040, (yy) => 0.62 + Math.max(0, yy - 1.8) * 0.95));
  } else {
    const wood = 0xa08a6e;
    for (const l of [limb([[0, 0, 0], [0.04, 0.55, 0.02], [-0.06, 1.1, 0], [0.06, 1.6, 0.04], [0.02, 2.0, 0]], 0.15, 0.03), limb([[-0.02, 0.9, 0], [0.38, 1.2, 0.1], [0.5, 1.6, 0.06]], 0.07, 0.02), limb([[-0.04, 1.1, 0], [-0.4, 1.35, -0.1], [-0.72, 1.4, -0.14]], 0.06, 0.018), limb([[0.36, 1.18, 0.1], [0.66, 1.22, 0.18]], 0.035, 0.014), limb([[0.05, 1.5, 0.03], [-0.2, 1.85, 0.14]], 0.04, 0.014)]) parts.push(...l.map((g) => tint(g, wood, (y) => 0.78 + y * 0.12)));
  }
  return [[mergeGeometries(parts)!, mat]];
}

type Decor = { geo: THREE.BufferGeometry; mat: THREE.Material; color?: (i: number) => THREE.Color };

/** Kleinkram im Sand: Sandsteinbrocken, trockene Büschel, Kugelkakteen, Knochen */
export function desertDecor(): Record<string, Decor[]> {
  const vc = (): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  const grass: number[] = [];
  for (let k = 0; k < 15; k++) {
    const a = k * 2.39996, l = 0.1 + (k % 4) * 0.06, h = 0.3 + ((k * 5) % 7) * 0.035, c = Math.cos(a), s = Math.sin(a);
    grass.push(-s * 0.022, 0, c * 0.022, s * 0.022, 0, -c * 0.022, c * l, h, s * l);
  }
  const tuft = new THREE.BufferGeometry();
  tuft.setAttribute('position', new THREE.Float32BufferAttribute(grass, 3));
  const ball = new THREE.SphereGeometry(0.25, 14, 8).scale(1, 0.85, 1);
  {
    const p = ball.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const k = 1 + Math.cos(Math.atan2(p.getZ(i), p.getX(i)) * 7) * 0.1;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) + 0.17, p.getZ(i) * k);
    }
  }
  const spikes = Array.from({ length: 20 }, (_, k) => tint(new THREE.ConeGeometry(0.01, 0.1, 3).translate(0, 0.27, 0).rotateZ(-0.35 - (k % 3) * 0.42).rotateY(((k * 3) % 7) / 7 * Math.PI * 2 + (k > 9 ? 0.45 : 0)).translate(0, 0.16, 0), 0xf6eed2));
  const bones = [
    tint(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6).rotateZ(Math.PI / 2).translate(0, 0.04, 0.14), 0xeee3c8),
    ...[-0.25, 0.25].flatMap((x) => [0.03, -0.03].map((z) => tint(new THREE.IcosahedronGeometry(0.045, 0).translate(x, 0.05, 0.14 + z), 0xf4ead2))),
    // Schädel mit Hörnern
    tint(new THREE.SphereGeometry(0.13, 9, 7).scale(0.9, 0.8, 1.05).translate(0, 0.12, -0.12), 0xf4ead2),
    tint(new THREE.BoxGeometry(0.13, 0.09, 0.17).translate(0, 0.07, 0.02), 0xe6d9ba),
    ...[-1, 1].flatMap((s) => [tint(new THREE.ConeGeometry(0.035, 0.22, 5).rotateZ(-s * 1.0).translate(s * 0.19, 0.2, -0.15), 0xcdb98e), tint(new THREE.SphereGeometry(0.032, 6, 5).translate(s * 0.055, 0.13, -0.005), 0x2a1e14)]),
  ];
  return {
    sandrock: [
      {
        geo: (() => {
          const g = mergeGeometries([flatten(lumpyStone(0.55, 4, 1.15, 0.85, 1, 2).translate(0, 0.28, 0)), flatten(lumpyStone(0.3, 7, 1, 0.8, 1).translate(0.46, 0.12, 0.2))])!;
          return tint(g, 0xffffff, (y) => 0.82 + Math.sin(y * 17) * 0.1 + y * 0.18);
        })(),
        mat: new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true }),
        color: (i) => new THREE.Color().setHSL(0.065 + hash2(i, 21, 2) * 0.02, 0.46, 0.5 + hash2(i, 22, 2) * 0.07),
      },
    ],
    drygrass: [{ geo: tint(tuft, 0xffffff, (y) => 0.7 + y), mat: vc(), color: (i) => new THREE.Color().setHSL(0.12, 0.44, 0.44 + hash2(i, 23, 2) * 0.12) }],
    cactusball: [{ geo: mergeGeometries([tint(ball, 0x6aa85c, (y) => 0.68 + y * 1.0), ...spikes, tint(new THREE.IcosahedronGeometry(0.06, 0).translate(0, 0.41, 0), 0xf4587f), tint(new THREE.IcosahedronGeometry(0.045, 0).translate(0.08, 0.38, 0.04), 0xffd05a)])!, mat: vc() }],
    bones: [{ geo: mergeGeometries(bones)!, mat: vc() }],
  };
}

// ---------------------------------------------------------------- Große Bauwerke

/** Geschichteter Sandstein als eigenes Mesh: `profile` gibt je Höhe den Radius, die Schichten sind Farbbänder. */
function strata(r: number, h: number, seed: number, profile: (t: number) => number, sx = 1, sz = 1): THREE.BufferGeometry {
  const rings = Math.max(8, Math.round(h * 5)), seg = 22, v: number[] = [], c: number[] = [];
  const band = ['#c98552', '#b56b40', '#d9a06a', '#a85c37', '#c4794a', '#e0b07c'].map((x) => new THREE.Color(x));
  const at = (i: number, k: number): THREE.Vector3 => {
    const t = i / rings, a = (k / seg) * Math.PI * 2;
    const lump = 1 + Math.sin(a * 3 + seed) * 0.1 + Math.sin(a * 5 - seed * 2) * 0.06 + (hash2(k % seg, i, seed * 10) - 0.5) * 0.07;
    // Schichten springen abwechselnd vor und zurück
    const step = 1 + (Math.floor(t * h * 2.6 + seed) % 2 ? 0.045 : -0.02);
    const q = r * profile(t) * lump * step;
    return new THREE.Vector3(Math.cos(a) * q * sx, t * h + (i === rings ? 0 : (hash2(k % seg, i, seed * 10 + 1) - 0.5) * 0.06), Math.sin(a) * q * sz);
  };
  const push = (p: THREE.Vector3, col: THREE.Color, s: number): void => {
    v.push(p.x, p.y, p.z);
    c.push(col.r * s, col.g * s, col.b * s);
  };
  for (let i = 0; i < rings; i++) for (let k = 0; k < seg; k++) {
    const a = at(i, k), b = at(i, k + 1), d = at(i + 1, k), e = at(i + 1, k + 1);
    const col = band[Math.floor((i / rings) * h * 2.6 + seed) % band.length], s = 0.86 + (i / rings) * 0.16 + hash2(k, i, 5) * 0.06;
    for (const p of [a, d, b, b, d, e]) push(p, col, s);
  }
  // flache Kuppe
  const top = new THREE.Vector3(0, h + 0.05, 0);
  for (let k = 0; k < seg; k++) for (const p of [at(rings, k), top, at(rings, k + 1)]) push(p, band[5], 1.02);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}
const strataMat = (): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true });
function addMesh(P: Parts, geo: THREE.BufferGeometry, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(geo, strataMat());
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  P.extra.push(m);
  return m;
}

/** Tafelberg: gestufter Sandsteinfels, daneben kleinere Türme. (x, y) ist die Mitte. */
function mesa(P: Parts, s: Structure, base: number): void {
  const r = s.w / 2, seed = (s.x * 1.7 + s.y * 0.9) % 6;
  const h = 1.5 + r * 0.75;
  const geos = [strata(r * 0.92, h, seed, (t) => 1 - 0.16 * t - 0.12 * Math.max(0, Math.sin(t * 9)))];
  for (let k = 0; k < 2; k++) {
    const a = seed + k * 2.3;
    geos.push(strata(r * 0.4, h * (0.4 + k * 0.14), seed + k + 1, (t) => 1 - 0.3 * t).translate(Math.cos(a) * r * 0.86, 0, Math.sin(a) * r * 0.86));
  }
  const m = addMesh(P, mergeGeometries(geos)!, s.x, base - 0.3, s.y);
  // hohe Felsen werden durchscheinend, wenn man dahinter steht
  (m.material as THREE.Material).transparent = true;
  m.userData.fade = { x0: s.x - r, y0: s.y - h * 1.15 - r * 0.4, x1: s.x + r, y1: s.y - r * 0.4 };
  m.userData.fadeTo = 0.45;
}

/** Felsbogen: zwei Pfeiler und ein geschwungener Sturz, unter dem man hindurchgeht. */
function rockArch(P: Parts, s: Structure, base: number): void {
  const half = s.w / 2 - 0.4, geos: THREE.BufferGeometry[] = [];
  for (const sd of [-1, 1]) geos.push(strata(1.05, 2.5, sd + 2, (t) => 1.1 - 0.42 * t, 1, 0.85).translate(sd * half, 0, 0));
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = Math.PI * t;
    const g = lumpyStone(0.72 + Math.sin(a) * 0.12, i * 1.3, 1.1, 0.8, 0.95, 1);
    geos.push(tint(g, i % 2 ? 0xc98552 : 0xb9734a, (y) => 0.92 + y * 0.12).translate(-Math.cos(a) * half, 2.35 + Math.sin(a) * 1.35, 0));
  }
  const flat = geos.map((g) => {
    const f = g.index ? g.toNonIndexed() : g;
    f.deleteAttribute('uv');
    return f;
  });
  const m = addMesh(P, mergeGeometries(flat)!, s.x, base - 0.2, s.y);
  (m.material as THREE.Material).transparent = true;
  m.userData.fade = { x0: s.x - half, y0: s.y - 4, x1: s.x + half, y1: s.y + 0.8 };
  m.userData.fadeTo = 0.35;
}

/** Riesengerippe: Wirbelsäule in der Mitte oben, sechs Rippenpaare als Bögen, im Westen der Schädel. */
function ribs(P: Parts, s: Structure, base: number): void {
  const x = s.x, z = s.y;
  const R = new Parts();
  for (let k = 0; k < 6; k++) {
    const px = x - 5 + k * 2.1 + 0.5, w = 3.1 - Math.abs(k - 2) * 0.27, h = 3.1 - Math.abs(k - 2) * 0.34;
    for (const sd of [-1, 1]) {
      const pts: [number, number, number][] = [];
      for (let i = 0; i <= 7; i++) {
        const a = (i / 7) * Math.PI * 0.56;
        pts.push([px + Math.sin(a) * 0.35, base - 0.15 + Math.cos(a * 0.9) * h, z + sd * Math.sin(a) * w]);
      }
      for (const g of limb(pts, 0.2, 0.09, 7)) R.add(k % 2 ? 'ribBone' : 'ribBoneDark', g, 0, 0, 0);
    }
  }
  for (let k = 0; k < 14; k++) {
    const px = x - 5.6 + k * 0.9, h = 3.15 - Math.abs(k - 5) * 0.16;
    R.add('ribBone', new THREE.CylinderGeometry(0.3, 0.3, 0.62, 8).rotateZ(Math.PI / 2), px, base + h, z);
    R.add('ribBoneDark', new THREE.ConeGeometry(0.13, 0.55, 5), px, base + h + 0.45, z, 0, 0, 0.35);
  }
  const top = R.finish(true);
  top.userData.fade = { x0: x - 6, y0: z - 5, x1: x + 7, y1: z + 1.5 };
  top.userData.fadeTo = 0.4;
  P.extra.push(top);
  // Schädel, halb im Sand versunken, mit langen Reißzähnen
  const sx = x - 8;
  P.add('ribBone', lumpyStone(1.35, 3, 1.05, 0.8, 0.95, 2), sx + 0.35, base + 0.85, z);
  P.add('ribBone', lumpyStone(0.85, 5, 1.35, 0.6, 0.8, 1), sx - 0.95, base + 0.5, z);
  for (const sd of [-1, 1]) {
    P.add('hole', new THREE.SphereGeometry(0.34, 10, 8).scale(1, 0.85, 0.5), sx - 0.25, base + 1.2, z + sd * 0.95);
    for (let k = 0; k < 4; k++) P.add('ribBoneDark', new THREE.ConeGeometry(0.1, k ? 0.36 : 0.72, 5).rotateX(Math.PI), sx - 1.75 + k * 0.42, base + 0.2, z + sd * 0.55);
    for (const g of limb([[sx + 0.6, base + 1.5, z + sd * 0.7], [sx + 1.1, base + 2.1, z + sd * 1.4], [sx + 0.8, base + 2.9, z + sd * 1.8]], 0.26, 0.05, 7)) P.add('ribBoneDark', g, 0, 0, 0);
  }
}

/** Ameisenhügel: hoher, zerklüfteter Kegel mit Nebentürmen und Löchern; variant 1 = großer Eingang vorn. */
function anthill(P: Parts, s: Structure, base: number): void {
  const r = s.w / 2, big = s.variant === 1, h = big ? r * 1.35 : r * 1.55;
  const cone = (rr: number, hh: number, seed: number): THREE.BufferGeometry => {
    const g = new THREE.ConeGeometry(rr, hh, big ? 44 : 26, big ? 20 : 12).toNonIndexed().translate(0, hh / 2, 0);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / hh, a = Math.atan2(p.getZ(i), p.getX(i));
      // unten ausladend, oben stumpf, mit senkrechten Furchen
      const k = (1 + Math.sin(a * 5 + seed) * 0.1 + Math.sin(a * 9 - seed + y * 6) * 0.06 + Math.sin(y * 21 + seed) * 0.03) * (1 + Math.sin(y * Math.PI) * 0.2);
      // feine Körnung; gleiche Ecke, gleicher Versatz
      const grit = 1 + (hash2(Math.round(a * 40), Math.round(y * 200), 31) - 0.5) * 0.07;
      const add = y > 0.85 ? rr * 0.12 : 0, q = Math.hypot(p.getX(i), p.getZ(i)) || 1;
      p.setXYZ(i, p.getX(i) * k * grit + (p.getX(i) / q) * add, Math.min(p.getY(i), hh * 0.93), p.getZ(i) * k * grit + (p.getZ(i) / q) * add);
    }
    g.computeVertexNormals();
    return g;
  };
  const body = new Parts();
  body.add('antSoil', cone(r, h, s.x), s.x, base - 0.15, s.y - (big ? r * 0.12 : 0));
  body.add('antSoilLight', cone(r * 0.46, h * 0.62, s.y), s.x - r * 0.62, base - 0.1, s.y + r * 0.2);
  body.add('antSoilDark', cone(r * 0.4, h * 0.5, s.y + 2), s.x + r * 0.66, base - 0.1, s.y + r * 0.12);
  if (big) body.add('antSoilLight', cone(r * 0.34, h * 0.44, s.y + 4), s.x + r * 0.42, base - 0.1, s.y - r * 0.6);
  // Kegelmaterial soll in der Sonne nicht spiegelglatt wirken: Erdklumpen darauf
  for (let k = 0; k < (big ? 34 : 14); k++) {
    const a = k * 2.39996, y = ((k * 0.618) % 1) * 0.8, q = r * (1 - y) * 1.08;
    body.add(k % 3 ? 'antSoilLight' : 'antSoilDark', lumpyStone(0.12 + (k % 4) * 0.05 * (big ? 1.6 : 1), k, 1, 0.8, 1, 0), s.x + Math.cos(a) * q, base + y * h * 0.95, s.y + Math.sin(a) * q - (big ? r * 0.12 : 0));
  }
  const g = body.finish(true);
  g.userData.fade = { x0: s.x - r * 0.8, y0: s.y - h - r * 0.3, x1: s.x + r * 0.8, y1: s.y - r * 0.35 };
  g.userData.fadeTo = 0.4;
  P.extra.push(g);
  if (big) {
    // Eingang: dunkles Maul mit wulstigem Rand, zwei Reihen Zangenpfosten links und rechts
    const z = s.y + r * 0.98;
    for (const [da, y] of [[-0.75, 0.42], [0.62, 0.55], [-0.3, 0.68], [1.0, 0.3]] as const) P.add('hole', new THREE.SphereGeometry(0.34, 10, 8).scale(1, 1, 0.5), s.x + Math.sin(da) * r * (1 - y) * 1.12, base + y * h, s.y - r * 0.12 + Math.cos(da) * r * (1 - y) * 1.12, da, -0.5);
    P.add('antSoilDark', new THREE.TorusGeometry(1.25, 0.36, 9, 22).scale(1, 1.12, 1), s.x, base + 1.0, z - 0.25);
    P.add('hole', new THREE.CircleGeometry(1.25, 22).scale(1, 1.12, 1), s.x, base + 1.0, z - 0.2);
    for (const sd of [-1, 1]) for (const gg of limb([[s.x + sd * 1.5, base, z + 0.2], [s.x + sd * 1.95, base + 1.3, z + 0.35], [s.x + sd * 1.15, base + 2.6, z + 0.6]], 0.24, 0.05, 7)) P.add('ribBone', gg, 0, 0, 0);
  } else {
    const a = (s.face ?? 0) * 0.6;
    // viele kleine Löcher, unregelmäßig verteilt
    for (const [da, y, q] of [[a + 0.25, 0.16, 0.24], [a + 0.95, 0.34, 0.13], [a - 0.35, 0.5, 0.11], [a - 1.1, 0.24, 0.15], [a + 0.5, 0.66, 0.1], [a - 0.8, 0.7, 0.09]] as const) P.add('hole', new THREE.SphereGeometry(r * q * 0.7, 9, 7).scale(1, 1, 0.55), s.x + Math.sin(da) * r * (1 - y) * 1.08, base + y * h, s.y + Math.cos(da) * r * (1 - y) * 1.08, da, -0.4);
  }
  // ausgeworfene Körner ringsum
  for (let k = 0; k < (big ? 22 : 10); k++) {
    const b = k * 2.4 + s.x, d = r * (1.12 + (k % 4) * 0.09);
    if (big && Math.sin(b) > 0.8) continue;
    P.add(k % 2 ? 'antSoil' : 'antSoilLight', lumpyStone(0.1 + (k % 3) * 0.04, k, 1, 0.8, 1, 0), s.x + Math.cos(b) * d, base + 0.03, s.y + Math.sin(b) * d);
  }
}

export const DESERT_BUILDERS: Partial<Record<Structure['kind'], (P: Parts, s: Structure, base: number, heightAt: (x: number, y: number) => number) => void>> = {
  mesa, rockarch: rockArch, ribs, anthill,
};
