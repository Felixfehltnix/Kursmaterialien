// Seitenleiste und HUD.

import { ACTION_LABELS, type AgentDetail, type ChronicleEntry, type ClockView, type WorldStats } from '../shared/types.js';
import type { ClientWorld } from './state.js';

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Element #${id} fehlt`);
  return el as T;
};

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function timeLabel(tod: number): string {
  const minutes = Math.floor(tod * 24 * 60);
  const h = Math.floor(minutes / 60);
  const m = Math.floor((minutes % 60) / 15) * 15;
  const phase = tod < 0.22 || tod > 0.86 ? 'Nacht' : tod < 0.4 ? 'Morgen' : tod < 0.65 ? 'Tag' : 'Abend';
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} · ${phase}`;
}

export interface UiHandlers {
  select(id: number | null): void;
  focus(x: number, y: number): void;
  toggleFollow(): boolean;
}

export class Ui {
  private readonly clockEl = $('clock');
  private readonly statsEl = $('stats');
  private readonly statusEl = $('status');
  private readonly chronicleEl = $<HTMLOListElement>('chronicle');
  private readonly settlementsEl = $<HTMLUListElement>('settlements');
  private readonly agentPanel = $('agent-panel');
  private readonly agentName = $('agent-name');
  private readonly agentBody = $('agent-body');
  private readonly followBtn = $<HTMLButtonElement>('follow-btn');
  private lastChronicleId = 0;
  private oldestChronicleId = Number.MAX_SAFE_INTEGER;
  private readonly olderBtn = $<HTMLButtonElement>('older-btn');
  private lastSettlementsKey = '';

  constructor(
    private readonly world: ClientWorld,
    private readonly handlers: UiHandlers,
  ) {
    $('close-agent').addEventListener('click', () => handlers.select(null));
    this.followBtn.addEventListener('click', () => {
      this.followBtn.setAttribute('aria-pressed', String(handlers.toggleFollow()));
    });
    // Klicks auf Namen in der Seitenleiste wählen die Figur aus.
    this.agentBody.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-agent]');
      if (t) handlers.select(Number(t.dataset.agent));
    });
    this.olderBtn.addEventListener('click', () => void this.loadOlder());
    this.settlementsEl.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-x]');
      if (t) handlers.focus(Number(t.dataset.x), Number(t.dataset.y));
    });
  }

  setStatus(state: 'connecting' | 'online' | 'offline', text: string): void {
    this.statusEl.className = `status ${state}`;
    this.statusEl.textContent = text;
  }

  setFollow(on: boolean): void {
    this.followBtn.setAttribute('aria-pressed', String(on));
  }

  updateHud(clock: ClockView, stats: WorldStats, tod: number): void {
    this.clockEl.textContent = `Jahr ${clock.year}, Tag ${clock.day} · ${timeLabel(tod)}`;
    this.statsEl.textContent = `${stats.population} Bewohner · ${stats.buildings} Bauwerke · ${stats.settlements} Siedlungen · ${stats.births} Geburten · ${stats.deaths} Tote`;
  }

  /** Chronik neu aufbauen (nach Snapshot) */
  resetChronicle(entries: ChronicleEntry[]): void {
    this.chronicleEl.textContent = '';
    this.lastChronicleId = 0;
    this.oldestChronicleId = entries.length ? entries[0].id : Number.MAX_SAFE_INTEGER;
    this.olderBtn.hidden = entries.length === 0 || entries[0].id <= 1;
    this.appendChronicle(entries, false);
  }

  /** Lädt ältere Einträge aus dem Archiv des Servers nach. */
  private async loadOlder(): Promise<void> {
    this.olderBtn.disabled = true;
    try {
      const res = await fetch(`/api/chronicle?before=${this.oldestChronicleId}&limit=50`);
      const older = (await res.json()) as ChronicleEntry[];
      for (const e of older) {
        const li = document.createElement('li');
        li.className = e.kind;
        li.dataset.id = String(e.id);
        li.innerHTML = `<span class="day">Tag ${e.day}</span>${esc(e.text)}`;
        this.chronicleEl.append(li);
        this.oldestChronicleId = Math.min(this.oldestChronicleId, e.id);
      }
      if (older.length < 50) this.olderBtn.hidden = true;
      this.trimChronicle(600);
    } catch {
      // Nächster Versuch beim nächsten Klick
    } finally {
      this.olderBtn.disabled = false;
    }
  }

  appendChronicle(entries: ChronicleEntry[], animate = true): void {
    for (const e of entries) {
      if (e.id <= this.lastChronicleId) continue;
      this.lastChronicleId = e.id;
      const li = document.createElement('li');
      li.className = e.kind + (animate ? ' fresh' : '');
      li.dataset.id = String(e.id);
      li.innerHTML = `<span class="day">Tag ${e.day}</span>${esc(e.text)}`;
      this.chronicleEl.prepend(li);
    }
    this.trimChronicle();
  }

  /** Begrenzt die Länge der Liste; das Nachladen setzt am ältesten sichtbaren Eintrag an. */
  private trimChronicle(max = 300): void {
    if (this.chronicleEl.children.length <= max) return;
    while (this.chronicleEl.children.length > max) this.chronicleEl.lastElementChild?.remove();
    const last = this.chronicleEl.lastElementChild as HTMLElement | null;
    if (last?.dataset.id) this.oldestChronicleId = Number(last.dataset.id);
    this.olderBtn.hidden = false;
  }

  updateSettlements(): void {
    const list = [...this.world.settlements.values()].sort((a, b) => b.buildingCount - a.buildingCount);
    const key = list.map((s) => `${s.id}:${s.name}:${s.buildingCount}`).join('|');
    if (key === this.lastSettlementsKey) return;
    this.lastSettlementsKey = key;
    if (list.length === 0) {
      this.settlementsEl.innerHTML = '<li class="muted">Noch keine Siedlung.</li>';
      return;
    }
    this.settlementsEl.innerHTML = list
      .map(
        (s) =>
          `<li><a data-x="${s.x}" data-y="${s.y}">${esc(s.name)}</a> <span class="muted">· ${s.buildingCount} Bauwerke · gegründet an Tag ${s.foundedDay}</span></li>`,
      )
      .join('');
  }

  showAgent(d: AgentDetail | null): void {
    if (!d) {
      this.agentPanel.hidden = true;
      return;
    }
    this.agentPanel.hidden = false;
    this.agentName.textContent = d.name;

    const needBar = (label: string, value: number, invert: boolean): string => {
      const good = invert ? 1 - value : value;
      return `<span>${label}</span><div class="bar${good < 0.3 ? ' warn' : ''}"><span style="width:${Math.round(good * 100)}%"></span></div>`;
    };
    const traitBar = (label: string, value: number): string =>
      `<span>${label}</span><div class="bar trait"><span style="width:${Math.round(value * 100)}%"></span></div>`;
    const link = (id: number, name: string): string => `<a class="link" data-agent="${id}">${esc(name)}</a>`;

    const partner = d.partnerId !== null ? this.world.agents.get(d.partnerId) : undefined;
    const parents = d.parents.map((id, i) => this.nameOf(id, d.parentNames[i] ?? '?'));
    const children = d.childrenIds.map((id) => this.world.agents.get(id)).filter((c) => c !== undefined);

    const meta = [
      `${d.ageYears} Jahre`,
      d.child ? 'Kind' : null,
      `${d.generation}. Generation`,
      d.settlementName ? `wohnt in ${esc(d.settlementName)}` : d.homeId !== null ? 'hat eine Hütte' : 'ohne Zuhause',
    ]
      .filter(Boolean)
      .join(' · ');

    let html = `<div class="meta">${meta}</div>`;
    html += `<p class="doing"><strong>${esc(ACTION_LABELS[d.action])}</strong>${d.goal ? ` – ${esc(d.goal)}` : ''}</p>`;
    if (d.thinking) html += `<div class="thinking">denkt nach …</div>`;
    if (d.thought) html += `<blockquote class="thought">„${esc(d.thought)}“</blockquote>`;

    html += '<h3>Befinden</h3><div class="bars">';
    html += needBar('Gesundheit', d.health, false);
    html += needBar('Sattheit', d.needs.hunger, true);
    html += needBar('Energie', d.needs.energy, false);
    html += needBar('Verbundenheit', d.needs.loneliness, true);
    html += needBar('Abwechslung', d.needs.boredom, true);
    html += needBar('Sinn', d.needs.meaning, false);
    html += '</div>';

    html += '<h3>Persönlichkeit</h3><div class="bars">';
    html += traitBar('Neugier', d.personality.curiosity);
    html += traitBar('Fleiß', d.personality.diligence);
    html += traitBar('Geselligkeit', d.personality.sociability);
    html += traitBar('Melancholie', d.personality.melancholy);
    html += '</div>';

    const inv = d.inventory;
    html += `<h3>Besitz</h3><div class="inv"><span>🪵 ${inv.wood} Holz</span><span>🪨 ${inv.stone} Stein</span><span>🐟 ${inv.fish} Fisch</span><span>🫐 ${inv.berries} Beeren</span></div>`;

    html += '<h3>Familie &amp; Beziehungen</h3><ul class="list">';
    if (partner) html += `<li>♥ Partner: ${link(partner.id, partner.name)}</li>`;
    if (parents.length) html += `<li>Eltern: ${parents.join(', ')}</li>`;
    if (children.length) html += `<li>Kinder: ${children.map((c) => link(c!.id, c!.name)).join(', ')}</li>`;
    for (const r of d.relations) {
      if (r.id === d.partnerId) continue;
      const alive = this.world.agents.has(r.id);
      html += `<li>${alive ? link(r.id, r.name) : esc(r.name)} <span class="muted">· Zuneigung ${Math.round(r.affection * 100)} %</span></li>`;
    }
    if (!partner && !parents.length && !children.length && d.relations.length === 0) html += '<li class="muted">Noch niemanden kennengelernt.</li>';
    html += '</ul>';

    if (d.memory.length) {
      html += '<h3>Erinnerungen</h3><ul class="memory">';
      for (const m of [...d.memory].reverse()) html += `<li>${esc(m)}</li>`;
      html += '</ul>';
    }
    this.agentBody.innerHTML = html;
  }

  private nameOf(id: number, name: string): string {
    return this.world.agents.has(id) ? `<a class="link" data-agent="${id}">${esc(name)}</a>` : `${esc(name)} †`;
  }
}
