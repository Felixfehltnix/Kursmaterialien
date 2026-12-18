// Probeausrüstung: Solange es noch kein Inventar gibt, lassen sich Waffe, Schild und Kopfschmuck
// hier frei wählen. Der Server prüft und schickt das neue Aussehen an alle.

import { HEAD_LOW, HEAD_MID, HEAD_TOP, LABELS, type Look, SHIELD_KINDS, TWO_HANDED, WEAPON_KINDS } from '../../shared/src/look.js';

type Slot = 'weapon' | 'shield' | 'top' | 'mid' | 'low';
const SLOTS: [Slot, string, readonly string[]][] = [
  ['weapon', 'Waffe', WEAPON_KINDS],
  ['shield', 'Schild', SHIELD_KINDS],
  ['top', 'Kopf oben', HEAD_TOP],
  ['mid', 'Kopf Mitte', HEAD_MID],
  ['low', 'Kopf unten', HEAD_LOW],
];

export class EquipWindow {
  private readonly el: HTMLElement;
  private look: Look | null = null;

  constructor(private readonly onChange: (look: Look) => void) {
    this.el = document.createElement('section');
    this.el.id = 'equip-window';
    this.el.className = 'window';
    this.el.hidden = true;
    this.el.setAttribute('aria-label', 'Probeausrüstung');
    document.body.append(this.el);
  }

  setLook(look: Look): void {
    this.look = { ...look };
    this.render();
  }

  toggle(show = this.el.hidden): void {
    this.el.hidden = !show;
  }

  private render(): void {
    const look = this.look;
    if (!look) return;
    const two = TWO_HANDED.has(look.weapon);
    this.el.innerHTML = `<div class="win-title"><b>Probeausrüstung</b><span class="muted">E</span></div>
      <p class="muted">Bis es ein Inventar gibt, kannst du hier alles anlegen.</p>`;
    for (const [slot, title, options] of SLOTS) {
      const row = document.createElement('div');
      row.className = 'equip-row';
      const head = document.createElement('span');
      head.textContent = title;
      row.append(head);
      const wrap = document.createElement('div');
      wrap.className = 'equip-options';
      for (const v of options) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = (LABELS[slot] as Record<string, string>)[v];
        b.setAttribute('aria-pressed', String(look[slot] === v));
        if (slot === 'shield' && two && v !== 'none') b.disabled = true;
        b.addEventListener('click', () => {
          const next = { ...look, [slot]: v } as Look;
          if (TWO_HANDED.has(next.weapon)) next.shield = 'none';
          this.look = next;
          this.render();
          this.onChange(next);
        });
        wrap.append(b);
      }
      row.append(wrap);
      this.el.append(row);
    }
    if (two) {
      const note = document.createElement('p');
      note.className = 'muted';
      note.textContent = 'Zweihandwaffe: keine Hand frei für einen Schild.';
      this.el.append(note);
    }
  }
}
