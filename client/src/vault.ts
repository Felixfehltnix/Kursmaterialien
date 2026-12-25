// Das Gewölbe unter der Laternenkirche, in dem man „Almas Weg“ geht: Pfeiler, Zugluft, Laternen,
// Krankenlager und die Nebelnacht. Wände und Fackeln kommen aus sewer.ts (heller Stein statt Ziegel).
// Laternen und Nebel richten sich nach dem Stand der eigenen Prüfung (`setVaultState`).

import * as THREE from 'three';
import { DRAUGHTS, DRAUGHT_WARN, GANG, LAMPS, type Structure, SUPPLIES, type TrialState, draughtPhase, inLee } from '../../shared/src/index.js';
import { flame, glow, sign } from './church.js';
import { skillIconCanvas } from './figure/skill-icons.js';
import { clock } from './harbor.js';
import { COLORS, Parts } from './parts.js';
import { glowDisc } from './sewer.js';
import { SURFACE } from './textures.js';

Object.assign(COLORS, { vaultStone: 0xb39c80, vaultDark: 0x937c64, vaultTrim: 0xd9c4a0, matStraw: 0xb99a58, matEdge: 0x8c7040, linen: 0xeadfc8, copper: 0xb4693a, jug: 0x5d8196 });
Object.assign(SURFACE, { vaultStone: ['masonry', 1.0], vaultDark: ['masonry', 1.0], vaultTrim: ['masonry', 1.5] });

let state: TrialState | null = null;
/** Stand der eigenen Prüfung (null: nicht in der Prüfung) */
export function setVaultState(s: TrialState | null): void {
  state = s;
}
/** Wie weit der Morgen da ist (0–1), für Licht und Nebel der letzten Karte */
let dawn = 0;
export const vaultDawn = (): number => dawn;

type Tick = (t: number) => void;

/** Leuchten, dessen Stärke von außen kommt (0 = aus) */
function light(P: Parts, x: number, y: number, z: number, size: number, power: () => number): void {
  const n = P.extra.length;
  flame(P, x, y, z, 0.11 * size, 0.42 * size);
  glow(P, x, y + 0.1, z + 0.1, 2.4 * size, 0.6);
  const pool = glowDisc(2.3 * size, 0xffa850, 0.4);
  pool.position.set(x, 0.05, z);
  P.extra.push(pool);
  for (const o of P.extra.slice(n)) {
    const own = o.userData.tick as Tick | undefined, base = o.scale.clone();
    o.userData.tick = (t: number): void => {
      const k = power();
      o.visible = k > 0.01;
      if (!o.visible) return;
      o.scale.copy(base);
      own?.(t);
      if (o === pool) (pool.material as THREE.MeshBasicMaterial).opacity = 0.42 * k;
      else o.scale.multiplyScalar(0.45 + 0.55 * k);
    };
  }
}

/** Laternenkäfig: Bodenplatte, vier Stäbe, Dach mit Ring */
function cage(P: Parts, x: number, y: number, z: number, r: number, h: number): void {
  P.cyl('iron', x, y - 0.06, z, r * 1.15, r * 1.15, 0.07, 6);
  for (const [i, k] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P.box('iron', x + i * r * 0.72, y + h / 2, z + k * r * 0.72, 0.045, h, 0.045);
  P.add('iron', new THREE.ConeGeometry(r * 1.35, r * 0.9, 6), x, y + h + r * 0.4, z);
  P.add('gold', new THREE.TorusGeometry(0.08, 0.02, 5, 10), x, y + h + r, z);
}

function lampstand(P: Parts, s: Structure): void {
  const k = s.variant ?? 0, big = k === 0 || k === 4 ? 1.35 : 1, x = s.x + 0.5, z = s.y + 0.5;
  P.cyl('vaultDark', x, 0, z, 0.42 * big, 0.36 * big, 0.16, 8);
  P.cyl('vaultTrim', x, 0.16, z, 0.17 * big, 0.14 * big, 0.62, 8);
  P.cyl('vaultTrim', x, 0.78, z, 0.24 * big, 0.34 * big, 0.12, 8);
  cage(P, x, 0.96, z, 0.24 * big, 0.46 * big);
  light(P, x, 1.06, z, big, () => (state?.part === 'flamme' && state.stands & (1 << k) ? 1 : 0));
}

/** Gedrungener Pfeiler, zwei Felder breit; oben abgebrochen, damit man dahinter etwas sieht */
function pillar(P: Parts, s: Structure): void {
  const { x, y, w, h } = s;
  P.block('vaultDark', x, y, x + w, y + h, 0, 0.26);
  P.block('vaultStone', x + 0.12, y + 0.1, x + w - 0.12, y + h - 0.1, 0.26, 1.35);
  P.block('vaultTrim', x + 0.02, y + 0.02, x + w - 0.02, y + h - 0.02, 1.35, 1.55);
  for (const [dx, t] of [[0.3, 0.24], [0.95, 0.38], [1.5, 0.16]]) P.box('vaultDark', x + dx + 0.12, 1.55 + t / 2, y + h / 2, 0.5, t, h - 0.24, dx * 0.2);
  sign(P, x + w / 2, 0.84, y + h - 0.06, 0.16);
}

/** Steinerner Sockel mit Nische, darin eine kleine Kerze */
function crypt(P: Parts, s: Structure): void {
  const { x, y, w, h } = s, cx = x + w / 2;
  P.block('vaultDark', x + 0.02, y + 0.05, x + w - 0.02, y + h - 0.05, 0, 0.2);
  P.block('vaultStone', x + 0.08, y + 0.1, x + w - 0.08, y + h - 0.1, 0.2, 0.86);
  P.block('vaultTrim', x, y + 0.02, x + w, y + h - 0.02, 0.86, 0.98);
  P.cyl('linen', cx, 0.98, y + h / 2, 0.07, 0.06, 0.16, 7);
  flame(P, cx, 1.18, y + h / 2, 0.05, 0.2);
  glow(P, cx, 1.24, y + h / 2 + 0.1, 0.9, 0.35);
}

/** Zugluft: erst rieselt Staub, dann fegen helle Streifen durch. Windstille Felder bleiben frei. */
function draught(P: Parts, s: Structure): void {
  const d = DRAUGHTS[s.variant ?? 0], dir = d.from === 'n' ? 1 : -1, len = GANG.y1 - GANG.y0 + 1;
  const wallZ = d.from === 'n' ? GANG.y0 : GANG.y1 + 1;
  // Felder, über die der Wind geht
  const quads: number[] = [];
  for (let x = d.x0; x <= d.x1; x++) for (let y = GANG.y0; y <= GANG.y1; y++) {
    if (inLee(x, y, d.from)) continue;
    const [a, b, c, e] = [x + 0.03, y + 0.03, x + 0.97, y + 0.97];
    quads.push(a, 0, b, a, 0, e, c, 0, b, c, 0, b, a, 0, e, c, 0, e);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(quads, 3));
  const floorMat = new THREE.MeshBasicMaterial({ color: 0xb8dcf0, transparent: true, opacity: 0, depthWrite: false });
  const floor = new THREE.Mesh(geo, floorMat);
  floor.position.y = 0.045;
  floor.renderOrder = 1;
  // Schlitze in der Wand, aus denen es zieht
  if (d.from === 'n') for (let x = d.x0; x <= d.x1; x += 2) {
    P.block('hole', x + 0.12, wallZ - 0.02, x + 0.88, wallZ + 0.03, 0.5, 1.2);
    for (const k of [0.32, 0.5, 0.68]) P.box('iron', x + k, 0.85, wallZ + 0.04, 0.05, 0.74, 0.04);
    P.box('vaultTrim', x + 0.5, 0.44, wallZ + 0.05, 0.96, 0.1, 0.14);
  }
  const N = (d.x1 - d.x0 + 1) * 5;
  const mat = new THREE.MeshBasicMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const streaks = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.05, 1.5).rotateX(-Math.PI / 2), mat, N);
  streaks.frustumCulled = false;
  streaks.renderOrder = 3;
  const dustMat = new THREE.MeshBasicMaterial({ color: 0xd8c8a8, transparent: true, opacity: 0, depthWrite: false });
  const dust = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), dustMat, N);
  dust.frustumCulled = false;
  const m = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0), sc = new THREE.Vector3(1, 1, 1), q = new THREE.Quaternion(), v = new THREE.Vector3();
  floor.userData.tick = (): void => {
    const now = clock(), ph = draughtPhase(d, now), until = d.period - ph;
    const warn = until < DRAUGHT_WARN ? 1 - until / DRAUGHT_WARN : 0;
    const blow = ph < d.blow ? Math.min(1, ph / 120) * Math.min(1, (d.blow - ph) / 250) : 0;
    floorMat.opacity = warn ? 0.05 + warn * 0.12 * (0.6 + 0.4 * Math.sin(now * 0.02)) : blow * 0.26;
    floor.visible = floorMat.opacity > 0.01;
    mat.opacity = blow * 0.75;
    streaks.visible = blow > 0.01;
    dustMat.opacity = warn * 0.8;
    dust.visible = warn > 0.01;
    for (let i = 0; i < N; i++) {
      const x = d.x0 + ((i * 0.618034) % 1) * (d.x1 - d.x0 + 1);
      if (streaks.visible) {
        const run = ((now * 0.013 + i * 3.7) % (len + 2)) - 1, z = wallZ + dir * run;
        const quiet = inLee(Math.floor(x), Math.floor(z), d.from) || run < 0 || run > len;
        streaks.setMatrixAt(i, quiet ? zero : m.compose(v.set(x + Math.sin(run + i) * 0.08, 0.25 + ((i * 7) % 10) * 0.14, z), q, sc));
      }
      if (dust.visible) {
        const fall = (now * 0.0011 + i * 0.37) % 1;
        dust.setMatrixAt(i, m.compose(v.set(x, 1.5 * (1 - fall), wallZ + dir * (0.15 + fall * 0.5 + ((i * 3) % 5) * 0.12)), q, sc));
      }
    }
    streaks.instanceMatrix.needsUpdate = dust.instanceMatrix.needsUpdate = true;
  };
  P.extra.push(floor, streaks, dust);
}

// ---------------------------------------------------------------- Krankenlager

function mat(P: Parts, s: Structure): void {
  const { x, y } = s, west = x < 12;
  P.block('matEdge', x + 0.04, y + 0.08, x + 1.96, y + 0.92, 0, 0.09);
  for (let k = 0; k < 9; k++) P.box('matStraw', x + 0.16 + k * 0.21, 0.1, y + 0.5, 0.17, 0.05, 0.78);
  // Kissen an der Wand, zurückgeschlagene Decke am Fußende
  const head = west ? x + 0.3 : x + 1.7, foot = west ? x + 1.6 : x + 0.4;
  P.box('linen', head, 0.2, y + 0.5, 0.42, 0.18, 0.62);
  P.box(['berryCloth', 'cloth2', 'cloth3'][(s.variant ?? 0) % 3], foot, 0.17, y + 0.52, 0.5, 0.12, 0.8, 0.04);
}

/** Tisch mit dem, was man hier holen kann; darüber schwebt das Bild dazu */
function supply(P: Parts, s: Structure): void {
  const need = SUPPLIES[s.variant ?? 0].need, { x, y } = s, cx = x + 1, cz = y + 0.5, top = 0.68;
  P.block('plank', x + 0.04, y + 0.06, x + 1.96, y + 0.94, top - 0.09, top);
  for (const a of [0.14, 1.86]) for (const b of [0.16, 0.84]) P.box('woodDark', x + a, (top - 0.09) / 2, y + b, 0.12, top - 0.09, 0.12);
  P.block('linen', x + 0.55, y + 0.04, x + 1.45, y + 0.96, top, top + 0.015);
  if (need === 'wasser') for (const [dx, k] of [[-0.55, 1], [0.05, 1.2], [0.6, 0.9]]) {
    P.cyl('jug', cx + dx, top, cz, 0.13 * k, 0.17 * k, 0.24 * k, 9);
    P.cyl('jug', cx + dx, top + 0.24 * k, cz, 0.17 * k, 0.09 * k, 0.14 * k, 9);
    P.add('jug', new THREE.TorusGeometry(0.09 * k, 0.025, 5, 9), cx + dx + 0.17 * k, top + 0.24 * k, cz);
  } else if (need === 'decke') for (const [dx, c] of [[-0.5, 'berryCloth'], [0.12, 'cloth2'], [0.65, 'cloth3']] as const) for (let k = 0; k < 3; k++) P.box(k % 2 ? 'linen' : c, cx + dx, top + 0.07 + k * 0.12, cz, 0.48, 0.11, 0.6, k * 0.05);
  else if (need === 'verband') for (const [dx, dz] of [[-0.6, 0.1], [-0.25, -0.15], [0.1, 0.12], [0.45, -0.1], [0.72, 0.16]]) {
    P.add('linen', new THREE.CylinderGeometry(0.12, 0.12, 0.26, 10).rotateZ(Math.PI / 2), cx + dx, top + 0.12, cz + dz, 0.3 * dx);
    P.add('matEdge', new THREE.CylinderGeometry(0.045, 0.045, 0.28, 6).rotateZ(Math.PI / 2), cx + dx, top + 0.12, cz + dz, 0.3 * dx);
  } else {
    P.add('copper', new THREE.SphereGeometry(0.26, 10, 7), cx - 0.35, top + 0.22, cz);
    P.cyl('copper', cx - 0.35, top + 0.42, cz, 0.14, 0.08, 0.1, 8);
    P.box('copper', cx - 0.02, top + 0.3, cz, 0.24, 0.07, 0.07, 0, 0, 0.6);
    for (const dx of [0.3, 0.68]) P.cyl('linen', cx + dx, top, cz + 0.05, 0.09, 0.12, 0.16, 9);
  }
  const tex = new THREE.CanvasTexture(skillIconCanvas(`need_${need}`));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  icon.scale.set(0.78, 0.78, 1);
  icon.renderOrder = 5;
  icon.position.set(cx, top + 1.05, cz);
  icon.userData.tick = (t: number): void => void (icon.position.y = top + 1.05 + Math.sin(t * 0.002 + x) * 0.05);
  P.extra.push(icon);
}

// ---------------------------------------------------------------- Nebelnacht

/** Letzter bekannter Stand der Laternen, dazwischen weich nachgeführt */
const bright = LAMPS.map(() => 0);

function nightlamp(P: Parts, s: Structure): void {
  const k = s.variant ?? 0, x = s.x + 0.5, z = s.y + 0.5;
  P.cyl('vaultDark', x, 0, z, 0.55, 0.5, 0.14, 8);
  P.cyl('vaultTrim', x, 0.14, z, 0.4, 0.32, 0.14, 8);
  P.cyl('iron', x, 0.28, z, 0.09, 0.07, 1.0, 7);
  P.add('gold', new THREE.TorusGeometry(0.12, 0.035, 5, 12).rotateX(Math.PI / 2), x, 0.74, z);
  cage(P, x, 1.3, z, 0.34, 0.6);
  light(P, x, 1.42, z, 1.6, () => bright[k]);
  // Kreis am Boden: hier stehen, um die Laterne zu pflegen
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffcf80, transparent: true, opacity: 0.3, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.42, 1.52, 40).rotateX(-Math.PI / 2), ringMat);
  ring.position.set(x, 0.05, z);
  // Nebelstoß: dunkle Schwaden ziehen sich um die Laterne zusammen
  const n = 9, fog = Array.from({ length: n }, () => new THREE.Sprite(new THREE.SpriteMaterial({ map: fogTexture(), color: 0x8fa2cc, transparent: true, opacity: 0, depthWrite: false })));
  let power = 0;
  ring.userData.tick = (t: number): void => {
    const st = state?.part === 'nacht' ? state : null;
    bright[k] += ((st?.lamps[k] ?? 0) - bright[k]) * 0.15;
    ringMat.color.set(st && !st.done && st.left !== null && bright[k] < 0.35 ? 0xff7050 : 0xffcf80);
    ringMat.opacity = st?.done ? 0 : 0.22 + (bright[k] < 0.35 ? 0.35 * (0.5 + 0.5 * Math.sin(t * 0.008)) : 0);
    power += ((st?.gust === k ? 1 : 0) - power) * 0.06;
    fog.forEach((f, i) => {
      const a = t * 0.0016 + (i / n) * Math.PI * 2, r = 1.1 + 1.5 * (1 - power) + (i % 3) * 0.25;
      f.material.opacity = power * 0.5;
      f.visible = power > 0.02;
      f.position.set(x + Math.cos(a) * r, 0.7 + (i % 3) * 0.4, z + Math.sin(a) * r);
      f.scale.setScalar(1.7);
    });
  };
  P.extra.push(ring, ...fog);
}

let fogTex: THREE.CanvasTexture | null = null;
function fogTexture(): THREE.CanvasTexture {
  if (fogTex) return fogTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4, r = (i % 5) * 3.2, x = 32 + Math.cos(a) * r, y = 32 + Math.sin(a) * r * 0.7, s = 11 + (i % 4) * 2.5;
    const gr = g.createRadialGradient(x, y, 0, x, y, s);
    gr.addColorStop(0, 'rgba(255,255,255,0.28)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  }
  return (fogTex = new THREE.CanvasTexture(c));
}

/** Nebel im ganzen Raum: weicht vor hellen Laternen zurück; am Ende bricht von Norden der Morgen herein */
function nightfog(P: Parts, s: Structure): void {
  const cols = 9, rows = 7;
  for (let i = 0; i < cols * rows; i++) {
    const hx = s.x + ((i % cols) + 0.5) * (s.w / cols), hz = s.y + (Math.floor(i / cols) + 0.5) * (s.h / rows);
    const m = new THREE.SpriteMaterial({ map: fogTexture(), color: 0x9aa8c8, transparent: true, opacity: 0, depthWrite: false, rotation: i });
    const f = new THREE.Sprite(m);
    f.renderOrder = 4;
    f.userData.tick = (t: number): void => {
      const x = hx + Math.sin(t * 0.0003 + i) * 0.9, z = hz + Math.cos(t * 0.00023 + i * 2) * 0.7;
      let lit = 0;
      LAMPS.forEach((l, k) => (lit = Math.max(lit, bright[k] * Math.max(0, 1 - Math.hypot(x - l.x - 0.5, z - l.y - 0.5) / 7))));
      const running = state?.part === 'nacht' && state.left !== null;
      const want = (running ? 0.62 : 0.3) * (1 - lit * 1.25) * (1 - dawn);
      m.opacity += (Math.max(0, want) - m.opacity) * 0.05;
      f.visible = m.opacity > 0.01;
      f.position.set(x, 0.8 + (i % 3) * 0.35 + dawn * 2, z);
      f.scale.setScalar(4.6);
    };
    P.extra.push(f);
  }
  // goldene Lichtbahnen durch das Tor im Norden
  const beams = new THREE.Group();
  const mats: THREE.MeshBasicMaterial[] = [];
  for (let k = 0; k < 5; k++) {
    const shape = new THREE.BufferGeometry(), a = (k - 2) * 2.6;
    shape.setAttribute('position', new THREE.Float32BufferAttribute([-0.35, 0, 0, 0.35, 0, 0, a - 1.1, 0, 15, 0.35, 0, 0, a + 1.1, 0, 15, a - 1.1, 0, 15], 3));
    shape.setAttribute('color', new THREE.Float32BufferAttribute([1, 0.78, 0.4, 1, 0.78, 0.4, 0, 0, 0, 1, 0.78, 0.4, 0, 0, 0, 0, 0, 0], 3));
    const mm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    mats.push(mm);
    const b = new THREE.Mesh(shape, mm);
    b.position.set(13.5 + (k - 2) * 0.5, 0.07 + k * 0.01, 2.1);
    beams.add(b);
  }
  let last = 0;
  beams.userData.tick = (t: number): void => {
    const done = state?.part === 'nacht' && state.done;
    dawn = done ? Math.min(1, dawn + Math.min(100, t - last) / 3500) : 0;
    last = t;
    beams.visible = dawn > 0;
    mats.forEach((mm, k) => (mm.opacity = dawn * (0.6 + 0.12 * Math.sin(t * 0.001 + k * 2))));
  };
  P.extra.push(beams);
}

// ---------------------------------------------------------------- Durchgänge

/** Torbogen in der Wand; der Weg nach vorn ist mit einer Holztür verschlossen, bis der Teil geschafft ist */
function vaultdoor(P: Parts, s: Structure): void {
  const { x, y, w, h, face = 0 } = s, across = face === 0 || face === 4;
  // Wandlinie: Norden (4), Süden (0), Westen (2), Osten (6)
  const at = face === 4 ? y : face === 0 ? y + h : face === 2 ? x : x + w;
  const mid = across ? x + w / 2 : y + h / 2, len = across ? w : h;
  const box = (mat: string, along: number, yy: number, out: number, sa: number, sy: number, so: number): void => {
    if (across) P.box(mat, mid + along, yy, at + out, sa, sy, so);
    else P.box(mat, at + out, yy, mid + along, so, sy, sa);
  };
  const low = face === 0; // vor der niedrigen Südwand: nur Pfosten
  for (const k of [-1, 1]) {
    box('vaultTrim', k * (len / 2 + 0.05), low ? 0.45 : 1.1, 0, 0.36, low ? 0.9 : 2.2, 0.4);
    box('vaultDark', k * (len / 2 + 0.05), low ? 0.95 : 2.25, 0, 0.46, 0.14, 0.5);
  }
  if (low) return;
  box('vaultTrim', 0, 2.42, 0, len + 0.7, 0.32, 0.42);
  box('hole', 0, 1.15, face === 4 || face === 2 ? -0.02 : 0.02, len - 0.2, 2.25, 0.06);
  if (face === 2) return; // der Weg zurück steht offen
  const D = new Parts(), o = face === 4 ? 0.1 : -0.1;
  const door = (mat: string, along: number, yy: number, out: number, sa: number, sy: number, so: number): void => {
    if (across) D.box(mat, mid + along, yy, at + o + out, sa, sy, so);
    else D.box(mat, at + o + out, yy, mid + along, so, sy, sa);
  };
  for (let k = 0; k < len * 3; k++) door(k % 2 ? 'door' : 'woodDark', -len / 2 + 0.27 + k * ((len - 0.54) / (len * 3 - 1)), 1.08, 0, 0.3, 2.1, 0.08);
  for (const yy of [0.5, 1.65]) door('iron', 0, yy, o * 0.5, len - 0.25, 0.12, 0.06);
  const leaf = D.finish();
  let last = 0;
  leaf.userData.tick = (t: number): void => {
    const open = !!state?.done, step = Math.min(100, t - last) * 0.0018;
    last = t;
    leaf.visible = leaf.position.y > -2.3;
    leaf.position.y = open ? Math.max(-2.4, leaf.position.y - step) : 0;
  };
  P.extra.push(leaf);
}

export const VAULT_BUILDERS: Partial<Record<Structure['kind'], (P: Parts, s: Structure, base: number) => void>> = {
  draught, pillar, lampstand, crypt, mat, supply, nightlamp, nightfog, vaultdoor,
};
