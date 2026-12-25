// Abwasserkanäle: dunkles Ziegelmauerwerk, Rinnen mit trübem Wasser, Gitterstege, Fackeln, Rohre
// aus der Wand, Gerümpel, Rattennester, die Gruft und der Gerümpelthron des Rattenkönigs.
// Die Wände entstehen aus der Karte selbst (alle Zellen, die weder begehbar noch Wasser sind);
// alles andere sind Bauwerke wie in der Stadt. Wände nach Süden (zwischen Kamera und Gang) bleiben
// niedrig, damit man in die Tunnel hineinsieht.

import * as THREE from 'three';
import { Ground, type MapData, type Structure } from '../../shared/src/index.js';
import { hash2 } from '../../shared/src/rng.js';
import { COLORS, Parts } from './parts.js';
import { SURFACE } from './textures.js';

type Height = (x: number, y: number) => number;

Object.assign(COLORS, {
  brick: 0x9a8670,
  brickDark: 0x7d6c5a,
  brickTop: 0x1c1915,
  curb: 0x8a8070,
  slimeGreen: 0x5f7a34,
  slimeLight: 0x86a044,
  grime: 0x5f5a44,
  straw: 0x7f6a3e,
  strawLight: 0x9a8450,
  rag: 0x7a6a5a,
  bone: 0xd8ccb0,
  coin: 0xd8a83a,
  coffinStone: 0x8a8678,
  guano: 0x7f7a68,
});
Object.assign(SURFACE, { brick: ['masonry', 1.0], brickDark: ['masonry', 1.0], curb: ['masonry', 1.4], coffinStone: ['masonry', 1.6] });

export const SEWER_WALL = 2.4;
const LOW_WALL = 0.5;

/** Wände, Bordsteine an den Rinnen und Schleim an den Wänden – aus der Karte gebaut. */
export function buildSewerShell(map: MapData): THREE.Group {
  const P = new Parts();
  const { width: W, height: H } = map;
  // Gewölbe unter der Kirche: heller, trockener Stein
  const [WALL, DARK] = map.vault ? ['vaultStone', 'vaultDark'] : ['brick', 'brickDark'];
  const kind = (x: number, y: number): 'wall' | 'walk' | 'water' => {
    if (x < 0 || y < 0 || x >= W || y >= H) return 'wall';
    const i = y * W + x;
    if (map.walkable[i]) return 'walk';
    return map.ground[i] === Ground.Water ? 'water' : map.ground[i] === Ground.Stone ? 'wall' : 'walk';
  };
  const touches = (x: number, y: number): boolean => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (kind(x + dx, y + dy) !== 'wall') return true;
    return false;
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (kind(x, y) !== 'wall') continue;
      const edge = touches(x, y);
      if (!edge) {
        // Gestein zwischen den Gängen: nur eine dunkle Decke in Wandhöhe (Reihen zusammengefasst)
        let x1 = x;
        while (x1 + 1 < W && kind(x1 + 1, y) === 'wall' && !touches(x1 + 1, y)) x1++;
        P.block('brickTop', x, y, x1 + 1, y + 1, SEWER_WALL - 0.04, SEWER_WALL + 0.06);
        x = x1;
        continue;
      }
      // Liegt nördlich (eine oder zwei Zellen) ein Gang, steht die Wand zwischen Kamera und Gang: niedrig
      const low = kind(x, y - 1) !== 'wall' || kind(x, y - 2) === 'walk';
      const top = low ? LOW_WALL : SEWER_WALL;
      const dark = hash2(x, y, 31) > 0.7;
      P.block(dark ? DARK : WALL, x, y, x + 1, y + 1, -1.1, top);
      P.block(low ? DARK : 'brickTop', x - 0.001, y - 0.001, x + 1.001, y + 1.001, top, top + 0.06);
      if (!low && !map.vault) {
        // Schleimspuren unten an der Wand, wo sie an Wasser oder Gang grenzt
        for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0]] as const) {
          if (kind(x + dx, y + dy) === 'wall' || hash2(x, y, 40 + dx * 3 + dy) < 0.45) continue;
          const wet = kind(x + dx, y + dy) === 'water';
          const h = wet ? 0.35 + hash2(x, y, 44) * 0.4 : 0.08 + hash2(x, y, 45) * 0.12;
          const cx = x + 0.5 + dx * 0.505, cz = y + 0.5 + dy * 0.505;
          const along = dx === 0;
          P.box(wet ? 'slimeGreen' : 'grime', cx, (wet ? -0.4 : 0) + h / 2, cz, along ? 0.9 : 0.02, h, along ? 0.02 : 0.9);
          // ein Rinnsal, das an der Wand herunterläuft
          if (hash2(x, y, 46) > 0.75) P.box('slimeLight', cx + (along ? (hash2(x, y, 47) - 0.5) * 0.6 : 0), 0.9, cz, along ? 0.08 : 0.03, 1.4, along ? 0.03 : 0.08);
        }
      }
    }
  }
  // Bordsteine entlang der Rinnen und Wände der Rinne hinunter ins Wasser
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (kind(x, y) !== 'water') continue;
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
        if (kind(x + dx, y + dy) !== 'walk' || isDeck(map, x + dx, y + dy)) continue;
        const ex = x + 0.5 + dx * 0.5, ez = y + 0.5 + dy * 0.5;
        const along = dx === 0;
        const ix = ex - dx * 0.07, iz = ez - dy * 0.07;
        P.box('brickDark', ix, -0.55, iz, along ? 1 : 0.14, 1.1, along ? 0.14 : 1);
        P.box('curb', ex - dx * 0.04, 0.02, ez - dy * 0.04, along ? 1.02 : 0.24, 0.1, along ? 0.24 : 1.02);
      }
    }
  }
  return P.finish();
}

function isDeck(map: MapData, x: number, y: number): boolean {
  return !!map.decks?.some((d) => x + 0.5 >= d.x0 && x + 0.5 <= d.x1 && y + 0.5 >= d.y0 && y + 0.5 <= d.y1);
}

/** Wo eine Sache an der Wand hängt: Punkt auf der Wand und Richtung in den Gang */
function onWall(s: Structure): { x: number; z: number; nx: number; nz: number; ry: number } {
  const f = s.face ?? 0;
  if (f === 2) return { x: s.x + 1, z: s.y + 0.5, nx: -1, nz: 0, ry: -Math.PI / 2 };
  if (f === 6) return { x: s.x, z: s.y + 0.5, nx: 1, nz: 0, ry: Math.PI / 2 };
  if (f === 4) return { x: s.x + 0.5, z: s.y + 1, nx: 0, nz: -1, ry: Math.PI };
  return { x: s.x + 0.5, z: s.y, nx: 0, nz: 1, ry: 0 };
}

function sewerBridge(P: Parts, s: Structure): void {
  // Eisensteg: Rahmen, Querstreben, Gitter, Geländer an den offenen Seiten
  const x0 = s.x, z0 = s.y, x1 = s.x + s.w, z1 = s.y + s.h;
  const horiz = s.w > s.h;
  const y = 0.02;
  P.block('rust', x0, z0, x1, z1, y - 0.08, y - 0.02);
  if (horiz) for (let x = x0 + 0.12; x < x1; x += 0.22) P.block('iron', x - 0.04, z0, x + 0.04, z1, y - 0.02, y + 0.03);
  else for (let z = z0 + 0.12; z < z1; z += 0.22) P.block('iron', x0, z - 0.04, x1, z + 0.04, y - 0.02, y + 0.03);
  // Stützen ins Wasser
  for (const [px, pz] of [[x0 + 0.15, z0 + 0.15], [x1 - 0.15, z0 + 0.15], [x0 + 0.15, z1 - 0.15], [x1 - 0.15, z1 - 0.15]]) P.block('iron', px - 0.06, pz - 0.06, px + 0.06, pz + 0.06, -1.0, y - 0.05);
  // Geländer: entlang der langen Seiten
  const rail = (ax: number, az: number, bx: number, bz: number): void => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 0.8));
    for (let i = 0; i <= n; i++) P.box('iron', ax + ((bx - ax) * i) / n, y + 0.3, az + ((bz - az) * i) / n, 0.05, 0.6, 0.05);
    P.box('rust', (ax + bx) / 2, y + 0.6, (az + bz) / 2, Math.abs(bx - ax) + 0.05, 0.05, Math.abs(bz - az) + 0.05);
  };
  if (s.w === 1 || s.h === 1) return;
  // Die Seiten, an denen Wasser liegt, bekommen ein Geländer: bei Querstegen über eine Rinne die langen Seiten
  if (s.h > s.w) {
    rail(x0 + 0.05, z0 + 0.1, x0 + 0.05, z1 - 0.1);
    rail(x1 - 0.05, z0 + 0.1, x1 - 0.05, z1 - 0.1);
  } else {
    rail(x0 + 0.1, z0 + 0.05, x1 - 0.1, z0 + 0.05);
    rail(x0 + 0.1, z1 - 0.05, x1 - 0.1, z1 - 0.05);
  }
}

/** Glimmender Lichtfleck am Boden unter einer Fackel (statt teurer Schatten) */
export function glowDisc(r: number, color: number, opacity: number): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.renderOrder = 2;
  return m;
}

function torch(P: Parts, s: Structure): void {
  const w = onWall(s);
  const x = w.x + w.nx * 0.12, z = w.z + w.nz * 0.12;
  P.box('iron', w.x + w.nx * 0.04, 1.45, w.z + w.nz * 0.04, 0.16, 0.24, 0.16);
  P.box('timber', x + w.nx * 0.08, 1.62, z + w.nz * 0.08, 0.08, 0.42, 0.08, 0, w.nz * 0.35, -w.nx * 0.35);
  const fl = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 5), new THREE.MeshBasicMaterial({ color: 0xffc860 }));
  fl.position.set(x + w.nx * 0.16, 1.98, z + w.nz * 0.16);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff7a2a }));
  core.position.set(fl.position.x, 1.86, fl.position.z);
  const pool = glowDisc(2.6, 0xff9a40, 0.32);
  pool.position.set(x + w.nx * 0.9, 0.04, z + w.nz * 0.9);
  const seed = s.x * 7 + s.y;
  fl.userData.tick = (t: number): void => {
    const f = 0.85 + Math.sin(t * 0.013 + seed) * 0.12 + Math.sin(t * 0.037 + seed * 2) * 0.07;
    fl.scale.set(1, f, 1);
    (pool.material as THREE.MeshBasicMaterial).opacity = 0.26 + f * 0.08;
  };
  fl.userData.torch = true;
  P.extra.push(fl, core, pool);
}

function pipe(P: Parts, s: Structure): void {
  const w = onWall(s);
  const v = s.variant ?? 0;
  const r = v === 2 ? 0.34 : 0.24;
  const y = v === 1 ? 1.4 : 0.7;
  const len = 0.55;
  const geo = new THREE.CylinderGeometry(r, r, len, 12, 1, true).rotateX(Math.PI / 2);
  P.add(v === 1 ? 'iron' : 'rust', geo, w.x + w.nx * len * 0.5, y, w.z + w.nz * len * 0.5, w.ry);
  P.add('rust', new THREE.TorusGeometry(r + 0.03, 0.05, 5, 12), w.x + w.nx * len, y, w.z + w.nz * len, w.ry);
  P.add('hole', new THREE.CircleGeometry(r * 0.92, 12), w.x + w.nx * (len - 0.02), y, w.z + w.nz * (len - 0.02), w.ry);
  // Strahl aus dem Rohr bis hinunter in die Rinne, dazu Schaum unten
  const fallH = y + 0.42;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.2, fallH), new THREE.MeshLambertMaterial({ color: 0x7f9a6a, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
  water.position.set(w.x + w.nx * (len + 0.28), y - fallH / 2 + 0.05, w.z + w.nz * (len + 0.28));
  water.rotation.y = w.ry;
  const foam = glowDisc(0.55, 0xc8d8b0, 0.5);
  foam.position.set(w.x + w.nx * (len + 0.4), -0.4, w.z + w.nz * (len + 0.4));
  const seed = s.x + s.y * 3;
  water.userData.tick = (t: number): void => {
    water.scale.x = 0.9 + Math.sin(t * 0.02 + seed) * 0.1;
    foam.scale.setScalar(0.85 + Math.sin(t * 0.011 + seed) * 0.15);
  };
  P.extra.push(water, foam);
}

function junk(P: Parts, s: Structure): void {
  const w = onWall(s);
  const x = w.x + w.nx * 0.4, z = w.z + w.nz * 0.4;
  const v = s.variant ?? 0;
  if (v === 0) {
    // morsche Kiste und Säcke
    P.box('woodDark', x, 0.22, z, 0.5, 0.44, 0.5, w.ry + 0.2);
    P.add('rag', new THREE.SphereGeometry(0.22, 7, 5).scale(1, 0.75, 1), x + 0.35 * (w.nz || 1), 0.16, z + 0.35 * (w.nx || 1));
  } else if (v === 1) {
    // umgekipptes Fass
    P.add('wood', new THREE.CylinderGeometry(0.22, 0.22, 0.6, 9).rotateZ(Math.PI / 2), x, 0.22, z, w.ry + 0.6);
    P.add('iron', new THREE.TorusGeometry(0.23, 0.025, 4, 10).rotateY(Math.PI / 2), x, 0.22, z, w.ry + 0.6);
  } else if (v === 2) {
    // Knochen und ein Schädel
    for (let i = 0; i < 4; i++) P.box('bone', x + (hash2(s.x, i, 3) - 0.5) * 0.6, 0.04, z + (hash2(s.y, i, 4) - 0.5) * 0.6, 0.32, 0.05, 0.06, hash2(s.x, s.y, i) * 3);
    P.add('bone', new THREE.SphereGeometry(0.1, 7, 5).scale(1, 0.85, 1.1), x, 0.09, z);
  } else {
    // Haufen Unrat mit Schleim
    P.add('grime', new THREE.SphereGeometry(0.34, 7, 5).scale(1, 0.4, 0.9), x, 0.02, z);
    P.add('slimeGreen', new THREE.SphereGeometry(0.16, 6, 4).scale(1, 0.4, 1), x + 0.2, 0.1, z - 0.1);
    P.box('woodDark', x - 0.1, 0.12, z + 0.1, 0.5, 0.05, 0.08, 0.7, 0, 0.3);
  }
}

function floorGrate(P: Parts, s: Structure): void {
  const x = s.x + 0.5, z = s.y + 0.5;
  P.block('hole', x - 0.36, z - 0.36, x + 0.36, z + 0.36, 0.0, 0.012);
  P.block('iron', x - 0.4, z - 0.4, x + 0.4, z + 0.4, 0.012, 0.02);
  for (let i = -0.27; i <= 0.28; i += 0.135) P.block('rust', x + i - 0.025, z - 0.36, x + i + 0.025, z + 0.36, 0.02, 0.04);
}

function stairs(P: Parts, s: Structure): void {
  // Treppe, die in die Tiefe führt: Stufen hinunter ins Dunkle, mit Rundbogen darüber
  const f = s.face ?? 4;
  const x0 = s.x, z0 = s.y, x1 = s.x + s.w, z1 = s.y + s.h;
  P.block('hole', x0, z0, x1, z1, -1.6, -0.01);
  for (let i = 0; i < 5; i++) {
    const t = i / 5, y = -0.18 - i * 0.24;
    if (f === 4) P.block('curb', x0 + 0.1, z0 + t * (z1 - z0), x1 - 0.1, z1, y - 0.06, y);
    else P.block('curb', x0, z0 + 0.1, x0 + (1 - t) * (x1 - x0), z1 - 0.1, y - 0.06, y);
  }
  // Pfeiler und Sturz
  if (f === 4) {
    for (const x of [x0 - 0.15, x1 + 0.15]) P.block('brickDark', x - 0.15, z1 - 0.3, x + 0.15, z1 + 0.05, 0, 1.6);
    P.block('brickDark', x0 - 0.3, z1 - 0.3, x1 + 0.3, z1 + 0.05, 1.6, 1.9);
  } else {
    for (const z of [z0 - 0.15, z1 + 0.15]) P.block('brickDark', x0 - 0.05, z - 0.15, x0 + 0.3, z + 0.15, 0, 1.6);
    P.block('brickDark', x0 - 0.05, z0 - 0.3, x0 + 0.3, z1 + 0.3, 1.6, 1.9);
  }
}

function ladder(P: Parts, s: Structure): void {
  // Eiserne Leiter an der Nordwand hinauf zum Einstieg, oben fällt Tageslicht herein
  const x = s.x + 0.5, z = s.y + 1;
  for (const dx of [-0.22, 0.22]) P.box('iron', x + dx, 1.4, z + 0.06, 0.05, 2.8, 0.05);
  for (let y = 0.25; y < 2.8; y += 0.32) P.box('rust', x, y, z + 0.06, 0.48, 0.04, 0.04);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.1, 3.2, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  shaft.position.set(x, 1.6, z + 0.7);
  const pool = glowDisc(1.2, 0xfff0c0, 0.4);
  pool.position.set(x, 0.03, z + 0.9);
  P.extra.push(shaft, pool);
}

function pump(P: Parts, s: Structure): void {
  // Alte Pumpe: Kessel, Rohre, großes Schwungrad, das sich langsam dreht
  const x = s.x + s.w / 2, z = s.y + 0.5;
  P.cyl('rust', x - 0.4, 0, z, 0.45, 0.4, 1.1, 12);
  P.add('iron', new THREE.SphereGeometry(0.4, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), x - 0.4, 1.1, z);
  P.box('iron', x + 0.2, 0.6, z, 0.8, 0.14, 0.14);
  P.box('iron', x + 0.6, 0.6, z + 0.5, 0.14, 0.14, 1.0);
  const wheel = new THREE.Group();
  const iron = new THREE.MeshLambertMaterial({ color: COLORS.iron, flatShading: true });
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 5, 14), iron));
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.04), iron);
    sp.rotation.z = (i * Math.PI) / 4;
    wheel.add(sp);
  }
  wheel.position.set(x + 0.55, 0.75, z - 0.1);
  wheel.userData.tick = (t: number): void => {
    wheel.rotation.z = t * 0.0008;
  };
  P.extra.push(wheel);
}

function ratNest(P: Parts, s: Structure): void {
  // Haufen aus Stroh, Lumpen und Knochen; dazwischen ein paar glänzende Münzen
  const cx = s.x + s.w / 2, cz = s.y + s.h / 2;
  // mehrere Hügel aus Stroh, dazwischen Zweige
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + hash2(s.x, s.y, i) * 0.6, r = i === 0 ? 0 : 0.45;
    P.add(i % 2 ? 'strawLight' : 'straw', new THREE.DodecahedronGeometry(1, 0).scale(s.w * 0.24, 0.32 + hash2(i, s.y, 2) * 0.18, s.h * 0.3), cx + Math.cos(a) * r * s.w * 0.4, 0.05, cz + Math.sin(a) * r * s.h * 0.35, a);
  }
  for (let i = 0; i < 7; i++) {
    const a = hash2(s.x, i, 12) * 6.28;
    P.box('woodDark', cx + Math.cos(a) * s.w * 0.3, 0.3 + hash2(i, 1, 13) * 0.15, cz + Math.sin(a) * s.h * 0.3, 0.6, 0.035, 0.035, a, 0, (hash2(i, 2, 13) - 0.5) * 0.8);
  }
  for (let i = 0; i < 9; i++) {
    const a = hash2(s.x, i, 9) * 6.28, r = 0.3 + hash2(s.y, i, 8) * 0.7;
    const px = cx + Math.cos(a) * r * s.w * 0.4, pz = cz + Math.sin(a) * r * s.h * 0.4;
    if (i % 3 === 0) P.add('rag', new THREE.SphereGeometry(0.22, 6, 4).scale(1.4, 0.5, 1), px, 0.28, pz, a);
    else if (i % 3 === 1) P.box('bone', px, 0.32, pz, 0.34, 0.06, 0.06, a, 0, 0.3);
    else P.add('coin', new THREE.CylinderGeometry(0.07, 0.07, 0.02, 8), px, 0.4, pz, 0, 0.4);
  }
}

function junkThrone(P: Parts, s: Structure): void {
  // Thron aus Gerümpel: Kisten, Fässer, eine zerbrochene Tür als Lehne, Knochen und Münzhaufen
  const cx = s.x + s.w / 2, z = s.y + 0.6;
  P.box('woodDark', cx, 0.35, z, 1.4, 0.7, 0.9);
  P.box('door', cx, 1.3, z - 0.4, 1.3, 1.6, 0.12, 0, -0.08);
  P.box('iron', cx, 1.6, z - 0.33, 1.3, 0.06, 0.04);
  for (const sx of [-1, 1]) {
    P.add('wood', new THREE.CylinderGeometry(0.3, 0.3, 0.85, 9), cx + sx * 1.0, 0.42, z + 0.1);
    P.add('iron', new THREE.TorusGeometry(0.31, 0.03, 4, 10).rotateX(Math.PI / 2), cx + sx * 1.0, 0.65, z + 0.1);
    P.box('bone', cx + sx * 0.75, 0.75, z + 0.25, 0.08, 0.08, 0.6);
    P.add('bone', new THREE.SphereGeometry(0.13, 7, 5), cx + sx * 1.0, 0.98, z + 0.1);
  }
  P.add('rag', new THREE.SphereGeometry(0.4, 8, 5).scale(1.3, 0.35, 1), cx, 0.72, z + 0.05);
  for (let i = 0; i < 14; i++) {
    const a = hash2(i, 1, 5) * Math.PI, r = 0.9 + hash2(i, 2, 5) * 0.8;
    P.add('coin', new THREE.CylinderGeometry(0.08, 0.08, 0.025, 8), cx + Math.cos(a) * r, 0.03 + hash2(i, 3, 5) * 0.06, z + 0.5 + Math.sin(a) * r * 0.6, 0, hash2(i, 4, 5));
  }
  P.add('coin', new THREE.SphereGeometry(0.4, 8, 5).scale(1, 0.35, 1), cx - 1.6, 0, z + 0.7);
}

function roost(P: Parts, s: Structure): void {
  // Balken unter der Decke im Fledermausquartier, darunter Kotflecken
  for (let x = s.x + 0.5; x < s.x + s.w; x += 2) {
    P.box('timber', x, 2.3, s.y + 1.5, 0.18, 0.18, 3);
    for (let k = 0; k < 2; k++) P.add('guano', new THREE.CircleGeometry(0.16 + hash2(x, k, 6) * 0.14, 7).rotateX(-Math.PI / 2), x + (hash2(x, k, 7) - 0.5), 0.015, s.y + 0.8 + k * 1.3);
  }
  P.block('timber', s.x + 0.2, s.y + 0.0, s.x + s.w - 0.2, s.y + 0.2, 2.35, 2.5);
}

function coffin(P: Parts, s: Structure): void {
  // Steinsarg in der überfluteten Gruft
  const x = s.x + 0.5, z = s.y + s.h / 2;
  P.block('coffinStone', x - 0.38, z - s.h / 2 + 0.08, x + 0.38, z + s.h / 2 - 0.08, 0, 0.55);
  P.block('curb', x - 0.42, z - s.h / 2 + 0.04, x + 0.42, z + s.h / 2 - 0.04, 0.55, 0.68);
  P.box('brickDark', x, 0.69, z, 0.1, 0.02, s.h * 0.6);
  P.box('brickDark', x, 0.69, z - s.h * 0.15, 0.4, 0.02, 0.1);
}

export const SEWER_BUILDERS: Partial<Record<Structure['kind'], (P: Parts, s: Structure, base: number, heightAt: Height) => void>> = {
  sewerbridge: sewerBridge,
  sewertorch: torch,
  sewerpipe: pipe,
  sewerjunk: junk,
  sewergrate: floorGrate,
  sewerstairs: stairs,
  ladder,
  pump,
  ratnest: ratNest,
  junkthrone: junkThrone,
  roost,
  coffin,
  sewer: () => undefined,
};

/** Fackeln als echte Lichter: ein paar Punktlichter wandern zu den Fackeln nahe der Kamera. */
export class SewerLights {
  private readonly lights: THREE.PointLight[] = [];
  private torches: THREE.Vector3[] = [];
  constructor(scene: THREE.Scene, n = 6) {
    for (let i = 0; i < n; i++) {
      const l = new THREE.PointLight(0xffa050, 0, 7.5, 1.6);
      l.visible = false;
      this.lights.push(l);
      scene.add(l);
    }
  }
  setTorches(list: THREE.Vector3[]): void {
    this.torches = list;
    for (const l of this.lights) l.visible = list.length > 0;
  }
  update(x: number, z: number, t: number): void {
    if (!this.torches.length) return;
    const near = [...this.torches].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    this.lights.forEach((l, i) => {
      const p = near[i];
      if (!p) {
        l.intensity = 0;
        return;
      }
      l.position.set(p.x, p.y - 0.2, p.z);
      l.intensity = 9 * (0.9 + Math.sin(t * 0.013 + p.x) * 0.06 + Math.sin(t * 0.037 + p.z) * 0.04);
    });
  }
}
