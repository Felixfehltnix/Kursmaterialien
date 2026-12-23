// Entwickler-Optionen: Klasse und Stufen per Klick setzen, zum Ausprobieren ohne Leveln.
// Nur sichtbar, wenn der Server es erlaubt (Einzelspieler immer, Server mit SWIFT_DEV=1).

import { JOBS, MAX_BASE_LEVEL, MAX_JOB_LEVEL, type ClientMessage, type SelfState } from '../../shared/src/index.js';
import { windowEl } from './skillbar.js';

type DevMsg = Omit<Extract<ClientMessage, { t: 'dev' }>, 't'>;

export class DevWindow {
  readonly el = windowEl('dev-window', 'Entwickler', 'F2');
  readonly button = document.createElement('button');
  private self: SelfState | null = null;

  constructor(private readonly send: (m: DevMsg) => void) {
    this.button.type = 'button';
    this.button.id = 'dev-button';
    this.button.textContent = '🛠 Dev';
    this.button.title = 'Entwickler-Optionen (F2)';
    this.button.hidden = true;
    this.button.addEventListener('click', () => this.toggle());
    document.body.append(this.button);
  }

  get allowed(): boolean {
    return !!this.self?.dev;
  }

  toggle(show = this.el.hidden): void {
    this.el.hidden = !(show && this.allowed);
    if (!this.el.hidden) this.render();
  }

  setSelf(s: SelfState): void {
    this.self = s;
    this.button.hidden = !s.dev;
    if (!s.dev) this.el.hidden = true;
    else if (!this.el.hidden) this.render();
  }

  private render(): void {
    const s = this.self;
    if (!s) return;
    const body = this.el.querySelector('.win-body')!;
    body.innerHTML = '';
    const h = (text: string): void => {
      const e = document.createElement('h4');
      e.textContent = text;
      body.append(e);
    };
    const btn = (label: string, onClick: () => void, pressed?: boolean, title?: string): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
      if (title) b.title = title;
      b.addEventListener('click', onClick);
      return b;
    };
    const row = (...items: HTMLElement[]): void => {
      const r = document.createElement('div');
      r.className = 'dev-row';
      r.append(...items);
      body.append(r);
    };

    h('Klasse');
    row(...JOBS.map((j) => btn(j, () => this.send({ job: j }), s.job === j)));

    const level = (label: string, value: number, max: number, set: (v: number) => DevMsg): void => {
      h(`${label}: ${value} / ${max}`);
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '1';
      input.max = String(max);
      input.value = String(value);
      input.setAttribute('aria-label', label);
      const go = (v: number): void => this.send(set(Math.max(1, Math.min(max, Math.round(v)))));
      input.addEventListener('change', () => go(Number(input.value)));
      row(btn('1', () => go(1)), btn('−10', () => go(value - 10)), btn('−1', () => go(value - 1)), input, btn('+1', () => go(value + 1)), btn('+10', () => go(value + 10)), btn('Max', () => go(max)));
    };
    level('Base-Level', s.baseLevel, MAX_BASE_LEVEL, (v) => ({ baseLevel: v }));
    level('Job-Level', s.jobLevel, MAX_JOB_LEVEL[s.job] ?? 50, (v) => ({ jobLevel: v }));

    h('Punkte');
    row(btn('+100 Status, +10 Skill', () => this.send({ points: true })));
    const note = document.createElement('p');
    note.className = 'muted';
    note.textContent = `Statuspunkte ${s.statPoints} · Skillpunkte ${s.skillPoints}. Neue Klasse beginnt bei Job-Level 1; Stufen ändern die Punkte mit. Danach volle HP und SP.`;
    body.append(note);
  }
}
