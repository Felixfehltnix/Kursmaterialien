// Symbole der Fertigkeiten und Menüknöpfe: gemalte Pixelbilder (32 × 32) statt Emojis. Jedes hat einen farbigen,
// zum Rand hin dunklen Grund und darauf klare Formen mit Licht von links oben und dunkler Kontur.

type RGB = [number, number, number];
type P = [number, number];
const N = 32;

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Farbstufen von dunkel nach hell; v 0–1 */
const ramp = (...cs: string[]) => {
  const list = cs.map(hex);
  return (v: number): RGB => list[Math.max(0, Math.min(list.length - 1, Math.floor(v * list.length)))];
};
const STEEL = ramp('#3d4a63', '#6d7f9c', '#a9bcd2', '#dfeaf4', '#ffffff');
const GOLD = ramp('#6b3d12', '#a8691c', '#dfa032', '#f8d465', '#fff3b8');
const LEATHER = ramp('#3a2114', '#643a20', '#8e5a30');
const FIRE = ramp('#a3200c', '#d9420f', '#f57a18', '#fdb52e', '#ffe978', '#fffbe0');
const RED = ramp('#5c0d18', '#96182a', '#cf2f3c', '#ee5f5a', '#ffaaa0');
const HERB = ramp('#14532e', '#1f7a3f', '#37a855', '#7fd884');
const LINEN = ramp('#a08c70', '#cdbb9a', '#ece0c6', '#fffaf0');

const inPoly = (x: number, y: number, pts: P[]): boolean => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
/** Lage zu einer Strecke: t entlang (0–1), d mit Vorzeichen quer dazu */
const along = (x: number, y: number, a: P, b: P): { t: number; d: number } => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
  return { t: ((x - a[0]) * dx + (y - a[1]) * dy) / (l * l), d: ((x - a[0]) * dy - (y - a[1]) * dx) / l };
};

class Paint {
  readonly px: (RGB | null)[] = Array(N * N).fill(null);
  constructor(inner: string, outer: string) {
    const a = hex(inner), b = hex(outer);
    this.each((x, y) => {
      const d = Math.hypot(x - 15, y - 13) / 21;
      // grobe Stufen mit leichtem Raster, damit der Grund gemalt wirkt
      const q = Math.floor((d + ((x + y) % 2) * 0.05) * 6) / 6;
      return mix(a, b, Math.min(1, q));
    });
  }
  each(f: (x: number, y: number) => RGB | null): void {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const c = f(x + 0.5, y + 0.5);
      if (c) this.px[y * N + x] = c;
    }
  }
  /** Form malen; `line` = Farbe der Kontur rundum (null = ohne) */
  shape(f: (x: number, y: number) => RGB | null, line: string | null = '#140c12'): void {
    const on = Array.from({ length: N * N }, (_, i) => f((i % N) + 0.5, Math.floor(i / N) + 0.5));
    const L = line ? hex(line) : null;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (on[i]) this.px[i] = on[i];
      else if (L && ((x > 0 && on[i - 1]) || (x < N - 1 && on[i + 1]) || (y > 0 && on[i - N]) || (y < N - 1 && on[i + N]))) this.px[i] = L;
    }
  }
  /** Schwert vom Knauf (a) zur Spitze (b); w = halbe Klingenbreite */
  sword(a: P, b: P, w: number, guard: number): void {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const g0 = 0.24, at = (x: number, y: number) => along(x, y, a, b);
    // Klinge mit Hohlkehle: eine Seite hell, die andere dunkel
    this.shape((x, y) => {
      const { t, d } = at(x, y);
      if (t < g0 || t > 1) return null;
      const half = Math.min(w, (1 - t) * len * 0.62);
      if (Math.abs(d) > half) return null;
      return Math.abs(d) < 0.5 && t < 0.82 && w > 1.5 ? STEEL(0.3) : STEEL(d > 0 ? 0.5 : 0.86);
    });
    this.shape((x, y) => {
      const { t, d } = at(x, y);
      return t >= 0.05 && t < g0 && Math.abs(d) < 1.15 ? LEATHER(Math.floor(t * len * 0.8) % 2 ? 0.4 : 0.9) : null;
    });
    this.shape((x, y) => {
      const { t, d } = at(x, y);
      const k = Math.abs(t - g0) * len;
      return (k < 1.25 && Math.abs(d) < guard) || Math.hypot(x - a[0], y - a[1]) < 1.7 ? GOLD(d < 0 ? 0.75 : 0.5) : null;
    });
  }
  /** Flammenzunge: Fußpunkt, Spitze, Breite */
  flame(foot: P, tip: P, w: number, heat = 0): void {
    this.shape((x, y) => {
      const { t, d } = along(x, y, foot, tip);
      if (t < -0.12 || t > 1) return null;
      const bend = Math.sin(t * 4.2 + foot[0]) * w * 0.32;
      const half = w * Math.pow(1 - Math.max(0, t), 0.75) * (t < 0 ? 0.8 : 1);
      const e = Math.abs(d - bend) / half;
      return e < 1 ? FIRE(0.08 + (1 - e) * 0.85 - t * 0.28 + heat) : null;
    }, null);
  }
}

const DRAW: Record<string, () => Paint> = {
  // Kreuzweise gewickelter Verband mit grünem Kreuz
  firstAid: () => {
    const p = new Paint('#4f9fb0', '#10303c');
    for (const [a, b] of [[[4, 27], [28, 5]], [[4, 5], [28, 27]]] as [P, P][]) {
      p.shape((x, y) => {
        const { t, d } = along(x, y, a, b);
        if (t < 0 || t > 1 || Math.abs(d) > 4) return null;
        if (Math.abs(d) < 3 && (Math.floor(t * 16) + Math.round(d)) % 4 === 0) return LINEN(0.3);
        return LINEN(d < -2.4 ? 0.95 : d > 2.4 ? 0.3 : 0.7);
      });
    }
    p.shape((x, y) => (Math.abs(x - 16) < 6.2 && Math.abs(y - 16) < 6.2 && Math.abs(x - 16) + Math.abs(y - 16) < 10 ? LINEN(x + y < 26 ? 0.95 : 0.72) : null));
    p.shape((x, y) => {
      const dx = Math.abs(x - 16), dy = Math.abs(y - 16);
      return (dx < 1.6 && dy < 4.6) || (dy < 1.6 && dx < 4.6) ? HERB(x + y < 31 ? 0.7 : 0.4) : null;
    }, null);
    return p;
  },
  // Eine blanke Klinge mit Lichtblitz
  schwertkunde: () => {
    const p = new Paint('#4f86c6', '#0f1a38');
    p.sword([6, 26], [27, 4], 2.1, 5);
    spark(p, 22, 9, 4.5);
    return p;
  },
  // Zwei gekreuzte Zweihänder
  zweihandkunde: () => {
    const p = new Paint('#8a6ac0', '#1b1034');
    p.sword([26, 28], [4, 3], 2.5, 5.5);
    p.sword([6, 28], [28, 3], 2.5, 5.5);
    return p;
  },
  // Klinge fährt herab, darunter birst der Boden
  wuchtschlag: () => {
    const p = new Paint('#d9682a', '#3a0c0e');
    // Schwungbogen
    p.shape((x, y) => {
      const r = Math.hypot(x - 24, y - 24), a = Math.atan2(y - 24, x - 24);
      return r > 17 && r < 22 && a < -1.6 ? FIRE(0.45 + (r - 17) / 9) : null;
    }, null);
    // Zackenstern am Aufschlag
    const star: P[] = Array.from({ length: 18 }, (_, i) => {
      const a = (i / 18) * Math.PI * 2 + 0.2, r = i % 2 ? 4.4 : 9.5 + ((i * 7) % 5) * 0.6;
      return [11 + Math.cos(a) * r, 22 + Math.sin(a) * r];
    });
    p.shape((x, y) => (inPoly(x, y, star) ? FIRE(1 - Math.hypot(x - 11, y - 22) / 13) : null), '#4a0d08');
    p.sword([28, 4], [10, 23], 2.6, 5);
    return p;
  },
  // Gehörnter Helm mit glühenden Augen
  herausfordern: () => {
    const p = new Paint('#c43a3a', '#2a0610');
    for (let k = 0; k < 9; k++) {
      const a = Math.PI + (k / 8) * Math.PI;
      p.shape((x, y) => {
        const { t, d } = along(x, y, [16 + Math.cos(a) * 11, 17 + Math.sin(a) * 11], [16 + Math.cos(a) * 17, 17 + Math.sin(a) * 17]);
        return t > 0 && t < 1 && Math.abs(d) < 0.9 * (1 - t) + 0.3 ? FIRE(0.6) : null;
      }, null);
    }
    for (const s of [-1, 1]) {
      const horn: P[] = [[16 + s * 7, 15], [16 + s * 12, 12.5], [16 + s * 13.5, 4], [16 + s * 9.8, 9], [16 + s * 6, 10]];
      p.shape((x, y) => (inPoly(x, y, horn) ? LINEN(y < 8 ? 0.95 : (x - 16) * s > 10 ? 0.3 : 0.62) : null));
    }
    const helm: P[] = [[8, 12], [11, 7.5], [16, 6], [21, 7.5], [24, 12], [24, 21], [20.5, 28], [17.6, 24], [14.4, 24], [11.5, 28], [8, 21]];
    p.shape((x, y) => (inPoly(x, y, helm) ? (Math.abs(x - 16) < 1.1 ? GOLD(0.6) : STEEL(x < 12 ? 0.55 : x < 16 ? 0.35 : 0.12)) : null));
    for (const s of [-1, 1]) {
      const eye: P[] = [[16 + s * 1.8, 18.4], [16 + s * 6.8, 14.6], [16 + s * 6.4, 18.4], [16 + s * 3.4, 19.8]];
      p.shape((x, y) => (inPoly(x, y, eye) ? FIRE(y > 17.6 ? 0.95 : 0.62) : null), '#1a0408');
    }
    return p;
  },
  // Schwert in einem Kranz aus Feuer
  flammenstoss: () => {
    const p = new Paint('#8c2410', '#1e0508');
    for (const [fx, tx, ty, w] of [[5, 2, 9, 3.6], [27, 30, 9, 3.6], [9, 8, 2, 4.4], [23, 24, 2, 4.4]] as const) p.flame([fx, 29], [tx, ty], w);
    p.flame([16, 31], [16, 1], 7);
    p.sword([16, 29], [16, 3], 2.3, 5.5);
    for (const [fx, tx, ty, w] of [[8, 6, 17, 3.6], [24, 26, 17, 3.6], [13, 12, 21, 3], [19.5, 20.5, 22, 3]] as const) p.flame([fx, 31], [tx, ty], w, 0.12);
    return p;
  },
  // Schild mit goldenem Rand, von dem Funken abprallen
  standhaft: () => {
    const p = new Paint('#d8b04a', '#33210c');
    const shield = (k: number): P[] => [[16, 16 - 13 * k], [16 + 11 * k, 16 - 9.5 * k], [16 + 10.4 * k, 16 + 3 * k], [16 + 6.5 * k, 16 + 9.5 * k], [16, 16 + 13.6 * k], [16 - 6.5 * k, 16 + 9.5 * k], [16 - 10.4 * k, 16 + 3 * k], [16 - 11 * k, 16 - 9.5 * k]];
    p.shape((x, y) => (inPoly(x, y, shield(1)) ? GOLD(x + y < 27 ? 0.85 : x > 20 ? 0.3 : 0.55) : null));
    const blue = ramp('#142a5c', '#21488c', '#3d74c2', '#78abe8');
    p.shape((x, y) => (inPoly(x, y, shield(0.76)) ? blue(x < 16 ? (y < 12 ? 0.95 : 0.6) : y < 14 ? 0.4 : 0.1) : null), '#4a2a0a');
    p.shape((x, y) => ((Math.abs(x - 16) < 1.3 && y > 8 && y < 24) || (Math.abs(y - 14) < 1.3 && Math.abs(x - 16) < 6) ? GOLD(x + y < 31 ? 0.85 : 0.55) : null), null);
    p.shape((x, y) => (Math.hypot(x - 16, y - 14) < 2.9 ? GOLD(x + y < 29 ? 0.95 : 0.45) : null));
    spark(p, 25, 7, 4.5);
    return p;
  },
  // Kräftiges Herz mit Naht, aus dem Lebenskraft aufsteigt
  zaeheerholung: () => {
    const p = new Paint('#4fa35a', '#0c2a1c');
    p.shape((x, y) => {
      const u = (x - 16) / 11.2, v = (17 - y) / 10.6;
      const q = u * u + v * v - 1;
      if (q * q * q - u * u * v * v * v * 1.15 > 0) return null;
      return RED(0.62 - (x + y - 30) * 0.024 + (Math.hypot(x - 10.5, y - 11) < 2.6 ? 0.4 : 0));
    });
    p.shape((x, y) => {
      const { t, d } = along(x, y, [11, 23], [22, 11]);
      if (t < 0 || t > 1) return null;
      return Math.abs(d) < 0.6 || (Math.abs(d) < 2.6 && Math.floor(t * 15) % 3 === 1) ? LINEN(0.8) : null;
    }, null);
    const green = ramp('#2f9a3c', '#8df07a', '#eaffd0');
    for (const [cx, cy, s] of [[26, 7, 3.4], [5, 25, 2.6]] as const) p.shape((x, y) => ((Math.abs(x - cx) < s * 0.36 && Math.abs(y - cy) < s) || (Math.abs(y - cy) < s * 0.36 && Math.abs(x - cx) < s) ? green(0.6) : null), '#0b3315');
    return p;
  },
};

const rect = (x0: number, y0: number, x1: number, y1: number) => (x: number, y: number): boolean => x > x0 && x < x1 && y > y0 && y < y1;

// ---- Heiler: Laternenlicht in Gold und Beere, dazu die Bilder der Dinge im Krankenlager
const BERRY = ramp('#4a1530', '#7a2a4c', '#b04474', '#e884ac');
const AIR = ramp('#2c5a78', '#5c9cc0', '#a4dcf0', '#eefcff');
const DUSK = ramp('#2a1c48', '#4a3a78', '#7c66b8', '#b8a4ec');
/** Schein aus feinen Strahlen */
const rays = (p: Paint, cx: number, cy: number, n: number, r0: number, r1: number, off = 0): void => {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + off;
    p.shape((x, y) => { const { t, d } = along(x, y, [cx + Math.cos(a) * r0, cy + Math.sin(a) * r0], [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1]); return t > 0 && t < 1 && Math.abs(d) < 1.15 * (1 - t) + 0.35 ? GOLD(0.95 - t * 0.35) : null; }, null);
  }
};
/** Laterne: Dach, Glas mit Flamme, Boden */
const lantern = (p: Paint, cx: number, cy: number, s: number): void => {
  p.shape((x, y) => { const r = Math.hypot(x - cx, y - (cy - 10.5 * s)); return r < 2.6 * s && r > 1.3 * s ? GOLD(0.6) : null; });
  p.shape((x, y) => (Math.abs(x - cx) < 5 * s && y > cy - 5 * s && y < cy + 6 * s ? FIRE(0.98 - Math.hypot(x - cx, y - cy - s) / (11 * s)) : null));
  for (const q of [-5, 5]) p.shape((x, y) => (Math.abs(x - cx - q * s) < 0.8 && y > cy - 5 * s && y < cy + 6 * s ? GOLD(0.4) : null), null);
  p.shape((x, y) => { const v = (y - (cy - 9 * s)) / (4.5 * s); return v > 0 && v < 1 && Math.abs(x - cx) < (1.5 + 5.6 * v) * s ? GOLD(x < cx ? 0.85 : 0.45) : null; });
  p.shape((x, y) => (Math.abs(x - cx) < 6.6 * s && y > cy + 6 * s && y < cy + 8.6 * s ? GOLD(x < cx ? 0.75 : 0.35) : null));
};
const hoop = (p: Paint, cx: number, cy: number, rx: number, ry: number, w: number, c: (v: number) => RGB): void => p.shape((x, y) => { const q = Math.hypot((x - cx) / rx, (y - cy) / ry); return Math.abs(q - 1) < w / rx ? c(x + y < cx + cy ? 0.9 : 0.5) : null; });

Object.assign(DRAW, {
  // Herz, in dem ein Licht brennt
  heilen: () => {
    const p = new Paint('#d89a48', '#40181c');
    rays(p, 16, 15, 12, 10, 16, 0.13);
    p.shape((x, y) => {
      const u = (x - 16) / 10.4, v = (17 - y) / 9.8, q = u * u + v * v - 1;
      return q * q * q - u * u * v * v * v * 1.15 > 0 ? null : BERRY(0.72 - (x + y - 30) * 0.03 + (Math.hypot(x - 11, y - 11) < 2.4 ? 0.4 : 0));
    });
    p.flame([16, 23], [16, 8], 4, 0.15);
    return p;
  },
  // Schild mit Laternenring
  schutzsegen: () => {
    const p = new Paint('#a85a7c', '#2a0e20');
    const sh = (k: number): P[] => [[16, 16 - 13 * k], [16 + 10.5 * k, 16 - 9 * k], [16 + 10 * k, 16 + 3 * k], [16 + 6 * k, 16 + 9.5 * k], [16, 16 + 13.4 * k], [16 - 6 * k, 16 + 9.5 * k], [16 - 10 * k, 16 + 3 * k], [16 - 10.5 * k, 16 - 9 * k]];
    p.shape((x, y) => (inPoly(x, y, sh(1)) ? LINEN(x + y < 28 ? 0.9 : x > 20 ? 0.3 : 0.6) : null));
    p.shape((x, y) => (inPoly(x, y, sh(0.76)) ? BERRY(x < 16 ? 0.6 : 0.3) : null), '#3a1226');
    hoop(p, 16, 15, 5, 5, 1.3, GOLD);
    p.shape((x, y) => (Math.hypot(x - 16, y - 15) < 2.2 ? FIRE(0.85) : null), null);
    return p;
  },
  // Streitkolben
  keulenkunde: () => {
    const p = new Paint('#6f86a8', '#141a30');
    p.shape((x, y) => { const { t, d } = along(x, y, [6, 27], [20, 12]); return t > 0 && t < 1 && Math.abs(d) < 1.5 ? LEATHER(d < 0 ? 0.95 : 0.5) : null; });
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; p.shape((x, y) => { const { t, d } = along(x, y, [21.5 + Math.cos(a) * 5, 10.5 + Math.sin(a) * 5], [21.5 + Math.cos(a) * 9.4, 10.5 + Math.sin(a) * 9.4]); return t > 0 && t < 1 && Math.abs(d) < 1.8 * (1 - t) + 0.3 ? STEEL(0.6) : null; }); }
    p.shape((x, y) => { const r = Math.hypot(x - 21.5, y - 10.5); return r < 6.2 ? STEEL(0.85 - Math.hypot(x - 19.5, y - 8.5) / 11) : null; });
    p.shape((x, y) => (Math.hypot(x - 21.5, y - 10.5) < 2 ? GOLD(0.8) : null));
    p.shape((x, y) => (Math.hypot(x - 5.6, y - 27.4) < 2.4 ? GOLD(0.6) : null));
    return p;
  },
  // Licht fällt in offene Hände
  segen: () => {
    const p = new Paint('#e0a840', '#4a1c34');
    rays(p, 16, 11, 10, 5.5, 13, 0.3);
    p.shape((x, y) => (Math.hypot(x - 16, y - 11) < 5 ? FIRE(1 - Math.hypot(x - 15, y - 10) / 9) : null));
    for (const s of [-1, 1]) p.shape((x, y) => {
      const u = (x - 16) * s;
      return u > 0.7 && u < 12 && y > 20 + (u - 3) * -0.55 + Math.max(0, 4 - u) * 0.7 && y < 28.5 - u * 0.55 ? LINEN(s < 0 ? 0.8 : 0.5) : null;
    }, '#5a3020');
    return p;
  },
  // Stiefel mit Feder
  beschwingen: () => {
    const p = new Paint('#7cb86a', '#123020');
    const boot: P[] = [[13, 8], [20, 8], [20.5, 19], [27, 22], [28, 26.5], [13, 26.5]];
    p.shape((x, y) => (inPoly(x, y, boot) ? (y < 11 ? GOLD(0.7) : LEATHER(x < 17 ? 0.95 : 0.6)) : null));
    p.shape((x, y) => (x > 12.5 && x < 28.6 && y > 26 && y < 28.4 ? LEATHER(0.2) : null));
    for (const [k, l] of [[0, 11], [1, 9], [2, 7]]) p.shape((x, y) => { const { t, d } = along(x, y, [14, 13 + k * 3.6], [14 - l, 6.5 + k * 4.6]); return t > 0 && t < 1 && Math.abs(d) < 2.3 * Math.sin(Math.min(1, t * 1.2 + 0.15) * Math.PI * 0.9) + 0.3 ? LINEN(d > 0 ? 0.95 : 0.6) : null; });
    return p;
  },
  // Fußfessel mit Kugel
  bleibeine: () => {
    const p = new Paint('#6a5a9c', '#150f2c');
    hoop(p, 10, 9, 6, 5, 1.7, STEEL);
    for (const [x0, y0] of [[14.5, 13], [17, 15.6], [19, 18]] as P[]) hoop(p, x0, y0, 2.3, 2.3, 0.9, STEEL);
    p.shape((x, y) => (Math.hypot(x - 20.5, y - 22) < 7 ? DUSK(0.95 - Math.hypot(x - 18, y - 19) / 9.5) : null));
    return p;
  },
  // Drei Kerzen, ein gemeinsamer Schein
  gebet: () => {
    const p = new Paint('#c8784a', '#38101e');
    hoop(p, 16, 13, 12.5, 9.5, 0.7, GOLD);
    for (const [cx, top, w] of [[8, 17, 2.4], [24, 17, 2.4], [16, 13.5, 3]] as const) {
      p.shape((x, y) => (Math.abs(x - cx) < w && y > top && y < 28 ? LINEN(x < cx - 0.6 ? 0.95 : x < cx + 1 ? 0.7 : 0.3) : null));
      p.flame([cx, top], [cx, top - 9], w * 0.95, 0.15);
    }
    return p;
  },
  // Klarer Tropfen
  laeutern: () => {
    const p = new Paint('#4aa0c4', '#0c2440');
    p.shape((x, y) => {
      const r = Math.hypot(x - 16, y - 19.5), v = (y - 3) / 14;
      return r < 8.6 || (v > 0 && v < 1 && Math.abs(x - 16) < v * v * 7.6) ? AIR(0.9 - Math.hypot(x - 13, y - 16) / 13) : null;
    });
    p.shape((x, y) => (Math.hypot(x - 12.6, y - 18.5) < 1.9 ? [255, 255, 255] : null), null);
    spark(p, 25, 8, 4);
    spark(p, 6, 13, 2.8);
    return p;
  },
  // Strahl von oben
  lichtstrahl: () => {
    const p = new Paint('#5a4a8c', '#140c2c');
    p.shape((x, y) => { const { t, d } = along(x, y, [26, -2], [12, 23]); return t < 1 && Math.abs(d) < 5 - t * 1.4 ? FIRE(0.98 - Math.abs(d) * 0.15) : null; }, '#a85a18');
    rays(p, 12, 23, 9, 3, 10, 0.2);
    p.shape((x, y) => (Math.hypot(x - 12, y - 23) < 4 ? [255, 252, 232] : null), '#f8c050');
    return p;
  },
  // Laterne im Dunkeln
  laternenschein: () => {
    const p = new Paint('#8c5a30', '#10101e');
    rays(p, 16, 17, 14, 9, 15.5);
    lantern(p, 16, 17, 1.05);
    return p;
  },
  // Haus mit erleuchtetem Fenster
  heimweg: () => {
    const p = new Paint('#4a5a94', '#10142e');
    p.shape((x, y) => (rect(7, 15, 25, 28)(x, y) ? LINEN(x < 13 ? 0.7 : 0.45) : null));
    p.shape((x, y) => (y > 5 && y < 16 && Math.abs(x - 16) < (y - 4) * 1.12 ? BERRY(x < 16 ? 0.75 : 0.4) : null));
    p.shape((x, y) => (rect(13, 18, 19, 28)(x, y) || Math.hypot(x - 16, y - 18.5) < 3 ? FIRE(0.95 - (y - 16) * 0.025) : null));
    spark(p, 25, 6, 3.6);
    return p;
  },
  // Ovales Tor aus Licht
  lichttor: () => {
    // wie im Spiel: spitzer blauer Lichtriss mit Sog und heller Mitte
    const p = new Paint('#5a5f9c', '#12122e');
    const mix = (k: number): [number, number, number] => { const q = Math.max(0, Math.min(1, k)); return q < 0.5 ? [22 + 116 * q, 44 + 260 * q, 128 + 230 * q] : [80 + 340 * (q - 0.5), 174 + 160 * (q - 0.5), 243 + 24 * (q - 0.5)]; };
    const rim = (y: number): number => 9.6 * Math.max(0, 1 - ((y - 16) / 14.5) ** 2) ** 0.8;
    p.shape((x, y) => (Math.abs(x - 16) < rim(y) ? [150, 226, 255] : null));
    p.shape((x, y) => {
      if (Math.abs(x - 16) > rim(y) - 1.6 || Math.abs(y - 16) > 12) return null;
      const r = Math.hypot(x - 16, (y - 16) * 0.65), a = Math.atan2((y - 16) * 0.65, x - 16);
      return mix(0.22 + 0.3 * Math.sin(a * 2 + r * 0.95) + Math.exp(-r * r * 0.11) * 0.9);
    }, null);
    return p;
  },
  // Ruhige Luft unter einer Kuppel, ein Pfeil prallt ab
  stilleluft: () => {
    const p = new Paint('#5c98b8', '#10263c');
    p.shape((x, y) => (Math.hypot(x - 14, (y - 26) * 1.02) < 12.5 && y < 26 ? AIR(0.2 + Math.hypot(x - 14, y - 26) / 20) : null));
    for (const [y0, w] of [[16, 5], [20, 8], [23.6, 6]]) p.shape((x, y) => (Math.abs(x - 14) < w && Math.abs(y - y0 - Math.sin(x * 0.8) * 0.8) < 0.75 ? [255, 255, 255] : null), null);
    p.shape((x, y) => { const { t, d } = along(x, y, [30, 3], [22, 13]); return t > 0 && t < 1 && Math.abs(d) < (t > 0.68 ? (1 - t) * 8 : 0.9) ? (t > 0.68 ? STEEL(0.7) : LEATHER(0.9)) : null; });
    return p;
  },
  // ---- Krankenlager
  need_wasser: () => {
    const p = new Paint('#4f90b8', '#102844');
    p.shape((x, y) => { const r = Math.hypot(x - 24, y - 16); return r < 5.4 && r > 3 ? AIR(0.3) : null; });
    p.shape((x, y) => (y > 7 && y < 28 && Math.abs(x - 14.5) < 5 + 4.2 * Math.sin(Math.max(0, (y - 9) / 19) * Math.PI * 0.85) ? AIR(x < 11 ? 0.75 : x < 17 ? 0.45 : 0.15) : null));
    p.shape((x, y) => (Math.hypot((x - 14.5) / 5.6, (y - 7.5) / 2.3) < 1 ? [225, 248, 255] : null));
    return p;
  },
  need_decke: () => {
    const p = new Paint('#b0607c', '#301020');
    for (const [k, y0] of [[2, 21], [1, 15], [0, 9]]) p.shape((x, y) => (rect(4 + k * 0.4, y0, 28 - k * 0.4, y0 + 6.6)(x, y) ? (k === 1 ? LINEN(x < 9 ? 0.95 : 0.6) : BERRY(x < 9 ? 0.9 : y < y0 + 2 ? 0.65 : 0.4)) : null));
    return p;
  },
  need_verband: () => {
    const p = new Paint('#5a9c74', '#0f2c22');
    p.shape((x, y) => (rect(14, 20, 30, 26)(x, y) ? LINEN(y < 22 ? 0.9 : 0.5) : null));
    p.shape((x, y) => { const r = Math.hypot(x - 14, y - 16); return r < 10.4 ? LINEN(Math.floor(r * 0.9) % 2 ? 0.95 : 0.45) : null; });
    p.shape((x, y) => (Math.hypot(x - 14, y - 16) < 2.4 ? LEATHER(0.4) : null));
    return p;
  },
  need_tee: () => {
    const p = new Paint('#c07a3c', '#38180c');
    p.shape((x, y) => { const r = Math.hypot(x - 23.5, y - 19); return r < 5 && r > 2.8 ? LINEN(0.4) : null; });
    p.shape((x, y) => (y > 14 && y < 28 && Math.abs(x - 14) < 9 - Math.max(0, y - 21) * 0.75 ? LINEN(x < 10 ? 0.95 : x < 17 ? 0.7 : 0.35) : null));
    p.shape((x, y) => (Math.hypot((x - 14) / 7.6, (y - 14.4) / 2.3) < 1 ? HERB(0.5) : null));
    for (const cx of [10, 16]) p.shape((x, y) => (y > 3 && y < 11 && Math.abs(x - cx - Math.sin(y * 0.9) * 1.4) < 0.9 ? [255, 250, 236] : null), null);
    return p;
  },
});

const PARCH = ramp('#9c7440', '#cfa766', '#ecd3a0', '#faeccb');
const ground = (): Paint => new Paint('#7a5a3c', '#2c1c12');

/** Menüknöpfe neben der Skillleiste, alle auf dunklem Leder */
const MENU: Record<string, () => Paint> = {
  // Lagerfeuer: hinsetzen und ausruhen
  sit: () => {
    const p = ground();
    for (const [a, b] of [[[5, 22], [27, 28]], [[27, 22], [5, 28]]] as [P, P][]) p.shape((x, y) => {
      const { t, d } = along(x, y, a, b);
      return t > 0 && t < 1 && Math.abs(d) < 2 ? (t < 0.07 || t > 0.93 ? PARCH(0.6) : LEATHER(d > 0.4 ? 0.95 : 0.5)) : null;
    });
    p.flame([10, 23], [8, 9], 3.6);
    p.flame([22, 23], [24, 10], 3.6);
    p.flame([16, 25], [16, 2], 6.4, 0.08);
    return p;
  },
  // Schriftrolle mit Wertebalken
  stats: () => {
    const p = ground();
    const sheet = rect(7, 5, 25, 27);
    p.shape((x, y) => (sheet(x, y) ? PARCH(x + y < 22 ? 0.95 : x > 22 ? 0.4 : 0.7) : null));
    for (const y0 of [5, 27]) p.shape((x, y) => (Math.abs(y - y0) < 2.3 && x > 4 && x < 28 ? (x < 6 || x > 26 ? GOLD(0.5) : PARCH(y < y0 - 0.6 ? 0.95 : y < y0 + 1 ? 0.6 : 0.2)) : null));
    for (const [y0, w, col] of [[11, 12, RED(0.5)], [15.5, 8, [70, 130, 210]], [20, 10, [70, 160, 80]]] as [number, number, RGB][]) p.shape((x, y) => (y > y0 - 1.5 && y < y0 + 1.5 && x > 10 && x < 10 + w ? col : null), '#5a3a1c');
    return p;
  },
  // Lederrucksack mit goldener Schnalle
  inventory: () => {
    const p = ground();
    const hide = ramp('#5e2f14', '#8a4a20', '#b86c30', '#dc9550');
    p.shape((x, y) => { const r = Math.hypot(x - 16, y - 7); return r > 2.4 && r < 4.6 && y < 9 ? hide(0.4) : null; });
    p.shape((x, y) => (Math.abs(x - 16) < 10 - Math.max(0, 11 - y) * 0.8 && y > 6 && y < 28.5 - Math.max(0, Math.abs(x - 16) - 8) * 1.5 ? hide(x < 11 ? 0.9 : x < 20 ? 0.6 : 0.3) : null));
    p.shape((x, y) => (Math.abs(x - 16) < 10 - Math.max(0, 11 - y) * 0.8 && y > 6 && y < 16 - Math.abs(x - 16) * 0.12 ? hide(x + y < 21 ? 0.95 : x < 21 ? 0.7 : 0.4) : null), '#3a1a0a');
    p.shape((x, y) => (rect(10, 19, 22, 26)(x, y) ? hide(y < 21 ? 0.85 : 0.5) : null), '#3a1a0a');
    p.shape((x, y) => (rect(13.9, 13, 18.1, 19)(x, y) ? GOLD(x + y < 31 ? 0.9 : 0.5) : null));
    return p;
  },
  // Zauberbuch mit Edelstein
  skills: () => {
    const p = ground();
    const cover = ramp('#1f1650', '#37288a', '#5644bd', '#8874e8');
    p.shape((x, y) => (rect(8, 5, 27, 29)(x, y) ? PARCH(Math.floor(y) % 2 ? 0.55 : 0.9) : null));
    p.shape((x, y) => (rect(5, 3, 25, 26)(x, y) ? cover(x < 8 ? 0.2 : x + y < 18 ? 0.9 : x + y < 36 ? 0.6 : 0.35) : null));
    for (const [cx, cy, sx, sy] of [[9, 4, 1, 1], [24, 4, -1, 1], [9, 25, 1, -1], [24, 25, -1, -1]]) p.shape((x, y) => { const a = (x - cx) * sx, b = (y - cy) * sy; return a > -0.6 && b > -0.6 && a + b < 4.6 ? GOLD(0.65) : null; }, null);
    p.shape((x, y) => (Math.abs(x - 16.5) + Math.abs(y - 14.5) < 6 ? GOLD(x + y < 31 ? 0.85 : 0.5) : null));
    p.shape((x, y) => (Math.abs(x - 16.5) + Math.abs(y - 14.5) < 3.6 ? (x + y < 30 ? [170, 255, 245] : [40, 190, 200]) : null), '#1a3a50');
    return p;
  },
  // Gefaltete Karte mit Weg und Kreuz
  world: () => {
    const p = ground();
    const fold = (x: number): number => (x < 11.5 ? (x - 4) * 0.35 : x < 20 ? 2.6 - (x - 11.5) * 0.31 : (x - 20) * 0.35);
    const on = (x: number, y: number): boolean => x > 4 && x < 28 && y > 5 + fold(x) && y < 24.5 + fold(x);
    p.shape((x, y) => {
      if (!on(x, y)) return null;
      const v = y - fold(x);
      if (Math.hypot(x - 8, v - 9.5) < 3.4) return [96, 160, 84];
      if (v > 20 - Math.sin(x * 0.7) * 1.2 && x > 14) return [84, 156, 206];
      return PARCH(x < 11.5 ? 0.8 : x < 20 ? 0.6 : 0.95);
    });
    p.shape((x, y) => { const q = 19 - (x - 7) * 0.62 + Math.sin(x * 0.8) * 1.4 + fold(x); return x > 7 && x < 19.5 && Math.abs(y - q) < 0.9 && Math.floor(x) % 4 < 2 ? [120, 70, 34] : null; }, null);
    p.shape((x, y) => { const a = x - 22.5, b = y - 10.5; return Math.abs(a) < 3 && Math.abs(b) < 3 && (Math.abs(a - b) < 1.3 || Math.abs(a + b) < 1.3) ? RED(0.5) : null; }, '#5c0d18');
    return p;
  },
  // Zahnrad aus Stahl und Gold
  options: () => {
    const p = ground();
    p.shape((x, y) => {
      const r = Math.hypot(x - 16, y - 16), a = Math.atan2(y - 16, x - 16);
      return r < (Math.cos(a * 8) > 0 ? 12.6 : 9.4) && r > 4 ? STEEL(x + y < 26 ? 0.9 : x + y < 34 ? 0.55 : 0.25) : null;
    });
    p.shape((x, y) => { const r = Math.hypot(x - 16, y - 16); return r > 3.6 && r < 6.4 ? GOLD(x + y < 30 ? 0.85 : 0.5) : null; });
    return p;
  },
};

/** Vierzackiger Lichtblitz */
function spark(p: Paint, cx: number, cy: number, r: number): void {
  p.shape((x, y) => {
    const dx = Math.abs(x - cx), dy = Math.abs(y - cy);
    return Math.sqrt(dx) + Math.sqrt(dy) < Math.sqrt(r) ? (dx + dy < r * 0.4 ? [255, 255, 255] : [255, 246, 196]) : null;
  }, null);
}

const cache = new Map<string, HTMLCanvasElement>();
function source(id: string): HTMLCanvasElement {
  let c = cache.get(id);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  // unbekannte Fertigkeit: schlichter Lichtblitz
  const draw = DRAW[id] ?? MENU[id];
  const p = draw?.() ?? new Paint('#7a86a8', '#1a2038');
  if (!draw) spark(p, 16, 16, 13);
  p.px.forEach((px, i) => px && img.data.set([px[0], px[1], px[2], 255], i * 4));
  g.putImageData(img, 0, 0);
  cache.set(id, c);
  return c;
}

/** Das Bild selbst (für Flächen in der Welt) */
export const skillIconCanvas = (id: string): HTMLCanvasElement => source(id);

const urls = new Map<string, string>();
/** Bild einer Fertigkeit oder eines Menüknopfs als Markup */
export function skillIconHtml(id: string): string {
  let u = urls.get(id);
  if (!u) urls.set(id, (u = source(id).toDataURL()));
  return `<img class="skill-img" src="${u}" alt="" draggable="false">`;
}
