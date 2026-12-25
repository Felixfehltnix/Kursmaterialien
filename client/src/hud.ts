// Oberfläche: Statusfenster, Werte-Fenster, Meldungen und Schadenszahlen. Die Skillleiste steht in skillbar.ts.

import { JOB_MILESTONES, type Job, STAT_KEYS, STAT_LABELS, STAT_MAX, type SelfState, type StatKey, nextJobGain, statCost } from '../../shared/src/index.js';

const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;

export interface HudActions {
  raiseStat(stat: StatKey): void;
}

export class Hud {
  private self: SelfState | null = null;
  private readonly statWindow = $<HTMLDivElement>('#stats-window');
  private readonly log = $<HTMLDivElement>('#log');
  private armedSkill: string | null = null;

  constructor(private readonly actions: HudActions) {
    this.statWindow.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-stat]');
      if (b) actions.raiseStat(b.dataset.stat as StatKey);
      if ((e.target as HTMLElement).closest('[data-close]')) this.toggleStats(false);
    });
  }

  /** Bis wann (lokale Zeit) der angekündigte Neustart läuft; null: keiner */
  private restartAt: number | null = null;
  private restartTimer: ReturnType<typeof setInterval> | null = null;

  setOnline(online: boolean): void {
    const restarting = this.restartAt !== null && Date.now() > this.restartAt - 2000;
    $('#status').textContent = online ? '' : restarting ? 'Der Server startet neu – gleich geht es weiter …' : 'Verbindung zum Server … (läuft „npm run dev“?)';
    $('#status').hidden = online;
    if (!online && this.restartAt !== null) $('#restart-banner').hidden = true;
  }

  /** Feste Meldung in der Bildmitte (z. B. neue Version). */
  setStatus(text: string): void {
    $('#status').textContent = text;
    $('#status').hidden = false;
  }

  /** Neustart-Ansage oben in der Mitte mit Countdown; null blendet sie aus. */
  setRestart(at: number | null): void {
    this.restartAt = at;
    if (this.restartTimer) clearInterval(this.restartTimer);
    this.restartTimer = null;
    const el = $('#restart-banner');
    if (at === null) {
      el.hidden = true;
      return;
    }
    const draw = (): void => {
      const s = Math.max(0, Math.ceil((at - Date.now()) / 1000));
      el.textContent = s > 0 ? `⚠ Neustart in ${s} s – dein Fortschritt wird gespeichert.` : '⚠ Der Server startet jetzt neu …';
    };
    draw();
    el.hidden = false;
    this.restartTimer = setInterval(draw, 250);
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
  banner(x: number, y: number, text: string, kind: 'level' | 'job' | 'gain'): void {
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

  /** Klasse der eigenen Figur */
  get job(): string {
    return this.self?.job ?? 'Novice';
  }

  /** Job-Boni im Wertefenster: was als Nächstes kommt und welche Meilensteine erreicht sind */
  private jobSection(s: SelfState): string {
    const steps = JOB_MILESTONES[s.job as Job];
    if (!steps) return '<div class="job-gains"><b>Job-Boni</b><div class="next">Gibt es ab deiner ersten Klasse.</div></div>';
    const next = nextJobGain(s.job, s.jobLevel);
    const list = steps.map((m) => `<li class="${s.jobLevel >= m.level ? 'have' : ''}"><span>Job ${m.level}</span>${m.label}${s.jobLevel >= m.level ? ' ✓' : ''}</li>`).join('');
    return `<div class="job-gains"><b>Job-Boni</b><div class="next">${next ? `Als Nächstes: Job ${next.level}, ${next.gains.join(', ')}` : 'Alle Boni erreicht.'}</div><ul>${list}</ul></div>`;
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
        <span class="stat-key">${l.short}</span><span class="stat-val">${v}${s.bonus?.[k] ? ` <small class="stat-bonus">+${s.bonus[k]}</small>` : ''}</span>
        <button type="button" data-stat="${k}" ${can ? '' : 'disabled'} aria-label="${l.name} erhöhen">+</button>
        <span class="stat-cost">${v < STAT_MAX ? cost : '–'}</span></div>`;
    }).join('');
    const aps = (1000 / d.attackDelay).toFixed(2);
    this.statWindow.innerHTML = `
      <div class="win-head">Werte <button type="button" class="close" data-close aria-label="Schließen">×</button></div>
      <div class="stats-grid">
        <div class="stats-col">${rows}<div class="points">Punkte übrig: <b>${s.statPoints}</b></div></div>
        <div class="stats-col derived">
          <div title="Aus den Werten + Waffe"><span>ATK</span><b>${d.statusAtk} + ${d.weaponAtk}</b></div>
          <div title="Zauberkraft aus INT (für Zauber der Heiler)"><span>MATK</span><b>${d.matkMin}–${d.matk}</b></div>
          <div title="Rüstung (Prozent) + VIT"><span>DEF</span><b>${d.def} + ${d.softDef}</b></div>
          <div><span>HIT</span><b>${d.hit}</b></div>
          <div title="Ausweichen + glücklich ausweichen"><span>FLEE</span><b>${d.flee} + ${d.lucky}</b></div>
          <div><span>CRIT</span><b>${d.crit} %</b></div>
          <div title="Angriffstempo (höher = schneller)"><span>ASPD</span><b>${d.aspd}</b></div>
          <div><span>Schläge/s</span><b>${aps}</b></div>
        </div>
      </div>${this.jobSection(s)}`;
  }

  info(text: string): void {
    const line = document.createElement('div');
    line.textContent = text;
    this.log.append(line);
    while (this.log.children.length > 6) this.log.firstElementChild?.remove();
    setTimeout(() => line.classList.add('fade'), 6000);
  }

  /** Schadenszahl über einem Ziel: springt hoch und fällt im Bogen. */
  damageNumber(x: number, y: number, text: string, kind: 'normal' | 'crit' | 'miss' | 'skill' | 'heal' | 'taken', burst = false): void {
    const el = document.createElement('div');
    el.className = `dmg ${kind}${burst ? ' burst' : ''}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.setProperty('--drift', `${(Math.random() - 0.5) * 50}px`);
    $('#overlay').append(el);
    setTimeout(() => el.remove(), 1100);
  }
}
