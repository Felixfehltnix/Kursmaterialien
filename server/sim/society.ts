// Gesellschaft: Projekte und Bauwerke, Siedlungen, Gespräche (Sprache und
// Weitergabe von Wissen), Absichten, Liebe, Geburt, Tod und Verfall.

import {
  ACTION_EMOJI,
  type ActionKind,
  type Material,
  MATERIAL_EMOJI,
  MATERIALS,
  type Personality,
  Terrain,
} from '../../shared/types.js';
import {
  Agent,
  addMemory,
  areRelated,
  constrainChildTraits,
  inheritPersonality,
  learn,
  personalityHue,
  randomPersonality,
  rawFood,
} from './agent.js';
import {
  ENEMY,
  adjustRelation,
  applyReaction,
  chooseNewStart,
  groupFeeling,
  relation,
  startRaid,
  updateRaids,
  worstToward,
  wrong,
} from './conflict.js';
import {
  ADULT_AGE,
  DAY_TICKS,
  MAX_AGE,
  MAX_PARENT_AGE,
  MAX_POPULATION,
  MIN_PARENT_AGE,
  OLD_AGE,
  PARTNER_THRESHOLD,
  SETTLEMENT_MIN_BUILDINGS,
  SETTLEMENT_RADIUS,
  YEAR_DAYS,
  YEAR_TICKS,
} from './config.js';
import {
  type Invention,
  applyIdea,
  describeInvention,
  inventionOf,
  observe,
  proveInvention,
  pruneInventions,
  requestIdea,
  structureNear,
  toolStrength,
} from './inventions.js';
import {
  bestWord,
  conceptEmoji,
  inheritLexicon,
  inheritPhonology,
  makeName,
  makeWord,
  pruneLexicon,
  randomPhonology,
  speak,
} from './language.js';
import { BELIEVER, inheritFaith, randomFaith, recordWish, shareBelief } from './faith.js';
import type { ThoughtPersona, ThoughtResult } from './thoughts.js';
import type { Building, Settlement, World } from './world.js';

const dist = (ax: number, ay: number, bx: number, by: number): number => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Tragegrenzen je Material (ohne Tragewerkzeug) */
export const CARRY: Record<Material, number> = { wood: 20, stone: 20, fiber: 20, fish: 6, berries: 8 };

export function carryLimit(w: World, a: Agent, m: Material): number {
  return Math.round(CARRY[m] * (1 + toolStrength(w, a, 'carrying')));
}

// ---------------------------------------------------------------------------
// Zuhause und Siedlungen
// ---------------------------------------------------------------------------

export function isShelter(w: World, b: Building | undefined): boolean {
  if (!b || b.progress < 1) return false;
  const inv = w.inventions.get(b.inventionId);
  return inv !== undefined && inv.kind === 'structure' && inv.purpose === 'shelter' && inv.strength > 0;
}

export function homeOf(w: World, a: Agent): Building | undefined {
  return a.homeId !== null ? w.buildings.get(a.homeId) : undefined;
}

/** Braucht die Figur ein eigenes Zuhause (keins, oder erwachsen und noch bei den Eltern)? */
export function needsOwnHome(w: World, a: Agent): boolean {
  if (w.isChild(a)) return false;
  if (a.pioneerSite) return true;
  const partner = a.partnerId !== null ? w.agents.get(a.partnerId) : undefined;
  const owns = (h: Building | undefined): boolean =>
    h !== undefined && (h.ownerId === a.id || (partner !== undefined && h.ownerId === partner.id));
  const mine = homeOf(w, a);
  const theirs = partner ? homeOf(w, partner) : undefined;
  if (owns(mine) || owns(theirs)) return false;
  if (!mine && !theirs) return true;
  return partner !== undefined || w.ageYears(a) >= ADULT_AGE + 6;
}

export function settlementOf(w: World, a: Agent): Settlement | null {
  const home = homeOf(w, a);
  if (home?.settlementId != null) {
    const s = w.settlements.get(home.settlementId);
    if (s) return s;
  }
  let best: Settlement | null = null;
  let bestD = SETTLEMENT_RADIUS + 4;
  for (const s of w.settlements.values()) {
    const d = dist(a.x, a.y, s.x, s.y);
    if (d <= bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

/** Gemeinsamer Vorrat ist nur mit einem funktionierenden Lager in der Siedlung nutzbar. */
export function accessibleStock(w: World, a: Agent): Settlement | null {
  const s = settlementOf(w, a);
  if (!s) return null;
  if (structureNear(w, s.x, s.y, 'storage', SETTLEMENT_RADIUS * 1.5) <= 0) return null;
  return dist(a.x, a.y, s.x, s.y) <= SETTLEMENT_RADIUS + 2 ? s : null;
}

/** Ankerpunkt für neue Bauwerke einer Figur. */
export function buildAnchor(w: World, a: Agent): [number, number] {
  if (a.pioneerSite) return a.pioneerSite;
  const s = settlementOf(w, a);
  if (s) return [s.x, s.y];
  const home = homeOf(w, a);
  if (home) return [home.x, home.y];
  // Ohne Zuhause: in der Nähe anderer Bauwerke bleiben
  let best: Building | null = null;
  let bestD = 25;
  for (const b of w.buildings.values()) {
    const d = dist(a.x, a.y, b.x, b.y);
    if (d < bestD) {
      best = b;
      bestD = d;
    }
  }
  return best ? [best.x, best.y] : [a.x, a.y];
}

/** Sucht spiralförmig einen freien Bauplatz. Bauwerke zum Fischen gehören ans Ufer. */
export function findBuildSite(w: World, a: Agent, inv: Invention): [number, number] | null {
  const [ax, ay] = buildAnchor(w, a);
  const shore = inv.purpose === 'fishing';
  const spacing = inv.purpose === 'beauty' ? 2 : 1;
  for (let r = 1; r <= (shore ? 20 : 14); r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = ax + dx;
        const y = ay + dy;
        if (!w.map.passable(x, y)) continue;
        const t = w.map.terrainAt(x, y);
        if (t === Terrain.Rock) continue;
        if (shore ? !w.map.isShore(x, y) : t === Terrain.Forest && w.map.resourceAt(x, y) > 0) continue;
        if (!areaFree(w, x, y, spacing)) continue;
        return [x, y];
      }
    }
  }
  return null;
}

function areaFree(w: World, x: number, y: number, spacing: number): boolean {
  for (let dy = -spacing; dy <= spacing; dy++) {
    for (let dx = -spacing; dx <= spacing; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (w.map.inBounds(nx, ny) && w.buildingAt.has(w.map.idx(nx, ny))) return false;
    }
  }
  return true;
}

export function joinNearbySettlement(w: World, b: Building): boolean {
  if (b.settlementId !== null) return true;
  for (const s of w.settlements.values()) {
    if (dist(b.x, b.y, s.x, s.y) <= SETTLEMENT_RADIUS * 1.5) {
      b.settlementId = s.id;
      w.markBuildingDirty(b);
      return true;
    }
  }
  return false;
}

/** Mehrere fertige Bauwerke nah beieinander bilden eine Siedlung. */
export function assignSettlement(w: World, b: Building, founder: Agent | null): void {
  if (joinNearbySettlement(w, b)) return;
  const cluster: Building[] = [];
  for (const o of w.buildings.values()) {
    if (o.settlementId === null && o.progress >= 1 && dist(b.x, b.y, o.x, o.y) <= SETTLEMENT_RADIUS) cluster.push(o);
  }
  if (cluster.length < SETTLEMENT_MIN_BUILDINGS) return;
  const cx = Math.round(cluster.reduce((s, o) => s + o.x, 0) / cluster.length);
  const cy = Math.round(cluster.reduce((s, o) => s + o.y, 0) / cluster.length);
  // Der Name ist das Wort der Gründerfigur für "Zuhause"
  let name = founder ? bestWord(founder.lexicon, 'home') : null;
  if (!name) {
    name = makeWord(w.rng, founder?.phonology ?? randomPhonology(w.rng), 2);
    if (founder) (founder.lexicon.home ??= []).push({ w: name, s: 0.5 });
  }
  // Gibt es den Namen schon, wird er durch eine Silbe unterschieden
  const taken = (n: string): boolean => [...w.settlements.values()].some((o) => o.name.toLowerCase() === n.toLowerCase());
  for (let i = 0; i < 5 && taken(name); i++) name += makeWord(w.rng, founder?.phonology ?? randomPhonology(w.rng), 1);
  const s = w.addSettlement(name.charAt(0).toUpperCase() + name.slice(1), cx, cy, founder ? personalityHue(founder.personality) : w.rng.int(0, 359));
  for (const o of cluster) {
    o.settlementId = s.id;
    w.markBuildingDirty(o);
  }
  w.log(`🏘️ Siedlung ${s.name} entsteht`);
}

/** Überschuss in den Vorrat der Siedlung legen. */
export function depositSurplus(w: World, a: Agent): void {
  const s = accessibleStock(w, a);
  if (!s) return;
  const project = inventionOf(w, a.project);
  for (const m of MATERIALS) {
    const keep = Math.max(project?.materials[m] ?? 0, m === 'fish' || m === 'berries' ? 3 : 4);
    if (a.inventory[m] > keep) {
      s.stock[m] += a.inventory[m] - keep;
      a.inventory[m] = keep;
    }
  }
}

// ---------------------------------------------------------------------------
// Projekte (was die Figur aus ihrem Wissen machen will)
// ---------------------------------------------------------------------------

/** Wie dringend will die Figur eine bekannte Erfindung umsetzen? */
export function projectScore(w: World, a: Agent, inv: Invention): number {
  const n = a.needs;
  const owned = (a.items[inv.id] ?? 0) > 0;
  const [ax, ay] = buildAnchor(w, a);
  const s = settlementOf(w, a);
  if (inv.kind === 'tool') {
    if (owned) return 0;
    const base: Record<string, number> = {
      gathering: 0.4 + a.personality.diligence * 0.4,
      fishing: 0.3 + n.hunger * 0.6,
      carrying: 0.3 + a.personality.diligence * 0.3,
      shelter: w.isNight ? 0.5 : 0.3,
      beauty: (1 - n.meaning) * 0.6,
      warmth: 0.2,
    };
    return base[inv.purpose] ?? 0.1;
  }
  if (inv.kind === 'food') {
    return rawFood(a.inventory) >= 2 ? 0.25 + n.hunger * 0.4 : 0.05;
  }
  // Bauwerke: nur wenn so etwas in der Nähe fehlt
  const near = (radius: number): boolean => structureNear(w, ax, ay, inv.purpose, radius) > 0;
  switch (inv.purpose) {
    case 'shelter':
      return needsOwnHome(w, a) ? 1 : 0;
    case 'warmth':
      return near(10) ? 0 : 0.6;
    case 'storage':
      return s && !near(SETTLEMENT_RADIUS * 1.5) ? 0.5 : 0;
    case 'fishing':
      return near(14) ? 0 : 0.35 + n.hunger * 0.3;
    case 'community':
      return s && !near(SETTLEMENT_RADIUS) ? 0.35 + a.personality.sociability * 0.3 : 0;
    case 'beauty':
      return s && !near(SETTLEMENT_RADIUS) ? (1 - n.meaning) * 0.8 : 0;
    case 'food':
      return near(10) ? 0 : 0.3 + n.hunger * 0.3;
    default:
      return 0;
  }
}

/** Wählt (falls nötig) ein Projekt aus den bekannten Erfindungen. */
export function updateProject(w: World, a: Agent): void {
  if (w.isChild(a)) {
    a.project = null;
    return;
  }
  const current = inventionOf(w, a.project);
  if (current && a.knows.includes(current.id) && projectScore(w, a, current) > 0) return;
  let best: Invention | null = null;
  let bestScore = 0.15;
  for (const id of a.knows) {
    const inv = w.inventions.get(id);
    if (!inv) continue;
    const s = projectScore(w, a, inv) + w.rng.next() * 0.1;
    if (s > bestScore) {
      best = inv;
      bestScore = s;
    }
  }
  a.project = best?.id ?? null;
}

/** Fehlende Materialien für eine Erfindung (unter Berücksichtigung des Lagers). */
export function missingFor(w: World, a: Agent, inv: Invention): Partial<Record<Material, number>> {
  const stock = accessibleStock(w, a)?.stock;
  const out: Partial<Record<Material, number>> = {};
  for (const m of MATERIALS) {
    const need = inv.materials[m] ?? 0;
    const have = a.inventory[m] + (stock?.[m] ?? 0);
    if (need > have) out[m] = need - have;
  }
  return out;
}

export function canAfford(w: World, a: Agent, inv: Invention): boolean {
  return Object.keys(missingFor(w, a, inv)).length === 0;
}

export function payCost(w: World, a: Agent, inv: Invention): void {
  const s = accessibleStock(w, a);
  for (const m of MATERIALS) {
    let need = inv.materials[m] ?? 0;
    const own = Math.min(need, a.inventory[m]);
    a.inventory[m] -= own;
    need -= own;
    if (need > 0 && s) s.stock[m] = Math.max(0, s.stock[m] - need);
  }
}

/** Unfertige Baustelle in der Nähe, an der die Figur mitbauen kann. */
export function unfinishedSite(w: World, a: Agent): Building | null {
  const s = settlementOf(w, a);
  let best: Building | null = null;
  let bestD = 20;
  for (const b of w.buildings.values()) {
    if (b.progress >= 1) continue;
    const mine = b.ownerId === a.id || (a.partnerId !== null && b.ownerId === a.partnerId);
    const ours = s !== null && b.settlementId === s.id && a.knows.includes(b.inventionId);
    if (!mine && !ours) continue;
    const d = dist(a.x, a.y, b.x, b.y);
    if (d < bestD) {
      best = b;
      bestD = d;
    }
  }
  return best;
}

/** Arbeit an einer Baustelle. Gibt true zurück, wenn sie abgeschlossen ist (fertig oder eingestürzt). */
export function workOnBuilding(w: World, a: Agent, b: Building): boolean {
  const inv = w.inventions.get(b.inventionId);
  if (!inv) return true;
  if (b.progress >= 1) return true;
  b.progress = Math.min(1, b.progress + (1 + a.personality.diligence * 0.5) / inv.workTicks);
  w.markBuildingDirty(b);
  if (b.progress < 1) return false;
  completeBuilding(w, b, inv, a);
  return true;
}

function completeBuilding(w: World, b: Building, inv: Invention, builder: Agent): void {
  if (inv.strength <= 0) {
    // Die Physik sagt nein: Das Bauwerk fällt in sich zusammen.
    w.removeBuilding(b);
    for (const o of w.agents.values()) {
      if (o.knows.includes(inv.id) && dist(o.x, o.y, builder.x, builder.y) <= 5) {
        o.knows = o.knows.filter((k) => k !== inv.id);
        if (o.project === inv.id) o.project = null;
      }
    }
    w.showBubble(builder, `${inv.emoji}💥`);
    addMemory(builder, `${inv.emoji}💥`, `${describeInvention(inv)} stürzte ein.`);
    builder.needs.meaning = Math.max(0, builder.needs.meaning - 0.05);
    w.log(`💥 ${builder.name}: ${inv.emoji} ${describeInvention(inv)} stürzt ein`);
    return;
  }
  proveInvention(w, builder, inv);
  observe(w, builder, inv);
  builder.needs.meaning = Math.min(1, builder.needs.meaning + 0.2);
  addMemory(builder, `${inv.emoji}✅`, `Baute ${describeInvention(inv)}.`);
  if (builder.project === inv.id) builder.project = null;
  if (inv.purpose === 'shelter') {
    const owner = b.ownerId !== null ? w.agents.get(b.ownerId) : undefined;
    const resident = owner ?? builder;
    if (needsOwnHome(w, resident)) moveIn(w, resident, b);
  }
  assignSettlement(w, b, builder);
}

function moveIn(w: World, a: Agent, home: Building): void {
  a.homeId = home.id;
  a.pioneerSite = null;
  const partner = a.partnerId !== null ? w.agents.get(a.partnerId) : undefined;
  if (partner) {
    partner.homeId = home.id;
    partner.pioneerSite = null;
  }
  for (const cid of a.children) {
    const c = w.agents.get(cid);
    if (c && w.isChild(c)) c.homeId = home.id;
  }
}

// ---------------------------------------------------------------------------
// Gespräche: Sprache und Weitergabe von Wissen
// ---------------------------------------------------------------------------

/** Worüber will die Figur gerade "reden"? */
function topics(w: World, a: Agent, o: Agent): string[] {
  const opts: [string, number][] = [
    ['food', a.needs.hunger],
    [a.inventory.fish > 0 ? 'fish' : 'berries', a.needs.hunger * 0.5],
    ['sleep', (1 - a.needs.energy) * 0.6],
    ['night', w.isNight ? 0.4 : 0],
    ['sun', w.isNight ? 0 : 0.15],
    ['love', o.id === a.partnerId ? 0.8 : (a.relations[o.id] ?? 0) > 0.5 ? 0.3 : 0],
    ['friend', 0.3],
    ['good', a.needs.meaning * 0.3],
    ['bad', (1 - a.needs.meaning) * 0.3],
    ['child', a.children.includes(o.id) || o.children.includes(a.id) ? 0.5 : 0],
    ['home', a.homeId !== null ? 0.25 : 0],
    ['come', 0.15],
    ['far', a.lastAction === 'explore' ? 0.4 : 0],
    ['water', 0.05],
  ];
  if (a.lastMaterial) opts.push([a.lastMaterial, 0.3]);
  if (a.project !== null) opts.push([`inv:${a.project}`, 0.7]);
  for (const id of a.knows) if (!o.knows.includes(id)) opts.push([`inv:${id}`, 0.4]);
  const out: string[] = [];
  for (let k = 0; k < 2; k++) {
    const live = opts.filter(([, s]) => s > 0);
    if (!live.length) break;
    let total = 0;
    for (const [, s] of live) total += s;
    let r = w.rng.next() * total;
    let pick = live[live.length - 1];
    for (const o2 of live) {
      r -= o2[1];
      if (r <= 0) {
        pick = o2;
        break;
      }
    }
    out.push(pick[0]);
    pick[1] = 0;
    if (w.rng.chance(0.5)) break;
  }
  return out;
}

/** Ein Wortwechsel während eines Gesprächs. */
export function converse(w: World, a: Agent, o: Agent): void {
  const concepts = topics(w, a, o);
  if (!concepts.length) return;
  const emojiOf = (c: string): string => conceptEmoji(c, (id) => w.inventions.get(id)?.emoji);
  const res = speak(w.rng, a, o, concepts, emojiOf);
  w.showSay(a, res.text);
  // Glaube ist nur ab und zu Thema
  if (w.rng.chance(0.06)) shareBelief(a, o);
  // Wissen weitergeben: Zeigen klappt ein bisschen, gemeinsame Wörter helfen sehr.
  for (const c of concepts) {
    if (!c.startsWith('inv:')) continue;
    const id = Number(c.slice(4));
    const inv = w.inventions.get(id);
    if (!inv || !a.knows.includes(id) || o.knows.includes(id)) continue;
    const chance = 0.06 + (res.understood ? 0.3 : 0) + o.personality.curiosity * 0.05;
    if (w.rng.chance(chance)) {
      learn(o, id);
      w.showBubble(o, `💡${inv.emoji}`);
      addMemory(o, `🗣️${inv.emoji}`, `Lernte von ${a.name}: ${describeInvention(inv)}.`);
    }
  }
}

// ---------------------------------------------------------------------------
// Beziehungen
// ---------------------------------------------------------------------------

export function compatibility(a: Agent, b: Agent): number {
  const pa = a.personality;
  const pb = b.personality;
  const diff =
    Math.abs(pa.sociability - pb.sociability) * 0.35 +
    Math.abs(pa.melancholy - pb.melancholy) * 0.3 +
    Math.abs(pa.curiosity - pb.curiosity) * 0.2 +
    Math.abs(pa.diligence - pb.diligence) * 0.15;
  return Math.max(0.3, 1 - diff);
}

/** Gemeinsame Zeit erhöht die Zuneigung (pro Gesprächstick). Feuer und Treffpunkte helfen. */
export function growAffection(w: World, a: Agent, b: Agent): void {
  const fire = structureNear(w, a.x, a.y, 'warmth', 3);
  const circle = structureNear(w, a.x, a.y, 'community', 4);
  const gain = 0.012 * compatibility(a, b) * (1 + fire * 0.4 + circle * 0.6);
  a.relations[b.id] = Math.min(1, (a.relations[b.id] ?? 0) + gain);
}

export function considerLove(w: World, a: Agent, b: Agent): void {
  if (a.partnerId !== null || b.partnerId !== null) return;
  if (w.ageYears(a) < MIN_PARENT_AGE - 1 || w.ageYears(b) < MIN_PARENT_AGE - 1) return;
  if (areRelated(a, b)) return;
  if (a.pendingThought !== null || w.tick < a.loveCooldown) return;
  if (relation(a, b.id) < PARTNER_THRESHOLD || (b.relations[a.id] ?? 0) < PARTNER_THRESHOLD * 0.85) return;
  const confess = a.personality.sociability + w.rng.next() * 0.6 > 0.55;
  w.requestThought(
    'love',
    a,
    'Die Figur verbringt viel Zeit mit einer anderen Figur und spürt starke Zuneigung. Soll sie ihre Gefühle zeigen?',
    ['gestehen', 'abwarten'],
    { choice: confess ? 'gestehen' : 'abwarten', thought: confess ? '❤️' : '🙈', idea: null, traits: null },
    { priority: 4, data: { otherId: b.id } },
  );
}

function formCouple(w: World, a: Agent, b: Agent): void {
  a.partnerId = b.id;
  b.partnerId = a.id;
  a.needs.meaning = Math.min(1, a.needs.meaning + 0.2);
  b.needs.meaning = Math.min(1, b.needs.meaning + 0.2);
  addMemory(a, `❤️ ${b.name}`, `Verliebte sich in ${b.name}.`);
  addMemory(b, `❤️ ${a.name}`, `${a.name} zeigte Liebe.`);
  w.showBubble(a, '❤️');
  w.showBubble(b, '❤️');
  if (a.homeId === null && b.homeId !== null) a.homeId = b.homeId;
  else if (b.homeId === null && a.homeId !== null) b.homeId = a.homeId;
  // Eifersucht: Wer selbst in einen der beiden verliebt war, grollt dem anderen
  for (const o of w.agents.values()) {
    if (o.id === a.id || o.id === b.id || o.partnerId !== null || w.isChild(o)) continue;
    if (relation(o, a.id) > 0.6 && w.rng.chance(0.3 + o.personality.temper * 0.5)) wrong(w, o, b, 0.3, 'rivalry', false);
    else if (relation(o, b.id) > 0.6 && w.rng.chance(0.3 + o.personality.temper * 0.5)) wrong(w, o, a, 0.3, 'rivalry', false);
  }
  w.log(`❤️ ${a.name} und ${b.name}`);
}

// ---------------------------------------------------------------------------
// Absichten (das LLM wählt aus dem, was körperlich machbar ist)
// ---------------------------------------------------------------------------

export interface IntentOption {
  label: string;
  action: ActionKind;
  material?: Material;
  inventionId?: number;
  targetId?: number;
  settlementId?: number;
  special?: 'raid' | 'peace' | 'newstart' | 'reconcile';
  emoji: string;
}

const GATHER_LABEL: Partial<Record<Material, string>> = {
  wood: 'Holz sammeln',
  stone: 'Steine sammeln',
  fiber: 'Fasern sammeln',
};

/** Was die Figur körperlich gerade tun könnte – auch gegenüber anderen. */
export function intentOptions(w: World, a: Agent): IntentOption[] {
  const child = w.isChild(a);
  const opts: IntentOption[] = [];
  if (!child) {
    for (const m of ['wood', 'stone', 'fiber'] as Material[]) {
      opts.push({ label: GATHER_LABEL[m]!, action: 'gather', material: m, emoji: `🤲${MATERIAL_EMOJI[m]}` });
    }
  }
  opts.push({ label: 'fischen', action: 'fish', emoji: '🎣' });
  opts.push({ label: 'Beeren pflücken', action: 'forage', emoji: '🫐' });
  opts.push({ label: 'erkunden', action: 'explore', emoji: '🧭' });
  opts.push({ label: 'mit anderen zusammen sein', action: 'talk', emoji: '💬' });
  opts.push({ label: 'ausruhen', action: 'idle', emoji: '🍃' });
  if (!child) opts.push({ label: 'nachdenken', action: 'think', emoji: '💭' });
  if (a.faith >= BELIEVER) opts.push({ label: 'beten', action: 'pray', emoji: '🙏' });
  if (!child) {
    for (const id of a.knows.slice(0, 5)) {
      const inv = w.inventions.get(id);
      if (!inv) continue;
      const action: ActionKind = inv.kind === 'structure' ? 'build' : 'craft';
      opts.push({
        label: `${inv.emoji} ${inv.kind === 'structure' ? 'bauen' : 'herstellen'}`,
        action,
        inventionId: id,
        emoji: `${ACTION_EMOJI[action]}${inv.emoji}`,
      });
    }
  }

  // Andere Figuren in der Nähe
  const near = [...w.agents.values()]
    .filter((o) => o.id !== a.id && Math.max(Math.abs(o.x - a.x), Math.abs(o.y - a.y)) <= 15)
    .sort((x, y) => relation(a, x.id) - relation(a, y.id));
  const food = rawFood(a.inventory);
  const enemies = near.filter((o) => relation(a, o.id) < ENEMY).slice(0, 2);
  for (const e of enemies) {
    if (!child && a.health > 0.4) opts.push({ label: `${e.name} angreifen`, action: 'fight', targetId: e.id, emoji: `⚔️` });
    opts.push({ label: `sich mit ${e.name} versöhnen`, action: 'talk', targetId: e.id, special: 'reconcile', emoji: '🕊️' });
  }
  const hungryFriend = near.filter((o) => o.needs.hunger > 0.5 && relation(a, o.id) > 0.1).pop();
  if (hungryFriend && food >= 2) {
    opts.push({ label: `Essen mit ${hungryFriend.name} teilen`, action: 'give', targetId: hungryFriend.id, emoji: '🎁' });
  }
  const richOne = near.find((o) => rawFood(o.inventory) >= 2);
  if (!child && richOne && food === 0 && a.needs.hunger > 0.4) {
    opts.push({ label: `${richOne.name} Essen wegnehmen`, action: 'steal', targetId: richOne.id, emoji: '🫳' });
  }

  // Andere Gruppen
  const own = w.groupOf(a);
  if (!child && own !== null) {
    for (const s of w.settlements.values()) {
      if (s.id === own) continue;
      const feeling = groupFeeling(w, own, s.id);
      const grudge = worstToward(w, a, s.id);
      if ((feeling < -0.15 || grudge < ENEMY) && a.health > 0.5) {
        opts.push({ label: `Überfall auf ${s.name} anführen`, action: 'raid', settlementId: s.id, special: 'raid', emoji: '🚩' });
      }
      if (feeling < -0.05 || grudge < ENEMY) {
        opts.push({ label: `Frieden mit ${s.name} suchen`, action: 'give', settlementId: s.id, special: 'peace', emoji: '🕊️' });
      }
    }
    opts.push({ label: 'fortziehen und neu anfangen', action: 'build', special: 'newstart', emoji: '🧳' });
  }
  return opts;
}

export function requestIntent(w: World, a: Agent, fallbackAction: ActionKind): void {
  const opts = intentOptions(w, a);
  let fallback =
    opts.find((o) => o.action === fallbackAction && !o.special && (o.inventionId === undefined || o.inventionId === a.project)) ??
    opts.find((o) => o.action === fallbackAction && !o.special) ??
    opts[0];
  // Ersatzlogik für große Entscheidungen: Temperament und Lage geben den Ausschlag
  const p = a.personality;
  const raid = opts.find((o) => o.special === 'raid');
  const peace = opts.find((o) => o.special === 'peace');
  const own = w.groupOf(a);
  // Streit in der eigenen Gruppe macht Wegziehen attraktiver
  const strife = own !== null && [...w.agents.values()].some((o) => w.groupOf(o) === own && relation(a, o.id) < ENEMY);
  if (raid && own !== null && Math.min(groupFeeling(w, own, raid.settlementId!), worstToward(w, a, raid.settlementId!) / 2) < -0.2 && w.rng.chance(p.temper * 0.4)) {
    fallback = raid;
  }
  else if (peace && w.rng.chance(p.sociability * (1 - p.temper) * 0.4)) fallback = peace;
  else if (own !== null && w.rng.chance((strife ? 0.03 : 0.004) * (0.5 + p.curiosity))) {
    fallback = opts.find((o) => o.special === 'newstart') ?? fallback;
  }

  const tension = own !== null
    ? [...w.settlements.values()]
        .filter((s) => s.id !== own)
        .map((s) => ({ s, f: groupFeeling(w, own, s.id) }))
        .filter((x) => x.f < -0.1)
        .map((x) => `Die eigene Gruppe ist wütend auf ${x.s.name}.`)
        .join(' ')
    : '';
  w.requestThought(
    'intent',
    a,
    `${w.isNight ? 'Es ist Nacht.' : 'Es ist Tag.'} ${tension} Was hat die Figur als Nächstes vor?`.replace(/\s+/g, ' '),
    opts.map((o) => o.label),
    { choice: fallback.label, thought: fallback.emoji, idea: null, traits: null },
    { priority: 1 },
  );
}

function applyIntent(w: World, a: Agent, choice: string | null, thought: string): void {
  const opt = intentOptions(w, a).find((o) => o.label === choice);
  const span = w.rng.int(Math.floor(DAY_TICKS * 0.6), Math.floor(DAY_TICKS * 1.2));
  a.nextIntentTick = w.tick + span;
  if (!opt) return;
  a.thought = thought || opt.emoji;
  w.showBubble(a, a.thought);
  if (opt.special === 'raid' && opt.settlementId !== undefined) {
    startRaid(w, a, opt.settlementId);
    return;
  }
  if (opt.special === 'newstart') {
    if (!chooseNewStart(w, a)) return;
  }
  a.intent = {
    action: opt.action,
    material: opt.material,
    inventionId: opt.inventionId,
    targetId: opt.targetId,
    settlementId: opt.settlementId,
    emoji: opt.emoji,
    until: w.tick + span,
  };
  if (opt.special === 'reconcile' && opt.targetId !== undefined) {
    // Der Wille zur Versöhnung mildert schon den eigenen Groll
    adjustRelation(a, opt.targetId, 0.15);
  }
  if (opt.inventionId !== undefined) a.project = opt.inventionId;
}

// ---------------------------------------------------------------------------
// Neue Figuren (Eigenschaften vom LLM, begrenzt durch Vererbung)
// ---------------------------------------------------------------------------

export function requestTraits(w: World, a: Agent, parents: [Agent, Agent] | null): void {
  const fmt = (p: Personality): string =>
    `Neugier ${p.curiosity.toFixed(1)}, Fleiß ${p.diligence.toFixed(1)}, Geselligkeit ${p.sociability.toFixed(1)}, Melancholie ${p.melancholy.toFixed(1)}, Reizbarkeit ${p.temper.toFixed(1)}`;
  const situation = parents
    ? `Ein Kind wird geboren. Eltern: (${fmt(parents[0].personality)}) und (${fmt(parents[1].personality)}). Welche Eigenschaften hat das Kind?`
    : 'Eine neue Figur kommt ohne Besitz und ohne Sprache in diese Welt. Welche Eigenschaften hat sie?';
  w.requestThought(
    'traits',
    a,
    situation,
    [],
    { choice: null, thought: parents ? '👶' : '👣', idea: null, traits: { ...a.personality } },
    { priority: 3, data: parents ? { parentA: parents[0].id, parentB: parents[1].id } : {} },
  );
}

export function spawnAgent(w: World, x: number, y: number, ageYears: number, parents: [Agent, Agent] | null): Agent {
  const phon = parents ? inheritPhonology(w.rng, parents[0].phonology, parents[1].phonology) : randomPhonology(w.rng);
  const a = w.createAgent({
    name: makeName(w.rng, parents ? w.rng.pick(parents).phonology : phon),
    x,
    y,
    birthTick: w.tick - Math.round(ageYears * YEAR_TICKS),
    personality: parents ? inheritPersonality(w.rng, parents[0].personality, parents[1].personality) : randomPersonality(w.rng),
    parents: parents ? [parents[0].id, parents[1].id] : [],
    generation: parents ? Math.max(parents[0].generation, parents[1].generation) + 1 : 1,
    phonology: phon,
    lexicon: parents ? inheritLexicon(parents[0].lexicon, parents[1].lexicon) : {},
  });
  a.faith = parents ? inheritFaith(w, parents[0].faith, parents[1].faith) : randomFaith(w);
  requestTraits(w, a, parents);
  return a;
}

// ---------------------------------------------------------------------------
// Lebenszyklus
// ---------------------------------------------------------------------------

export function perTickLife(w: World): void {
  updateRaids(w);
  for (const a of [...w.agents.values()]) {
    if (a.health <= 0) die(w, a, a.needs.hunger > 0.9 ? 'verhungert' : 'erschöpft');
  }
}

export function dailyLife(w: World): void {
  for (const a of [...w.agents.values()]) {
    const age = w.ageYears(a);
    if (age >= MAX_AGE) {
      die(w, a, 'Alter');
      continue;
    }
    if (age > OLD_AGE && w.rng.chance(Math.pow((age - OLD_AGE) / (MAX_AGE - OLD_AGE), 2) * 0.18)) {
      die(w, a, 'Alter');
      continue;
    }
    if (a.parents.length > 0 && age >= ADULT_AGE && age < ADULT_AGE + 1 / YEAR_DAYS) addMemory(a, '🌱', 'Wurde erwachsen.');
    for (const id of Object.keys(a.relations)) {
      const k = Number(id);
      if (k === a.partnerId) continue;
      // Groll verblasst langsamer als Zuneigung
      a.relations[k] *= a.relations[k] < 0 ? 0.992 : 0.985;
      if (Math.abs(a.relations[k]) < 0.02) delete a.relations[k];
    }
    forgetUnused(w, a);
    pruneLexicon(a.lexicon, (c) => !c.startsWith('inv:') || w.inventions.has(Number(c.slice(4))));
  }

  for (const a of [...w.agents.values()]) {
    if (a.partnerId === null || a.id > a.partnerId) continue;
    const b = w.agents.get(a.partnerId);
    if (b) tryHaveChild(w, a, b);
  }

  // Beete tragen Beeren
  for (const b of w.buildings.values()) {
    const inv = w.inventions.get(b.inventionId);
    if (b.progress >= 1 && inv?.purpose === 'food' && inv.kind === 'structure' && inv.strength > 0) {
      w.map.setResource(b.x, b.y, Math.min(6, w.map.resourceAt(b.x, b.y) + Math.round(1 + inv.strength * 3)));
    }
  }

  decayBuildings(w);
  pruneInventions(w);
  for (const m of [...w.markers.values()]) if (w.tick - m.tick > DAY_TICKS * 60) w.removeMarker(m);

  if (w.agents.size > 0 && w.agents.size < WANDERER_BELOW && w.rng.chance(0.08)) arriveWanderer(w);
}

const WANDERER_BELOW = 14;

function arriveWanderer(w: World): void {
  const anchor = [...w.agents.values()][w.rng.int(0, w.agents.size - 1)];
  for (let i = 0; i < 30; i++) {
    const x = anchor.x + w.rng.int(-15, 15);
    const y = anchor.y + w.rng.int(-15, 15);
    if (!w.map.passable(x, y)) continue;
    const a = spawnAgent(w, x, y, w.rng.int(18, 32), null);
    addMemory(a, '👣', 'Kam als Wanderer aus der Ferne.');
    w.log(`👣 Wanderer ${a.name}`);
    return;
  }
}

export function canHaveChild(w: World, a: Agent, b: Agent): boolean {
  if (w.agents.size >= MAX_POPULATION) return false;
  const ages = [w.ageYears(a), w.ageYears(b)];
  if (ages.some((x) => x < MIN_PARENT_AGE || x > MAX_PARENT_AGE)) return false;
  if (w.tick - Math.max(a.lastChildTick, b.lastChildTick) < YEAR_TICKS * 2) return false;
  if (a.children.length >= 4) return false;
  if (a.health < 0.5 || b.health < 0.5) return false;
  return true;
}

function tryHaveChild(w: World, a: Agent, b: Agent): void {
  if (!canHaveChild(w, a, b)) return;
  const crowd = 1 - w.agents.size / MAX_POPULATION;
  // Ein schützendes Zuhause macht Nachwuchs deutlich wahrscheinlicher
  const sheltered = isShelter(w, homeOf(w, a)) || isShelter(w, homeOf(w, b));
  if (!w.rng.chance((sheltered ? 0.2 : 0.07) * crowd)) return;
  bearChild(w, a, b);
}

export function bearChild(w: World, a: Agent, b: Agent): Agent {
  const home = homeOf(w, a) ?? homeOf(w, b);
  const child = spawnAgent(w, home?.x ?? a.x, home?.y ?? a.y, 0, [a, b]);
  child.homeId = a.homeId ?? b.homeId;
  child.needs.meaning = 0.9;
  for (const p of [a, b]) {
    child.relations[p.id] = 0.8;
    p.relations[child.id] = 0.8;
    p.children.push(child.id);
    p.lastChildTick = w.tick;
    p.needs.meaning = Math.min(1, p.needs.meaning + 0.3);
    addMemory(p, `👶 ${child.name}`, `Bekam ein Kind: ${child.name}.`);
    w.showBubble(p, '👶');
  }
  w.stats.births++;
  w.log(`👶 ${child.name} (Eltern ${a.name}, ${b.name})`);
  return child;
}

export function die(w: World, a: Agent, cause: string): void {
  const age = Math.floor(w.ageYears(a));
  w.addMarker('grave', a.x, a.y);
  a.raidId = null;
  w.removeAgent(a);
  w.stats.deaths++;
  const partner = a.partnerId !== null ? w.agents.get(a.partnerId) : undefined;
  if (partner) {
    partner.partnerId = null;
    partner.needs.meaning = Math.max(0, partner.needs.meaning - 0.3);
    addMemory(partner, `💔 ${a.name}`, `Verlor ${a.name}.`);
    w.showBubble(partner, '💔');
  }
  for (const cid of a.children) {
    const c = w.agents.get(cid);
    if (c) {
      c.needs.meaning = Math.max(0, c.needs.meaning - 0.15);
      addMemory(c, `😢 ${a.name}`, `Trauert um ${a.name}.`);
    }
  }
  for (const b of w.buildings.values()) {
    if (b.ownerId === a.id) {
      b.ownerId = partner?.id ?? null;
      w.markBuildingDirty(b);
    }
  }
  w.log(`🕯️ ${a.name} (${age} J., ${cause})`);
}

// ---------------------------------------------------------------------------
// Verfall
// ---------------------------------------------------------------------------

const DECAY_DAYS: Record<string, number> = {
  shelter: 15,
  warmth: 8,
  storage: 30,
  fishing: 30,
  community: 30,
  beauty: 120,
  food: 20,
};
const SITE_DECAY_DAYS = 6;

/** Verlassene Bauwerke verfallen, leere Siedlungen werden aufgegeben. */
export function decayBuildings(w: World): void {
  const homes = new Set<number>();
  const inhabited = new Set<number>();
  for (const a of w.agents.values()) {
    if (a.homeId === null) continue;
    homes.add(a.homeId);
    const s = w.buildings.get(a.homeId)?.settlementId;
    if (s != null) inhabited.add(s);
  }
  for (const b of [...w.buildings.values()]) {
    const inv = w.inventions.get(b.inventionId);
    let used: boolean;
    if (b.progress < 1) used = b.ownerId !== null && w.agents.has(b.ownerId);
    else if (inv?.purpose === 'shelter') used = homes.has(b.id);
    else if (b.settlementId !== null) used = inhabited.has(b.settlementId);
    else {
      used = [...w.agents.values()].some((a) => {
        const h = homeOf(w, a);
        return dist(h?.x ?? a.x, h?.y ?? a.y, b.x, b.y) <= 12;
      });
    }
    if (used) {
      b.abandonedDays = 0;
      continue;
    }
    b.abandonedDays++;
    const limit = b.progress < 1 ? SITE_DECAY_DAYS : (DECAY_DAYS[inv?.purpose ?? ''] ?? 15);
    if (b.abandonedDays > limit) w.removeBuilding(b);
  }
  for (const s of [...w.settlements.values()]) {
    if (![...w.buildings.values()].some((b) => b.settlementId === s.id)) {
      w.removeSettlement(s);
      w.log(`🏚️ ${s.name} ist verlassen`);
    }
  }
}

// ---------------------------------------------------------------------------
// Ideen
// ---------------------------------------------------------------------------

/** Ungenutztes Wissen gerät in Vergessenheit; was man besitzt oder bewohnt, bleibt. */
function forgetUnused(w: World, a: Agent): void {
  const home = homeOf(w, a);
  const keep = new Set<number>([...Object.keys(a.items).map(Number)]);
  if (a.project !== null) keep.add(a.project);
  if (home) keep.add(home.inventionId);
  // Wer viel weiß, vergisst eher etwas
  const p = 0.01 + Math.max(0, a.knows.length - 6) * 0.004;
  a.knows = a.knows.filter((id) => keep.has(id) || !w.rng.chance(p));
}

/** Spontane Idee (zusätzlich zum bewussten Nachdenken). */
export function maybeSpontaneousIdea(w: World, a: Agent): void {
  if (w.isChild(a) || a.pendingThought !== null) return;
  const p = (0.5 + a.personality.curiosity) / (DAY_TICKS * 6);
  if (w.rng.chance(p)) requestIdea(w, a);
}

// ---------------------------------------------------------------------------
// Antworten des Gedanken-Workers anwenden
// ---------------------------------------------------------------------------

export function applyThought(w: World, r: ThoughtResult): void {
  const req = w.pendingThoughts.get(r.requestId);
  if (!req) return;
  w.pendingThoughts.delete(r.requestId);
  const a = req.agentId !== null ? w.agents.get(req.agentId) : undefined;
  if (a && a.pendingThought === req.id) a.pendingThought = null;
  if (!a) return;
  const thought = r.thought || req.fallback.thought;
  const choice = r.choice !== null && req.choices.includes(r.choice) ? r.choice : req.fallback.choice;

  switch (req.kind) {
    case 'intent':
      applyIntent(w, a, choice, thought);
      return;
    case 'idea': {
      const idea = r.idea ?? req.fallback.idea;
      if (idea && !w.isChild(a)) applyIdea(w, a, idea, thought);
      return;
    }
    case 'traits': {
      const t = r.traits ?? req.fallback.traits;
      if (!t) return;
      const pa = w.agents.get(Number(req.data.parentA));
      const pb = w.agents.get(Number(req.data.parentB));
      a.personality =
        pa && pb
          ? constrainChildTraits(t, pa.personality, pb.personality)
          : {
              curiosity: clamp01(t.curiosity),
              diligence: clamp01(t.diligence),
              sociability: clamp01(t.sociability),
              melancholy: clamp01(t.melancholy),
              temper: clamp01(t.temper),
            };
      if (typeof r.faith === 'number') a.faith = clamp01(r.faith);
      a.thought = thought;
      w.showBubble(a, thought);
      return;
    }
    case 'reaction':
      applyReaction(w, a, choice, thought, Number(req.data.offenderId));
      return;
    case 'wish': {
      const wish = r.wish ?? req.fallback.wish;
      if (wish) recordWish(w, a, wish);
      return;
    }
    case 'love': {
      a.thought = thought;
      const b = w.agents.get(Number(req.data.otherId));
      if (!b) return;
      if (choice === 'gestehen' && a.partnerId === null && b.partnerId === null) formCouple(w, a, b);
      else {
        addMemory(a, `🙈 ${b.name}`, `Zögerte, ${b.name} Gefühle zu zeigen.`);
        w.showBubble(a, '🙈');
        a.loveCooldown = w.tick + DAY_TICKS * 2;
      }
      return;
    }
  }
}

// ---------------------------------------------------------------------------
// Beschreibung einer Figur für Prompts (intern, auf Deutsch)
// ---------------------------------------------------------------------------

export function personaOf(w: World, a: Agent): ThoughtPersona {
  const level = (v: number, word: string): string | null =>
    v > 0.75 ? `sehr ${word}` : v > 0.5 ? word : v < 0.2 ? `kaum ${word}` : null;
  const p = a.personality;
  const traits = [
    level(p.curiosity, 'neugierig'),
    level(p.diligence, 'fleißig'),
    level(p.sociability, 'gesellig'),
    level(p.melancholy, 'melancholisch'),
    level(p.temper, 'reizbar'),
  ]
    .filter(Boolean)
    .join(', ');
  const n = a.needs;
  const needs = [
    n.hunger > 0.6 ? 'hungrig' : null,
    n.energy < 0.3 ? 'müde' : null,
    n.loneliness > 0.6 ? 'einsam' : null,
    n.boredom > 0.6 ? 'gelangweilt' : null,
    n.meaning < 0.3 ? 'ohne Sinn' : n.meaning > 0.75 ? 'erfüllt' : null,
  ]
    .filter(Boolean)
    .join(', ');
  const named = Object.entries(a.relations)
    .map(([id, v]) => ({ name: w.nameOf(Number(id)), v }))
    .sort((x, y) => Math.abs(y.v) - Math.abs(x.v))
    .slice(0, 4);
  const friends = named.filter((x) => x.v > 0.4).map((x) => x.name);
  const foes = named.filter((x) => x.v < ENEMY).map((x) => x.name);
  const social = [
    friends.length ? `Mag ${friends.join(', ')}.` : '',
    foes.length ? `Ist wütend auf ${foes.join(', ')}.` : '',
    a.partnerId !== null ? `Lebt mit ${w.nameOf(a.partnerId)}.` : '',
    a.faith >= 0.7 ? 'Glaubt fest an die Schöpfer der Welt.' : a.faith < BELIEVER ? 'Glaubt nicht an höhere Mächte.' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return {
    ageYears: Math.floor(w.ageYears(a)),
    traits: traits || 'ausgeglichen',
    needs: needs || 'zufrieden',
    social,
    memories: a.memory.slice(-4).map((m) => m.t),
  };
}
