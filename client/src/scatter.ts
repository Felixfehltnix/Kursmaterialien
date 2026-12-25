// Kleinkram, der die Welt belebt, ohne das Spiel zu berühren: Grasbüschel, Blumen und Kiesel auf
// dem Boden (nur Darstellung, deterministisch aus der Karte) und Möwen, die über dem Meer kreisen.

import * as THREE from 'three';
import { chunkedInstances } from './instancing.js';
import { Ground, type MapData, hash2 } from '../../shared/src/index.js';

type GroundY = (x: number, y: number) => number;

/** Rundlicher, unregelmäßiger Stein (mehr Flächen als ein Dodekaeder, Ecken leicht verschoben) */
export function lumpyStone(r: number, seed: number, sx = 1, sy = 1, sz = 1, detail = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + Math.sin(x * 9.1 + seed) * Math.cos(z * 7.3 - seed * 1.3) * 0.13 + Math.sin(y * 11.7 + seed * 2.1) * 0.06;
    p.setXYZ(i, x * k * sx, y * k * sy, z * k * sz);
  }
  g.computeVertexNormals();
  return g;
}

/** Grasbüschel: schmale Halme, die nach außen kippen (Einheitsgröße, Höhe ~0.34) */
function tuftGeometry(blades: number, height: number): THREE.BufferGeometry {
  const v: number[] = [];
  for (let k = 0; k < blades; k++) {
    const a = (k / blades) * Math.PI * 2 + (k % 2) * 0.4;
    const h = height * (0.7 + ((k * 37) % 7) / 20);
    const lean = 0.08 + ((k * 13) % 5) * 0.025;
    const cx = Math.cos(a), cz = Math.sin(a);
    const px = -cz * 0.028, pz = cx * 0.028;
    const bx = cx * 0.03, bz = cz * 0.03;
    v.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, cx * lean, h, cz * lean);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

const FLOWER_COLORS = [0xf4f1e6, 0xf3d25b, 0xe9a0bd, 0xb9a6ef, 0x7fa8e8, 0xe8794e];

/**
 * Bodendetails: auf Wiese, Gras und Heide Büschel und Blumen, auf Fels und Wegen Kiesel. Zellen
 * mit Bäumen, unter Bauwerken und im Wasser bleiben frei. Gibt eine Gruppe zurück.
 */
export function buildScatter(map: MapData, groundY: GroundY): THREE.Group {
  const out = new THREE.Group();
  if (map.indoor) return out;
  const W = map.width, H = map.height;
  const covered = new Uint8Array(W * H);
  for (const t of map.trees) {
    const x = Math.floor(t.x), y = Math.floor(t.y);
    if (x >= 0 && y >= 0 && x < W && y < H) covered[y * W + x] = 1;
  }
  for (const s of map.structures) {
    if (s.w <= 0 || s.h <= 0 || s.kind === 'cable' || s.kind === 'breaker' || s.kind === 'road') continue;
    const centered = s.kind === 'tower' || s.kind === 'fountain' || s.kind === 'windmill' || s.kind === 'burrow' || s.kind === 'mossball' || s.kind === 'pilzthron' || s.kind === 'eyrie' || s.kind === 'anthill' || s.kind === 'mesa' || s.kind === 'ribs' || s.kind === 'rockarch';
    const x0 = Math.floor(centered ? s.x - s.w / 2 : s.x), y0 = Math.floor(centered ? s.y - s.h / 2 : s.y);
    for (let y = Math.max(0, y0); y < Math.min(H, y0 + Math.ceil(s.h) + 1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x0 + Math.ceil(s.w) + 1); x++) covered[y * W + x] = 1;
  }
  const tufts: { x: number; y: number; s: number; r: number; c: THREE.Color }[] = [];
  const flowers: { x: number; y: number; s: number; r: number; c: THREE.Color }[] = [];
  const pebbles: { x: number; y: number; s: number; r: number; c: THREE.Color }[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (covered[i]) continue;
    const g = map.ground[i];
    const walk = map.walkable[i] === 1;
    for (let k = 0; k < 3; k++) {
      const r = hash2(x * 3 + k, y * 5 - k, 901);
      const px = x + 0.12 + hash2(x, y * 7 + k, 902) * 0.76, py = y + 0.12 + hash2(x * 11 + k, y, 903) * 0.76;
      const rot = hash2(x + k, y, 904) * 6.28;
      const shade = hash2(x, y + k * 3, 905);
      if (g === Ground.Grass || g === Ground.Meadow || g === Ground.Moss || g === Ground.Heath || (g === Ground.Forest && walk)) {
        // In der Stadt wächst Gras nur in den Fugen: weniger und kleiner
        const town = !!map.walled || map.id === 'brandungswacht';
        const pT = town ? 0.18 : g === Ground.Heath ? 0.32 : g === Ground.Moss ? 0.25 : 0.42;
        if (r < pT) {
          const c = g === Ground.Heath
            ? new THREE.Color().setHSL(0.17 + shade * 0.05, 0.38, 0.36 + shade * 0.08)
            : g === Ground.Moss ? new THREE.Color().setHSL(0.27, 0.4, 0.27 + shade * 0.06)
              : new THREE.Color().setHSL(0.25 + shade * 0.04, 0.45, 0.32 + shade * 0.1);
          tufts.push({ x: px, y: py, s: (town ? 0.7 : 0.85) + shade * 0.6, r: rot, c });
        } else if (r < pT + (g === Ground.Meadow ? 0.2 : g === Ground.Grass ? 0.07 : g === Ground.Heath ? 0.05 : 0)) {
          const col = FLOWER_COLORS[Math.floor(hash2(x * 5, y * 3 + k, 906) * (g === Ground.Heath ? 3 : FLOWER_COLORS.length))];
          flowers.push({ x: px, y: py, s: 0.8 + shade * 0.5, r: rot, c: new THREE.Color(col) });
        }
      } else if (g === Ground.Steppe || g === Ground.Dune) {
        // vertrocknete Büschel
        if (r < (g === Ground.Steppe ? 0.34 : 0.012)) tufts.push({ x: px, y: py, s: 0.8 + shade * 0.7, r: rot, c: new THREE.Color().setHSL(0.125 + shade * 0.02, 0.45, 0.46 + shade * 0.12) });
      } else if (g === Ground.Rock || g === Ground.Cracked || g === Ground.Sand || (g === Ground.Path && k === 0) || g === Ground.Leaves) {
        const p = g === Ground.Rock ? 0.2 : g === Ground.Leaves ? 0.12 : 0.06;
        if (r < p) {
          const c = g === Ground.Leaves ? new THREE.Color().setHSL(0.27, 0.4, 0.3 + shade * 0.06) : new THREE.Color().setHSL(0.09, 0.06, 0.5 + shade * 0.14);
          (g === Ground.Leaves ? tufts : pebbles).push({ x: px, y: py, s: 0.7 + shade * 0.6, r: rot, c });
        }
      }
    }
  }
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const place = (geo: THREE.BufferGeometry, mat: THREE.Material, list: typeof tufts, color: boolean, shadow = false, lift = 0): void => {
    if (!list.length) return;
    const meshes = chunkedInstances(list, geo, mat, (d, _i, mm) => {
      q.setFromAxisAngle(up, d.r);
      mm.compose(new THREE.Vector3(d.x, groundY(d.x, d.y) - 0.02 + lift, d.y), q, new THREE.Vector3(d.s, d.s, d.s));
      return color ? d.c : null;
    }, { castShadow: shadow });
    out.add(...meshes);
  };
  const grassMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  place(tuftGeometry(7, 0.34), grassMat, tufts, true);
  // Blumen: ein paar Blätter unten, darüber drei Blüten in der Farbe der Pflanze
  place(tuftGeometry(5, 0.2), new THREE.MeshLambertMaterial({ color: 0x5b8f45, side: THREE.DoubleSide }), flowers, false);
  const blossoms = new THREE.BufferGeometry();
  {
    const parts = [[0.03, 0.2, 0.02], [-0.06, 0.17, 0.04], [0.02, 0.15, -0.06]].map(([x, y, z]) => new THREE.IcosahedronGeometry(0.048, 0).translate(x, y, z));
    const v: number[] = [];
    for (const p of parts) {
      const a = p.toNonIndexed().getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++) v.push(a.getX(i), a.getY(i), a.getZ(i));
    }
    blossoms.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    blossoms.computeVertexNormals();
  }
  place(blossoms, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), flowers, true);
  const pebble = new THREE.BufferGeometry();
  {
    const v: number[] = [];
    for (const [x, z, r, sd] of [[0, 0, 0.07, 1], [0.1, 0.06, 0.05, 2], [-0.07, 0.08, 0.04, 3]]) {
      const a = lumpyStone(r, sd, 1.2, 0.6, 1, 0).toNonIndexed().translate(x, r * 0.3, z).getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++) v.push(a.getX(i), a.getY(i), a.getZ(i));
    }
    pebble.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    pebble.computeVertexNormals();
  }
  place(pebble, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), pebbles, true);
  return out;
}

/**
 * Möwen: weiße Vögel mit grauen Flügelspitzen, die in weiten Kreisen über Küste und Meer ziehen,
 * mal flatternd, mal gleitend. Die Gruppe trägt eine tick-Funktion.
 */
export function buildGulls(map: MapData, count: number): THREE.Group {
  const out = new THREE.Group();
  const white = new THREE.MeshLambertMaterial({ color: 0xf6f4ee });
  const grey = new THREE.MeshLambertMaterial({ color: 0x8d949c });
  const beak = new THREE.MeshLambertMaterial({ color: 0xe0b040 });
  const birds: { g: THREE.Group; l: THREE.Object3D; r: THREE.Object3D; cx: number; cz: number; rad: number; h: number; sp: number; ph: number }[] = [];
  const wingGeo = (side: number): THREE.BufferGeometry => {
    // Flügel mit Knick: innen breit, außen spitz
    const v = [0, 0, -0.07, 0, 0, 0.09, side * 0.32, 0.03, 0.04, 0, 0, -0.07, side * 0.32, 0.03, 0.04, side * 0.3, 0.03, -0.06];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return g;
  };
  const tipGeo = (side: number): THREE.BufferGeometry => {
    const v = [side * 0.3, 0, -0.06, side * 0.32, 0, 0.04, side * 0.58, -0.02, -0.04];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return g;
  };
  for (let k = 0; k < count; k++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6).scale(0.8, 0.75, 2.0), white);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), white);
    head.position.set(0, 0.04, 0.2);
    const b = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.08, 4).rotateX(Math.PI / 2), beak);
    b.position.set(0, 0.03, 0.29);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 4).rotateX(-Math.PI / 2).scale(1, 0.3, 1), white);
    tail.position.set(0, 0, -0.24);
    const l = new THREE.Group(), r = new THREE.Group();
    for (const [w, side] of [[l, 1], [r, -1]] as const) {
      const wm = new THREE.Mesh(wingGeo(side), white);
      const tm = new THREE.Mesh(tipGeo(side), grey);
      wm.material.side = THREE.DoubleSide;
      grey.side = THREE.DoubleSide;
      w.add(wm, tm);
      w.position.set(side * 0.05, 0.02, 0);
    }
    g.add(body, head, b, tail, l, r);
    g.scale.setScalar(0.9);
    out.add(g);
    birds.push({
      g, l, r,
      cx: map.width * (0.2 + hash2(k, 1, 77) * 0.6),
      cz: map.height * (0.2 + hash2(k, 2, 77) * 0.6),
      rad: 6 + hash2(k, 3, 77) * 12,
      h: 6 + hash2(k, 4, 77) * 4,
      sp: (0.00012 + hash2(k, 5, 77) * 0.0001) * (k % 2 ? 1 : -1),
      ph: hash2(k, 6, 77) * 6.28,
    });
  }
  out.userData.tick = (time: number): void => {
    for (const b of birds) {
      const a = time * b.sp + b.ph;
      const x = b.cx + Math.cos(a) * b.rad, z = b.cz + Math.sin(a) * b.rad * 0.7;
      b.g.position.set(x, b.h + Math.sin(time * 0.0009 + b.ph) * 0.6, z);
      // in Flugrichtung drehen und in die Kurve legen
      const dx = -Math.sin(a) * Math.sign(b.sp), dz = Math.cos(a) * 0.7 * Math.sign(b.sp);
      b.g.rotation.set(0, Math.atan2(dx, dz), -Math.sign(b.sp) * 0.25);
      // Flattern in Schüben, dazwischen gleiten
      const burst = Math.sin(time * 0.0007 + b.ph * 3) > 0.2;
      const flap = burst ? Math.sin(time * 0.016 + b.ph) * 0.55 : 0.08;
      b.l.rotation.z = flap;
      b.r.rotation.z = -flap;
    }
  };
  return out;
}
