// Oberfläche: Statusfenster, Skillleiste, Werte-Fenster, Meldungen und Schadenszahlen.

import { SKILLS, STAT_KEYS, STAT_LABELS, STAT_MAX, type SelfState, type StatKey, statCost } from '../../shared/src/index.js';

const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;

export interface HudActions {
  skill(id: string): void;
  sit(): void;
  raiseStat(stat: StatKey): void;
}

export class Hud {
  private self: SelfState | null = null;
  private readonly statWindow = $<HTMLDivElement>('#stats-window');
  private readonly log = $<HTMLDivElement>('#log');
  private armedSkill: string | null = null;

  constructor(private readonly actions: HudActions) {
    // Skillleiste
    const bar = $<HTMLDivElement>('#skillbar');
    const skills = Object.values(SKILLS)
      .map((skill) => `
      <button type="button" class="slot" data-skill="${skill.id}" title="${skill.name}: ${skill.description} (${skill.sp} SP)">
        <span class="key">${skill.key}</span><span class="icon">${skill.icon}</span><span class="cost">${skill.sp}</span>
      </button>`)
      .join('');
    bar.innerHTML = `${skills}
      <button type="button" class="slot" data-action="sit" title="Hinsetzen: doppelt so schnelle Erholung">
        <span class="key">X</span><span class="icon">🪵</span>
      </button>
      <button type="button" class="slot" data-action="stats" title="Werte verteilen">
        <span class="key">A</span><span class="icon">📜</span>
      </button>`;
    bar.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!b) return;
      if (b.dataset.skill) actions.skill(b.dataset.skill);
      if (b.dataset.action === 'sit') actions.sit();
      if (b.dataset.action === 'stats') this.toggleStats();
    });
    this.statWindow.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-stat]');
      if (b) actions.raiseStat(b.dataset.stat as StatKey);
      if ((e.target as HTMLElement).closest('[data-close]')) this.toggleStats(false);
    });
  }

  setOnline(online: boolean): void {
    $('#status').textContent = online ? '' : 'Verbindung zum Server … (läuft „npm run dev“?)';
    $('#status').hidden = online;
  }

  setSelf(s: SelfState): void {
    this.self = s;
    $('#char-name').textContent = s.name;
    $('#char-job').textContent = s.job;
    $('#char-levels').textContent = `Base ${s.baseLevel} · Job ${s.jobLevel}`;
    this.bar('#hp', s.hp, s.maxHp);
    this.bar('#sp', s.sp, s.maxSp);
    this.exp('#base-exp', 'Base', s.baseLevel, s.baseExp, s.baseExpNext);
    this.exp('#job-exp', 'Job', s.jobLevel, s.jobExp, s.jobExpNext);
    $('#sit-hint').hidden = !s.sitting;
    if (!this.statWindow.hidden) this.renderStats();
  }

  private bar(sel: string, v: number, max: number): void {
    const el = $<HTMLDivElement>(sel);
    (el.querySelector('.fill') as HTMLDivElement).style.width = `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
    (el.querySelector('.text') as HTMLSpanElement).textContent = `${v} / ${max}`;
  }

  /** Erfahrungsbalken: schmal, die genauen Zahlen stehen im Tooltip beim Überfahren. */
  private exp(sel: string, name: string, level: number, v: number, next: number): void {
    const el = $<HTMLDivElement>(sel);
    const pct = next > 0 ? (v / next) * 100 : 100;
    (el.querySelector('.fill') as HTMLDivElement).style.width = `${Math.max(0, Math.min(100, pct))}%`;
    const text =
      next > 0
        ? `${name}-Level ${level}: ${v.toLocaleString('de-DE')} / ${next.toLocaleString('de-DE')} EXP (${pct.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %)`
        : `${name}-Level ${level}: Höchststufe erreicht`;
    (el.querySelector('.xp-tip') as HTMLSpanElement).textContent = text;
    el.setAttribute('aria-label', text);
  }

  /** Großer Schriftzug über einer Figur, z. B. beim Stufenaufstieg. */
  banner(x: number, y: number, text: string, kind: 'level' | 'job'): void {
    const el = document.createElement('div');
    el.className = `banner ${kind}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    $('#overlay').append(el);
    setTimeout(() => el.remove(), 2200);
  }

  setArmedSkill(id: string | null): void {
    this.armedSkill = id;
    document.querySelectorAll('#skillbar .slot').forEach((b) => b.classList.toggle('armed', (b as HTMLElement).dataset.skill === id));
    document.body.classList.toggle('targeting', id !== null);
  }

  get armed(): string | null {
    return this.armedSkill;
  }

  toggleStats(force?: boolean): void {
    this.statWindow.hidden = force === undefined ? !this.statWindow.hidden : !force;
    if (!this.statWindow.hidden) this.renderStats();
  }

  private renderStats(): void {
    const s = this.self;
    if (!s) return;
    const d = s.derived;
    const rows = STAT_KEYS.map((k) => {
      const v = s.stats[k];
      const cost = statCost(v);
      const can = v < STAT_MAX && s.statPoints >= cost;
      const l = STAT_LABELS[k];
      return `<div class="stat-row" title="${l.name}: ${l.hint}">
        <span class="stat-key">${l.short}</span><span class="stat-val">${v}</span>
        <button type="button" data-stat="${k}" ${can ? '' : 'disabled'} aria-label="${l.name} erhöhen">+</button>
        <span class="stat-cost">${v < STAT_MAX ? cost : '–'}</span></div>`;
    }).join('');
    const aps = (1000 / d.attackDelay).toFixed(2);
    this.statWindow.innerHTML = `
      <div class="win-head">Werte <button type="button" class="close" data-close aria-label="Schließen">×</button></div>
      <div class="stats-grid">
        <div class="stats-col">${rows}<div class="points">Punkte übrig: <b>${s.statPoints}</b></div></div>
        <div class="stats-col derived">
          <div><span>ATK</span><b>${d.atk}</b></div>
          <div><span>DEF</span><b>${d.def}</b></div>
          <div><span>HIT</span><b>${d.hit}</b></div>
          <div><span>FLEE</span><b>${d.flee}</b></div>
          <div><span>CRIT</span><b>${d.crit} %</b></div>
          <div><span>Schläge/s</span><b>${aps}</b></div>
        </div>
      </div>`;
  }

  info(text: string): void {
    const line = document.createElement('div');
    line.textContent = text;
    this.log.append(line);
    while (this.log.children.length > 6) this.log.firstElementChild?.remove();
    setTimeout(() => line.classList.add('fade'), 6000);
  }

  /** Schadenszahl über einem Ziel: springt hoch und fällt im Bogen. */
  damageNumber(x: number, y: number, text: string, kind: 'normal' | 'crit' | 'miss' | 'skill' | 'heal'): void {
    const el = document.createElement('div');
    el.className = `dmg ${kind}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.setProperty('--drift', `${(Math.random() - 0.5) * 50}px`);
    $('#overlay').append(el);
    setTimeout(() => el.remove(), 1100);
  }
}
