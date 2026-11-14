import { describe, expect, it } from 'vitest';
import type { ChatMessage, LlmClient } from '../server/llm/client.js';
import { extractJsonObject, matchChoice, onlyEmojis, parseAnswer } from '../server/llm/parser.js';
import { buildMessages } from '../server/llm/prompts.js';
import { ThoughtQueue } from '../server/llm/queue.js';
import type { ThoughtRequest, ThoughtResult } from '../server/sim/thoughts.js';

let nextId = 1;
function req(over: Partial<ThoughtRequest> = {}): ThoughtRequest {
  return {
    id: nextId++,
    kind: 'intent',
    agentId: 1,
    priority: 1,
    persona: { ageYears: 30, traits: 'neugierig', needs: 'hungrig', social: 'Mag Ka.', memories: ['Baute einen Unterstand.'] },
    situation: 'Es ist Tag. Was hat die Figur als Nächstes vor?',
    choices: ['Holz sammeln', 'fischen', 'erkunden', 'nachdenken', 'mit anderen zusammen sein'],
    fallback: { choice: 'fischen', thought: '🐟', idea: null, traits: null },
    data: {},
    ...over,
  };
}

describe('parseAnswer – Absichten', () => {
  it('liest sauberes JSON', () => {
    expect(parseAnswer('{"wahl": "erkunden", "gedanke": "🧭✨"}', req())).toEqual({
      choice: 'erkunden',
      thought: '🧭✨',
      idea: null,
      traits: null,
    });
  });

  it('verträgt Text und Codeblöcke um das JSON herum', () => {
    const raw = 'Klar!\n```json\n{"wahl": "nachdenken", "gedanke": "💭"}\n```';
    expect(parseAnswer(raw, req())?.choice).toBe('nachdenken');
  });

  it('repariert einfache Anführungszeichen, Kommas am Ende und Schlüssel ohne Anführungszeichen', () => {
    expect(parseAnswer("{'wahl': 'fischen', 'gedanke': '🐟',}", req())?.choice).toBe('fischen');
    expect(parseAnswer('{wahl: "erkunden", gedanke: "🧭"}', req())?.choice).toBe('erkunden');
  });

  it('ordnet ungefähre Antworten einer Option zu', () => {
    expect(parseAnswer('{"Wahl": "Holz"}', req())?.choice).toBe('Holz sammeln');
    expect(parseAnswer('{"entscheidung": "zusammen sein"}', req())?.choice).toBe('mit anderen zusammen sein');
  });

  it('lehnt unbekannte Optionen ab', () => {
    expect(parseAnswer('{"wahl": "fliegen"}', req())).toBeNull();
  });

  it('Gedanken bestehen nur aus Emojis – Wörter werden entfernt', () => {
    expect(parseAnswer('{"wahl": "fischen", "gedanke": "Ich habe Hunger 🐟 😋"}', req())?.thought).toBe('🐟😋');
    // Ohne Emojis: Ersatzgedanke
    expect(parseAnswer('{"wahl": "fischen", "gedanke": "Hunger"}', req())?.thought).toBe('🐟');
  });

  it('kommt mit abgeschnittenen Antworten zurecht', () => {
    expect(parseAnswer('{"wahl": "erkunden", "gedanke": "🧭', req())?.choice).toBe('erkunden');
  });

  it('gibt bei Müll null zurück', () => {
    expect(parseAnswer('', req())).toBeNull();
    expect(parseAnswer('}{', req())).toBeNull();
  });
});

describe('parseAnswer – Reaktionen', () => {
  it('liest eine Reaktion auf Unrecht', () => {
    const r = req({ kind: 'reaction', choices: ['verzeihen', 'rächen', 'meiden', 'Freunde holen'], fallback: { choice: 'meiden', thought: '🙈', idea: null, traits: null } });
    expect(parseAnswer('{"wahl": "Rache", "gedanke": "😤"}', r)).toBeNull();
    expect(parseAnswer('{"wahl": "rächen", "gedanke": "😤⚔️"}', r)?.choice).toBe('rächen');
    expect(parseAnswer('{"wahl": "freunde"}', r)?.choice).toBe('Freunde holen');
  });
});

describe('parseAnswer – Ideen', () => {
  const ideaReq = (): ThoughtRequest =>
    req({ kind: 'idea', choices: [], fallback: { choice: null, thought: '💡', idea: null, traits: null } });

  it('liest eine frei erfundene Idee', () => {
    const a = parseAnswer(
      '{"emoji": "🛶", "art": "bauwerk", "zweck": "fischen", "materialien": {"holz": 8, "faser": 3}, "gedanke": "💡🛶"}',
      ideaReq(),
    );
    expect(a?.idea).toEqual({ emoji: '🛶', kind: 'structure', purpose: 'fishing', materials: { wood: 8, fiber: 3 } });
    expect(a?.thought).toBe('💡🛶');
  });

  it('versteht Synonyme und Listen von Materialien', () => {
    const a = parseAnswer('{"art": "Werkzeug", "zweck": "Ernte", "materialien": ["Stock", "Kiesel"]}', ideaReq());
    expect(a?.idea?.kind).toBe('tool');
    expect(a?.idea?.purpose).toBe('gathering');
    expect(a?.idea?.materials).toEqual({ wood: 3, stone: 3 });
    expect(a?.idea?.emoji).toBe('🪓');
  });

  it('erkennt Waffen und Verteidigung (auch "Schutzwall" nicht als Unterschlupf)', () => {
    expect(parseAnswer('{"art": "werkzeug", "zweck": "Waffe", "materialien": {"holz": 1, "stein": 1}}', ideaReq())?.idea?.purpose).toBe('weapon');
    expect(parseAnswer('{"art": "bauwerk", "zweck": "Schutzwall", "materialien": {"holz": 12}}', ideaReq())?.idea?.purpose).toBe('defense');
  });

  it('verwirft unbekannte Materialien und begrenzt Mengen', () => {
    const a = parseAnswer('{"art": "bauwerk", "zweck": "schutz", "materialien": {"gold": 5, "holz": 999}}', ideaReq());
    expect(a?.idea?.materials).toEqual({ wood: 20 });
  });

  it('gibt null zurück, wenn Art, Zweck oder Material fehlen', () => {
    expect(parseAnswer('{"art": "bauwerk", "materialien": {"holz": 3}}', ideaReq())).toBeNull();
    expect(parseAnswer('{"art": "bauwerk", "zweck": "schutz", "materialien": {"gold": 3}}', ideaReq())).toBeNull();
  });
});

describe('parseAnswer – Eigenschaften', () => {
  const traitReq = (): ThoughtRequest =>
    req({ kind: 'traits', choices: [], fallback: { choice: null, thought: '👶', idea: null, traits: null } });

  it('liest Zahlen und skaliert 0–10 auf 0–1', () => {
    const a = parseAnswer('{"neugier": 0.8, "fleiss": 7, "geselligkeit": "0,4", "melancholie": 0.1}', traitReq());
    expect(a?.traits).toEqual({ curiosity: 0.8, diligence: 0.7, sociability: 0.4, melancholy: 0.1, temper: 0.4 });
    const b = parseAnswer('{"neugier": 0.8, "fleiß": 0.2, "geselligkeit": 0.4, "melancholie": 0.1, "reizbarkeit": 0.9}', traitReq());
    expect(b?.traits?.temper).toBe(0.9);
  });

  it('gibt null zurück, wenn etwas fehlt', () => {
    expect(parseAnswer('{"neugier": 0.8}', traitReq())).toBeNull();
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

  it('onlyEmojis behält zusammengesetzte Emojis', () => {
    expect(onlyEmojis('a 👨‍👩‍👧 b ❤️ c')).toBe('👨‍👩‍👧❤️');
    expect(onlyEmojis('nur Text')).toBeNull();
  });
});

describe('buildMessages', () => {
  it('enthält Persona, Lage und die festen Optionen', () => {
    const [sys, user] = buildMessages(req());
    expect(sys.content).toContain('Emojis');
    expect(user.content).toContain('neugierig');
    expect(user.content).toContain('"erkunden"');
  });

  it('beschreibt bei Ideen Materialien, Arten und Zwecke', () => {
    const [, user] = buildMessages(req({ kind: 'idea', choices: [] }));
    expect(user.content).toContain('holz');
    expect(user.content).toContain('werkzeug');
    expect(user.content).toContain('schutz');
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
      return '{"wahl": "erkunden", "gedanke": "🧭"}';
    });
    const results: ThoughtResult[] = [];
    const q = new ThoughtQueue(client, (r) => results.push(r), { ...opts, maxQueue: 10 });
    for (let i = 0; i < 4; i++) q.enqueue(req());
    await q.drain();
    expect(client.maxActive).toBe(1);
    expect(results).toHaveLength(4);
    expect(results.every((r) => r.source === 'llm' && r.choice === 'erkunden')).toBe(true);
  });

  it('arbeitet wichtige Anfragen zuerst ab', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const client = new FakeClient(async () => {
      await gate;
      return '{"wahl": "fischen", "gedanke": "🐟"}';
    });
    const order: number[] = [];
    const q = new ThoughtQueue(client, (r) => order.push(r.requestId), { ...opts, maxQueue: 10 });
    const first = req();
    const low = req({ priority: 0 });
    const high = req({ priority: 5 });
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
      return '{"wahl": "fischen", "gedanke": "🐟"}';
    });
    const results: ThoughtResult[] = [];
    const q = new ThoughtQueue(client, (r) => results.push(r), { ...opts, maxQueue: 2 });
    const first = req({ priority: 1 });
    q.enqueue(first); // in Bearbeitung
    const a = req({ priority: 1 });
    const b = req({ priority: 2 });
    const c = req({ priority: 3 });
    q.enqueue(a);
    q.enqueue(b);
    q.enqueue(c); // verdrängt a
    expect(results.find((r) => r.requestId === a.id)?.source).toBe('fallback');
    const d = req({ priority: 0 });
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
