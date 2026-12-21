// Gegenstände: Katalog, Ausrüstungsplätze, Gewicht.
// Client und Server teilen den Katalog; über das Netz gehen nur Kennungen und Mengen.

import { type HeadLow, type HeadMid, type HeadTop, type ShieldKind, TWO_HANDED, type WeaponKind } from './look.js';

// Zwei Hände statt fester Waffen- und Schildplätze: rechts die Hauptwaffe, links Schild oder
// (bei Klassen, die das können) eine zweite Einhandwaffe. Zweihandwaffen belegen beide Hände.
export const EQUIP_SLOTS = ['top', 'mid', 'low', 'right', 'left', 'armor', 'garment', 'shoes', 'acc1', 'acc2'] as const;
export type EquipSlot = (typeof EQUIP_SLOTS)[number];

export const SLOT_LABELS: Record<EquipSlot, string> = {
  top: 'Kopf oben', mid: 'Kopf Mitte', low: 'Kopf unten', right: 'Rechte Hand', left: 'Linke Hand',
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
  | { shape: ItemShape };

/** Eigene kleine Formen für Gegenstände, die man nicht trägt (Material, Verbrauchsgut, Münze). */
export type ItemShape =
  | 'apple' | 'slime' | 'coin'
  | 'bristleGreen' | 'bristleViolet' | 'bristleRust'
  | 'silkSkein' | 'cocoonShell' | 'thistle' | 'resin' | 'dustVial' | 'wingScale';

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
  /** Was ein Händler dafür zahlt (Gambila je Stück); fehlt der Wert, kauft ihn niemand */
  sell?: number;
}

const w = (id: string, name: string, weapon: WeaponKind, atk: number, weight: number, description: string): ItemDef => ({ id, name, kind: 'weapon', icon: { weapon }, atk, weight, description });

/**
 * Katalog. Ein Gegenstand kommt erst hierher, wenn er an der Figur, als Symbol, am Boden und
 * (bei Waffen) im Schlag sauber ausgearbeitet und abgenommen ist.
 */
export const ITEMS: Record<string, ItemDef> = Object.fromEntries(
  [
    { ...w('holzknueppel', 'Holzknüppel', 'club', 12, 40, 'Ein knorriger Ast mit gutem Griff. Die erste Waffe jedes Novice.'), sell: 25 },
    { id: 'holzschild', name: 'Holzschild', kind: 'shield', icon: { shield: 'round' }, def: 3, weight: 50, sell: 60, description: 'Runder Schild aus Brettern mit Eisenrand und Buckel. Wird an der linken Hand getragen.' },
    { id: 'apfel', name: 'Apfel', kind: 'usable', icon: { shape: 'apple' }, heal: 16, weight: 2, stack: true, sell: 6, description: 'Knackig und süß. Heilt 16 HP.' },
    { id: 'glibberschleim', name: 'Glibberschleim', kind: 'etc', icon: { shape: 'slime' }, weight: 1, stack: true, sell: 3, description: 'Weiches, minzgrünes Gelee von einem Glibber. Händler nehmen es gern.' },
  ].map((d) => [d.id, d as ItemDef]),
);

/** Braucht die Waffe beide Hände? */
export function isTwoHanded(itemId: string): boolean {
  const d = ITEMS[itemId];
  return !!d && 'weapon' in d.icon && TWO_HANDED.has(d.icon.weapon);
}

/** Auf welche Plätze passt ein Gegenstand? */
export function slotsFor(def: ItemDef): EquipSlot[] {
  switch (def.kind) {
    // Zweite Einhandwaffe links erst, wenn eine Klasse das erlaubt
    case 'weapon': return ['right'];
    case 'shield': return ['left'];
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
  /** Liegeplatz in Weltkoordinaten (Zelle + Bruchteil), nicht auf die Zellmitte gerastert */
  x: number;
  y: number;
  /** Nur beim Fallenlassen: Startpunkt des Wurfs, damit der Client den Bogen zeigen kann */
  toss?: [number, number];
}

/** Zelle, in der ein Bodengegenstand liegt. */
export const groundCell = (g: { x: number; y: number }): [number, number] => [Math.floor(g.x), Math.floor(g.y)];

/** Wie weit Gegenstände beim Fallenlassen höchstens fliegen (Meter = Zellen). */
export const TOSS_RANGE = 1.5;
