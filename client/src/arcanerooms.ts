// Innenräume in Sternfall: Halle der Sternwarte, Trankstube und Stabmacherei mit ihrer Einrichtung.

import * as THREE from 'three';
import type { Structure } from '../../shared/src/index.js';
import { crystal, lancet, lit, shine, star } from './arcane.js';
import { type Parts, pixelTexture } from './parts.js';

type Tick = (t: number) => void;
/** Farben der Elemente: Feuer, Frost, Blitz, dazu Violett */
const HUES: [number, number][] = [[0xff9a5c, 0xc0401a], [0x8fd8ff, 0x1c5aa8], [0xffe27a, 0xb08010], [0xc9a2ff, 0x6a34c0]];

let chartTex: THREE.Texture | null = null;
/** Sternkarte: Nachthimmel mit Sternbildern */
function chart(): THREE.Texture {
  return (chartTex ??= pixelTexture(96, 56, (g) => {
    g.fillStyle = '#1a1c44';
    g.fillRect(0, 0, 96, 56);
    for (let y = 0; y < 56; y++) for (let x = 0; x < 96; x++) {
      const band = Math.abs(y - 28 - Math.sin(x * 0.06) * 12), k = (Math.imul(x * 73 + y * 151, 2654435761) >>> 0) / 4294967296;
      if (band < 9 && k > 0.45 + band * 0.045) { g.fillStyle = k > 0.8 ? '#4a4288' : '#2c2a62'; g.fillRect(x, y, 1, 1); }
      if (k > 0.985) { g.fillStyle = '#aeb8ea'; g.fillRect(x, y, 1, 1); }
    }
    // Schaf, Stab und Krone als Sternbilder
    const figs: [number, number][][] = [[[10, 34], [16, 28], [26, 27], [33, 31], [30, 38], [20, 40], [10, 34]], [[44, 44], [50, 32], [55, 20], [52, 13], [58, 10], [61, 16], [55, 20]], [[70, 36], [72, 24], [77, 31], [81, 21], [85, 31], [90, 24], [89, 37], [70, 36]]];
    for (const f of figs) {
      for (let k = 0; k < f.length - 1; k++) {
        const [a, b] = f[k], [c, d] = f[k + 1], n = Math.max(Math.abs(c - a), Math.abs(d - b));
        g.fillStyle = '#7f86c8';
        for (let i = 0; i <= n; i += 2) g.fillRect(Math.round(a + ((c - a) * i) / n), Math.round(b + ((d - b) * i) / n), 1, 1);
      }
      for (const [x, y] of f) { g.fillStyle = '#ffe9a8'; g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); }
    }
  }));
}

/** Wände: variant 0 = Halle der Sternwarte, 1 = Trankstube, 2 = Stabmacherei; face = Spalte der Tür */
function arcroom(P: Parts, s: Structure): void {
  const v = s.variant ?? 0, hall = v === 0, x0 = s.x, z0 = s.y, x1 = s.x + s.w, z1 = s.y + s.h, door = x0 + (s.face ?? 5);
  const wall = hall ? 'moonStone' : v === 1 ? 'plaster0' : 'plaster1', cap = hall ? 'moonTrim' : 'violetDark';
  const HIGH = hall ? 5 : 3.2, LOW = hall ? 2.6 : 2.4;
  P.block(wall, x0, z0, x1, z0 + 1, -0.2, HIGH);
  P.block(cap, x0, z0, x1, z0 + 1.06, HIGH, HIGH + 0.14);
  for (const [a, b] of [[x0, x0 + 1], [x1 - 1, x1]]) {
    P.block(wall, a, z0 + 1, b, z1, -0.2, LOW);
    P.block(cap, a - 0.02, z0 + 1, b + 0.02, z1, LOW, LOW + 0.1);
  }
  for (const [a, b] of [[x0, door], [door + 1, x1]]) {
    P.block(wall, a, z1 - 1, b, z1, -0.2, 0.45);
    P.block(cap, a, z1 - 1.02, b, z1, 0.45, 0.53);
  }
  for (const x of [door - 0.12, door + 1.12]) {
    P.block(cap, x - 0.13, z1 - 1, x + 0.13, z1 - 0.74, 0, 1.3);
    const c = crystal(0.12, 0.46);
    c.position.set(x, 1.66, z1 - 0.87);
    P.extra.push(c);
    shine(P.extra, x, 1.66, z1 - 0.87, 1.2, 0.45);
  }
  if (hall) {
    P.block('moonTrim', x0 + 1, z0 + 1, x1 - 1, z0 + 1.07, 0, 0.45);
    const cx = (x0 + x1) / 2;
    // Sternkarte in goldenem Rahmen, hinter dem Fernrohr
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 2.95), new THREE.MeshBasicMaterial({ map: chart() }));
    m.position.set(cx, 3.1, z0 + 1.1);
    P.extra.push(m);
    for (const k of [-1, 1]) {
      P.box('gold', cx, 3.1 + k * 1.53, z0 + 1.08, 5.4, 0.14, 0.16);
      P.box('gold', cx + k * 2.62, 3.1, z0 + 1.08, 0.14, 3.2, 0.16);
    }
    for (const d of [3.3, 5.6, 7.9, 10.2]) for (const k of [-1, 1]) {
      P.block('moonTrim', cx + k * d - 0.14, z0 + 1, cx + k * d + 0.14, z0 + 1.2, 0, HIGH - 0.3);
      P.block('moonTrim', cx + k * d - 0.24, z0 + 1, cx + k * d + 0.24, z0 + 1.3, HIGH - 0.4, HIGH);
    }
    for (const d of [4.45, 6.75, 9.05]) for (const k of [-1, 1]) lancet(P, cx + k * d, 2.45, z0 + 1, 0.95, 2.05, 0, 0xa9d8ff);
    // Banner an den Seitenwänden
    for (const z of [z0 + 9.5, z0 + 14]) for (const [x, k] of [[x0 + 1.03, 1], [x1 - 1.03, -1]]) {
      P.box('violetCloth', x, 1.45, z, 0.04, 1.7, 1.05);
      P.box('gold', x + k * 0.01, 0.62, z, 0.05, 0.08, 1.05);
      P.add('gold', new THREE.OctahedronGeometry(0.24, 0), x, 1.55, z);
    }
    return;
  }
  // Läden: Fachwerk, Balken, Fenster mit warmem Licht
  for (let x = x0 + 1; x <= x1 - 1; x += (s.w - 2) / 4) P.block('timber', x - 0.09, z0 + 1, x + 0.09, z0 + 1.08, 0, HIGH);
  P.block('timber', x0 + 1, z0 + 1, x1 - 1, z0 + 1.1, 2.25, 2.4);
  for (let z = z0 + 3; z < z1 - 1; z += 2.4) for (const [a, b] of [[x0 + 1, x0 + 1.07], [x1 - 1.07, x1 - 1]]) P.block('timber', a, z - 0.09, b, z + 0.09, 0, LOW);
  P.block(v === 1 ? 'violetCloth' : 'wood', x0 + 1, z0 + 1, x1 - 1, z0 + 1.05, 0, 0.9);
  const cx = (x0 + x1) / 2;
  star(P, cx, 2.82, z0 + 1.02, 0.34);
}

/** Das große Fernrohr auf seinem Sockel; aus dem Okular fällt Sternenlicht auf einen Kristall */
function telescope(P: Parts, s: Structure): void {
  const cx = s.x + s.w / 2, cz = s.y + 1.4;
  P.block('moonTrim', s.x - 0.1, s.y - 0.1, s.x + s.w + 0.1, s.y + 2.9, 0, 0.16);
  P.block('moonStone', s.x + 0.15, s.y + 0.15, s.x + s.w - 0.15, s.y + 2.65, 0.16, 0.34);
  P.cyl('violetDark', cx, 0.34, cz, 0.62, 0.42, 1.2, 8);
  P.cyl('gold', cx, 1.5, cz, 0.5, 0.5, 0.14, 8);
  for (const k of [-1, 1]) {
    P.box('gold', cx + k * 0.62, 2.05, cz, 0.14, 1.2, 0.34);
    P.add('gold', new THREE.CylinderGeometry(0.24, 0.24, 0.2, 10).rotateZ(Math.PI / 2), cx + k * 0.74, 2.5, cz);
  }
  // Rohr: oben im Norden, Okular vorn unten
  const e = 0.72, at = (d: number): [number, number] => [2.5 + Math.sin(e) * d, cz - Math.cos(e) * d];
  const tube = (m: string, r0: number, r1: number, len: number, d: number): void => { const [y, z] = at(d); P.add(m, new THREE.CylinderGeometry(r1, r0, len, 12), cx, y, z, 0, e - Math.PI / 2); };
  tube('gold', 0.34, 0.46, 2.5, 0.2);
  tube('violetCloth', 0.48, 0.52, 1.3, 1.7);
  tube('gold', 0.58, 0.62, 0.26, 2.4);
  tube('gold', 0.52, 0.52, 0.14, 1);
  tube('violetDark', 0.2, 0.26, 0.6, -1.3);
  tube('gold', 0.24, 0.24, 0.12, -1.6);
  // Kristall auf einem Pfeiler davor, vom Lichtstrahl getroffen
  const tz = s.y + 3.5;
  P.cyl('moonTrim', cx, 0, tz, 0.4, 0.3, 0.14, 6);
  P.cyl('moonStone', cx, 0.14, tz, 0.22, 0.18, 0.5, 6);
  const c = crystal(0.24, 0.82, 0xbfeaff, 0x3f96e0);
  c.userData.tick = ((t) => { c.position.y = 1.16 + Math.sin(t * 0.0014) * 0.05; c.rotation.y = t * 0.0004; }) as Tick;
  c.position.set(cx, 1.16, tz);
  P.extra.push(c);
  shine(P.extra, cx, 1.16, tz, 2.6, 0.6);
  const [oy, oz] = at(-1.66), len = Math.hypot(oy - 1.2, tz - oz);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.13, len, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xcdeeff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  beam.position.set(cx, (oy + 1.2) / 2, (oz + tz) / 2);
  beam.rotation.x = Math.atan2(tz - oz, oy - 1.2) * -1;
  beam.userData.tick = ((t) => { beam.material.opacity = 0.45 + Math.sin(t * 0.002) * 0.1; }) as Tick;
  P.extra.push(beam);
}

const SPINES = ['roofViolet', 'roofBerry', 'slate', 'roofBrown', 'verdigrisDark', 'cloth3'];
function bookcase(P: Parts, s: Structure): void {
  const z0 = s.y + 0.05, z1 = s.y + 0.6, H = 2.3;
  for (const x of [s.x + 0.05, s.x + s.w - 0.17]) P.block('woodDark', x, z0, x + 0.12, z1, 0, H);
  P.block('woodDark', s.x + 0.05, z0, s.x + s.w - 0.05, z0 + 0.06, 0, H);
  P.block('woodDark', s.x, z0 - 0.03, s.x + s.w, z1 + 0.05, H, H + 0.12);
  [0.08, 0.64, 1.2, 1.76].forEach((y, r) => {
    P.block('plank', s.x + 0.1, z0, s.x + s.w - 0.1, z1, y, y + 0.06);
    let x = s.x + 0.2, k = r * 5 + (s.variant ?? 0) * 3;
    while (x < s.x + s.w - 0.32) {
      const w = 0.09 + ((k * 7) % 4) * 0.022, h = 0.33 + ((k * 5) % 4) * 0.035;
      if (k % 9 === 4) { P.cyl(HUES.length % 2 ? 'gold' : 'starSilver', x + 0.1, y + 0.06, z1 - 0.2, 0.1, 0.06, 0.26, 6); x += 0.24; }
      else { P.box(SPINES[(k * 3 + r) % SPINES.length], x + w / 2, y + 0.06 + h / 2, z1 - 0.17, w * 0.92, h, 0.3, 0, 0, k % 11 === 7 ? 0.2 : 0); x += w; }
      k++;
    }
  });
}

/** Drehspiegel auf einem Messingständer; variant = Blickrichtung in Achteln */
function mirror(P: Parts, s: Structure): void {
  const x = s.x + 0.5, z = s.y + 0.5, ry = -((s.variant ?? 0) * Math.PI) / 4;
  P.cyl('violetDark', x, 0, z, 0.3, 0.24, 0.12, 6);
  P.cyl('gold', x, 0.12, z, 0.07, 0.05, 0.75, 6);
  const c = Math.cos(ry), n = Math.sin(ry);
  for (const k of [-1, 1]) P.box('gold', x + k * 0.42 * c, 1.32, z - k * 0.42 * n, 0.08, 1.05, 0.12, ry);
  for (const y of [0.84, 1.82]) P.box('gold', x, y, z, 0.92, 0.08, 0.12, ry);
  P.add('gold', new THREE.OctahedronGeometry(0.13, 0), x, 1.98, z);
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.9, 0.05), new THREE.MeshPhongMaterial({ color: 0xbfd6ee, emissive: 0x4a6c96, emissiveIntensity: 0.55, specular: 0xffffff, shininess: 90 }));
  m.position.set(x, 1.33, z);
  m.rotation.y = ry;
  P.extra.push(m);
  for (const [d, w] of [[-0.12, 0.1], [0.06, 0.05]]) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    g.position.set(x + d * c + 0.035 * n, 1.33, z - d * n + 0.035 * c);
    g.rotation.set(0, ry, 0.3, 'YXZ');
    P.extra.push(g);
  }
}

/** Planetenwerk: Messingarme mit Kugeln, die langsam um eine Sonne ziehen */
function orrery(P: Parts, s: Structure): void {
  const cx = s.x + s.w / 2, cz = s.y + s.h / 2;
  P.cyl('woodDark', cx, 0, cz, 0.62, 0.5, 0.2, 8);
  P.cyl('gold', cx, 0.2, cz, 0.12, 0.07, 1.25, 8);
  lit(P.extra, new THREE.SphereGeometry(0.24, 12, 9), 0xffd36a, cx, 1.62, cz);
  shine(P.extra, cx, 1.62, cz, 1.7, 0.4, 0xffcf70);
  const arms: [number, number, number, number, number][] = [[0.55, 0.09, 0xb8bfd4, 0.0007, 1.4], [0.85, 0.13, 0xd77b54, 0.0005, 1.24], [1.15, 0.16, 0x5c9ad8, 0.00035, 1.08], [1.4, 0.12, 0x8fd8ff, 0.00022, 0.92]];
  for (const [r, size, color, speed, y] of arms) {
    const g = new THREE.Group(), brass = new THREE.MeshLambertMaterial({ color: 0xc99a3c });
    const arm = new THREE.Mesh(new THREE.BoxGeometry(r, 0.035, 0.05), brass), stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 5), brass);
    arm.position.x = r / 2;
    stem.position.set(r, 0.15, 0);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(size, 10, 8), new THREE.MeshLambertMaterial({ color }));
    ball.position.set(r, 0.34, 0);
    g.add(arm, stem, ball);
    g.position.set(cx, y, cz);
    g.userData.tick = ((t) => { g.rotation.y = t * speed + r * 4; }) as Tick;
    P.extra.push(g);
  }
}

/** Treppe hinab in die stillen Kammern: Stufen verschwinden im Dunkeln, darum ein Geländer */
function cellar(P: Parts, s: Structure): void {
  const x0 = s.x, x1 = s.x + s.w - 0.35, z0 = s.y, z1 = s.y + s.h - 0.2, n = 7;
  const shades = [0x9a96aa, 0x7f7b92, 0x64607a, 0x4a4662, 0x322f48, 0x1f1d30, 0x12111c];
  for (let k = 0; k < n; k++) {
    const a = z1 - ((k + 1) * (z1 - z0)) / n, b = z1 - (k * (z1 - z0)) / n;
    lit(P.extra, new THREE.PlaneGeometry(x1 - x0 - 0.1, b - a - 0.09).rotateX(-Math.PI / 2), shades[k], (x0 + x1) / 2, 0.035, (a + b) / 2 - 0.045);
    lit(P.extra, new THREE.PlaneGeometry(x1 - x0 - 0.1, 0.09).rotateX(-Math.PI / 2), shades[Math.min(n - 1, k + 2)], (x0 + x1) / 2, 0.035, b - 0.045);
  }
  P.block('moonTrim', x1 - 0.12, z0, x1 + 0.14, z1, 0, 0.72);
  P.block('moonTrim', x0, z0 - 0.12, x1 + 0.14, z0 + 0.14, 0, 0.72);
  P.block('gold', x1 - 0.17, z0, x1 + 0.19, z1, 0.72, 0.8);
  P.block('gold', x0, z0 - 0.17, x1 + 0.19, z0 + 0.19, 0.72, 0.8);
  P.block('moonStone', x1 - 0.2, z1 - 0.25, x1 + 0.24, z1 + 0.18, 0, 1.05);
  const c = crystal(0.14, 0.52);
  c.position.set(x1 + 0.02, 1.42, z1 - 0.03);
  P.extra.push(c);
  shine(P.extra, x1 + 0.02, 1.42, z1 - 0.03, 1.5, 0.5);
}

/** Wendeltreppe hinauf in die Kuppel */
function spiral(P: Parts, s: Structure): void {
  const cx = s.x + s.w / 2, cz = s.y + s.h / 2, n = 15;
  P.cyl('violetDark', cx, 0, cz, 0.16, 0.14, 5.2, 8);
  for (let k = 0; k < n; k++) {
    const a = 1.9 - k * 0.42, y = 0.2 + k * 0.32, r = 0.75;
    P.box('plank', cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, 1.25, 0.1, 0.5, -a);
    P.box('gold', cx + Math.cos(a) * 1.32, y + 0.42, cz + Math.sin(a) * 1.32, 0.05, 0.8, 0.05, -a);
    P.box('gold', cx + Math.cos(a - 0.21) * 1.33, y + 0.95, cz + Math.sin(a - 0.21) * 1.33, 0.07, 0.07, 0.66, -a + 0.21, 0.5);
  }
}

/** Schreibtisch mit Büchern, Papier und Kristalllampe; variant 1 ist angekokelt (Jorin) */
function desk(P: Parts, s: Structure): void {
  const x0 = s.x + 0.06, x1 = s.x + s.w - 0.06, z0 = s.y + 0.08, z1 = s.y + s.h - 0.1, burnt = s.variant === 1;
  P.block('plank', x0, z0, x1, z1, 0.74, 0.84);
  for (const x of [x0 + 0.05, x1 - 0.55]) P.block('woodDark', x, z0 + 0.06, x + 0.5, z1 - 0.06, 0, 0.74);
  P.box('parchment', s.x + 1.2, 0.86, s.y + 0.52, 0.62, 0.02, 0.44, 0.12);
  P.box('parchment', s.x + 1.55, 0.87, s.y + 0.42, 0.4, 0.02, 0.5, -0.3);
  for (let k = 0; k < 4; k++) P.box(SPINES[(k + (s.variant ?? 0) * 2) % 6], s.x + 0.45, 0.9 + k * 0.11, s.y + 0.45, 0.52, 0.1, 0.38, 0.1 - k * 0.13);
  if (burnt) {
    P.add('soot', new THREE.CylinderGeometry(0.34, 0.42, 0.03, 7), s.x + 1.35, 0.885, s.y + 0.5);
    P.box('soot', s.x + 2.2, 0.98, s.y + 0.5, 0.3, 0.26, 0.24, 0.5, 0, 0.35);
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 0), new THREE.MeshBasicMaterial({ color: 0x8d8792, transparent: true, depthWrite: false }));
      m.userData.tick = ((t) => { const u = (t * 0.00035 + k / 3) % 1; m.position.set(s.x + 1.35 + Math.sin(u * 5 + k) * 0.12, 0.95 + u * 1.1, s.y + 0.5); m.scale.setScalar(0.6 + u * 1.2); m.material.opacity = 0.4 * (1 - u); }) as Tick;
      P.extra.push(m);
    }
    return;
  }
  P.cyl('gold', s.x + 2.4, 0.84, s.y + 0.45, 0.14, 0.05, 0.16, 6);
  const c = crystal(0.09, 0.36);
  c.position.set(s.x + 2.4, 1.24, s.y + 0.45);
  P.extra.push(c);
  shine(P.extra, s.x + 2.4, 1.24, s.y + 0.45, 1.2, 0.5);
}

/** Violetter Läufer mit goldenen Kanten */
function runner(P: Parts, s: Structure): void {
  P.block('violetCloth', s.x, s.y, s.x + s.w, s.y + s.h, 0.005, 0.025);
  for (const x of [s.x + 0.12, s.x + s.w - 0.12]) P.block('gold', x - 0.04, s.y, x + 0.04, s.y + s.h, 0.01, 0.032);
  for (let z = s.y + 1; z < s.y + s.h; z += 2) P.add('gold', new THREE.BoxGeometry(0.4, 0.02, 0.4), s.x + s.w / 2, 0.022, z, Math.PI / 4);
}

// ---------------------------------------------------------------- Trankstube

/** Durchsichtiges Glas mit farbigem Inhalt, Mitte bei (x, y, z) */
function flask(into: THREE.Object3D[], x: number, y: number, z: number, r: number, color: number): THREE.Group {
  const g = new THREE.Group();
  const liquid = new THREE.Mesh(new THREE.SphereGeometry(r * 0.84, 12, 8, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58), new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.35, side: THREE.DoubleSide }));
  const top = new THREE.Mesh(new THREE.CircleGeometry(r * 0.81, 12).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.6 }));
  top.position.y = r * 0.2;
  const glass = new THREE.MeshPhongMaterial({ color: 0xdff2ff, transparent: true, opacity: 0.3, specular: 0xffffff, shininess: 90, depthWrite: false });
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.26, r * 0.3, r * 0.9, 8), glass), cork = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.27, r * 0.24, r * 0.32, 7), new THREE.MeshLambertMaterial({ color: 0xa07a4a }));
  neck.position.y = r * 1.3;
  cork.position.y = r * 1.8;
  g.add(liquid, top, new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), glass), neck, cork);
  g.position.set(x, y, z);
  into.push(g);
  return g;
}

/** Kupferne Destille: Kessel, Rohr und zwei Glasballons */
function still(P: Parts, s: Structure): void {
  const cz = s.y + 0.95, ax = s.x + 0.95;
  P.cyl('stoneDark', ax, 0, cz, 0.72, 0.66, 0.42, 8);
  lit(P.extra, new THREE.BoxGeometry(0.42, 0.22, 0.05), 0xff9a3c, ax, 0.2, cz + 0.66);
  shine(P.extra, ax, 0.22, cz + 0.75, 1.3, 0.5, 0xffa050);
  P.add('copper', new THREE.SphereGeometry(0.68, 12, 9), ax, 1.02, cz);
  P.cyl('copperDark', ax, 0.98, cz, 0.7, 0.7, 0.09, 12);
  P.add('copper', new THREE.ConeGeometry(0.36, 0.8, 10), ax, 1.92, cz);
  // Rohr hinüber zu den Ballons, mit Windungen
  const bend: [number, number][] = [[0, 2.3], [0.35, 2.5], [0.8, 2.4], [1.15, 2.05]];
  for (let k = 0; k < bend.length - 1; k++) {
    const [a, b] = bend[k], [c, d] = bend[k + 1], len = Math.hypot(c - a, d - b);
    P.add('copper', new THREE.CylinderGeometry(0.075, 0.075, len + 0.08, 7), ax + (a + c) / 2, (b + d) / 2, cz, 0, 0, Math.atan2(-(c - a), d - b));
  }
  for (let k = 0; k < 5; k++) P.add('copperDark', new THREE.TorusGeometry(0.17, 0.045, 5, 10).rotateX(Math.PI / 2), ax + 1.2, 1.9 - k * 0.12, cz);
  P.block('woodDark', ax + 0.8, cz - 0.42, ax + 1.75, cz + 0.42, 0.42, 0.52);
  for (const x of [ax + 0.88, ax + 1.67]) P.block('woodDark', x - 0.06, cz - 0.38, x + 0.06, cz + 0.38, 0, 0.42);
  flask(P.extra, ax + 1.24, 0.84, cz, 0.32, 0x7ae08a);
}

function keg(P: Parts, s: Structure): void {
  const x = s.x + 0.5, z = s.y + 0.5;
  P.block('woodDark', x - 0.38, z - 0.35, x + 0.38, z + 0.35, 0, 0.3);
  P.add('wood', new THREE.CylinderGeometry(0.4, 0.4, 0.82, 11).rotateX(Math.PI / 2), x, 0.7, z);
  for (const d of [-0.26, 0.26]) P.add('iron', new THREE.CylinderGeometry(0.42, 0.42, 0.07, 11).rotateX(Math.PI / 2), x, 0.7, z + d);
  P.add('gold', new THREE.CylinderGeometry(0.04, 0.04, 0.2, 6).rotateX(Math.PI / 2), x, 0.55, z + 0.5);
  P.box('gold', x, 0.65, z + 0.54, 0.05, 0.16, 0.05);
}

/** Runder Tisch mit zwei Hockern und Krügen, aus denen es dampft */
function pubtable(P: Parts, s: Structure): void {
  const x = s.x + s.w / 2, z = s.y + s.h / 2, v = s.variant ?? 0;
  P.cyl('woodDark', x, 0, z, 0.32, 0.1, 0.72, 7);
  P.cyl('plank', x, 0.72, z, 0.66, 0.68, 0.1, 12);
  for (const k of [-1, 1]) {
    const hx = x + k * 0.72, hz = z + k * 0.62;
    P.cyl('woodDark', hx, 0, hz, 0.17, 0.12, 0.42, 6);
    P.cyl('violetCloth', hx, 0.42, hz, 0.27, 0.27, 0.1, 9);
  }
  for (const [dx, dz, c] of [[-0.25, 0.1, v ? 0xc9a2ff : 0x7ae08a], [0.26, -0.12, v ? 0xff9a5c : 0x8fd8ff]]) {
    P.cyl('wood', x + dx, 0.82, z + dz, 0.13, 0.12, 0.26, 8);
    P.box('woodDark', x + dx + 0.17, 0.95, z + dz, 0.06, 0.16, 0.05);
    lit(P.extra, new THREE.CylinderGeometry(0.1, 0.1, 0.02, 8), c, x + dx, 1.08, z + dz);
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), new THREE.MeshBasicMaterial({ color: c, transparent: true }));
      m.userData.tick = ((t) => { const u = (t * 0.0004 + k / 3 + dx) % 1, w = u < 0 ? u + 1 : u; m.position.set(x + dx + Math.sin(w * 7 + k) * 0.06, 1.1 + w * 0.7, z + dz); m.material.opacity = 0.9 * (1 - w); }) as Tick;
      P.extra.push(m);
    }
  }
}

/** Flaschen, die über der Theke schweben */
function phials(P: Parts, s: Structure): void {
  const cols = [0xe85a4a, 0xffb84a, 0x7ae08a, 0x5fa8f0, 0xb98aff];
  cols.forEach((c, k) => {
    const x = s.x + 0.8 + (k * (s.w - 1.6)) / 4, y = 1.9 + (k % 2) * 0.22, g = flask(P.extra, x, y, s.y + 0.5, 0.21, c);
    g.userData.tick = ((t) => { g.position.y = y + Math.sin(t * 0.0012 + k * 1.3) * 0.08; g.rotation.z = Math.sin(t * 0.0009 + k) * 0.12; }) as Tick;
  });
}

// ---------------------------------------------------------------- Stabmacherei

/** Zauberstab, stehend; v bestimmt Form der Spitze und Element */
function staff(P: Parts, x: number, y: number, z: number, h: number, v: number, tilt = 0): void {
  const hue = HUES[v % 4], top = (d: number): [number, number] => [x - Math.sin(tilt) * d, y + Math.cos(tilt) * d], [mx, my] = top(h / 2);
  P.box(v % 3 ? 'wood' : 'timber', mx, my, z, 0.075, h, 0.075, 0, 0, tilt);
  const [tx, ty] = top(h + 0.16), c = crystal(0.1, 0.36, hue[0], hue[1]);
  c.position.set(tx, ty, z);
  P.extra.push(c);
  if (v % 2) for (const k of [-1, 1]) P.box('gold', tx + k * 0.12, ty - 0.04, z, 0.05, 0.32, 0.06, 0, 0, tilt - k * 0.32);
  else P.add('gold', new THREE.OctahedronGeometry(0.1, 0), ...top(h - 0.03), z);
  P.box('gold', ...top(h * 0.62), z, 0.11, 0.07, 0.11, 0, 0, tilt);
}
function staffrack(P: Parts, s: Structure): void {
  const z = s.y + 0.32, n = Math.round(s.w * 1.75);
  P.block('woodDark', s.x + 0.05, z - 0.2, s.x + s.w - 0.05, z + 0.2, 0, 0.16);
  for (const x of [s.x + 0.1, s.x + s.w - 0.1]) P.block('woodDark', x - 0.06, z - 0.08, x + 0.06, z + 0.08, 0, 1.62);
  P.block('woodDark', s.x + 0.05, z - 0.1, s.x + s.w - 0.05, z - 0.02, 1.38, 1.5);
  for (let k = 0; k < n; k++) staff(P, s.x + 0.4 + (k * (s.w - 0.8)) / (n - 1), 0.16, z + 0.05, 1.72 + ((k * 3 + (s.variant ?? 0)) % 3) * 0.16, k + (s.variant ?? 0));
}

/** Schaukasten mit geschliffenen Kristallen auf Samt */
function crystalcase(P: Parts, s: Structure): void {
  const x0 = s.x + 0.08, x1 = s.x + s.w - 0.08, z0 = s.y + 0.1, z1 = s.y + s.h - 0.1;
  P.block('woodDark', x0, z0, x1, z1, 0, 0.72);
  P.block('gold', x0 - 0.03, z0 - 0.03, x1 + 0.03, z1 + 0.03, 0.72, 0.78);
  P.block('violetCloth', x0 + 0.05, z0 + 0.05, x1 - 0.05, z1 - 0.05, 0.78, 0.84);
  for (let k = 0; k < 4; k++) {
    const hue = HUES[(k + (s.variant ?? 0) * 2) % 4], c = crystal(0.13, 0.42 + (k % 2) * 0.1, hue[0], hue[1]), x = x0 + 0.27 + k * 0.43;
    c.position.set(x, 1.08, s.y + 0.5);
    P.extra.push(c);
    shine(P.extra, x, 1.08, s.y + 0.5, 0.9, 0.35, hue[0]);
  }
}

/** Schnitzbank: ein halb fertiger Stab im Schraubstock, Werkzeug und Späne */
function carvebench(P: Parts, s: Structure): void {
  P.block('plank', s.x + 0.05, s.y + 0.12, s.x + s.w - 0.05, s.y + s.h - 0.08, 0.74, 0.88);
  for (const x of [s.x + 0.2, s.x + s.w - 0.2]) P.block('woodDark', x - 0.1, s.y + 0.18, x + 0.1, s.y + s.h - 0.14, 0, 0.74);
  P.box('wood', s.x + 1.35, 1.06, s.y + 0.5, 1.9, 0.09, 0.09, 0.08);
  for (const x of [s.x + 0.75, s.x + 1.85]) P.box('iron', x, 0.98, s.y + 0.5, 0.16, 0.22, 0.26);
  for (const [k, x] of [2.35, 2.52, 2.69].entries()) { P.box('blade', s.x + x, 0.9, s.y + 0.36, 0.05, 0.02, 0.24); P.box(k % 2 ? 'roofRed' : 'timber', s.x + x, 0.92, s.y + 0.62, 0.07, 0.06, 0.24); }
  for (let k = 0; k < 16; k++) P.box(k % 2 ? 'logEnd' : 'twigLight', s.x + 0.4 + ((k * 0.61) % 2.3), 0.03, s.y + 0.95 + ((k * 0.37) % 0.7), 0.17, 0.03, 0.06, k * 1.3, 0.3);
}

/** Äste und Rohlinge in einer Kiste */
function staffwood(P: Parts, s: Structure): void {
  const x = s.x + 0.5, z = s.y + s.h / 2;
  P.block('wood', s.x + 0.12, s.y + 0.15, s.x + 0.88, s.y + s.h - 0.15, 0, 0.62);
  P.block('timber', s.x + 0.08, s.y + 0.1, s.x + 0.92, s.y + s.h - 0.1, 0.56, 0.66);
  for (let k = 0; k < 11; k++) P.box(k % 3 ? 'bark' : 'twigLight', x + ((k % 3) - 1) * 0.2, 1.05 + (k % 4) * 0.08, z + (k / 11 - 0.45) * 1.4, 0.08, 1.35, 0.08, k, 0.1 * ((k % 3) - 1), 0.12 * ((k % 5) - 2));
}

export const ARCROOM_BUILDERS: Partial<Record<Structure['kind'], (P: Parts, s: Structure) => void>> = {
  arcroom, telescope, bookcase, mirror, orrery, cellar, spiral, desk, runner, still, keg, pubtable, phials, staffrack, crystalcase, carvebench, staffwood,
};
