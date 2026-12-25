// Die Laternenkirche in Perseia: außen heller Stein mit beerenfarbenem Dach und einer großen Laterne
// im Turm statt einer Glocke, innen Bankreihen, Buntglas mit Almas Geschichte, die ewige Laterne und
// die Krankenstube. Süden ist +z, dort liegen Portal und Tür.

import * as THREE from 'three';
import type { Structure } from '../../shared/src/index.js';
import { Parts, pixelTexture, woodSign } from './parts.js';

type RGB = [number, number, number];

// ---------------------------------------------------------------- Buntglas

const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB): string => `rgb(${c.map(Math.round).join(' ')})`;
const rnd = (x: number, y: number, s: number): number => {
  const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

const LEAD: RGB = [38, 30, 36];
const GOLD: RGB = [240, 190, 84];
const FLAME: RGB = [255, 236, 170];
const BERRY: RGB = [168, 52, 98];

/**
 * Mosaik: Der Hintergrund zerfällt in Scherben mit Bleiruten dazwischen, jede in der Farbe, die `bg`
 * an ihrer Mitte hat. Darüber zeichnet `fg` die Figuren. Außerhalb von `inside` bleibt es leer.
 */
function stained(w: number, h: number, size: number, seed: number, bg: (x: number, y: number) => RGB, fg: (g: CanvasRenderingContext2D) => void, inside: (x: number, y: number) => boolean): THREE.CanvasTexture {
  return pixelTexture(w, h, (g) => {
    const seeds: [number, number][] = [];
    for (let y = -1; y <= h / size; y++) for (let x = -1; x <= w / size; x++) seeds.push([(x + 0.15 + rnd(x, y, seed) * 0.7) * size, (y + 0.15 + rnd(x, y, seed + 9) * 0.7) * size]);
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let d1 = 1e9, d2 = 1e9, best = 0;
      for (let k = 0; k < seeds.length; k++) {
        const d = Math.hypot(x - seeds[k][0], y - seeds[k][1]);
        if (d < d1) { d2 = d1; d1 = d; best = k; } else if (d < d2) d2 = d;
      }
      const [sx, sy] = seeds[best];
      const shade = 0.86 + rnd(best, seed, 3) * 0.28;
      const c: RGB = d2 - d1 < 0.9 ? LEAD : (bg(sx, sy).map((v) => Math.min(255, v * shade)) as RGB);
      img.data.set([...c, 255], (y * w + x) * 4);
    }
    g.putImageData(img, 0, 0);
    fg(g);
    // Zuschnitt und dunkler Rand der Öffnung
    const cut = g.getImageData(0, 0, w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const at = (y * w + x) * 4;
      if (!inside(x, y)) cut.data[at + 3] = 0;
      else if (![[-1, 0], [1, 0], [0, -1], [0, 1]].every(([a, b]) => inside(x + a, y + b))) cut.data.set(LEAD, at);
    }
    g.putImageData(cut, 0, 0);
  });
}

const WIN_W = 40, WIN_H = 92;
/** Rundbogenfenster: oben Halbkreis, unten gerade */
const arched = (x: number, y: number): boolean => x >= 0 && x < WIN_W && y < WIN_H && y >= 0 && (y >= WIN_W / 2 || Math.hypot(x - WIN_W / 2 + 0.5, y - WIN_W / 2) <= WIN_W / 2);

/** Füllt alle Pixel, für die `hit` gilt, und fasst sie mit einer dunklen Kontur ein (scharfe Pixel statt weicher Linien) */
function lead(g: CanvasRenderingContext2D, fill: RGB, hit: (x: number, y: number) => boolean, outline = true): void {
  for (let y = 0; y < g.canvas.height; y++) for (let x = 0; x < g.canvas.width; x++) {
    if (!hit(x, y)) continue;
    const edge = outline && !(hit(x - 1, y) && hit(x + 1, y) && hit(x, y - 1) && hit(x, y + 1));
    g.fillStyle = css(edge ? LEAD : fill);
    g.fillRect(x, y, 1, 1);
  }
}
function pane(g: CanvasRenderingContext2D, fill: RGB, pts: [number, number][]): void {
  lead(g, fill, (x, y) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[j];
      if (ay > y + 0.5 !== by > y + 0.5 && x + 0.5 < ((bx - ax) * (y + 0.5 - ay)) / (by - ay) + ax) inside = !inside;
    }
    return inside;
  });
}
const disc = (g: CanvasRenderingContext2D, fill: RGB, cx: number, cy: number, r: number, outline = true): void => lead(g, fill, (x, y) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r, outline);
const lamp = (g: CanvasRenderingContext2D, x: number, y: number, k = 1): void => {
  disc(g, GOLD, x, y, 5 * k);
  disc(g, FLAME, x, y, 2.6 * k, false);
};
const houseShape = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, wall: RGB, top: RGB, light: RGB | null): void => {
  pane(g, wall, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  pane(g, top, [[x - 1.5, y], [x + w / 2, y - w * 0.7], [x + w + 1.5, y]]);
  if (light) pane(g, light, [[x + w / 2 - 2.5, y + 2], [x + w / 2 + 2.5, y + 2], [x + w / 2 + 2.5, y + 9], [x + w / 2 - 2.5, y + 9]]);
};

/** Almas Geschichte in vier Fenstern, dazu 4 = Muster in den Ordensfarben */
const STORY: { bg: (x: number, y: number) => RGB; fg: (g: CanvasRenderingContext2D) => void }[] = [
  // Der Nebel über der Stadt: dunkle Häuser, blasser Mond
  {
    bg: (_x, y) => (y < 48 ? mix([44, 58, 116], [92, 112, 158], y / 48) : mix([150, 168, 188], [206, 214, 214], (y - 48) / 44)),
    fg: (g) => {
      disc(g, [226, 230, 214], 26, 20, 6);
      houseShape(g, 4, 50, 11, 24, [70, 64, 104], [52, 40, 78], null);
      houseShape(g, 17, 44, 9, 30, [84, 76, 116], [62, 46, 86], null);
      houseShape(g, 28, 53, 9, 21, [70, 64, 104], [52, 40, 78], null);
      for (const [y, c] of [[68, [214, 222, 222]], [77, [184, 198, 206]], [85, [222, 228, 224]]] as [number, RGB][]) pane(g, c, [[-1, y], [10, y - 3], [22, y + 1], [33, y - 3], [41, y], [41, y + 8], [-1, y + 8]]);
    },
  },
  // Alma hebt ihre Laterne
  {
    bg: (x, y) => {
      const d = Math.hypot(x - 29, y - 27), ray = Math.floor((Math.atan2(y - 27, x - 29) / Math.PI) * 8) & 1;
      return d < 17 ? mix([255, 226, 140], [240, 160, 70], d / 17) : mix(ray ? [206, 110, 66] : [120, 60, 104], [54, 40, 96], Math.min(1, (d - 17) / 45));
    },
    fg: (g) => {
      pane(g, [98, 130, 82], [[-1, 82], [14, 79], [41, 83], [41, 93], [-1, 93]]);
      pane(g, BERRY, [[13, 42], [22, 42], [28, 83], [6, 83]]);
      pane(g, [240, 228, 204], [[15.5, 44], [19.5, 44], [21, 83], [14, 83]]);
      pane(g, BERRY, [[20, 42], [28, 33], [31, 36], [22, 50]]);
      pane(g, [112, 34, 72], [[13, 42], [9, 60], [13, 61], [17, 47]]);
      disc(g, [122, 74, 44], 17, 34.5, 6);
      disc(g, [244, 204, 168], 18, 36, 4);
      lamp(g, 30, 27, 1.15);
    },
  },
  // Von Tür zu Tür: in jedem Haus ein Licht
  {
    bg: (_x, y) => mix([50, 42, 104], [122, 74, 128], y / 92),
    fg: (g) => {
      const wall: RGB = [142, 104, 112], top: RGB = [96, 40, 70];
      houseShape(g, 21, 24, 12, 13, wall, top, FLAME);
      houseShape(g, 6, 43, 13, 14, wall, top, FLAME);
      houseShape(g, 21, 61, 14, 15, wall, top, FLAME);
      pane(g, [206, 170, 112], [[8, 93], [16, 78], [13, 60], [18, 60], [22, 78], [18, 93]]);
      for (const [x, y] of [[13, 86], [17, 70], [27, 44]]) lamp(g, x, y, 0.75);
    },
  },
  // Der Morgen: der Nebel reißt auf
  {
    bg: (x, y) => {
      const d = Math.hypot(x - 20, y - 56), ray = Math.floor((Math.atan2(y - 56, x - 20) / Math.PI) * 9) & 1;
      return d < 13 ? [255, 214, 110] : mix(ray ? [250, 184, 92] : [236, 130, 92], [96, 160, 206], Math.min(1, (d - 13) / 40));
    },
    fg: (g) => {
      disc(g, [255, 232, 150], 20, 56, 9);
      pane(g, [120, 168, 92], [[-1, 62], [12, 57], [26, 63], [41, 58], [41, 74], [-1, 74]]);
      pane(g, [78, 128, 82], [[-1, 73], [16, 69], [41, 74], [41, 93], [-1, 93]]);
      houseShape(g, 6, 70, 8, 9, [240, 224, 188], BERRY, GOLD);
      houseShape(g, 26, 72, 8, 9, [240, 224, 188], BERRY, GOLD);
      lamp(g, 20, 82, 0.8);
    },
  },
  {
    bg: (x, y) => ([BERRY, [222, 164, 74], [92, 120, 176], [226, 200, 160]] as RGB[])[Math.floor(rnd(Math.floor(x / 8), Math.floor(y / 8), 21) * 4)],
    fg: (g) => lamp(g, 20, 30, 1.6),
  },
];

export const storyTexture = (k: number): THREE.CanvasTexture => stained(WIN_W, WIN_H, 7, k * 5 + 2, STORY[k].bg, STORY[k].fg, arched);

/** Rosette: der Laternenring, außen Blütenblätter in Beere und Blau */
const roseTexture = (): THREE.CanvasTexture => {
  const R = 34;
  return stained(R * 2, R * 2, 7, 77, (x, y) => {
    const d = Math.hypot(x - R, y - R);
    if (d > 27) return GOLD;
    return Math.floor(((Math.atan2(y - R, x - R) + Math.PI) / Math.PI) * 6) & 1 ? BERRY : [84, 116, 180];
  }, (g) => {
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      disc(g, k % 2 ? [226, 200, 160] : GOLD, R + Math.cos(a) * 22, R + Math.sin(a) * 22, 3.4);
    }
    disc(g, GOLD, R, R, 13);
    disc(g, [232, 130, 60], R, R, 9.5);
    disc(g, FLAME, R, R, 5);
  }, (x, y) => Math.hypot(x - R + 0.5, y - R + 0.5) <= R - 0.5);
};

let halo: THREE.CanvasTexture | null = null;
/** Weicher Lichtschein, additiv (statt einer echten Lichtquelle, die jede Fläche verteuern würde) */
export function glow(P: Parts, x: number, y: number, z: number, size: number, strength: number): void {
  halo ??= (() => {
    const t = pixelTexture(64, 64, (g) => {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgb(255 214 130 / 1)');
      r.addColorStop(0.35, 'rgb(255 176 80 / 0.42)');
      r.addColorStop(1, 'rgb(255 150 60 / 0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
    });
    t.magFilter = t.minFilter = THREE.LinearFilter;
    return t;
  })();
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: strength, fog: false }));
  s.position.set(x, y, z);
  s.scale.set(size, size, 1);
  s.userData.tick = (t: number): void => {
    s.material.opacity = strength * (0.92 + Math.sin(t * 0.004 + x) * 0.05 + Math.sin(t * 0.011 + z) * 0.03);
  };
  P.extra.push(s);
}

const lit = (P: Parts, geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number): THREE.Mesh => {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
  m.position.set(x, y, z);
  P.extra.push(m);
  return m;
};

/** Flamme, die leise flackert */
export function flame(P: Parts, x: number, y: number, z: number, r: number, h: number): void {
  for (const [k, c] of [[1, 0xffb040], [0.58, 0xfff0b8]]) {
    const geo = new THREE.SphereGeometry(r * k, 8, 6);
    const p = geo.getAttribute('position');
    // Tropfenform: oben spitz zulaufend
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { const t = p.getY(i) / (r * k); p.setXYZ(i, p.getX(i) * (1 - t * 0.45), (t * h * k), p.getZ(i) * (1 - t * 0.45)); }
    const m = lit(P, geo, c, x, y, z + (k < 1 ? r * 0.55 : 0));
    m.userData.tick = (t: number): void => {
      m.scale.y = 0.92 + Math.sin(t * 0.009 + x * 3 + k) * 0.09 + Math.sin(t * 0.023 + z) * 0.05;
    };
  }
}

/** Fenster mit Steinrahmen in einer Wand quer zur z-Achse (ry dreht es für die Seitenwände) */
function archWindow(P: Parts, tex: THREE.Texture, x: number, y: number, z: number, w: number, h: number, ry = 0, tone = 0xffffff, frame = 'churchTrim'): void {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: tone, alphaTest: 0.5, side: THREE.DoubleSide }));
  m.position.set(x, y + h / 2, z);
  m.rotation.y = ry;
  P.extra.push(m);
  const c = Math.cos(ry), s = Math.sin(ry), t = 0.11, d = 0.16;
  for (const k of [-1, 1]) P.box(frame, x + k * (w / 2 + t / 2) * c, y + (h - w / 2) / 2, z - k * (w / 2 + t / 2) * s, t, h - w / 2, d, ry);
  P.box(frame, x, y - 0.07, z, w + 0.4, 0.14, d + 0.12, ry);
  const n = 9;
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * Math.PI, r = w / 2 + t / 2;
    P.box(frame, x + Math.cos(a) * r * c, y + h - w / 2 + Math.sin(a) * r, z - Math.cos(a) * r * s, (Math.PI * r) / n + 0.03, t, d, ry, 0, a + Math.PI / 2);
  }
}

/** Goldener Ring mit Bernstein: das Zeichen des Ordens */
export function sign(P: Parts, x: number, y: number, z: number, r: number): void {
  P.add('gold', new THREE.TorusGeometry(r, r * 0.2, 6, 18), x, y, z);
  lit(P, new THREE.SphereGeometry(r * 0.46, 10, 8), 0xffb850, x, y, z);
}

/** Kleine Wandlaterne */
function wallLamp(P: Parts, x: number, y: number, z: number): void {
  P.box('iron', x, y + 0.34, z - 0.12, 0.05, 0.05, 0.34);
  P.add('iron', new THREE.ConeGeometry(0.19, 0.16, 4), x, y + 0.27, z, Math.PI / 4);
  lit(P, new THREE.BoxGeometry(0.2, 0.26, 0.2), 0xffd98a, x, y + 0.06, z);
  P.box('iron', x, y - 0.09, z, 0.26, 0.05, 0.26);
  glow(P, x, y + 0.06, z + 0.12, 1.3, 0.45);
}

// ---------------------------------------------------------------- Außen

/** Steiles Satteldach mit First von Nord nach Süd, Giebel aus Stein */
function steepRoof(P: Parts, x0: number, z0: number, x1: number, z1: number, y: number, rise: number, over = 0.35): void {
  const cx = (x0 + x1) / 2, half = (x1 - x0) / 2, a = Math.atan2(rise, half), len = Math.hypot(half, rise) + over;
  for (const s of [-1, 1]) {
    // Plattenmitte: vom First aus die halbe Länge hangabwärts
    P.box('roofBerry', cx + s * Math.cos(a) * (len / 2), y + rise - Math.sin(a) * (len / 2) + 0.05, (z0 + z1) / 2, len, 0.16, z1 - z0 + over * 2, 0, 0, -s * a);
    // Ortgang: heller Saum am Giebel
    P.box('churchTrim', cx + s * Math.cos(a) * (len / 2), y + rise - Math.sin(a) * (len / 2) + 0.05, z1 + over + 0.02, len, 0.24, 0.1, 0, 0, -s * a);
  }
  const tri = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]), { depth: 0.3, bevelEnabled: false });
  P.add('churchStone', tri, cx, y, z1 - 0.3);
  P.add('churchStone', tri, cx, y, z0);
  P.box('berryDark', cx, y + rise + 0.12, (z0 + z1) / 2, 0.24, 0.16, z1 - z0 + over * 2);
}

/** Pultdach, das von der hohen zur niedrigen x-Kante abfällt */
function leanTo(P: Parts, xHigh: number, xLow: number, z0: number, z1: number, yHigh: number, yLow: number): void {
  const dx = xLow - xHigh, a = Math.atan2(yHigh - yLow, Math.abs(dx)), over = 0.3, len = Math.hypot(dx, yHigh - yLow) + over, s = Math.sign(dx);
  P.box('roofBerry', xHigh + s * Math.cos(a) * (len / 2), yHigh - Math.sin(a) * (len / 2) + 0.06, (z0 + z1) / 2, len, 0.14, z1 - z0 + 0.5, 0, 0, -s * a);
  // Wangen unter dem Dach
  const tri = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(dx, 0), new THREE.Vector2(0, yHigh - yLow)]), { depth: 0.2, bevelEnabled: false });
  P.add('churchStone', tri, xHigh, yLow, z1 - 0.2);
  P.add('churchStone', tri, xHigh, yLow, z0);
}

function church(P: Parts, s: Structure, base: number): void {
  const x0 = s.x, z0 = s.y, z1 = s.y + s.h, cx = s.x + Math.floor(s.w / 2) + 0.5;
  const front = z1 - 0.95, nx0 = cx - 3.05, nx1 = cx + 3.05, WH = 4.1, RISE = 3.5;
  const wall = (mat: string, ax: number, az: number, bx: number, bz: number, a: number, b: number): void => P.block(mat, ax, az, bx, bz, base + a, base + b);

  // Kirchenschiff
  wall('stoneDark', nx0 - 0.12, z0 + 2, nx1 + 0.12, front + 0.12, -0.3, 0.4);
  wall('churchStone', nx0, z0 + 2.1, nx1, front, 0.4, WH);
  wall('churchTrim', nx0 - 0.08, z0 + 2, nx1 + 0.08, front + 0.08, WH - 0.22, WH);
  steepRoof(P, nx0, z0 + 2.1, nx1, front, base + WH, RISE);
  // Rundchor im Norden
  P.add('churchStone', new THREE.CylinderGeometry(2.2, 2.2, 3.2, 14), cx, base + 1.6, z0 + 2.3);
  P.add('roofBerry', new THREE.ConeGeometry(2.55, 1.9, 14), cx, base + 4.1, z0 + 2.3);
  // Zeichen des Ordens auf dem Giebel
  P.cyl('gold', cx, base + WH + RISE + 0.1, front + 0.2, 0.07, 0.05, 0.4, 6);
  sign(P, cx, base + WH + RISE + 0.85, front + 0.2, 0.36);

  // Rosette über dem Portal
  const rose = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: roseTexture(), color: 0xe2dcd4, alphaTest: 0.5 }));
  rose.position.set(cx, base + 4.75, front + 0.05);
  P.extra.push(rose);
  P.add('churchTrim', new THREE.TorusGeometry(1.06, 0.13, 6, 24), cx, base + 4.75, front + 0.05);

  // Portal: Vorbau mit Giebel, Säulchen, zweiflüglige Tür mit Ringgriffen
  const pz = z1 - 0.12;
  wall('churchStone', cx - 1.35, front, cx - 0.72, pz, 0, 2.6);
  wall('churchStone', cx + 0.72, front, cx + 1.35, pz, 0, 2.6);
  wall('churchStone', cx - 0.72, front, cx + 0.72, pz, 2.1, 2.6);
  steepRoof(P, cx - 1.35, front - 0.1, cx + 1.35, pz, base + 2.6, 0.95, 0.16);
  for (const k of [-1, 1]) {
    P.cyl('churchTrim', cx + k * 0.84, base + 0.12, pz + 0.06, 0.1, 0.1, 1.75, 8);
    P.box('churchTrim', cx + k * 0.84, base + 1.95, pz + 0.05, 0.3, 0.14, 0.3);
    P.box('churchTrim', cx + k * 0.84, base + 0.08, pz + 0.05, 0.3, 0.16, 0.3);
    P.box('door', cx + k * 0.35, base + 1.05, front + 0.34, 0.68, 2.05, 0.1);
    for (const y of [0.55, 1.6]) P.box('gold', cx + k * 0.37, base + y, front + 0.4, 0.6, 0.06, 0.03);
    P.add('gold', new THREE.TorusGeometry(0.1, 0.025, 5, 12), cx + k * 0.14, base + 1.05, front + 0.43);
    wallLamp(P, cx + k * 1.95, base + 1.85, front + 0.36);
  }
  P.box('timber', cx, base + 1.05, front + 0.36, 0.05, 2.05, 0.12);
  // Bogen über der Tür
  for (let k = 0; k < 9; k++) {
    const a = ((k + 0.5) / 9) * Math.PI;
    P.box(k % 2 ? 'churchTrim' : 'roofBerry', cx + Math.cos(a) * 0.84, base + 2.02 + Math.sin(a) * 0.5, pz + 0.04, 0.32, 0.2, 0.14, 0, 0, Math.atan2(Math.cos(a) * 0.5, -Math.sin(a) * 0.84));
  }
  sign(P, cx, base + 2.92, pz + 0.06, 0.2);
  // Stufen und berryfarbener Läufer vor der Tür
  for (let k = 0; k < 2; k++) wall('churchTrim', cx - 1.5 + k * 0.2, z1 - 0.12 - k * 0.35, cx + 1.5 - k * 0.2, z1 + 0.42 - k * 0.27, -0.1, 0.07 + k * 0.07);

  // Turm im Südwesten: Schaft, offene Laternenstube, spitzer Helm
  const tw = 3.0, tx = x0 + 0.35 + tw / 2, tz = z1 - 0.55 - tw / 2, TH = 8.2, h2 = tw / 2;
  wall('stoneDark', tx - h2 - 0.15, tz - h2 - 0.15, tx + h2 + 0.15, tz + h2 + 0.15, -0.3, 0.55);
  wall('churchStone', tx - h2, tz - h2, tx + h2, tz + h2, 0.55, TH);
  // Eckstreben, Gesimse
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    wall('churchTrim', tx + a * h2 - 0.22, tz + b * h2 - 0.22, tx + a * h2 + 0.22, tz + b * h2 + 0.22, 0, 4.4);
    P.add('churchTrim', new THREE.ConeGeometry(0.31, 0.5, 4), tx + a * h2, base + 4.65, tz + b * h2, Math.PI / 4);
  }
  for (const y of [4.3, 6.6]) wall('churchTrim', tx - h2 - 0.07, tz - h2 - 0.07, tx + h2 + 0.07, tz + h2 + 0.07, y, y + 0.16);
  wall('churchTrim', tx - h2 - 0.2, tz - h2 - 0.2, tx + h2 + 0.2, tz + h2 + 0.2, TH, TH + 0.24);
  archWindow(P, storyTexture(1), tx, base + 1.55, tz + h2 + 0.05, 0.95, 2.18, 0, 0xe2dcd4);
  archWindow(P, storyTexture(4), tx - h2 - 0.05, base + 1.55, tz, 0.95, 2.18, Math.PI / 2, 0xd8d0c8);
  for (const [dx, dz, ry] of [[0, h2 + 0.03, 0], [-h2 - 0.03, 0, Math.PI / 2], [h2 + 0.03, 0, Math.PI / 2]]) {
    P.box('hole', tx + dx, base + 5.45, tz + dz, 0.26, 0.95, 0.04, ry);
    P.box('churchTrim', tx + dx, base + 4.93, tz + dz, 0.5, 0.1, 0.14, ry);
  }
  sign(P, tx, base + 7.42, tz + h2 + 0.08, 0.36);
  // Laternenstube: Eckpfeiler, Brüstung, Bögen
  const ly = TH + 0.24, LH = 2.5;
  for (const a of [-1, 1]) for (const b of [-1, 1]) wall('churchStone', tx + a * (h2 - 0.22) - 0.22, tz + b * (h2 - 0.22) - 0.22, tx + a * (h2 - 0.22) + 0.22, tz + b * (h2 - 0.22) + 0.22, ly, ly + LH);
  for (const k of [-1, 1]) {
    wall('churchTrim', tx - h2 + 0.4, tz + k * (h2 - 0.14) - 0.07, tx + h2 - 0.4, tz + k * (h2 - 0.14) + 0.07, ly, ly + 0.4);
    wall('churchTrim', tx + k * (h2 - 0.14) - 0.07, tz - h2 + 0.4, tx + k * (h2 - 0.14) + 0.07, tz + h2 - 0.4, ly, ly + 0.4);
    for (let j = 0; j < 8; j++) {
      const a = ((j + 0.5) / 8) * Math.PI, r = h2 - 0.36, u = Math.cos(a) * r, v = base + ly + LH - 0.62 + Math.sin(a) * 0.5, tilt = Math.atan2(Math.cos(a) * 0.5, -Math.sin(a) * r);
      P.box('churchTrim', tx + u, v, tz + k * (h2 - 0.2), 0.5, 0.2, 0.34, 0, 0, tilt);
      P.box('churchTrim', tx + k * (h2 - 0.2), v, tz + u, 0.5, 0.2, 0.34, Math.PI / 2, 0, -tilt);
    }
  }
  wall('churchTrim', tx - h2 - 0.12, tz - h2 - 0.12, tx + h2 + 0.12, tz + h2 + 0.12, ly + LH - 0.08, ly + LH + 0.16);
  // Helm: unten ausgestellt, oben steil
  P.add('roofBerry', new THREE.CylinderGeometry(1.62, 2.55, 0.8, 4), tx, base + ly + LH + 0.54, tz, Math.PI / 4);
  P.add('roofBerry', new THREE.ConeGeometry(1.63, 3.4, 4), tx, base + ly + LH + 2.6, tz, Math.PI / 4);
  P.cyl('gold', tx, base + ly + LH + 4.1, tz, 0.08, 0.05, 0.7, 6);
  sign(P, tx, base + ly + LH + 5.1, tz, 0.36);
  // Die große Laterne: goldenes Gestell, warmes Glas, Flamme
  const gy = base + ly + 0.3;
  P.cyl('stoneDark', tx, base + ly, tz, 0.75, 0.7, 0.3, 8);
  P.cyl('gold', tx, gy, tz, 0.68, 0.62, 0.14, 8);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.3, 8), new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.62, depthWrite: false }));
  glass.position.set(tx, gy + 0.79, tz);
  P.extra.push(glass);
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    P.box('gold', tx + Math.sin(a) * 0.57, gy + 0.79, tz + Math.cos(a) * 0.57, 0.06, 1.34, 0.06, a);
  }
  P.add('gold', new THREE.ConeGeometry(0.72, 0.42, 8), tx, gy + 1.65, tz);
  flame(P, tx, gy + 0.5, tz, 0.3, 0.8);
  glow(P, tx, gy + 0.85, tz, 7, 0.5);

  // Seitenschiff hinter dem Turm
  wall('stoneDark', x0 + 1.0, z0 + 2.9, nx0, tz - h2, -0.3, 0.4);
  wall('churchStone', x0 + 1.1, z0 + 3, nx0, tz - h2, 0.4, 2.4);
  leanTo(P, nx0, x0 + 1.1, z0 + 3, tz - h2, base + 3.6, base + 2.4);
  for (const z of [z0 + 4.1, z0 + 5.4]) archWindow(P, storyTexture(4), x0 + 1.05, base + 0.75, z, 0.6, 1.35, Math.PI / 2, 0xd8d0c8);

  // Krankenstube im Osten
  const kx = x0 + s.w - 0.3, kz = z1 - 2.1;
  wall('stoneDark', nx1, z0 + 2.7, kx + 0.1, kz + 0.1, -0.3, 0.4);
  wall('churchStone', nx1, z0 + 2.8, kx, kz, 0.4, 2.3);
  wall('churchTrim', nx1, z0 + 2.74, kx + 0.06, kz + 0.06, 2.14, 2.3);
  leanTo(P, nx1, kx, z0 + 2.8, kz, base + 3.7, base + 2.3);
  archWindow(P, storyTexture(3), (nx1 + kx) / 2, base + 0.85, kz + 0.05, 0.72, 1.35, 0, 0xe2dcd4);
  for (const z of [z0 + 4, z0 + 5.4, z0 + 6.8]) archWindow(P, storyTexture(4), kx + 0.05, base + 0.75, z, 0.55, 1.2, Math.PI / 2, 0xd8d0c8);
  P.cyl('churchStone', kx - 0.75, base + 2.4, z0 + 3.7, 0.24, 0.22, 1.5, 8);
  P.cyl('stoneDark', kx - 0.75, base + 3.86, z0 + 3.7, 0.29, 0.29, 0.14, 8);

  // Strebepfeiler an den vorderen Ecken
  for (const x of [nx1 - 0.1]) {
    wall('churchTrim', x - 0.28, front - 0.1, x + 0.28, front + 0.42, 0, 2.7);
    P.box('churchTrim', x, base + 2.82, front + 0.16, 0.64, 0.12, 0.74, 0, 0.5);
  }

  // Heilkräutergarten vor der Krankenstube
  const hx0 = nx1 + 0.45, hz0 = kz + 0.45, hz1 = z1 - 0.15;
  wall('churchTrim', hx0, hz0, kx, hz1, 0, 0.26);
  wall('soilDark', hx0 + 0.13, hz0 + 0.13, kx - 0.13, hz1 - 0.13, 0.26, 0.3);
  let n = 0;
  for (let z = hz0 + 0.36; z < hz1 - 0.2; z += 0.38) for (let x = hx0 + 0.36; x < kx - 0.2; x += 0.36, n++) {
    P.add(n % 3 ? 'leaf' : 'leafDark', new THREE.IcosahedronGeometry(0.15 + rnd(x, z, 1) * 0.05, 0), x, base + 0.4, z);
    if (n % 2) P.add(`flower${n % 3}`, new THREE.IcosahedronGeometry(0.07, 0), x + 0.04, base + 0.58, z + 0.03);
  }
  if (s.label) {
    const m = woodSign(s.label, 0.42).mesh;
    m.position.set(cx + 3.6, base + 1.35, z1 - 0.02);
    P.extra.push(m);
    for (const k of [-0.7, 0.7]) P.box('woodDark', cx + 3.6 + k, base + 0.65, z1 - 0.08, 0.09, 1.3, 0.07);
  }
}

// ---------------------------------------------------------------- Innen

const HIGH = 5.2, LOW = 2.6;

/** Kirchenraum: hohe Nordwand mit Almas vier Fenstern und der Rosette; w bis zur Trennwand, `face` = Türspalte */
function nave(P: Parts, s: Structure): void {
  const x0 = s.x, z0 = s.y, x1 = s.x + s.w, z1 = s.y + s.h, door = x0 + (s.face ?? 7), cx = door + 0.5;
  const mid = x0 + (s.variant ?? s.w - 1);
  const B = (m: string, ax: number, az: number, bx: number, bz: number, a: number, b: number): void => P.block(m, ax, az, bx, bz, a, b);
  B('churchStone', x0, z0, mid + 1, z0 + 1, -0.2, HIGH);
  B('churchTrim', x0, z0, mid + 1.03, z0 + 1.08, HIGH - 0.02, HIGH + 0.2);
  if (mid + 1 < x1) {
    B('plaster0', mid + 1, z0, x1, z0 + 1, -0.2, LOW);
    B('churchTrim', mid + 1, z0, x1, z0 + 1.03, LOW, LOW + 0.1);
  }
  B('churchStone', x0, z0 + 1, x0 + 1, z1, -0.2, LOW);
  B('churchTrim', x0, z0 + 1, x0 + 1.03, z1, LOW, LOW + 0.1);
  B('plaster0', x1 - 1, z0 + 1, x1, z1, -0.2, LOW);
  B('churchTrim', x1 - 1.03, z0 + 1, x1, z1, LOW, LOW + 0.1);
  for (const [a, b] of [[x0, door], [door + 1, x1]]) {
    B('churchStone', a, z1 - 1, b, z1, -0.2, 0.45);
    B('churchTrim', a, z1 - 1.02, b, z1, 0.45, 0.52);
  }
  // Türpfosten mit kleinen Laternen obenauf
  for (const x of [door - 0.12, door + 1.12]) {
    B('churchTrim', x - 0.14, z1 - 1, x + 0.14, z1 - 0.72, 0, 1.5);
    P.box('iron', x, 1.53, z1 - 0.86, 0.26, 0.05, 0.26);
    lit(P, new THREE.BoxGeometry(0.18, 0.24, 0.18), 0xffd98a, x, 1.67, z1 - 0.86);
    P.add('iron', new THREE.ConeGeometry(0.18, 0.14, 4), x, 1.86, z1 - 0.86, Math.PI / 4);
  }
  // Sockel, Pilaster und Gewölberippen auf der Nordwand
  B('churchTrim', x0 + 1, z0 + 1, mid, z0 + 1.07, 0, 0.5);
  const wins = [cx - 4.95, cx - 3.0, cx + 3.0, cx + 4.95];
  for (const x of [cx - 5.95, cx - 3.97, cx - 1.95, cx + 1.95, cx + 3.97, cx + 5.95]) {
    B('churchTrim', x - 0.13, z0 + 1, x + 0.13, z0 + 1.17, 0, HIGH - 0.35);
    B('churchTrim', x - 0.22, z0 + 1, x + 0.22, z0 + 1.26, HIGH - 0.45, HIGH - 0.02);
  }
  wins.forEach((x, k) => {
    archWindow(P, storyTexture(k), x, 1.35, z0 + 1.04, 1.42, 3.26, 0, 0xffffff);
    // farbiges Licht, das durch das Fenster auf den Boden fällt
    const light = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 3.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: storyTexture(k), transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));
    light.position.set(x, 0.03, z0 + 3.1);
    P.extra.push(light);
  });
  const rose = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), new THREE.MeshBasicMaterial({ map: roseTexture(), alphaTest: 0.5 }));
  rose.position.set(cx, 3.72, z0 + 1.05);
  P.extra.push(rose);
  P.add('churchTrim', new THREE.TorusGeometry(1.21, 0.12, 6, 28), cx, 3.72, z0 + 1.05);
  // Pilaster und Banner an der Westwand, Fenster der Krankenstube
  for (let z = z0 + 5; z < z1 - 1; z += 3) B('churchTrim', x0 + 1, z - 0.15, x0 + 1.14, z + 0.15, 0, LOW);
  if (mid + 1 < x1) {
    B('wood', mid + 1, z0 + 1, x1 - 1, z0 + 1.05, 0, 0.8);
    B('wood', x1 - 1.05, z0 + 1, x1 - 1, z1 - 1, 0, 0.8);
  }
}

/** Trennwand zur Krankenstube, brusthoch, damit man von Süden hineinsieht */
function partition(P: Parts, s: Structure): void {
  P.block('churchTrim', s.x + 0.05, s.y, s.x + 0.9, s.y + s.h, 0, 0.16);
  // Schwelle im Durchgang
  if (s.face !== 4) P.block('churchTrim', s.x - 0.42, s.y + s.h, s.x + 0.6, s.y + s.h + 3, 0, 0.025);
  P.block('churchTrim', s.x - 0.42, s.y, s.x + 0.06, s.y + s.h, 0, 0.025);
  P.block('churchStone', s.x + 0.25, s.y, s.x + 0.75, s.y + s.h, 0, 1.2);
  P.block('churchTrim', s.x + 0.18, s.y, s.x + 0.82, s.y + s.h, 1.2, 1.32);
  const end = s.face === 4 ? s.y + 0.2 : s.y + s.h - 0.2;
  P.block('churchTrim', s.x + 0.15, end - 0.35, s.x + 0.85, end + 0.35, 0, 1.75);
  sign(P, s.x + 0.5, 2.05, end, 0.22);
}

/** Läufer vom Eingang bis zum Altar */
function carpet(P: Parts, s: Structure): void {
  P.block('berryCloth', s.x, s.y, s.x + s.w, s.y + s.h, 0.005, 0.025);
  for (const x of [s.x + 0.1, s.x + s.w - 0.1]) P.block('gold', x - 0.04, s.y, x + 0.04, s.y + s.h, 0.01, 0.032);
}

/** Altarstufen mit der ewigen Laterne: Almas eigene, eingefasst vom großen goldenen Ring */
function altar(P: Parts, s: Structure): void {
  const x0 = s.x, x1 = s.x + s.w, z1 = s.y + s.h, cx = (x0 + x1) / 2, cz = s.y + 0.95;
  P.block('churchStone', x0, s.y, x1, z1, 0, 0.14);
  P.block('churchTrim', x0 + 0.45, s.y, x1 - 0.45, z1 - 0.45, 0.14, 0.28);
  P.block('berryCloth', cx - 0.95, cz + 0.5, cx + 0.95, z1 - 0.45, 0.28, 0.3);
  // Altartisch mit beerenfarbenem Tuch
  P.block('churchStone', cx - 1.15, cz - 0.42, cx + 1.15, cz + 0.42, 0.28, 1.05);
  P.block('churchTrim', cx - 1.3, cz - 0.52, cx + 1.3, cz + 0.52, 1.05, 1.18);
  P.block('berryCloth', cx - 0.62, cz - 0.54, cx + 0.62, cz + 0.55, 0.5, 1.2);
  P.block('gold', cx - 0.62, cz + 0.55, cx + 0.62, cz + 0.57, 0.5, 0.58);
  sign(P, cx, 0.86, cz + 0.57, 0.15);
  // Großer Ring hinter der Laterne, mit kurzen Strahlen
  const ry = 2.25, rz = cz - 0.3;
  P.add('gold', new THREE.TorusGeometry(0.98, 0.085, 8, 36), cx, ry, rz);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    if (Math.sin(a) < -0.85) continue;
    P.box('gold', cx + Math.cos(a) * 1.2, ry + Math.sin(a) * 1.2, rz, k % 2 ? 0.2 : 0.32, 0.05, 0.05, 0, 0, a);
  }
  // Almas Laterne: alt, aus Eisen, mit Henkel
  const y = 1.2;
  P.cyl('iron', cx, y, cz, 0.36, 0.33, 0.1, 6);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.72, 6), new THREE.MeshBasicMaterial({ color: 0xffcf70, transparent: true, opacity: 0.45, depthWrite: false }));
  glass.position.set(cx, y + 0.46, cz);
  P.extra.push(glass);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    P.box('iron', cx + Math.sin(a) * 0.3, y + 0.46, cz + Math.cos(a) * 0.3, 0.04, 0.74, 0.04, a);
  }
  P.add('iron', new THREE.ConeGeometry(0.4, 0.3, 6), cx, y + 0.96, cz);
  P.add('iron', new THREE.TorusGeometry(0.12, 0.025, 5, 12), cx, y + 1.2, cz);
  flame(P, cx, y + 0.32, cz, 0.16, 0.44);
  glow(P, cx, y + 0.5, cz + 0.4, 4.2, 0.62);
  // Hohe Leuchter und Blumen an den Seiten
  for (const k of [-1, 1]) {
    const lx = cx + k * 2.1;
    P.cyl('gold', lx, 0.28, cz, 0.24, 0.16, 0.08, 8);
    P.cyl('gold', lx, 0.34, cz, 0.05, 0.05, 1.25, 6);
    P.cyl('gold', lx, 1.58, cz, 0.08, 0.2, 0.1, 8);
    P.cyl('clothLight', lx, 1.68, cz, 0.09, 0.08, 0.34, 7);
    flame(P, lx, 2.07, cz, 0.06, 0.2);
    glow(P, lx, 2.1, cz + 0.1, 1.2, 0.4);
    const fx = cx + k * 2.75;
    P.cyl('churchTrim', fx, 0.14, z1 - 0.8, 0.14, 0.22, 0.4, 8);
    P.add('leafDark', new THREE.IcosahedronGeometry(0.27, 0), fx, 0.72, z1 - 0.8);
    for (let j = 0; j < 7; j++) P.add(j % 2 ? 'flower0' : 'clothLight', new THREE.IcosahedronGeometry(0.09, 0), fx + Math.cos(j * 2.4) * 0.2, 0.84 + (j % 3) * 0.08, z1 - 0.8 + Math.sin(j * 2.4) * 0.2);
  }
}

/** Kirchenbank, Blick nach Norden, mit Liederbüchern; variant 1/2 = kleine Laterne am rechten/linken Ende (zum Mittelgang) */
function pew(P: Parts, s: Structure): void {
  const x0 = s.x + 0.06, x1 = s.x + s.w - 0.06, z = s.y + 0.5;
  P.block('wood', x0, z - 0.2, x1, z + 0.22, 0.42, 0.5);
  P.box('wood', (x0 + x1) / 2, 0.76, z + 0.27, x1 - x0, 0.6, 0.08, 0, 0.1);
  P.box('woodDark', (x0 + x1) / 2, 1.07, z + 0.3, x1 - x0 + 0.04, 0.07, 0.14);
  P.block('berryCloth', x0 + 0.1, z - 0.18, x1 - 0.1, z + 0.18, 0.5, 0.55);
  for (const x of [x0, x1]) {
    P.block('woodDark', x - 0.06, z - 0.26, x + 0.06, z + 0.34, 0, 0.72);
    P.block('woodDark', x - 0.06, z + 0.16, x + 0.06, z + 0.36, 0.72, 1.18);
    P.add('gold', new THREE.SphereGeometry(0.07, 7, 5), x, 1.23, z + 0.27);
  }
  if (s.variant) {
    const x = s.variant === 1 ? x1 : x0, y = 1.3;
    P.cyl('iron', x, y, z + 0.27, 0.12, 0.12, 0.04, 6);
    lit(P, new THREE.CylinderGeometry(0.09, 0.08, 0.22, 6), 0xffd98a, x, y + 0.15, z + 0.27);
    P.add('iron', new THREE.ConeGeometry(0.15, 0.13, 6), x, y + 0.32, z + 0.27);
    glow(P, x, y + 0.15, z + 0.35, 1.5, 0.42);
  }
  const k = Math.floor(rnd(s.x, s.y, 5) * (s.w - 1)) + 0.6;
  P.box('parchment', s.x + k, 0.58, z, 0.26, 0.05, 0.32, 0.3);
  P.box('berryDark', s.x + k, 0.615, z, 0.28, 0.03, 0.34, 0.3);
}

/** Lichterständer: Stufen voller kleiner Flammen, die Besucher angezündet haben */
function votives(P: Parts, s: Structure): void {
  for (let r = 0; r < 3; r++) {
    const y = 0.5 + r * 0.24, z = s.y + 0.8 - r * 0.24;
    P.block('iron', s.x + 0.08, z - 0.11, s.x + s.w - 0.08, z + 0.11, y - 0.04, y);
    for (let x = s.x + 0.24, k = 0; x < s.x + s.w - 0.15; x += 0.27, k++) {
      const v = rnd(x, r, 8);
      P.cyl(k % 3 === 1 ? 'berryCloth' : 'clothLight', x, y, z, 0.065, 0.065, 0.08 + v * 0.1, 7);
      if (v > 0.18) flame(P, x, y + 0.13 + v * 0.1, z, 0.04, 0.12);
    }
  }
  for (const x of [s.x + 0.12, s.x + s.w - 0.12]) P.box('iron', x, 0.5, s.y + 0.55, 0.05, 1.0, 0.05);
  glow(P, s.x + s.w / 2, 0.95, s.y + 0.8, 1.9, 0.38);
}

/** Bodenluke mit Treppe hinunter ins Gewölbe: ein Flügel offen, hier beginnt die Prüfung */
function hatch(P: Parts, s: Structure): void {
  const { x, y, w, h } = s;
  P.block('churchTrim', x, y, x + w, y + h, 0, 0.12);
  P.block('hole', x + 0.2, y + 0.2, x + w - 0.2, y + h - 0.2, 0.12, 0.13);
  // Stufen, nach unten dunkler (gemalt auf die Luke, der Boden selbst bleibt eben)
  const steps = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.4, h - 0.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    map: pixelTexture(32, 32, (g) => {
      for (let k = 0; k < 6; k++) {
        const c = mix([150, 138, 122], [18, 14, 16], k / 5);
        g.fillStyle = css(c);
        g.fillRect(k, 32 - (k + 1) * 5.4, 32 - k * 2, 5.4);
        g.fillStyle = css(mix(c, [0, 0, 0], 0.5));
        g.fillRect(k, 32 - (k + 1) * 5.4, 32 - k * 2, 1.4);
      }
    }),
  }));
  steps.position.set(x + w / 2, 0.14, y + h / 2);
  P.extra.push(steps);
  // Aufgeklappter Flügel an der Westseite
  P.box('door', x + 0.1, 0.62, y + h / 2, 0.1, 1.05, h - 0.35, 0, 0, 0.16);
  for (const z of [y + 0.45, y + h - 0.45]) P.box('iron', x + 0.17, 0.62, z, 0.05, 1.0, 0.1, 0, 0, 0.16);
  P.add('iron', new THREE.TorusGeometry(0.1, 0.025, 5, 10).rotateY(Math.PI / 2), x + 0.14, 0.85, y + h / 2);
}

/** Krankenbett, Kopfende an der Ostwand; variant wählt die Decke */
function sickbed(P: Parts, s: Structure): void {
  const x0 = s.x + 0.05, x1 = s.x + s.w - 0.02, z0 = s.y + 0.06, z1 = s.y + s.h - 0.06;
  P.block('wood', x0, z0, x1, z1, 0.24, 0.36);
  for (const x of [x0 + 0.06, x1 - 0.06]) for (const z of [z0 + 0.06, z1 - 0.06]) P.box('woodDark', x, 0.2, z, 0.1, 0.4, 0.1);
  P.block('woodDark', x1 - 0.1, z0, x1, z1, 0.3, 0.95);
  P.block('woodDark', x0, z0, x0 + 0.08, z1, 0.3, 0.62);
  P.block('clothLight', x0 + 0.08, z0 + 0.05, x1 - 0.1, z1 - 0.05, 0.36, 0.52);
  const cloth = ['berryCloth', 'cloth1', 'cloth2', 'cloth3'][(s.variant ?? 0) % 4];
  P.block(cloth, x0 + 0.06, z0 + 0.02, x1 - 0.75, z1 - 0.02, 0.4, 0.57);
  P.block('clothLight', x1 - 0.92, z0 + 0.02, x1 - 0.72, z1 - 0.02, 0.42, 0.585);
  P.box('sail', x1 - 0.36, 0.6, (z0 + z1) / 2, 0.42, 0.16, 0.6, 0, 0, 0.12);
}

/** Nachttisch mit Schüssel oder kleiner Laterne */
function nightstand(P: Parts, s: Structure): void {
  const x = s.x + 0.6, z = s.y + 0.5;
  P.block('woodDark', x - 0.26, z - 0.26, x + 0.26, z + 0.26, 0, 0.56);
  P.block('plank', x - 0.31, z - 0.31, x + 0.31, z + 0.31, 0.56, 0.62);
  if (s.variant) {
    P.add('clothLight', new THREE.CylinderGeometry(0.2, 0.12, 0.13, 10), x, 0.69, z);
    P.cyl('potBlue', x, 0.73, z, 0.17, 0.17, 0.03, 10);
  } else {
    P.cyl('iron', x, 0.62, z, 0.13, 0.13, 0.04, 6);
    lit(P, new THREE.CylinderGeometry(0.09, 0.09, 0.2, 6), 0xffd98a, x, 0.76, z);
    P.add('iron', new THREE.ConeGeometry(0.14, 0.12, 6), x, 0.92, z);
    glow(P, x, 0.78, z + 0.1, 1.3, 0.4);
  }
}

export const CHURCH_BUILDERS: Partial<Record<Structure['kind'], (P: Parts, s: Structure, base: number) => void>> = {
  church, nave, partition, carpet, altar, pew, votives, hatch, sickbed, nightstand,
};
