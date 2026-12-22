// Bauwerke der Stadt im selben Low-Poly-Stil wie Bäume und Obststand: Mauer mit Zinnen, Türme mit
// spitzen Dächern, das Südtor, Fachwerkhäuser, Läden mit Schild, Baustellen mit Gerüst, Brunnen,
// Marktstände, Brücken, Terrasse und Treppe. Gleiche Teile werden je Material zu einem Mesh
// zusammengefasst, damit die ganze Stadt nur wenige Zeichenaufrufe braucht.
// Koordinaten: Zelle (x, y) liegt bei Three.js (x, Höhe, y), Süden ist +z.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Structure } from '../../shared/src/index.js';

type Height = (x: number, y: number) => number;

const COLORS: Record<string, number> = {
  stone: 0xb9b2a2,
  stoneLight: 0xcac3b2,
  stoneDark: 0x8f887a,
  slate: 0x56627e,
  slateDark: 0x46506a,
  roofRed: 0xb5543c,
  roofSlate: 0x667590,
  roofBrown: 0x8c6a54,
  plaster0: 0xeadfc6,
  plaster1: 0xe3d2b0,
  plaster2: 0xdcd2c0,
  timber: 0x5e4330,
  wood: 0x9b7650,
  woodDark: 0x6e4f34,
  plank: 0xb08a5c,
  door: 0x6b4a30,
  iron: 0x4d4b48,
  glass: 0x3d4f66,
  shutter0: 0x5f8a5a,
  shutter1: 0x4f7898,
  shutter2: 0xa8503e,
  cloth0: 0xc65a48,
  cloth1: 0x4f86a8,
  cloth2: 0x6f9a4a,
  cloth3: 0xd1a23e,
  clothLight: 0xf1e4c4,
  goods0: 0xc8443a,
  goods1: 0xd9c55a,
  goods2: 0x7a5aa0,
  goods3: 0x9cc24e,
  sand: 0xd8c69a,
  log: 0x8a6440,
  rope: 0xc9b48d,
};

/** Sammelt Teile je Material und fügt sie am Ende zu wenigen Meshes zusammen. */
class Parts {
  private readonly geos = new Map<string, THREE.BufferGeometry[]>();
  readonly extra: THREE.Object3D[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();

  add(mat: string, geo: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): void {
    this.e.set(rx, ry, rz, 'YXZ');
    this.q.setFromEuler(this.e);
    this.m.compose(new THREE.Vector3(x, y, z), this.q, new THREE.Vector3(1, 1, 1));
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(this.m);
    g.deleteAttribute('uv');
    let list = this.geos.get(mat);
    if (!list) this.geos.set(mat, (list = []));
    list.push(g);
  }
  /** Quader mit Mittelpunkt (x, y, z) */
  box(mat: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0, rx = 0, rz = 0): void {
    this.add(mat, new THREE.BoxGeometry(sx, sy, sz), x, y, z, ry, rx, rz);
  }
  /** Quader von unten (y0) bis oben (y1) */
  block(mat: string, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number): void {
    this.box(mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0));
  }
  cyl(mat: string, x: number, y: number, z: number, r0: number, r1: number, h: number, seg = 10): void {
    this.add(mat, new THREE.CylinderGeometry(r1, r0, h, seg), x, y + h / 2, z);
  }
  /** fade: Teile können durchscheinend werden (Torsturz, wenn man darunter steht) */
  finish(fade = false): THREE.Group {
    const g = new THREE.Group();
    for (const [mat, list] of this.geos) {
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      merged.computeVertexNormals();
      const mesh = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ color: COLORS[mat] ?? 0xff00ff, flatShading: true, transparent: fade }));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    for (const o of this.extra) g.add(o);
    return g;
  }
}

const WALL_H = 2.0;
/** Abdeckplatten stehen etwas über dem Mauerwerk: zwei Flächen auf gleicher Höhe flackern */
const COPING = 0.03;
const TOWER_H = 2.7;
const CITY_CX = 36, CITY_CY = 33;

// ---------------------------------------------------------------- Pixel-Schilder

function pixelTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}
const board = (g: CanvasRenderingContext2D, w: number, h: number): void => {
  g.fillStyle = '#e9d6a8';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#7a5434';
  g.fillRect(0, 0, w, 1);
  g.fillRect(0, h - 1, w, 1);
  g.fillRect(0, 0, 1, h);
  g.fillRect(w - 1, 0, 1, h);
};
const pix = (g: CanvasRenderingContext2D, rows: string[], ox: number, oy: number, pal: Record<string, string>): void =>
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (pal[ch]) {
      g.fillStyle = pal[ch];
      g.fillRect(ox + x, oy + y, 1, 1);
    }
  }));

const SIGNS: Record<string, (g: CanvasRenderingContext2D) => void> = {
  // gekreuzte Schwerter
  weapon: (g) => {
    board(g, 24, 24);
    pix(g, ['b.........b', '.b.......b.', '..b.....b..', '...b...b...', '....b.b....', '.....b.....', '....b.b....', '..gb...bg..', '..g.....g..', '.h.......h.', 'h.........h'], 6, 5, { b: '#c9d2da', g: '#c99a3c', h: '#6b4a30' });
  },
  // bauchige Flasche mit rotem Trank
  potion: (g) => {
    board(g, 24, 24);
    pix(g, ['...cc...', '...ww...', '...ww...', '..wwww..', '.wrrrrw.', 'wrrwrrrw', 'wrrrrrrw', 'wrrrrrrw', '.wrrrrw.', '..wwww..'], 8, 6, { c: '#8a6440', w: '#d8e4ea', r: '#c8443a' });
  },
};

function textSign(text: string, w: number, h: number): THREE.CanvasTexture {
  return pixelTexture(w, h, (g) => {
    board(g, w, h);
    g.fillStyle = '#3a2e20';
    g.font = `bold ${Math.round(h * 0.62)}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 1);
  });
}

/** Schild als dünne Tafel mit Bild auf beiden großen Seiten */
function signBoard(tex: THREE.Texture, w: number, h: number): THREE.Mesh {
  const edge = new THREE.MeshLambertMaterial({ color: COLORS.woodDark });
  const face = new THREE.MeshLambertMaterial({ map: tex });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), [edge, edge, edge, edge, face, face]);
  m.castShadow = true;
  return m;
}

// ---------------------------------------------------------------- Bauwerke

/** Zinnen entlang einer Kante (von a nach b, auf Höhe y) */
function merlons(P: Parts, ax: number, az: number, bx: number, bz: number, y: number): void {
  const len = Math.hypot(bx - ax, bz - az);
  const n = Math.max(1, Math.round(len / 0.9));
  const ry = Math.atan2(-(bz - az), bx - ax);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    P.box('stoneLight', ax + (bx - ax) * t, y + 0.22, az + (bz - az) * t, 0.5, 0.44, 0.32, ry);
  }
}

function wall(P: Parts, s: Structure, base: number): void {
  P.block('stone', s.x, s.y, s.x + s.w, s.y + s.h, base - 0.3, base + WALL_H);
  // Abdeckung und Zinnen auf beiden Kanten des Wehrgangs
  const horiz = s.w >= s.h;
  P.block('stoneLight', s.x - 0.04, s.y - 0.04, s.x + s.w + 0.04, s.y + s.h + 0.04, base + WALL_H - 0.12, base + WALL_H + COPING);
  if (horiz) {
    merlons(P, s.x, s.y + 0.16, s.x + s.w, s.y + 0.16, base + WALL_H);
    merlons(P, s.x, s.y + s.h - 0.16, s.x + s.w, s.y + s.h - 0.16, base + WALL_H);
  } else {
    merlons(P, s.x + 0.16, s.y, s.x + 0.16, s.y + s.h, base + WALL_H);
    merlons(P, s.x + s.w - 0.16, s.y, s.x + s.w - 0.16, s.y + s.h, base + WALL_H);
  }
  // Steinlagen als dunklere Bänder an der Außenseite
  const outerZ = s.y + s.h / 2 > CITY_CY ? s.y + s.h + 0.02 : s.y - 0.02;
  const outerX = s.x + s.w / 2 > CITY_CX ? s.x + s.w + 0.02 : s.x - 0.02;
  for (const y of [0.7, 1.5]) {
    if (horiz) {
      P.box('stoneDark', s.x + s.w / 2, base + y, outerZ, s.w, 0.06, 0.04);
      P.box('stoneDark', s.x + s.w / 2, base + y, s.y + s.h - outerZ + s.y, s.w, 0.06, 0.04);
    } else {
      P.box('stoneDark', outerX, base + y, s.y + s.h / 2, 0.04, 0.06, s.h);
      P.box('stoneDark', s.x + s.w - outerX + s.x, base + y, s.y + s.h / 2, 0.04, 0.06, s.h);
    }
  }
}

function tower(P: Parts, s: Structure, base: number): void {
  const r = s.w / 2;
  P.cyl('stone', s.x, base - 0.3, s.y, r, r * 0.94, TOWER_H + 0.3, 12);
  P.cyl('stoneLight', s.x, base + TOWER_H - 0.15, s.y, r * 1.06, r * 1.06, 0.3, 12);
  // spitzes Schieferdach mit kleiner Spitze
  P.add('slate', new THREE.ConeGeometry(r * 1.08, r * 1.15, 12), s.x, base + TOWER_H + 0.15 + r * 0.575, s.y);
  P.cyl('iron', s.x, base + TOWER_H + 0.15 + r * 1.15, s.y, 0.04, 0.04, 0.4, 5);
  // Schießscharten rundum
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    P.box('slateDark', s.x + Math.cos(a) * r * 0.96, base + 1.7, s.y + Math.sin(a) * r * 0.96, 0.12, 0.45, 0.12, -a);
  }
}

function gate(P: Parts, s: Structure, base: number): void {
  const H = 2.1; // lichte Höhe
  // Sturz über der Öffnung mit Zinnen. Er wird durchscheinend, solange jemand im Torbogen steht
  // (die Kamera schaut von Süden, sonst wäre die eigene Figur dort verdeckt).
  const L = new Parts();
  L.block('stone', s.x, s.y, s.x + s.w, s.y + s.h, base + H, base + WALL_H + 0.4);
  L.block('stoneLight', s.x - 0.05, s.y - 0.05, s.x + s.w + 0.05, s.y + s.h + 0.05, base + WALL_H + 0.28, base + WALL_H + 0.4 + COPING);
  merlons(L, s.x, s.y + 0.16, s.x + s.w, s.y + 0.16, base + WALL_H + 0.4);
  merlons(L, s.x, s.y + s.h - 0.16, s.x + s.w, s.y + s.h - 0.16, base + WALL_H + 0.4);
  L.block('stoneDark', s.x, s.y - 0.03, s.x + s.w, s.y + s.h + 0.03, base + H - 0.08, base + H);
  const lintel = L.finish(true);
  lintel.userData.fade = { x0: s.x, y0: s.y - 1, x1: s.x + s.w, y1: s.y + s.h };
  P.extra.push(lintel);
  // offene Torflügel, an die Laibung geklappt
  for (const side of [0, 1]) {
    const x = side ? s.x + s.w - 0.08 : s.x + 0.08;
    P.block('door', x - 0.06, s.y + 0.1, x + 0.06, s.y + s.h - 0.1, base, base + H - 0.1);
    for (const y of [0.5, 1.6]) P.block('iron', x - 0.08, s.y + 0.1, x + 0.08, s.y + s.h - 0.1, base + y, base + y + 0.08);
  }
  // Wappenschild mit dem Namen der Stadt über dem Tor (außen, nach Süden)
  if (s.label) {
    const sign = signBoard(textSign(s.label, 48, 12), 2.6, 0.62);
    sign.position.set(s.x + s.w / 2, base + H + 0.48, s.y + s.h + 0.04);
    P.extra.push(sign);
  }
}

function gateShut(P: Parts, s: Structure, base: number): void {
  P.block('stone', s.x, s.y, s.x + s.w, s.y + s.h, base - 0.3, base + WALL_H + 0.3);
  P.block('stoneLight', s.x - 0.05, s.y - 0.05, s.x + s.w + 0.05, s.y + s.h + 0.05, base + WALL_H + 0.18, base + WALL_H + 0.3 + COPING);
  // geschlossenes Holztor auf beiden Seiten
  for (const x of [s.x - 0.04, s.x + s.w + 0.04]) {
    P.block('door', x - 0.05, s.y + 0.4, x + 0.05, s.y + s.h - 0.4, base, base + 2.2);
    for (const y of [0.5, 1.6]) P.block('iron', x - 0.07, s.y + 0.4, x + 0.07, s.y + s.h - 0.4, base + y, base + y + 0.08);
  }
}

function grate(P: Parts, s: Structure, base: number): void {
  // Mauerbogen über dem Bach, darunter ein Eisengitter
  P.block('stone', s.x, s.y, s.x + s.w, s.y + s.h, base + 0.9, base + WALL_H);
  P.block('stoneLight', s.x - 0.04, s.y - 0.04, s.x + s.w + 0.04, s.y + s.h + 0.04, base + WALL_H - 0.12, base + WALL_H + COPING);
  merlons(P, s.x + 0.16, s.y, s.x + 0.16, s.y + s.h, base + WALL_H);
  merlons(P, s.x + s.w - 0.16, s.y, s.x + s.w - 0.16, s.y + s.h, base + WALL_H);
  for (let z = s.y + 0.2; z < s.y + s.h; z += 0.35) P.box('iron', s.x + s.w / 2, base + 0, z, 0.08, 1.9, 0.08);
  P.box('iron', s.x + s.w / 2, base + 0.6, s.y + s.h / 2, 0.1, 0.08, s.h);
}

/** Satteldach über einem Rechteck; First entlang der längeren Seite */
function roof(P: Parts, mat: string, x0: number, z0: number, w: number, d: number, y: number, gableMat: string): void {
  const alongX = w >= d;
  const span = alongX ? d : w, len = alongX ? w : d;
  const rise = Math.min(1.6, span * 0.42);
  const over = 0.28;
  const half = span / 2 + over;
  const slope = Math.atan2(rise, span / 2);
  const plate = Math.hypot(half, rise * (half / (span / 2)));
  const cx = x0 + w / 2, cz = z0 + d / 2;
  for (const side of [-1, 1]) {
    const off = (span / 4 + over / 2) * side;
    const yy = y + rise / 2 - (over / 2) * Math.tan(slope);
    if (alongX) P.box(mat, cx, yy, cz + off, len + over * 2, 0.12, plate, 0, side * slope);
    else P.box(mat, cx + off, yy, cz, plate, 0.12, len + over * 2, 0, 0, -side * slope);
  }
  // Giebeldreiecke an den Enden
  const shape = new THREE.Shape([new THREE.Vector2(-span / 2, 0), new THREE.Vector2(span / 2, 0), new THREE.Vector2(0, rise)]);
  const tri = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false });
  for (const end of [0, 1]) {
    if (alongX) P.add(gableMat, tri, end ? x0 + w - 0.12 : x0 + 0.02, y, cz, Math.PI / 2);
    else P.add(gableMat, tri, cx, y, end ? z0 + d - 0.12 : z0 + 0.02);
  }
  // Firstbalken
  if (alongX) P.box('timber', cx, y + rise + 0.02, cz, len + over * 2, 0.1, 0.12);
  else P.box('timber', cx, y + rise + 0.02, cz, 0.12, 0.1, len + over * 2);
}

/** Punkt auf einer Seite des Hauses: Seite (0 = Süd, 2 = West, 4 = Nord, 6 = Ost), Anteil t entlang, Abstand out */
function onSide(s: Structure, face: number, t: number, out: number): { x: number; z: number; ry: number } {
  switch (face) {
    case 2: return { x: s.x - out, z: s.y + s.h * t, ry: Math.PI / 2 };
    case 4: return { x: s.x + s.w * t, z: s.y - out, ry: 0 };
    case 6: return { x: s.x + s.w + out, z: s.y + s.h * t, ry: Math.PI / 2 };
    default: return { x: s.x + s.w * t, z: s.y + s.h + out, ry: 0 };
  }
}
const sideLen = (s: Structure, face: number): number => (face === 2 || face === 6 ? s.h : s.w);

function house(P: Parts, s: Structure, base: number, shop: boolean): void {
  const v = s.variant ?? 0;
  const plaster = `plaster${v % 3}`;
  const roofMat = shop ? 'roofRed' : ['roofRed', 'roofSlate', 'roofBrown'][v % 3];
  const face = s.face ?? 0;
  const wallH = shop ? 2.3 : 2.0;
  const i = 0.12;
  P.block('stoneDark', s.x + 0.05, s.y + 0.05, s.x + s.w - 0.05, s.y + s.h - 0.05, base - 0.2, base + 0.25);
  P.block(plaster, s.x + i, s.y + i, s.x + s.w - i, s.y + s.h - i, base + 0.25, base + wallH);
  // Fachwerk: Eckpfosten und ein umlaufender Balken
  for (const [x, z] of [[s.x + i, s.y + i], [s.x + s.w - i, s.y + i], [s.x + i, s.y + s.h - i], [s.x + s.w - i, s.y + s.h - i]]) P.box('timber', x, base + 0.25 + (wallH - 0.25) / 2, z, 0.2, wallH - 0.25, 0.2);
  for (const y of [base + 1.15, base + wallH - 0.05]) {
    P.box('timber', s.x + s.w / 2, y, s.y + i, s.w - 0.2, 0.1, 0.06);
    P.box('timber', s.x + s.w / 2, y, s.y + s.h - i, s.w - 0.2, 0.1, 0.06);
    P.box('timber', s.x + i, y, s.y + s.h / 2, 0.06, 0.1, s.h - 0.2);
    P.box('timber', s.x + s.w - i, y, s.y + s.h / 2, 0.06, 0.1, s.h - 0.2);
  }
  roof(P, roofMat, s.x, s.y, s.w, s.h, base + wallH, plaster);
  // Schornstein
  if (!shop || s.sign === 'weapon') P.block('stoneDark', s.x + s.w * 0.7, s.y + s.h * 0.3, s.x + s.w * 0.7 + 0.45, s.y + s.h * 0.3 + 0.45, base + wallH, base + wallH + Math.min(1.6, Math.min(s.w, s.h) * 0.42) + 0.5);
  // Tür vorn in der Mitte
  const door = onSide(s, face, 0.5, i - 0.02);
  P.box('door', door.x, base + 0.25 + 0.75, door.z, 0.9, 1.5, 0.1, door.ry);
  P.box('timber', door.x, base + 0.25 + 1.55, door.z, 1.1, 0.12, 0.14, door.ry);
  // Fenster mit Läden auf allen vier Seiten, nicht über der Tür
  const shutter = `shutter${v % 3}`;
  for (const f of [0, 2, 4, 6]) {
    const L = sideLen(s, f);
    const n = Math.max(1, Math.floor(L / 2.2));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      if (f === face && Math.abs(t - 0.5) < 0.22) continue;
      const p = onSide(s, f, t, i - 0.03);
      P.box('glass', p.x, base + 1.55, p.z, 0.5, 0.55, 0.06, p.ry);
      P.box('timber', p.x, base + 1.25, p.z, 0.62, 0.07, 0.1, p.ry);
      for (const sd of [-1, 1]) {
        const ox = p.ry ? 0 : sd * 0.4, oz = p.ry ? sd * 0.4 : 0;
        P.box(shutter, p.x + ox, base + 1.55, p.z + oz, 0.24, 0.58, 0.05, p.ry);
      }
    }
  }
  if (!shop) return;
  // Laden: gestreiftes Vordach über der Tür, Schild an einem Ausleger, ein paar Fässer
  const a = onSide(s, face, 0.5, i + 0.42);
  const across = face === 2 || face === 6;
  for (let k = 0; k < 6; k++) {
    const t = (k - 2.5) * 0.4;
    const x = across ? a.x : a.x + t, z = across ? a.z + t : a.z;
    const tilt = face === 6 ? -0.35 : face === 2 ? 0.35 : 0.35;
    if (across) P.box(k % 2 ? 'clothLight' : 'cloth0', x, base + 2.05, z, 0.85, 0.05, 0.4, 0, 0, tilt);
    else P.box(k % 2 ? 'clothLight' : 'cloth0', x, base + 2.05, z, 0.4, 0.05, 0.85, 0, face === 4 ? -0.35 : 0.35);
  }
  const arm = onSide(s, face, 0.2, i + 0.5);
  P.box('timber', arm.x, base + 2.35, arm.z, across ? 0.9 : 0.08, 0.08, across ? 0.08 : 0.9, 0);
  const sign = signBoard(pixelTexture(24, 24, SIGNS[s.sign ?? 'weapon']), 0.62, 0.62);
  const sp = onSide(s, face, 0.2, i + 0.72);
  sign.position.set(sp.x, base + 1.95, sp.z);
  sign.rotation.y = across ? 0 : Math.PI / 2;
  P.extra.push(sign);
  const bp = onSide(s, face, 0.82, i + 0.45);
  P.cyl('wood', bp.x, base, bp.z, 0.28, 0.3, 0.7, 8);
  P.cyl('iron', bp.x, base + 0.15, bp.z, 0.31, 0.31, 0.06, 8);
  P.cyl('iron', bp.x, base + 0.52, bp.z, 0.29, 0.29, 0.06, 8);
  if (s.sign === 'weapon') {
    // Schwerter im Fass
    for (const [dx, dz, r] of [[-0.08, 0.05, 0.15], [0.1, -0.06, -0.12], [0, 0.1, 0.05]]) P.box('iron', bp.x + dx, base + 1.0, bp.z + dz, 0.06, 0.7, 0.03, 0, r, r);
  } else {
    // Kräuter im Topf
    for (const [dx, dz] of [[-0.1, 0], [0.1, 0.05], [0, -0.1]]) P.add('goods3', new THREE.IcosahedronGeometry(0.16, 0), bp.x + dx, base + 0.85, bp.z + dz);
  }
}

function site(P: Parts, s: Structure, base: number): void {
  const v = s.variant ?? 0;
  // Fundament
  P.block('stoneDark', s.x + 0.1, s.y + 0.1, s.x + s.w - 0.1, s.y + s.h - 0.1, base - 0.2, base + 0.3);
  P.block('sand', s.x + 0.3, s.y + 0.3, s.x + s.w - 0.3, s.y + s.h - 0.3, base + 0.3, base + 0.33);
  // halb hochgezogene Mauern auf der Rückseite und einer Seite, oben unregelmäßig
  const face = s.face ?? 0;
  const back = (face + 4) % 8;
  for (const f of [back, (face + 2) % 8]) {
    const L = sideLen(s, f);
    const n = Math.max(2, Math.round(L / 0.8));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const h = 0.6 + v * 0.35 + ((k * 7 + v * 3) % 5) * 0.12;
      const p = onSide(s, f, t, -0.35);
      P.box('plaster0', p.x, base + 0.3 + h / 2, p.z, p.ry ? 0.3 : L / n + 0.01, h, p.ry ? L / n + 0.01 : 0.3);
    }
  }
  // Gerüst: Stangen rundum und Laufbretter
  const poleH = 2.2 + v * 0.5;
  for (const f of [0, 2, 4, 6]) {
    const L = sideLen(s, f);
    const n = Math.max(2, Math.round(L / 2));
    for (let k = 0; k <= n; k++) {
      const p = onSide(s, f, k / n, 0.15);
      P.box('woodDark', p.x, base + poleH / 2, p.z, 0.08, poleH, 0.08);
    }
    for (const y of [1.1, poleH - 0.1]) {
      const p = onSide(s, f, 0.5, 0.15);
      P.box('plank', p.x, base + y, p.z, p.ry ? 0.3 : L, 0.06, p.ry ? L : 0.3);
    }
  }
  // Holzstapel und Steinhaufen vor der Baustelle
  const pile = onSide(s, face, 0.25, -0.9);
  for (let k = 0; k < 3; k++) for (let j = 0; j < 3 - k; j++) {
    const ry = face === 2 || face === 6 ? 0 : Math.PI / 2;
    P.add('log', new THREE.CylinderGeometry(0.09, 0.09, 1.4, 6).rotateZ(Math.PI / 2), pile.x + (ry ? 0 : (j - (2 - k) / 2) * 0.2), base + 0.42 + k * 0.17, pile.z + (ry ? (j - (2 - k) / 2) * 0.2 : 0), ry);
  }
  const stones = onSide(s, face, 0.75, -0.9);
  for (let k = 0; k < 5; k++) P.add('stoneLight', new THREE.DodecahedronGeometry(0.2, 0), stones.x + Math.cos(k * 2.4) * 0.3, base + 0.45 + (k > 2 ? 0.2 : 0), stones.z + Math.sin(k * 2.4) * 0.3);
  // Schild mit dem künftigen Namen
  if (s.label) {
    const p = onSide(s, face, 0.5, 0.45);
    const sign = signBoard(textSign(s.label, 48, 14), 1.4, 0.42);
    sign.position.set(p.x, base + 1.0, p.z);
    sign.rotation.y = p.ry;
    P.extra.push(sign);
    P.box('woodDark', p.x, base + 0.45, p.z, 0.07, 0.9, 0.07);
  }
}

function fountain(P: Parts, s: Structure, base: number): void {
  const r = s.w / 2;
  // flacher Boden und ein Rand aus Steinblöcken, innen steht das Wasser
  P.cyl('stoneDark', s.x, base - 0.1, s.y, r, r, 0.2, 16);
  const n = 18;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const seg = 2 * Math.PI * (r - 0.18) / n + 0.06;
    P.box('stone', s.x + Math.cos(a) * (r - 0.18), base + 0.25, s.y + Math.sin(a) * (r - 0.18), 0.36, 0.5, seg, -a);
    P.box('stoneLight', s.x + Math.cos(a) * (r - 0.18), base + 0.53, s.y + Math.sin(a) * (r - 0.18), 0.44, 0.08, seg + 0.02, -a);
  }
  P.cyl('stone', s.x, base, s.y, 0.3, 0.24, 1.35, 8);
  P.cyl('stoneLight', s.x, base + 1.3, s.y, 0.55, 0.85, 0.22, 12);
  P.add('stoneLight', new THREE.IcosahedronGeometry(0.2, 0), s.x, base + 1.7, s.y);
  const water = new THREE.Mesh(new THREE.CircleGeometry(r - 0.15, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6fb0cf, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 }));
  water.position.set(s.x, base + 0.38, s.y);
  water.receiveShadow = true;
  P.extra.push(water);
  const bowl = new THREE.Mesh(new THREE.CircleGeometry(0.75, 12).rotateX(-Math.PI / 2), water.material);
  bowl.position.set(s.x, base + 1.53, s.y);
  P.extra.push(bowl);
}

function stall(P: Parts, s: Structure, base: number): void {
  const v = s.variant ?? 0;
  const cx = s.x + s.w / 2, cz = s.y + s.h / 2;
  const front = s.face === 4 ? -1 : 1;
  P.block('wood', s.x + 0.15, cz - 0.3, s.x + s.w - 0.15, cz + 0.3, base, base + 0.8);
  for (const [dx, dz] of [[-0.85, -0.42], [0.85, -0.42], [-0.85, 0.42], [0.85, 0.42]]) P.box('woodDark', cx + dx, base + 1.0, cz + dz, 0.07, 2.0, 0.07);
  for (let k = 0; k < 6; k++) P.box(k % 2 ? 'clothLight' : `cloth${v % 4}`, s.x + 0.1 + (k + 0.5) * ((s.w - 0.2) / 6), base + 2.0, cz, (s.w - 0.2) / 6, 0.05, 1.3, 0, front * 0.2);
  for (let k = 0; k < 4; k++) P.box(`goods${(k + v) % 4}`, s.x + 0.45 + k * 0.38, base + 0.9, cz + front * 0.08, 0.3, 0.2, 0.3);
}

function bridge(P: Parts, s: Structure, base: number): void {
  const along = s.face === 0; // Gasse läuft von Nord nach Süd
  const x0 = s.x, z0 = s.y - (along ? 0.4 : 0), x1 = s.x + s.w, z1 = s.y + s.h + (along ? 0.4 : 0);
  const X0 = along ? x0 : x0 - 0.4, X1 = along ? x1 : x1 + 0.4;
  P.block('wood', X0, z0, X1, z1, base - 0.12, base + 0.06);
  // Planken
  if (along) for (let z = z0 + 0.25; z < z1; z += 0.5) P.box('woodDark', (X0 + X1) / 2, base + 0.065, z, X1 - X0, 0.01, 0.04);
  else for (let x = X0 + 0.25; x < X1; x += 0.5) P.box('woodDark', x, base + 0.065, (z0 + z1) / 2, 0.04, 0.01, z1 - z0);
  // Geländer an beiden Seiten
  for (const side of [0, 1]) {
    if (along) {
      const x = side ? X1 - 0.06 : X0 + 0.06;
      for (let z = z0 + 0.1; z <= z1; z += 1) P.box('woodDark', x, base + 0.45, z, 0.1, 0.8, 0.1);
      P.box('wood', x, base + 0.82, (z0 + z1) / 2, 0.1, 0.08, z1 - z0);
    } else {
      const z = side ? z1 - 0.06 : z0 + 0.06;
      for (let x = X0 + 0.1; x <= X1; x += 1) P.box('woodDark', x, base + 0.45, z, 0.1, 0.8, 0.1);
      P.box('wood', (X0 + X1) / 2, base + 0.82, z, X1 - X0, 0.08, 0.1);
    }
  }
}

function terrace(P: Parts, s: Structure, all: Structure[]): void {
  const h = s.variant ?? 1;
  const stairs = all.find((x) => x.kind === 'stairs');
  // Stützmauern: links, rechts und vorn (mit Lücke für die Treppe); hinten liegt die Stadtmauer
  P.block('stone', s.x, s.y, s.x + 1, s.y + s.h, -0.3, h + 0.05);
  P.block('stone', s.x + s.w - 1, s.y, s.x + s.w, s.y + s.h, -0.3, h + 0.05);
  const fz0 = s.y + s.h - 1, fz1 = s.y + s.h;
  if (stairs) {
    P.block('stone', s.x + 1, fz0, stairs.x, fz1, -0.3, h + 0.05);
    P.block('stone', stairs.x + stairs.w, fz0, s.x + s.w - 1, fz1, -0.3, h + 0.05);
  } else P.block('stone', s.x + 1, fz0, s.x + s.w - 1, fz1, -0.3, h + 0.05);
  // Abdeckplatten und eine niedrige Brüstung vorn
  P.block('stoneLight', s.x - 0.04, fz0 - 0.04, (stairs?.x ?? s.x + s.w) + 0.04, fz1 + 0.04, h + 0.05, h + 0.12);
  if (stairs) P.block('stoneLight', stairs.x + stairs.w - 0.04, fz0 - 0.04, s.x + s.w + 0.04, fz1 + 0.04, h + 0.05, h + 0.12);
  for (const x of [s.x + 0.5, s.x + s.w - 0.5]) P.block('stoneLight', x - 0.54, s.y, x + 0.54, fz1 + 0.04, h + 0.05, h + 0.12);
  for (let x = s.x + 0.5; x < s.x + s.w; x += 1.6) {
    if (stairs && x > stairs.x - 0.3 && x < stairs.x + stairs.w + 0.3) continue;
    P.box('stoneLight', x, h + 0.35, fz0 + 0.5, 0.3, 0.5, 0.3);
  }
}

function stairsBuild(P: Parts, s: Structure): void {
  const h = s.variant ?? 1;
  const steps = 5;
  for (let k = 0; k < steps; k++) {
    // von oben (Norden) nach unten (Süden)
    const top = h - (h / steps) * k;
    const z0 = s.y + (k / steps) * s.h, z1 = s.y + ((k + 1) / steps) * s.h;
    P.block(k % 2 ? 'stone' : 'stoneLight', s.x, z0, s.x + s.w, z1, -0.2, top);
  }
  for (const x of [s.x - 0.2, s.x + s.w + 0.2]) P.block('stone', x - 0.2, s.y, x + 0.2, s.y + s.h, -0.2, h + 0.1);
}

/** Baut alle Bauwerke einer Karte. */
export function buildStructures(list: Structure[], heightAt: Height): THREE.Group {
  const P = new Parts();
  for (const s of list) {
    const cx = s.kind === 'tower' || s.kind === 'fountain' ? s.x : s.x + s.w / 2;
    const cy = s.kind === 'tower' || s.kind === 'fountain' ? s.y : s.y + s.h / 2;
    const base = s.kind === 'bridge' || s.kind === 'grate' ? 0 : heightAt(cx, cy);
    switch (s.kind) {
      case 'wall': wall(P, s, base); break;
      case 'tower': tower(P, s, base); break;
      case 'gate': gate(P, s, base); break;
      case 'gateShut': gateShut(P, s, base); break;
      case 'grate': grate(P, s, 0); break;
      case 'house': house(P, s, base, false); break;
      case 'shop': house(P, s, base, true); break;
      case 'site': site(P, s, base); break;
      case 'fountain': fountain(P, s, base); break;
      case 'stall': stall(P, s, base); break;
      case 'bridge': bridge(P, s, 0); break;
      case 'terrace': terrace(P, s, list); break;
      case 'stairs': stairsBuild(P, s); break;
      case 'road': break;
    }
  }
  return P.finish();
}

// ---------------------------------------------------------------- Gemauerter Bach

/** Mitte des Bachs bei x (lineare Interpolation zwischen den Punkten) */
export function streamCenter(pts: [number, number][], x: number): number {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return pts[pts.length - 1][1];
}

/** Pixeltextur für fließendes Wasser: tiefes Blau in der Mitte, hellere Ränder, Glanzstriche. */
function waterTexture(): THREE.CanvasTexture {
  const W = 64, H = 24;
  return pixelTexture(W, H, (g) => {
    for (let y = 0; y < H; y++) {
      const e = Math.abs(y - (H - 1) / 2) / ((H - 1) / 2); // 0 Mitte, 1 Rand
      const r = Math.round(52 + e * 30), gg = Math.round(112 + e * 40), b = Math.round(150 + e * 22);
      g.fillStyle = `rgb(${r},${gg},${b})`;
      g.fillRect(0, y, W, 1);
    }
    // Glanzstriche in Fließrichtung, versetzt
    let s = 7;
    const rnd = (): number => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 26; k++) {
      const y = 2 + Math.floor(rnd() * (H - 4)), x = Math.floor(rnd() * W), len = 2 + Math.floor(rnd() * 5);
      g.fillStyle = rnd() > 0.35 ? 'rgba(200,232,240,0.75)' : 'rgba(255,255,255,0.9)';
      for (let i = 0; i < len; i++) g.fillRect((x + i) % W, y, 1, 1);
    }
    // heller Saum an der Mauer
    g.fillStyle = 'rgba(214,236,236,0.8)';
    for (let x = 0; x < W; x++) {
      if ((x * 7) % 5 < 3) g.fillRect(x, 0, 1, 1);
      if ((x * 3) % 5 < 3) g.fillRect(x, H - 1, 1, 1);
    }
  });
}

/**
 * Kanal: Kaimauern aus Stein folgen der geschwungenen Mittellinie (unter Brücken ausgespart),
 * dazwischen ein Wasserband mit fließender Pixeltextur. Gibt die Textur zum Animieren zurück.
 */
export function buildCanal(stream: { pts: [number, number][]; half: number }, width: number, waterLevel: number, bridges: Structure[]): { group: THREE.Group; tex: THREE.Texture } {
  const P = new Parts();
  const { pts, half } = stream;
  // Um jede Brücke: unter dem Deck nur eine niedrige Mauer, davor und dahinter Platz für die Pfeiler
  const PILLAR = 0.5;
  const zone = (x0: number, x1: number): 'free' | 'under' | 'gap' => {
    for (const b of bridges) {
      if (x0 >= b.x && x1 <= b.x + b.w) return 'under';
      if (x1 > b.x - PILLAR - 0.05 && x0 < b.x + b.w + PILLAR + 0.05) return 'gap';
    }
    return 'free';
  };
  // Lage der Kaimauer: von der Mittellinie um die halbe Breite nach außen versetzt (in Kurven auch
  // seitlich, daher wird für Brücken und Pfeiler immer die tatsächliche Mauerlage genommen)
  const off = half + 0.13;
  const quay = (x: number, side: number): [number, number] => {
    const ax = x - 0.1, bx = x + 0.1, ay = streamCenter(pts, ax), by = streamCenter(pts, bx);
    const l = Math.hypot(bx - ax, by - ay);
    return [x - ((by - ay) / l) * off * side, streamCenter(pts, x) + ((bx - ax) / l) * off * side];
  };
  // Mauerstücke von 0,25 Feldern, damit sie der Kurve eng folgen
  for (let x = 1.5; x < width - 1.5; x += 0.25) {
    for (const side of [-1, 1]) {
      const [x0, z0] = quay(x, side), [x1, z1] = quay(x + 0.25, side);
      const kind = zone(Math.min(x0, x1), Math.max(x0, x1));
      if (kind === 'gap') continue;
      const len = Math.hypot(x1 - x0, z1 - z0) + 0.03;
      const ang = Math.atan2(-(z1 - z0), x1 - x0);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (kind === 'under') P.box('stoneDark', cx, -0.55, cz, len, 0.82, 0.26, ang);
      else {
        P.box(Math.floor(x * 2 + (side > 0 ? 1 : 0)) % 3 ? 'stone' : 'stoneDark', cx, -0.42, cz, len, 1.08, 0.26, ang);
        P.box('stoneLight', cx, 0.15, cz, len, 0.07, 0.36, ang);
      }
    }
  }
  // Brückenpfeiler in den Lücken vor und hinter jeder Brücke, genau auf der Mauerlinie
  for (const b of bridges) {
    for (const target of [b.x - PILLAR / 2 - 0.03, b.x + b.w + PILLAR / 2 + 0.03]) {
      for (const side of [-1, 1]) {
        // den Punkt der Mauer suchen, der bei x = target liegt
        let x = target;
        for (let k = 0; k < 4; k++) x += target - quay(x, side)[0];
        const [, z] = quay(x, side);
        P.box('stone', target, -0.3, z, PILLAR, 1.2, 0.5);
        P.box('stoneLight', target, 0.33, z, PILLAR + 0.06, 0.08, 0.58);
      }
    }
  }
  const group = P.finish();
  // Wasserband entlang der Kurve
  const tex = waterTexture();
  tex.wrapS = THREE.RepeatWrapping;
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  let u = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const [ax, ay] = pts[Math.max(0, i - 1)], [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const nx = -(by - ay) / l, ny = (bx - ax) / l;
    if (i > 0) u += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]) / 4;
    const w = half + 0.05;
    pos.push(x - nx * w, waterLevel, y - ny * w, x + nx * w, waterLevel, y + ny * w);
    uv.push(u, 1, u, 0);
    if (i > 0) {
      const a = (i - 1) * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const water = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, transparent: true, opacity: 0.92, roughness: 0.25, metalness: 0.05, side: THREE.DoubleSide }));
  water.receiveShadow = true;
  group.add(water);
  return { group, tex };
}
