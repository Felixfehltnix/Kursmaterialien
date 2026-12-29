// Info-Dialog zu einem Gegenstand (Rechtsklick im Inventar oder in einer Ladenliste):
// großes Symbol, Name und Art, eine kurze Geschichte und die Werte aus dem Katalog.

import { CORES, CORE_FITS_LABEL, ITEMS, type ItemExtra, LABELS, LORE, SLOT_LABELS, STAT_LABELS, type StatKey, WEAPON_DELAY, coreEffects, formatGambila, isTwoHanded, itemDisplayName, sellPriceOf, slotsFor, socketsOf } from '../../shared/src/index.js';
import { iconCanvas } from './figure/icons.js';

const KIND: Record<string, string> = {
  weapon: 'Waffe', shield: 'Schild', top: 'Kopfschmuck', mid: 'Kopfschmuck', low: 'Kopfschmuck', armor: 'Rüstung',
  garment: 'Umhang', shoes: 'Schuhe', accessory: 'Accessoire', usable: 'Verbrauchsgut', etc: 'Material',
};

let el: HTMLElement | null = null;

function ensure(): HTMLElement {
  if (el) return el;
  el = document.createElement('section');
  el.id = 'item-info';
  el.className = 'window float-window';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Gegenstand');
  document.body.append(el);
  // Klick daneben oder Escape schließt
  window.addEventListener('pointerdown', (e) => {
    if (el && !el.hidden && !el.contains(e.target as Node)) hideItemInfo();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideItemInfo();
  });
  return el;
}

export function hideItemInfo(): void {
  if (el) el.hidden = true;
}

/**
 * Zeigt den Dialog an der Mausposition (im Fenster gehalten).
 * `price`: Preis im Laden, falls man gerade kauft.
 */
export function showItemInfo(itemId: string, x: number, y: number, price?: number, inst?: ItemExtra): void {
  const d = ITEMS[itemId];
  if (!d) return;
  const box = ensure();
  const rows: [string, string][] = [];
  const slots = slotsFor(d);
  const weapon = 'weapon' in d.icon ? d.icon.weapon : null;
  if (weapon) {
    rows.push(['Waffenart', `${LABELS.weapon[weapon]}, ${isTwoHanded(itemId) ? 'zweihändig' : 'einhändig'}`]);
    rows.push(['ATK', String(d.atk ?? 0)]);
    // Grundtempo der Waffe; AGI und DEX der Figur machen es noch schneller
    const base = WEAPON_DELAY[weapon];
    const pace = base <= 55 ? 'schnell' : base <= 70 ? 'mittel' : 'langsam';
    rows.push(['Angriffstempo', `${pace} · ${((base * 20) / 1000).toLocaleString('de-DE', { maximumFractionDigits: 2 })} s je Schlag`]);
    rows.push(['Reichweite', weapon === 'bow' ? 'Fernkampf' : '1 Feld']);
  }
  if (slots.length) rows.push(['Platz', slots.map((s) => SLOT_LABELS[s]).join(' oder ')]);
  if (d.def) rows.push(['DEF', String(d.def)]);
  for (const [k, v] of Object.entries(d.bonus ?? {})) rows.push([`${STAT_LABELS[k as StatKey].short} (${STAT_LABELS[k as StatKey].name})`, `+${v}`]);
  if (d.maxHp) rows.push(['Max. HP', `+${d.maxHp}`]);
  if (d.maxSp) rows.push(['Max. SP', `+${d.maxSp}`]);
  if (d.atkBonus) rows.push(['ATK', `+${d.atkBonus}`]);
  if (d.flee) rows.push(['FLEE (Ausweichen)', `+${d.flee}`]);
  if (d.hit) rows.push(['HIT (Treffen)', `+${d.hit}`]);
  if (d.castFaster) rows.push(['Zauberzeit', `−${Math.round(d.castFaster * 100)} %`]);
  if (d.slowImmune) rows.push(['Besonders', 'nicht verlangsambar']);
  if (d.poisonResist) rows.push(['Gift und Bluten', `−${Math.round(d.poisonResist * 100)} %`]);
  // Kerne im Stück: jede Wirkung einzeln
  for (const c of inst?.cores ?? []) if (CORES[c]) rows.push([CORES[c].name, coreEffects(CORES[c]).join(', ')]);
  // Ein Kern selbst: wohin er passt und was er bewirkt
  const core = CORES[itemId];
  if (core) {
    rows.push(['Passt in', CORE_FITS_LABEL[core.fits]]);
    rows.push(['Wirkung', coreEffects(core).join(', ')]);
    rows.push(['Einsetzen', 'Doppelklick, dann einen Gegenstand in den Taschen wählen']);
  }
  if (d.heal) rows.push(['Heilt', `${d.heal} HP`]);
  if (d.healSp) rows.push(['Gibt zurück', `${d.healSp} SP`]);
  if (slots.length) rows.push(['Tragbar für', d.jobs ? d.jobs.join(' und ') : (d.minTier ?? 0) >= 1 ? 'ab der ersten Klasse (nicht Novice)' : 'alle Klassen']);
  if (d.kind === 'etc' && !core) rows.push(['Verwendung', 'Material zum Verkaufen']);
  if (d.stack) rows.push(['Stapelbar', 'ja']);
  rows.push(['Gewicht', String(d.weight)]);
  if (price !== undefined) rows.push(['Preis', `${formatGambila(price)} G`]);
  const sale = sellPriceOf({ itemId, ...inst });
  if (sale) rows.push(['Händler zahlen', `${formatGambila(sale)} G`]);
  box.innerHTML = `<div class="win-head"><span></span><button type="button" class="close" aria-label="Schließen">×</button></div>
    <div class="info-top"><span class="info-icon"></span><div><b class="info-name"></b><small class="muted info-kind"></small></div></div>
    <div class="info-sockets"></div>
    <p class="info-lore"></p>
    <dl class="info-stats"></dl>`;
  box.querySelector('.win-head span')!.textContent = 'Gegenstand';
  box.querySelector('.close')!.addEventListener('click', hideItemInfo);
  const icon = iconCanvas(itemId, 'info-icon-canvas');
  box.querySelector('.info-icon')!.append(icon);
  box.querySelector('.info-name')!.textContent = itemDisplayName({ itemId, ...inst });
  // Sockel als Mulden, belegte mit dem Kern darin
  const so = box.querySelector<HTMLElement>('.info-sockets')!;
  const n = socketsOf({ itemId, ...inst });
  so.hidden = n === 0;
  for (let i = 0; i < n; i++) {
    const m = document.createElement('span');
    m.className = 'socket';
    const c = inst?.cores?.[i];
    if (c) {
      m.append(iconCanvas(c, 'socket-core'));
      m.title = `${CORES[c]?.name}: ${CORES[c] ? coreEffects(CORES[c]).join(', ') : ''}`;
    } else m.title = 'freier Sockel';
    so.append(m);
  }
  box.querySelector('.info-kind')!.textContent = core ? 'Kern' : (KIND[d.kind] ?? '');
  box.querySelector('.info-lore')!.textContent = LORE[itemId] ?? d.description;
  const dl = box.querySelector('.info-stats')!;
  for (const [k, v] of rows) {
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    dl.append(dt, dd);
  }
  box.hidden = false;
  // neben die Maus, aber ganz im Fenster
  const w = box.offsetWidth, h = box.offsetHeight;
  box.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, x + 14))}px`;
  box.style.top = `${Math.max(8, Math.min(window.innerHeight - h - 8, y - 20))}px`;
}
