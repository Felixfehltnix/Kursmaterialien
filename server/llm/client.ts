// HTTP-Client für OpenAI-kompatible Chat-Schnittstellen.
// llama.cpp (llama-server) bietet dieselbe Schnittstelle unter /v1/chat/completions,
// daher genügt eine Implementierung für lokale und externe Modelle.

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface CompleteOptions {
  maxTokens: number;
  timeoutMs: number;
}

export interface LlmClient {
  complete(messages: ChatMessage[], opts: CompleteOptions): Promise<string>;
}

export interface OpenAiClientOptions {
  url: string;
  apiKey: string;
  model: string;
  /** llama.cpp-spezifische Optionen mitsenden (z. B. Prompt-Cache) */
  llamaCpp: boolean;
}

export class OpenAiCompatibleClient implements LlmClient {
  private readonly endpoint: string;

  constructor(private readonly opts: OpenAiClientOptions) {
    const base = opts.url.replace(/\/+$/, '');
    this.endpoint = base.endsWith('/v1') ? `${base}/chat/completions` : `${base}/v1/chat/completions`;
  }

  async complete(messages: ChatMessage[], opts: CompleteOptions): Promise<string> {
    const body: Record<string, unknown> = {
      model: this.opts.model,
      messages,
      max_tokens: opts.maxTokens,
      temperature: 0.8,
      top_p: 0.9,
      response_format: { type: 'json_object' },
    };
    if (this.opts.llamaCpp) body.cache_prompt = true;

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.opts.apiKey) headers.Authorization = `Bearer ${this.opts.apiKey}`;

    const res = await fetch(this.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(opts.timeoutMs),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`LLM antwortet mit HTTP ${res.status}: ${text.slice(0, 200)}`);
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new Error('LLM-Antwort ohne Inhalt');
    return content;
  }
}
