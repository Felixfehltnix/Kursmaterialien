// Ladenfenster: Kaufen (Angebot des Ladens, beim Öffnen ausgewählt) und Verkaufen (alles aus den Taschen,
// was der Händler nimmt).
// Der Server prüft alles noch einmal; das Fenster zeigt nur an und schickt die Wünsche.

import { showItemInfo } from './iteminfo.js';
import { ITEMS, SHOPS, type SelfState } from '../../shared/src/index.js';
import { iconCanvas } from './figure/icons.js';
import { coinCanvas, gambilaAmount } from './gambila.js';

export interface ShopActions {
  sell(items: { uid: number; count: number }[]): void;
  buy(items: { itemId: string; count: number }[]): void;
}

interface Row {
  key: string;
  itemId: string;
  /** Wie viele man hat (Verkaufen) bzw. höchstens nehmen kann (Kaufen) */
  max: number;
  price: number;
  have?: number;
}

export class ShopWindow {
  readonly el: HTMLElement;
  /** Händlerin, bei der das Fenster offen ist */
  npc: number | null = null;
  private shop = '';
  private tab: 'sell' | 'buy' = 'buy';
  private self: SelfState | null = null;
  private readonly qty = new Map<string, number>();

  constructor(private readonly actions: ShopActions) {
    const el = document.createElement('section');
    el.id = 'shop-window';
    el.className = 'window float-window';
    el.hidden = true;
    el.setAttribute('aria-label', 'Laden');
    document.body.append(el);
    this.el = el;
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  show(shop: string, npc: number): void {
    if (!SHOPS[shop]) return;
    if (this.shop !== shop) this.qty.clear();
    this.shop = shop;
    this.npc = npc;
    this.tab = 'buy';
    this.el.hidden = false;
    this.render();
  }

  close(): void {
    this.el.hidden = true;
    this.npc = null;
    this.qty.clear();
  }

  setSelf(s: SelfState): void {
    this.self = s;
    if (this.open) this.render();
  }

  private rows(): Row[] {
    const s = this.self;
    if (!s) return [];
    if (this.tab === 'sell') {
      return s.inventory
        .filter((i) => (ITEMS[i.itemId]?.sell ?? 0) > 0)
        .map((i) => ({ key: `s${i.uid}`, itemId: i.itemId, max: i.count, have: i.count, price: ITEMS[i.itemId].sell! }));
    }
    return SHOPS[this.shop].sells.map((o) => ({ key: `b${o.itemId}`, itemId: o.itemId, max: 99, price: o.price }));
  }

  private render(): void {
    const def = SHOPS[this.shop];
    const s = this.self;
    if (!def || !s) return;
    const rows = this.rows();
    for (const r of rows) this.qty.set(r.key, Math.min(r.max, this.qty.get(r.key) ?? 0));
    const total = rows.reduce((a, r) => a + (this.qty.get(r.key) ?? 0) * r.price, 0);
    const el = this.el;
    el.innerHTML = `<div class="win-head">${def.title}<span class="muted"></span><button type="button" class="close" aria-label="Schließen">×</button></div>
      <p class="shop-say">„${this.tab === 'sell' ? def.greetSell : def.greetBuy}“</p>
      <div class="shop-tabs" role="tablist"><button type="button" role="tab" data-tab="buy" aria-selected="${this.tab === 'buy'}">Kaufen</button><button type="button" role="tab" data-tab="sell" aria-selected="${this.tab === 'sell'}">Verkaufen</button></div>
      <ul class="shop-list"></ul>
      <div class="shop-foot"><span class="shop-sum"></span><button type="button" class="shop-deal"></button></div>`;
    el.querySelector('.win-head .muted')!.append(coinCanvas(), gambilaAmount(s.gambila));
    el.querySelector('.close')!.addEventListener('click', () => this.close());
    el.querySelectorAll<HTMLButtonElement>('.shop-tabs button').forEach((b) =>
      b.addEventListener('click', () => {
        this.tab = b.dataset.tab as 'sell' | 'buy';
        this.render();
      }),
    );
    const list = el.querySelector('.shop-list')!;
    if (!rows.length) {
      const li = document.createElement('li');
      li.className = 'shop-empty muted';
      li.textContent = `Nichts in den Taschen, was ${def.npc} nimmt.`;
      list.append(li);
    }
    for (const r of rows) {
      const d = ITEMS[r.itemId];
      const li = document.createElement('li');
      // Rechtsklick: Info-Dialog (beim Kaufen mit Ladenpreis)
      const offer = this.tab === 'buy' ? def.sells.find((o) => o.itemId === r.itemId)?.price : undefined;
      li.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        showItemInfo(r.itemId, e.clientX, e.clientY, offer);
      });
      const cell = document.createElement('span');
      cell.className = 'inv-cell';
      cell.append(iconCanvas(r.itemId, 'item-icon'));
      if (r.have && r.have > 1) {
        const n = document.createElement('span');
        n.className = 'count';
        n.textContent = String(r.have);
        cell.append(n);
      }
      const name = document.createElement('span');
      name.className = 'shop-name';
      name.innerHTML = `<b></b><small class="muted"></small>`;
      name.querySelector('b')!.textContent = d?.name ?? r.itemId;
      name.querySelector('small')!.textContent = this.tab === 'sell' ? `${r.have} in den Taschen` : d?.description ?? '';
      const q = document.createElement('span');
      q.className = 'shop-qty';
      q.innerHTML = `<button type="button" data-d="-1" aria-label="Weniger">−</button><output></output><button type="button" data-d="1" aria-label="Mehr">+</button>${this.tab === 'sell' ? '<button type="button" data-d="all" class="all">Alle</button>' : ''}`;
      q.querySelector('output')!.textContent = String(this.qty.get(r.key) ?? 0);
      q.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
        b.addEventListener('click', () => {
          const cur = this.qty.get(r.key) ?? 0;
          this.qty.set(r.key, b.dataset.d === 'all' ? r.max : Math.max(0, Math.min(r.max, cur + Number(b.dataset.d))));
          this.render();
        }),
      );
      const price = document.createElement('span');
      price.className = 'shop-price';
      price.append(gambilaAmount(r.price));
      li.append(cell, name, q, price);
      list.append(li);
    }
    const sum = el.querySelector('.shop-sum')!;
    sum.append(this.tab === 'sell' ? 'Du bekommst ' : 'Du zahlst ', gambilaAmount(total));
    const deal = el.querySelector<HTMLButtonElement>('.shop-deal')!;
    deal.textContent = this.tab === 'sell' ? 'Verkaufen' : 'Kaufen';
    const tooExpensive = this.tab === 'buy' && total > s.gambila;
    deal.disabled = total === 0 || tooExpensive;
    if (tooExpensive) sum.classList.add('short');
    deal.addEventListener('click', () => {
      const chosen = rows.filter((r) => (this.qty.get(r.key) ?? 0) > 0);
      if (this.tab === 'sell') this.actions.sell(chosen.map((r) => ({ uid: Number(r.key.slice(1)), count: this.qty.get(r.key)! })));
      else this.actions.buy(chosen.map((r) => ({ itemId: r.itemId, count: this.qty.get(r.key)! })));
      for (const r of chosen) this.qty.set(r.key, 0);
      this.render();
    });
  }
}
