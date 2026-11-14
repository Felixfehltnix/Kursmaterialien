// Seitenleiste: zeigt nur die ausgewählte Figur – möglichst ohne Worte.

import { ACTION_EMOJI, type AgentDetail, MATERIAL_EMOJI, MATERIALS, PURPOSE_EMOJI } from '../shared/types.js';
import type { ClientWorld } from './state.js';

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Element #${id} fehlt`);
  return el as T;
};

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export interface UiHandlers {
  select(id: number | null): void;
  toggleFollow(): boolean;
}

export class Ui {
  private readonly statusEl = $('status');
  private readonly skyEl = $('sky');
  private readonly sidebar = $('sidebar');
  private readonly agentName = $('agent-name');
  private readonly agentBody = $('agent-body');
  private readonly followBtn = $<HTMLButtonElement>('follow-btn');
  private lastSky = '';

  constructor(
    private readonly world: ClientWorld,
    handlers: UiHandlers,
    private readonly onResize: () => void,
  ) {
    $('close-agent').addEventListener('click', () => handlers.select(null));
    this.followBtn.addEventListener('click', () => {
      this.followBtn.setAttribute('aria-pressed', String(handlers.toggleFollow()));
    });
    this.agentBody.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-agent]');
      if (t) handlers.select(Number(t.dataset.agent));
    });
  }

  setStatus(state: 'connecting' | 'online' | 'offline', text: string): void {
    this.statusEl.className = `status ${state}`;
    this.statusEl.textContent = text;
  }

  setFollow(on: boolean): void {
    this.followBtn.setAttribute('aria-pressed', String(on));
  }

  /** Nur ein kleines Himmelssymbol – keine Zahlen, keine Statistik. */
  updateSky(tod: number): void {
    const icon = tod < 0.22 || tod > 0.86 ? '🌙' : tod < 0.3 ? '🌅' : tod > 0.78 ? '🌇' : '☀️';
    if (icon !== this.lastSky) {
      this.lastSky = icon;
      this.skyEl.textContent = icon;
    }
  }

  showAgent(d: AgentDetail | null): void {
    const wasHidden = this.sidebar.hidden;
    this.sidebar.hidden = d === null;
    if (wasHidden !== this.sidebar.hidden) this.onResize();
    if (!d) return;
    this.agentName.textContent = d.name;

    const bar = (emoji: string, title: string, value: number, cls = ''): string =>
      `<span title="${title}">${emoji}</span><div class="bar ${cls}${!cls && value < 0.3 ? ' warn' : ''}"><span style="width:${Math.round(value * 100)}%"></span></div>`;
    const link = (id: number, name: string): string => `<span class="link" data-agent="${id}">${esc(name)}</span>`;
    const inv = (id: number): string => this.world.inventions.get(id)?.emoji ?? '❔';

    const partner = d.partnerId !== null ? this.world.agents.get(d.partnerId) : undefined;
    const children = d.childrenIds.map((id) => this.world.agents.get(id)).filter((c) => c !== undefined);

    let html = `<div class="meta">${d.child ? '🧒' : '🧑'} ${d.ageYears} · ${'🌱'.repeat(Math.min(d.generation, 6))}${d.settlementName ? ` · 🏘️ ${esc(d.settlementName)}` : ''}</div>`;
    html += `<div class="big" title="Tätigkeit und Gedanke">${ACTION_EMOJI[d.action]} ${d.thinking ? '💭' : esc(d.thought)}</div>`;
    if (d.say) html += `<div class="row"><span class="chip word">💬 ${esc(d.say)}</span></div>`;
    if (d.intent || d.project !== null) {
      html += `<div class="row">`;
      if (d.intent) html += `<span class="chip" title="Absicht">🎯 ${esc(d.intent)}</span>`;
      if (d.project !== null) html += `<span class="chip" title="Projekt">🛠️ ${inv(d.project)}</span>`;
      html += `</div>`;
    }

    html += '<div class="bars">';
    html += bar('❤️', 'Gesundheit', d.health);
    html += bar('🍖', 'Sattheit', 1 - d.needs.hunger);
    html += bar('⚡', 'Energie', d.needs.energy);
    html += bar('🤝', 'Verbundenheit', 1 - d.needs.loneliness);
    html += bar('🎲', 'Abwechslung', 1 - d.needs.boredom);
    html += bar('✨', 'Sinn', d.needs.meaning);
    html += '</div>';

    html += '<div class="section" title="Wesen">🧬</div><div class="bars">';
    html += bar('🧭', 'Neugier', d.personality.curiosity, 'trait');
    html += bar('🔨', 'Fleiß', d.personality.diligence, 'trait');
    html += bar('🗣️', 'Geselligkeit', d.personality.sociability, 'trait');
    html += bar('🌧️', 'Melancholie', d.personality.melancholy, 'trait');
    html += bar('😤', 'Reizbarkeit', d.personality.temper, 'trait');
    html += bar('🙏', 'Glaube', d.faith, 'trait');
    html += '</div>';

    const things = MATERIALS.filter((m) => d.inventory[m] > 0).map(
      (m) => `<span class="chip">${MATERIAL_EMOJI[m]} ${d.inventory[m]}</span>`,
    );
    for (const it of d.items) things.push(`<span class="chip">${inv(it.inventionId)}${it.count > 1 ? ` ${it.count}` : ''}</span>`);
    html += `<div class="section" title="Besitz">🎒</div><div class="row">${things.join('') || '—'}</div>`;

    if (d.knows.length) {
      html += `<div class="section" title="Wissen">💡</div><div class="row">`;
      for (const id of d.knows) {
        const i = this.world.inventions.get(id);
        if (i) html += `<span class="chip" title="${PURPOSE_EMOJI[i.purpose]}">${i.emoji}${MATERIALS.filter((m) => i.materials[m]).map((m) => MATERIAL_EMOJI[m]).join('')}</span>`;
      }
      html += '</div>';
    }

    if (d.words.length) {
      html += `<div class="section" title="Wörter">🗣️</div><div class="row">`;
      for (const w of d.words) html += `<span class="chip word">${w.emoji} ${esc(w.word)}</span>`;
      html += '</div>';
    }

    const people: string[] = [];
    if (partner) people.push(`❤️ ${link(partner.id, partner.name)}`);
    d.parents.forEach((id, i) => {
      const name = d.parentNames[i] ?? '?';
      people.push(`👪 ${this.world.agents.has(id) ? link(id, name) : `${esc(name)} 🕯️`}`);
    });
    for (const c of children) people.push(`👶 ${link(c!.id, c!.name)}`);
    for (const r of d.relations) {
      if (r.id === d.partnerId || d.parents.includes(r.id) || d.childrenIds.includes(r.id)) continue;
      if (!this.world.agents.has(r.id)) continue;
      const strength = Math.max(1, Math.round(Math.abs(r.affection) * 5));
      people.push(r.affection < 0 ? `💢 ${link(r.id, r.name)} ${'·'.repeat(strength)}` : `🤝 ${link(r.id, r.name)} ${'·'.repeat(strength)}`);
    }
    if (people.length) html += `<div class="section" title="Menschen">👥</div><div class="row">${people.map((p) => `<span class="chip">${p}</span>`).join('')}</div>`;

    if (d.memory.length) html += `<div class="section" title="Erinnerungen">🫧</div><div class="memory">${d.memory.slice().reverse().map(esc).join(' ')}</div>`;
    this.agentBody.innerHTML = html;
  }
}
