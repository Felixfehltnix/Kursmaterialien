// Sternfall, die Magierstadt: der schwebende Sternsplitter, die Sternwarte mit Kuppel und Fernrohr,
// runde Häuser mit krummen Spitzdächern, schwebende Felsen und Laternen mit Kristallen.

import * as THREE from 'three';
import type { Structure } from '../../shared/src/index.js';
import { Parts, SIGNS, pixelTexture } from './parts.js';

type Tick = (t: number) => void;

let halo: THREE.Texture | null = null;
/** Weicher, blauer Lichtschein */
export function shine(into: THREE.Object3D[], x: number, y: number, z: number, size: number, strength: number, color = 0x8fd4ff): void {
  halo ??= (() => {
    const t = pixelTexture(64, 64, (g) => {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgb(255 255 255 / 0.95)');
      r.addColorStop(0.3, 'rgb(255 255 255 / 0.34)');
      r.addColorStop(1, 'rgb(255 255 255 / 0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
    });
    t.magFilter = t.minFilter = THREE.LinearFilter;
    return t;
  })();
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo.clone(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: strength, fog: false }));
  s.position.set(x, y, z);
  s.scale.set(size, size, 1);
  s.userData.tick = ((t) => { s.material.opacity = strength * (0.88 + Math.sin(t * 0.0016 + x) * 0.12); }) as Tick;
  into.push(s);
}

/** Kristall: sechseckige Säule mit zwei Spitzen, die Mitte liegt im Ursprung */
function crystalGeo(r: number, h: number, seg = 6): THREE.BufferGeometry {
  return new THREE.LatheGeometry([new THREE.Vector2(0.001, -h / 2), new THREE.Vector2(r * 0.82, -h * 0.14), new THREE.Vector2(r, h * 0.12), new THREE.Vector2(0.001, h / 2)], seg).toNonIndexed();
}
export function crystal(r: number, h: number, color = 0x8fd8ff, glow = 0x1c5aa8): THREE.Mesh {
  const geo = crystalGeo(r, h);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color, emissive: glow, emissiveIntensity: 0.6, specular: 0xcfefff, shininess: 24, flatShading: true }));
  m.castShadow = true;
  return m;
}

export const lit = (into: THREE.Object3D[], geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, ry = 0): void => {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
  m.position.set(x, y, z);
  m.rotation.y = ry;
  into.push(m);
};

/** Krummes Spitzdach: unten ausgestellt, die Spitze knickt in Richtung `dir` weg */
function hatGeo(r: number, h: number, bend: number, dir: number, seg = 10): THREE.BufferGeometry {
  // Profil: Höhe (0–1), Halbmesser (Anteil), Neigung zur Seite (Anteil)
  const prof: [number, number, number][] = [[0, 1.16, 0], [0.09, 0.93, 0], [0.34, 0.62, 0.02], [0.6, 0.35, 0.16], [0.8, 0.17, 0.5], [0.95, 0.001, 1]];
  const pos: number[] = [];
  const at = (k: number, i: number): THREE.Vector3 => {
    const [y, rr, b] = prof[k], a = (i / seg) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * rr * r + Math.cos(dir) * b * bend, y * h, Math.sin(a) * rr * r + Math.sin(dir) * b * bend);
  };
  for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < seg; i++) {
    const a = at(k, i), b = at(k, i + 1), c = at(k + 1, i + 1), d = at(k + 1, i);
    pos.push(...a.toArray(), ...d.toArray(), ...c.toArray(), ...a.toArray(), ...c.toArray(), ...b.toArray());
  }
  // Unterseite der Krempe
  for (let i = 0; i < seg; i++) pos.push(0, 0.05, 0, ...at(0, i).toArray(), ...at(0, i + 1).toArray());
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}
/** Wo die Spitze eines solchen Dachs endet */
const hatTip = (h: number, bend: number, dir: number): [number, number, number] => [Math.cos(dir) * bend, h * 0.95, Math.sin(dir) * bend];

// ---------------------------------------------------------------- Sternsplitter

function starshard(P: Parts, s: Structure, base: number): void {
  const cx = s.x + s.w / 2, cz = s.y + s.h / 2;
  // Einschlagstelle: geborstener Fels, dazwischen kleine Splitter
  for (let k = 0; k < 9; k++) {
    const a = k * 0.698 + 0.3, r = 1.25 + (k % 3) * 0.16, h = 0.7 + (k % 4) * 0.28;
    P.add(k % 2 ? 'rockDark' : 'rock', new THREE.ConeGeometry(0.46, h * 1.7, 5), cx + Math.cos(a) * r, base + h * 0.42, cz + Math.sin(a) * r, a, 0, 0.42 * (k % 2 ? 1 : 0.7));
  }
  P.add('rockDark', new THREE.CylinderGeometry(0.9, 1.5, 0.5, 9), cx, base + 0.15, cz);
  for (const [dx, dz, r, h, tilt] of [[0.55, 0.62, 0.2, 1.25, 0.3], [-0.72, 0.5, 0.17, 0.95, -0.42], [0.8, -0.35, 0.15, 0.85, 0.5], [-0.35, -0.75, 0.2, 1.1, -0.2]]) {
    const c = crystal(r, h);
    c.position.set(cx + dx, base + 0.62, cz + dz);
    c.rotation.set(tilt * 0.6, dx, -tilt);
    P.extra.push(c);
  }
  // Ufermauer um den See, offen am Damm; Findlinge am Inselrand
  for (let k = 0; k < 64; k++) {
    const a = ((k + 0.5) / 64) * Math.PI * 2, x = cx + Math.cos(a) * 9.15, z = cz + Math.sin(a) * 9.15;
    if (z > cz && Math.abs(x - cx) < 1.7) continue;
    P.box(k % 3 ? 'stone' : 'stoneLight', x, base - 0.15, z, 0.7, 0.86 + (k % 4) * 0.05, 0.9, -a);
  }
  for (let k = 0; k < 22; k++) {
    const a = ((k + 0.5) / 22) * Math.PI * 2, x = cx + Math.cos(a) * 3.75, z = cz + Math.sin(a) * 3.75;
    if (z > cz && Math.abs(x - cx) < 1.7) continue;
    P.add(k % 2 ? 'rock' : 'rockDark', new THREE.IcosahedronGeometry(0.52 + (k % 3) * 0.13, 0), x, base - 0.2, z, k);
  }
  for (const k of [-1, 1]) for (let j = 0; j < 6; j++) P.box(j % 2 ? 'stone' : 'stoneLight', cx + k * 1.42, base - 0.15, cz + 3.9 + j * 0.92, 0.5, 0.86, 0.9);
  // Der große Splitter schwebt, dreht sich langsam und wird von kleinen umkreist
  const g = new THREE.Group();
  const main = crystal(1.05, 5.6);
  const side = crystal(0.5, 2.7, 0x86d2f8);
  side.position.set(0.85, -0.5, 0.25);
  side.rotation.z = -0.24;
  const side2 = crystal(0.4, 2, 0x5fb4ec);
  side2.position.set(-0.75, -0.75, -0.2);
  side2.rotation.z = 0.3;
  g.add(main, side, side2);
  const moons = [0, 1, 2, 3, 4].map((k) => {
    const c = crystal(0.1 + (k % 3) * 0.035, 0.42 + (k % 2) * 0.2, 0xa8e2ff);
    g.add(c);
    return c;
  });
  const y0 = base + 4.35;
  g.position.set(cx, y0, cz);
  g.userData.tick = ((t) => {
    g.position.y = y0 + Math.sin(t * 0.0009) * 0.22;
    main.rotation.y = side.rotation.y = t * 0.00012;
    moons.forEach((c, k) => {
      const a = t * (0.00028 + k * 0.00004) + k * 1.257;
      c.position.set(Math.cos(a) * (1.7 + (k % 2) * 0.5), -1.6 + k * 0.85 + Math.sin(t * 0.001 + k) * 0.2, Math.sin(a) * (1.7 + (k % 2) * 0.5));
    });
  }) as Tick;
  P.extra.push(g);
  shine(P.extra, cx, y0, cz, 9.5, 0.5);
  shine(P.extra, cx, base + 0.9, cz, 3.6, 0.4);
}

// ---------------------------------------------------------------- Sternwarte

/** Fenster mit spitzem Bogen: leuchtende Scheibe im hellen Rahmen, nach vorn (+z) oder um ry gedreht */
export function lancet(P: Parts, x: number, y: number, z: number, w: number, h: number, ry = 0, color = 0xffd890): void {
  const shape = (ww: number, hh: number): THREE.BufferGeometry => {
    const sh = new THREE.Shape();
    sh.moveTo(-ww / 2, 0).lineTo(ww / 2, 0).lineTo(ww / 2, hh - ww * 0.75).lineTo(0, hh).lineTo(-ww / 2, hh - ww * 0.75).closePath();
    return new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false });
  };
  P.add('moonTrim', shape(w + 0.24, h + 0.26), x, y - 0.1, z, ry);
  const o = 0.05;
  lit(P.extra, shape(w, h), color, x + Math.sin(ry) * o, y, z + Math.cos(ry) * o, ry);
  for (const [yy, ww, hh] of [[h * 0.42, w, 0.05], [h * 0.45, 0.05, h * 0.86]]) P.box('violetDark', x + Math.sin(ry) * 0.15, y + yy, z + Math.cos(ry) * 0.15, ww, hh, 0.03, ry);
}

/** Satteldach mit First von West nach Ost */
function gable(P: Parts, x0: number, x1: number, z0: number, z1: number, y: number, rise: number): void {
  const half = (z1 - z0) / 2, a = Math.atan2(rise, half), len = Math.hypot(half, rise) + 0.4, cz = (z0 + z1) / 2;
  for (const k of [-1, 1]) P.box('roofViolet', (x0 + x1) / 2, y + rise - Math.sin(a) * (len / 2) + 0.06, cz + k * Math.cos(a) * (len / 2), x1 - x0 + 0.5, 0.16, len, 0, k * a);
  P.box('starSilver', (x0 + x1) / 2, y + rise + 0.12, cz, x1 - x0 + 0.6, 0.12, 0.16);
  const tri = new THREE.Shape();
  tri.moveTo(-half, 0).lineTo(half, 0).lineTo(0, rise).closePath();
  for (const x of [x0, x1 - 0.12]) P.add('moonStone', new THREE.ExtrudeGeometry(tri, { depth: 0.12, bevelEnabled: false }), x, y, cz, Math.PI / 2);
}

function observatory(P: Parts, s: Structure, base: number): void {
  const cx = s.x + s.w / 2, cz = s.y + s.h / 2 - 0.4, x0 = s.x, x1 = s.x + s.w, b = base;
  // Seitenflügel
  for (const [a, c] of [[x0 + 1.6, cx - 3], [cx + 3, x1 - 1.6]]) {
    P.block('stoneDark', a - 0.1, cz - 2.5, c, cz + 2.5, b - 0.4, b + 0.5);
    P.block('moonStone', a, cz - 2.4, c, cz + 2.4, b + 0.5, b + 4);
    P.block('moonTrim', a - 0.08, cz - 2.48, c, cz + 2.48, b + 3.8, b + 4);
    gable(P, a, c, cz - 2.4, cz + 2.4, b + 4, 2.3);
    for (let k = 0; k < 3; k++) lancet(P, a + ((c - a) * (k + 0.5)) / 3, b + 1.2, cz + 2.38, 0.72, 2);
  }
  // Ecktürmchen mit Hutdach und Kristallspitze
  for (const k of [-1, 1]) {
    const tx = cx + k * (s.w / 2 - 1.5), tz = cz + 0.6, dir = k > 0 ? 0 : Math.PI;
    P.cyl('stoneDark', tx, b - 0.4, tz, 1.62, 1.55, 1, 10);
    P.cyl('moonStone', tx, b + 0.5, tz, 1.45, 1.4, 5.2, 10);
    P.cyl('moonTrim', tx, b + 5.5, tz, 1.56, 1.62, 0.26, 10);
    P.add('roofViolet', hatGeo(1.62, 4.4, 0.9, dir), tx, b + 5.7, tz);
    lancet(P, tx, b + 3.1, tz + 1.36, 0.6, 1.5);
    const [ax, ay, az] = hatTip(4.4, 0.9, dir), c = crystal(0.17, 0.62);
    c.position.set(tx + ax, b + 5.7 + ay + 0.3, tz + az);
    P.extra.push(c);
    shine(P.extra, tx + ax, b + 5.7 + ay + 0.3, tz + az, 1.6, 0.5);
  }
  // Hauptturm: dicke Trommel mit Strebepfeilern
  const R = 3.7, TH = 7.2;
  P.cyl('stoneDark', cx, b - 0.4, cz, R + 0.35, R + 0.25, 1, 16);
  P.cyl('moonStone', cx, b + 0.5, cz, R, R - 0.1, TH - 0.5, 16);
  P.cyl('moonTrim', cx, b + 4.55, cz, R + 0.08, R + 0.08, 0.2, 16);
  P.cyl('moonTrim', cx, b + TH - 0.1, cz, R + 0.15, R + 0.4, 0.45, 16);
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2, px = cx + Math.cos(a) * (R + 0.12), pz = cz + Math.sin(a) * (R + 0.12);
    P.box('moonTrim', px, b + 2.3, pz, 0.55, 4.6, 0.5, -a);
    P.add('moonTrim', new THREE.ConeGeometry(0.36, 0.8, 4), px, b + 5, pz, -a + Math.PI / 4);
  }
  for (const a of [0, -0.78, 0.78]) lancet(P, cx + Math.sin(a) * (R - 0.12), b + 5.05, cz + Math.cos(a) * (R - 0.12), 0.8, 1.75, a, 0xbfe6ff);
  // Kuppel mit Grünspan; Rippen, offener Spalt, Fernrohr
  const dy = b + TH + 0.3, DR = R + 0.1;
  P.add('verdigris', new THREE.SphereGeometry(DR, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), cx, dy, cz);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + 0.31;
    for (let j = 0; j < 6; j++) {
      const e = ((j + 0.5) / 6) * (Math.PI / 2);
      P.box('verdigrisDark', cx + Math.cos(a) * Math.cos(e) * DR, dy + Math.sin(e) * DR, cz + Math.sin(a) * Math.cos(e) * DR, 0.1, DR * 0.28, 0.14, -a, 0, Math.PI / 2 - (Math.PI / 2 - e));
    }
  }
  // Spalt: dunkler Streifen vorn über die Kuppel, von zwei Schienen eingefasst
  for (let j = 0; j < 9; j++) {
    const e = 0.2 + (j / 9) * 1.35;
    const y = dy + Math.sin(e) * (DR + 0.02), z = cz + Math.cos(e) * (DR + 0.02);
    P.box('violetDark', cx, y, z, 1.3, 0.66, 0.12, 0, -e);
    for (const k of [-1, 1]) P.box('gold', cx + k * 0.72, y, z, 0.14, 0.68, 0.24, 0, -e);
  }
  const tube = (mat: string, r0: number, r1: number, len: number, at: number): void => {
    const e = 0.78, y = dy + 1 + Math.sin(e) * at, z = cz + 0.6 + Math.cos(e) * at;
    P.add(mat, new THREE.CylinderGeometry(r1, r0, len, 12), cx, y, z, 0, Math.PI / 2 - e);
  };
  tube('gold', 0.36, 0.42, 3.4, 3);
  tube('violetDark', 0.44, 0.44, 1.2, 4.6);
  tube('gold', 0.5, 0.56, 0.3, 5.3);
  lit(P.extra, new THREE.SphereGeometry(0.36, 10, 6), 0xbfe9ff, cx, dy + 1 + Math.sin(0.78) * 5.36, cz + 0.6 + Math.cos(0.78) * 5.36);
  // Portal: spitzer Giebel, Doppeltür, Stufen
  const fz = cz + R + 0.75;
  P.block('moonStone', cx - 1.7, cz + 2.6, cx - 0.95, fz, b, b + 2.7);
  P.block('moonStone', cx + 0.95, cz + 2.6, cx + 1.7, fz, b, b + 2.7);
  P.block('moonStone', cx - 0.95, cz + 2.6, cx + 0.95, fz, b + 2.4, b + 2.7);
  const tri = new THREE.Shape();
  tri.moveTo(-1.95, 0).lineTo(1.95, 0).lineTo(0, 2.2).closePath();
  P.add('moonStone', new THREE.ExtrudeGeometry(tri, { depth: 1.2, bevelEnabled: false }), cx, b + 2.7, fz - 1.25);
  const ra = Math.atan2(2.2, 1.95), rl = Math.hypot(1.95, 2.2) + 0.25;
  for (const k of [-1, 1]) {
    P.box('roofViolet', cx + k * Math.cos(ra) * (rl / 2), b + 4.98 - Math.sin(ra) * (rl / 2), fz - 0.62, rl, 0.16, 1.6, 0, 0, -k * ra);
    P.box('door', cx + k * 0.47, b + 1.2, fz - 0.4, 0.9, 2.4, 0.12);
    for (const y of [0.6, 1.8]) P.box('gold', cx + k * 0.5, b + y, fz - 0.32, 0.8, 0.08, 0.04);
  }
  star(P, cx, b + 3.55, fz + 0.02, 0.5);
  for (let k = 0; k < 3; k++) P.block('moonTrim', cx - 2 - k * 0.2, fz - 0.1, cx + 2 + k * 0.2, fz + 0.35 + k * 0.32, b - 0.1, b + 0.24 - k * 0.08);
}

/** Sternzeichen der Magier: vier Strahlen, golden */
export function star(P: Parts, x: number, y: number, z: number, r: number): void {
  const sh = new THREE.Shape();
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 2, q = k % 2 ? r * 0.28 : r;
    if (k) sh.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    else sh.moveTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  sh.closePath();
  P.add('gold', new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false }), x, y, z);
}

// ---------------------------------------------------------------- Häuser

const ROOFS = ['roofViolet', 'slate', 'roofBerry'];

/** Rundes Haus mit krummem Hutdach, Tür in Richtung `face` (in Achteln, 0 = Süden) */
function hut(P: Parts, cx: number, cz: number, b: number, w: number, face: number, variant: number, sign?: string): void {
  const r = w / 2 - 0.25, h = 2.7, dir = Math.PI / 2 + (face * Math.PI) / 4, bend = w * 0.24;
  const out = (a: number, d: number): [number, number] => [cx + Math.cos(dir + a) * d, cz + Math.sin(dir + a) * d];
  // Drehung, bei der die Vorderseite (+z) nach außen zeigt
  const turn = (a: number): number => Math.PI / 2 - (dir + a);
  P.cyl('stoneDark', cx, b - 0.4, cz, r + 0.16, r + 0.12, 0.9, 12);
  P.cyl(`plaster${variant % 3}`, cx, b + 0.4, cz, r, r + 0.1, h - 0.4, 12);
  for (let k = 0; k < 8; k++) {
    const [x, z] = out((k / 8) * Math.PI * 2 + 0.393, r + 0.06);
    P.box('timber', x, b + 0.4 + (h - 0.4) / 2, z, 0.16, h - 0.4, 0.16, turn((k / 8) * Math.PI * 2 + 0.393));
  }
  P.cyl('timber', cx, b + h - 0.1, cz, r + 0.14, r + 0.14, 0.16, 12);
  const H = w * 1.02 + 0.6, side = dir + 1.2 + variant * 0.7;
  P.add(ROOFS[variant % 3], hatGeo(r + 0.28, H, bend, side, 12), cx, b + h, cz);
  // Band um die Krempe wie bei einem Hut, vorn mit Schnalle
  P.cyl('violetDark', cx, b + h + H * 0.1, cz, (r + 0.28) * 0.94, (r + 0.28) * 0.87, 0.26, 12);
  const [bx, bz] = out(0, (r + 0.28) * 0.92);
  P.box('gold', bx, b + h + H * 0.1 + 0.13, bz, 0.42, 0.36, 0.12, turn(0));
  // Dachgaube mit Fenster
  const [gx, gz] = out(0, r * 0.66);
  P.add(`plaster${variant % 3}`, new THREE.BoxGeometry(0.9, 0.9, 0.9), gx, b + h + H * 0.31, gz, turn(0));
  P.add(ROOFS[variant % 3], new THREE.ConeGeometry(0.82, 0.75, 4).rotateY(Math.PI / 4), gx, b + h + H * 0.31 + 0.8, gz, turn(0));
  const [wx, wz] = out(0, r * 0.66 + 0.46);
  lit(P.extra, new THREE.BoxGeometry(0.46, 0.5, 0.04), 0xffd890, wx, b + h + H * 0.31, wz, turn(0));
  // Tür mit Stufe, Fenster rechts und links
  const [dx, dz] = out(0, r + 0.08), [sx, sz] = out(0, r + 0.45);
  P.box('moonTrim', dx, b + 0.98, dz, 1.16, 1.98, 0.12, turn(0));
  P.box('door', dx, b + 0.92, dz, 0.9, 1.8, 0.22, turn(0));
  P.box('stoneLight', sx, b + 0.04, sz, 1.3, 0.2, 0.7, turn(0));
  for (const a of [-0.88, 0.88]) {
    const [x, z] = out(a, r + 0.06);
    P.box('moonTrim', x, b + 1.45, z, 0.86, 0.96, 0.12, turn(a));
    const [ix, iz] = out(a, r + 0.13);
    lit(P.extra, new THREE.BoxGeometry(0.66, 0.76, 0.04), 0xffd890, ix, b + 1.45, iz, turn(a));
    const [cx2, cz2] = out(a, r + 0.17);
    P.box('timber', cx2, b + 1.45, cz2, 0.06, 0.76, 0.04, turn(a));
    P.box('timber', cx2, b + 1.45, cz2, 0.66, 0.06, 0.04, turn(a));
  }
  // Schornstein
  const [kx, kz] = out(2.4, r * 0.72);
  P.box('stoneDark', kx, b + h + H * 0.28, kz, 0.42, 1.5, 0.42, turn(0));
  if (sign && SIGNS[sign]) {
    const [px, pz] = out(0.42, r + 0.62);
    P.box('timber', px, b + 2.62, pz, 0.08, 0.08, 1.1, turn(0.42));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshLambertMaterial({ map: pixelTexture(24, 24, SIGNS[sign]), side: THREE.DoubleSide }));
    const [qx, qz] = out(0.42, r + 0.85);
    m.position.set(qx, b + 2.1, qz);
    m.rotation.y = turn(0.42) + Math.PI / 4;
    P.extra.push(m);
  }
}
const hathouse = (P: Parts, s: Structure, base: number): void => hut(P, s.x + s.w / 2, s.y + s.h / 2, base, s.w, s.face ?? 0, s.variant ?? 0, s.sign);

// ---------------------------------------------------------------- Schwebendes

/** Schwebender Fels: oben Gras, unten zerklüftet; variant 1 trägt ein Häuschen und eine Strickleiter */
function floatrock(P: Parts, s: Structure): void {
  const Q = new Parts(), r = s.w / 2, cx = s.x + r, cz = s.y + r, y0 = s.z ?? 2;
  const lump = (rad: number, h: number, seed: number): THREE.BufferGeometry => {
    const g = new THREE.CylinderGeometry(rad, 0.12 * rad, h, 9, 3);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const a = Math.round(Math.atan2(p.getZ(i), p.getX(i)) * 10), k = 1 + 0.2 * Math.sin(a * 1.7 + seed + p.getY(i) * 3);
      if (Math.abs(p.getY(i)) < h / 2 - 0.01) p.setXYZ(i, p.getX(i) * k * 1.12, p.getY(i), p.getZ(i) * k * 1.12);
    }
    return g;
  };
  Q.add('rock', lump(r, r * 1.5, s.x), 0, -r * 0.75, 0);
  Q.add('rockDark', lump(r * 0.45, r * 1.1, s.y), r * 0.35, -r * 0.95, r * 0.1);
  Q.add('leafDark', new THREE.CylinderGeometry(r * 0.98, r * 1.03, 0.16, 11), 0, 0.02, 0);
  Q.add('leaf', new THREE.CylinderGeometry(r * 0.86, r * 0.96, 0.12, 11), 0, 0.14, 0);
  if (s.variant === 1) {
    hut(Q, 0, -0.1, 0.18, 3.3, 0, 0);
    for (const k of [-1, 1]) Q.box('rope', k * 0.24, -1.55, r * 0.98, 0.05, 3.5, 0.05);
    for (let k = 0; k < 8; k++) Q.box('plank', 0, -0.1 - k * 0.42, r * 0.98, 0.54, 0.07, 0.1);
  } else if (r > 1.2) {
    Q.cyl('bark', 0, 0.1, 0, 0.1, 0.07, 0.9, 6);
    Q.add('leaf', new THREE.IcosahedronGeometry(0.62, 0), 0, 1.35, 0);
    Q.add('leafDark', new THREE.IcosahedronGeometry(0.42, 0), 0.3, 1.1, 0.25);
  }
  const c = crystal(r * 0.16, r * 0.8);
  c.position.set(-r * 0.2, -r * 1.55, 0.1);
  Q.extra.push(c);
  shine(Q.extra, -r * 0.2, -r * 1.55, 0.1, r * 1.6, 0.5);
  const g = Q.finish();
  g.position.set(cx, y0, cz);
  g.userData.tick = ((t) => {
    g.position.y = y0 + Math.sin(t * 0.0007 + s.x) * 0.16;
    g.rotation.y = s.variant === 1 ? 0 : Math.sin(t * 0.00016 + s.y) * 0.4;
  }) as Tick;
  P.extra.push(g);
}

/** Laterne: gegabelter Pfosten, dazwischen schwebt ein Kristall */
function starlamp(P: Parts, s: Structure, base: number): void {
  const x = s.x + 0.5, z = s.y + 0.5;
  P.cyl('stoneDark', x, base - 0.1, z, 0.24, 0.18, 0.3, 6);
  P.cyl('violetDark', x, base + 0.2, z, 0.08, 0.06, 1.6, 6);
  for (const k of [-1, 1]) {
    P.box('violetDark', x + k * 0.14, base + 1.9, z, 0.07, 0.4, 0.07, 0, 0, -k * 0.7);
    P.box('violetDark', x + k * 0.26, base + 2.24, z, 0.06, 0.42, 0.06, 0, 0, k * 0.1);
  }
  const c = crystal(0.13, 0.52, 0x9fdcff, 0x4a9ae0), y0 = base + 2.42;
  c.position.set(x, y0, z);
  c.userData.tick = ((t) => { c.position.y = y0 + Math.sin(t * 0.0016 + x) * 0.06; c.rotation.y = t * 0.0006; }) as Tick;
  P.extra.push(c);
  shine(P.extra, x, y0, z, 1.7, 0.55);
}

export const ARCANE_BUILDERS: Partial<Record<Structure['kind'], (P: Parts, s: Structure, base: number) => void>> = { starshard, observatory, hathouse, floatrock, starlamp };
