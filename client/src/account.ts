// Anmeldung und Figurenauswahl. Nur aktiv, wenn der Server eine Anmeldung verlangt (`hello` mit login).
// Ablauf: anmelden oder Konto erstellen → eine von bis zu fünf Figuren wählen oder neu anlegen → spielen.

import { type CharacterSummary, type ClientMessage, MAX_CHARACTERS } from '../../shared/src/index.js';
import { createCharacter } from './create.js';
import { SH, SW, figureSprite } from './figure/compose.js';

const TOKEN_KEY = 'swift-tuttle:sitzung';
const LAST_KEY = 'swift-tuttle:letzte-figur';
/** Gesetzt vor dem Neuladen wegen einer neuen Version: danach direkt mit derselben Figur weiter */
const CONTINUE_KEY = 'swift-tuttle:weiterspielen';

const store = {
  get: (k: string): string | null => {
    try {
      return sessionStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string | null): void => {
    try {
      if (v === null) sessionStorage.removeItem(k);
      else sessionStorage.setItem(k, v);
    } catch {
      // ohne Speicher muss man sich nach einem Verbindungsabbruch neu anmelden
    }
  },
};

export class AccountScreens {
  private readonly root: HTMLDivElement;
  private characters: CharacterSummary[] = [];
  private account = '';
  private selected = 0;
  private confirmDelete = false;
  /** Gerade im Spiel (dann nach einem Verbindungsabbruch automatisch weiter) */
  private playing = false;
  private screen: 'login' | 'chars' | 'none' = 'none';

  constructor(private readonly send: (msg: ClientMessage) => void) {
    this.root = document.createElement('div');
    this.root.id = 'account';
    this.root.hidden = true;
    document.body.append(this.root);
  }

  /** Server verlangt Anmeldung: mit gemerktem Schlüssel weiter, sonst Anmeldebildschirm. */
  start(): void {
    const token = store.get(TOKEN_KEY);
    if (token) this.send({ t: 'resume', token });
    else this.showLogin();
  }

  onAuth(account: string, token: string, characters: CharacterSummary[]): void {
    store.set(TOKEN_KEY, token);
    this.account = account;
    this.characters = characters;
    // nach einem Verbindungsabbruch mitten im Spiel direkt mit derselben Figur weiter
    const last = store.get(LAST_KEY);
    const resume = this.playing || store.get(CONTINUE_KEY) === '1';
    store.set(CONTINUE_KEY, null);
    if (resume && last && characters.some((c) => c.id === last)) {
      this.send({ t: 'play', id: last });
      return;
    }
    const firstUsed = characters[0]?.slot ?? 0;
    this.selected = characters.find((c) => c.id === last)?.slot ?? firstUsed;
    this.showChars();
  }

  onChars(characters: CharacterSummary[]): void {
    this.characters = characters;
    if (this.screen === 'chars') this.showChars();
  }

  onError(text: string): void {
    if (text === 'Bitte neu anmelden.') {
      // Schlüssel ungültig (z. B. Server neu gestartet): neu anmelden
      store.set(TOKEN_KEY, null);
      this.playing = false;
      this.showLogin(text);
      return;
    }
    // z. B. automatisches Weiterspielen klappte nicht: zur Auswahl
    if (this.screen === 'none') {
      this.playing = false;
      this.showChars();
    }
    const el = this.root.querySelector<HTMLElement>('.account-error');
    if (el) el.textContent = text;
  }

  /** Vor einem Neuladen (neue Version): danach ohne Umweg weiterspielen, wenn gerade gespielt wurde. */
  continueAfterReload(): void {
    if (this.playing) store.set(CONTINUE_KEY, '1');
  }

  /** Die Welt ist da: Bildschirme weg. */
  onWelcome(): void {
    this.playing = true;
    this.hide();
  }

  private hide(): void {
    this.screen = 'none';
    this.root.hidden = true;
    this.root.replaceChildren();
  }

  private showLogin(error = ''): void {
    this.screen = 'login';
    this.root.hidden = false;
    this.root.innerHTML = `
      <form class="account-card window" novalidate>
        <h1>Swift-Tuttle</h1>
        <p class="muted">Melde dich an oder erstelle ein neues Konto.</p>
        <label class="account-row">Konto <input name="account" autocomplete="username" maxlength="20" spellcheck="false" required></label>
        <label class="account-row">Passwort <input name="password" type="password" autocomplete="current-password" maxlength="100" required></label>
        <p class="account-error" aria-live="polite"></p>
        <div class="account-foot">
          <button type="button" data-act="register">Konto erstellen</button>
          <button type="submit" class="primary">Anmelden</button>
        </div>
      </form>`;
    const form = this.root.querySelector('form')!;
    this.root.querySelector('.account-error')!.textContent = error;
    const values = (): { account: string; password: string } => ({
      account: (form.elements.namedItem('account') as HTMLInputElement).value.trim(),
      password: (form.elements.namedItem('password') as HTMLInputElement).value,
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.send({ t: 'login', ...values() });
    });
    form.querySelector('[data-act="register"]')!.addEventListener('click', () => this.send({ t: 'register', ...values() }));
    (form.elements.namedItem('account') as HTMLInputElement).focus();
  }

  private showChars(): void {
    this.screen = 'chars';
    this.root.hidden = false;
    const bySlot = new Map(this.characters.map((c) => [c.slot, c]));
    const sel = bySlot.get(this.selected);
    this.root.innerHTML = `
      <div class="account-card chars window">
        <div class="chars-head"><h1>Deine Figuren</h1><span class="muted"></span><button type="button" data-act="logout">Abmelden</button></div>
        <div class="char-slots" role="listbox" aria-label="Figuren"></div>
        <p class="account-error" aria-live="polite"></p>
        <div class="account-foot">
          ${sel ? (this.confirmDelete ? `<span class="confirm"></span><button type="button" data-act="no">Abbrechen</button><button type="button" class="danger" data-act="yes">Löschen</button>` : `<button type="button" data-act="delete">Löschen</button><button type="button" class="primary" data-act="play">Spielen</button>`) : `<button type="button" class="primary" data-act="new">Neue Figur</button>`}
        </div>
      </div>`;
    this.root.querySelector('.chars-head .muted')!.textContent = `Konto: ${this.account}`;
    const confirm = this.root.querySelector('.confirm');
    if (confirm && sel) confirm.textContent = `„${sel.name}“ wirklich löschen?`;
    const slots = this.root.querySelector('.char-slots')!;
    for (let i = 0; i < MAX_CHARACTERS; i++) {
      const c = bySlot.get(i);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `char-slot${c ? '' : ' empty'}`;
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', String(i === this.selected));
      if (c) {
        const cv = document.createElement('canvas');
        cv.width = SW;
        cv.height = SH;
        cv.getContext('2d')!.drawImage(figureSprite(c.look, 'idle', 0, 0), 0, 0);
        const name = document.createElement('b');
        name.textContent = c.name;
        const info = document.createElement('small');
        info.textContent = `${c.job} · Lv ${c.baseLevel} / ${c.jobLevel}`;
        b.append(cv, name, info);
        b.addEventListener('dblclick', () => this.play(c));
      } else {
        b.innerHTML = '<span class="plus">+</span><small>Freier Platz</small>';
      }
      b.addEventListener('click', () => {
        this.selected = i;
        this.confirmDelete = false;
        this.showChars();
      });
      slots.append(b);
    }
    const act = (name: string, fn: () => void): void => this.root.querySelector(`[data-act="${name}"]`)?.addEventListener('click', fn);
    act('logout', () => {
      store.set(TOKEN_KEY, null);
      store.set(LAST_KEY, null);
      location.reload();
    });
    act('play', () => sel && this.play(sel));
    act('delete', () => {
      this.confirmDelete = true;
      this.showChars();
    });
    act('no', () => {
      this.confirmDelete = false;
      this.showChars();
    });
    act('yes', () => {
      this.confirmDelete = false;
      if (sel) this.send({ t: 'deleteChar', id: sel.id });
    });
    act('new', () => {
      const slot = this.selected;
      this.root.hidden = true;
      void createCharacter(null, true, 'Figur anlegen').then((c) => {
        this.root.hidden = false;
        if (c) this.send({ t: 'createChar', slot, name: c.name, look: c.look });
      });
    });
  }

  private play(c: CharacterSummary): void {
    store.set(LAST_KEY, c.id);
    this.send({ t: 'play', id: c.id });
  }
}
