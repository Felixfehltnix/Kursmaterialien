// Physik der Welt: Was lässt sich aus welchem Material körperlich machen?
//
// Ideen (vom LLM oder zufällig) sind frei: Art, Zweck und Materialien.
// Diese Regeln entscheiden nur, ob das Ergebnis physikalisch funktioniert
// und wie gut. Es gibt keine Liste vorgegebener Bauwerke.

import type { InventionKind, Material, MaterialMap, Purpose } from '../../shared/types.js';
import { MATERIALS } from '../../shared/types.js';

export interface MaterialProps {
  /** Tragfähigkeit/Stabilität */
  sturdy: number;
  /** Brennbarkeit */
  burnable: number;
  /** Bindekraft (zum Flechten, Binden, Knoten) */
  binding: number;
  /** Nährwert (Senkung des Hungers pro Einheit) */
  nutrition: number;
  /** Schwimmfähigkeit */
  buoyant: number;
  /** Haltbarkeit */
  durable: number;
  /** Lässt sich zu einer Schneide formen */
  sharp: number;
  /** Gewicht pro Einheit */
  weight: number;
}

export const MATERIAL_PROPS: Record<Material, MaterialProps> = {
  wood: { sturdy: 0.6, burnable: 1, binding: 0.1, nutrition: 0, buoyant: 1, durable: 0.5, sharp: 0.1, weight: 1 },
  stone: { sturdy: 1, burnable: 0, binding: 0, nutrition: 0, buoyant: 0, durable: 1, sharp: 1, weight: 2 },
  fiber: { sturdy: 0.15, burnable: 0.6, binding: 1, nutrition: 0, buoyant: 0.4, durable: 0.2, sharp: 0, weight: 0.3 },
  fish: { sturdy: 0, burnable: 0, binding: 0, nutrition: 0.45, buoyant: 0, durable: 0, sharp: 0, weight: 0.5 },
  berries: { sturdy: 0, burnable: 0, binding: 0, nutrition: 0.22, buoyant: 0, durable: 0, sharp: 0, weight: 0.1 },
};

/** Welche Zwecke für welche Art körperlich überhaupt Sinn ergeben. */
const ALLOWED: Record<InventionKind, readonly Purpose[]> = {
  structure: ['shelter', 'warmth', 'storage', 'fishing', 'community', 'beauty', 'food', 'defense'],
  tool: ['gathering', 'fishing', 'carrying', 'shelter', 'beauty', 'warmth', 'weapon', 'defense'],
  food: ['food'],
};

export interface IdeaSpec {
  emoji: string;
  kind: InventionKind;
  purpose: Purpose;
  materials: MaterialMap;
}

export interface Evaluation {
  /** 0 = funktioniert nicht, 1 = hervorragend */
  strength: number;
  /** Arbeitsaufwand in Ticks */
  workTicks: number;
  /** Anzahl Einheiten insgesamt */
  units: number;
  /** Kurzer Grund (für Logs und Tests) */
  reason: string;
}

export const MAX_UNITS_PER_MATERIAL = 30;
/** Werkzeuge müssen tragbar sein. */
export const MAX_TOOL_WEIGHT = 8;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Bringt Materialangaben in gültige Form (ganze Zahlen 1–30, bekannte Materialien). */
export function normalizeMaterials(m: MaterialMap): MaterialMap {
  const out: MaterialMap = {};
  for (const k of MATERIALS) {
    const v = m[k];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const n = Math.round(v);
    if (n >= 1) out[k] = Math.min(MAX_UNITS_PER_MATERIAL, n);
  }
  return out;
}

/** Summe einer Eigenschaft über alle Materialien. */
export function sumProp(m: MaterialMap, prop: keyof MaterialProps): number {
  let s = 0;
  for (const k of MATERIALS) s += (m[k] ?? 0) * MATERIAL_PROPS[k][prop];
  return s;
}

export function unitCount(m: MaterialMap): number {
  let s = 0;
  for (const k of MATERIALS) s += m[k] ?? 0;
  return s;
}

/**
 * Bewertet eine Idee nach den physikalischen Regeln.
 * Die Figur kennt das Ergebnis nicht – sie findet es beim Ausprobieren heraus.
 */
export function evaluateIdea(spec: IdeaSpec): Evaluation {
  const m = normalizeMaterials(spec.materials);
  const units = unitCount(m);
  const fail = (reason: string): Evaluation => ({ strength: 0, workTicks: 10 + units * 2, units, reason });

  if (units === 0) return fail('keine Materialien');
  if (!ALLOWED[spec.kind].includes(spec.purpose)) return fail('Zweck passt nicht zur Art');

  const sturdy = sumProp(m, 'sturdy');
  const burnable = sumProp(m, 'burnable');
  const binding = sumProp(m, 'binding');
  const nutrition = sumProp(m, 'nutrition');
  const buoyant = sumProp(m, 'buoyant');
  const durable = sumProp(m, 'durable');
  const sharp = sumProp(m, 'sharp');
  const weight = sumProp(m, 'weight');

  if (spec.kind === 'structure') {
    if (units < 3) return fail('zu wenig Material für ein Bauwerk');
    const workTicks = 20 + Math.round(units * 5);
    let strength = 0;
    let reason = 'ok';
    switch (spec.purpose) {
      case 'shelter':
        // Wände brauchen Stabilität, ein Dach hält mit Bindung besser.
        if (sturdy < 3) reason = 'zu instabil';
        else strength = clamp01((sturdy + binding * 0.5) / 12);
        break;
      case 'warmth':
        if (burnable < 2) reason = 'brennt nicht';
        else strength = clamp01(burnable / 6 + (m.stone ?? 0) * 0.03);
        break;
      case 'storage':
        if (sturdy < 4) reason = 'hält nichts zusammen';
        else strength = clamp01((sturdy + binding * 0.3) / 15);
        break;
      case 'fishing':
        if (buoyant < 3 || sturdy < 2) reason = 'trägt nicht auf dem Wasser';
        else strength = clamp01((buoyant + sturdy * 0.3) / 10);
        break;
      case 'community':
        if (units < 4) reason = 'zu klein';
        else strength = clamp01(units / 12);
        break;
      case 'beauty':
        if (durable < 2) reason = 'vergeht sofort';
        else strength = clamp01(durable / 15);
        break;
      case 'food':
        // Ein Beet: Beeren als Saat, Fasern als Schutz
        if ((m.berries ?? 0) < 2) reason = 'keine Saat';
        else strength = clamp01((m.berries ?? 0) / 6 + binding * 0.03);
        break;
      case 'defense':
        // Palisade oder Mauer: viel Stabiles
        if (sturdy < 6) reason = 'hält niemanden auf';
        else strength = clamp01(sturdy / 20 + binding * 0.02);
        break;
      default:
        reason = 'unbekannt';
    }
    return { strength, workTicks, units, reason };
  }

  if (spec.kind === 'tool') {
    if (weight > MAX_TOOL_WEIGHT) return fail('zu schwer zum Tragen');
    const workTicks = 12 + Math.round(units * 3);
    let strength = 0;
    let reason = 'ok';
    switch (spec.purpose) {
      case 'gathering':
        // Schneide plus Griff oder Bindung
        if (sharp < 1 || (m.wood ?? 0) + binding < 1) reason = 'keine Schneide oder kein Griff';
        else strength = clamp01(0.35 + Math.min(sharp, 2) * 0.15 + Math.min(binding + (m.wood ?? 0), 3) * 0.08);
        break;
      case 'fishing':
        // Netz aus Fasern oder Speer aus Holz und Stein
        if (binding >= 2) strength = clamp01(0.3 + binding * 0.1);
        else if ((m.wood ?? 0) >= 1 && sharp >= 1) strength = clamp01(0.3 + sharp * 0.1);
        else reason = 'fängt nichts';
        break;
      case 'carrying':
        if (binding < 2) reason = 'hält nicht zusammen';
        else strength = clamp01(binding / 5);
        break;
      case 'shelter':
        // Kleidung
        if (binding < 2) reason = 'wärmt nicht';
        else strength = clamp01(binding / 5);
        break;
      case 'beauty':
        if (durable + (m.berries ?? 0) * 0.3 < 0.5) reason = 'nichts zu sehen';
        else strength = clamp01(0.3 + durable / 6);
        break;
      case 'warmth':
        // Fackel
        if (burnable < 1 || binding < 0.5) reason = 'hält keine Flamme';
        else strength = 0.4;
        break;
      case 'weapon':
        // Spitze oder Schneide, dazu ein Griff
        if (sharp < 1 || (m.wood ?? 0) + binding < 1) reason = 'stumpf oder ohne Griff';
        else strength = clamp01(0.3 + Math.min(sharp, 3) * 0.15 + Math.min(m.wood ?? 0, 2) * 0.08);
        break;
      case 'defense':
        // Schild oder Rüstung: stabil und gebunden, aber tragbar
        if (sturdy < 1.5 || binding < 1) reason = 'schützt nicht';
        else strength = clamp01((sturdy + binding * 0.5) / 6);
        break;
      default:
        reason = 'unbekannt';
    }
    return { strength, workTicks, units, reason };
  }

  // Essen
  if (nutrition < 0.2) return fail('nicht essbar');
  const inedible = units - (m.fish ?? 0) - (m.berries ?? 0);
  if (inedible > (m.fish ?? 0) + (m.berries ?? 0)) return fail('mehr Ungenießbares als Essbares');
  const variety = (m.fish ? 1 : 0) + (m.berries ? 1 : 0);
  // strength = Senkung des Hungers durch eine Portion (0–1)
  const strength = clamp01(nutrition * (variety === 2 ? 1.3 : 1.1));
  return { strength, workTicks: 4 + units * 2, units, reason: 'ok' };
}

/** Wie viel Hunger eine Portion Essen nach Zubereitung senkt (mit Feuer gekocht mehr). */
export function foodValue(strength: number, cooked: boolean): number {
  return Math.min(1, strength * (cooked ? 1.35 : 1));
}
