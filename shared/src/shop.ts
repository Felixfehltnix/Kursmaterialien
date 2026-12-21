// Läden und Währung. Die Währung heißt Gambila; ihr Zeichen ist ein G mit zwei Strichen in der Mitte.

import type { Look } from './look.js';

export const CURRENCY = 'Gambila';

export interface ShopDef {
  id: string;
  /** Name des Ladens im Fenster */
  title: string;
  /** Wer dort verkauft (Name der Figur in der Welt) */
  npc: string;
  /** Was die Händlerin beim Öffnen sagt */
  greetSell: string;
  greetBuy: string;
  /** Aussehen der Händlerfigur (für Händler, die über die Karte aufgestellt werden) */
  look?: Look;
  /** Was man dort kaufen kann (Gambila je Stück) */
  sells: { itemId: string; price: number }[];
}

export const SHOPS: Record<string, ShopDef> = {
  obststand: {
    id: 'obststand',
    title: 'Marlas Obststand',
    npc: 'Marla',
    greetSell: 'Glibberschleim? Den nehm ich – der hält meine Äpfel frisch. Zeig mal, was du hast.',
    greetBuy: 'Frisch vom Baum hinterm Bach. Einer hält dich auf den Beinen.',
    sells: [{ itemId: 'apfel', price: 15 }],
  },
};

/** So nah muss man bei der Händlerin stehen (Zellen), um zu handeln. */
export const SHOP_RANGE = 2;
/** Höchstbetrag in der Geldbörse. */
export const MAX_GAMBILA = 999_999_999;

/** Betrag mit Tausenderpunkten. */
export const formatGambila = (n: number): string => n.toLocaleString('de-DE');
