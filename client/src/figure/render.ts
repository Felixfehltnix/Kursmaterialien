// Pixel-Renderer für Figuren: Ein kleines 3D-Gerüst aus Kugeln und Ellipsoiden wird für eine
// Blickrichtung direkt in Pixel umgesetzt – mit Farbstufen je Material, farbigen Konturen,
// Trennlinien zwischen Körperteilen, kleinem Schlagschatten und schlichten Augen.

export type Vec3 = [number, number, number];

export const SW = 96; // Spritebreite (breit genug für lange Waffen im Schwung)
export const SH = 100; // Spritehöhe
export const OX = 48; // Fußpunkt x
export const OY = 95; // Fußpunkt y

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const norm = (v: Vec3): Vec3 => {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};
export const add = (p: Vec3, d: Vec3, s: number): Vec3 => [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const rotY = (p: Vec3, a: number): Vec3 => {
  const c = Math.cos(a), s = Math.sin(a);
  return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
};
/** Drehung um die z-Achse (Rollen um die Längsachse). */
export const rotZ = (p: Vec3, a: number): Vec3 => {
  const c = Math.cos(a), si = Math.sin(a);
  return [p[0] * c - p[1] * si, p[0] * si + p[1] * c, p[2]];
};

// ---------------------------------------------------------------- Farben

type RGB = [number, number, number];

function shiftHue(h: number, target: number, amt: number): number {
  const d = ((target - h + 540) % 360) - 180;
  return (h + Math.sign(d) * Math.min(Math.abs(d), amt) + 360) % 360;
}

function hslRgb(h: number, s: number, l: number): RGB {
  s /= 100;
  l /= 100;
  const k = (n: number): number => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number): number => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

/** Sechs Stufen: 0 Kontur, 1 tiefer Schatten, 2 Schatten, 3 Grundton, 4 Licht, 5 Glanz. Schatten kühler, Lichter wärmer. */
export function ramp(h: number, s: number, l: number, k = 1): RGB[] {
  const T: [number, number, number][] = [[26, 8, 0], [16, 5, -25], [8, 3, -13], [0, 0, 0], [-8, -4, 10], [-14, -10, 19]];
  return T.map(([sh, ds, dl], i) =>
    hslRgb(
      sh > 0 ? shiftHue(h, 250, sh * k) : shiftHue(h, 55, -sh * k),
      clamp(s + ds * k, 0, 100),
      clamp(i === 0 ? l * (0.3 + 0.12 * (1 - k)) : l + dl * (0.7 + 0.3 * k), 4, 96),
    ),
  );
}

export interface Material {
  r: RGB[];
  /** Glanzstufe erlaubt (Haar, Metall, Leder) */
  shine?: boolean;
  /** Kanten zu anderen Materialien abdunkeln (Kleidungsränder) */
  edge?: boolean;
}

// ---------------------------------------------------------------- Bausteine

export type MatSpec = string | ((p: Vec3) => string);

export type Prim =
  | { t: 's'; c: Vec3; r: number; m: MatSpec; g: number }
  | { t: 'e'; c: Vec3; R: Vec3; m: MatSpec; g: number; clip?: ((p: Vec3) => boolean) | null; yaw?: number; roll?: number };

export interface Fx {
  smear?: { samples: { hand: Vec3; cd: Vec3 }[]; len: number } | null;
  star?: Vec3 | null;
  streaks?: { from: Vec3; to: Vec3 } | null;
}

export interface Figure {
  prims: Prim[];
  eyes: { p: Vec3; c: Vec3 }[];
  mats: Record<string, Material>;
  anchor: number;
  weaponG: Set<number>;
  fx: Fx;
  lash?: boolean;
  /**
   * Augenart: 'stroke' schlichte Striche (Spielfiguren), 'big' große Augen mit Lichtpunkt,
   * 'shut' zugekniffen, 'none' keine. Gegner nutzen die übrigen Arten.
   */
  eyeStyle?: 'stroke' | 'big' | 'shut' | 'squint' | 'none';
  /** Material, auf dem Augen sitzen dürfen (Standard: Haut) */
  eyeMat?: string;
  /** Augen und Mund in doppelter Größe (große Gegner) */
  eyeScale?: number;
  /** Kleiner Mund bei Gegnern: Punkt auf der Oberfläche und Mittelpunkt für die Blickrichtung */
  mouth?: { p: Vec3; c: Vec3 };
}

export type SpriteCanvas = HTMLCanvasElement & { fx?: HTMLCanvasElement; anchor?: number };

const N4: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const norm3 = (x: number, y: number, z: number): Vec3 => norm([x, y, z]);
// Licht von links oben; in den Ansichten nach rechts von vorn oben, damit das Gesicht hell bleibt
const LIGHTS: Vec3[] = [norm3(-0.5, 0.72, 0.55), norm3(0.1, 0.7, 0.7), norm3(0.42, 0.68, 0.6), norm3(-0.2, 0.75, 0.6), norm3(-0.5, 0.72, 0.55)];

/** Rendert eine Figur in Ansicht 0–4 (vorn, schräg vorn, Seite, schräg hinten, hinten; alle nach rechts gewandt). */
export interface RenderOpts {
  /** Bildpixel je Figurenpixel (Symbole) */
  zoom?: number;
  /** Fußpunkt y im Bild (Standard 95) */
  originY?: number;
  /** Bildgröße und Fußpunkt x – für große Gegner (Standard 64 × 100, Fußpunkt 32) */
  w?: number;
  h?: number;
  originX?: number;
}

export function renderSprite(fig: Figure, view: number, opts: RenderOpts = {}): SpriteCanvas {
  const W = opts.w ?? SW, H = opts.h ?? SH, OXL = opts.originX ?? OX;
  // Zoom: wie viele Bildpixel ein Figurenpixel bekommt. Für Symbole wird direkt in Zielgröße
  // gerendert statt nachträglich hochskaliert – so bleibt jedes Pixel scharf.
  const Z = opts.zoom ?? 1;
  const OYZ = opts.originY ?? (opts.h ? H - (SH - OY) : OY);
  const a = (view * Math.PI) / 4, ca = Math.cos(a), sa = Math.sin(a);
  const rot = (p: Vec3): Vec3 => [p[0] * ca + p[2] * sa, p[1], -p[0] * sa + p[2] * ca];
  const inv = (p: Vec3): Vec3 => [p[0] * ca - p[2] * sa, p[1], p[0] * sa + p[2] * ca];
  view = clamp(Math.round(view), 0, 4);
  const LIGHT = LIGHTS[view];
  const N = W * H;
  const depth = new Float32Array(N).fill(-1e9);
  const lam = new Float32Array(N);
  const mat = new Int16Array(N).fill(-1);
  const grp = new Int16Array(N);
  const keys: string[] = [];
  const idx = (k: string): number => {
    let i = keys.indexOf(k);
    if (i < 0) {
      keys.push(k);
      i = keys.length - 1;
    }
    return i;
  };
  const dirC = inv([0, 0, -1]);

  for (const P of fig.prims) {
    if (P.t === 's') {
      const v = rot(P.c), r = P.r, cx = OXL + v[0] * Z, cy = OYZ - v[1] * Z, rp = r * Z;
      for (let j = Math.floor(cy - rp); j <= Math.ceil(cy + rp); j++) {
        if (j < 0 || j >= H) continue;
        for (let i = Math.floor(cx - rp); i <= Math.ceil(cx + rp); i++) {
          if (i < 0 || i >= W) continue;
          const dx = (i + 0.5 - cx) / Z, dy = (cy - (j + 0.5)) / Z, d2 = dx * dx + dy * dy;
          if (d2 > r * r) continue;
          const dz = Math.sqrt(r * r - d2), z = v[2] + dz, k = j * W + i;
          if (z <= depth[k]) continue;
          const key = typeof P.m === 'function' ? P.m(inv([v[0] + dx, v[1] + dy, z])) : P.m;
          depth[k] = z;
          lam[k] = (dx * LIGHT[0] + dy * LIGHT[1] + dz * LIGHT[2]) / r;
          mat[k] = idx(key);
          grp[k] = P.g;
        }
      }
    } else {
      // flache Ellipsoide (eine Achse ~0) würden durch null teilen und das Bild schwärzen
      if (Math.min(P.R[0], P.R[1], P.R[2]) < 0.05) continue;
      const v = rot(P.c), R = P.R, rm = Math.max(R[0], R[1], R[2]) * Z, cx = OXL + v[0] * Z, cy = OYZ - v[1] * Z;
      // Lage des Ellipsoids: erst um die Längsachse (z) gerollt, dann um die Hochachse gedreht
      const yaw = P.yaw ?? 0, roll = P.roll ?? 0;
      const toL = (v: Vec3): Vec3 => (roll ? rotZ(rotY(v, -yaw), -roll) : rotY(v, -yaw));
      const toW = (v: Vec3): Vec3 => (roll ? rotY(rotZ(v, roll), yaw) : rotY(v, yaw));
      const dL = toL(dirC);
      const e: Vec3 = [dL[0] / R[0], dL[1] / R[1], dL[2] / R[2]];
      const A = e[0] * e[0] + e[1] * e[1] + e[2] * e[2];
      for (let j = Math.floor(cy - rm); j <= Math.ceil(cy + rm); j++) {
        if (j < 0 || j >= H) continue;
        for (let i = Math.floor(cx - rm); i <= Math.ceil(cx + rm); i++) {
          if (i < 0 || i >= W) continue;
          const o = inv([(i + 0.5 - OXL) / Z, (OYZ - (j + 0.5)) / Z, 200]);
          const oL = toL(sub(o, P.c));
          const q: Vec3 = [oL[0] / R[0], oL[1] / R[1], oL[2] / R[2]];
          const Bq = 2 * (q[0] * e[0] + q[1] * e[1] + q[2] * e[2]);
          const C = q[0] * q[0] + q[1] * q[1] + q[2] * q[2] - 1;
          const disc = Bq * Bq - 4 * A * C;
          if (disc < 0) continue;
          const t = (-Bq - Math.sqrt(disc)) / (2 * A), z = 200 - t, k = j * W + i;
          if (z <= depth[k]) continue;
          const p = add(o, dirC, t);
          if (P.clip && P.clip(p)) continue;
          const pl = add(oL, dL, t);
          const n = rot(norm(toW([pl[0] / (R[0] * R[0]), pl[1] / (R[1] * R[1]), pl[2] / (R[2] * R[2])])));
          const key = typeof P.m === 'function' ? P.m(p) : P.m;
          depth[k] = z;
          lam[k] = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
          mat[k] = idx(key);
          grp[k] = P.g;
        }
      }
    }
  }

  const d = new Uint8ClampedArray(N * 4);
  const put = (k: number, c: RGB): void => {
    d[k * 4] = c[0];
    d[k * 4 + 1] = c[1];
    d[k * 4 + 2] = c[2];
    d[k * 4 + 3] = 255;
  };
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      if (mat[k] < 0) continue;
      const m = fig.mats[keys[mat[k]]];
      const z = depth[k], v = lam[k];
      let t = v > 0.8 ? 5 : v > 0.5 ? 4 : v > 0.12 ? 3 : v > -0.3 ? 2 : 1;
      if (!m.shine && t === 5) t = 4;
      const occ = (di: number, dj: number): boolean => {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0) return false;
        const q = jj * W + ii;
        return mat[q] >= 0 && depth[q] > z + 3;
      };
      if (occ(-1, -1) || occ(-1, -2) || occ(0, -2) || occ(-2, -2)) t = Math.max(1, t - 1);
      let line = false, edge = false;
      for (const [di, dj] of N4) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue;
        const q = jj * W + ii;
        if (mat[q] < 0) continue;
        if (grp[q] !== grp[k] && depth[q] > z + 1.6) line = true;
        else if (mat[q] !== mat[k] && m.edge && Math.abs(depth[q] - z) < 2.5) edge = true;
      }
      if (line) t = 0;
      else if (edge) t = Math.max(1, t - 2);
      put(k, m.r[t]);
    }

  // Augen: schlichte dunkle Striche, das abgewandte kürzer; bei weiblichen Figuren ein Wimpernstrich
  for (const e of fig.eyes) {
    const cn = rot(sub(e.p, e.c));
    const nz = cn[2] / Math.hypot(cn[0], cn[1], cn[2]);
    if (nz < 0.3) continue;
    const v = rot(e.p), i = Math.floor(OXL + v[0] * Z), j = Math.floor(OYZ - v[1] * Z);
    const k = j * W + i;
    if (k < 0 || k >= N || mat[k] < 0 || keys[mat[k]] !== (fig.eyeMat ?? 'skin') || Math.abs(depth[k] - v[2]) > 3) continue;
    const r = fig.mats.eye.r;
    const style = fig.eyeStyle ?? 'stroke';
    if (style === 'none') continue;
    // Gegner-Augen als kleines Pixelmuster; bei großen Gegnern jedes Pixel als 2 × 2-Block
    const ES = fig.eyeScale ?? 1;
    const dot = (dx: number, dy: number, c: RGB): void => {
      for (let a = 0; a < ES; a++) for (let b = 0; b < ES; b++) {
        const x = i + dx * ES + a, y = j + dy * ES + b;
        if (x >= 0 && y >= 0 && x < W && y < H) put(y * W + x, c);
      }
    };
    if (style === 'squint') {
      // zusammengekniffen wie bei einem Treffer: > und <, die Spitze zeigt zur Gesichtsmitte
      const inner = v[0] > rot(e.c)[0] ? -1 : 1;
      dot(-inner, -1, r[0]);
      dot(0, 0, r[0]);
      dot(-inner, 1, r[0]);
      continue;
    }
    if (style === 'shut') {
      // zugekniffen: kurzer waagerechter Strich
      dot(0, 0, r[0]);
      dot(v[0] > rot(e.c)[0] ? 1 : -1, 0, r[0]);
      continue;
    }
    if (style === 'big') {
      // große, glänzende Augen: zwei Pixel breit, drei hoch, Lichtpunkt oben zur Lichtseite
      if (nz > 0.55) {
        const WHITE: RGB = [255, 253, 244];
        dot(0, -1, WHITE);
        dot(1, -1, r[0]);
        dot(0, 0, r[0]);
        dot(1, 0, r[0]);
        dot(0, 1, r[1]);
        dot(1, 1, r[1]);
      } else [r[0], r[0], r[1]].forEach((c, ri) => dot(0, ri - 1, c));
      continue;
    }
    (nz > 0.55 ? [r[0], r[0], r[1]] : [r[0], r[1]]).forEach((c, ri) => put((j - 1 + ri) * W + i, c));
    if (fig.lash && nz > 0.55) {
      const outer = v[0] > rot(e.c)[0] ? 1 : -1;
      put((j - 1) * W + i + outer, r[0]);
    }
  }

  // Mund (nur bei Gegnern): ein kleines Lächeln aus drei Pixeln
  if (fig.mouth && fig.eyeStyle !== 'none') {
    const cn = rot(sub(fig.mouth.p, fig.mouth.c));
    const nz = cn[2] / Math.hypot(cn[0], cn[1], cn[2]);
    const v = rot(fig.mouth.p), i = Math.floor(OXL + v[0] * Z), j = Math.floor(OYZ - v[1] * Z);
    const k = j * W + i;
    if (nz > 0.45 && k >= 0 && k < N && mat[k] >= 0 && keys[mat[k]] === (fig.eyeMat ?? 'skin')) {
      const r = fig.mats.eye.r;
      const ES = fig.eyeScale ?? 1;
      for (const [dx, dy, c] of [[-1, 0, r[1]], [0, 1, r[0]], [1, 0, r[1]]] as [number, number, RGB][])
        for (let a = 0; a < ES; a++) for (let b = 0; b < ES; b++) put((j + dy * ES + b) * W + i + dx * ES + a, c);
    }
  }

  // Außenkontur: dunkelste Stufe des Nachbarmaterials, auf der Lichtseite eine Stufe heller
  const out = new Uint8ClampedArray(d);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      if (mat[k] >= 0) continue;
      let src = -1, lit = true;
      for (const [di, dj] of N4) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue;
        const q = jj * W + ii;
        if (mat[q] < 0) continue;
        if (src < 0) src = q;
        if (di < 0 || dj < 0) lit = false;
      }
      if (src < 0) continue;
      const c = fig.mats[keys[mat[src]]].r[lit ? 1 : 0];
      out[k * 4] = c[0];
      out[k * 4 + 1] = c[1];
      out[k * 4 + 2] = c[2];
      out[k * 4 + 3] = 255;
    }
  const cv = canvas(W, H) as SpriteCanvas;
  cv.getContext('2d')!.putImageData(new ImageData(out, W, H), 0, 0);
  if (fig.fx.smear || fig.fx.streaks || fig.fx.star) {
    cv.fx = renderFx(fig, rot, (k) => mat[k] >= 0 && fig.weaponG.has(grp[k]), W, H, OXL, OYZ);
  }
  return cv;
}

export function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// ---------------------------------------------------------------- Comic-Effekte

/** Helle Wischspur mit Speedlines, Trefferstern und Stich- bzw. Pfeil-Linien als eigene Ebene. */
function renderFx(fig: Figure, rot: (p: Vec3) => Vec3, isWeapon: (k: number) => boolean, W: number, H: number, OXL: number, OYL: number): HTMLCanvasElement {
  const d = new Uint8ClampedArray(W * H * 4);
  const pr = (p: Vec3): [number, number] => {
    const v = rot(p);
    return [OXL + v[0], OYL - v[1]];
  };
  const mask = new Uint8Array(W * H);
  const inPoly = (x: number, y: number, P: [number, number][]): boolean => {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
    }
    return c;
  };
  const fillPoly = (P: [number, number][]): void => {
    const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
    for (let j = Math.max(0, Math.floor(Math.min(...ys))); j <= Math.min(H - 1, Math.ceil(Math.max(...ys))); j++)
      for (let i = Math.max(0, Math.floor(Math.min(...xs))); i <= Math.min(W - 1, Math.ceil(Math.max(...xs))); i++)
        if (inPoly(i + 0.5, j + 0.5, P)) mask[j * W + i] = 1;
  };
  const line = (a: [number, number], b: [number, number], cb: (x: number, y: number, n: number) => void): void => {
    let x0 = Math.floor(a[0]), y0 = Math.floor(a[1]);
    const x1 = Math.floor(b[0]), y1 = Math.floor(b[1]);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy, n = 0;
    for (let guard = 0; guard < 400; guard++) {
      cb(x0, y0, n++);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  };
  const put = (i: number, j: number, c: RGB): void => {
    if (i < 0 || j < 0 || i >= W || j >= H) return;
    const k = j * W + i;
    if (isWeapon(k)) return;
    d[k * 4] = c[0];
    d[k * 4 + 1] = c[1];
    d[k * 4 + 2] = c[2];
    d[k * 4 + 3] = 255;
  };
  const { smear, star, streaks } = fig.fx;
  if (smear) {
    // Band entlang der Spitzenbahn im Bildraum, zur Hand hin versetzt und zum Ende hin dicker
    const S = smear.samples, n = S.length - 1;
    const tip = S.map((s) => pr(add(s.hand, s.cd, smear.len)));
    const grip = S.map((s) => pr(s.hand));
    const inner = tip.map((t, i): [number, number] => {
      const a = tip[Math.max(0, i - 1)], b = tip[Math.min(n, i + 1)];
      let nx = -(b[1] - a[1]), ny = b[0] - a[0];
      const l = Math.hypot(nx, ny) || 1;
      nx /= l;
      ny /= l;
      if (nx * (grip[i][0] - t[0]) + ny * (grip[i][1] - t[1]) < 0) {
        nx = -nx;
        ny = -ny;
      }
      const w = lerp(1, 6.5, Math.pow(i / n, 0.8));
      return [t[0] + nx * w, t[1] + ny * w];
    });
    fillPoly([...tip, ...inner.slice().reverse()]);
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        if (!mask[j * W + i]) continue;
        let border = false;
        for (const [di, dj] of N4) {
          const ii = i + di, jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= W || jj >= H || !mask[jj * W + ii]) border = true;
        }
        put(i, j, border ? [168, 206, 240] : [255, 252, 240]);
      }
    for (const fr of [1.7, 2.3]) {
      const pts = tip.map((t, i): [number, number] => [lerp(t[0], inner[i][0], fr), lerp(t[1], inner[i][1], fr)]);
      for (let i = Math.floor(n * 0.25); i < n; i++)
        line(pts[i], pts[i + 1], (x, y, c) => {
          if ((c + i) % 4 !== 3) put(x, y, [214, 232, 250]);
        });
    }
  }
  if (star) {
    const [cx, cy] = pr(star).map(Math.floor);
    const rays: [number, number, number][] = [[1, 0, 5], [-1, 0, 5], [0, 1, 5], [0, -1, 5], [1, 1, 3], [-1, 1, 3], [1, -1, 3], [-1, -1, 3]];
    for (const [dx, dy, l] of rays)
      for (let s = 1; s <= l; s++) put(cx + dx * s, cy + dy * s, s <= 1 ? [255, 255, 255] : s <= 3 ? [255, 240, 150] : [255, 206, 84]);
    put(cx, cy, [255, 255, 255]);
  }
  if (streaks) {
    const a = pr(streaks.from), b = pr(streaks.to);
    for (const [off, gap] of [[0, 5], [-2, 3], [2, 4]])
      line([a[0], a[1] + off], [b[0], b[1] + off], (x, y, c) => {
        if (c % gap !== gap - 1) put(x, y, off === 0 ? [255, 252, 240] : [200, 226, 250]);
      });
  }
  const c = canvas(W, H);
  c.getContext('2d')!.putImageData(new ImageData(d, W, H), 0, 0);
  return c;
}
