// Instanzen in Kacheln: Ein InstancedMesh über die ganze Karte hat eine Hülle so groß wie die Karte
// und wird deshalb nie aussortiert – jedes Bild zeichnet dann alle Bäume, Büsche und Grasbüschel,
// auch die weit außerhalb des Bildes, und für den Schatten gleich noch einmal. In Kacheln von
// CHUNK × CHUNK Feldern kann three.js alles außerhalb von Kamera- und Schattenausschnitt überspringen.

import * as THREE from 'three';

const CHUNK = 10;

/**
 * Baut für jede Kachel ein eigenes InstancedMesh. `fill` setzt die Matrix der Instanz und gibt
 * optional ihre Farbe zurück; der Index ist der in der ursprünglichen Liste.
 */
export function chunkedInstances<T extends { x: number; y: number }>(
  list: readonly T[],
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  fill: (item: T, index: number, m: THREE.Matrix4) => THREE.Color | null,
  opts: { castShadow?: boolean; receiveShadow?: boolean } = {},
): THREE.InstancedMesh[] {
  const tiles = new Map<string, number[]>();
  list.forEach((t, i) => {
    const key = `${Math.floor(t.x / CHUNK)},${Math.floor(t.y / CHUNK)}`;
    let a = tiles.get(key);
    if (!a) tiles.set(key, (a = []));
    a.push(i);
  });
  const out: THREE.InstancedMesh[] = [];
  const m = new THREE.Matrix4();
  for (const idx of tiles.values()) {
    const inst = new THREE.InstancedMesh(geo, mat, idx.length);
    inst.castShadow = opts.castShadow ?? false;
    inst.receiveShadow = opts.receiveShadow ?? true;
    idx.forEach((i, k) => {
      const c = fill(list[i], i, m);
      inst.setMatrixAt(k, m);
      if (c) inst.setColorAt(k, c);
    });
    inst.computeBoundingSphere();
    out.push(inst);
  }
  return out;
}
