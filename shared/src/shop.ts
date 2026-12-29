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
  /** Was die Figur dort anfertigt: aus diesen Zutaten wird der Gegenstand */
  crafts?: { itemId: string; needs: { itemId: string; count: number }[] }[];
  /** Was die Figur beim Anfertigen sagt */
  greetCraft?: string;
}

export const SHOPS: Record<string, ShopDef> = {
  // Hutmacher im Moderbruch: fertigt aus 30 Panzerschalen einen Schalenhelm
  hutmacher: {
    id: 'hutmacher',
    title: 'Kunos Hutwerkstatt',
    npc: 'Kuno',
    greetSell: 'Schalen, Borsten, Moos – alles kann man auf einen Kopf setzen. Was hast du?',
    greetBuy: 'Bring mir dreißig Panzerschalen von den Kugelkäfern, dann mach ich dir einen Helm, der was aushält.',
    greetCraft: 'Bring mir dreißig Panzerschalen von den Kugelkäfern, dann mach ich dir einen Helm, der was aushält.',
    look: { sex: 'm', build: 'slim', hair: 'tail', hue: 34, weapon: 'none', shield: 'none', top: 'hat', mid: 'glasses', low: 'none', apron: true },
    sells: [],
    crafts: [{ itemId: 'schalenhelm', needs: [{ itemId: 'panzerschale', count: 30 }] }],
  },
  obststand: {
    id: 'obststand',
    title: 'Marlas Obststand',
    npc: 'Marla',
    greetSell: 'Glibberschleim? Den nehm ich – der hält meine Äpfel frisch. Zeig mal, was du hast.',
    greetBuy: 'Frisch vom Baum hinterm Bach. Einer hält dich auf den Beinen.',
    sells: [{ itemId: 'apfel', price: 15 }],
  },
  // Kräuterfrau im Irrlichtmoor: verkauft Tränke und kocht aus dem, was im Moor so anfällt
  wiebke: {
    id: 'wiebke',
    title: 'Wiebkes Moorhütte',
    npc: 'Wiebke',
    greetSell: 'Schleim, Gift, Scherben? Immer her damit. Was andere wegwerfen, köchelt bei mir im Kessel.',
    greetBuy: 'Trink aus, bevor du weitergehst. Und merk dir: dem blauen Licht nach, nie dem grünen. Auf den morschen Bohlen bloß nicht stehen bleiben!',
    greetCraft: 'Bring mir, was die Kröten und Laternen fallen lassen, dann mach ich dir was Ordentliches daraus.',
    look: { sex: 'f', build: 'strong', hair: 'bun', hue: 28, weapon: 'none', shield: 'none', top: 'hat', mid: 'none', low: 'scarf', apron: true },
    sells: [
      { itemId: 'oranger_trank', price: 200 },
      { itemId: 'seerosentrank', price: 320 },
      { itemId: 'blauer_trank', price: 400 },
    ],
    crafts: [
      { itemId: 'seerosentrank', needs: [{ itemId: 'kroetenschleim', count: 4 }] },
      { itemId: 'gelber_trank', needs: [{ itemId: 'unkengift', count: 3 }, { itemId: 'kroetenschleim', count: 2 }] },
      { itemId: 'kopflaterne', needs: [{ itemId: 'laternenglas', count: 60 }, { itemId: 'irrlichtfunke', count: 20 }] },
    ],
  },
  // Seilerin in der Klapperschlucht: hält die Brücken in Schuss
  tilda: {
    id: 'tilda',
    title: 'Tildas Seilerei',
    npc: 'Tilda',
    greetSell: 'Knochen, Steine, Zacken? Kann ich alles brauchen. Eine Brücke hängt an tausend Kleinigkeiten.',
    greetBuy: 'Hör auf die Knochenspiele: Wenn sie klappern, bleib auf der Brücke stehen und halt dich fest. Wer weiterläuft, den holt die Böe.',
    greetCraft: 'Nähen und knoten kann ich beides. Bring mir genug davon, dann bekommst du was Hübsches für den Kopf.',
    look: { sex: 'f', build: 'strong', hair: 'tail', hue: 16, weapon: 'none', shield: 'none', top: 'band', mid: 'none', low: 'none', apron: true },
    sells: [
      { itemId: 'oranger_trank', price: 200 },
      { itemId: 'raeuberzwieback', price: 380 },
      { itemId: 'gelber_trank', price: 550 },
      { itemId: 'blauer_trank', price: 400 },
    ],
    crafts: [
      { itemId: 'raeuberzwieback', needs: [{ itemId: 'klapperknochen', count: 3 }] },
      { itemId: 'raeuberband', needs: [{ itemId: 'klapperknochen', count: 60 }, { itemId: 'panzerstein', count: 20 }] },
      { itemId: 'schlapphut', needs: [{ itemId: 'klapperknochen', count: 50 }, { itemId: 'glutzacke', count: 25 }] },
    ],
  },
  waffenladen: {
    id: 'waffenladen',
    title: 'Broms Waffenladen',
    npc: 'Brom',
    greetSell: 'Altes Eisen, Borsten, Harz? Zeig her, ich zahl einen fairen Preis.',
    greetBuy: 'Alles frisch geschliffen. Für den Anfang reicht ein Dolch, wer kräftig ist, nimmt den Kolben.',
    look: { sex: 'm', build: 'strong', hair: 'short', hue: 20, weapon: 'none', shield: 'none', top: 'none', mid: 'none', low: 'none', apron: true },
    sells: [
      { itemId: 'dolch', price: 50 },
      { itemId: 'kurzschwert', price: 100 },
      { itemId: 'streitkolben', price: 620 },
      { itemId: 'beil', price: 500 },
      { itemId: 'holzschild', price: 120 },
    ],
  },
  kraeuterstube: {
    id: 'kraeuterstube',
    title: 'Selmas Kräuterstube',
    npc: 'Selma',
    greetSell: 'Zeig her, was du gesammelt hast. Harz und Disteln kann ich immer brauchen.',
    greetBuy: 'Rot für unterwegs, Gelb für schwere Tage. Und Blau, wenn dir die Kraft für Fertigkeiten ausgeht.',
    look: { sex: 'f', build: 'slim', hair: 'long', hue: 8, weapon: 'none', shield: 'none', top: 'ribbon', mid: 'none', low: 'none', apron: true },
    sells: [
      { itemId: 'roter_trank', price: 50 },
      { itemId: 'oranger_trank', price: 200 },
      { itemId: 'gelber_trank', price: 550 },
      { itemId: 'blauer_trank', price: 400 },
    ],
  },
};

/** So nah muss man bei der Händlerin stehen (Zellen), um zu handeln. */
export const SHOP_RANGE = 2;
/** Höchstbetrag in der Geldbörse. */
export const MAX_GAMBILA = 999_999_999;

/** Betrag mit Tausenderpunkten. */
export const formatGambila = (n: number): string => n.toLocaleString('de-DE');
