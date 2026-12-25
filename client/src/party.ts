// Gruppen: Rechtsklick-Menü auf Mitspielern, Einladung annehmen oder ablehnen und die
// Gruppenanzeige unter dem Figurenfenster. Wer in der Gruppe ist und wie die Erfahrung verteilt
// wird, entscheidet der Server.

import type { PartyMember } from '../../shared/src/index.js';

export interface PartyActions {
  invite(id: number): void;
  answer(accept: boolean): void;
  leave(): void;
  /** Mitglied in der Liste angeklickt (auf derselben Karte), z. B. um es zu heilen */
  pick(id: number): void;
}

/** So lange bleibt die Einladung stehen (der Server lässt sie nach 30 s verfallen) */
const ASK_MS = 30_000;

function button(text: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.onclick = onClick;
  return b;
}

export class PartyUi {
  private readonly menuEl: HTMLDivElement;
  private readonly askEl: HTMLDivElement;
  private readonly listEl: HTMLElement;
  private askTimer: ReturnType<typeof setTimeout> | null = null;
  /** Namen der Gruppenmitglieder (für die Namensfarbe in der Welt) */
  members: PartyMember[] = [];

  constructor(private readonly actions: PartyActions) {
    this.menuEl = document.createElement('div');
    this.menuEl.id = 'ctx-menu';
    this.menuEl.className = 'window';
    this.menuEl.hidden = true;
    this.menuEl.setAttribute('role', 'menu');

    this.askEl = document.createElement('div');
    this.askEl.id = 'party-ask';
    this.askEl.className = 'window float-window';
    this.askEl.hidden = true;
    this.askEl.setAttribute('role', 'alertdialog');

    this.listEl = document.createElement('section');
    this.listEl.id = 'party-window';
    this.listEl.className = 'window';
    this.listEl.hidden = true;
    this.listEl.setAttribute('aria-label', 'Gruppe');
    document.body.append(this.menuEl, this.askEl, this.listEl);

    // Klick irgendwo anders schließt das Menü
    window.addEventListener('pointerdown', (e) => {
      if (!this.menuEl.hidden && !this.menuEl.contains(e.target as Node)) this.menuEl.hidden = true;
    }, true);
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.menuEl.hidden = true;
    });
    window.addEventListener('resize', () => this.place());
  }

  get inParty(): boolean {
    return this.members.length > 0;
  }

  /** Rechtsklick auf eine andere Spielfigur */
  menu(clientX: number, clientY: number, name: string, id: number): void {
    const el = this.menuEl;
    el.replaceChildren();
    const head = document.createElement('div');
    head.className = 'ctx-head';
    head.textContent = name;
    el.append(head);
    const mine = this.members.find((m) => m.you);
    if (this.members.some((m) => m.name === name && !m.you)) {
      const note = document.createElement('div');
      note.className = 'muted';
      note.textContent = 'ist in deiner Gruppe';
      el.append(note);
    } else if (mine && !mine.leader) {
      const note = document.createElement('div');
      note.className = 'muted';
      note.textContent = 'Nur die Gruppenleitung kann einladen.';
      el.append(note);
    } else {
      const b = button('In Gruppe einladen', () => {
        el.hidden = true;
        this.actions.invite(id);
      });
      b.setAttribute('role', 'menuitem');
      el.append(b);
    }
    el.hidden = false;
    const r = el.getBoundingClientRect();
    el.style.left = `${Math.min(clientX, innerWidth - r.width - 8)}px`;
    el.style.top = `${Math.min(clientY, innerHeight - r.height - 8)}px`;
    el.querySelector('button')?.focus({ preventScroll: true });
  }

  /** Einladung bekommen */
  ask(from: string): void {
    const el = this.askEl;
    el.replaceChildren();
    const p = document.createElement('p');
    p.textContent = `${from} lädt dich in eine Gruppe ein. Erfahrung wird dann geteilt.`;
    const row = document.createElement('div');
    row.className = 'dialog-options';
    const done = (accept: boolean): void => {
      el.hidden = true;
      if (this.askTimer) clearTimeout(this.askTimer);
      this.actions.answer(accept);
    };
    row.append(button('Annehmen', () => done(true)), button('Ablehnen', () => done(false)));
    el.append(p, row);
    el.hidden = false;
    if (this.askTimer) clearTimeout(this.askTimer);
    this.askTimer = setTimeout(() => (el.hidden = true), ASK_MS);
  }

  /** Gruppenanzeige: Name, Level und Klasse, HP auf derselben Karte, sonst wo die Figur gerade ist */
  set(members: PartyMember[] | null, myMap: string | null): void {
    this.members = members ?? [];
    const el = this.listEl;
    if (!members) {
      el.hidden = true;
      return;
    }
    el.replaceChildren();
    const head = document.createElement('div');
    head.className = 'win-head';
    head.textContent = `Gruppe (${members.length})`;
    el.append(head);
    for (const m of members) {
      const row = document.createElement('div');
      row.className = 'party-member' + (m.you ? ' you' : '') + (m.dead ? ' dead' : '');
      const top = document.createElement('div');
      top.className = 'party-top';
      const name = document.createElement('b');
      name.textContent = (m.leader ? '★ ' : '') + m.name;
      if (m.leader) name.title = 'Gruppenleitung';
      const lvl = document.createElement('span');
      lvl.className = 'muted';
      lvl.textContent = `Lv ${m.level} · ${m.job}`;
      top.append(name, lvl);
      row.append(top);
      if (m.map === myMap) {
        row.classList.add('here');
        row.title = 'Mit einer Heiler-Fertigkeit in der Hand anklicken, um sie hier zu wirken';
        row.addEventListener('click', () => this.actions.pick(m.id));
        const bar = document.createElement('div');
        bar.className = 'bar hp small';
        const fill = document.createElement('div');
        fill.className = 'fill';
        fill.style.width = `${Math.round((100 * m.hp) / Math.max(1, m.maxHp))}%`;
        const text = document.createElement('span');
        text.className = 'text';
        text.textContent = m.dead ? 'umgefallen' : `${m.hp} / ${m.maxHp}`;
        bar.append(fill, text);
        row.append(bar);
      } else {
        const where = document.createElement('div');
        where.className = 'muted';
        where.textContent = `in ${m.mapName}`;
        row.append(where);
      }
      el.append(row);
    }
    el.append(button('Gruppe verlassen', () => this.actions.leave()));
    el.hidden = false;
    this.place();
  }

  /** unter das Figurenfenster setzen */
  private place(): void {
    const c = document.querySelector('#char-window');
    if (c) this.listEl.style.top = `${Math.round(c.getBoundingClientRect().bottom + 8)}px`;
  }
}
