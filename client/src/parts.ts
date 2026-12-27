// Bauteile für Bauwerke: eine Farbpalette und ein Sammler, der alle Teile gleicher Farbe zu einem
// Mesh zusammenfügt (wenige Zeichenaufrufe auch bei großen Städten).

import * as THREE from 'three';
import { SURFACE, boxUV, textures } from './textures.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const COLORS: Record<string, number> = {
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
  // Kanaleingang: dunkles Loch, Moos auf Stein und Erdhügel
  hole: 0x15140f,
  mossy: 0x55703c,
  mossyLight: 0x6d8c4a,
  shellOlive: 0x5f6e3a,
  rope: 0xc9b48d,
  // Läden und Innenräume
  plasterSage: 0xc4cfa6,
  thatch: 0xc9a14a,
  thatchDark: 0xa8843a,
  slateDeep: 0x3f4656,
  ember: 0xff8a3a,
  emberDark: 0xb2441e,
  terracotta: 0xb5653c,
  leaf: 0x5f9a4c,
  leafDark: 0x3f7a3a,
  gold: 0xc99a3c,
  blade: 0xc9d2da,
  potRed: 0xc8443a,
  potOrange: 0xe08a30,
  potYellow: 0xe6c44a,
  potBlue: 0x4a78c8,
  potGreen: 0x6abf5a,
  cork: 0xa07a4a,
  parchment: 0xe9d6a8,
  flower0: 0xe9a0bd,
  flower1: 0xf3d25b,
  flower2: 0xb9a6ef,
  bark: 0x5a4430,
  barkDark: 0x46331f,
  oakLeaf: 0x5e7a2c,
  oakLeafDark: 0x4a6424,
  oakGold: 0xb68a2a,
  logEnd: 0xd6b27a,
  rock: 0x8e877c,
  rockDark: 0x6f695f,
  rockLight: 0xa8a196,
  cable: 0x2e2c2a,
  gondola: 0xa8503e,
  rust: 0x8a5a3a,
  sea: 0x3f7f9a,
  hullTar: 0x3a2a1e,
  hullBlue: 0x2f5f82,
  hullCream: 0xe6d6b0,
  sail: 0xf2e9d2,
  sailStripe: 0xb8463a,
  // Käferwald, Pilzwelt, Adlerhorst
  soil: 0x7a5a3c,
  soilDark: 0x5c432c,
  bone: 0xe8dfc8,
  twig: 0x7b5a36,
  twigLight: 0x9a774a,
  featherWhite: 0xeef2f6,
  capGold: 0xd49a34,
  capGoldDark: 0xa8702a,
  capSpot: 0xfbf0d2,
  stemPale: 0xe4d8bc,
  gill: 0xc9a878,
  // Laternenkirche: heller Stein, Beere wie das Gewand der Heiler
  churchStone: 0xfff6e2,
  churchTrim: 0xfffaf0,
  roofBerry: 0xa8446c,
  berryDark: 0x74294a,
  berryCloth: 0x98385f,
  // Sternfall: heller Mondstein, violette Dächer, Kuppel mit Grünspan
  moonStone: 0xdcd9e8,
  moonTrim: 0xf3f0f8,
  roofViolet: 0x7a5cb4,
  violetDark: 0x4a3874,
  verdigris: 0x6fa8a0,
  verdigrisDark: 0x4f827e,
  starSilver: 0xb8bfd4,
  copper: 0xc47a48,
  copperDark: 0x8e5230,
  violetCloth: 0x5d4596,
  soot: 0x2c2624,
  // Irrlichtmoor: vergrautes Holz, Schilf
  driftwood: 0x7d7564,
  driftDark: 0x57503f,
  reedStraw: 0x8d8452,
  moorMoss: 0x5a7040,
};

/** Sammelt Teile je Material und fügt sie am Ende zu wenigen Meshes zusammen. */
export class Parts {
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
      // einheitlich machen: nur Positionen, ohne Index (Normalen und UVs entstehen danach neu).
      // Sonst scheitert das Zusammenfügen still, sobald ein Teil andere Attribute mitbringt, und fehlt dann ganz.
      const merged = mergeGeometries(list.map((g) => {
        const n = g.index ? g.toNonIndexed() : g;
        for (const name of Object.keys(n.attributes)) if (name !== 'position') n.deleteAttribute(name);
        return n;
      }), false);
      if (!merged) continue;
      merged.computeVertexNormals();
      const surf = SURFACE[mat];
      let material: THREE.MeshLambertMaterial;
      if (surf) {
        boxUV(merged, surf[1]);
        material = new THREE.MeshLambertMaterial({ color: new THREE.Color(COLORS[mat] ?? 0xff00ff).multiplyScalar(1.1), map: textures()[surf[0]], flatShading: true, transparent: fade });
      } else material = new THREE.MeshLambertMaterial({ color: COLORS[mat] ?? 0xff00ff, flatShading: true, transparent: fade });
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    for (const o of this.extra) g.add(o);
    return g;
  }
}


// ---------------------------------------------------------------- Pixel-Schilder

export function pixelTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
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
export const board = (g: CanvasRenderingContext2D, w: number, h: number): void => {
  g.fillStyle = '#e9d6a8';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#7a5434';
  g.fillRect(0, 0, w, 1);
  g.fillRect(0, h - 1, w, 1);
  g.fillRect(0, 0, 1, h);
  g.fillRect(w - 1, 0, 1, h);
};
export const pix = (g: CanvasRenderingContext2D, rows: string[], ox: number, oy: number, pal: Record<string, string>): void =>
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (pal[ch]) {
      g.fillStyle = pal[ch];
      g.fillRect(ox + x, oy + y, 1, 1);
    }
  }));

export const SIGNS: Record<string, (g: CanvasRenderingContext2D) => void> = {
  // Zauberstab mit Kristall
  staff: (g) => {
    board(g, 24, 24);
    pix(g, ['.......cc...', '......cwcc..', '....g.cccc..', '....g..cc.g.', '.....gggg.g.', '......hhgg..', '.....hh.....', '....hh......', '...hh.......', '..hh........', '.hh.........', 'hh..........'], 6, 6, { c: '#58b4e8', w: '#e8f8ff', g: '#c99a3c', h: '#6b4a30' });
  },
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

/** Große Dachschilder: dasselbe Symbol, aber es füllt fast die ganze Tafel */
export const ROOF_SIGNS: Record<string, (g: CanvasRenderingContext2D) => void> = {
  weapon: (g) => {
    board(g, 15, 15);
    pix(g, ['b.........b', '.b.......b.', '..b.....b..', '...b...b...', '....b.b....', '.....b.....', '....b.b....', '..gb...bg..', '..g.....g..', '.h.......h.', 'h.........h'], 2, 2, { b: '#c9d2da', g: '#c99a3c', h: '#6b4a30' });
  },
  potion: (g) => {
    board(g, 14, 14);
    pix(g, ['...cc...', '...ww...', '...ww...', '..wwww..', '.wrrrrw.', 'wrrwrrrw', 'wrrrrrrw', 'wrrrrrrw', '.wrrrrw.', '..wwww..'], 3, 2, { c: '#8a6440', w: '#d8e4ea', r: '#c8443a' });
  },
};

export function textSign(text: string, w: number, h: number): THREE.CanvasTexture {
  return pixelTexture(w, h, (g) => {
    board(g, w, h);
    g.fillStyle = '#3a2e20';
    g.font = `bold ${Math.round(h * 0.62)}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 1);
  });
}

/**
 * Holzschild mit eingeschnitzter Schrift, Breite passt sich dem Text an. h: Höhe in Weltmaßen;
 * maxW: höchstens so breit (die Schrift wird dann kleiner). Hochaufgelöst, damit die Schrift scharf
 * bleibt. Gibt das Mesh und seine Breite zurück.
 */
export function woodSign(text: string, h = 0.42, maxW = Infinity): { mesh: THREE.Mesh; width: number } {
  const S = 96; // Pixel pro Weltmaß
  const Hp = Math.round(h * S);
  const font = (size: number): string => `bold ${size}px Georgia, 'Palatino Linotype', 'Book Antiqua', serif`;
  const probe = document.createElement('canvas').getContext('2d')!;
  let size = Math.round(Hp * 0.52);
  probe.font = font(size);
  let tw = probe.measureText(text).width;
  const pad = Hp * 0.45;
  let Wp = Math.ceil(tw + pad * 2);
  const maxP = Math.floor(maxW * S);
  if (Wp > maxP) {
    size = Math.max(8, Math.floor(size * (maxP - pad * 2) / tw));
    probe.font = font(size);
    tw = probe.measureText(text).width;
    Wp = maxP;
  }
  const c = document.createElement('canvas');
  c.width = Wp;
  c.height = Hp;
  const g = c.getContext('2d')!;
  // zwei waagerechte Bretter mit Maserung
  const planks = 2;
  for (let k = 0; k < planks; k++) {
    const y0 = Math.round((k * Hp) / planks), y1 = Math.round(((k + 1) * Hp) / planks);
    const grad = g.createLinearGradient(0, y0, 0, y1);
    grad.addColorStop(0, k ? '#d0a877' : '#dcb584');
    grad.addColorStop(1, k ? '#b88f60' : '#c49b6a');
    g.fillStyle = grad;
    g.fillRect(0, y0, Wp, y1 - y0);
    g.strokeStyle = 'rgba(70,45,25,0.25)';
    g.lineWidth = 1;
    for (let j = 0; j < 4; j++) {
      const y = y0 + ((j + 0.7) * (y1 - y0)) / 4.5;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= Wp; x += 12) g.lineTo(x, y + Math.sin(x * 0.05 + j * 2 + k) * 1.4);
      g.stroke();
    }
    g.fillStyle = 'rgba(40,25,12,0.55)';
    g.fillRect(0, y1 - 1, Wp, 2);
  }
  // Rahmen und Nägel
  const b = Math.max(3, Math.round(Hp * 0.07));
  g.strokeStyle = '#5a3d24';
  g.lineWidth = b;
  g.strokeRect(b / 2, b / 2, Wp - b, Hp - b);
  g.fillStyle = '#3a3530';
  for (const [x, y] of [[b * 2.2, b * 2.2], [Wp - b * 2.2, b * 2.2], [b * 2.2, Hp - b * 2.2], [Wp - b * 2.2, Hp - b * 2.2]]) {
    g.beginPath();
    g.arc(x, y, b * 0.55, 0, Math.PI * 2);
    g.fill();
  }
  // eingeschnitzte Schrift: helle Kante unten, dunkle Kerbe darüber
  g.font = font(size);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,236,200,0.8)';
  g.fillText(text, Wp / 2, Hp / 2 + 2 + size * 0.04);
  g.fillStyle = '#24140a';
  g.fillText(text, Wp / 2, Hp / 2 + size * 0.04);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const width = Wp / S;
  const edge = new THREE.MeshLambertMaterial({ color: 0x5a3d24 });
  const face = new THREE.MeshLambertMaterial({ map: tex });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, h, 0.07), [edge, edge, edge, edge, face, face]);
  mesh.castShadow = true;
  return { mesh, width };
}

/** Schild als dünne Tafel mit Bild auf beiden großen Seiten */
export function signBoard(tex: THREE.Texture, w: number, h: number): THREE.Mesh {
  const edge = new THREE.MeshLambertMaterial({ color: COLORS.woodDark });
  const face = new THREE.MeshLambertMaterial({ map: tex });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), [edge, edge, edge, edge, face, face]);
  m.castShadow = true;
  return m;
}

