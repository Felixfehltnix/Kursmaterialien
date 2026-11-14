// Erfindungen: Ideen entstehen (LLM oder Zufall), die Physik bewertet sie,
// Figuren lernen sie durch Zusehen und Zeigen, und Vergessenes verschwindet.

import {
  type InventionKind,
  type InventionView,
  MATERIALS,
  type Material,
  type MaterialMap,
  PURPOSE_EMOJI,
  type Purpose,
  Terrain,
} from '../../shared/types.js';
import { Agent, addMemory, forget, learn } from './agent.js';
import { type IdeaSpec, evaluateIdea, normalizeMaterials } from './physics.js';
import type { World } from './world.js';

export interface Invention {
  id: number;
  emoji: string;
  kind: InventionKind;
  purpose: Purpose;
  materials: MaterialMap;
  /** Physikalische Wirksamkeit 0–1 (den Figuren unbekannt, bis sie es ausprobieren) */
  strength: number;
  workTicks: number;
  inventorId: number;
  createdTick: number;
  /** Hat schon einmal funktioniert */
  proven: boolean;
}

/** Höchstzahl gleichzeitig existierender Erfindungen (Speicher, Übersicht). */
export const MAX_INVENTIONS = 60;

const KIND_DE: Record<InventionKind, string> = { structure: 'Bauwerk', tool: 'Werkzeug', food: 'Essen' };
const PURPOSE_DE: Record<Purpose, string> = {
  shelter: 'Schutz',
  warmth: 'Wärme',
  storage: 'Lager',
  fishing: 'Fischen',
  gathering: 'Sammeln',
  carrying: 'Tragen',
  community: 'Gemeinschaft',
  beauty: 'Schönheit',
  food: 'Nahrung',
  weapon: 'Kampf',
  defense: 'Verteidigung',
};
const MATERIAL_DE: Record<Material, string> = { wood: 'Holz', stone: 'Stein', fiber: 'Faser', fish: 'Fisch', berries: 'Beeren' };

export function describeInvention(inv: { kind: InventionKind; purpose: Purpose; materials: MaterialMap }): string {
  const mats = MATERIALS.filter((m) => inv.materials[m])
    .map((m) => `${inv.materials[m]} ${MATERIAL_DE[m]}`)
    .join(', ');
  return `${KIND_DE[inv.kind]} für ${PURPOSE_DE[inv.purpose]} aus ${mats}`;
}

export function inventionView(inv: Invention): InventionView {
  return { id: inv.id, emoji: inv.emoji, kind: inv.kind, purpose: inv.purpose, materials: { ...inv.materials } };
}

/** Ähnliche Ideen (gleiche Art, gleicher Zweck, gleiche Materialarten) gelten als dieselbe. */
function sameIdea(inv: Invention, spec: IdeaSpec): boolean {
  if (inv.kind !== spec.kind || inv.purpose !== spec.purpose) return false;
  return MATERIALS.every((m) => Boolean(inv.materials[m]) === Boolean(spec.materials[m]));
}

/** Nimmt eine Idee ins Register auf (oder findet eine gleichartige). */
export function registerIdea(w: World, a: Agent, raw: IdeaSpec): Invention {
  const spec: IdeaSpec = { ...raw, materials: normalizeMaterials(raw.materials) };
  for (const inv of w.inventions.values()) if (sameIdea(inv, spec)) return inv;
  if (w.inventions.size >= MAX_INVENTIONS) pruneInventions(w, true);
  const ev = evaluateIdea(spec);
  const inv: Invention = {
    id: w.nextIds.invention++,
    emoji: spec.emoji || PURPOSE_EMOJI[spec.purpose],
    kind: spec.kind,
    purpose: spec.purpose,
    materials: spec.materials,
    strength: ev.strength,
    workTicks: ev.workTicks,
    inventorId: a.id,
    createdTick: w.tick,
    proven: false,
  };
  w.addInvention(inv);
  w.log(`💡 ${a.name}: ${inv.emoji} ${describeInvention(inv)} → ${ev.strength > 0 ? `Stärke ${ev.strength.toFixed(2)}` : ev.reason}`);
  return inv;
}

/** Wendet eine Idee auf eine Figur an: sie kennt sie nun und will sie umsetzen. */
export function applyIdea(w: World, a: Agent, spec: IdeaSpec, thought: string): void {
  const inv = registerIdea(w, a, spec);
  learn(a, inv.id);
  a.project = inv.id;
  a.thought = thought || `💡${inv.emoji}`;
  w.showBubble(a, `💡${inv.emoji}`);
  addMemory(a, `💡${inv.emoji}`, `Hatte eine Idee: ${describeInvention(inv)}.`);
  a.needs.meaning = Math.min(1, a.needs.meaning + 0.1);
  a.needs.boredom = Math.max(0, a.needs.boredom - 0.3);
}

/** Das Ausprobieren zeigt: es funktioniert nicht. Die Figur verwirft die Idee. */
export function failInvention(w: World, a: Agent, inv: Invention): void {
  forget(a, inv.id);
  w.showBubble(a, `${inv.emoji}❌`);
  addMemory(a, `${inv.emoji}❌`, `Versuchte ${describeInvention(inv)} – es funktionierte nicht.`);
  a.needs.meaning = Math.max(0, a.needs.meaning - 0.05);
  w.log(`❌ ${a.name}: ${inv.emoji} ${describeInvention(inv)} funktioniert nicht`);
}

/** Erfolg: die Erfindung hat sich bewährt. */
export function proveInvention(w: World, a: Agent, inv: Invention): void {
  if (!inv.proven) {
    inv.proven = true;
    w.log(`✅ ${a.name}: ${inv.emoji} ${describeInvention(inv)} funktioniert`);
  }
  w.showBubble(a, `${inv.emoji}✨`);
}

/** Figuren in der Nähe sehen zu und lernen die Erfindung vielleicht. */
export function observe(w: World, actor: Agent, inv: Invention, radius = 5, chance = 0.35): void {
  for (const o of w.agents.values()) {
    if (o.id === actor.id || o.knows.includes(inv.id)) continue;
    if (Math.max(Math.abs(o.x - actor.x), Math.abs(o.y - actor.y)) > radius) continue;
    if (w.rng.chance(chance * (0.5 + o.personality.curiosity))) {
      learn(o, inv.id);
      w.showBubble(o, `👀${inv.emoji}`);
      addMemory(o, `👀${inv.emoji}`, `Sah ${actor.name} ${describeInvention(inv)} machen.`);
    }
  }
}

/** Entfernt Erfindungen, die niemand mehr kennt und die nirgends stehen. */
export function pruneInventions(w: World, aggressive = false): void {
  const known = new Set<number>();
  for (const a of w.agents.values()) for (const k of a.knows) known.add(k);
  const used = new Set<number>();
  for (const b of w.buildings.values()) used.add(b.inventionId);
  for (const inv of [...w.inventions.values()]) {
    if (known.has(inv.id) || used.has(inv.id)) continue;
    w.removeInvention(inv);
  }
  if (aggressive && w.inventions.size >= MAX_INVENTIONS) {
    // Notfalls die am wenigsten verbreitete, nicht bewährte Erfindung vergessen lassen
    const counts = new Map<number, number>();
    for (const a of w.agents.values()) for (const k of a.knows) counts.set(k, (counts.get(k) ?? 0) + 1);
    const victim = [...w.inventions.values()]
      .filter((i) => !i.proven && !used.has(i.id))
      .sort((x, y) => (counts.get(x.id) ?? 0) - (counts.get(y.id) ?? 0))[0];
    if (victim) {
      for (const a of w.agents.values()) forget(a, victim.id);
      w.removeInvention(victim);
    }
  }
}

// ---------------------------------------------------------------------------
// Ideen erzeugen
// ---------------------------------------------------------------------------

const KINDS_FOR: Record<Purpose, InventionKind[]> = {
  shelter: ['structure', 'tool'],
  warmth: ['structure', 'tool'],
  storage: ['structure'],
  fishing: ['structure', 'tool'],
  gathering: ['tool'],
  carrying: ['tool'],
  community: ['structure'],
  beauty: ['structure', 'tool'],
  food: ['food', 'structure'],
  weapon: ['tool'],
  defense: ['structure', 'tool'],
};

/** Wie bedroht fühlt sich die Figur? 0–1 (aus negativen Beziehungen) */
export function fear(a: Agent): number {
  let worst = 0;
  for (const v of Object.values(a.relations)) if (v < worst) worst = v;
  return Math.min(1, -worst);
}

/** Welcher Zweck liegt der Figur gerade nahe? (für Zufallsideen) */
export function pressingPurpose(w: World, a: Agent): Purpose {
  const n = a.needs;
  const options: [Purpose, number][] = [
    ['shelter', a.homeId === null ? 0.8 + (w.isNight ? 0.4 : 0) : 0.1],
    ['warmth', w.isNight ? 0.6 : 0.2],
    ['fishing', n.hunger * 0.9],
    ['food', n.hunger * 0.7],
    ['gathering', a.personality.diligence * 0.5],
    ['carrying', a.personality.diligence * 0.3],
    ['community', n.loneliness * 0.6],
    ['beauty', (1 - n.meaning) * 0.6],
    ['storage', 0.15],
    // Wer Feinde hat, denkt an Waffen und Schutz
    ['weapon', fear(a) * (0.4 + a.personality.temper * 0.6)],
    ['defense', fear(a) * (1 - a.personality.temper * 0.5)],
  ];
  let total = 0;
  for (const [, s] of options) total += s;
  let r = w.rng.next() * total;
  for (const [p, s] of options) {
    r -= s;
    if (r <= 0) return p;
  }
  return 'shelter';
}

/**
 * Regelbasierte Zufallsidee (Ersatz, wenn das LLM nicht antwortet).
 * Bewusst unvollkommen: Die Physik entscheidet, ob daraus etwas wird.
 */
export function randomIdea(w: World, a: Agent): IdeaSpec {
  const rng = w.rng;
  const purpose = pressingPurpose(w, a);
  const kind = rng.pick(KINDS_FOR[purpose]);
  const pool: Material[] = kind === 'food' ? ['fish', 'berries', 'fiber'] : ['wood', 'stone', 'fiber', 'berries'];
  const count = rng.int(1, 3);
  const materials: MaterialMap = {};
  for (let i = 0; i < count; i++) {
    const m = rng.pick(pool);
    const max = kind === 'structure' ? 10 : 4;
    materials[m] = (materials[m] ?? 0) + rng.int(1, max);
  }
  return { emoji: PURPOSE_EMOJI[purpose], kind, purpose, materials };
}

/** Beschreibung der Umgebung und des Wissens für das LLM. */
export function ideaSituation(w: World, a: Agent): string {
  const around = new Set<string>();
  for (let dy = -8; dy <= 8; dy += 2) {
    for (let dx = -8; dx <= 8; dx += 2) {
      const x = a.x + dx;
      const y = a.y + dy;
      if (!w.map.inBounds(x, y)) continue;
      const t = w.map.terrainAt(x, y);
      if (t === Terrain.Forest) around.add('Bäume');
      if (t === Terrain.Water) around.add('Wasser mit Fischen');
      if (t === Terrain.Rock) around.add('Felsen');
      if (t === Terrain.Grass) around.add('Gras');
    }
  }
  const known = a.knows
    .map((id) => w.inventions.get(id))
    .filter((i): i is Invention => i !== undefined)
    .map((i) => `${i.emoji} ${describeInvention(i)}`);
  const parts = [
    `In der Nähe: ${[...around].join(', ') || 'nichts Besonderes'}.`,
    w.isNight ? 'Es ist Nacht und kühl.' : 'Es ist Tag.',
    a.homeId === null ? 'Die Figur hat keinen Unterschlupf.' : 'Die Figur hat einen Unterschlupf.',
    known.length ? `Sie kennt schon: ${known.slice(0, 5).join('; ')}.` : 'Sie kennt noch keine Erfindungen.',
  ];
  return parts.join(' ');
}

export function requestIdea(w: World, a: Agent): void {
  w.requestThought(
    'idea',
    a,
    ideaSituation(w, a),
    [],
    { choice: null, thought: '💡', idea: randomIdea(w, a), traits: null },
    { priority: 2 },
  );
}

// ---------------------------------------------------------------------------
// Wirkungen (für die Regeln des Alltags)
// ---------------------------------------------------------------------------

/** Stärkstes getragenes Werkzeug für einen Zweck (0 = keins). */
export function toolStrength(w: World, a: Agent, purpose: Purpose): number {
  let best = 0;
  for (const [id, count] of Object.entries(a.items)) {
    if (count <= 0) continue;
    const inv = w.inventions.get(Number(id));
    if (inv && inv.kind === 'tool' && inv.purpose === purpose) best = Math.max(best, inv.strength);
  }
  return best;
}

/** Stärkstes fertiges Bauwerk eines Zwecks im Umkreis (0 = keins). */
export function structureNear(w: World, x: number, y: number, purpose: Purpose, radius: number): number {
  let best = 0;
  for (const b of w.buildings.values()) {
    if (b.progress < 1) continue;
    if (Math.max(Math.abs(b.x - x), Math.abs(b.y - y)) > radius) continue;
    const inv = w.inventions.get(b.inventionId);
    if (inv && inv.purpose === purpose && inv.kind === 'structure') best = Math.max(best, inv.strength);
  }
  return best;
}

export function inventionOf(w: World, id: number | null | undefined): Invention | undefined {
  return id == null ? undefined : w.inventions.get(id);
}
