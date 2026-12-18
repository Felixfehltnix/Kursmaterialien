// Prozedural gezeichnete Pixel-Sprites. Jede Figur hat ein Bogen-Bild (Sprite-Sheet)
// mit festen Rahmen; die Darstellung wählt Ansicht, Pose und Bild daraus aus.

export const FRAME_W = 32;
export const FRAME_H = 48;

export type View = 'front' | 'side' | 'back';
export type Pose = 'idle' | 'walk' | 'attack' | 'sit' | 'hurt' | 'dead';

/** Anzahl Bilder pro Pose */
export const POSE_FRAMES: Record<Pose, number> = { idle: 2, walk: 4, attack: 3, sit: 1, hurt: 2, dead: 1 };
const POSES: Pose[] = ['idle', 'walk', 'attack', 'sit', 'hurt', 'dead'];
const VIEWS: View[] = ['front', 'side', 'back'];
const MAX_FRAMES = 4;

export interface SpriteSheet {
  canvas: HTMLCanvasElement;
  cols: number;
  rows: number;
  /** Zeile und Spalte eines Bildes */
  cell(view: View, pose: Pose, frame: number): { col: number; row: number };
}

function sheetLayout(): Omit<SpriteSheet, 'canvas'> {
  const rows = VIEWS.length * POSES.length;
  return {
    cols: MAX_FRAMES,
    rows,
    cell(view, pose, frame) {
      const row = VIEWS.indexOf(view) * POSES.length + POSES.indexOf(pose);
      return { col: frame % POSE_FRAMES[pose], row };
    },
  };
}

type Painter = (g: Pen, view: View, pose: Pose, frame: number) => void;

/** Kleiner Pixel-Stift, der in einen Rahmen des Bogens zeichnet. */
class Pen {
  ox = 0;
  oy = 0;
  constructor(readonly ctx: CanvasRenderingContext2D) {}
  rect(x: number, y: number, w: number, h: number, c: string): void {
    this.ctx.fillStyle = c;
    this.ctx.fillRect(this.ox + Math.round(x), this.oy + Math.round(y), Math.round(w), Math.round(h));
  }
  px(x: number, y: number, c: string): void {
    this.rect(x, y, 1, 1, c);
  }
  /** Gefüllte Ellipse, Pixel für Pixel */
  ellipse(cx: number, cy: number, rx: number, ry: number, c: string): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) this.px(x, y, c);
      }
    }
  }
}

function buildSheet(paint: Painter): SpriteSheet {
  const layout = sheetLayout();
  const canvas = document.createElement('canvas');
  canvas.width = layout.cols * FRAME_W;
  canvas.height = layout.rows * FRAME_H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const pen = new Pen(ctx);
  for (const view of VIEWS) {
    for (const pose of POSES) {
      for (let f = 0; f < POSE_FRAMES[pose]; f++) {
        const { col, row } = layout.cell(view, pose, f);
        pen.ox = col * FRAME_W;
        pen.oy = row * FRAME_H;
        paint(pen, view, pose, f);
        outline(ctx, pen.ox, pen.oy);
      }
    }
  }
  return { canvas, ...layout };
}

/** Dunkle Kontur um alle gefüllten Pixel eines Rahmens – macht die Figuren lesbar. */
function outline(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  const img = ctx.getImageData(ox, oy, FRAME_W, FRAME_H);
  const d = img.data;
  const filled = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < FRAME_W && y < FRAME_H && d[(y * FRAME_W + x) * 4 + 3] > 0;
  const out: number[] = [];
  for (let y = 0; y < FRAME_H; y++) {
    for (let x = 0; x < FRAME_W; x++) {
      if (filled(x, y)) continue;
      if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) out.push(x, y);
    }
  }
  for (let i = 0; i < out.length; i += 2) {
    const p = (out[i + 1] * FRAME_W + out[i]) * 4;
    d[p] = 38;
    d[p + 1] = 30;
    d[p + 2] = 34;
    d[p + 3] = 255;
  }
  ctx.putImageData(img, ox, oy);
}

// ---------------------------------------------------------------------------
// Novice: kleine Abenteurerin/kleiner Abenteurer in Leinenhemd mit Lederweste und Holzknüppel
// ---------------------------------------------------------------------------

const hsl = (h: number, s: number, l: number): string => `hsl(${h} ${s}% ${l}%)`;

export function noviceSheet(hue: number): SpriteSheet {
  const hair = hsl(hue, 45, 38);
  const hairHi = hsl(hue, 50, 52);
  const hairDark = hsl(hue, 40, 26);
  const skin = '#f2cfac';
  const skinShade = '#d9ab86';
  const shirt = '#e3d5b3';
  const shirtShade = '#c4b28b';
  const vest = '#8a5a35';
  const vestDark = '#6a4226';
  const pants = '#5f6f80';
  const pantsDark = '#4a5868';
  const boots = '#4d3424';
  const club = '#9a6a3c';
  const clubDark = '#6e4825';

  return buildSheet((g, view, pose, f) => {
    if (pose === 'dead') {
      // Liegend (für später)
      g.ellipse(16, 40, 11, 4, shirt);
      g.ellipse(7, 39, 5, 4, hair);
      return;
    }
    const sitting = pose === 'sit';
    const bob = pose === 'walk' ? (f % 2 === 1 ? -1 : 0) : pose === 'idle' && f === 1 ? 1 : 0;
    const hurt = pose === 'hurt' ? (f === 0 ? 1 : -1) : 0;
    const baseY = sitting ? 7 : 0;
    const top = 4 + bob + baseY;

    // Beine und Stiefel
    if (sitting) {
      if (view === 'side') {
        g.rect(10, 37, 12, 4, pants);
        g.rect(20, 38, 5, 4, boots);
      } else {
        g.rect(9, 37, 6, 4, pants);
        g.rect(17, 37, 6, 4, pants);
        g.rect(8, 40, 6, 3, boots);
        g.rect(18, 40, 6, 3, boots);
      }
    } else {
      const step = pose === 'walk' ? [0, 2, 0, -2][f] : 0;
      if (view === 'side') {
        g.rect(13 + step, 31 + bob, 4, 9 - bob, pantsDark);
        g.rect(15 - step, 31 + bob, 4, 9 - bob, pants);
        g.rect(13 + step, 39, 5, 3, boots);
        g.rect(15 - step, 39, 5, 3, boots);
      } else {
        const l = step > 0 ? 1 : 0;
        const r = step < 0 ? 1 : 0;
        g.rect(11, 31 + bob, 4, 8 - l - bob, pants);
        g.rect(17, 31 + bob, 4, 8 - r - bob, pants);
        g.rect(10, 38 - l, 5, 3, boots);
        g.rect(17, 38 - r, 5, 3, boots);
      }
    }

    // Körper: Hemd und Weste
    const bodyY = top + 15;
    g.rect(10 + hurt, bodyY, 12, 13, shirt);
    g.rect(10 + hurt, bodyY + 10, 12, 3, shirtShade);
    if (view === 'front') {
      g.rect(10 + hurt, bodyY, 3, 11, vest);
      g.rect(19 + hurt, bodyY, 3, 11, vest);
      g.rect(10 + hurt, bodyY + 9, 12, 2, vestDark); // Gürtel
      g.px(15 + hurt, bodyY + 9, '#d6b25e');
    } else if (view === 'back') {
      g.rect(10 + hurt, bodyY, 12, 10, vest);
      g.rect(10 + hurt, bodyY + 9, 12, 2, vestDark);
    } else {
      g.rect(11 + hurt, bodyY, 9, 10, vest);
      g.rect(10 + hurt, bodyY + 9, 12, 2, vestDark);
    }

    // Arme und Waffe
    const swing = pose === 'attack' ? f : -1;
    if (view === 'side') {
      if (swing >= 0) {
        // Ausholen, Schlag, Nachschwung
        const ang = [-2.2, -0.6, 0.6][swing];
        const sx = 16 + hurt;
        const sy = bodyY + 3;
        for (let k = 0; k < 13; k++) {
          const x = sx - Math.cos(ang) * k * 0.95;
          const y = sy + Math.sin(ang) * k * 0.95;
          g.rect(x, y, k > 8 ? 3 : 2, k > 8 ? 3 : 2, k > 8 ? club : clubDark);
        }
        g.rect(sx - 2, sy - 1, 4, 4, skin);
      } else {
        const sw = pose === 'walk' ? [0, 2, 0, -2][f] : 0;
        g.rect(12 + sw + hurt, bodyY + 2, 4, 9, shirtShade);
        g.rect(12 + sw + hurt, bodyY + 10, 4, 3, skin);
        // Knüppel in der Hand, nach unten
        g.rect(10 + sw + hurt, bodyY + 11, 2, 9, clubDark);
        g.rect(9 + sw + hurt, bodyY + 17, 3, 4, club);
      }
    } else {
      const sw = pose === 'walk' ? [0, 1, 0, -1][f] : 0;
      g.rect(7 + hurt, bodyY + 1 + sw, 3, 10, shirtShade);
      g.rect(22 + hurt, bodyY + 1 - sw, 3, 10, shirtShade);
      g.rect(7 + hurt, bodyY + 10 + sw, 3, 3, skin);
      g.rect(22 + hurt, bodyY + 10 - sw, 3, 3, skin);
      if (view === 'front') {
        if (swing >= 0) {
          const lift = [-10, -2, 4][swing];
          g.rect(23 + hurt, bodyY + lift, 2, 11, clubDark);
          g.rect(22 + hurt, bodyY + lift - 2, 4, 5, club);
        } else {
          g.rect(23 + hurt, bodyY + 12 - sw, 2, 8, clubDark);
          g.rect(22 + hurt, bodyY + 17 - sw, 4, 4, club);
        }
      } else if (swing >= 0) {
        const lift = [-10, -2, 4][swing];
        g.rect(7 + hurt, bodyY + lift, 2, 11, clubDark);
      }
    }

    // Kopf (groß, wie bei klassischen Chibi-Figuren)
    const hx = 16 + hurt;
    const hy = top + 8;
    if (view === 'back') {
      g.ellipse(hx, hy, 8, 8, hair);
      g.ellipse(hx - 2, hy - 3, 4, 3, hairHi);
      g.rect(hx - 7, hy + 4, 14, 4, hair);
      g.rect(hx - 6, hy + 7, 12, 2, hairDark);
    } else if (view === 'front') {
      g.ellipse(hx, hy + 1, 7, 7, skin);
      g.rect(hx - 7, hy + 4, 14, 1, skinShade);
      // Haare: Kappe und Pony
      g.ellipse(hx, hy - 3, 8, 5, hair);
      g.rect(hx - 8, hy - 2, 3, 8, hair);
      g.rect(hx + 5, hy - 2, 3, 8, hair);
      g.rect(hx - 5, hy - 1, 3, 2, hair);
      g.rect(hx + 1, hy - 1, 4, 2, hair);
      g.ellipse(hx - 2, hy - 5, 3, 1.5, hairHi);
      // Gesicht
      if (pose === 'hurt') {
        g.rect(hx - 4, hy + 2, 2, 1, '#3a2a2a');
        g.rect(hx + 2, hy + 2, 2, 1, '#3a2a2a');
      } else {
        g.rect(hx - 4, hy + 1, 2, 3, '#2d2430');
        g.rect(hx + 2, hy + 1, 2, 3, '#2d2430');
        g.px(hx - 4, hy + 1, '#ffffff');
        g.px(hx + 2, hy + 1, '#ffffff');
      }
      g.rect(hx - 6, hy + 4, 2, 1, '#eba7a0');
      g.rect(hx + 4, hy + 4, 2, 1, '#eba7a0');
      g.rect(hx - 1, hy + 5, 2, 1, '#b56b5b');
    } else {
      g.ellipse(hx, hy + 1, 7, 7, skin);
      g.ellipse(hx + 2, hy - 2, 7, 5.5, hair);
      g.rect(hx + 2, hy - 1, 6, 8, hair);
      g.ellipse(hx, hy - 5, 3, 1.5, hairHi);
      g.rect(hx - 4, hy + 1, 2, 3, '#2d2430');
      g.px(hx - 4, hy + 1, '#ffffff');
      g.rect(hx - 4, hy + 4, 2, 1, '#eba7a0');
      g.px(hx - 7, hy + 2, skinShade);
    }
  });
}

// ---------------------------------------------------------------------------
// Übungspuppe: Strohsack auf einem Pfahl, mit aufgemalter Zielscheibe
// ---------------------------------------------------------------------------

export function dummySheet(): SpriteSheet {
  const post = '#7a5534';
  const postDark = '#5b3d24';
  const straw = '#d8b968';
  const strawDark = '#b8964a';
  const strawHi = '#ead08a';
  const sack = '#c9a879';
  const rope = '#8a6b40';

  return buildSheet((g, view, pose, f) => {
    if (pose === 'dead') {
      // Umgekippt
      g.rect(3, 39, 26, 3, post);
      g.ellipse(20, 37, 8, 5, straw);
      g.ellipse(8, 37, 5, 4, sack);
      g.rect(12, 34, 2, 6, rope);
      return;
    }
    const shake = pose === 'hurt' ? (f === 0 ? 2 : -2) : pose === 'attack' ? 0 : 0;
    // Pfahl und Fuß
    g.rect(15, 26, 3, 16, post);
    g.rect(15, 26, 1, 16, postDark);
    g.rect(11, 41, 11, 2, postDark);
    // Querbalken als Arme
    g.rect(4 + shake, 22, 24, 3, post);
    g.ellipse(4 + shake, 23.5, 2, 2.5, straw);
    g.ellipse(28 + shake, 23.5, 2, 2.5, straw);
    // Körper aus Stroh
    g.ellipse(16 + shake, 27, 7, 9, straw);
    for (let k = 0; k < 6; k++) g.rect(11 + shake + k * 2, 20 + (k % 2), 1, 14, k % 2 ? strawDark : strawHi);
    g.rect(10 + shake, 24, 13, 2, rope);
    g.rect(10 + shake, 32, 13, 2, rope);
    if (view === 'front' || view === 'side') {
      // Zielscheibe
      g.ellipse(16 + shake, 28, 4, 4, '#f4ecdc');
      g.ellipse(16 + shake, 28, 2.6, 2.6, '#c0483a');
      g.ellipse(16 + shake, 28, 1.2, 1.2, '#f4ecdc');
    }
    // Kopf: Sack mit genähtem Gesicht
    g.ellipse(16 + shake * 1.5, 12, 6, 6.5, sack);
    g.rect(14 + shake * 1.5, 18, 5, 2, rope);
    if (view === 'front') {
      g.px(13 + shake * 1.5, 11, '#5a4230');
      g.px(14 + shake * 1.5, 12, '#5a4230');
      g.px(14 + shake * 1.5, 11, '#5a4230');
      g.px(13 + shake * 1.5, 12, '#5a4230');
      g.px(18 + shake * 1.5, 11, '#5a4230');
      g.px(19 + shake * 1.5, 12, '#5a4230');
      g.px(19 + shake * 1.5, 11, '#5a4230');
      g.px(18 + shake * 1.5, 12, '#5a4230');
      g.rect(14 + shake * 1.5, 15, 5, 1, '#5a4230');
    }
    // Strohbüschel oben
    g.px(15 + shake * 1.5, 5, strawHi);
    g.px(17 + shake * 1.5, 4, straw);
    g.px(16 + shake * 1.5, 5, strawDark);
  });
}
