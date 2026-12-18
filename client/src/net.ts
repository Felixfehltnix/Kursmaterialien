// WebSocket-Verbindung zum Spielserver.

import type { ClientMessage, ServerMessage } from '../../shared/src/index.js';

export class Net {
  private ws: WebSocket | null = null;
  /** Unterschied zwischen Server- und lokaler Uhr */
  clockOffset = 0;

  constructor(
    private readonly onMessage: (msg: ServerMessage) => void,
    private readonly onStatus: (online: boolean) => void,
    private readonly onOpen: () => void = () => {},
  ) {}

  connect(): void {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => {
      this.onStatus(true);
      this.onOpen();
    };
    ws.onclose = () => {
      this.onStatus(false);
      setTimeout(() => this.connect(), 2000);
    };
    ws.onmessage = (ev) => {
      const msg = JSON.parse(String(ev.data)) as ServerMessage;
      if (msg.t === 'welcome') this.clockOffset = msg.serverTime - Date.now();
      this.onMessage(msg);
    };
  }

  serverNow(): number {
    return Date.now() + this.clockOffset;
  }

  send(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }
}
