// Skillleiste mit frei belegbaren Slots, Skillbuch zum Hineinziehen und Optionen für die Tasten.
// Belegung und Tasten merkt sich der Browser.

import { ITEMS, SKILLS, type SelfState, atLevel, learnCheck, skillsOf } from '../../shared/src/index.js';
import { iconCanvas } from './figure/icons.js';
import { type GraphicsQuality, QUALITY_LABEL, type Quality } from './quality.js';

export type SlotContent = { type: 'skill'; id: string } | { type: 'item'; itemId: string } | null;

/** Datentypen beim Ziehen: Typen sind schon beim Überfahren lesbar, die Daten erst beim Loslassen. */
export const DRAG = { skill: 'application/x-swift-skill', item: 'application/x-swift-item', bar: 'application/x-swift-bar' } as const;

const SLOT_COUNT = 9;
const STORE = 'swift-tuttle:leiste';
const DEFAULT_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
/** Diese Tasten sind fest vergeben und können nicht auf Slots gelegt werden. */
export const RESERVED_KEYS = new Set(['x', 'a', 'i', 's', 'o', 'e', 'escape', 'shift', 'control', 'alt', 'meta', 'tab', 'enter', ' ']);

export const keyLabel = (k: string): string => (k.length === 1 ? k.toUpperCase() : k);
export const normKey = (k: string): string => (k.length === 1 ? k.toLowerCase() : k);

interface Saved { slots: SlotContent[]; keys: string[] }

function load(): Saved {
  const fallback: Saved = {
    slots: [{ type: 'skill', id: 'firstAid' }, { type: 'item', itemId: 'apfel' }, ...Array(SLOT_COUNT - 2).fill(null)],
    keys: [...DEFAULT_KEYS],
  };
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Saved | null;
    if (!raw || !Array.isArray(raw.slots) || !Array.isArray(raw.keys)) return fallback;
    const slots = Array.from({ length: SLOT_COUNT }, (_, i): SlotContent => {
      const s = raw.slots[i];
      if (s?.type === 'skill' && SKILLS[s.id]) return { type: 'skill', id: s.id };
      if (s?.type === 'item' && ITEMS[s.itemId]) return { type: 'item', itemId: s.itemId };
      return null;
    });
    const keys = Array.from({ length: SLOT_COUNT }, (_, i) => (typeof raw.keys[i] === 'string' ? raw.keys[i] : DEFAULT_KEYS[i]));
    return { slots, keys };
  } catch {
    return fallback;
  }
}

export interface BarActions {
  activate(content: NonNullable<SlotContent>): void;
  /** Wie viele Stück eines Gegenstands liegen in den Taschen? */
  countOf(itemId: string): number;
  /** Gelernte Stufe einer Fertigkeit (0 = nicht gelernt) */
  levelOf(skillId: string): number;
  openWindow(which: 'sit' | 'stats' | 'inventory' | 'skills' | 'options'): void;
}

export class Skillbar {
  slots: SlotContent[];
  keys: string[];
  private readonly root: HTMLElement;
  private armed: string | null = null;

  constructor(private readonly actions: BarActions) {
    const saved = load();
    this.slots = saved.slots;
    this.keys = saved.keys;
    this.root = document.getElementById('skillbar')!;
    this.render();
  }

  private save(): void {
    try {
      localStorage.setItem(STORE, JSON.stringify({ slots: this.slots, keys: this.keys }));
    } catch {
      // ohne Speicher gilt die Belegung nur bis zum Neuladen
    }
  }

  /** Index des Slots, der auf einer Taste liegt, sonst -1. */
  slotForKey(key: string): number {
    return this.keys.indexOf(normKey(key));
  }

  trigger(i: number): void {
    const c = this.slots[i];
    if (c) this.actions.activate(c);
  }

  setKey(i: number, key: string): void {
    const k = normKey(key);
    const other = this.keys.indexOf(k);
    if (other >= 0 && other !== i) this.keys[other] = this.keys[i]; // Tasten tauschen
    this.keys[i] = k;
    this.save();
    this.render();
  }

  resetKeys(): void {
    this.keys = [...DEFAULT_KEYS];
    this.save();
    this.render();
  }

  setArmed(id: string | null): void {
    this.armed = id;
    this.root.querySelectorAll<HTMLElement>('.slot').forEach((b) => b.classList.toggle('armed', id !== null && b.dataset.skill === id));
  }

  render(): void {
    const r = this.root;
    r.innerHTML = '';
    const bar = document.createElement('div');
    bar.className = 'slots';
    this.slots.forEach((c, i) => bar.append(this.slotEl(c, i)));
    const menu = document.createElement('div');
    menu.className = 'menu';
    const btn = (which: Parameters<BarActions['openWindow']>[0], key: string, icon: string, title: string): void => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'menu-btn';
      b.title = `${title} (${key})`;
      b.innerHTML = `<span class="icon">${icon}</span><span class="key">${key}</span>`;
      b.addEventListener('click', () => this.actions.openWindow(which));
      menu.append(b);
    };
    btn('sit', 'X', '🪵', 'Hinsetzen');
    btn('stats', 'A', '📜', 'Werte');
    btn('inventory', 'I', '🎒', 'Inventar');
    btn('skills', 'S', '📖', 'Skillbuch');
    btn('options', 'O', '⚙️', 'Optionen');
    r.append(bar, menu);
  }

  /** Mengen in der Leiste auffrischen (nach Änderungen im Inventar) und Ungelerntes blass zeigen. */
  refreshCounts(): void {
    this.root.querySelectorAll<HTMLElement>('.slot[data-skill]').forEach((el) => {
      const learned = this.actions.levelOf(el.dataset.skill!) > 0;
      el.classList.toggle('unlearned', !learned);
      if (!learned) el.title = `${SKILLS[el.dataset.skill!].name}: noch nicht gelernt (Skillbuch, S)`;
    });
    this.root.querySelectorAll<HTMLElement>('.slot[data-item]').forEach((el) => {
      const n = this.actions.countOf(el.dataset.item!);
      el.querySelector('.cost')!.textContent = String(n);
      el.classList.toggle('empty-stock', n === 0);
    });
  }

  private slotEl(c: SlotContent, i: number): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'slot';
    b.dataset.index = String(i);
    const key = `<span class="key">${keyLabel(this.keys[i])}</span>`;
    if (c?.type === 'skill') {
      const s = SKILLS[c.id];
      b.dataset.skill = s.id;
      b.title = `${s.name}: ${s.description} (${s.sp} SP)`;
      b.innerHTML = `${key}<span class="icon">${s.icon}</span><span class="cost">${s.sp}</span>`;
      if (this.armed === s.id) b.classList.add('armed');
      if (this.actions.levelOf(s.id) === 0) b.classList.add('unlearned');
    } else if (c?.type === 'item') {
      const d = ITEMS[c.itemId];
      b.dataset.item = d.id;
      b.title = `${d.name}: ${d.description}`;
      b.innerHTML = key;
      b.append(iconCanvas(d.id, 'item-icon'));
      const n = this.actions.countOf(d.id);
      const cnt = document.createElement('span');
      cnt.className = 'cost';
      cnt.textContent = String(n);
      b.append(cnt);
      b.classList.toggle('empty-stock', n === 0);
    } else {
      b.classList.add('empty');
      b.title = 'Leerer Slot: Fertigkeit aus dem Skillbuch (S) oder Gegenstand aus dem Inventar (I) hierher ziehen';
      b.innerHTML = key;
    }
    b.addEventListener('click', () => this.trigger(i));
    // Ziehen: zwischen Slots tauschen, aus der Leiste ziehen leert den Slot
    b.draggable = c !== null;
    b.addEventListener('dragstart', (e) => {
      e.dataTransfer!.setData(DRAG.bar, String(i));
      e.dataTransfer!.effectAllowed = 'move';
    });
    b.addEventListener('dragend', (e) => {
      if (e.dataTransfer!.dropEffect === 'none' && !this.root.matches(':hover')) {
        this.slots[i] = null;
        this.save();
        this.render();
      }
    });
    b.addEventListener('dragover', (e) => {
      const t = e.dataTransfer!.types;
      if (t.includes(DRAG.skill) || t.includes(DRAG.item) || t.includes(DRAG.bar)) {
        e.preventDefault();
        b.classList.add('drop-target');
      }
    });
    b.addEventListener('dragleave', () => b.classList.remove('drop-target'));
    b.addEventListener('drop', (e) => {
      e.preventDefault();
      b.classList.remove('drop-target');
      const dt = e.dataTransfer!;
      if (dt.types.includes(DRAG.bar)) {
        const from = Number(dt.getData(DRAG.bar));
        [this.slots[from], this.slots[i]] = [this.slots[i], this.slots[from]];
      } else if (dt.types.includes(DRAG.skill)) {
        this.slots[i] = { type: 'skill', id: dt.getData(DRAG.skill) };
      } else if (dt.types.includes(DRAG.item)) {
        const data = JSON.parse(dt.getData(DRAG.item)) as { itemId: string };
        if (ITEMS[data.itemId]) this.slots[i] = { type: 'item', itemId: data.itemId };
      }
      this.save();
      this.render();
    });
    return b;
  }
}

// ---------------------------------------------------------------- Fenster

export function windowEl(id: string, title: string, key: string): HTMLElement {
  const el = document.createElement('section');
  el.id = id;
  el.className = 'window float-window';
  el.hidden = true;
  el.setAttribute('aria-label', title);
  el.innerHTML = `<div class="win-head">${title} <span class="muted">${key}</span><button type="button" class="close" aria-label="Schließen">×</button></div><div class="win-body"></div>`;
  el.querySelector('.close')!.addEventListener('click', () => (el.hidden = true));
  document.body.append(el);
  return el;
}

/**
 * Skillbuch: alle Fertigkeiten der Klasse mit Stufe, Voraussetzung und einem Knopf zum Lernen.
 * Gelerntes kann man in die Leiste ziehen und per Doppelklick benutzen.
 */
export class SkillBook {
  readonly el = windowEl('skillbook', 'Skillbuch', 'S');
  private self: SelfState | null = null;

  constructor(
    private readonly use: (id: string) => void,
    private readonly learn: (id: string) => void,
  ) {
    this.render();
  }

  toggle(show = this.el.hidden): void {
    this.el.hidden = !show;
  }

  setSelf(s: SelfState): void {
    this.self = s;
    this.render();
  }

  private render(): void {
    const s = this.self;
    const body = this.el.querySelector('.win-body')!;
    body.innerHTML = `<p class="skill-points">Skillpunkte: <b>${s?.skillPoints ?? 0}</b></p><p class="muted">Mit „Lernen“ einen Punkt hineinstecken. Gelerntes in die Leiste ziehen; Doppelklick benutzt es. Passive Fertigkeiten wirken von selbst.</p>`;
    const job = s?.job ?? 'Novice';
    let lastJob = '';
    for (const k of skillsOf(job)) {
      if (k.job !== lastJob && job !== 'Novice') {
        const h = document.createElement('h4');
        h.textContent = k.job;
        body.append(h);
      }
      lastJob = k.job;
      const lv = s?.skills[k.id] ?? 0;
      const ok = s ? learnCheck(k.id, s.skills, s.jobLevel, s.skillPoints, job) : 'Lädt …';
      const passive = k.kind === 'passive';
      const row = document.createElement('div');
      row.className = `skill-row${lv ? '' : ' unlearned'}${passive ? ' passive' : ''}`;
      row.draggable = lv > 0 && !passive;
      row.title = passive ? 'Wirkt von selbst' : lv ? 'In die Skillleiste ziehen' : typeof ok === 'string' ? ok : 'Noch nicht gelernt';
      const req = Object.entries(k.requires ?? {}).map(([r, n]) => `${SKILLS[r].name} ${n}`).join(', ');
      const sp = passive ? 'passiv' : `${atLevel(k.sp, Math.max(lv, 1))} SP`;
      const now = k.effect && lv ? `Jetzt: ${k.effect(lv)}` : '';
      const next = k.effect && lv < k.maxLevel ? `Stufe ${lv + 1}: ${k.effect(lv + 1)}` : '';
      row.innerHTML = `<span class="skill-icon">${k.icon}</span><div class="skill-text"><b>${k.name}</b> <span class="muted">Stufe ${lv}/${k.maxLevel} · ${sp}${req ? ` · braucht ${req}` : ''}${k.job === 'Novice' ? ` · ab Job-Level ${k.jobLevel}` : ''}</span><br><span class="muted">${k.description}</span>${now ? `<br><span class="skill-now">${now}</span>` : ''}${next ? `<br><span class="muted">${next}</span>` : ''}</div>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skill-learn';
      btn.textContent = lv >= k.maxLevel ? 'Gelernt' : 'Lernen';
      btn.disabled = ok !== true;
      if (typeof ok === 'string') btn.title = ok;
      btn.addEventListener('click', () => this.learn(k.id));
      row.append(btn);
      row.addEventListener('dragstart', (e) => {
        e.dataTransfer!.setData(DRAG.skill, k.id);
        e.dataTransfer!.effectAllowed = 'copy';
      });
      row.addEventListener('dblclick', () => lv && !passive && this.use(k.id));
      body.append(row);
    }
  }
}

/** Lautstärke-Regler für Musik oder Geräusche */
interface VolumeControl { volume: number; muted: boolean; setVolume(v: number): void; setMuted(m: boolean): void }

/** Optionen: Tasten der Leiste ändern. */
export class OptionsWindow {
  readonly el = windowEl('options-window', 'Optionen', 'O');
  private capturing: number | null = null;

  constructor(
    private readonly bar: Skillbar,
    private readonly music?: VolumeControl,
    private readonly sound?: VolumeControl,
    private readonly quality?: GraphicsQuality,
  ) {
    window.addEventListener(
      'keydown',
      (e) => {
        if (this.capturing === null) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        const k = normKey(e.key);
        const i = this.capturing;
        this.capturing = null;
        if (k !== 'escape') {
          if (RESERVED_KEYS.has(k)) this.note(`„${keyLabel(e.key)}“ ist fest vergeben (X, A, I, S, O, E, Esc …).`);
          else {
            this.bar.setKey(i, k);
            this.note('');
          }
        }
        this.render();
      },
      { capture: true },
    );
  }

  /** Wartet das Fenster gerade auf eine Taste? Dann reagiert das Spiel nicht auf sie. */
  get busy(): boolean {
    return this.capturing !== null;
  }

  toggle(show = this.el.hidden): void {
    this.el.hidden = !show;
    this.capturing = null;
    if (show) this.render();
  }

  private note(text: string): void {
    const n = this.el.querySelector('.opt-note');
    if (n) n.textContent = text;
  }

  private render(): void {
    const body = this.el.querySelector('.win-body')!;
    const keep = this.el.querySelector('.opt-note')?.textContent ?? '';
    body.innerHTML = '<h4>Tasten der Skillleiste</h4>';
    const list = document.createElement('div');
    list.className = 'opt-keys';
    this.bar.keys.forEach((k, i) => {
      const row = document.createElement('div');
      row.className = 'opt-row';
      const c = this.bar.slots[i];
      const what = c?.type === 'skill' ? SKILLS[c.id].name : c?.type === 'item' ? ITEMS[c.itemId].name : 'leer';
      row.innerHTML = `<span>Slot ${i + 1} <span class="muted">(${what})</span></span>`;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'key-btn';
      b.textContent = this.capturing === i ? 'Taste drücken …' : keyLabel(k);
      b.setAttribute('aria-label', `Taste für Slot ${i + 1} ändern, jetzt ${keyLabel(k)}`);
      b.addEventListener('click', () => {
        this.capturing = i;
        this.render();
      });
      row.append(b);
      list.append(row);
    });
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.textContent = 'Standard (1–9)';
    reset.addEventListener('click', () => {
      this.bar.resetKeys();
      this.render();
    });
    const note = document.createElement('p');
    note.className = 'opt-note muted';
    note.textContent = keep;
    body.append(list, reset, note);
    // Musik und Geräusche: Lautstärke und Stummschalten
    for (const [label, c] of [['Musik', this.music], ['Geräusche', this.sound]] as const) {
      if (!c) continue;
      const h = document.createElement('h4');
      h.textContent = label;
      const row = document.createElement('div');
      row.className = 'opt-row opt-music';
      row.innerHTML = `<label class="opt-mute"><input type="checkbox"> an</label><input type="range" min="0" max="100"><span class="muted"></span>`;
      const on = row.querySelector<HTMLInputElement>('input[type=checkbox]')!;
      const vol = row.querySelector<HTMLInputElement>('input[type=range]')!;
      const val = row.querySelector<HTMLSpanElement>('.muted')!;
      vol.setAttribute('aria-label', `Lautstärke: ${label}`);
      on.checked = !c.muted;
      vol.value = String(Math.round(c.volume * 100));
      val.textContent = `${vol.value} %`;
      vol.disabled = c.muted;
      on.addEventListener('change', () => {
        c.setMuted(!on.checked);
        vol.disabled = !on.checked;
      });
      vol.addEventListener('input', () => {
        c.setVolume(Number(vol.value) / 100);
        val.textContent = `${vol.value} %`;
      });
      body.append(h, row);
    }
    // Hilfe oben rechts ein- und ausblenden
    const h = document.createElement('h4');
    h.textContent = 'Anzeige';
    const row = document.createElement('div');
    row.className = 'opt-row';
    row.innerHTML = '<label class="opt-mute"><input type="checkbox"> Tastenhilfe oben rechts zeigen</label>';
    const cb = row.querySelector<HTMLInputElement>('input')!;
    cb.checked = helpShown();
    cb.addEventListener('change', () => setHelpShown(cb.checked));
    body.append(h, row);
    // Grafikstufe: für schwächere Rechner Auflösung und Schatten herunterdrehen
    const q = this.quality;
    if (q) {
      const gh = document.createElement('h4');
      gh.textContent = 'Grafik';
      const grow = document.createElement('div');
      grow.className = 'opt-row';
      const sel = document.createElement('select');
      sel.setAttribute('aria-label', 'Grafikstufe');
      for (const k of Object.keys(QUALITY_LABEL) as Quality[]) sel.append(new Option(QUALITY_LABEL[k], k, false, k === q.setting));
      const info = document.createElement('span');
      info.className = 'muted';
      const show = (): void => {
        info.textContent = `${q.setting === 'auto' ? `jetzt ${QUALITY_LABEL[q.active]} · ` : ''}${q.fps || '–'} Bilder/s`;
      };
      show();
      sel.addEventListener('change', () => {
        q.set(sel.value as Quality);
        show();
      });
      grow.append(sel, info);
      const gnote = document.createElement('p');
      gnote.className = 'muted opt-note-small';
      gnote.textContent = 'Niedrig: weniger Pixel, keine Schatten – für Onboard-Grafik. Automatisch schaltet herunter, wenn es ruckelt. Kantenglättung ändert sich erst nach einem Neuladen.';
      body.append(gh, grow, gnote);
    }
  }
}

const HELP_KEY = 'swift-tuttle:hilfe';
/** Wird die Tastenhilfe oben rechts gezeigt? (gemerkt im Browser) */
export function helpShown(): boolean {
  return localStorage.getItem(HELP_KEY) !== 'aus';
}
export function setHelpShown(on: boolean): void {
  localStorage.setItem(HELP_KEY, on ? 'an' : 'aus');
  const el = document.querySelector<HTMLElement>('#help');
  if (el) el.hidden = !on;
}
/** Hilfe nach dem gemerkten Stand ein- oder ausblenden, Schließen-Knopf anschließen */
export function initHelp(onClose: () => void = () => {}): void {
  setHelpShown(helpShown());
  document.querySelector('#help .help-close')?.addEventListener('click', () => {
    setHelpShown(false);
    onClose();
  });
}
