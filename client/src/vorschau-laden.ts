// Vorschau: Glibberschleim, Taler und der Obststand mit Ladenfenster – mit dem echten Spielcode.
// Gebaut mit: npm run build:vorschau:laden

import * as THREE from 'three';
import { type EntityState, type ItemIcon, defaultLook, generateForestClearing, placeFruitStand } from '../../shared/src/index.js';
import { EntityView } from './entities.js';
import { iconFor } from './figure/icons.js';
import { GroundView } from './ground.js';
import { STAND_OFFSET_Z, buildFruitStand } from './stand.js';
import { World } from './world.js';

// ---------------------------------------------------------------- Neue Gegenstände (noch Vorschau)

const SLIME: ItemIcon = { shape: 'slime' };
const COIN: ItemIcon = { shape: 'coin' };
const slimeIcon = (): HTMLCanvasElement => iconFor('vorschau:glibberschleim', SLIME);
const coinIcon = (): HTMLCanvasElement => iconFor('vorschau:taler', COIN);
const appleIcon = (): HTMLCanvasElement => iconFor('apfel', { shape: 'apple' });

/** Ein Symbol in beliebiger Vergrößerung (scharfe Pixel). */
function scaled(src: HTMLCanvasElement, k: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width * k;
  c.height = src.height * k;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

function figure(parent: HTMLElement, content: HTMLElement, caption: string): void {
  const f = document.createElement('figure');
  const cap = document.createElement('figcaption');
  cap.textContent = caption;
  f.append(content, cap);
  parent.append(f);
}

function slot(icon: HTMLCanvasElement, n?: number): HTMLElement {
  const s = document.createElement('div');
  s.className = 'slot';
  s.append(scaled(icon, 1));
  if (n) {
    const b = document.createElement('span');
    b.className = 'n';
    b.textContent = String(n);
    s.append(b);
  }
  return s;
}

const fmt = (n: number): string => n.toLocaleString('de-DE');
function purse(el: HTMLElement, amount: number): void {
  el.replaceChildren(scaled(coinIcon(), 1), document.createTextNode(`${fmt(amount)} Taler`));
}

// Glibberschleim
for (const [k, v] of [['Gewicht', '1'], ['Stapelbar', 'ja'], ['Verkauf', '3 Taler'], ['Beute', 'Glibber 90 % · Urglibber sicher 5–10']]) {
  const d = document.createElement('div');
  d.className = 'fact';
  d.innerHTML = `${k}: <b>${v}</b>`;
  document.getElementById('slimeFacts')!.append(d);
}
const si = document.getElementById('slimeIcons')!;
figure(si, slot(slimeIcon(), 23), 'Im Inventar');
figure(si, slot(appleIcon(), 4), 'Apfel zum Vergleich');
figure(si, scaled(slimeIcon(), 4), 'Vierfach');
figure(si, scaled(appleIcon(), 4), 'Apfel, vierfach');

// Taler
const ci = document.getElementById('coinIcons')!;
figure(ci, scaled(coinIcon(), 1), 'Originalgröße');
figure(ci, scaled(coinIcon(), 4), 'Vierfach');
purse(document.getElementById('purse')!, 1234);

// ---------------------------------------------------------------- 3D: der Stand auf der echten Karte

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const labels = document.getElementById('labels')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const FOG = 0xb9cfc4;
scene.background = new THREE.Color(FOG);
scene.fog = new THREE.Fog(FOG, 26, 62);
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 300);

const map = generateForestClearing(1907);
const spot = placeFruitStand(map);
const world = new World(map, scene);
const stand = buildFruitStand();
const sx = spot.x + 0.5, sz = spot.y + 0.5 + STAND_OFFSET_Z;
stand.position.set(sx, world.heightAt(sx, sz), sz);
scene.add(stand);

const hidden = document.createElement('div');
hidden.hidden = true;
document.body.append(hidden);
const ent = (id: number, name: string, x: number, y: number, extra: Partial<EntityState>): EntityView =>
  new EntityView({ id, kind: 'player', name, x, y, dir: 0, headDir: 0, hp: 1, maxHp: 1, sitting: false, dead: false, look: null, walk: null, ...extra }, world, scene, hidden);
const marla = ent(1, 'Marla', spot.npc.x, spot.npc.y, { look: { ...defaultLook('f'), hair: 'bun', hue: 14, weapon: 'none', top: 'band' } });
const novice = ent(2, 'Novice', spot.x + 1, spot.y + 2, { look: defaultLook('m'), dir: 4, headDir: 4 });
const glibber = ent(3, 'Glibber', spot.x - 1, spot.y + 3, { kind: 'monster', monster: 'glibber', dir: 1 });
const views = [marla, novice, glibber];
const items = [
  new GroundView({ id: 1, itemId: 'vorschau:glibberschleim', count: 1, x: spot.x + 0.2, y: spot.y + 3.6 }, world, scene),
  new GroundView({ id: 2, itemId: 'vorschau:glibberschleim', count: 1, x: spot.x - 0.4, y: spot.y + 4.1 }, world, scene),
  new GroundView({ id: 3, itemId: 'apfel', count: 1, x: spot.x + 0.5, y: spot.y + 4.5 }, world, scene),
];

const label = (text: string, cls = ''): HTMLDivElement => {
  const d = document.createElement('div');
  d.className = `lbl ${cls}`;
  d.textContent = text;
  labels.append(d);
  return d;
};
const tags: [EntityView, HTMLDivElement][] = [
  [marla, label('Marla · Obsthändlerin', 'npc')],
  [novice, label('Novice')],
  [glibber, label('Glibber · Lv 1')],
];

const standTarget = new THREE.Vector3(sx + 0.3, world.heightAt(sx, sz), sz + 1.6);
const cam = { yaw: 0, pitch: 0.92, dist: 11, target: standTarget.clone() };
const PRESETS: [string, () => void][] = [
  ['Von vorn', () => Object.assign(cam, { yaw: 0, pitch: 0.92, dist: 11, target: standTarget.clone() })],
  ['Von rechts', () => Object.assign(cam, { yaw: Math.PI / 2, pitch: 0.92, dist: 11, target: standTarget.clone() })],
  ['Von hinten', () => Object.assign(cam, { yaw: Math.PI, pitch: 0.92, dist: 11, target: standTarget.clone() })],
  ['Von links', () => Object.assign(cam, { yaw: -Math.PI / 2, pitch: 0.92, dist: 11, target: standTarget.clone() })],
  ['Nah', () => Object.assign(cam, { yaw: 0.35, pitch: 0.62, dist: 6.5, target: standTarget.clone().add(new THREE.Vector3(0, 0.5, -0.8)) })],
  ['Spielabstand', () => Object.assign(cam, { yaw: 0, pitch: 0.92, dist: 20, target: standTarget.clone() })],
  ['Übersicht', () => Object.assign(cam, { yaw: 0, pitch: 1.25, dist: 95, target: new THREE.Vector3(map.width / 2, 0, map.height / 2 - 4) })],
];
const btns = document.getElementById('camBtns')!;
PRESETS.forEach(([name, fn], i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = name;
  b.setAttribute('aria-pressed', String(i === 0));
  b.addEventListener('click', () => {
    fn();
    btns.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
  });
  btns.append(b);
});

// Drehen und Zoomen wie im Spiel
let drag: number | null = null;
canvas.addEventListener('pointerdown', (e) => {
  drag = e.clientX;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (drag === null) return;
  cam.yaw -= (e.clientX - drag) * 0.008;
  drag = e.clientX;
});
canvas.addEventListener('pointerup', () => (drag = null));
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    cam.dist = Math.max(4, Math.min(100, cam.dist * (e.deltaY > 0 ? 1.1 : 0.9)));
  },
  { passive: false },
);

// Ruhiges Leben: die Figur schaut sich um, der Glibber wabert
const camUp = new THREE.Vector3();
function frame(now: number): void {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const horiz = Math.cos(cam.pitch) * cam.dist;
  camera.position.set(cam.target.x + Math.sin(cam.yaw) * horiz, cam.target.y + Math.sin(cam.pitch) * cam.dist, cam.target.z + Math.cos(cam.yaw) * horiz);
  camera.lookAt(cam.target.x, cam.target.y + 0.6, cam.target.z);
  camera.updateMatrixWorld();
  camUp.setFromMatrixColumn(camera.matrixWorld, 1);
  world.follow(cam.target.x, cam.target.z);
  // Übersicht ohne Nebel, sonst wie im Spiel
  (scene.fog as THREE.Fog).far = cam.dist > 40 ? 1000 : 62;
  (scene.fog as THREE.Fog).near = cam.dist > 40 ? 900 : 26;
  world.update(now);
  for (const v of views) v.update(now, now, cam.yaw);
  for (const g of items) g.update(now);
  const showTags = cam.dist < 40;
  for (const [v, el] of tags) {
    const p = v.headPosition(camUp).project(camera);
    el.hidden = !showTags || p.z > 1;
    el.style.left = `${((p.x + 1) / 2) * w}px`;
    el.style.top = `${((1 - p.y) / 2) * h - 4}px`;
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- Ladenfenster (rechnet schon mit)

interface Row { key: string; name: string; note: string; icon: () => HTMLCanvasElement; have: number; price: number }
const PRICES: { name: string; sell: number | null; buy: number | null; note: string }[] = [
  { name: 'Glibberschleim', sell: 3, buy: null, note: 'häufige Beute, bringt wenig – aber in Mengen' },
  { name: 'Apfel', sell: 6, buy: 15, note: 'Marla verkauft auch Äpfel' },
  { name: 'Holzknüppel', sell: 25, buy: null, note: 'Startwaffe' },
  { name: 'Holzschild', sell: 60, buy: null, note: 'seltene Beute' },
];
const pt = document.getElementById('prices')!;
pt.innerHTML =
  '<thead><tr><th>Gegenstand</th><th class="num">Ankauf</th><th class="num">Verkauf</th><th>Bemerkung</th></tr></thead><tbody>' +
  PRICES.map((p) => `<tr><td>${p.name}</td><td class="num">${p.sell ?? '–'}</td><td class="num">${p.buy ?? '–'}</td><td>${p.note}</td></tr>`).join('') +
  '</tbody>';

const shop = { tab: 'sell' as 'sell' | 'buy', taler: 0 };
const sellRows: Row[] = [
  { key: 'slime', name: 'Glibberschleim', note: 'Material', icon: slimeIcon, have: 23, price: 3 },
  { key: 'apple', name: 'Apfel', note: 'Heilt 16 HP', icon: appleIcon, have: 4, price: 6 },
  { key: 'shield', name: 'Holzschild', note: 'Linke Hand · DEF 3', icon: () => iconFor('holzschild', { shield: 'round' }), have: 1, price: 60 },
];
const buyRows: Row[] = [{ key: 'apple', name: 'Apfel', note: 'Heilt 16 HP', icon: appleIcon, have: 99, price: 15 }];
const qty = new Map<string, number>();

function renderShop(): void {
  const el = document.getElementById('shop')!;
  const rows = shop.tab === 'sell' ? sellRows.filter((r) => r.have > 0) : buyRows;
  const total = rows.reduce((a, r) => a + (qty.get(shop.tab + r.key) ?? 0) * r.price, 0);
  const canBuy = shop.tab === 'buy' && total > shop.taler;
  el.innerHTML = `
    <header><b>Marlas Obststand</b><span class="purse" id="shopPurse"></span></header>
    <div class="say">„${shop.tab === 'sell' ? 'Glibberschleim? Den nehm ich – der hält meine Äpfel frisch. Zeig mal, was du hast.' : 'Frisch vom Baum hinterm Bach. Einer hält dich auf den Beinen.'}“</div>
    <div class="tabs"><button type="button" data-tab="sell" aria-pressed="${shop.tab === 'sell'}">Verkaufen</button><button type="button" data-tab="buy" aria-pressed="${shop.tab === 'buy'}">Kaufen</button></div>
    <ul>${rows
      .map(
        (r) => `<li data-key="${r.key}"><span class="slot"></span><span class="nm">${r.name}<small>${shop.tab === 'sell' ? `${r.have} in den Taschen · ` : ''}${r.note}</small></span>
        <span class="qty"><button type="button" data-d="-1" aria-label="weniger">−</button><output>${qty.get(shop.tab + r.key) ?? 0}</output><button type="button" data-d="1" aria-label="mehr">+</button><button type="button" data-d="all" style="width:auto;padding:0 6px">Alle</button></span>
        <span class="price">${r.price} T</span></li>`,
      )
      .join('')}</ul>
    <footer><span class="sum">${shop.tab === 'sell' ? 'Du bekommst' : 'Du zahlst'} <canvas></canvas> ${fmt(total)} Taler</span><button type="button" id="deal" ${total === 0 || canBuy ? 'disabled' : ''}>${shop.tab === 'sell' ? 'Verkaufen' : 'Kaufen'}</button></footer>`;
  purse(el.querySelector('#shopPurse')!, shop.taler);
  el.querySelector('.sum canvas')!.replaceWith(scaled(coinIcon(), 1));
  el.querySelectorAll('li').forEach((li) => {
    const r = rows.find((x) => x.key === li.dataset.key)!;
    li.querySelector('.slot')!.replaceWith(slot(r.icon(), shop.tab === 'sell' ? r.have : undefined));
    li.querySelectorAll<HTMLButtonElement>('.qty button').forEach((b) =>
      b.addEventListener('click', () => {
        const k = shop.tab + r.key, cur = qty.get(k) ?? 0;
        const max = shop.tab === 'sell' ? r.have : 99;
        qty.set(k, b.dataset.d === 'all' ? max : Math.max(0, Math.min(max, cur + Number(b.dataset.d))));
        renderShop();
      }),
    );
  });
  el.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) =>
    b.addEventListener('click', () => {
      shop.tab = b.dataset.tab as 'sell' | 'buy';
      renderShop();
    }),
  );
  el.querySelector('#deal')!.addEventListener('click', () => {
    for (const r of rows) {
      const n = qty.get(shop.tab + r.key) ?? 0;
      if (shop.tab === 'sell') r.have -= n;
      else sellRows.find((s) => s.key === r.key)!.have += n;
      qty.set(shop.tab + r.key, 0);
    }
    shop.taler += shop.tab === 'sell' ? total : -total;
    renderShop();
  });
}
renderShop();
