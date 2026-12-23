// Bauten von Brandungswacht und dem Brandungslauf: Kaimauern und Klippen, Hängebrücke, Stege,
// Hafentreppe, die Gilde der Klingen mit ihrem Turm, Mühle, Schiffe, Boote, Laternen und die
// Brecher, die im Takt des Servers über den Prüfungslauf rollen.

import * as THREE from 'three';
import { BREAKERS, BREAKER_WARN, type Structure, breakerPhase } from '../../shared/src/index.js';
import { Parts, signBoard, textSign } from './parts.js';

type Height = (x: number, y: number) => number;

/** Uhr des Servers (für die Brecher); main.ts setzt sie, sobald die Verbindung steht */
let clock: () => number = () => Date.now();
export function setServerClock(f: () => number): void {
  clock = f;
}

function lumpy(r: number, seed: number, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, 0);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const k = 1 + Math.sin(p.getX(i) * 9.1 + seed) * Math.cos(p.getZ(i) * 7.3 - seed) * 0.18;
    p.setXYZ(i, p.getX(i) * k * sx, p.getY(i) * k * sy, p.getZ(i) * k * sz);
  }
  return g;
}

function label(P: Parts, text: string, x: number, y: number, z: number, ry = 0): void {
  const px = Math.round(text.length * 6.2 + 12);
  const m = signBoard(textSign(text, px, 16), px / 40, 0.4);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  P.extra.push(m);
}

/**
 * Kaimauer oder Klippe an einer Kante. Waagrecht (h = 0) oder senkrecht (w = 0); `face` zeigt nach
 * außen (0 Süd, 4 Nord, 2 West, 6 Ost). Zum Meer hin steht die Mauer im Wasser vor der Kante, zu
 * einer tieferen Fläche (Hafen) füllt sie die oberste Zellreihe. variant 1 = Felsklippe.
 */
function quay(P: Parts, s: Structure): void {
  const top = s.z ?? 1, low = s.z2 ?? -3;
  const sea = low < -2;
  const rock = s.variant === 1;
  const out = s.face === 0 || s.face === 6 ? 1 : -1;
  const horizontal = s.h === 0;
  const d0 = sea ? 0 : -out, d1 = sea ? out * 0.72 : 0;
  const ext = sea ? 0.72 : 0;
  let x0: number, z0: number, x1: number, z1: number;
  if (horizontal) {
    x0 = s.x - ext; x1 = s.x + s.w + ext;
    z0 = Math.min(s.y + d0, s.y + d1); z1 = Math.max(s.y + d0, s.y + d1);
  } else {
    z0 = s.y - ext; z1 = s.y + s.h + ext;
    x0 = Math.min(s.x + d0, s.x + d1); x1 = Math.max(s.x + d0, s.x + d1);
  }
  if (rock) {
    P.block('rockDark', x0, z0, x1, z1, low - 0.5, top - 0.05);
    // Felsbrocken an der Wand, oben etwas Bewuchs
    const len = horizontal ? x1 - x0 : z1 - z0;
    for (let k = 0; k < len; k += 0.9) {
      const sd = Math.sin(k * 12.9 + s.x * 3.1 + s.y * 1.7);
      const y = low + (top - low) * (0.15 + ((sd + 1) / 2) * 0.75);
      const ox = horizontal ? x0 + k : (out > 0 ? x1 : x0), oz = horizontal ? (out > 0 ? z1 : z0) : z0 + k;
      P.add(sd > 0.3 ? 'rock' : 'rockLight', lumpy(0.55 + (sd + 1) * 0.25, k + s.x, 1.1, 1.3, 1), ox, y, oz);
    }
    return;
  }
  P.block('stone', x0, z0, x1, z1, low - 0.5, top - 0.02);
  // Abdeckplatten und Mauerfugen außen
  const fx0 = horizontal ? x0 : out > 0 ? x1 - 0.02 : x0 - 0.06, fx1 = horizontal ? x1 : out > 0 ? x1 + 0.06 : x0 + 0.02;
  const fz0 = horizontal ? (out > 0 ? z1 - 0.02 : z0 - 0.06) : z0, fz1 = horizontal ? (out > 0 ? z1 + 0.06 : z0 + 0.02) : z1;
  P.block('stoneLight', fx0 - (horizontal ? 0 : 0.04), fz0 - (horizontal ? 0.04 : 0), fx1 + (horizontal ? 0 : 0.04), fz1 + (horizontal ? 0.04 : 0), top - 0.1, top + 0.06);
  for (let y = top - 0.55; y > low; y -= 0.5) P.block('stoneDark', fx0, fz0, fx1, fz1, y, y + 0.04);
  // Algen und Muscheln an der Wasserlinie
  if (sea) P.block('mossy', fx0 - 0.01, fz0 - 0.01, fx1 + 0.01, fz1 + 0.01, -1.6, -1.05);
}

/** Hängebrücke von West (Höhe z) nach Ost (Höhe z2), durchhängend; Pylone an beiden Enden. */
function hangBridge(P: Parts, s: Structure): void {
  const x0 = s.x, x1 = s.x + s.w, cz = s.y + s.h / 2, half = s.h / 2 - 0.25;
  const h0 = s.z ?? 4, h1 = s.z2 ?? 2;
  const deck = (x: number): number => {
    const t = (x - x0) / (x1 - x0);
    return h0 + (h1 - h0) * t - Math.sin(t * Math.PI) * 0.45;
  };
  // Planken, jede leicht verdreht und abwechselnd gefärbt
  for (let x = x0 + 0.2; x < x1; x += 0.42) {
    const y = deck(x);
    const slope = (deck(x + 0.1) - deck(x - 0.1)) / 0.2;
    P.box(Math.round(x * 7) % 3 ? 'plank' : 'wood', x, y - 0.05, cz, 0.36, 0.08, half * 2, 0, 0, Math.atan(slope));
  }
  // Längsbalken unten
  for (const dz of [-half + 0.1, half - 0.1]) {
    for (let x = x0; x < x1; x += 1) {
      const a = deck(x) - 0.14, b = deck(x + 1) - 0.14;
      P.box('woodDark', x + 0.5, (a + b) / 2, cz + dz, 1.02, 0.12, 0.14, 0, 0, Math.atan(b - a));
    }
  }
  // Pylone und Seile: Handlauf und Tragseil, Hänger alle 0,84
  const pyl = 2.6;
  for (const [x, h] of [[x0 + 0.2, h0], [x1 - 0.2, h1]] as const) {
    for (const dz of [-half, half]) {
      P.block('timber', x - 0.15, cz + dz - 0.15, x + 0.15, cz + dz + 0.15, h - 2.5, h + pyl);
      P.add('iron', new THREE.ConeGeometry(0.2, 0.3, 4), x, h + pyl + 0.15, cz + dz, Math.PI / 4);
    }
    P.block('timber', x - 0.12, cz - half, x + 0.12, cz + half, h + pyl - 0.35, h + pyl - 0.15);
  }
  const cableY = (x: number): number => {
    const t = (x - x0) / (x1 - x0);
    return h0 + pyl + (h1 - h0) * t - Math.sin(t * Math.PI) * 1.7;
  };
  const seg = (mat: string, ax: number, ay: number, bx: number, by: number, z: number, r: number): void => {
    const len = Math.hypot(bx - ax, by - ay);
    P.add(mat, new THREE.CylinderGeometry(r, r, len, 4).rotateZ(Math.PI / 2 - Math.atan2(by - ay, bx - ax)), (ax + bx) / 2, (ay + by) / 2, z);
  };
  for (const dz of [-half, half]) {
    for (let x = x0 + 0.2; x < x1 - 0.2; x += 0.5) {
      const xb = Math.min(x1 - 0.2, x + 0.5);
      seg('rope', x, cableY(x), xb, cableY(xb), cz + dz, 0.045);
      seg('rope', x, deck(x) + 0.85, xb, deck(xb) + 0.85, cz + dz, 0.03);
    }
    for (let x = x0 + 0.62; x < x1 - 0.4; x += 0.84) P.block('rope', x - 0.015, cz + dz - 0.015, x + 0.015, cz + dz + 0.015, deck(x), cableY(x));
  }
}

/** Steg auf Pfählen. variant 1 = Prüfungssteg mit Seilgeländer, 2 = schmale Planken im Lauf */
function pier(P: Parts, s: Structure): void {
  const x0 = s.x, z0 = s.y, x1 = s.x + s.w, z1 = s.y + s.h, top = s.z ?? 0.3, low = s.z2 ?? -3;
  const along = s.w >= s.h;
  const pad = s.variant === 2 ? 0.08 : 0.15;
  const X0 = along ? x0 : x0 + pad, X1 = along ? x1 : x1 - pad, Z0 = along ? z0 + pad : z0, Z1 = along ? z1 - pad : z1;
  P.block('woodDark', X0, Z0, X1, Z1, top - 0.22, top - 0.1);
  // Bretter quer zur Laufrichtung
  const n = Math.round(((along ? X1 - X0 : Z1 - Z0)) / 0.34);
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n;
    const mat = k % 5 === 2 ? 'wood' : 'plank';
    if (along) P.box(mat, X0 + (X1 - X0) * t, top - 0.05, (Z0 + Z1) / 2, (X1 - X0) / n - 0.03, 0.09, Z1 - Z0);
    else P.box(mat, (X0 + X1) / 2, top - 0.05, Z0 + (Z1 - Z0) * t, X1 - X0, 0.09, (Z1 - Z0) / n - 0.03);
  }
  // Pfähle an den Rändern
  const step = s.variant === 2 ? 1.6 : 2;
  const posts: [number, number][] = [];
  if (along) for (let x = X0 + 0.2; x <= X1; x += step) posts.push([x, Z0 + 0.05], [x, Z1 - 0.05]);
  else for (let z = Z0 + 0.2; z <= Z1; z += step) posts.push([X0 + 0.05, z], [X1 - 0.05, z]);
  for (const [x, z] of posts) P.cyl('woodDark', x, low, z, 0.1, 0.1, top - low + (s.variant === 1 ? 0.9 : 0.25), 6);
  if (s.variant === 1) {
    for (const zz of along ? [Z0 + 0.05, Z1 - 0.05] : []) P.block('rope', X0, zz - 0.02, X1, zz + 0.02, top + 0.75, top + 0.79);
    for (const xx of along ? [] : [X0 + 0.05, X1 - 0.05]) P.block('rope', xx - 0.02, Z0, xx + 0.02, Z1, top + 0.75, top + 0.79);
  }
}

/** Tor aus zwei Pfosten und einem Querbalken mit blauem Tuch der Gilde und Schild. */
function trialGate(P: Parts, s: Structure): void {
  const base = s.z ?? 0;
  const across = s.face === 2 || s.face === 6;
  const a = across ? [s.x + 0.5, s.y + 0.1] : [s.x + 0.1, s.y + 0.5];
  const b = across ? [s.x + 0.5, s.y + s.h - 0.1] : [s.x + s.w - 0.1, s.y + 0.5];
  for (const [x, z] of [a, b]) {
    P.block('timber', x - 0.12, z - 0.12, x + 0.12, z + 0.12, base - 0.4, base + 2.6);
    P.add('gold', new THREE.SphereGeometry(0.1, 6, 4), x, base + 2.68, z);
  }
  const [ax, az] = a, [bx, bz] = b;
  P.block('timber', Math.min(ax, bx) - 0.2, Math.min(az, bz) - 0.12, Math.max(ax, bx) + 0.2, Math.max(az, bz) + 0.12, base + 2.25, base + 2.45);
  // Tuch
  const n = 7;
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n;
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    P.box(k % 2 ? 'cloth1' : 'clothLight', x, base + 2.0, z, across ? 0.06 : (bx - ax) / n, 0.45 - Math.sin(t * Math.PI) * 0.12, across ? (bz - az) / n : 0.06);
  }
  if (s.label) label(P, s.label, (ax + bx) / 2, base + 2.6, (az + bz) / 2 + (across ? 0 : 0.15), across ? Math.PI / 2 : 0);
}

/** Treppe hinunter: Stufen von der oberen Kante (Höhe z) zur unteren (z2); face 6 = nach Osten */
function steps(P: Parts, s: Structure): void {
  const top = s.z ?? 1.8, low = s.z2 ?? 0.3;
  const n = Math.max(4, Math.round(s.w * 2.4));
  for (let k = 0; k < n; k++) {
    const h = top - ((top - low) * (k + 0.5)) / n;
    const xa = s.x + (s.w * k) / n, xb = s.x + (s.w * (k + 1)) / n;
    P.block(k % 2 ? 'stone' : 'stoneLight', xa, s.y, xb, s.y + s.h, low - 0.6, h);
  }
  // Wangen: schräge Brüstung entlang der Stufen
  const len = Math.hypot(s.w, top - low), tilt = Math.atan2(top - low, s.w);
  for (const z of [s.y - 0.15, s.y + s.h + 0.15]) {
    P.box('stone', s.x + s.w / 2, (top + low) / 2 + 0.2, z, len, 0.7, 0.3, 0, 0, -tilt);
    P.box('stoneLight', s.x + s.w / 2, (top + low) / 2 + 0.58, z, len + 0.1, 0.08, 0.38, 0, 0, -tilt);
  }
}

/** Dreiseitiges Prisma (Satteldach) über [x0,x1] × [z0,z1], First entlang x */
function gable(x0: number, z0: number, x1: number, z1: number, y: number, h: number): THREE.BufferGeometry {
  const zm = (z0 + z1) / 2;
  const v = [
    // Süd- und Nordfläche
    x0, y, z1, x1, y, z1, x1, y + h, zm, x0, y, z1, x1, y + h, zm, x0, y + h, zm,
    x1, y, z0, x0, y, z0, x0, y + h, zm, x1, y, z0, x0, y + h, zm, x1, y + h, zm,
    // Giebel
    x0, y, z0, x0, y, z1, x0, y + h, zm, x1, y, z1, x1, y, z0, x1, y + h, zm,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Die Gilde der Klingen: lange Halle aus hellem Stein mit Strebepfeilern, hohen Fenstern und einem
 * Schieferdach, vorn ein großes Portal mit blauen Bannern, an der Nordostecke der Turm mit Zinnen
 * und spitzem Helm. Halle und Turm werden durchscheinend, wenn die Figur nördlich davon steht.
 */
function guild(P0: Parts, s: Structure, base: number): void {
  const P = new Parts();
  const x0 = s.x, z0 = s.y, x1 = s.x + s.w, z1 = s.y + s.h, cx = (x0 + x1) / 2;
  const WH = 4.2;
  P.block('stoneDark', x0 - 0.2, z0 - 0.2, x1 + 0.2, z1 + 0.2, base - 0.5, base + 0.35);
  P.block('stoneLight', x0, z0, x1, z1, base + 0.35, base + WH);
  P.block('stone', x0 - 0.08, z0 - 0.08, x1 + 0.08, z1 + 0.08, base + WH - 0.25, base + WH);
  // Strebepfeiler und hohe Fenster an der Südseite
  for (let x = x0 + 0.5; x <= x1 - 0.4; x += 2.4) P.block('stone', x - 0.25, z1, x + 0.25, z1 + 0.45, base + 0.35, base + WH - 0.3);
  for (let x = x0 + 1.7; x < x1 - 1; x += 2.4) {
    if (Math.abs(x - cx) < 2) continue;
    P.box('glass', x, base + 2.4, z1 + 0.02, 0.6, 1.9, 0.06);
    P.add('glass', new THREE.CylinderGeometry(0.3, 0.3, 0.06, 10, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), x, base + 3.35, z1 + 0.02);
  }
  // Satteldach aus Schiefer, First Ost–West
  P.add('slate', gable(x0 - 0.35, z0 - 0.35, x1 + 0.35, z1 + 0.35, base + WH, 3.2), 0, 0, 0);
  P.block('slateDark', x0 - 0.35, (z0 + z1) / 2 - 0.1, x1 + 0.35, (z0 + z1) / 2 + 0.1, base + WH + 3.1, base + WH + 3.3);
  // Portal: Vorbau mit Giebel, Tür aus dunklem Holz mit Eisenbändern, Stufen davor
  P.block('stoneLight', cx - 2, z1, cx + 2, z1 + 0.8, base + 0.35, base + 3.4);
  P.add('slate', gable(cx - 2.2, z1 - 0.2, cx + 2.2, z1 + 1, base + 3.4, 1.0).rotateY(0), 0, 0, 0);
  P.box('hole', cx, base + 1.35, z1 + 0.81, 1.5, 2.0, 0.04);
  P.box('door', cx, base + 1.25, z1 + 0.84, 1.3, 1.8, 0.05);
  for (const y of [0.75, 1.65]) P.box('iron', cx, base + y, z1 + 0.88, 1.32, 0.07, 0.03);
  P.add('stoneLight', new THREE.CylinderGeometry(0.8, 0.8, 0.3, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), cx, base + 2.35, z1 + 0.82);
  for (let k = 0; k < 3; k++) P.block('stone', cx - 1.4 + k * 0.1, z1 + 0.8 + k * 0.25, cx + 1.4 - k * 0.1, z1 + 1.05 + k * 0.25, base, base + 0.35 - k * 0.12);
  // Banner rechts und links des Portals: blau, goldener Saum, zwei gekreuzte Klingen
  for (const dx of [-2.6, 2.6]) {
    const bx = cx + dx;
    P.box('cloth1', bx, base + 2.5, z1 + 0.06, 0.9, 2.2, 0.05);
    P.box('gold', bx, base + 3.62, z1 + 0.07, 1.0, 0.08, 0.05);
    P.add('cloth1', new THREE.ConeGeometry(0.45, 0.35, 3).rotateZ(Math.PI).scale(1, 1, 0.1), bx, base + 1.25, z1 + 0.06);
    for (const r of [0.6, -0.6]) P.box('blade', bx, base + 2.6, z1 + 0.1, 0.07, 1.1, 0.02, 0, 0, r);
    P.box('gold', bx, base + 2.6, z1 + 0.11, 0.2, 0.2, 0.02);
  }
  // Turm (Mitte an der Nordostecke der Halle): quadratisch, Zinnen, spitzer Helm, Fahne
  const tx = s.x + s.w - 3.5, tz = s.y - 0.5, tw = 4.2, TH = 10.5;
  P.block('stone', tx - tw / 2, tz - tw / 2, tx + tw / 2, tz + tw / 2, base - 0.5, base + TH);
  P.block('stoneLight', tx - tw / 2 - 0.15, tz - tw / 2 - 0.15, tx + tw / 2 + 0.15, tz + tw / 2 + 0.15, base + TH, base + TH + 0.25);
  for (let k = 0; k < 4; k++) {
    for (let j = 0; j < 4; j++) {
      const t = -tw / 2 + 0.3 + j * ((tw - 0.6) / 3);
      const [mx, mz] = k === 0 ? [tx + t, tz + tw / 2] : k === 1 ? [tx + t, tz - tw / 2] : k === 2 ? [tx - tw / 2, tz + t] : [tx + tw / 2, tz + t];
      P.box('stoneLight', mx, base + TH + 0.5, mz, 0.5, 0.5, 0.5);
    }
  }
  for (const y of [3.2, 6.2, 8.8]) {
    P.box('hole', tx, base + y, tz + tw / 2 + 0.01, 0.35, 0.9, 0.04);
    P.box('hole', tx - tw / 2 - 0.01, base + y, tz, 0.04, 0.9, 0.35);
  }
  P.add('slate', new THREE.ConeGeometry(tw * 0.62, 4.2, 4), tx, base + TH + 2.35, tz, Math.PI / 4);
  P.cyl('iron', tx, base + TH + 4.4, tz, 0.05, 0.05, 1.6, 5);
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1.6, -0.3, 0, 0, -0.7, 0], 3));
  P.add('cloth1', cloth, tx + 0.05, base + TH + 5.95, tz);
  P.add('cloth1', cloth.clone().rotateY(Math.PI), tx + 0.05, base + TH + 5.95, tz);
  // Uhr bzw. Wappenscheibe am Turm
  P.add('gold', new THREE.CylinderGeometry(0.55, 0.55, 0.06, 14).rotateX(Math.PI / 2), tx, base + TH - 1.2, tz + tw / 2 + 0.04);
  P.add('cloth1', new THREE.CylinderGeometry(0.45, 0.45, 0.06, 14).rotateX(Math.PI / 2), tx, base + TH - 1.2, tz + tw / 2 + 0.07);
  const g = P.finish(true);
  g.userData.fade = { x0: x0 - 0.5, y0: z0 - 4.5, x1: x1 + 0.5, y1: z0 + 1 };
  g.userData.fadeTo = 0.3;
  P0.extra.push(g);
  if (s.label) label(P0, s.label, cx, base + 3.85, z1 + 1.02);
}

/** Gestell mit Übungsschwertern und Schilden */
function weaponRack(P: Parts, s: Structure, base: number): void {
  const x0 = s.x + 0.1, x1 = s.x + s.w - 0.1, z = s.y + 0.5;
  for (const x of [x0, x1]) P.block('woodDark', x - 0.06, z - 0.06, x + 0.06, z + 0.06, base, base + 1.3);
  P.block('wood', x0, z - 0.05, x1, z + 0.05, base + 1.15, base + 1.25);
  P.block('wood', x0, z - 0.05, x1, z + 0.05, base + 0.3, base + 0.38);
  for (let x = x0 + 0.25; x < x1 - 0.1; x += 0.32) {
    P.box('blade', x, base + 0.85, z + 0.08, 0.06, 0.9, 0.02, 0, 0.12);
    P.box('woodDark', x, base + 0.35, z + 0.04, 0.2, 0.05, 0.04);
  }
}

/** Kisten, Säcke und Fässer am Kai */
function crates(P: Parts, s: Structure, base: number): void {
  const seed = s.x * 7 + s.y * 13;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const r = Math.abs(Math.sin(seed + x * 3.1 + y * 5.7));
    const cx = s.x + x + 0.5, cz = s.y + y + 0.5;
    if (r < 0.35) {
      P.cyl('wood', cx, base, cz, 0.32, 0.32, 0.85, 10);
      P.cyl('iron', cx, base + 0.18, cz, 0.335, 0.335, 0.06, 10);
      P.cyl('iron', cx, base + 0.65, cz, 0.335, 0.335, 0.06, 10);
    } else {
      P.box('wood', cx - 0.08, base + 0.33, cz, 0.66, 0.66, 0.66, r);
      P.box('woodDark', cx - 0.08, base + 0.33, cz, 0.68, 0.08, 0.68, r);
      if (r > 0.65) P.box('plank', cx + 0.1, base + 0.9, cz + 0.05, 0.48, 0.48, 0.48, r * 2);
      else P.add('rope', lumpy(0.22, r, 1.2, 0.8, 1), cx + 0.3, base + 0.18, cz + 0.25);
    }
  }
}

/** Schiff am Steg, schaukelt im Wasser. face 6: Bug nach Osten. variant 1 = kleiner, ein Mast */
function ship(P0: Parts, s: Structure): void {
  const P = new Parts();
  const L = s.w, B = s.h, small = s.variant === 1;
  // Rumpf aus Scheiben, die zum Bug schmaler werden und am Heck etwas
  const n = 12;
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n;
    const wv = t > 0.7 ? Math.sqrt(Math.max(0.02, (1 - t) / 0.3)) : t < 0.12 ? 0.8 + t * 1.6 : 1;
    const w = B * wv;
    const x = -L / 2 + L * t;
    const up = t > 0.85 ? (t - 0.85) * 3 : t < 0.15 ? (0.15 - t) * 3 : 0;
    P.box('woodDark', x, -0.25 + up / 2, 0, L / n + 0.02, 1.3 + up, w);
    P.box('cloth0', x, 0.25 + up, 0, L / n + 0.03, 0.14, w + 0.03);
    P.box('plank', x, 0.42 + up, 0, L / n + 0.02, 0.04, w - 0.2);
  }
  // Heckaufbau mit Fenstern, Masten, Segel, Bugspriet
  P.box('wood', -L / 2 + 1.2, 0.95, 0, 1.6, 0.9, B * 0.8);
  P.box('glass', -L / 2 + 0.38, 1.0, 0, 0.04, 0.3, B * 0.5);
  const masts = small ? [0.05] : [-0.1, 0.22];
  for (const [i, m] of masts.entries()) {
    const mx = L * m, H = small ? 5 : i ? 5.2 : 6.4;
    P.cyl('woodDark', mx, 0.4, 0, 0.11, 0.08, H, 7);
    P.box('woodDark', mx, 0.4 + H * 0.78, 0, 0.1, 0.1, B * 1.15);
    const sail = new THREE.BoxGeometry(0.1, H * 0.55, B * 1.05);
    const p = sail.getAttribute('position') as THREE.BufferAttribute;
    for (let v = 0; v < p.count; v++) p.setX(v, p.getX(v) + Math.cos((p.getZ(v) / (B * 0.52)) * 1.2) * 0.35);
    sail.computeVertexNormals();
    P.add('clothLight', sail, mx + 0.1, 0.4 + H * 0.48, 0);
  }
  P.cyl('woodDark', L / 2 + 0.6, 0.6, 0, 0.06, 0.05, 2.2, 6);
  // Takelage vom Bug zum ersten Mast
  P.box('rope', L / 4 + 0.6, 2.8, 0, L / 2 + 1.5, 0.03, 0.03, 0, 0, -0.62);
  const g = P.finish();
  const cx = s.x + L / 2, cz = s.y + B / 2, ry = s.face === 2 ? Math.PI : s.face === 0 ? -Math.PI / 2 : s.face === 4 ? Math.PI / 2 : 0;
  g.rotation.y = ry;
  const root = new THREE.Group();
  root.add(g);
  const sea = s.z ?? -1.2;
  root.position.set(cx, sea, cz);
  const ph = s.x * 0.7;
  root.userData.tick = (time: number): void => {
    root.position.y = sea + Math.sin(time * 0.0011 + ph) * 0.06;
    root.rotation.x = Math.sin(time * 0.0009 + ph) * 0.03;
    root.rotation.z = Math.sin(time * 0.0007 + ph * 2) * 0.015;
  };
  P0.extra.push(root);
}

function boat(P0: Parts, s: Structure): void {
  const P = new Parts();
  const L = s.w, B = s.h;
  for (let k = 0; k < 6; k++) {
    const t = (k + 0.5) / 6;
    const w = B * (t > 0.6 ? Math.sqrt((1 - t) / 0.4) * 0.9 + 0.1 : 1);
    P.box('wood', -L / 2 + L * t, 0.05, 0, L / 6 + 0.02, 0.45, w);
    P.box('plank', -L / 2 + L * t, 0.22, 0, L / 6 + 0.02, 0.06, Math.max(0.05, w - 0.16));
  }
  P.box('woodDark', 0, 0.3, 0, 0.18, 0.06, B * 0.9);
  P.box('woodDark', 0.1, 0.36, B * 0.55, 1.6, 0.05, 0.08, 0, 0, 0.2);
  const g = P.finish();
  g.rotation.y = s.face === 2 ? Math.PI : 0;
  const root = new THREE.Group();
  root.add(g);
  const sea = s.z ?? -1.2;
  root.position.set(s.x + L / 2, sea, s.y + B / 2);
  const ph = s.y * 0.9;
  root.userData.tick = (time: number): void => {
    root.position.y = sea + Math.sin(time * 0.0014 + ph) * 0.05;
    root.rotation.z = Math.sin(time * 0.0012 + ph) * 0.05;
  };
  P0.extra.push(root);
}

/** Windmühle: runder Steinturm, Reetdach, vier Flügel, die sich drehen (zur Kamera hin) */
function windmill(P0: Parts, s: Structure, base: number): void {
  const P = P0, x = s.x, z = s.y, r = s.w / 2, H = 4.6;
  P.cyl('plaster0', x, base - 0.3, z, r, r * 0.78, H + 0.3, 12);
  P.cyl('stoneDark', x, base - 0.3, z, r + 0.05, r + 0.02, 0.7, 12);
  P.add('thatch', new THREE.ConeGeometry(r * 0.95, 1.8, 12), x, base + H + 0.85, z);
  P.box('door', x, base + 0.6, z + r * 0.97, 0.6, 1.1, 0.1);
  P.box('glass', x, base + 2.4, z + r * 0.86, 0.35, 0.45, 0.06);
  P.box('timber', x, base + H - 0.2, z + r * 0.85, 0.22, 0.22, 0.7);
  const rotor = new THREE.Group();
  const R = new Parts();
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    const arm = new THREE.Group();
    const A = new Parts();
    A.box('timber', 0, 1.8, 0, 0.12, 3.6, 0.08);
    for (let j = 0; j < 6; j++) A.box(j % 2 ? 'clothLight' : 'plaster1', 0.32, 1.0 + j * 0.45, 0, 0.5, 0.4, 0.03);
    arm.add(A.finish());
    arm.rotation.z = a;
    rotor.add(arm);
  }
  R.add('timber', new THREE.CylinderGeometry(0.2, 0.2, 0.3, 8).rotateX(Math.PI / 2), 0, 0, 0);
  rotor.add(R.finish());
  rotor.position.set(x, base + H - 0.2, z + r * 0.85 + 0.4);
  rotor.userData.tick = (time: number): void => {
    rotor.rotation.z = -time * 0.0006;
  };
  P0.extra.push(rotor);
  if (s.label) label(P0, s.label, x, base + 1.9, z + r + 0.05);
}

function planter(P: Parts, s: Structure, base: number): void {
  const x = s.x + 0.5, z = s.y + 0.5;
  P.box('stone', x, base + 0.25, z, 0.8, 0.5, 0.8);
  P.box('stoneLight', x, base + 0.52, z, 0.9, 0.06, 0.9);
  P.cyl('bark', x, base + 0.5, z, 0.07, 0.06, 1.0, 6);
  P.add('leaf', lumpy(0.55, s.x + s.y, 1, 0.85, 1), x, base + 1.7, z);
  P.add('leafDark', lumpy(0.4, s.x * 2, 1, 0.8, 1), x + 0.2, base + 1.45, z + 0.15);
}

function lantern(P: Parts, s: Structure, base: number): void {
  const x = s.x + 0.5, z = s.y + 0.5;
  P.cyl('iron', x, base, z, 0.07, 0.05, 2.3, 6);
  P.box('iron', x, base + 2.35, z, 0.36, 0.06, 0.36);
  P.box('iron', x, base + 2.72, z, 0.4, 0.05, 0.4);
  P.add('iron', new THREE.ConeGeometry(0.26, 0.2, 4), x, base + 2.85, z, Math.PI / 4);
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.26), new THREE.MeshBasicMaterial({ color: 0xffd98a }));
  glow.position.set(x, base + 2.54, z);
  P.extra.push(glow);
}

/** Podest der Gildenmeisterin mit Läufer bis zur Tür */
function dais(P: Parts, s: Structure): void {
  P.block('stone', s.x, s.y, s.x + s.w, s.y + s.h, 0, 0.22);
  P.block('stoneLight', s.x - 0.05, s.y + s.h - 0.1, s.x + s.w + 0.05, s.y + s.h + 0.05, 0, 0.24);
  const cx = s.x + s.w / 2;
  P.block('cloth1', cx - 0.75, s.y + 0.4, cx + 0.75, 13, 0.01, 0.03);
  P.block('gold', cx - 0.8, s.y + 0.4, cx - 0.72, 13, 0.012, 0.035);
  P.block('gold', cx + 0.72, s.y + 0.4, cx + 0.8, 13, 0.012, 0.035);
  // Lehnstuhl hinten
  P.box('woodDark', cx, 0.6, s.y + 0.4, 0.9, 0.75, 0.7);
  P.box('woodDark', cx, 1.35, s.y + 0.1, 0.9, 1.5, 0.12);
  P.box('cloth1', cx, 1.3, s.y + 0.17, 0.6, 1.1, 0.04);
}

function brazier(P: Parts, s: Structure): void {
  const x = s.x + 0.5, z = s.y + 0.5;
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    P.box('iron', x + Math.cos(a) * 0.18, 0.45, z + Math.sin(a) * 0.18, 0.05, 0.95, 0.05, -a, 0, 0.2);
  }
  P.add('iron', new THREE.CylinderGeometry(0.4, 0.22, 0.28, 10, 1, true), x, 0.98, z);
  const glow = new THREE.Mesh(lumpy(0.28, s.x, 1, 0.5, 1), new THREE.MeshBasicMaterial({ color: 0xff9a40 }));
  glow.position.set(x, 1.05, z);
  P.extra.push(glow);
  const fl = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 5), new THREE.MeshBasicMaterial({ color: 0xffd060 }));
  fl.position.set(x, 1.35, z);
  fl.userData.tick = (t: number): void => {
    fl.scale.y = 0.85 + Math.sin(t * 0.013 + s.x) * 0.15 + Math.sin(t * 0.031) * 0.08;
  };
  P.extra.push(fl);
}

function banner(P: Parts, s: Structure): void {
  const x = s.x + 0.5, z = s.y + 0.12;
  P.box('woodDark', x, 2.45, z, 1.2, 0.08, 0.08);
  P.box('cloth1', x, 1.65, z + 0.02, 1.0, 1.6, 0.04);
  P.box('gold', x, 0.9, z + 0.02, 1.0, 0.08, 0.05);
  for (const r of [0.6, -0.6]) P.box('blade', x, 1.7, z + 0.06, 0.07, 1.0, 0.02, 0, 0, r);
  P.box('gold', x, 1.7, z + 0.07, 0.2, 0.2, 0.02);
}

/** Felsinsel im Lauf: ein Sockel mit Brocken ringsum */
function rocks(P: Parts, s: Structure): void {
  const top = s.z ?? 0.4, low = s.z2 ?? -3;
  P.block('rockDark', s.x + 0.3, s.y + 0.3, s.x + s.w - 0.3, s.y + s.h - 0.3, low, top - 0.15);
  const per = 2 * (s.w + s.h);
  for (let k = 0; k < per; k += 0.8) {
    let x: number, z: number;
    if (k < s.w) { x = s.x + k; z = s.y; } else if (k < s.w + s.h) { x = s.x + s.w; z = s.y + k - s.w; } else if (k < 2 * s.w + s.h) { x = s.x + s.w - (k - s.w - s.h); z = s.y + s.h; } else { x = s.x; z = s.y + s.h - (k - 2 * s.w - s.h); }
    const sd = Math.sin(k * 7.7 + s.x);
    P.add(sd > 0 ? 'rock' : 'rockLight', lumpy(0.55 + Math.abs(sd) * 0.3, k, 1.2, 1.4, 1.1), x, top - 0.6 - Math.abs(sd) * 0.4, z);
  }
}

/** Wegstein: großer Steinmann mit blauem Band (Wiedereinstieg im Lauf) */
function cairn(P: Parts, s: Structure): void {
  const x = s.x + 0.5, z = s.y + 0.5, b = s.z ?? 0;
  let y = b;
  for (let k = 0; k < 5; k++) {
    const r = 0.36 - k * 0.055;
    P.add(k % 2 ? 'stoneLight' : 'stone', lumpy(r, k + s.x, 1.2, 0.6, 1.1), x, y + r * 0.5, z);
    y += r * 1.05;
  }
  P.box('cloth1', x + 0.15, b + 0.6, z + 0.2, 0.05, 0.5, 0.18, 0.4, 0, 0.3);
}

/**
 * Brecher: eine Wasserwalze, die von Norden über die Bahn rollt und genau dann über den Planken
 * bricht, wenn der Server spült. Takt und Versatz kommen aus BREAKERS (gleiche Rechnung).
 */
function breaker(P: Parts, s: Structure): void {
  const b = BREAKERS[s.variant ?? 0];
  if (!b) return;
  const w = s.w;
  const mat = new THREE.MeshLambertMaterial({ color: 0x5aa6bd, transparent: true, opacity: 0.82, flatShading: true });
  const foam = new THREE.MeshLambertMaterial({ color: 0xf4fbfc, transparent: true, opacity: 0.92, flatShading: true });
  const g = new THREE.Group();
  // Wasserberg: ein halber, nach vorn (Süden) geneigter Zylinder; oben eine schäumende Lippe
  const hump = new THREE.CylinderGeometry(1.1, 1.1, w + 1.2, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-0.35);
  const p = hump.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.sin(p.getX(i) * 2.1) * 0.08);
  hump.computeVertexNormals();
  const body = new THREE.Mesh(hump, mat);
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, w + 1.0, 7).rotateZ(Math.PI / 2), foam);
  lip.position.set(0, 0.95, 0.5);
  g.add(body, lip);
  const sprays: THREE.Mesh[] = [];
  for (let k = 0; k < 10; k++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14 + (k % 3) * 0.05, 0), foam);
    m.position.set(-w / 2 - 0.3 + (k + 0.5) * ((w + 0.6) / 10), 0.7, 0.5 + (k % 2) * 0.2);
    sprays.push(m);
    g.add(m);
  }
  const cx = s.x + w / 2, startZ = s.y, hitZ = b.y, endZ = Math.min(s.y + s.h, b.y + 6);
  const sea = -1.2;
  g.position.set(cx, sea, startZ);
  g.visible = false;
  // Gischt, die beim Brechen über die Planken schwappt (hier wird man fortgespült)
  const washMat = new THREE.MeshBasicMaterial({ color: 0xf2fbfd, transparent: true, opacity: 0, depthWrite: false });
  const wash = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.4, 3.2, 6, 2).rotateX(-Math.PI / 2), washMat);
  const wp = wash.geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < wp.count; i++) wp.setY(i, Math.sin(wp.getX(i) * 3.1 + wp.getZ(i) * 2.3) * 0.05);
  wash.position.set(cx, 0.62, hitZ + 0.5);
  wash.renderOrder = 2;
  P.extra.push(wash);
  g.userData.tick = (): void => {
    const ph = breakerPhase(b, clock());
    // ph: Zeit seit dem letzten Brechen; davor die Warnzeit
    const until = b.period - ph;
    let z: number, h: number, vis = true, burst = 0;
    if (until <= BREAKER_WARN) {
      const t = 1 - until / BREAKER_WARN;
      z = startZ + (hitZ - startZ) * t;
      h = 0.2 + t * 1.6;
    } else if (ph < 900) {
      const t = ph / 900;
      z = hitZ + (endZ - hitZ) * t;
      h = 1.8 - t * 1.6;
      burst = 1 - t;
    } else {
      vis = false;
      z = startZ;
      h = 0;
    }
    g.visible = vis;
    // Schaum auf den Planken: kurz vor dem Brechen ein Hauch, dann kräftig, dann verläuft er
    washMat.opacity = until <= 300 ? (1 - until / 300) * 0.35 : ph < 700 ? 0.85 * (1 - ph / 700) : 0;
    wash.visible = washMat.opacity > 0.01;
    g.position.set(cx, sea - 0.55 + h * 0.5, z);
    g.scale.set(1, 0.3 + h * 0.6, 0.8 + h * 0.25);
    for (const [k, m] of sprays.entries()) {
      m.position.y = 0.7 + burst * (0.6 + ((k * 37) % 5) * 0.22);
      m.position.z = 0.5 + (k % 2) * 0.2 + burst * 0.8;
      m.scale.setScalar(0.5 + burst * 1.2);
      m.visible = burst > 0 || k % 3 === 0;
    }
  };
  P.extra.push(g);
}

export const HARBOR_BUILDERS: Partial<Record<Structure['kind'], (P: Parts, s: Structure, base: number, heightAt: Height) => void>> = {
  quay,
  hangbridge: hangBridge,
  pier,
  trialgate: trialGate,
  steps,
  guild,
  weaponrack: weaponRack,
  crates,
  ship,
  boat,
  windmill,
  planter,
  lantern,
  dais,
  brazier,
  banner,
  rocks,
  cairn,
  breaker,
};
