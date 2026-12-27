// Irrlichtmoor: knorrige Moorweiden und kahle Zypressen mit Moosbärten, Schilf und Seerosen,
// Stege mit sinkenden Bohlen, die Hütte auf Stelzen, der versunkene Glockenturm, Nebelbänke und
// die ziehenden Irrlichter. Alles Leuchten ist reine Farbe, keine echten Lampen.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MOOR_DECK, MOOR_LURES, MOOR_PIERS, MOOR_ROUTE, SINK_MS, type MapData, type Structure, hash2 } from '../../shared/src/index.js';
import { type Parts, pixelTexture } from './parts.js';

type Tick = (t: number) => void;
export const MOOR_HAZE = 0x84968c;

/** Geometrie in einer Farbe (als Eckfarbe), oben etwas heller */
function tint(g: THREE.BufferGeometry, color: number, shade: (y: number) => number = () => 1): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute('uv');
  n.computeVertexNormals();
  const p = n.getAttribute('position'), c = new THREE.Color(color), col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = shade(p.getY(i)); col.set([c.r * k, c.g * k, c.b * k], i * 3); }
  n.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return n;
}
/** Ast entlang von Punkten, spitz zulaufend */
function limb(pts: [number, number, number][], r0: number, r1: number, seg = 7): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [], up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = new THREE.Vector3(...pts[i]), d = new THREE.Vector3(...pts[i + 1]).sub(a), n = pts.length - 1, ra = r0 + ((r1 - r0) * i) / n, rb = r0 + ((r1 - r0) * (i + 1)) / n;
    out.push(new THREE.CylinderGeometry(rb, ra, d.length() * 1.04, seg).translate(0, d.length() / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize())).translate(a.x, a.y, a.z));
  }
  return out;
}
/** Hängender Bart: schmaler, unten ausgefranster Streifen */
function strand(x: number, y: number, z: number, len: number, w: number, rot: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), h = w / 2, c = Math.cos(rot), s = Math.sin(rot);
  const at = (u: number, v: number, o = 0): number[] => [x + u * c + o * s, y - v * len, z + u * s - o * c];
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    ...at(-h, 0), ...at(-h * 0.8, 0.62, 0.05), ...at(h, 0), ...at(h, 0), ...at(-h * 0.8, 0.62, 0.05), ...at(h * 0.9, 0.55, 0.05),
    ...at(-h * 0.8, 0.62, 0.05), ...at(-h * 0.45, 1, 0.02), ...at(0.02, 0.6, 0.05), ...at(0.02, 0.6, 0.05), ...at(h * 0.4, 0.88, 0.02), ...at(h * 0.9, 0.55, 0.05),
  ], 3));
  return g;
}

/** Bauteile je Baumart: 12 Moorweide, 13 Sumpfzypresse */
export function moorTree(variant: number): [THREE.BufferGeometry, THREE.Material][] {
  const wood = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true });
  const leaf = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide });
  const w: THREE.BufferGeometry[] = [], l: THREE.BufferGeometry[] = [];
  const dark = (y: number): number => 0.7 + Math.min(0.45, Math.max(0, y) * 0.2);
  if (variant === 12) {
    w.push(...limb([[0, -0.3, 0], [0.05, 0.35, 0.03], [-0.08, 0.8, 0.02], [0.06, 1.25, -0.04]], 0.3, 0.17, 9));
    for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.3; w.push(...limb([[Math.cos(a) * 0.12, 0.3, Math.sin(a) * 0.12], [Math.cos(a) * 0.36, 0.06, Math.sin(a) * 0.36], [Math.cos(a) * 0.62, -0.12, Math.sin(a) * 0.62]], 0.11, 0.04, 5)); }
    const tips: [number, number, number][] = [[0.62, 1.72, 0.2], [-0.58, 1.78, 0.26], [0.18, 1.9, -0.6], [-0.3, 1.66, -0.42], [0.1, 2.05, 0.36]];
    for (const t of tips) w.push(...limb([[0.03, 1.12, -0.02], [t[0] * 0.5, 1.5, t[2] * 0.5], t], 0.12, 0.05, 5));
    const puffs: [number, number, number, number][] = [[0, 2.28, 0, 0.62], [0.55, 2.02, 0.22, 0.5], [-0.52, 2.06, 0.28, 0.52], [0.2, 2.08, -0.55, 0.5], [-0.38, 1.98, -0.42, 0.46], [0.1, 2.0, 0.58, 0.48], [0.82, 1.78, -0.12, 0.36], [-0.86, 1.8, -0.06, 0.38], [-0.3, 1.78, 0.82, 0.34], [0.42, 1.76, 0.78, 0.34], [0.5, 1.8, -0.8, 0.34]];
    puffs.forEach(([x, y, z, r], k) => {
      const g = new THREE.IcosahedronGeometry(r, 1), p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) { const q = 1 + Math.sin(p.getX(i) * 11 + k) * Math.cos(p.getZ(i) * 9 + k) * 0.17; p.setXYZ(i, p.getX(i) * q, p.getY(i) * 0.82 * q, p.getZ(i) * q); }
      l.push(tint(g.translate(x, y, z), k % 3 === 1 ? 0x5a7348 : k % 3 ? 0x66804e : 0x718b55, (yy) => 0.55 + Math.max(0, yy - 1.4) * 0.42));
    });
    // Vorhang aus hängenden Ruten: außen lang, darüber ein kürzerer Kranz, damit der Rand weich fällt
    for (let k = 0; k < 96; k++) {
      const outer = k < 60, a = k * 2.39996, r = outer ? 0.78 + (k % 5) * 0.07 : 0.62 + (k % 4) * 0.13, x = Math.cos(a) * r, z = Math.sin(a) * r;
      l.push(tint(strand(x, outer ? 1.9 - (r - 0.78) * 0.7 : 2.2 - (r - 0.62) * 0.55, z, outer ? 0.75 + ((k * 7) % 11) * 0.07 : 0.55 + (k % 5) * 0.07, 0.17, a + Math.PI / 2), [0x5f7a4a, 0x6d8853, 0x7f985e][k % 3], (y) => 0.6 + Math.max(0, y - 0.6) * 0.36));
    }
    w.forEach((g, i) => (w[i] = tint(g, 0x5a4c3c, dark)));
  } else {
    // unten breit ausgestellt, oben kahl
    w.push(...limb([[0, -0.4, 0], [0, 0.35, 0], [0.04, 0.9, 0.02], [0, 1.7, 0], [0.08, 2.5, -0.04], [0.02, 3, 0]], 0.42, 0.045, 9));
    for (let k = 0; k < 7; k++) { const a = k * 0.9; w.push(...limb([[Math.cos(a) * 0.2, 0.75, Math.sin(a) * 0.2], [Math.cos(a) * 0.4, 0.2, Math.sin(a) * 0.4], [Math.cos(a) * 0.58, -0.35, Math.sin(a) * 0.58]], 0.1, 0.12, 5)); }
    [[0.3, 1.6, 0.85, 0.35], [2.5, 1.85, 0.8, 0.3], [4.4, 2.1, 0.7, 0.3], [1.4, 2.35, 0.55, 0.28], [5.6, 1.45, 0.6, 0.12], [3.5, 2.6, 0.4, 0.25]].forEach(([a, y, r, up], k) => {
      const c = Math.cos(a), s = Math.sin(a);
      w.push(...limb([[0.02, y, 0], [c * r * 0.55, y + up * 0.8, s * r * 0.55], [c * r, y + up * 0.7, s * r]], 0.08, 0.025, 5));
      w.push(...limb([[c * r * 0.55, y + up * 0.8, s * r * 0.55], [c * r * 0.7 - s * 0.18, y + up + 0.22, s * r * 0.7 + c * 0.18]], 0.04, 0.015, 4));
      for (let i = 0; i < 4; i++) { const u = 0.35 + i * 0.2; l.push(tint(strand(c * r * u, y + up * 0.72, s * r * u, 0.45 + ((k + i * 3) % 4) * 0.17, 0.15, a + 0.4 * i), i % 2 ? 0x8a9a74 : 0x74865e)); }
    });
    w.forEach((g, i) => (w[i] = tint(g, 0x6d655a, dark)));
  }
  return [[mergeGeometries(w)!, wood], [mergeGeometries(l)!, leaf]];
}

/** Schilf mit Rohrkolben und Seerosen */
export function moorDecor(): Record<string, { geo: THREE.BufferGeometry; mat: THREE.Material; color?: (i: number) => THREE.Color }[]> {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide, flatShading: true });
  const reed: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 11; k++) {
    const a = k * 2.39996, r = 0.05 + (k % 4) * 0.07, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.9 + ((k * 5) % 7) * 0.1, lean = 0.1 + (k % 3) * 0.07;
    const g = new THREE.BufferGeometry(), px = -Math.sin(a) * 0.028, pz = Math.cos(a) * 0.028, mx = x + Math.cos(a) * lean * 0.4, mz = z + Math.sin(a) * lean * 0.4;
    g.setAttribute('position', new THREE.Float32BufferAttribute([x - px, -0.5, z - pz, x + px, -0.5, z + pz, mx, h * 0.62, mz, mx, h * 0.62, mz, x + px, -0.5, z + pz, x + Math.cos(a) * lean, h, z + Math.sin(a) * lean], 3));
    reed.push(tint(g, k % 3 ? 0x7c8c4a : 0x98985a, (y) => 0.6 + Math.max(0, y) * 0.45));
  }
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + 0.5, x = Math.cos(a) * 0.13, z = Math.sin(a) * 0.13, h = 1.15 + k * 0.14;
    reed.push(tint(new THREE.CylinderGeometry(0.012, 0.016, h + 0.5, 4).translate(x, (h - 0.5) / 2, z), 0x8a8f52), tint(new THREE.CylinderGeometry(0.042, 0.042, 0.24, 6).translate(x, h, z), 0x6b4226), tint(new THREE.ConeGeometry(0.012, 0.12, 4).translate(x, h + 0.17, z), 0xb09a5a));
  }
  const pad: THREE.BufferGeometry[] = [tint(new THREE.CircleGeometry(0.3, 11, 0.3, 5.7).rotateX(-Math.PI / 2), 0x4f7a46), tint(new THREE.CircleGeometry(0.19, 9, 1.4, 5.7).rotateX(-Math.PI / 2).translate(0.4, 0.004, 0.16), 0x5c8a4c)];
  for (let k = 0; k < 6; k++) pad.push(tint(new THREE.ConeGeometry(0.045, 0.15, 4).rotateZ(0.6).rotateY(k * 1.05).translate(Math.cos(-k * 1.05) * -0.05 + 0.08, 0.07, Math.sin(-k * 1.05) * -0.05), k % 2 ? 0xf1dfe8 : 0xe2b8cc));
  pad.push(tint(new THREE.IcosahedronGeometry(0.03, 0).translate(0.08, 0.08, 0), 0xf0cf5a));
  // Der Fußpunkt liegt am Grund, die Blätter schwimmen gut einen Meter darüber
  return { reed: [{ geo: mergeGeometries(reed)!, mat }], lilypad: [{ geo: mergeGeometries(pad)!.translate(0, 1.0, 0), mat }] };
}

// ---------------------------------------------------------------- Lichter und Nebel

let haloTex: THREE.Texture | null = null, mistTex: THREE.Texture | null = null;
const wispTex: THREE.Texture[] = [];
function soft(stops: [number, number][], w = 64, h = 64): THREE.Texture {
  const t = pixelTexture(w, h, (g) => {
    g.scale(w / 64, h / 64);
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [o, a] of stops) r.addColorStop(o, `rgb(255 255 255 / ${a})`);
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  });
  t.magFilter = t.minFilter = THREE.LinearFilter;
  return t;
}
function halo(color: number, size: number, strength: number): THREE.Sprite {
  haloTex ??= soft([[0, 0.95], [0.3, 0.32], [1, 0]]);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex.clone(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: strength, fog: false }));
  s.scale.set(size, size, 1);
  return s;
}
const BLUE = ['#1c4f9c', '#3f94e6', '#a8e4ff', '#0c2348'], GREEN = ['#146a44', '#3cc47a', '#d8ffb0', '#0a2c20'];
/** Kleine Flamme mit Augen, zwei Bilder zum Züngeln */
function wispFrame(green: boolean, frame: number): THREE.Texture {
  const i = (green ? 2 : 0) + frame;
  const rows = frame
    ? ['......a.....', '...a..aa....', '...aa.aba...', '..aabbaba.a.', '..abbbbbbaa.', '.aabbbbbbba.', '.abbcccbbba.', 'aabcccccbbaa', 'abbcdcdccbba', 'abbcdcdccbba', 'abbcccccccba', 'aabbcccccbaa', '.aabbbbbbaa.', '...aaaaaa...']
    : ['.....a......', '....aa......', '.a..aba.a...', '.aa.abbaaa..', '..aabbbbba..', '.aabbbbbbaa.', '.abbbcccbba.', 'aabccccccbaa', 'abbcdcdccbba', 'abbcdcdccbba', 'abbcccccccba', 'aabbcccccbaa', '.aabbbbbbaa.', '...aaaaaa...'];
  const c = green ? GREEN : BLUE;
  return (wispTex[i] ??= pixelTexture(12, 14, (g) => rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') { g.fillStyle = c['abcd'.indexOf(ch)]; g.fillRect(x, y, 1, 1); } }))));
}

/** Irrlichter, die einen Weg entlangziehen: variant 0 = blau auf dem sicheren Weg, sonst grün ins Verderben */
function wisproute(P: Parts, s: Structure): void {
  const v = s.variant ?? 0, pts = v ? MOOR_LURES[v - 1] : MOOR_ROUTE, n = v ? 4 : 9, color = v ? 0x52e08a : 0x58b0ff;
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), total = seg.reduce((a, b) => a + b, 0);
  const at = (d: number): [number, number] => { let k = 0; while (k < seg.length - 1 && d > seg[k]) d -= seg[k++]; const u = Math.min(1, d / seg[k]); return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u]; };
  for (let k = 0; k < n; k++) {
    const g = new THREE.Group(), h = halo(color, 2.1, 0.5);
    const mats = [0, 1].map((f) => new THREE.SpriteMaterial({ map: wispFrame(v > 0, f).clone(), transparent: true, alphaTest: 0.1, fog: false }));
    const body = new THREE.Sprite(mats[0]);
    body.scale.set(0.5, 0.58, 1);
    g.add(h, body);
    const tail = [0, 1, 2].map((i) => { const q = halo(color, 0.42 - i * 0.1, 0.7); g.add(q); return q; });
    g.userData.tick = ((t) => {
      // Grüne huschen hin und her, blaue ziehen ruhig nach Westen
      const u = v ? 0.5 - 0.5 * Math.cos(t * 0.00022 + k * 1.7) : (t * 0.000013 + k / n) % 1, d = u * total, [x, z] = at(d), dance = v ? 0.55 : 0.16;
      const fade = v ? 1 : Math.min(1, u * 14, (1 - u) * 14), y = MOOR_DECK + 1.15 + Math.sin(t * 0.0021 + k * 2) * 0.17;
      g.position.set(x + Math.sin(t * 0.0013 + k * 2.1) * dance, y, z + Math.cos(t * 0.0011 + k * 1.3) * dance);
      body.material = mats[Math.floor(t / 170 + k) % 2];
      for (const m of mats) m.opacity = fade;
      h.material.opacity = 0.5 * fade * (0.85 + Math.sin(t * 0.006 + k) * 0.15);
      tail.forEach((q, i) => { q.position.set(Math.sin(t * 0.003 + i * 1.4 + k) * 0.13, -0.34 - i * 0.2, 0); q.material.opacity = 0.7 * fade; });
    }) as Tick;
    P.extra.push(g);
  }
}

/** Flache Nebelbank, die langsam übers Wasser zieht */
function mist(P: Parts, s: Structure): void {
  mistTex ??= pixelTexture(128, 48, (g) => {
    for (let k = 0; k < 16; k++) {
      const x = 22 + ((k * 37) % 84), y = 18 + ((k * 13) % 14), r = 12 + (k % 5) * 2, q = g.createRadialGradient(x, y, 0, x, y, r);
      q.addColorStop(0, 'rgb(255 255 255 / 0.3)');
      q.addColorStop(1, 'rgb(255 255 255 / 0)');
      g.fillStyle = q;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  mistTex.magFilter = mistTex.minFilter = THREE.LinearFilter;
  const k = s.variant ?? 0, m = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex.clone(), color: 0xc9d8cf, transparent: true, depthWrite: false, opacity: 0.4 }));
  m.scale.set(10 + (k % 4) * 2, 2.6 + (k % 3) * 0.5, 1);
  m.renderOrder = 3;
  m.userData.tick = ((t) => {
    m.position.set(s.x + Math.sin(t * 0.00006 + k * 1.9) * 5, 1.45 + Math.sin(t * 0.0003 + k) * 0.15, s.y + Math.cos(t * 0.00005 + k) * 2);
    m.material.opacity = 0.36 + Math.sin(t * 0.00025 + k * 2.3) * 0.13;
  }) as Tick;
  P.extra.push(m);
}

// ---------------------------------------------------------------- Bauten

/** Wie weit die Bohlen in einer Spalte gerade eingesunken sind (0–1); Schlüssel „x|y“ der ersten Zelle */
export const plankLoad = new Map<string, number>();

/** Seit wann eine Figur auf einer morschen Bohle steht */
const standing = new WeakMap<object, { x: number; at: number }>();
/** Bohlen sinken unter Figuren ein, im selben Takt wie auf dem Server; die Laufhöhe geht mit. */
export function sinkPlanks(map: MapData, figures: Iterable<{ pos: { x: number; y: number }; moving?: boolean; monster: string | null; state: { dead: boolean } }>, now: number): void {
  const want = new Map<string, number>();
  for (const f of figures) {
    const cx = Math.floor(f.pos.x), cy = Math.floor(f.pos.y);
    const pier = f.state.dead || f.monster ? undefined : MOOR_PIERS.find(({ r, sink }) => sink && cx >= r[0] && cx <= r[2] && cy >= r[1] && cy <= r[3]);
    if (!pier) { standing.delete(f); continue; }
    let s = standing.get(f);
    if (f.moving || !s || s.x !== cx) standing.set(f, (s = { x: cx, at: now }));
    const load = f.moving ? 0.16 : 0.16 + 0.84 * Math.min(1, (now - s.at) / SINK_MS);
    for (const [d, k] of [[-1, 0.5], [0, 1], [1, 0.5]]) {
      const key = `${cx + d}|${pier.r[1]}`;
      want.set(key, Math.max(want.get(key) ?? 0, load * k));
    }
  }
  if (!want.size && !plankLoad.size) return;
  for (const key of new Set([...want.keys(), ...plankLoad.keys()])) {
    const old = plankLoad.get(key) ?? 0, v = old + ((want.get(key) ?? 0) - old) * 0.12, [x, y] = key.split('|').map(Number);
    if (v < 0.004 && !want.has(key)) plankLoad.delete(key);
    else plankLoad.set(key, v);
    const deck = map.decks?.find((d) => d.x0 === x && d.x1 === x + 1 && Math.floor(d.y0) === y);
    if (deck) deck.h = MOOR_DECK - 0.08 - (plankLoad.get(key) ?? 0) * 0.42;
  }
}

/** Morscher Steg: lose Bohlen auf Seilen, die einsinken, wenn jemand stehen bleibt */
function sinkpier(P: Parts, s: Structure): void {
  const top = s.z ?? 0.2, wood = [0x6f6a56, 0x7d7560, 0x625c48].map((c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true })), z = s.y + s.h / 2;
  for (let x = 0; x < s.w; x++) {
    const g = new THREE.Group(), key = `${s.x + x}|${s.y}`;
    for (let k = 0; k < 2; k++) {
      const r = hash2(s.x + x, s.y + k, 1301), len = s.h - 0.25 - r * 0.35;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, len), wood[Math.floor(r * 3)]);
      m.position.set(-0.24 + k * 0.48, 0, (r - 0.5) * 0.22);
      m.rotation.y = (r - 0.5) * 0.16;
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    g.position.set(s.x + x + 0.5, top - 0.05, z);
    g.userData.tick = ((t) => {
      const load = plankLoad.get(key) ?? 0;
      g.position.y = top - 0.05 - load * 0.42 + Math.sin(t * 0.0013 + x * 0.9) * 0.02;
      g.rotation.x = Math.sin(t * 0.001 + x * 1.7) * 0.025;
      g.rotation.z = Math.sin(t * 0.0012 + x) * 0.03;
    }) as Tick;
    P.extra.push(g);
  }
  // Leitseile auf krummen Pfosten, nur auf einer Seite und mit Lücken
  for (let x = 0; x <= s.w; x += 4) {
    P.box('driftDark', s.x + x, top - 0.1, s.y - 0.02, 0.13, 2, 0.13, 0, 0.06, (hash2(s.x + x, s.y, 1302) - 0.5) * 0.3);
    if (x < s.w - 2 && (x / 4) % 3 !== 1) for (let k = 0; k < 4; k++) P.box('rope', s.x + x + 0.5 + k, top + 0.72 - [0.08, 0.2, 0.2, 0.08][k], s.y - 0.02, 1.04, 0.045, 0.045, 0, 0, [-0.14, -0.04, 0.04, 0.14][k]);
  }
}

/** Schiefer Pfahl mit einer Laterne, in der ein kleines blaues Licht wohnt */
function moorlamp(P: Parts, s: Structure, base: number): void {
  const x = s.x + 0.5, z = s.y + 0.5, k = s.variant ? 1 : -1, b = Math.max(0.1, Math.min(base, 0.3));
  P.box('driftDark', x, b + 0.35, z, 0.15, 3.5, 0.15, 0.3, 0.05, k * 0.09);
  P.box('driftwood', x - k * 0.02, b + 1.98, z, 0.85, 0.1, 0.1, 0, 0, k * 0.1);
  const lx = x + k * 0.36 - k * 0.1, ly = b + 1.55;
  P.box('rope', lx, ly + 0.32, z, 0.03, 0.24, 0.03);
  P.add('iron', new THREE.ConeGeometry(0.2, 0.16, 4), lx, ly + 0.2, z, Math.PI / 4);
  P.box('iron', lx, ly - 0.17, z, 0.26, 0.05, 0.26);
  for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P.box('iron', lx + a * 0.11, ly, z + c * 0.11, 0.03, 0.32, 0.03);
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), new THREE.MeshBasicMaterial({ color: 0xbfeaff }));
  m.position.set(lx, ly, z);
  m.userData.tick = ((t) => { m.position.y = ly + Math.sin(t * 0.002 + x) * 0.03; m.rotation.y = t * 0.002; }) as Tick;
  const h = halo(0x5cb4ff, 1.7, 0.55);
  h.position.set(lx, ly, z);
  P.extra.push(m, h);
}

/** Wiebkes Hütte: auf Stelzen, windschief, mit Schilfdach, Netzen und Laterne */
function moorhut(P: Parts, s: Structure, base: number): void {
  const x0 = s.x + 0.3, x1 = s.x + s.w - 0.3, z0 = s.y + 0.2, z1 = s.y + s.h - 1.1, fl = Math.max(base, 0) + 0.75, top = fl + 2.1, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  for (const x of [x0 + 0.1, cx, x1 - 0.1]) for (const z of [z0 + 0.1, z1 - 0.1, s.y + s.h - 0.15]) P.box('driftDark', x, fl / 2 - 0.45, z, 0.2, fl + 1.1, 0.2, 0, 0, (hash2(Math.floor(x * 3), Math.floor(z * 3), 1310) - 0.5) * 0.12);
  P.block('driftwood', x0 - 0.15, z0 - 0.1, x1 + 0.15, s.y + s.h, fl - 0.14, fl);
  P.block('driftwood', x0, z0, x1, z1, fl, top);
  for (const x of [x0, x1]) for (const z of [z0, z1]) P.block('driftDark', x - 0.1, z - 0.1, x + 0.1, z + 0.1, fl, top + 0.1);
  P.block('driftDark', x0 - 0.05, z1 - 0.02, x1 + 0.05, z1 + 0.08, top - 0.16, top);
  // Schilfdach, etwas durchgesackt; der First steht über
  const half = (z1 - z0) / 2 + 0.55, a = Math.atan2(1.55, half), len = Math.hypot(1.55, half);
  for (const k of [-1, 1]) for (const [i, m] of ['reedStraw', 'reedStraw', 'reedStraw'].entries()) {
    const w = (x1 - x0 + 0.9) / 3, sag = i === 1 ? -0.09 : 0;
    P.box(m, x0 - 0.45 + w * (i + 0.5), top + 1.55 - Math.sin(a) * (len / 2) + sag, cz + k * Math.cos(a) * (len / 2), w + 0.03, 0.24, len + 0.15, 0, k * a);
  }
  for (let i = 0; i < 6; i++) P.box('driftDark', x0 - 0.2 + i * ((x1 - x0 + 0.4) / 5), top + 1.72, cz, 0.1, 0.1, 0.95, 0, i % 2 ? 0.7 : -0.7);
  P.add('driftwood', new THREE.CylinderGeometry(1.35, 1.35, 0.1, 3).rotateX(Math.PI / 2), x1 - 0.02, top + 0.62, cz, Math.PI / 2);
  for (const [x, z, r] of [[x0 + 0.5, cz + 0.8, 0.45], [cx + 0.9, cz - 0.7, 0.5], [x1 - 0.4, cz + 1, 0.35]]) P.add('moorMoss', new THREE.IcosahedronGeometry(r, 0).scale(1, 0.4, 1), x, top + 0.95, z);
  // Tür, Fenster mit warmem Licht, Treppe
  P.box('driftDark', cx - 0.7, fl + 0.88, z1 + 0.03, 0.95, 1.76, 0.1);
  P.box('door', cx - 0.7, fl + 0.85, z1 + 0.07, 0.75, 1.62, 0.08);
  P.box('gold', cx - 0.45, fl + 0.85, z1 + 0.13, 0.07, 0.07, 0.05);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.66), new THREE.MeshBasicMaterial({ color: 0xffc870 }));
  win.position.set(cx + 0.95, fl + 1.15, z1 + 0.05);
  P.box('driftDark', cx + 0.95, fl + 1.15, z1 + 0.02, 1.0, 0.86, 0.04);
  P.box('driftDark', cx + 0.95, fl + 1.15, z1 + 0.08, 0.05, 0.66, 0.03);
  P.box('driftDark', cx + 0.95, fl + 1.15, z1 + 0.08, 0.8, 0.05, 0.03);
  const warm = halo(0xffb050, 2.4, 0.35);
  warm.position.set(cx + 0.95, fl + 1.15, z1 + 0.4);
  P.extra.push(win, warm);
  for (let k = 0; k < 3; k++) P.block('driftwood', cx - 1.25, s.y + s.h + k * 0.28 - 0.05, cx - 0.15, s.y + s.h + k * 0.28 + 0.25, fl - 0.42 - k * 0.24, fl - 0.32 - k * 0.24);
  // Geländer, Fässer, Trockengestell mit Kräutern
  for (const x of [cx + 0.2, x1]) P.block('driftDark', x - 0.05, s.y + s.h - 0.15, x + 0.05, s.y + s.h - 0.05, fl, fl + 0.8);
  P.block('driftwood', cx + 0.2, s.y + s.h - 0.14, x1, s.y + s.h - 0.06, fl + 0.72, fl + 0.8);
  P.cyl('driftwood', x1 - 0.35, fl, s.y + s.h - 0.55, 0.22, 0.24, 0.55, 8);
  for (let k = 0; k < 5; k++) P.add(k % 2 ? 'moorMoss' : 'reedStraw', new THREE.ConeGeometry(0.11, 0.42, 5).rotateX(Math.PI), x0 + 0.35 + k * 0.26, top - 0.42, z1 + 0.2);
  P.block('driftDark', x0 + 0.2, z1 + 0.17, x0 + 1.6, z1 + 0.23, top - 0.2, top - 0.15);
  // Rauch
  P.cyl('stoneDark', x1 - 0.7, top + 0.9, cz - 0.5, 0.18, 0.16, 1.1, 6);
  for (let k = 0; k < 4; k++) {
    const m = halo(0xb8c4bc, 1, 0.3);
    m.material.blending = THREE.NormalBlending;
    m.userData.tick = ((t) => { const u = (t * 0.00012 + k / 4) % 1; m.position.set(x1 - 0.7 + u * 0.9 + Math.sin(u * 6 + k) * 0.15, top + 2.1 + u * 2.4, cz - 0.5); m.scale.setScalar(0.5 + u * 1.5); m.material.opacity = 0.3 * (1 - u); }) as Tick;
    P.extra.push(m);
  }
}

/** Glockenturm eines versunkenen Dorfs: schief, bemoost, die Glocke schwingt noch */
function belltower(P: Parts, s: Structure): void {
  const Q: [string, THREE.BufferGeometry, number, number, number][] = [], cx = s.x + 1.5, cz = s.y + 1.5, W = 1.35;
  const box = (m: string, x: number, y: number, z: number, a: number, b: number, c: number, rz = 0): void => { Q.push([m, new THREE.BoxGeometry(a, b, c).rotateZ(rz), x, y, z]); };
  box('stoneDark', 0, 0.6, 0, W * 2 + 0.3, 2.6, W * 2 + 0.3);
  box('stone', 0, 2.9, 0, W * 2, 2.4, W * 2);
  box('stoneLight', 0, 4.15, 0, W * 2 + 0.24, 0.2, W * 2 + 0.24);
  for (const x of [-1, 1]) for (const z of [-1, 1]) box('stone', x * (W - 0.24), 5.1, z * (W - 0.24), 0.48, 1.75, 0.48);
  box('stoneLight', 0, 6.05, 0, W * 2 + 0.2, 0.22, W * 2 + 0.2);
  // Helm, eine Ecke fehlt: freiliegende Sparren
  Q.push(['slateDeep', new THREE.ConeGeometry(W * 1.62, 2.7, 4, 1, false, Math.PI / 2, Math.PI * 1.5).rotateY(Math.PI / 4), 0, 7.5, 0]);
  for (const k of [0.15, 0.5, 0.85]) Q.push(['driftDark', new THREE.CylinderGeometry(0.06, 0.07, 3, 5).rotateZ(0.5 - k * 0.1).rotateY(-0.4 - k * 0.8), 0.68 - k * 0.1, 7.35, 0.42 + k * 0.3]);
  Q.push(['iron', new THREE.CylinderGeometry(0.04, 0.04, 0.8, 5), 0, 9.1, 0]);
  box('iron', 0, 9.2, 0, 0.5, 0.07, 0.07);
  // Tür halb unter Wasser, Moos
  box('soot', 0, 1.35, W + 0.17, 0.9, 1.5, 0.06);
  box('stoneLight', 0, 2.18, W + 0.18, 1.2, 0.2, 0.14);
  for (const [x, y, z, r] of [[-1.1, 1.95, 1.45, 0.4], [1.3, 1.9, 0.9, 0.42], [0.7, 4.3, 1.3, 0.34], [-1.3, 4.25, 0.3, 0.4], [-0.6, 6.2, 1.3, 0.36], [1.42, 3.1, -0.3, 0.3]]) Q.push(['moorMoss', new THREE.IcosahedronGeometry(r, 0).scale(1, 0.55, 1), x, y, z]);
  const tilt = new THREE.Matrix4().makeTranslation(cx, -0.75, cz).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.05, 0.12, -0.15)));
  for (const [m, g, x, y, z] of Q) P.add(m, g.translate(x, y, z).applyMatrix4(tilt), 0, 0, 0);
  const bell = new THREE.Group(), brass = new THREE.MeshLambertMaterial({ color: 0x8a7a3c, flatShading: true });
  const body = new THREE.Mesh(new THREE.LatheGeometry([[0.05, 0], [0.24, -0.06], [0.3, -0.4], [0.42, -0.72], [0.48, -0.8]].map(([x, y]) => new THREE.Vector2(x, y)), 10), brass);
  brass.side = THREE.DoubleSide;
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), new THREE.MeshLambertMaterial({ color: 0x3a3632 }));
  clapper.position.y = -0.82;
  bell.add(body, clapper);
  bell.position.set(0, 5.9, 0).applyMatrix4(tilt);
  bell.userData.tick = ((t) => { bell.rotation.z = -0.1 + Math.sin(t * 0.0014) * 0.2; }) as Tick;
  P.extra.push(bell);
}

/** Halb versunkener Kahn */
function sunkboat(P: Parts, s: Structure): void {
  const g = new THREE.Group(), v = s.variant ?? 0, wood = new THREE.MeshLambertMaterial({ color: v ? 0x6a5a44 : 0x5c6456, side: THREE.DoubleSide, flatShading: true });
  const hull = new THREE.CylinderGeometry(0.62, 0.42, 2.7, 9, 6, true, Math.PI / 2, Math.PI).rotateZ(Math.PI / 2), p = hull.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 1.35, k = 1 - Math.abs(u) ** 3 * 0.8; p.setXYZ(i, p.getX(i), p.getY(i) * (0.75 + k * 0.25) + Math.abs(u) ** 2 * 0.18, p.getZ(i) * k); }
  hull.computeVertexNormals();
  const h = new THREE.Mesh(hull, wood);
  h.rotation.x = Math.PI / 2;
  const holder = new THREE.Group();
  holder.add(h);
  for (const x of [-0.5, 0.45]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 1.05), wood); b.position.set(x, -0.08, 0); holder.add(b); }
  holder.children.forEach((c) => (c.castShadow = true));
  g.add(holder);
  g.rotation.set(0.12, v ? 0.5 : -0.35, v ? 0.2 : -0.24);
  g.userData.tick = ((t) => { g.position.set(s.x + 1.5, 0.12 + Math.sin(t * 0.0011 + v) * 0.03, s.y + 1); }) as Tick;
  P.extra.push(g);
}

/** Schlammloch: zäher Schlamm, in dem Blasen aufsteigen und platzen */
function mudpool(P: Parts, s: Structure, base: number): void {
  const cx = s.x + s.w / 2, cz = s.y + s.h / 2, mud = new THREE.MeshPhongMaterial({ color: 0x3a2f20, specular: 0x8a8468, shininess: 50 });
  // Gewundene Schlammrinnen mit ausgefransten Rändern, keine runde Scheibe
  const runs: [number, number, number][][] = [
    [[-0.62, -0.2, 0.1], [-0.38, 0.05, 0.42], [-0.1, -0.08, 0.62], [0.16, 0.12, 0.55], [0.42, -0.02, 0.4], [0.66, 0.2, 0.08]],
    [[-0.2, 0.1, 0.3], [-0.34, 0.36, 0.34], [-0.24, 0.62, 0.05]],
    [[0.2, 0, 0.35], [0.3, -0.34, 0.3], [0.52, -0.62, 0.05]],
  ];
  for (const [n, run] of runs.entries()) {
    const c = new THREE.CatmullRomCurve3(run.map(([x, z, w]) => new THREE.Vector3(x * s.w, w, z * s.h))), L: THREE.Vector2[] = [], R: THREE.Vector2[] = [];
    for (let k = 0; k <= 30; k++) {
      const q = c.getPoint(k / 30), t = c.getTangent(k / 30), l = Math.hypot(t.x, t.z) || 1, w = (o: number): number => Math.max(0.03, q.y) * (1 + (hash2(k, n * 7 + o, 1320) - 0.5) * 0.7);
      L.push(new THREE.Vector2(q.x - (t.z / l) * w(1), -(q.z + (t.x / l) * w(1))));
      R.unshift(new THREE.Vector2(q.x + (t.z / l) * w(2), -(q.z - (t.x / l) * w(2))));
    }
    const m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([...L, ...R])).rotateX(-Math.PI / 2), mud);
    m.position.set(cx, base + 0.09 + n * 0.004, cz);
    m.receiveShadow = true;
    P.extra.push(m);
  }
  for (let k = 0; k < 9; k++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0x55462e, specular: 0xa09a78, shininess: 60 }));
    b.position.set(cx + (k / 8 - 0.5) * s.w * 0.9, base + 0.08, cz + (hash2(k, 3, 1321) - 0.45) * 0.7);
    b.userData.tick = ((t) => { const u = (t * 0.00035 + k * 0.37) % 1; b.scale.setScalar(u < 0.85 ? 0.2 + u * (0.9 + (k % 3) * 0.3) : 0.001); }) as Tick;
    P.extra.push(b);
  }
}

/** Krötenlaich: glasige Kugeln mit dunklem Kern im Wasser */
function toadspawn(P: Parts, s: Structure): void {
  const jelly = new THREE.MeshPhongMaterial({ color: 0xbfd8c0, transparent: true, opacity: 0.5, specular: 0xffffff, shininess: 80, depthWrite: false }), core = new THREE.MeshLambertMaterial({ color: 0x23261e }), g = new THREE.Group();
  for (let k = 0; k < 17; k++) {
    const a = k * 2.39996, r = 0.13 * Math.sqrt(k), y = 0.06 + (1 - r / 0.6) * 0.1;
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.115, 7, 6), jelly), c = new THREE.Mesh(new THREE.SphereGeometry(0.045, 5, 4), core);
    e.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    c.position.copy(e.position);
    g.add(c, e);
  }
  g.userData.tick = ((t) => { g.position.set(s.x, -0.1 + Math.sin(t * 0.0012 + s.x) * 0.03, s.y); }) as Tick;
  P.extra.push(g);
}

export const MOOR_BUILDERS: Partial<Record<Structure['kind'], (P: Parts, s: Structure, base: number) => void>> = { sinkpier, moorhut, moorlamp, belltower, sunkboat, wisproute, mist, mudpool, toadspawn };
