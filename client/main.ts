// Einstiegspunkt des Clients: WebSocket, Eingabe (Verschieben/Zoomen/Auswählen) und Zeichenschleife.

import type { ClientMessage, ServerMessage } from '../shared/types.js';
import { Renderer } from './render.js';
import { ClientWorld } from './state.js';
import { Ui } from './ui.js';

const canvas = document.getElementById('world') as HTMLCanvasElement;
const world = new ClientWorld();
const renderer = new Renderer(canvas, world);
let follow = false;
let socket: WebSocket | null = null;
let hasSnapshot = false;

const ui = new Ui(world, {
  select,
  focus: (x, y) => {
    follow = false;
    ui.setFollow(false);
    renderer.centerOn(x, y);
  },
  toggleFollow: () => {
    follow = !follow;
    return follow;
  },
});

function send(msg: ClientMessage): void {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg));
}

function select(id: number | null): void {
  world.selected = id;
  if (id === null) {
    world.detail = null;
    follow = false;
    ui.setFollow(false);
    ui.showAgent(null);
  }
  send({ type: 'select', id });
}

// ------------------------------------------------------------ Netzwerk

let retry = 0;
function connect(): void {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(`${proto}//${location.host}/ws`);
  socket = ws;
  ui.setStatus('connecting', 'Verbinde …');

  ws.onopen = () => {
    retry = 0;
    ui.setStatus('online', 'Verbunden');
    if (world.selected !== null) send({ type: 'select', id: world.selected });
  };

  ws.onmessage = (ev) => {
    let msg: ServerMessage;
    try {
      msg = JSON.parse(ev.data as string) as ServerMessage;
    } catch {
      return;
    }
    switch (msg.type) {
      case 'snapshot': {
        const first = !hasSnapshot;
        world.applySnapshot(msg);
        renderer.rebuildTerrain();
        ui.resetChronicle(world.chronicle);
        ui.updateSettlements();
        if (first) {
          hasSnapshot = true;
          // Auf die Figuren zentrieren
          const agents = [...world.agents.values()];
          if (agents.length) {
            const cx = agents.reduce((s, a) => s + a.x, 0) / agents.length;
            const cy = agents.reduce((s, a) => s + a.y, 0) / agents.length;
            renderer.centerOn(cx, cy);
          } else renderer.centerOn(world.width / 2, world.height / 2);
          renderer.camera.scale = 14;
        }
        break;
      }
      case 'delta': {
        if (!hasSnapshot) return;
        const changed = world.applyDelta(msg);
        if (changed.length) renderer.updateTiles(changed);
        if (msg.chronicle) ui.appendChronicle(msg.chronicle);
        if (msg.settlements || msg.buildings || msg.removedSettlements) ui.updateSettlements();
        if (world.selected !== null && !world.agents.has(world.selected)) {
          // Ausgewählte Figur ist gestorben – Details bleiben bis zur nächsten Auswahl stehen.
          follow = false;
          ui.setFollow(false);
        }
        break;
      }
      case 'agentDetail':
        if (msg.agent && msg.agent.id === world.selected) {
          world.detail = msg.agent;
          ui.showAgent(msg.agent);
        }
        break;
    }
  };

  ws.onclose = () => {
    socket = null;
    ui.setStatus('offline', 'Verbindung getrennt – neuer Versuch …');
    const delay = Math.min(15000, 1000 * 2 ** retry++);
    setTimeout(connect, delay);
  };
}

// ------------------------------------------------------------ Eingabe

const pointers = new Map<number, { x: number; y: number }>();
let dragMoved = 0;
let pinchDist = 0;

function localPos(e: { clientX: number; clientY: number }): [number, number] {
  const r = canvas.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
}

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  dragMoved = 0;
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
  }
  canvas.classList.add('dragging');
});

canvas.addEventListener('pointermove', (e) => {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  const dx = e.clientX - prev.x;
  const dy = e.clientY - prev.y;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const cam = renderer.camera;
  if (pointers.size === 1) {
    dragMoved += Math.abs(dx) + Math.abs(dy);
    if (dragMoved > 4) {
      follow = false;
      ui.setFollow(false);
    }
    cam.x -= dx / cam.scale;
    cam.y -= dy / cam.scale;
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchDist > 0) {
      const [vw, vh] = renderer.viewSize;
      const [mx, my] = localPos({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
      cam.zoomAt(d / pinchDist, mx, my, vw, vh);
    }
    pinchDist = d;
    dragMoved = 99;
  }
});

function endPointer(e: PointerEvent): void {
  const wasClick = pointers.size === 1 && dragMoved <= 4;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchDist = 0;
  if (pointers.size === 0) canvas.classList.remove('dragging');
  if (wasClick && e.type === 'pointerup') handleClick(e);
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const [sx, sy] = localPos(e);
    const [vw, vh] = renderer.viewSize;
    renderer.camera.zoomAt(Math.exp(-e.deltaY * 0.0015), sx, sy, vw, vh);
  },
  { passive: false },
);

function handleClick(e: PointerEvent): void {
  const [sx, sy] = localPos(e);
  const [vw, vh] = renderer.viewSize;
  const [wx, wy] = renderer.camera.screenToWorld(sx, sy, vw, vh);
  const now = performance.now();
  let best: number | null = null;
  let bestD = Math.max(0.9, 10 / renderer.camera.scale);
  for (const a of world.agents.values()) {
    const [ax, ay] = world.interpolated(a, now);
    const d = Math.hypot(ax + 0.5 - wx, ay + 0.5 - wy);
    if (d < bestD) {
      best = a.id;
      bestD = d;
    }
  }
  select(best);
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') select(null);
  const cam = renderer.camera;
  const step = 40 / cam.scale;
  if (e.key === 'ArrowLeft') cam.x -= step;
  if (e.key === 'ArrowRight') cam.x += step;
  if (e.key === 'ArrowUp') cam.y -= step;
  if (e.key === 'ArrowDown') cam.y += step;
  if (e.key === '+') cam.scale = Math.min(cam.maxScale, cam.scale * 1.25);
  if (e.key === '-') cam.scale = Math.max(cam.minScale, cam.scale / 1.25);
});

// ------------------------------------------------------------ Schleife

new ResizeObserver(() => renderer.resize()).observe(canvas);
renderer.resize();

let lastHud = 0;
function frame(now: number): void {
  if (follow && world.selected !== null) {
    const a = world.agents.get(world.selected);
    if (a) {
      const [x, y] = world.interpolated(a, now);
      renderer.centerOn(x, y);
    }
  }
  renderer.draw(now);
  if (now - lastHud > 250) {
    lastHud = now;
    ui.updateHud(world.clock, world.stats, world.smoothTimeOfDay(now));
  }
  requestAnimationFrame(frame);
}

connect();
requestAnimationFrame(frame);
