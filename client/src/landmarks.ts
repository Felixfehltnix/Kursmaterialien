// Wahrzeichen draußen: die Uralte Knorreiche, Holzstapel, Wegweiser, Höhleneingänge, der
// Lastenaufzug am Adlerstieg und die Seilbahn nach Brandungswacht. Wie die Stadtbauten aus
// einfachen, flach schattierten Formen, nach Farbe gebündelt.

import * as THREE from 'three';
import type { Structure } from '../../shared/src/index.js';
import { Parts, woodSign } from './parts.js';

type Height = (x: number, y: number) => number;
type Builder = (P: Parts, s: Structure, base: number, heightAt: Height) => void;

/** Unregelmäßige Kugel für Kronen und Felsen (Ecken leicht verschoben, deterministisch) */
function lumpy(r: number, detail: number, seed: number, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const k = 1 + Math.sin(p.getX(i) * 7.1 + seed) * Math.cos(p.getZ(i) * 6.3 - seed) * 0.12;
    p.setXYZ(i, p.getX(i) * k * sx, p.getY(i) * k * sy, p.getZ(i) * k * sz);
  }
  return g;
}

/**
 * Die Uralte Knorreiche: ein riesiger, hohler Baum mit Wurzeln wie Mauern und einer Krone so breit
 * wie die ganze Lichtung. (x, y) ist die Mitte des Stamms, w der Durchmesser am Boden.
 */
function bigTree(P: Parts, s: Structure, base: number): void {
  const x = s.x, z = s.y, r = s.w / 2;
  // Stamm: zwei ineinander gedrehte Zylinder, unten breit ausgestellt
  P.cyl('bark', x, base - 0.2, z, r, r * 0.62, 3.2, 18);
  P.cyl('barkDark', x + 0.1, base + 2.6, z - 0.05, r * 0.66, r * 0.48, 1.6, 16);
  // Rindenwülste längs am Stamm
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + 0.2;
    P.add(k % 2 ? 'barkDark' : 'bark', new THREE.CylinderGeometry(0.1, 0.16, 3, 6), x + Math.cos(a) * r * 0.82, base + 1.2, z + Math.sin(a) * r * 0.82, 0, Math.sin(a) * 0.1, -Math.cos(a) * 0.1);
  }
  // Wurzeln: dicke, spitz zulaufende Stränge, die schräg im Boden verschwinden
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.4;
    const len = 1.1 + (k % 3) * 0.3;
    const g = new THREE.CylinderGeometry(0.08, 0.34, len, 10).translate(0, len / 2, 0);
    // vom Stamm aus nach außen kippen und etwas absenken
    g.rotateZ(-1.15).rotateY(-a);
    P.add('bark', g, x + Math.cos(a) * r * 0.75, base + 0.35, z + Math.sin(a) * r * 0.75);
  }
  // Äste und Krone: mehrere breite Laubballen, einige schon golden. Die Krone wird durchscheinend,
  // wenn die eigene Figur dahinter (nördlich) oder darunter steht.
  const C = new Parts();
  const crowns: [number, number, number, number, string][] = [
    [0, 5.8, 0, 2.2, 'oakLeaf'],
    [1.9, 5.2, 0.5, 1.5, 'oakLeafDark'],
    [-2.0, 5.3, -0.3, 1.6, 'oakLeaf'],
    [0.5, 5.3, 1.6, 1.3, 'oakGold'],
    [-0.7, 5.5, -1.7, 1.4, 'oakLeafDark'],
    [1.2, 6.5, -0.9, 1.2, 'oakLeaf'],
    [-1.1, 6.6, 0.9, 1.1, 'oakGold'],
  ];
  for (const [i, [dx, dy, dz, cr, mat]] of crowns.entries()) {
    C.add(mat, lumpy(cr, 1, i * 1.7, 1.2, 0.7, 1.1), x + dx, base + dy, z + dz);
    // Ast vom Stamm zum Laubballen
    if (i) {
      const len = Math.hypot(dx, dz);
      C.box('bark', x + dx * 0.45, base + 3.9, z + dz * 0.45, len * 0.9, 0.28, 0.28, -Math.atan2(dz, dx), 0, 0.35);
    }
  }
  const crown = C.finish(true);
  crown.userData.fade = { x0: x - 4.5, y0: z - 7.5, x1: x + 4.5, y1: z + 1.5 };
  crown.userData.fadeTo = 0.15;
  P.extra.push(crown);
}

/** Holzstapel: Stämme in drei Lagen, helle Schnittflächen vorn. (x, y, w, h) wie ein Haus. */
function woodPile(P: Parts, s: Structure, base: number): void {
  const along = s.w >= s.h;
  const len = (along ? s.w : s.h) - 0.2, cx = s.x + s.w / 2, cz = s.y + s.h / 2;
  const rows = [4, 3, 2];
  let y = base + 0.18;
  for (const [row, n] of rows.entries()) {
    for (let k = 0; k < n; k++) {
      const off = (k - (n - 1) / 2) * 0.36;
      const geo = new THREE.CylinderGeometry(0.18, 0.18, len, 7);
      if (along) {
        P.add('log', geo, cx, y, cz + off, 0, 0, Math.PI / 2);
        P.add('logEnd', new THREE.CircleGeometry(0.17, 7), cx + len / 2 + 0.005, y, cz + off, Math.PI / 2);
        P.add('logEnd', new THREE.CircleGeometry(0.17, 7), cx - len / 2 - 0.005, y, cz + off, -Math.PI / 2);
      } else {
        P.add('log', geo, cx + off, y, cz, 0, Math.PI / 2);
        P.add('logEnd', new THREE.CircleGeometry(0.17, 7), cx + off, y, cz + len / 2 + 0.005);
        P.add('logEnd', new THREE.CircleGeometry(0.17, 7), cx + off, y, cz - len / 2 - 0.005, Math.PI);
      }
    }
    y += 0.31;
    if (row === 0) {
      // Pflöcke halten den Stapel
      for (const sgn of [-1, 1]) {
        if (along) P.box('woodDark', cx + sgn * (len / 2 - 0.3), base + 0.45, cz + 0.85, 0.1, 0.9, 0.1);
        else P.box('woodDark', cx + 0.85, base + 0.45, cz + sgn * (len / 2 - 0.3), 0.1, 0.9, 0.1);
      }
    }
  }
}

/** Wegweiser: Pfosten mit einem Brett, das die Aufschrift trägt; `face` zeigt die Leserichtung. */
function signpost(P: Parts, s: Structure, base: number): void {
  const x = s.x + 0.5, z = s.y + 0.5;
  // Pfosten mit spitzer Kappe
  P.cyl('woodDark', x, base, z, 0.08, 0.07, 1.75, 8);
  P.add('woodDark', new THREE.ConeGeometry(0.1, 0.16, 8), x, base + 1.83, z);
  const { mesh, width } = woodSign(s.label ?? '', 0.5);
  // Schild als Wegweiser: hängt seitlich am Pfosten, mit Spitze in Laufrichtung
  const grp = new THREE.Group();
  mesh.position.set(width / 2 - 0.05, 0, 0.09);
  grp.add(mesh);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 3).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xc49b6a }));
  tip.position.set(width - 0.05 + 0.08, 0, 0.09);
  tip.scale.set(0.8, 1, 1);
  grp.add(tip);
  grp.position.set(x, base + 1.3, z);
  grp.rotation.y = ((s.face ?? 0) / 8) * Math.PI * 2;
  P.extra.push(grp);
}

/**
 * Höhleneingang in einer Felswand: grober Torbogen aus Felsbrocken mit dunklem Inneren. `face`
 * zeigt die Öffnung; variant 1 = mit Brettern vernagelt (gesperrt).
 */
function cave(P: Parts, s: Structure, base: number): void {
  const cx = s.x + s.w / 2, cz = s.y + s.h / 2;
  const ry = ((s.face ?? 0) / 8) * Math.PI * 2;
  const rot = (dx: number, dz: number): [number, number] => [cx + dx * Math.cos(ry) + dz * Math.sin(ry), cz - dx * Math.sin(ry) + dz * Math.cos(ry)];
  const w = s.w;
  // dunkles Inneres
  {
    const [x, z] = rot(0, 0.2);
    P.box('hole', x, base + 0.9, z, w * 0.62, 1.8, 0.5, ry);
  }
  // Felsen links, rechts und oben
  for (const [dx, dy, r, mat] of [[-w * 0.48, 0.8, 0.95, 'rock'], [w * 0.48, 0.7, 0.9, 'rockDark'], [-w * 0.3, 2.0, 0.8, 'rockDark'], [w * 0.28, 2.05, 0.85, 'rock'], [0, 2.3, 0.75, 'rockLight'], [-w * 0.62, 0.3, 0.6, 'rockLight'], [w * 0.6, 0.35, 0.55, 'rock']] as const) {
    const [x, z] = rot(dx, -0.1);
    P.add(mat, lumpy(r, 0, dx * 3 + dy, 1, 0.9, 0.9), x, base + dy, z);
  }
  if (s.variant === 1) {
    // Bretter kreuz und quer vor der Öffnung
    for (const [dy, tilt] of [[0.45, 0.12], [0.95, -0.18], [1.45, 0.08]] as const) {
      const [x, z] = rot(0, 0.5);
      P.box('woodDark', x, base + dy, z, w * 0.75, 0.16, 0.06, ry, 0, tilt);
    }
    const [x, z] = rot(0, 0.55);
    P.box('wood', x, base + 0.95, z, 0.14, 1.6, 0.05, ry);
  }
}

/** Absperrung: zwei Böcke mit einem rot-weißen Balken quer über den Weg. */
function barrier(P: Parts, s: Structure, base: number): void {
  const along = s.w >= s.h;
  const len = along ? s.w : s.h, cx = s.x + s.w / 2, cz = s.y + s.h / 2;
  for (const sgn of [-1, 1]) {
    const x = along ? cx + sgn * (len / 2 - 0.2) : cx, z = along ? cz : cz + sgn * (len / 2 - 0.2);
    P.box('woodDark', x, base + 0.35, z - (along ? 0.15 : 0), 0.1, 0.7, 0.1, 0, along ? 0.3 : 0, along ? 0 : 0.3);
    P.box('woodDark', x, base + 0.35, z + (along ? 0.15 : 0), 0.1, 0.7, 0.1, 0, along ? -0.3 : 0, along ? 0 : -0.3);
  }
  const n = Math.max(3, Math.round(len / 0.4));
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n - 0.5;
    const mat = k % 2 ? 'clothLight' : 'cloth0';
    if (along) P.box(mat, cx + t * len, base + 0.72, cz, len / n, 0.14, 0.08);
    else P.box(mat, cx, base + 0.72, cz + t * len, 0.08, 0.14, len / n);
  }
}

/**
 * Lastenaufzug: hohes Holzgerüst an der Felswand mit Plattform, Seilen und einer Winde oben.
 * (x, y, w, h) ist die Grundfläche der Plattform unten; `z2` ist die Höhe der oberen Kante.
 */
function lift(P: Parts, s: Structure, base: number): void {
  const x0 = s.x, z0 = s.y, x1 = s.x + s.w, z1 = s.y + s.h;
  if (s.variant === 1) {
    liftTop(P, s, base);
    return;
  }
  const top = s.z2 ?? base + 4;
  // vier Pfosten bis über die Kante
  for (const [x, z] of [[x0 + 0.1, z0 + 0.1], [x1 - 0.1, z0 + 0.1], [x0 + 0.1, z1 - 0.1], [x1 - 0.1, z1 - 0.1]]) P.block('woodDark', x - 0.09, z - 0.09, x + 0.09, z + 0.09, base - 0.2, top + 1.2);
  // Querstreben alle 1,2 Einheiten
  for (let y = base + 1.2; y < top + 1; y += 1.2) {
    P.block('wood', x0, z0 + 0.02, x1, z0 + 0.12, y, y + 0.1);
    P.block('wood', x0, z1 - 0.12, x1, z1 - 0.02, y, y + 0.1);
  }
  // Plattform unten (Bretter) mit Geländer
  P.block('plank', x0 + 0.15, z0 + 0.15, x1 - 0.15, z1 - 0.15, base + 0.02, base + 0.14);
  P.block('woodDark', x0 + 0.15, z0 + 0.15, x0 + 0.22, z1 - 0.15, base + 0.14, base + 0.9);
  P.block('woodDark', x1 - 0.22, z0 + 0.15, x1 - 0.15, z1 - 0.15, base + 0.14, base + 0.9);
  // Seile von der Plattform zur Winde
  for (const x of [x0 + 0.5, x1 - 0.5]) P.block('rope', x - 0.025, (z0 + z1) / 2 - 0.025, x + 0.025, (z0 + z1) / 2 + 0.025, base + 0.9, top + 1.1);
  // Winde oben: Rolle auf einem Querbalken, Dach darüber
  P.block('woodDark', x0, z0, x1, z1, top + 1.1, top + 1.25);
  P.add('woodDark', new THREE.CylinderGeometry(0.28, 0.28, s.w - 0.4, 10), (x0 + x1) / 2, top + 1.5, (z0 + z1) / 2, 0, 0, Math.PI / 2);
  P.add('roofBrown', new THREE.ConeGeometry(Math.max(s.w, s.h) * 0.8, 0.8, 4), (x0 + x1) / 2, top + 2.3, (z0 + z1) / 2, Math.PI / 4);
}

/** Oberstation des Aufzugs an einer Kante (Westrand): Bretterboden, Winde mit Kurbel, Dach, Seil hinab. */
function liftTop(P: Parts, s: Structure, base: number): void {
  const x0 = s.x - 1, z0 = s.y, x1 = s.x + s.w, z1 = s.y + s.h, cz = (z0 + z1) / 2;
  P.block('plank', x0, z0, x1, z1, base - 0.05, base + 0.08);
  for (const [x, z] of [[x0 + 0.12, z0 + 0.12], [x1 - 0.12, z0 + 0.12], [x0 + 0.12, z1 - 0.12], [x1 - 0.12, z1 - 0.12]]) P.block('woodDark', x - 0.09, z - 0.09, x + 0.09, z + 0.09, base - 3, base + 2.2);
  P.block('woodDark', x0, z0, x1, z1, base + 2.2, base + 2.32);
  P.add('roofBrown', new THREE.ConeGeometry(Math.max(s.w + 1, s.h) * 0.78, 0.9, 4), (x0 + x1) / 2, base + 2.75, cz, Math.PI / 4);
  // Winde mit Kurbel
  P.add('woodDark', new THREE.CylinderGeometry(0.3, 0.3, s.h - 0.6, 10), x0 + 0.7, base + 1.6, cz, 0, Math.PI / 2);
  P.box('iron', x0 + 0.7, base + 1.6, z1 - 0.15, 0.08, 0.08, 0.5);
  P.box('iron', x0 + 0.7, base + 1.35, z1 + 0.08, 0.06, 0.5, 0.06);
  // Seile hinab über die Kante
  for (const z of [cz - 0.5, cz + 0.5]) P.block('rope', x0 + 0.65, z - 0.025, x0 + 0.75, z + 0.025, base - 6, base + 1.6);
  // Geländer an den Seiten
  P.block('wood', x0, z0, x1, z0 + 0.08, base + 0.8, base + 0.9);
  P.block('wood', x0, z1 - 0.08, x1, z1, base + 0.8, base + 0.9);
}

/** Bank aus zwei Klötzen und einem Brett */
function bench(P: Parts, s: Structure, base: number): void {
  const cx = s.x + s.w / 2, cz = s.y + s.h / 2;
  for (const dx of [-s.w / 2 + 0.25, s.w / 2 - 0.25]) P.box('woodDark', cx + dx, base + 0.2, cz, 0.22, 0.4, s.h * 0.8);
  P.box('plank', cx, base + 0.44, cz, s.w, 0.08, s.h);
}

/** Fahnenmast mit Wimpel (variant = Farbe 0–3) */
function flag(P: Parts, s: Structure, base: number): void {
  const x = s.x + 0.5, z = s.y + 0.5, h = s.w > 1 ? 5 : 3.2;
  P.cyl('woodDark', x, base, z, 0.07, 0.05, h, 6);
  P.add('gold', new THREE.SphereGeometry(0.09, 6, 4), x, base + h + 0.05, z);
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1.1, -0.22, 0, 0, -0.5, 0], 3));
  P.add(`cloth${s.variant ?? 0}`, cloth, x + 0.05, base + h - 0.08, z);
  P.add(`cloth${s.variant ?? 0}`, cloth.clone().rotateY(Math.PI), x + 0.05, base + h - 0.08, z);
}

/** Leuchtturm: runder, rot-weiß gestreifter Turm mit Laterne und Galerie */
function lighthouse(P: Parts, s: Structure, base: number): void {
  const x = s.x, z = s.y, r = s.w / 2, H = 6.5;
  P.cyl('stoneDark', x, base - 0.5, z, r * 1.25, r * 1.2, 0.9, 12);
  for (let k = 0; k < 5; k++) {
    const y0 = base + 0.4 + (k * (H - 0.4)) / 5, h = (H - 0.4) / 5;
    const rr = r * (1 - (k / 5) * 0.28);
    P.cyl(k % 2 ? 'cloth0' : 'clothLight', x, y0, z, rr, rr - (r * 0.28) / 5, h, 12);
  }
  P.cyl('stoneDark', x, base + H, z, r * 0.95, r * 0.95, 0.15, 12);
  P.add('iron', new THREE.TorusGeometry(r * 0.92, 0.04, 4, 16), x, base + H + 0.5, z, 0, Math.PI / 2);
  P.cyl('glass', x, base + H + 0.15, z, r * 0.55, r * 0.55, 0.9, 8);
  P.add('roofRed', new THREE.ConeGeometry(r * 0.7, 0.7, 8), x, base + H + 1.4, z);
  // Licht in der Laterne
  const light = new THREE.Mesh(new THREE.SphereGeometry(r * 0.3, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe9a8 }));
  light.position.set(x, base + H + 0.6, z);
  P.extra.push(light);
  // Tür
  P.box('door', x, base + 0.95, z + r * 0.98, 0.5, 0.9, 0.12);
}

/**
 * Seilbahnstation: offene Halle mit Bühne, großem Umlenkrad unter dem Dach und einer Gondel, die
 * bereitsteht. `face` zeigt, wohin das Seil hinausführt. variant 0 = Bergstation, 1 = Talstation.
 */
function cableStation(P: Parts, s: Structure, base: number): void {
  const x0 = s.x, z0 = s.y, x1 = s.x + s.w, z1 = s.y + s.h, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const H = 2.6;
  // Steinsockel und Bühne
  P.block('stoneDark', x0, z0, x1, z1, base - 0.6, base + 0.12);
  P.block('plank', x0 + 0.1, z0 + 0.1, x1 - 0.1, z1 - 0.1, base + 0.12, base + 0.2);
  // Pfosten
  for (const [x, z] of [[x0 + 0.2, z0 + 0.2], [x1 - 0.2, z0 + 0.2], [x0 + 0.2, z1 - 0.2], [x1 - 0.2, z1 - 0.2]]) P.block('timber', x - 0.12, z - 0.12, x + 0.12, z + 0.12, base + 0.2, base + H);
  // Flaches Walmdach mit rotem Belag; durchscheinend, wenn man in der Station steht
  const R = new Parts();
  R.block('timber', x0 - 0.1, z0 - 0.1, x1 + 0.1, z1 + 0.1, base + H, base + H + 0.15);
  R.add('roofRed', new THREE.ConeGeometry(Math.hypot(s.w, s.h) * 0.6, 0.8, 4).scale(s.w / Math.hypot(s.w, s.h) * 1.42, 1, s.h / Math.hypot(s.w, s.h) * 1.42), cx, base + H + 0.55, cz, Math.PI / 4);
  const roofGroup = R.finish(true);
  roofGroup.userData.fade = { x0: x0 - 1, y0: z0 - 3, x1: x1 + 1, y1: z1 };
  P.extra.push(roofGroup);
  // Umlenkrad
  const vertical = s.face === 0 || s.face === 4;
  P.add('iron', new THREE.TorusGeometry(0.75, 0.07, 6, 18), cx, base + H - 0.3, cz, vertical ? 0 : Math.PI / 2, Math.PI / 2);
  P.add('iron', new THREE.CylinderGeometry(0.1, 0.1, 0.4, 8), cx, base + H - 0.3, cz);
  // Gondel an der Bühne: Kasten mit Fenstern und Bügel
  const gx = vertical ? cx + 0.9 : cx, gz = vertical ? cz : cz + 0.9;
  gondola(P, gx, base + 0.55, gz, vertical ? 0 : Math.PI / 2);
  // Schild
  if (s.label) {
    const m = woodSign(s.label, 0.4).mesh;
    m.position.set(cx, base + H - 0.25, z1 + 0.13);
    P.extra.push(m);
  }
}

function gondola(P: Parts, x: number, y: number, z: number, ry: number): void {
  P.box('gondola', x, y + 0.45, z, 1.0, 0.9, 0.75, ry);
  P.box('glass', x, y + 0.62, z, 1.02, 0.34, 0.6, ry);
  P.box('roofSlate', x, y + 0.95, z, 1.1, 0.1, 0.85, ry);
  P.box('iron', x, y + 1.35, z, 0.08, 0.8, 0.08, ry);
}

/** Tragseil von (x, y, z) nach (x + w, y + h, z2) mit leichtem Durchhang; eine Gondel fährt darauf. */
function cable(P: Parts, s: Structure): void {
  const ax = s.x, az = s.y, ay = s.z ?? 3, bx = s.x + s.w, bz = s.y + s.h, by = s.z2 ?? ay;
  const len = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(4, Math.ceil(len / 1.5));
  const at = (t: number): THREE.Vector3 => new THREE.Vector3(ax + (bx - ax) * t, ay + (by - ay) * t - Math.sin(t * Math.PI) * len * 0.035, az + (bz - az) * t);
  for (const off of [-0.25, 0.25]) {
    for (let k = 0; k < steps; k++) {
      const a = at(k / steps), b = at((k + 1) / steps);
      const d = b.clone().sub(a), mid = a.clone().add(b).multiplyScalar(0.5);
      const side = new THREE.Vector3(-(bz - az), 0, bx - ax).normalize().multiplyScalar(off);
      const g = new THREE.CylinderGeometry(0.025, 0.025, d.length(), 4);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
      P.add('cable', g, mid.x + side.x, mid.y, mid.z + side.z);
    }
  }
  // fahrende Gondel (eigenes Objekt, wird in der Welt bewegt)
  const g = new THREE.Group();
  const gp = new Parts();
  gondola(gp, 0, -1.4, 0, Math.atan2(-(bz - az), bx - ax));
  g.add(gp.finish());
  g.userData.tick = (time: number): void => {
    // hin und zurück in 40 Sekunden
    const u = (time / 40000) % 1, t = u < 0.5 ? u * 2 : 2 - u * 2;
    const p = at(0.08 + t * 0.84);
    g.position.copy(p);
  };
  g.userData.tick(0);
  P.extra.push(g);
}

/** Ruine eines Wachturms: Mauerstümpfe im Kreis, ein höherer Rest, Steine ringsum. */
function ruin(P: Parts, s: Structure, base: number): void {
  const r = s.w / 2;
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const h = k === 2 ? 2.6 : k === 3 ? 1.9 : k === 7 ? 1.2 : 0.3 + ((k * 31) % 7) * 0.08;
    P.box(k % 2 ? 'stone' : 'stoneDark', s.x + Math.cos(a) * r, base + h / 2 - 0.1, s.y + Math.sin(a) * r, 0.9, h, 0.55, -a + Math.PI / 2);
  }
  for (let k = 0; k < 6; k++) P.add('stoneLight', lumpy(0.22, 0, k, 1.2, 0.7, 1), s.x + Math.cos(k * 1.9) * (r + 0.9), base + 0.08, s.y + Math.sin(k * 1.9) * (r + 0.9));
}

/** Käferbau: Erdhügel mit dunklem Eingang, ringsum ausgeworfene Klumpen. (x, y) ist die Mitte. */
function burrow(P: Parts, s: Structure, base: number): void {
  const r = s.w / 2;
  P.add('soil', lumpy(r, 2, s.x, 1.15, 0.62, 1.05), s.x, base + 0.02, s.y);
  P.add('soilDark', lumpy(r * 0.62, 1, s.y, 1.1, 0.6, 1), s.x - r * 0.5, base + 0.05, s.y - r * 0.45);
  const a = (s.face ?? 0) * 0.45;
  const dx = Math.sin(a), dz = Math.cos(a);
  // Loch zur Kamera hin, mit Erdlippe
  P.add('soilDark', new THREE.TorusGeometry(r * 0.38, r * 0.13, 7, 14), s.x + dx * r * 0.86, base + r * 0.24, s.y + dz * r * 0.86, a, -0.35);
  P.add('hole', new THREE.CircleGeometry(r * 0.38, 14), s.x + dx * r * 0.92, base + r * 0.25, s.y + dz * r * 0.92, a, -0.35);
  for (let k = 0; k < 7; k++) {
    const b = k * 2.4 + s.x, d = r * (1.15 + (k % 3) * 0.14);
    P.add(k % 2 ? 'soil' : 'soilDark', lumpy(0.13 + (k % 3) * 0.05, 0, k), s.x + Math.cos(b) * d, base + 0.05, s.y + Math.sin(b) * d);
  }
  P.add('mossy', lumpy(r * 0.42, 1, 3, 1.2, 0.35, 1), s.x + r * 0.35, base + r * 0.5, s.y - r * 0.3);
}

/** Riesiger Moosballen des Alten Wälzers. (x, y) ist die Mitte, w der Durchmesser. */
function mossball(P: Parts, s: Structure, base: number): void {
  const r = s.w / 2;
  P.add('mossy', lumpy(r, 3, s.x, 1, 1, 1), s.x, base + r * 0.9, s.y);
  for (let k = 0; k < 16; k++) {
    const y = 1 - (2 * (k + 0.5)) / 16, q = Math.sqrt(1 - y * y), a = k * 2.39996;
    if (y < -0.6) continue;
    P.add(k % 3 ? 'mossyLight' : 'soil', lumpy(r * 0.24, 1, k), s.x + Math.cos(a) * q * r * 0.88, base + r * 0.9 + y * r * 0.88, s.y + Math.sin(a) * q * r * 0.88);
  }
  // eingedrückte Zweige
  for (let k = 0; k < 4; k++) P.add('twig', new THREE.CylinderGeometry(0.03, 0.05, r * 0.9, 5), s.x + Math.cos(k * 1.7) * r * 0.8, base + r * (0.9 + 0.4 * Math.sin(k * 2.1)), s.y + Math.sin(k * 1.7) * r * 0.8, k * 1.7, 0.6, 0.9);
}

/** Thron des Myzelkönigs: ein haushoher goldener Pilz mit Wurzelsträngen und kleinen Trabanten. */
function pilzthron(P: Parts, s: Structure, base: number): void {
  const x = s.x, z = s.y, r = s.w / 2;
  P.cyl('stemPale', x, base - 0.2, z, r, r * 0.62, 4.0, 16);
  P.add('stemPale', new THREE.CylinderGeometry(r * 0.7, r * 1.25, 0.5, 18, 1, true), x, base + 2.9, z);
  // Myzelstränge am Fuß
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + 0.2, len = 1.3 + (k % 3) * 0.45;
    const g = new THREE.CylinderGeometry(0.05, 0.24, len, 7).translate(0, len / 2, 0).rotateZ(-1.25).rotateY(-a);
    P.add('stemPale', g, x + Math.cos(a) * r * 0.8, base + 0.22, z + Math.sin(a) * r * 0.8);
  }
  // Trabanten am Fuß
  for (const [dx, dz, h, cr] of [[1.9, 1.2, 1.0, 0.6], [-1.8, 1.5, 0.75, 0.5], [2.3, -0.6, 0.7, 0.45]] as const) {
    P.cyl('stemPale', x + dx, base, z + dz, 0.16, 0.11, h, 8);
    P.add('capGoldDark', new THREE.SphereGeometry(cr, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1), x + dx, base + h - 0.05, z + dz);
  }
  // Der große Hut wird durchscheinend, wenn die eigene Figur dahinter steht
  const C = new Parts();
  C.add('capGold', new THREE.SphereGeometry(3.3, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.52, 1), x, base + 3.7, z);
  C.add('gill', new THREE.CylinderGeometry(3.28, 0.8, 0.45, 28, 1, true), x, base + 3.5, z);
  C.add('gill', new THREE.TorusGeometry(3.22, 0.13, 6, 32).rotateX(Math.PI / 2), x, base + 3.7, z);
  for (let k = 0; k < 15; k++) {
    const a = k * 2.39996, t = 0.22 + 0.68 * Math.sqrt((k + 0.4) / 15);
    C.add('capSpot', new THREE.SphereGeometry(0.24 + (k % 4) * 0.06, 9, 6).scale(1, 0.45, 1), x + Math.cos(a) * t * 3.3, base + 3.7 + 1.7 * Math.sqrt(1 - t * t), z + Math.sin(a) * t * 3.3);
  }
  // Zackenkrone obenauf
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    C.add('capSpot', new THREE.ConeGeometry(0.14, 0.6, 6), x + Math.cos(a) * 0.6, base + 5.55, z + Math.sin(a) * 0.6);
  }
  const cap = C.finish(true);
  cap.userData.fade = { x0: x - 3.4, y0: z - 6, x1: x + 3.4, y1: z + 0.8 };
  cap.userData.fadeTo = 0.2;
  P.extra.push(cap);
}

/** Horst des Sturmkönigs: Felsnadel mit einem gewaltigen Nest, zwei Eiern und verlorenen Federn. */
function eyrie(P: Parts, s: Structure, base: number): void {
  const x = s.x, z = s.y, r = s.w / 2;
  P.add('rockDark', lumpy(r * 0.95, 1, 2, 1, 0.8, 1), x, base + 0.5, z);
  P.add('rock', lumpy(r * 0.78, 1, 5, 1, 1, 1), x + 0.1, base + 1.35, z - 0.05);
  P.add('rockLight', lumpy(r * 0.4, 1, 7), x - r * 0.75, base + 0.45, z + r * 0.45);
  P.add('rock', lumpy(r * 0.35, 1, 9), x + r * 0.85, base + 0.35, z + r * 0.35);
  // Nest: Ringe aus kreuz und quer gesteckten Ästen
  const top = base + 2.35;
  P.add('twig', new THREE.CylinderGeometry(r * 0.95, r * 0.6, 0.4, 16), x, top, z);
  for (let k = 0; k < 44; k++) {
    const a = k * 2.39996, ring = r * (0.86 + (k % 3) * 0.07), y = top + 0.08 + (k % 4) * 0.12;
    P.add(k % 3 ? 'twig' : 'twigLight', new THREE.CylinderGeometry(0.035, 0.055, 1.3, 5).rotateZ(Math.PI / 2), x + Math.cos(a) * ring, y, z + Math.sin(a) * ring, -a + Math.PI / 2 + ((k % 5) - 2) * 0.16, 0, ((k % 7) - 3) * 0.09);
  }
  for (const [dx, dz] of [[-0.25, 0.1], [0.32, -0.12]]) P.add('bone', new THREE.SphereGeometry(0.27, 10, 8).scale(1, 1.3, 1), x + dx, top + 0.38, z + dz);
  // Federn und Knochen ringsum
  for (let k = 0; k < 8; k++) {
    const a = k * 0.8 + 0.3, d = r + 0.6 + (k % 3) * 0.45;
    if (k % 2) P.add('featherWhite', new THREE.SphereGeometry(0.2, 7, 4).scale(1.4, 0.12, 0.4), x + Math.cos(a) * d, base + 0.06, z + Math.sin(a) * d, a * 2);
    else P.add('bone', new THREE.CylinderGeometry(0.035, 0.035, 0.45, 5).rotateZ(Math.PI / 2), x + Math.cos(a) * d, base + 0.06, z + Math.sin(a) * d, a * 3);
  }
}

export const LANDMARKS: Partial<Record<Structure['kind'], Builder>> = {
  bigtree: bigTree,
  woodpile: woodPile,
  signpost,
  cave,
  barrier,
  lift,
  cablecar: cableStation,
  cable: (P, s) => cable(P, s),
  ruin,
  bench,
  flag,
  lighthouse,
  burrow,
  mossball,
  pilzthron,
  eyrie,
};
