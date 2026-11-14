// Gedanken-Worker: Warteschlange mit Priorität und Höchstlänge.
// Es läuft immer nur eine Anfrage gleichzeitig. Bei Fehlern, Zeitüberschreitung
// oder voller Schlange greift die regelbasierte Ersatzantwort.

import type { ThoughtRequest, ThoughtResult } from '../sim/thoughts.js';
import type { LlmClient } from './client.js';
import { parseAnswer } from './parser.js';
import { buildMessages } from './prompts.js';

export interface QueueOptions {
  maxQueue: number;
  timeoutMs: number;
  maxTokens: number;
  /** Nach so vielen Fehlern in Folge pausiert das LLM */
  failureThreshold?: number;
  /** Dauer der Pause in ms */
  pauseMs?: number;
  log?: (msg: string) => void;
}

export interface QueueStats {
  queued: number;
  busy: boolean;
  answered: number;
  fallbacks: number;
  dropped: number;
  failures: number;
  avgMs: number;
  pausedUntil: number;
}

export class ThoughtQueue {
  private readonly queue: ThoughtRequest[] = [];
  private busy = false;
  private consecutiveFailures = 0;
  private pausedUntil = 0;
  private totalMs = 0;
  private stopped = false;
  readonly stats = { answered: 0, fallbacks: 0, dropped: 0, failures: 0 };

  constructor(
    private readonly client: LlmClient | null,
    private readonly onResult: (r: ThoughtResult) => void,
    private readonly opts: QueueOptions,
    private readonly now: () => number = Date.now,
  ) {}

  /** Nimmt eine Anfrage an. Ist die Schlange voll, fliegt die unwichtigste raus. */
  enqueue(req: ThoughtRequest): void {
    if (!this.client || this.stopped || this.now() < this.pausedUntil) {
      this.resolveFallback(req);
      return;
    }
    if (this.queue.length >= this.opts.maxQueue) {
      // Unwichtigste (bei Gleichstand älteste) Anfrage suchen
      let worst = 0;
      for (let i = 1; i < this.queue.length; i++) {
        if (this.queue[i].priority < this.queue[worst].priority) worst = i;
      }
      if (this.queue[worst].priority >= req.priority) {
        this.stats.dropped++;
        this.resolveFallback(req);
        return;
      }
      const [dropped] = this.queue.splice(worst, 1);
      this.stats.dropped++;
      this.resolveFallback(dropped);
    }
    // Einfügen nach Priorität (stabil: gleiche Priorität hinten anstellen)
    let i = this.queue.length;
    while (i > 0 && this.queue[i - 1].priority < req.priority) i--;
    this.queue.splice(i, 0, req);
    void this.pump();
  }

  getStats(): QueueStats {
    const answered = this.stats.answered || 1;
    return {
      queued: this.queue.length,
      busy: this.busy,
      ...this.stats,
      avgMs: Math.round(this.totalMs / answered),
      pausedUntil: this.pausedUntil,
    };
  }

  /** Beendet den Worker; verbleibende Anfragen erhalten ihre Ersatzantwort. */
  stop(): void {
    this.stopped = true;
    for (const req of this.queue.splice(0)) this.resolveFallback(req);
  }

  /** Wartet, bis die Schlange leer ist (für Tests). */
  async drain(): Promise<void> {
    while (this.busy || this.queue.length > 0) await new Promise((r) => setTimeout(r, 1));
  }

  private async pump(): Promise<void> {
    if (this.busy || !this.client) return;
    this.busy = true;
    try {
      while (this.queue.length > 0 && !this.stopped) {
        const req = this.queue.shift()!;
        if (this.now() < this.pausedUntil) {
          this.resolveFallback(req);
          continue;
        }
        await this.process(req, this.client);
      }
    } finally {
      this.busy = false;
    }
  }

  private async process(req: ThoughtRequest, client: LlmClient): Promise<void> {
    const start = this.now();
    try {
      const raw = await client.complete(buildMessages(req), {
        maxTokens: this.opts.maxTokens,
        timeoutMs: this.opts.timeoutMs,
      });
      this.consecutiveFailures = 0;
      const answer = parseAnswer(raw, req);
      if (!answer) {
        this.opts.log?.(`LLM-Antwort unbrauchbar (${req.kind}): ${raw.slice(0, 120)}`);
        this.resolveFallback(req);
        return;
      }
      this.totalMs += this.now() - start;
      this.stats.answered++;
      this.onResult({ requestId: req.id, ...answer, source: 'llm' });
    } catch (err) {
      this.stats.failures++;
      this.consecutiveFailures++;
      this.opts.log?.(`LLM-Fehler (${req.kind}): ${(err as Error).message}`);
      if (this.consecutiveFailures >= (this.opts.failureThreshold ?? 3)) {
        this.pausedUntil = this.now() + (this.opts.pauseMs ?? 60000);
        this.consecutiveFailures = 0;
        this.opts.log?.('LLM pausiert nach mehreren Fehlern; Ersatzlogik übernimmt vorübergehend.');
        // Wartende Anfragen nicht hängen lassen
        for (const r of this.queue.splice(0)) this.resolveFallback(r);
      }
      this.resolveFallback(req);
    }
  }

  private resolveFallback(req: ThoughtRequest): void {
    this.stats.fallbacks++;
    this.onResult({ requestId: req.id, ...req.fallback, source: 'fallback' });
  }
}
