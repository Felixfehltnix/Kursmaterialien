// WebSocket-Verteiler: Snapshot beim Verbinden, Deltas nach jedem Tick,
// Figurendetails nur für Clients, die eine Figur ausgewählt haben.

import type { Server } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import type { ClientMessage, DeltaMessage } from '../shared/types.js';
import type { World } from './sim/world.js';

interface ClientState {
  selected: number | null;
  alive: boolean;
}

export class Hub {
  private readonly wss: WebSocketServer;
  private readonly clients = new Map<WebSocket, ClientState>();
  private heartbeat: NodeJS.Timeout;

  constructor(
    server: Server,
    private readonly getWorld: () => World,
    private readonly tickMs: number,
    private readonly maxClients: number,
  ) {
    // Ohne Kompression: spart CPU und RAM; die Deltas sind klein.
    this.wss = new WebSocketServer({ server, path: '/ws', perMessageDeflate: false, maxPayload: 4096 });
    this.wss.on('connection', (ws) => this.onConnect(ws));
    this.heartbeat = setInterval(() => this.ping(), 30000);
  }

  get clientCount(): number {
    return this.clients.size;
  }

  private onConnect(ws: WebSocket): void {
    if (this.clients.size >= this.maxClients) {
      ws.close(1013, 'Zu viele Zuschauer');
      return;
    }
    const state: ClientState = { selected: null, alive: true };
    this.clients.set(ws, state);
    ws.on('pong', () => (state.alive = true));
    ws.on('close', () => this.clients.delete(ws));
    ws.on('error', () => this.clients.delete(ws));
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      let msg: ClientMessage;
      try {
        msg = JSON.parse(data.toString()) as ClientMessage;
      } catch {
        return;
      }
      if (msg?.type === 'select') {
        state.selected = typeof msg.id === 'number' && Number.isInteger(msg.id) ? msg.id : null;
        this.sendDetail(ws, state);
      }
    });
    ws.send(JSON.stringify(this.getWorld().snapshot(this.tickMs)));
  }

  /** Nach jedem Tick aufrufen. */
  broadcast(delta: DeltaMessage): void {
    if (this.clients.size === 0) return;
    const payload = JSON.stringify(delta);
    // Details pro ausgewählter Figur nur einmal serialisieren.
    const details = new Map<number, string>();
    const world = this.getWorld();
    for (const [ws, state] of this.clients) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      // Langsame Clients nicht volllaufen lassen.
      if (ws.bufferedAmount > 1_000_000) continue;
      ws.send(payload);
      if (state.selected !== null) {
        let d = details.get(state.selected);
        if (d === undefined) {
          d = JSON.stringify({ type: 'agentDetail', agent: world.detail(state.selected) });
          details.set(state.selected, d);
        }
        ws.send(d);
      }
    }
  }

  /** Allen Clients einen neuen Snapshot schicken (z. B. nach einem Welt-Reset). */
  resync(): void {
    const payload = JSON.stringify(this.getWorld().snapshot(this.tickMs));
    for (const ws of this.clients.keys()) if (ws.readyState === WebSocket.OPEN) ws.send(payload);
  }

  private sendDetail(ws: WebSocket, state: ClientState): void {
    const agent = state.selected !== null ? this.getWorld().detail(state.selected) : null;
    ws.send(JSON.stringify({ type: 'agentDetail', agent }));
  }

  private ping(): void {
    for (const [ws, state] of this.clients) {
      if (!state.alive) {
        ws.terminate();
        this.clients.delete(ws);
        continue;
      }
      state.alive = false;
      ws.ping();
    }
  }

  close(): void {
    clearInterval(this.heartbeat);
    for (const ws of this.clients.keys()) ws.close(1001, 'Server fährt herunter');
    this.wss.close();
  }
}
