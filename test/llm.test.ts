import { describe, expect, it } from 'vitest';
import type { ChatMessage, LlmClient } from '../server/llm/client.js';
import { cleanThought, extractJsonObject, matchChoice, parseAnswer } from '../server/llm/parser.js';
import { buildMessages } from '../server/llm/prompts.js';
import { ThoughtQueue } from '../server/llm/queue.js';
import type { ThoughtRequest, ThoughtResult } from '../server/sim/thoughts.js';

let nextId = 1;
function req(over: Partial<ThoughtRequest> = {}): ThoughtRequest {
  return {
    id: nextId++,
    kind: 'crisis',
    agentId: 1,
    priority: 1,
    persona: { name: 'Mira', ageYears: 30, traits: 'neugierig', needs: 'ohne Sinn', memories: ['Baute eine Hütte.'] },
    situation: 'Mira steckt in einer Lebenskrise.',
    choices: ['aufbrechen', 'bauen', 'zurückziehen', 'gesellschaft suchen'],
    wantsName: false,
    fallback: { choice: 'bauen', thought: 'Ersatzgedanke.', name: null },
    data: {},
    ...over,
  };
}

describe('parseAnswer', () => {
  it('liest sauberes JSON', () => {
    const a = parseAnswer('{"entscheidung": "aufbrechen", "gedanke": "Ich gehe."}', req());
    expect(a).toEqual({ choice: 'aufbrechen', thought: 'Ich gehe.', name: null });
  });

  it('verträgt Text und Codeblöcke um das JSON herum', () => {
    const raw = 'Klar! Hier ist meine Antwort:\n```json\n{"entscheidung": "bauen", "gedanke": "Ich baue."}\n```';
    expect(parseAnswer(raw, req())?.choice).toBe('bauen');
  });

  it('repariert einfache Anführungszeichen und Kommas am Ende', () => {
    expect(parseAnswer("{'entscheidung': 'bauen', 'gedanke': 'Ja.',}", req())?.choice).toBe('bauen');
  });

  it('repariert Schlüssel ohne Anführungszeichen', () => {
    expect(parseAnswer('{entscheidung: "bauen", gedanke: "Gut."}', req())?.choice).toBe('bauen');
  });

  it('versteht englische Schlüssel und Groß-/Kleinschreibung', () => {
    expect(parseAnswer('{"Decision": "Bauen", "Thought": "Okay."}', req())?.choice).toBe('bauen');
  });

  it('ordnet ungefähre Entscheidungen einer Option zu', () => {
    expect(parseAnswer('{"entscheidung": "Gesellschaft", "gedanke": "Hallo."}', req())?.choice).toBe('gesellschaft suchen');
  });

  it('lehnt unbekannte Entscheidungen ab', () => {
    expect(parseAnswer('{"entscheidung": "fliegen", "gedanke": "Hui."}', req())).toBeNull();
  });

  it('nimmt die Ersatz-Begründung, wenn nur die Entscheidung kommt', () => {
    expect(parseAnswer('{"entscheidung": "bauen"}', req())?.thought).toBe('Ersatzgedanke.');
  });

  it('kommt mit abgeschnittenen Antworten zurecht', () => {
    expect(parseAnswer('{"entscheidung": "bauen", "gedanke": "Ich will etwas Bleib', req())?.choice).toBe('bauen');
  });

  it('liest Namen und säubert sie', () => {
    const r = req({ kind: 'nameChild', choices: [], wantsName: true, fallback: { choice: null, name: 'Ina', thought: 'x' } });
    expect(parseAnswer('{"name": "lumi!", "gedanke": "Willkommen."}', r)).toEqual({ choice: null, name: 'Lumi', thought: 'Willkommen.' });
    expect(parseAnswer('{"name": ""}', r)).toBeNull();
  });

  it('nimmt beim Tagebuch notfalls den Rohtext', () => {
    const r = req({ kind: 'diary', choices: [] });
    expect(parseAnswer('Heute war ein schöner Tag am Meer.', r)?.thought).toBe('Heute war ein schöner Tag am Meer.');
    expect(parseAnswer('{"gedanke": "Ruhig."}', r)?.thought).toBe('Ruhig.');
  });

  it('gibt bei Müll null zurück', () => {
    expect(parseAnswer('', req())).toBeNull();
    expect(parseAnswer('}{', req())).toBeNull();
  });
});

describe('Parser-Hilfen', () => {
  it('extractJsonObject findet verschachtelte Objekte und ignoriert Klammern in Strings', () => {
    expect(extractJsonObject('x {"a": "}", "b": {"c": 1}} y')).toBe('{"a": "}", "b": {"c": 1}}');
  });

  it('matchChoice', () => {
    expect(matchChoice('abwarten.', ['gestehen', 'abwarten'])).toBe('abwarten');
    expect(matchChoice(null, ['a'])).toBeNull();
  });

  it('cleanThought kürzt lange Gedanken', () => {
    const long = 'Ich denke nach. '.repeat(30);
    const t = cleanThought(long)!;
    expect(t.length).toBeLessThanOrEqual(182);
    expect(cleanThought('„Hallo Welt“')).toBe('Hallo Welt');
  });
});

describe('buildMessages', () => {
  it('enthält Persona, Lage und die festen Optionen', () => {
    const [sys, user] = buildMessages(req());
    expect(sys.role).toBe('system');
    expect(user.content).toContain('Mira');
    expect(user.content).toContain('"gesellschaft suchen"');
    expect(user.content).toContain('entscheidung');
  });
});

class FakeClient implements LlmClient {
  calls = 0;
  active = 0;
  maxActive = 0;
  seen: string[] = [];
  constructor(private readonly respond: (m: ChatMessage[]) => Promise<string>) {}
  async complete(messages: ChatMessage[]): Promise<string> {
    this.calls++;
    this.active++;
    this.maxActive = Math.max(this.maxActive, this.active);
    this.seen.push(messages[1].content);
    try {
      return await this.respond(messages);
    } finally {
      this.active--;
    }
  }
}

const tick = (ms = 2): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe('ThoughtQueue', () => {
  const opts = { maxQueue: 3, timeoutMs: 1000, maxTokens: 50 };

  it('beantwortet ohne LLM sofort mit der Ersatzantwort', () => {
    const results: ThoughtResult[] = [];
    const q = new ThoughtQueue(null, (r) => results.push(r), opts);
    const r = req();
    q.enqueue(r);
    expect(results).toEqual([{ requestId: r.id, ...r.fallback, source: 'fallback' }]);
  });

  it('schickt immer nur eine Anfrage gleichzeitig', async () => {
    const client = new FakeClient(async () => {
      await tick(3);
      return '{"entscheidung": "aufbrechen", "gedanke": "Los."}';
    });
    const results: ThoughtResult[] = [];
    const q = new ThoughtQueue(client, (r) => results.push(r), { ...opts, maxQueue: 10 });
    for (let i = 0; i < 4; i++) q.enqueue(req());
    await q.drain();
    expect(client.maxActive).toBe(1);
    expect(results).toHaveLength(4);
    expect(results.every((r) => r.source === 'llm' && r.choice === 'aufbrechen')).toBe(true);
  });

  it('arbeitet wichtige Anfragen zuerst ab', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const client = new FakeClient(async () => {
      await gate;
      return '{"gedanke": "Alles gut."}';
    });
    const order: number[] = [];
    const q = new ThoughtQueue(client, (r) => order.push(r.requestId), { ...opts, maxQueue: 10 });
    const first = req({ kind: 'diary', choices: [] });
    const low = req({ kind: 'diary', choices: [], priority: 0 });
    const high = req({ kind: 'diary', choices: [], priority: 5 });
    q.enqueue(first); // läuft sofort
    q.enqueue(low);
    q.enqueue(high);
    release();
    await q.drain();
    expect(order).toEqual([first.id, high.id, low.id]);
  });

  it('verwirft bei voller Schlange die unwichtigste Anfrage', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const client = new FakeClient(async () => {
      await gate;
      return '{"gedanke": "Alles gut."}';
    });
    const results: ThoughtResult[] = [];
    const q = new ThoughtQueue(client, (r) => results.push(r), { ...opts, maxQueue: 2 });
    const first = req({ kind: 'diary', choices: [], priority: 1 });
    q.enqueue(first); // in Bearbeitung
    const a = req({ kind: 'diary', choices: [], priority: 1 });
    const b = req({ kind: 'diary', choices: [], priority: 2 });
    const c = req({ kind: 'diary', choices: [], priority: 3 });
    q.enqueue(a);
    q.enqueue(b);
    q.enqueue(c); // verdrängt a
    expect(results.find((r) => r.requestId === a.id)?.source).toBe('fallback');
    const d = req({ kind: 'diary', choices: [], priority: 0 });
    q.enqueue(d); // zu unwichtig -> sofort Ersatz
    expect(results.find((r) => r.requestId === d.id)?.source).toBe('fallback');
    release();
    await q.drain();
    const answered = results.filter((r) => r.source === 'llm').map((r) => r.requestId);
    expect(answered).toEqual([first.id, c.id, b.id]);
    expect(q.getStats().dropped).toBe(2);
  });

  it('nutzt bei Fehlern die Ersatzantwort und pausiert nach mehreren Fehlern', async () => {
    const client = new FakeClient(async () => {
      throw new Error('Verbindung abgelehnt');
    });
    const results: ThoughtResult[] = [];
    let now = 1000;
    const q = new ThoughtQueue(client, (r) => results.push(r), { ...opts, maxQueue: 10, failureThreshold: 2, pauseMs: 5000 }, () => now);
    q.enqueue(req());
    await q.drain();
    q.enqueue(req());
    await q.drain();
    expect(results.map((r) => r.source)).toEqual(['fallback', 'fallback']);
    expect(client.calls).toBe(2);
    // Pausiert: kein weiterer Aufruf
    q.enqueue(req());
    expect(client.calls).toBe(2);
    expect(results).toHaveLength(3);
    // Nach der Pause wieder aktiv
    now += 6000;
    q.enqueue(req());
    await q.drain();
    expect(client.calls).toBe(3);
  });

  it('nutzt bei unbrauchbarer Antwort die Ersatzantwort', async () => {
    const client = new FakeClient(async () => 'Ich weiß es nicht.');
    const results: ThoughtResult[] = [];
    const q = new ThoughtQueue(client, (r) => results.push(r), opts);
    const r = req();
    q.enqueue(r);
    await q.drain();
    expect(results[0]).toEqual({ requestId: r.id, ...r.fallback, source: 'fallback' });
  });
});
