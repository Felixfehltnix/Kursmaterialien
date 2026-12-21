// Vorschau: Plan der Hauptstadt von oben, darunter der Nordteil der echten Lichtung.
// Der Plan ist ein Entwurf (72 × 72 Felder); die Lichtung kommt aus dem Spielcode.

import { generateForestClearing, Ground } from '../../shared/src/map.js';
import { hash2 } from '../../shared/src/rng.js';

const N = 72; // Felder pro Seite
const C = 12; // Pixel pro Feld
const FOREST_ROWS = 18;

type Status = 'new' | 'site' | 'house';
interface Bld { x: number; y: number; w: number; h: number; name?: string; sub?: string; status: Status; info?: string }

// Gebäude (Felder: x, y = linke obere Ecke, Norden oben)
const B: Bld[] = [
  { x: 23, y: 37, w: 6, h: 5, name: 'Waffenladen', sub: 'Tür zur Torgasse', status: 'new', info: 'Gleich hinter dem Tor links an der Torgasse. Waffen für Novice und erste Klassen.' },
  { x: 35, y: 37, w: 6, h: 5, name: 'Kräuterstube', sub: 'Tränke', status: 'new', info: 'Gegenüber vom Waffenladen. Heiltränke und Manatränke.' },
  { x: 22, y: 6, w: 20, h: 11, name: 'Ratshof', sub: 'Baustelle', status: 'site', info: 'Auf einer Terrasse über dem Markt, Treppe hinunter. Später Sitz der Klassenwechsel.' },
  { x: 47, y: 20, w: 9, h: 8, name: 'Gasthaus', sub: 'Baustelle', status: 'site', info: 'Am Markt. Später Speicherpunkt und Ausruhen.' },
  { x: 7, y: 20, w: 9, h: 8, name: 'Lagerhaus', sub: 'Baustelle', status: 'site', info: 'Am Markt. Später Lager für Gegenstände.' },
  { x: 23, y: 54, w: 6, h: 5, name: 'Rüstungen', sub: 'Baustelle', status: 'site', info: 'An der Torgasse hinter dem Bach. Später Rüstungen und Schilde.' },
  { x: 35, y: 54, w: 6, h: 5, name: 'Friseur', sub: 'Baustelle', status: 'site', info: 'An der Torgasse. Später weitere Frisuren und Haarfarben.' },
  { x: 48, y: 6, w: 13, h: 10, name: 'Tempel', sub: 'Baustelle', status: 'site', info: 'Im Nordosten. Später die Heiler-Gilde.' },
  { x: 7, y: 6, w: 12, h: 10, name: 'Übungshof', sub: 'Baustelle', status: 'site', info: 'Im Nordwesten. Später die Gilde der Schwertkämpfer.' },
  // Wohnhäuser als Kulisse
  { x: 7, y: 36, w: 5, h: 5, status: 'house' }, { x: 17, y: 36, w: 4, h: 4, status: 'house' },
  { x: 7, y: 55, w: 5, h: 4, status: 'house' }, { x: 17, y: 55, w: 4, h: 4, status: 'house' },
  { x: 43, y: 37, w: 5, h: 4, status: 'house' }, { x: 43, y: 55, w: 5, h: 4, status: 'house' },
  { x: 59, y: 20, w: 5, h: 6, status: 'house' }, { x: 8, y: 44, w: 4, h: 3, status: 'house' },
  { x: 17, y: 44, w: 4, h: 3, status: 'house' }, { x: 43, y: 44, w: 5, h: 3, status: 'house' },
];

const bachY = (x: number): number => 50 + 2.4 * Math.sin(x * 0.17 + 0.6);
const inRect = (x: number, y: number, x0: number, y0: number, x1: number, y1: number): boolean => x >= x0 && x <= x1 && y >= y0 && y <= y1;
const park = (x: number, y: number): boolean => inRect(x, y, 54, 34, 64, 59);

type Cell = 'out' | 'road' | 'wall' | 'gate' | 'shut' | 'yard' | 'street' | 'plaza' | 'stairs' | 'water' | 'bridge' | 'grate' | 'park';
function cell(x: number, y: number): Cell {
  const px = x + 0.5, py = y + 0.5;
  const water = Math.abs(py - bachY(px)) < 1.5;
  const outer = inRect(x, y, 4, 3, 67, 63), inner = inRect(x, y, 6, 5, 65, 61);
  if (!outer) return inRect(x, y, 30, 64, 33, 71) && !(y > 68 && (x === 30 || x === 33)) ? 'road' : 'out';
  if (!inner) {
    if (inRect(x, y, 30, 62, 33, 63)) return 'gate';
    if (inRect(x, y, 4, 29, 5, 32) || inRect(x, y, 66, 29, 67, 32)) return 'shut';
    return water ? 'grate' : 'wall';
  }
  const street = inRect(x, y, 30, 36, 33, 61) || inRect(x, y, 6, 29, 17, 32) || inRect(x, y, 46, 29, 65, 32)
    || inRect(x, y, 6, 42, 53, 43) || inRect(x, y, 14, 33, 15, 61) || inRect(x, y, 51, 33, 52, 61);
  if (water) return street ? 'bridge' : 'water';
  if (inRect(x, y, 18, 18, 45, 35)) return 'plaza';
  if (inRect(x, y, 29, 17, 34, 17)) return 'stairs';
  if (street) return 'street';
  if (park(x, y)) return 'park';
  return 'yard';
}

const COL: Record<Cell, string> = {
  out: '#a9bb8a', road: '#c8ad7e', wall: '#a39d90', gate: '#c8ad7e', shut: '#7c5a3c', yard: '#9db27a',
  street: '#cfbf9c', plaza: '#ddd1b2', stairs: '#bdb3a0', water: '#5f9fbf', bridge: '#9b7650', grate: '#4f7f99', park: '#8fae6b',
};

const cv = document.querySelector<HTMLCanvasElement>('#plan')!;
const g = cv.getContext('2d')!;

// --- Stadt
for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    const c = cell(x, y);
    g.fillStyle = COL[c];
    g.fillRect(x * C, y * C, C, C);
    // leichte Unruhe im Boden, Pflasterfugen auf Straßen und Markt
    const n = hash2(x, y, 7);
    if (c === 'street' || c === 'plaza') {
      g.fillStyle = 'rgb(90 70 40 / 0.10)';
      g.fillRect(x * C, y * C + C - 1, C, 1);
      g.fillRect(x * C + (y % 2 ? 0 : C / 2), y * C, 1, C);
    } else if (c === 'wall') {
      g.fillStyle = 'rgb(40 36 30 / 0.18)';
      g.fillRect(x * C, y * C + C / 2, C, 1);
      g.fillRect(x * C + (y % 2 ? 3 : 9), y * C, 1, C / 2);
    } else if (c === 'bridge') {
      g.fillStyle = 'rgb(50 30 10 / 0.35)';
      for (let i = 2; i < C; i += 4) g.fillRect(x * C, y * C + i, C, 1);
    } else if (c === 'stairs') {
      g.fillStyle = 'rgb(40 36 30 / 0.3)';
      g.fillRect(x * C, y * C + 3, C, 1);
      g.fillRect(x * C, y * C + 8, C, 1);
    } else if (c === 'grate') {
      g.fillStyle = 'rgb(30 30 30 / 0.55)';
      for (let i = 2; i < C; i += 4) g.fillRect(x * C + i, y * C, 1, C);
    } else {
      g.fillStyle = `rgb(255 255 255 / ${(n * 0.06).toFixed(3)})`;
      g.fillRect(x * C, y * C, C, C);
    }
  }
}
// Mauerkrone: dunkle Innen- und Außenkante
g.strokeStyle = '#5d574c';
g.lineWidth = 2;
g.strokeRect(4 * C, 3 * C, 64 * C, 61 * C);
g.strokeRect(6 * C, 5 * C, 60 * C, 57 * C);

const shadow = (x: number, y: number, w: number, h: number): void => {
  g.fillStyle = 'rgb(20 30 20 / 0.28)';
  g.fillRect(x + 5, y + 5, w, h);
};
// Türme an den Ecken und neben dem Tor
const tower = (cx: number, cy: number, r: number): void => {
  g.fillStyle = 'rgb(20 30 20 / 0.28)';
  g.beginPath(); g.arc(cx * C + 5, cy * C + 5, r * C, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#b3ad9f';
  g.beginPath(); g.arc(cx * C, cy * C, r * C, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#5d574c'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#8a8476';
  g.beginPath(); g.arc(cx * C, cy * C, r * C * 0.55, 0, Math.PI * 2); g.fill();
};
for (const [x, y] of [[5, 4], [67, 4], [5, 63], [67, 63]]) tower(x, y, 2.6);
for (const x of [28.8, 35.2]) tower(x, 63, 2.1);
for (const y of [28, 34]) { tower(5, y, 1.7); tower(67, y, 1.7); }

// Brunnen mitten auf dem Markt
const fx = 31.9 * C, fy = 26.5 * C;
g.fillStyle = '#a39d90'; g.beginPath(); g.arc(fx, fy, 3 * C, 0, Math.PI * 2); g.fill();
g.fillStyle = '#6fb0cf'; g.beginPath(); g.arc(fx, fy, 2.3 * C, 0, Math.PI * 2); g.fill();
g.fillStyle = '#a39d90'; g.beginPath(); g.arc(fx, fy, 0.7 * C, 0, Math.PI * 2); g.fill();
g.fillStyle = '#d7eef6'; g.beginPath(); g.arc(fx - 0.2 * C, fy - 0.2 * C, 0.3 * C, 0, Math.PI * 2); g.fill();

// Marktstände: kleine gestreifte Dächer am Rand des Platzes
const stall = (x: number, y: number, c: string): void => {
  shadow(x * C, y * C, 2.4 * C, 1.6 * C);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? '#f2eddf' : c;
    g.fillRect(x * C + i * 0.6 * C, y * C, 0.6 * C, 1.6 * C);
  }
};
[[20, 20, '#c2563f'], [24, 20, '#4f86a8'], [38, 20, '#6f9a4a'], [42, 20, '#c2563f'], [20, 33, '#d1a23e'], [42, 33, '#4f86a8']].forEach(([x, y, c]) => stall(x as number, y as number, c as string));

// Bäume: im Park dicht, an Plätzen einzeln, draußen vor der Mauer ein paar
const tree = (x: number, y: number, r: number): void => {
  g.fillStyle = 'rgb(20 30 20 / 0.3)';
  g.beginPath(); g.arc(x * C + 4, y * C + 4, r * C, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#4c7a3e';
  g.beginPath(); g.arc(x * C, y * C, r * C, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#6a9a52';
  g.beginPath(); g.arc(x * C - r * C * 0.3, y * C - r * C * 0.3, r * C * 0.5, 0, Math.PI * 2); g.fill();
};
for (let y = 34; y <= 59; y += 3) for (let x = 55; x <= 64; x += 3) {
  const h = hash2(x, y, 3);
  const tx = x + 0.5 + (hash2(x, y, 4) - 0.5) * 1.5, ty = y + 0.5 + (hash2(x, y, 5) - 0.5) * 1.5;
  if (h < 0.75 && Math.abs(ty - bachY(tx)) > 2) tree(tx, ty, 1.1 + h * 0.5);
}
for (const [x, y] of [[19.5, 24.5], [44.5, 24.5], [19.5, 30.5], [44.5, 30.5], [26, 46.5], [38, 46.5]]) tree(x, y, 1.0);
for (let x = 1; x < N; x += 2) for (const y of [0.8, 1.6, 66, 69]) {
  if (y > 60 && x > 25 && x < 38) continue;
  const h = hash2(x, Math.round(y * 10), 9);
  if (h < 0.55) tree(x + h, y + hash2(x, 1, 2), 0.9 + h * 0.6);
}
for (let y = 2; y < 66; y += 2) for (const x of [1.2, 2.4, 69.6, 70.8]) if (hash2(Math.round(x * 10), y, 11) < 0.5) tree(x, y + 0.5, 1.0);

// Gebäude
for (const b of B) {
  const x = b.x * C, y = b.y * C, w = b.w * C, h = b.h * C;
  shadow(x, y, w, h);
  if (b.status === 'site') {
    // Baustelle: Fundament, Gerüst und Schraffur
    g.fillStyle = '#d8c69a'; g.fillRect(x, y, w, h);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.strokeStyle = 'rgb(140 100 40 / 0.45)'; g.lineWidth = 3;
    for (let i = -h; i < w; i += 14) { g.beginPath(); g.moveTo(x + i, y + h); g.lineTo(x + i + h, y); g.stroke(); }
    g.restore();
    g.strokeStyle = '#8a6a34'; g.lineWidth = 3; g.setLineDash([8, 5]); g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3); g.setLineDash([]);
  } else {
    const roof = b.status === 'new' ? '#b5543c' : '#8c6a54';
    g.fillStyle = roof; g.fillRect(x, y, w, h);
    // Dachfirst und Schattenseite
    g.fillStyle = 'rgb(0 0 0 / 0.18)'; g.fillRect(x, y + h / 2, w, h / 2);
    g.fillStyle = 'rgb(255 255 255 / 0.18)'; g.fillRect(x, y + h / 2 - 1, w, 2);
    g.strokeStyle = 'rgb(40 20 10 / 0.6)'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, w - 2, h - 2);
    if (b.status === 'new') {
      // Ladenschild über der Tür
      const dx = b.name === 'Waffenladen' ? x + w : x;
      g.fillStyle = '#e9b76a'; g.fillRect(dx - 4, y + h / 2 - 6, 8, 12);
    }
  }
}

// Beschriftung mit Halo
const label = (t: string, x: number, y: number, size: number, color = '#fff', weight = 700): void => {
  g.font = `${weight} ${size}px system-ui, 'Segoe UI', sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 4; g.strokeStyle = 'rgb(20 24 18 / 0.85)'; g.lineJoin = 'round';
  g.strokeText(t, x, y); g.fillStyle = color; g.fillText(t, x, y);
};
for (const b of B) if (b.name) {
  const cx = (b.x + b.w / 2) * C, cy = (b.y + b.h / 2) * C;
  label(b.name, cx, cy - 7, b.w > 8 ? 17 : 15);
  label(b.sub ?? '', cx, cy + 11, 12, b.status === 'new' ? '#ffe7a8' : '#f2e2b8', 600);
}
label('Marktplatz', 31.9 * C, 31.5 * C, 18);
label('Brunnen', 31.9 * C, 22.4 * C, 12, '#d7eef6', 600);
label('Torgasse', 36 * C - 2, 49 * C, 13, '#fff7e0', 600);
label('Moosbach', 12 * C, bachY(12) * C + 26, 13, '#d7eef6', 600);
label('Uferpark', 59.5 * C, 45 * C, 14);
label('Südtor', 31.9 * C, 65.6 * C, 15, '#ffe7a8');
label('Westtor (zu)', 9.5 * C, 27 * C, 12, '#f2e2b8', 600);
label('Osttor (zu)', 62 * C, 27 * C, 12, '#f2e2b8', 600);
label('Stadtmauer', 50 * C, 3.9 * C, 12, '#f2eddf', 600);

// --- Übergang zur Lichtung
const top = N * C;
const forest = generateForestClearing();
const GC: Record<number, string> = {
  [Ground.Grass]: '#8fae6b', [Ground.Path]: '#c8ad7e', [Ground.Forest]: '#5f7f4a', [Ground.Water]: '#5f9fbf', [Ground.Meadow]: '#a8c07a', [Ground.Moss]: '#7f9a5a',
};
for (let y = 0; y < FOREST_ROWS; y++) for (let x = 0; x < N; x++) {
  g.fillStyle = GC[forest.ground[y * forest.width + x]] ?? '#8fae6b';
  g.fillRect(x * C, top + y * C, C, C);
}
for (const t of forest.trees) if (t.y < FOREST_ROWS + 1) {
  const r = (t.variant === 1 ? 0.75 : 0.95) * t.scale;
  g.fillStyle = 'rgb(20 30 20 / 0.3)'; g.beginPath(); g.arc(t.x * C + 3, top + t.y * C + 3, r * C, 0, Math.PI * 2); g.fill();
  g.fillStyle = t.variant === 1 ? '#3d6438' : '#4c7a3e'; g.beginPath(); g.arc(t.x * C, top + t.y * C, r * C, 0, Math.PI * 2); g.fill();
}
if (forest.shop) {
  const s = forest.shop;
  shadow((s.x - 1) * C, top + s.y * C, 4 * C, 2 * C);
  for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#f2eddf' : '#c2563f'; g.fillRect((s.x - 1) * C + i * (4 * C / 6), top + s.y * C, 4 * C / 6, 2 * C); }
  label('Obststand (Marla)', (s.x + 1) * C, top + (s.y + 3.4) * C, 13, '#ffe7a8');
}
// gestrichelte Kartengrenze
g.save();
g.fillStyle = 'rgb(20 24 18 / 0.55)'; g.fillRect(0, top - 1, cv.width, 3);
g.strokeStyle = '#ffe7a8'; g.lineWidth = 2; g.setLineDash([10, 8]);
g.beginPath(); g.moveTo(0, top); g.lineTo(cv.width, top); g.stroke(); g.restore();
label('Kartenübergang: Stadt ↑  ·  Lichtung am Moosbach ↓', 16 * C, top + 1.6 * C, 13, '#ffe7a8');
label('Waldweg', 34.6 * C, top + 5 * C, 13, '#fff7e0', 600);

// --- Liste der Orte
const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const tag = (s: Status): string => (s === 'new' ? '<span class="tag new">im Spiel</span>' : '<span class="tag site">Baustelle</span>');
document.querySelector('#places')!.innerHTML =
  `<div class="place"><b>Südtor und Stadtmauer <span class="tag new">im Spiel</span></b><small>Mauer mit Türmen rundum, das Südtor steht offen. Schon von der Lichtung aus sieht man Mauer und Tor am Ende des Waldwegs.</small></div>` +
  `<div class="place"><b>Marktplatz und Moosbach <span class="tag new">im Spiel</span></b><small>Gepflasterter Platz mit Brunnen und Marktständen. Der Bach aus der Lichtung fließt unter der Mauer hindurch durch die Stadt, Brücken an jeder Gasse.</small></div>` +
  B.filter((b) => b.name).map((b) => `<div class="place"><b>${esc(b.name!)} ${tag(b.status)}</b><small>${esc(b.info ?? '')}</small></div>`).join('') +
  `<div class="place"><b>West- und Osttor <span class="tag site">später</span></b><small>Bleiben erst einmal zu. Dahinter kommen später neue Karten.</small></div>`;

const W: [string, string, number, number][] = [
  ['Dolch', '17', 40, 50], ['Kurzschwert', '25', 50, 100], ['Streitkolben', '37', 70, 620], ['Beil', '38', 80, 500], ['Holzschild', 'DEF 3', 50, 120],
];
document.querySelector('#weapons')!.innerHTML = W.map(([n, a, w, p]) => `<tr><td>${n}</td><td class="n">${a}</td><td class="n">${w}</td><td class="n">${p} G</td></tr>`).join('');
const P: [string, string, number, number][] = [
  ['Roter Kräutertrank', '+45 HP', 7, 50], ['Oranger Kräutertrank', '+105 HP', 10, 200], ['Gelber Kräutertrank', '+175 HP', 13, 550],
  ['Blauer Manatrank', '+30 SP', 15, 400],
];
document.querySelector('#potions')!.innerHTML = P.map(([n, e, w, p]) => `<tr><td>${n}</td><td>${e}</td><td class="n">${w}</td><td class="n">${p} G</td></tr>`).join('');

const S: [string, string][] = [
  ['1 · Plan ✓', 'Lage, Wege, Läden und Baustellen. Name: Perseia.'],
  ['2 · Mauer und Tor ✓', 'Mauer mit Zinnen, Türme mit Schieferdach, Südtor mit Schild. Von der Lichtung aus sichtbar; am Nordrand geht es hinüber.'],
  ['3 · Die Stadt ✓', 'Pflaster, Brunnen, Bach mit Brücken, Fachwerkhäuser, Ratshof-Terrasse mit Treppe, Baustellen mit Gerüst und Schild.'],
  ['4 · Zwei Läden ✓', 'Brom mit Waffen und Holzschild, Selma mit drei Heiltränken und einem Manatrank.'],
];
document.querySelector('#steps')!.innerHTML = S.map(([t, d]) => `<li><b>${t}</b>${d}</li>`).join('');

const G: [string, string, string][] = [
  ['1-lichtung', 'Am Nordende des Waldwegs', 'Hinter Marlas Obststand steht jetzt das Südtor von Perseia. Wer weitergeht, wechselt auf die Stadtkarte.'],
  ['2-tor', 'Ankunft vor dem Tor', 'Mauer mit Zinnen, zwei Tortürme, Schild mit dem Namen. Im Rücken liegt der Wald der Lichtung.'],
  ['3-bruecke', 'Torgasse und Moosbach', 'Der Bach aus der Lichtung fließt quer durch die Stadt, an jeder Gasse eine Holzbrücke. Links und rechts die Baustellen für Rüstungen und Friseur.'],
  ['4-laeden', 'Die zwei Läden', 'Brom vor dem Waffenladen (Fass mit Schwertern), Selma vor der Kräuterstube (Kräutertopf). Vordächer und Schilder über den Türen.'],
  ['5-selma', 'Selmas Kräuterstube', 'Das bekannte Ladenfenster, mit eigenen Sätzen für Kaufen und Verkaufen.'],
  ['6-traenke', 'Tränke am Boden', 'Rot, Orange, Gelb und Blau als bauchige Flaschen mit Korken. Mira trägt das neue Kurzschwert.'],
  ['7-markt', 'Marktplatz', 'Brunnen mit Wasser in der Schale, Marktstände in vier Farben, Bäume an den Ecken.'],
  ['8-ratshof', 'Ratshof', 'Auf einer Terrasse über dem Markt, mit Treppe. Noch eine große Baustelle, später der Ort für Klassenwechsel.'],
  ['9-park', 'Uferpark', 'Bäume und Wiese am Bach im Südosten, Häuser mit verschiedenen Dächern.'],
  ['10-uebersicht', 'Von weiter oben', 'Herausgezoomt und gedreht: Markt, Läden, Terrasse und Stände auf einen Blick.'],
];
document.querySelector('#gallery')!.innerHTML = G.map(([f, t, d]) => `<figure><img src="log/${f}.jpg" alt="${esc(t)}" loading="lazy"><figcaption><b>${esc(t)}</b>${esc(d)}</figcaption></figure>`).join('');

const OPEN = [
  'Die Raupen-Beute ist noch nicht im Spiel (8 Materialien, Kokonhülle mit +100 HP, Borstenkrone mit +3 VIT). Dafür braucht es noch Werte-Boni für Ausrüstung.',
  'Die Waffen bei Brom nutzen die vorhandenen Figurenmodelle (Dolch, Schwert, Kolben, Beil). Sie haben keine eigene Vorschau bekommen; bitte einmal in der Hand anschauen.',
  'Selmas und Broms Aussehen ist schnell gewählt (Schürze, Frisur, Haarfarbe). Sag gern, wie sie aussehen sollen.',
  'Die Baustellen sind innen noch leer (Sandfläche mit Gerüst). Der Ratshof ist dadurch eine große, leere Fläche.',
  'Figuren starten beim Anmelden immer auf der Lichtung; wo man zuletzt war, wird noch nicht gespeichert.',
  'Die Sonne steht jetzt vorn links statt hinten, damit Fassaden hell sind. Dadurch fallen alle Schatten, auch im Wald, nach hinten.',
  'Am Kartenrand ist der Übergang ins Umland als feine Linie im Boden zu sehen.',
  'Musik für die Stadt gibt es noch nicht, es läuft die bisherige.',
];
document.querySelector('#open')!.innerHTML = OPEN.map((t) => `<li>${esc(t)}</li>`).join('');
