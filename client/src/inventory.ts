// Inventar mit Ausrüstungsplätzen. Ziehen und Ablegen:
// Taschen → Ausrüstungsplatz: anlegen · Ausrüstung → Taschen: ablegen · in die Welt: auf den Boden werfen.
// Doppelklick: anlegen, ablegen oder benutzen.

import { type EquipSlot, ITEMS, type InvItem, SLOT_LABELS, STAT_LABELS, type SelfState, type StatKey, isTwoHanded, slotsFor } from '../../shared/src/index.js';
import { iconCanvas } from './figure/icons.js';
import { coinCanvas, gambilaAmount } from './gambila.js';
import { showItemInfo } from './iteminfo.js';
import { DRAG } from './skillbar.js';

export interface InvActions {
  equip(uid: number): void;
  unequip(slot: EquipSlot): void;
  use(uid: number): void;
}

/** Was beim Ziehen eines Gegenstands mitgeht. */
export interface ItemDrag {
  itemId: string;
  uid?: number;
  slot?: EquipSlot;
}

const BAG_CELLS = 24;
/** Anordnung der Plätze in zwei Spalten; die Hände stehen nebeneinander, null ist eine Lücke. */
const LAYOUT: (EquipSlot | null)[] = ['top', 'mid', 'low', null, 'right', 'left', 'armor', 'garment', 'shoes', null, 'acc1', 'acc2'];

function tooltip(it: InvItem): string {
  const d = ITEMS[it.itemId];
  if (!d) return it.itemId;
  const parts = [d.name + (it.count > 1 ? ` × ${it.count}` : ''), d.description];
  if (d.atk) parts.push(`ATK ${d.atk}`);
  if (d.def) parts.push(`DEF ${d.def}`);
  if (d.maxHp) parts.push(`Max. HP +${d.maxHp}`);
  for (const [k, v] of Object.entries(d.bonus ?? {})) parts.push(`${STAT_LABELS[k as StatKey].short} +${v}`);
  if (d.heal) parts.push(`Heilt ${d.heal} HP`);
  if (d.healSp) parts.push(`Gibt ${d.healSp} SP zurück`);
  parts.push(`Gewicht ${d.weight}${it.count > 1 ? ` (zusammen ${d.weight * it.count})` : ''}`);
  return parts.join('\n');
}

export class InventoryWindow {
  readonly el: HTMLElement;
  private self: SelfState | null = null;

  constructor(private readonly actions: InvActions) {
    const el = document.createElement('section');
    el.id = 'inv-window';
    el.className = 'window float-window';
    el.hidden = true;
    el.setAttribute('aria-label', 'Inventar und Ausrüstung');
    el.innerHTML = `<div class="win-head">Inventar <span class="muted">I</span><button type="button" class="close" aria-label="Schließen">×</button></div>
      <div class="inv-body"><div class="equip-grid"></div><div class="bag-side"><div class="bag-grid"></div><div class="weight"><div class="weight-bar"><div class="fill"></div></div><span class="weight-text"></span></div><div class="purse"></div></div></div>
      <p class="muted inv-hint">Ziehen: auf einen Platz zum Anlegen, in die Taschen zum Ablegen, in die Welt zum Wegwerfen. Doppelklick: anlegen oder benutzen.</p>`;
    el.querySelector('.close')!.addEventListener('click', () => (el.hidden = true));
    document.body.append(el);
    this.el = el;

    // Taschen nehmen angelegte Dinge auf
    const bag = el.querySelector<HTMLElement>('.bag-grid')!;
    bag.addEventListener('dragover', (e) => {
      if (e.dataTransfer!.types.includes(DRAG.item)) {
        e.preventDefault();
        bag.classList.add('drop-target');
      }
    });
    bag.addEventListener('dragleave', () => bag.classList.remove('drop-target'));
    bag.addEventListener('drop', (e) => {
      e.preventDefault();
      bag.classList.remove('drop-target');
      const data = JSON.parse(e.dataTransfer!.getData(DRAG.item)) as ItemDrag;
      if (data.slot) this.actions.unequip(data.slot);
    });
  }

  toggle(show = this.el.hidden): void {
    this.el.hidden = !show;
    if (show) this.render();
  }

  setSelf(s: SelfState): void {
    this.self = s;
    if (!this.el.hidden) this.render();
  }

  private cell(it: InvItem | undefined, drag: ItemDrag | null): HTMLElement {
    const c = document.createElement('div');
    c.className = 'inv-cell';
    if (!it) return c;
    c.append(iconCanvas(it.itemId, 'item-icon'));
    if (it.count > 1) {
      const n = document.createElement('span');
      n.className = 'count';
      n.textContent = String(it.count);
      c.append(n);
    }
    c.title = tooltip(it);
    c.tabIndex = 0;
    // Rechtsklick: Info-Dialog mit Geschichte und Werten
    c.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      showItemInfo(it.itemId, e.clientX, e.clientY);
    });
    if (drag) {
      c.draggable = true;
      c.addEventListener('dragstart', (e) => {
        e.dataTransfer!.setData(DRAG.item, JSON.stringify(drag));
        e.dataTransfer!.effectAllowed = 'move';
        c.classList.add('dragging');
      });
      c.addEventListener('dragend', () => c.classList.remove('dragging'));
    }
    return c;
  }

  private render(): void {
    const s = this.self;
    if (!s) return;
    // Ausrüstungsplätze
    const eq = this.el.querySelector<HTMLElement>('.equip-grid')!;
    eq.innerHTML = '';
    const twoHanded = s.equipment.right ? isTwoHanded(s.equipment.right.itemId) : false;
    for (const slot of LAYOUT) {
      if (!slot) {
        eq.append(document.createElement('div'));
        continue;
      }
      const it = s.equipment[slot];
      const wrap = document.createElement('div');
      wrap.className = `equip-slot slot-${slot}`;
      const cell = this.cell(it, it ? { itemId: it.itemId, slot } : null);
      cell.classList.add('equip-cell');
      if (!it) cell.title = `${SLOT_LABELS[slot]}: leer`;
      if (slot === 'left' && !it && twoHanded) {
        // Zweihandwaffe: linke Hand zeigt blass dieselbe Waffe
        cell.classList.add('blocked');
        cell.append(iconCanvas(s.equipment.right!.itemId, 'item-icon'));
        cell.title = 'Linke Hand: belegt durch die Zweihandwaffe';
      }
      cell.addEventListener('dblclick', () => it && this.actions.unequip(slot));
      cell.addEventListener('keydown', (e) => {
        if (it && e.key === 'Enter') this.actions.unequip(slot);
      });
      cell.addEventListener('dragover', (e) => {
        if (e.dataTransfer!.types.includes(DRAG.item)) {
          e.preventDefault();
          cell.classList.add('drop-target');
        }
      });
      cell.addEventListener('dragleave', () => cell.classList.remove('drop-target'));
      cell.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        cell.classList.remove('drop-target');
        const data = JSON.parse(e.dataTransfer!.getData(DRAG.item)) as ItemDrag;
        const def = ITEMS[data.itemId];
        if (data.uid !== undefined && def && slotsFor(def).includes(slot)) this.actions.equip(data.uid);
      });
      const label = document.createElement('span');
      label.className = 'slot-label';
      label.textContent = SLOT_LABELS[slot];
      wrap.append(cell, label);
      eq.append(wrap);
    }
    // Taschen
    const bag = this.el.querySelector<HTMLElement>('.bag-grid')!;
    bag.innerHTML = '';
    const items = s.inventory;
    for (let i = 0; i < Math.max(BAG_CELLS, Math.ceil(items.length / 6) * 6); i++) {
      const it = items[i];
      const cell = this.cell(it, it ? { itemId: it.itemId, uid: it.uid } : null);
      if (it) {
        cell.addEventListener('dblclick', () => this.actions.use(it.uid));
        cell.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') this.actions.use(it.uid);
        });
      }
      bag.append(cell);
    }
    // Gewicht
    const pct = Math.min(100, (s.weight / s.maxWeight) * 100);
    const fill = this.el.querySelector<HTMLElement>('.weight-bar .fill')!;
    fill.style.width = `${pct}%`;
    fill.className = `fill${pct >= 90 ? ' over90' : pct >= 50 ? ' over50' : ''}`;
    this.el.querySelector('.weight-text')!.textContent = `Gewicht ${s.weight} / ${s.maxWeight}${pct >= 90 ? ' – zu schwer zum Kämpfen' : pct >= 50 ? ' – keine Erholung' : ''}`;
    // Geldbörse: Münze und Betrag
    this.el.querySelector('.purse')!.replaceChildren(coinCanvas(), gambilaAmount(s.gambila));
  }
}
