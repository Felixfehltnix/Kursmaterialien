// Vorschau: Plan des Moderbruchs (feuchter Wald westlich von Perseia) von oben, rechts daneben der
// Westrand von Perseia aus dem Spielcode. Der Plan ist ein Entwurf (72 × 72 Felder).
// Gebaut mit: npm run build:vorschau:moderbruch

import { Ground } from '../../shared/src/map.js';
import { generatePerseia } from '../../shared/src/perseia.js';
import { hash2 } from '../../shared/src/rng.js';

const N = 72; // Felder des Moderbruchs
const STRIP = 12; // so viele Spalten von Perseia zeigen
const C = 12; // Pixel pro Feld

type P = [number, number];
const dist = (x: number, y: number, pts: P[]): number => {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, ay + dy * t - y));
  }
  return best;
};
const inEll = (x: number, y: number, cx: number, cy: number, rx: number, ry: number): boolean => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;

// ---------------------------------------------------------------- Entwurf
// Weg vom Westtor (Perseia y 26–29) nach Westen, Abzweig nach Süden
const PATH: P[] = [[72, 27.5], [63, 28], [54, 29.5], [46, 25], [36, 20.5], [24, 19], [12, 21], [0, 20]];
const SOUTH: P[] = [[47, 26], [44, 36], [41, 47], [38, 58], [35, 72]];
// Abzweig nach Norden
const NORTH: P[] = [[26, 19.2], [25, 12], [27, 5], [26, 0]];
// Moosbach: kommt bei y ≈ 49 aus dem Kanal unter Perseias Mauer
const BACH: P[] = [[72, 49], [64, 49.5], [55, 51], [46, 48.5], [36, 48], [27, 47.5], [20, 47], [13, 50], [6, 57], [0, 61]];
const POND = { x: 20, y: 46, rx: 6.5, ry: 4.2 };
const DEADWOOD = { x: 32, y: 33, rx: 11, ry: 7.5 };
const EAST = { x: 62, y: 36, rx: 10, ry: 13 };
const PINCER = { x: 11, y: 33, rx: 7, ry: 6 };
const SHROOMS = { x: 52, y: 58, r: 3 };
const HUT = { x: 55, y: 40 };
const OUTLET = { x: 66, y: 46 };
const BLOCK_W = { x: 2.5, y: 20 };
const BLOCK_S = { x: 35.5, y: 69 };
const BLOCK_N = { x: 26.5, y: 3 };
const LOG = { from: [26, 30] as P, to: [39, 36] as P };

type Cell = 'forest' | 'moss' | 'meadow' | 'path' | 'water' | 'pond' | 'mud' | 'dead';
function cell(x: number, y: number): Cell {
  const px = x + 0.5, py = y + 0.5;
  if (inEll(px, py, POND.x, POND.y, POND.rx, POND.ry)) return 'pond';
  if (dist(px, py, BACH) < 1.2) return 'water';
  if (dist(px, py, PATH) < 1.1 || dist(px, py, SOUTH) < 1.0 || dist(px, py, NORTH) < 1.0) return 'path';
  if (inEll(px, py, POND.x, POND.y, POND.rx + 3, POND.ry + 3) || dist(px, py, BACH) < 2.4) return 'mud';
  if (inEll(px, py, DEADWOOD.x, DEADWOOD.y, DEADWOOD.rx, DEADWOOD.ry) || inEll(px, py, PINCER.x, PINCER.y, PINCER.rx, PINCER.ry)) return 'dead';
  if (inEll(px, py, EAST.x, EAST.y, EAST.rx, EAST.ry)) return 'meadow';
  return hash2(Math.floor(x / 4), Math.floor(y / 4), 61) > 0.55 ? 'moss' : 'forest';
}
const COL: Record<Cell, string> = {
  forest: '#4f6e45', moss: '#5f7f4a', meadow: '#8fae6b', path: '#9c8462', water: '#4f7f8f', pond: '#3f6f7f', mud: '#5d6a48', dead: '#6f6448',
};

const cv = document.querySelector<HTMLCanvasElement>('#plan')!;
const g = cv.getContext('2d')!;

for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const c = cell(x, y);
  g.fillStyle = COL[c];
  g.fillRect(x * C, y * C, C, C);
  const n = hash2(x, y, 9);
  g.fillStyle = `rgb(255 255 255 / ${(n * 0.06).toFixed(3)})`;
  g.fillRect(x * C, y * C, C, C);
  if (c === 'mud' && n > 0.75) { g.fillStyle = 'rgb(60 80 70 / 0.5)'; g.fillRect(x * C + 3, y * C + 4, 6, 3); }
}

// ---------------------------------------------------------------- Perseias Westrand (echt)
const per = generatePerseia();
const PC: Record<number, string> = {
  [Ground.Grass]: '#9db27a', [Ground.Meadow]: '#a8c07a', [Ground.Cobble]: '#cfbf9c', [Ground.Plaza]: '#ddd1b2', [Ground.Stone]: '#a39d90', [Ground.Water]: '#5f9fbf', [Ground.Path]: '#c8ad7e',
};
const ox = N * C;
// Gleiche y-Achse wie der Moderbruch: Perseias Westtor (y 26–29) liegt am Weg (y ≈ 27,5)
for (let y = 0; y < N; y++) for (let x = 0; x < STRIP; x++) {
  const inside = y < per.height;
  g.fillStyle = inside ? PC[per.ground[y * per.width + x]] ?? '#9db27a' : '#4f6e45';
  g.fillRect(ox + x * C, y * C, C, C);
}
for (const s of per.structures) {
  if (s.x > STRIP) continue;
  if (s.kind === 'tower') {
    g.fillStyle = '#b3ad9f'; g.beginPath(); g.arc(ox + s.x * C, s.y * C, (s.w / 2) * C, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#5d574c'; g.lineWidth = 2; g.stroke();
  } else if (s.kind === 'wall' || s.kind === 'gateShut' || s.kind === 'grate') {
    g.fillStyle = s.kind === 'gateShut' ? '#d9694a' : s.kind === 'grate' ? '#4f7f99' : '#a39d90';
    g.fillRect(ox + s.x * C, s.y * C, Math.min(s.w, STRIP - s.x) * C, s.h * C);
  } else if (s.kind === 'house' || s.kind === 'site' || s.kind === 'shop') {
    g.fillStyle = s.kind === 'site' ? '#d8c69a' : '#8c6a54';
    g.fillRect(ox + s.x * C, s.y * C, Math.min(s.w, STRIP - s.x) * C, s.h * C);
  }
}
g.fillStyle = 'rgb(20 24 18 / 0.35)';
g.fillRect(ox, 0, STRIP * C, N * C);
g.save(); g.strokeStyle = '#ffe7a8'; g.lineWidth = 2; g.setLineDash([10, 8]);
g.beginPath(); g.moveTo(ox, 0); g.lineTo(ox, N * C); g.stroke(); g.restore();

// ---------------------------------------------------------------- Bäume, Totholz, Orte
const tree = (x: number, y: number, r: number, dark = false): void => {
  g.fillStyle = 'rgb(15 25 15 / 0.35)'; g.beginPath(); g.arc(x * C + 3, y * C + 3, r * C, 0, Math.PI * 2); g.fill();
  g.fillStyle = dark ? '#3c5a36' : '#4c7a3e'; g.beginPath(); g.arc(x * C, y * C, r * C, 0, Math.PI * 2); g.fill();
  g.fillStyle = dark ? '#4f7046' : '#6a9a52'; g.beginPath(); g.arc(x * C - r * C * 0.3, y * C - r * C * 0.3, r * C * 0.45, 0, Math.PI * 2); g.fill();
};
for (let y = 1; y < N; y += 2) for (let x = 1; x < N; x += 2) {
  const c = cell(x, y);
  if (c !== 'forest' && c !== 'moss' && c !== 'mud') continue;
  const h = hash2(x, y, 5);
  if (h < (c === 'mud' ? 0.25 : 0.55)) tree(x + hash2(x, y, 6) * 0.8, y + hash2(x, y, 7) * 0.8, 0.9 + h * 0.6, c === 'forest');
}
// Totholz: liegende Stämme und Stümpfe in den Lichtungen
const log = (a: P, b: P, w: number): void => {
  g.strokeStyle = '#5a4430'; g.lineWidth = w * C; g.lineCap = 'round';
  g.beginPath(); g.moveTo(a[0] * C, a[1] * C); g.lineTo(b[0] * C, b[1] * C); g.stroke();
  g.strokeStyle = '#7a6044'; g.lineWidth = w * C * 0.45;
  g.beginPath(); g.moveTo(a[0] * C, a[1] * C - w * C * 0.15); g.lineTo(b[0] * C, b[1] * C - w * C * 0.15); g.stroke();
};
log(LOG.from, LOG.to, 1.6);
for (const [x, y, x2, y2] of [[24, 37, 28, 39], [37, 28, 41, 27], [8, 30, 12, 32], [13, 37, 16, 35], [29, 27, 31, 30]]) log([x, y], [x2, y2], 0.7);
for (const [x, y] of [[27, 34], [36, 31], [41, 37], [22, 31], [10, 35], [14, 29]]) {
  g.fillStyle = '#7a5636'; g.beginPath(); g.arc(x * C, y * C, 0.5 * C, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#b08a5c'; g.beginPath(); g.arc(x * C, y * C, 0.3 * C, 0, Math.PI * 2); g.fill();
}
// Pilzkreis
for (let k = 0; k < 9; k++) {
  const a = (k / 9) * Math.PI * 2;
  g.fillStyle = k % 2 ? '#c0483a' : '#e9dcc4';
  g.beginPath(); g.arc((SHROOMS.x + Math.cos(a) * SHROOMS.r) * C, (SHROOMS.y + Math.sin(a) * SHROOMS.r) * C, 0.35 * C, 0, Math.PI * 2); g.fill();
}
// Köhlerhütte (verlassen)
g.fillStyle = 'rgb(15 25 15 / 0.35)'; g.fillRect((HUT.x - 2) * C + 4, (HUT.y - 1.5) * C + 4, 4 * C, 3 * C);
g.fillStyle = '#6e5a44'; g.fillRect((HUT.x - 2) * C, (HUT.y - 1.5) * C, 4 * C, 3 * C);
g.fillStyle = 'rgb(0 0 0 / 0.25)'; g.fillRect((HUT.x - 2) * C, HUT.y * C, 4 * C, 1.5 * C);
g.fillStyle = '#3a3a3a'; g.beginPath(); g.arc((HUT.x + 3) * C, (HUT.y + 0.5) * C, 1.1 * C, 0, Math.PI * 2); g.fill(); // Kohlenmeiler
// Kanalauslass: Steinbogen mit Gitter am Bach
g.fillStyle = '#8f887a'; g.fillRect((OUTLET.x - 2) * C, (OUTLET.y - 1.5) * C, 4 * C, 2.5 * C);
g.fillStyle = '#2a2a2a'; g.fillRect((OUTLET.x - 1.2) * C, (OUTLET.y - 0.8) * C, 2.4 * C, 1.6 * C);
g.fillStyle = '#9aa3ad'; for (let i = 0; i < 4; i++) g.fillRect((OUTLET.x - 1 + i * 0.6) * C, (OUTLET.y - 0.8) * C, 2, 1.6 * C);
// Steg über den Bach am Südweg
g.fillStyle = '#9b7650'; g.fillRect(39.5 * C, 46.4 * C, 3 * C, 3.4 * C);
// Gesperrte Wege: umgestürzte Bäume quer
for (const b of [BLOCK_W, BLOCK_S, BLOCK_N]) {
  log([b.x - 2.2, b.y - 1.2], [b.x + 2.2, b.y + 1.2], 1.1);
  g.fillStyle = '#e9b76a'; g.fillRect((b.x - 0.4) * C, (b.y - 2.6) * C, 0.8 * C, 0.8 * C);
}

// ---------------------------------------------------------------- Beschriftung
const label = (t: string, x: number, y: number, size: number, color = '#fff', weight = 700): void => {
  g.font = `${weight} ${size}px system-ui, 'Segoe UI', sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 4; g.strokeStyle = 'rgb(20 24 18 / 0.85)'; g.lineJoin = 'round';
  g.strokeText(t, x * C, y * C); g.fillStyle = color; g.fillText(t, x * C, y * C);
};
label('Totholzlichtung', DEADWOOD.x, DEADWOOD.y - 4.6, 16);
label('Kullerkäfer · Kugelkäfer', DEADWOOD.x, DEADWOOD.y + 5.2, 12, '#f0c98a', 600);
label('Uralter Stamm', 33, 30.2, 11, '#f2e2b8', 600);
label('Pilzgrund', PINCER.x, PINCER.y - 4.2, 15);
label('Sporlinge · Hutlinge', PINCER.x, PINCER.y + 4.4, 12, '#e8b4d8', 600);
label('Moderweiher', POND.x, POND.y, 14, '#d7eef6');
label('Moosglibber', POND.x, POND.y + 6.4, 12, '#bfe0a8', 600);
label('Waldrand am Tor', EAST.x - 1, EAST.y - 3, 14);
label('Glibber · Stachelraupen', EAST.x - 1, EAST.y - 0.8, 12, '#bfe0a8', 600);
label('Verlassene Köhlerhütte', HUT.x, HUT.y + 3.2, 12, '#f2e2b8', 600);
label('Kanalauslass', OUTLET.x - 1, OUTLET.y - 3.2, 14, '#ffe7a8');
label('Eingang Unterstadt (Gitter, zu)', OUTLET.x - 3, OUTLET.y + 2.6, 11, '#f2e2b8', 600);
label('Pilzkreis', SHROOMS.x, SHROOMS.y + 4.4, 12, '#f2e2b8', 600);
label('Sporlinge', SHROOMS.x, SHROOMS.y + 5.8, 11, '#e8b4d8', 600);
label('Moosbach', 51, 53.4, 12, '#d7eef6', 600);
label('Steg', 41, 51.2, 11, '#f2e2b8', 600);
label('Zu den Pilzwelten – gesperrt', BLOCK_W.x + 8, BLOCK_W.y - 2.6, 11, '#ffe7a8', 600);
label('Weg nach Süden – gesperrt', BLOCK_S.x + 8, BLOCK_S.y - 1, 11, '#ffe7a8', 600);
label('Zum Käferwald – gesperrt', BLOCK_N.x + 8, BLOCK_N.y + 0.4, 11, '#ffe7a8', 600);
label('Westtor', N + 3.6, 24.4, 13, '#ffe7a8');
label('Perseia', N + 6, 10, 15, '#fff');
label('Bachgitter', N + 4.2, 52.6, 11, '#d7eef6', 600);

// ---------------------------------------------------------------- Liste der Orte
const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const PLACES: [string, string, string][] = [
  ['Waldrand am Tor', 'Gleich hinter Perseias Westtor: lichter Wald mit Wiese, der Einstieg. Glibber und Stachelraupen wie auf der Lichtung.', ''],
  ['Totholzlichtung', 'Mitte der Karte: umgestürzte Bäume, Stümpfe und ein uralter Stamm, um den man herumlaufen muss. Hier rollen die Kuller- und Kugelkäfer ihre Moosballen.', 'beetle'],
  ['Moderweiher', 'Ein trüber Weiher im Westen, ringsum Schlamm und Schilf. Moosglibber.', ''],
  ['Pilzgrund', 'Ganz im Westen, wo das Totholz am modrigsten ist: hier sprießen die ersten Pilzwesen. Ein Vorgeschmack auf die Pilzwelten dahinter.', 'shroom'],
  ['Kanalauslass', 'Wo der Moosbach unter Perseias Mauer hervorkommt, mündet ein steinerner Kanal mit Eisengitter. Später der Eingang zur Unterstadt (2 Ebenen).', 'lock'],
  ['Verlassene Köhlerhütte', 'Zerfallene Hütte mit kaltem Kohlenmeiler am Weg. Erst Kulisse, später vielleicht eine Quest.', ''],
  ['Pilzkreis', 'Ein Ring aus roten und weißen Pilzen auf einer kleinen Lichtung südlich des Bachs. Hier hüpfen ein paar Sporlinge.', 'shroom'],
  ['Gesperrte Wege', 'Norden zum Käferwald, Westen zu den Pilzwelten, Süden noch offen. Umgestürzte Bäume liegen quer, bis die Karten entstehen.', 'lock'],
];
const tagOf = (t: string): string => (t === 'beetle' ? '<span class="tag beetle">Käfer</span>' : t === 'shroom' ? '<span class="tag shroom">Pilze</span>' : t === 'lock' ? '<span class="tag lock">später</span>' : '');
document.querySelector('#places')!.innerHTML = PLACES.map(([n, d, t]) => `<div class="place"><b>${esc(n)} ${tagOf(t)}</b><small>${esc(d)}</small></div>`).join('');
document.querySelector('#key')!.innerHTML = [
  ['#8fae6b', 'Wiese'], ['#5f7f4a', 'Moos'], ['#6f6448', 'Totholz'], ['#5d6a48', 'Schlamm'], ['#4f7f8f', 'Wasser'], ['#9c8462', 'Weg'],
].map(([c, n]) => `<span><i style="background:${c}"></i>${n}</span>`).join('');

const MONS: [string, string, string, string, string][] = [
  ['Glibber', '1', '5', 'Waldrand am Tor', 'friedlich, wie auf der Lichtung'],
  ['Stachelraupe', '2', '5', 'Waldrand, Wegränder', 'friedlich, verpuppt sich manchmal'],
  ['Kullerkäfer (neu)', '2', '6', 'Totholzlichtung', 'Käfer · die Kleinsten der Familie'],
  ['Kugelkäfer (neu)', '3', '5', 'Totholzlichtung', 'Käfer · die Großen leben im Käferwald'],
  ['Sporling (neu)', '2', '5', 'Pilzkreis, Pilzgrund', 'Pilze · die Kleinsten der Familie'],
  ['Hutling (neu)', '4', '4', 'Pilzgrund', 'Pilze · die Großen leben in den Pilzwelten'],
  ['Moosglibber', '5', '3', 'Moderweiher', 'helfen einander'],
];
document.querySelector('#mons')!.innerHTML = MONS.map(([n, l, c, w, v]) => `<tr><td>${esc(n)}</td><td class="n">${l}</td><td class="n">${c}</td><td>${esc(w)}</td><td>${esc(v)}</td></tr>`).join('');

const STEPS: [string, string][] = [
  ['1 · Dieser Plan', 'Wege, Orte, Lebensräume und Anschluss an Perseia festlegen.'],
  ['2 · Käfer, dann Pilze', 'Eine Familie nach der anderen, mit so viel Liebe wie Glibber und Raupen. Hier nur die Schwachen, die Starken kommen mit Käferwald und Pilzwelten.'],
  ['3 · Karte begehbar', 'Moderbruch im Spiel, Perseias Westtor geht auf, Mauer und Tor als Kulisse am Ostrand.'],
  ['4 · Später', 'Käferwald im Norden, 1–2 Pilzwelten im Westen, Unterstadt (Kanaldungeon, 2 Ebenen).'],
];
document.querySelector('#steps')!.innerHTML = STEPS.map(([t, d], i) => `<li class="${i === 0 ? 'now' : ''}"><b>${t}</b>${d}</li>`).join('');
