// Gegenstände: Katalog, Ausrüstungsplätze, Gewicht.
// Client und Server teilen den Katalog; über das Netz gehen nur Kennungen und Mengen.

import type { HeadLow, HeadMid, HeadTop, ShieldKind, WeaponKind } from './look.js';

export const EQUIP_SLOTS = ['top', 'mid', 'low', 'weapon', 'shield', 'armor', 'garment', 'shoes', 'acc1', 'acc2'] as const;
export type EquipSlot = (typeof EQUIP_SLOTS)[number];

export const SLOT_LABELS: Record<EquipSlot, string> = {
  top: 'Kopf oben', mid: 'Kopf Mitte', low: 'Kopf unten', weapon: 'Waffe', shield: 'Schild',
  armor: 'Rüstung', garment: 'Umhang', shoes: 'Schuhe', acc1: 'Accessoire', acc2: 'Accessoire',
};

export type ItemKind = 'weapon' | 'shield' | 'top' | 'mid' | 'low' | 'armor' | 'garment' | 'shoes' | 'accessory' | 'usable' | 'etc';

/** Wie das Symbol entsteht: aus dem Figuren-Gerüst oder als eigene kleine Form. */
export type ItemIcon =
  | { weapon: WeaponKind }
  | { shield: ShieldKind }
  | { top: HeadTop }
  | { mid: HeadMid }
  | { low: HeadLow }
  | { shape: 'apple' | 'shirt' | 'boots' };

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  description: string;
  /** Gewicht in Einheiten; die Tragkraft hängt von STR ab */
  weight: number;
  icon: ItemIcon;
  atk?: number;
  def?: number;
  /** Verbrauchsgüter: Heilung */
  heal?: number;
  /** Gleiche Gegenstände stapeln sich in einem Feld */
  stack?: boolean;
}

const w = (id: string, name: string, weapon: WeaponKind, atk: number, weight: number, description: string): ItemDef => ({ id, name, kind: 'weapon', icon: { weapon }, atk, weight, description });

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(
  [
    w('holzknueppel', 'Holzknüppel', 'club', 12, 40, 'Ein knorriger Ast mit gutem Griff. Die erste Waffe jedes Novice.'),
    w('dolch', 'Dolch', 'dagger', 17, 40, 'Kurz und flink, für schnelle Stiche.'),
    w('kurzschwert', 'Einhandschwert', 'sword', 25, 60, 'Eine schlichte, gut ausgewogene Klinge.'),
    w('zweihaender', 'Zweihandschwert', 'greatsword', 48, 160, 'Schwer und lang. Braucht beide Hände.'),
    w('grosskeule', 'Zweihandknüppel', 'bigclub', 40, 150, 'Eine eisenbeschlagene Keule für beide Hände.'),
    w('streitkolben', 'Streitkolben', 'mace', 30, 100, 'Ein Kopf aus Eisen mit stumpfen Dornen.'),
    w('beil', 'Axt', 'axe', 32, 90, 'Ein Holzfällerbeil, das auch im Kampf taugt.'),
    w('wanderstab', 'Stab', 'staff', 10, 40, 'Ein Stab mit einem trüben Kristall an der Spitze.'),
    w('jagdbogen', 'Bogen', 'bow', 20, 50, 'Ein einfacher Jagdbogen. Braucht beide Hände.'),
    { id: 'faustschild', name: 'Faustschild', kind: 'shield', icon: { shield: 'buckler' }, def: 2, weight: 30, description: 'Ein kleiner, runder Schild mit Eisenrand.' },
    { id: 'langschild', name: 'Langschild', kind: 'shield', icon: { shield: 'kite' }, def: 4, weight: 80, description: 'Ein hoher Schild, der fast den ganzen Körper deckt.' },
    { id: 'stirnband', name: 'Stirnband', kind: 'top', icon: { top: 'band' }, def: 0, weight: 5, description: 'Hält die Haare aus dem Gesicht.' },
    { id: 'kappe', name: 'Kappe', kind: 'top', icon: { top: 'cap' }, def: 1, weight: 10, description: 'Eine weiche Stoffkappe mit Schirm.' },
    { id: 'wanderhut', name: 'Wanderhut', kind: 'top', icon: { top: 'hat' }, def: 1, weight: 15, description: 'Ein breiter Filzhut mit Feder.' },
    { id: 'schleife', name: 'Schleife', kind: 'top', icon: { top: 'ribbon' }, def: 0, weight: 3, description: 'Eine große Stoffschleife fürs Haar.' },
    { id: 'rundbrille', name: 'Rundbrille', kind: 'mid', icon: { mid: 'glasses' }, def: 0, weight: 2, description: 'Runde Gläser in goldener Fassung.' },
    { id: 'augenklappe', name: 'Augenklappe', kind: 'mid', icon: { mid: 'patch' }, def: 0, weight: 2, description: 'Ein schwarzes Lederstück über einem Auge.' },
    { id: 'spitzohren', name: 'Spitzohren', kind: 'mid', icon: { mid: 'elf' }, def: 0, weight: 1, description: 'Aufsteckbare spitze Ohren.' },
    { id: 'pfeife', name: 'Pfeife', kind: 'low', icon: { low: 'pipe' }, def: 0, weight: 3, description: 'Eine kurze Holzpfeife.' },
    { id: 'halstuch', name: 'Halstuch', kind: 'low', icon: { low: 'scarf' }, def: 0, weight: 3, description: 'Ein Tuch vor Mund und Nase.' },
    { id: 'grashalm', name: 'Grashalm', kind: 'low', icon: { low: 'straw' }, def: 0, weight: 1, description: 'Ein Halm zum Draufkauen.' },
    { id: 'leinenhemd', name: 'Leinenhemd', kind: 'armor', icon: { shape: 'shirt' }, def: 1, weight: 10, description: 'Das einfache Hemd unter dem Novice-Gewand.' },
    { id: 'sandalen', name: 'Sandalen', kind: 'shoes', icon: { shape: 'boots' }, def: 0, weight: 20, description: 'Leichte Lederschuhe.' },
    { id: 'apfel', name: 'Apfel', kind: 'usable', icon: { shape: 'apple' }, heal: 16, weight: 2, stack: true, description: 'Knackig und süß. Heilt 16 HP.' },
  ].map((d) => [d.id, d as ItemDef]),
);

/** Auf welche Plätze passt ein Gegenstand? */
export function slotsFor(def: ItemDef): EquipSlot[] {
  switch (def.kind) {
    case 'weapon': return ['weapon'];
    case 'shield': return ['shield'];
    case 'top': case 'mid': case 'low': case 'armor': case 'garment': case 'shoes': return [def.kind];
    case 'accessory': return ['acc1', 'acc2'];
    default: return [];
  }
}

/** Tragkraft: wächst mit STR. Ab 50 % keine natürliche Erholung, ab 90 % kein Angriff. */
export function maxWeight(str: number): number {
  return 800 + str * 30;
}

export interface InvItem {
  /** Kennung innerhalb des Inventars einer Figur */
  uid: number;
  itemId: string;
  count: number;
}

export interface GroundItem {
  id: number;
  itemId: string;
  count: number;
  x: number;
  y: number;
}
