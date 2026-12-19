// Der Obststand: ein kleiner Holzstand mit gestreiftem Sonnendach und Obstkisten, im selben
// Low-Poly-Stil wie Bäume und Steine. Vorderseite zeigt nach +z (Süden, zur Kamera).
// Maße in Metern (1 Zelle = 1 m, die Figur ist 1,75 m groß).

import * as THREE from 'three';

const lambert = (color: number, flat = true): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color, flatShading: flat });

const M = {
  post: lambert(0x7a5434),
  plank: lambert(0x9c6d43),
  plankDark: lambert(0x875c38),
  top: lambert(0xb5834f),
  crate: lambert(0xc0915a),
  crateInside: lambert(0x6b4a2e),
  clothLight: new THREE.MeshLambertMaterial({ color: 0xf1e4c4, flatShading: true, side: THREE.DoubleSide }),
  clothRed: new THREE.MeshLambertMaterial({ color: 0xc65a48, flatShading: true, side: THREE.DoubleSide }),
  apple: lambert(0xc8443a),
  appleGreen: lambert(0x9cc24e),
  pear: lambert(0xd9c55a),
  plum: lambert(0x6a4a8a),
  leaf: lambert(0x5f9a4c),
  stem: lambert(0x5a3e26),
  barrel: lambert(0x8a5d36),
  hoop: lambert(0x5b5550),
};

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

/** Ein Haufen Früchte auf einer Fläche (leicht gewölbt, damit es voll aussieht). */
function fruitPile(w: number, d: number, mats: THREE.Material[], seed: number): THREE.Group {
  const g = new THREE.Group();
  let s = seed;
  const rnd = (): number => ((s = (s * 16807) % 2147483647) / 2147483647);
  const r = 0.065;
  const geo = new THREE.IcosahedronGeometry(r, 1);
  for (let ix = 0; ix < Math.floor(w / (r * 1.8)); ix++) {
    for (let iz = 0; iz < Math.floor(d / (r * 1.8)); iz++) {
      const x = -w / 2 + r + ix * r * 1.8 + (rnd() - 0.5) * 0.02;
      const z = -d / 2 + r + iz * r * 1.8 + (rnd() - 0.5) * 0.02;
      // Mitte etwas höher: gehäuft
      const hump = (1 - Math.abs(x) / (w / 2)) * (1 - Math.abs(z) / (d / 2)) * 0.06;
      const f = new THREE.Mesh(geo, mats[Math.floor(rnd() * mats.length)]);
      f.position.set(x, r * 0.8 + hump, z);
      f.rotation.set(rnd() * 3, rnd() * 3, 0);
      g.add(f);
    }
  }
  return g;
}

/** Offene Holzkiste mit Obst. */
function crate(w: number, d: number, fruit: THREE.Material[], seed: number): THREE.Group {
  const g = new THREE.Group();
  const h = 0.16, t = 0.025;
  g.add(box(w, 0.02, d, M.crateInside, 0, 0.01, 0));
  g.add(box(w, h, t, M.crate, 0, h / 2, d / 2 - t / 2));
  g.add(box(w, h, t, M.crate, 0, h / 2, -d / 2 + t / 2));
  g.add(box(t, h, d, M.crate, w / 2 - t / 2, h / 2, 0));
  g.add(box(t, h, d, M.crate, -w / 2 + t / 2, h / 2, 0));
  const pile = fruitPile(w - 0.06, d - 0.06, fruit, seed);
  pile.position.y = 0.03;
  g.add(pile);
  return g;
}

/** Gestreiftes Sonnendach mit gewellter Kante vorn. */
function awning(w: number, depth: number, backY: number, frontY: number, frontZ: number): THREE.Group {
  const g = new THREE.Group();
  const stripes = 7;
  const sw = w / stripes;
  const slope = Math.atan2(backY - frontY, depth);
  const len = Math.hypot(depth, backY - frontY);
  for (let i = 0; i < stripes; i++) {
    const mat = i % 2 === 0 ? M.clothRed : M.clothLight;
    const x = -w / 2 + sw * (i + 0.5);
    const p = box(sw, 0.03, len, mat, x, (backY + frontY) / 2, frontZ - depth / 2);
    p.rotation.x = slope;
    g.add(p);
    // Wellenkante: ein halbes Rund je Streifen
    const flap = new THREE.Mesh(new THREE.CircleGeometry(sw / 2, 8, Math.PI, Math.PI), mat);
    flap.position.set(x, frontY - 0.005, frontZ + 0.005);
    g.add(flap);
  }
  return g;
}

/** Schild mit gemaltem Apfel (Pixelbild). */
function sign(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 16;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e9d6a8';
  g.fillRect(0, 0, 32, 16);
  g.fillStyle = '#7a5434';
  g.fillRect(0, 0, 32, 1);
  g.fillRect(0, 15, 32, 1);
  g.fillRect(0, 0, 1, 16);
  g.fillRect(31, 0, 1, 16);
  // Apfel
  const apple = ['..rr.rr..', '.rrrrrrr.', 'rrwrrrrrr', 'rrrrrrrrr', 'rrrrrrrrr', '.rrrrrrr.', '..rr.rr..'];
  apple.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      g.fillStyle = ch === 'w' ? '#f6c0b0' : '#c8443a';
      g.fillRect(4 + x, 5 + y, 1, 1);
    }),
  );
  g.fillStyle = '#5a3e26';
  g.fillRect(8, 3, 1, 2);
  g.fillStyle = '#5f9a4c';
  g.fillRect(9, 3, 2, 1);
  // Birne
  const pear = ['..y..', '.yyy.', '.yyy.', 'yyyyy', 'yyyyy', '.yyy.'];
  pear.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      g.fillStyle = '#d9c55a';
      g.fillRect(19 + x, 6 + y, 1, 1);
    }),
  );
  g.fillStyle = '#5a3e26';
  g.fillRect(21, 4, 1, 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.32, 0.03), [M.post, M.post, M.post, M.post, new THREE.MeshLambertMaterial({ map: tex }), M.post]);
  return m;
}

/** Kleines Fass mit Äpfeln obendrauf. */
function barrel(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.55, 10), M.barrel);
  body.position.y = 0.275;
  g.add(body);
  for (const y of [0.1, 0.45]) {
    const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.035, 10, 1, true), M.hoop);
    hoop.position.y = y;
    g.add(hoop);
  }
  const pile = fruitPile(0.36, 0.36, [M.apple, M.apple, M.appleGreen], 7);
  pile.position.y = 0.53;
  g.add(pile);
  return g;
}

/** Der Obststand: etwa 2,4 m breit und 1,2 m tief. Ursprung am Boden in der Mitte. */
export function buildFruitStand(): THREE.Group {
  const g = new THREE.Group();
  const W = 2.4, D = 1.1, counterH = 0.92;
  const zf = D / 2 - 0.12; // Vorderkante der Theke

  // Pfosten: vorn niedriger, hinten höher – das Dach fällt nach vorn ab
  for (const sx of [-1, 1]) {
    g.add(box(0.1, 1.98, 0.1, M.post, sx * (W / 2 - 0.05), 0.99, zf + 0.02));
    g.add(box(0.1, 2.38, 0.1, M.post, sx * (W / 2 - 0.05), 1.19, -D / 2 + 0.05));
  }
  // Theke: senkrechte Bretter vorn, Deckplatte mit Überstand
  const planks = 8;
  for (let i = 0; i < planks; i++) {
    const pw = (W - 0.2) / planks;
    g.add(box(pw - 0.012, counterH - 0.06, 0.05, i % 2 ? M.plank : M.plankDark, -W / 2 + 0.1 + pw * (i + 0.5), (counterH - 0.06) / 2, zf));
  }
  g.add(box(W - 0.16, counterH - 0.06, 0.04, M.plankDark, 0, (counterH - 0.06) / 2, -0.05)); // Rückwand der Theke
  for (const sx of [-1, 1]) g.add(box(0.05, counterH - 0.06, zf + 0.07, M.plank, sx * (W / 2 - 0.13), (counterH - 0.06) / 2, zf / 2 - 0.03));
  g.add(box(W - 0.04, 0.06, 0.62, M.top, 0, counterH - 0.03, zf - 0.22));

  // Kisten mit Obst, leicht nach vorn geneigt
  const crates: [number, THREE.Material[], number][] = [
    [-0.72, [M.apple, M.apple, M.apple, M.appleGreen], 3],
    [0, [M.pear, M.pear, M.appleGreen], 11],
    [0.72, [M.plum, M.plum, M.apple], 23],
  ];
  for (const [x, fruit, seed] of crates) {
    const c = crate(0.62, 0.44, fruit, seed);
    c.position.set(x, counterH, zf - 0.24);
    c.rotation.x = 0.12;
    g.add(c);
  }

  // Sonnendach
  g.add(awning(W + 0.3, D + 0.45, 2.45, 2.02, zf + 0.35));

  // Schild an der rechten vorderen Ecke über dem Fass (links steht die Händlerin)
  const s = sign();
  s.position.set(W / 2 + 0.02, 1.55, zf + 0.12);
  s.rotation.y = -0.5;
  g.add(s);
  const b = barrel();
  b.position.set(W / 2 + 0.36, 0, zf + 0.05);
  g.add(b);

  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

/** Der Stand sitzt etwas südlich der Zellmitte, damit hinten Platz für die Pfosten bleibt. */
export const STAND_OFFSET_Z = 0.32;
