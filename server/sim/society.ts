// Gesellschaft: Bauwerke, Siedlungen, Beziehungen, Geburt, Tod und Gedanken.

import { BUILDING_LABELS, type BuildingKind, Terrain } from '../../shared/types.js';
import { Agent, addMemory, areRelated, inheritPersonality, randomPersonality } from './agent.js';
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
import { generateName, generateSettlementName, sanitizeName } from './names.js';
import type { ThoughtPersona, ThoughtResult } from './thoughts.js';
import type { Building, Settlement, World } from './world.js';

// ---------------------------------------------------------------------------
// Bauwerke
// ---------------------------------------------------------------------------

export const BUILDING_COST: Record<BuildingKind, { wood: number; stone: number; ticks: number }> = {
  campfire: { wood: 5, stone: 0, ticks: 20 },
  hut: { wood: 20, stone: 2, ticks: 80 },
  storage: { wood: 18, stone: 8, ticks: 90 },
  dock: { wood: 14, stone: 0, ticks: 70 },
  statue: { wood: 6, stone: 30, ticks: 200 },
};

export const CARRY = { wood: 24, stone: 32, food: 8 } as const;

/** Eine Siedlung muss so viele Tage bestehen, bevor eine Statue entsteht. */
const STATUE_MIN_SETTLEMENT_DAYS = 12;

const dist = (ax: number, ay: number, bx: number, by: number): number => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

/** Siedlung, zu der eine Figur gehört (über ihr Zuhause) oder in der sie sich gerade aufhält. */
export function settlementOf(w: World, a: Agent): Settlement | null {
  if (a.homeId !== null) {
    const home = w.buildings.get(a.homeId);
    if (home?.settlementId != null) {
      const s = w.settlements.get(home.settlementId);
      if (s) return s;
    }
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

function buildingsOf(w: World, s: Settlement): Building[] {
  const out: Building[] = [];
  for (const b of w.buildings.values()) if (b.settlementId === s.id) out.push(b);
  return out;
}

export function hasStorage(w: World, s: Settlement): boolean {
  for (const b of w.buildings.values()) if (b.settlementId === s.id && b.kind === 'storage' && b.progress >= 1) return true;
  return false;
}

/** Kann die Figur gerade auf den Vorrat ihrer Siedlung zugreifen? */
export function accessibleStock(w: World, a: Agent): Settlement | null {
  const s = settlementOf(w, a);
  if (!s || !hasStorage(w, s)) return null;
  return dist(a.x, a.y, s.x, s.y) <= SETTLEMENT_RADIUS + 2 ? s : null;
}

function nearestBuilding(w: World, x: number, y: number, kind: BuildingKind, maxDist: number): Building | null {
  let best: Building | null = null;
  let bestD = maxDist + 1;
  for (const b of w.buildings.values()) {
    if (b.kind !== kind) continue;
    const d = dist(x, y, b.x, b.y);
    if (d < bestD) {
      best = b;
      bestD = d;
    }
  }
  return best;
}

function settlementNearShore(w: World, s: Settlement): boolean {
  for (let dy = -SETTLEMENT_RADIUS; dy <= SETTLEMENT_RADIUS; dy += 2) {
    for (let dx = -SETTLEMENT_RADIUS; dx <= SETTLEMENT_RADIUS; dx += 2) {
      const x = s.x + dx;
      const y = s.y + dy;
      if (w.map.inBounds(x, y) && w.map.isShore(x, y)) return true;
    }
  }
  return false;
}

/** Welches Bauwerk möchte die Figur als Nächstes errichten? */
export function desiredBuilding(w: World, a: Agent): BuildingKind | null {
  if (w.isChild(a)) return null;
  updatePioneer(w, a);
  if (a.pioneerSite) {
    const [px, py] = a.pioneerSite;
    if (!nearestBuilding(w, px, py, 'campfire', 6)) return 'campfire';
    return 'hut';
  }
  const s = settlementOf(w, a);
  const [ax, ay] = buildAnchor(w, a);
  if (!nearestBuilding(w, ax, ay, 'campfire', 10)) return 'campfire';

  if (needsOwnHome(w, a)) return 'hut';

  if (s) {
    const own = buildingsOf(w, s);
    const count = (k: BuildingKind): number => own.filter((b) => b.kind === k).length;
    if (count('storage') === 0) return 'storage';
    if (count('dock') === 0 && settlementNearShore(w, s)) return 'dock';
    const age = w.day - s.foundedDay;
    if (own.length >= 8 && age >= STATUE_MIN_SETTLEMENT_DAYS && count('statue') < 1 + Math.floor((own.length - 8) / 12)) {
      return 'statue';
    }
  }
  return null;
}

/**
 * Braucht die Figur ein eigenes Zuhause? Ja, wenn sie keins hat – oder wenn sie
 * als Erwachsene mit Partner noch bei den Eltern wohnt.
 */
export function needsOwnHome(w: World, a: Agent): boolean {
  const partner = a.partnerId !== null ? w.agents.get(a.partnerId) : undefined;
  const homeOf = (x: Agent | undefined): Building | undefined =>
    x && x.homeId !== null ? w.buildings.get(x.homeId) : undefined;
  const ownsHome = (h: Building | undefined): boolean =>
    h !== undefined && (h.ownerId === a.id || (partner !== undefined && h.ownerId === partner.id));
  const mine = homeOf(a);
  const theirs = homeOf(partner);
  if (ownsHome(mine) || ownsHome(theirs)) return false;
  if (!mine && !theirs) return true;
  // Wohnt noch bei den Eltern: mit Partner oder ab 22 Jahren ausziehen.
  return partner !== undefined || w.ageYears(a) >= ADULT_AGE + 6;
}

/** Fehlende Rohstoffe für ein Bauwerk (unter Berücksichtigung des Lagers). */
export function missingFor(w: World, a: Agent, kind: BuildingKind): { wood: number; stone: number } {
  const cost = BUILDING_COST[kind];
  const stock = accessibleStock(w, a)?.stock;
  return {
    wood: Math.max(0, cost.wood - a.inventory.wood - (stock?.wood ?? 0)),
    stone: Math.max(0, cost.stone - a.inventory.stone - (stock?.stone ?? 0)),
  };
}

export function canAfford(w: World, a: Agent, kind: BuildingKind): boolean {
  const m = missingFor(w, a, kind);
  return m.wood === 0 && m.stone === 0;
}

export function payCost(w: World, a: Agent, kind: BuildingKind): void {
  const cost = BUILDING_COST[kind];
  const s = accessibleStock(w, a);
  let wood = cost.wood;
  let stone = cost.stone;
  const fromInvW = Math.min(wood, a.inventory.wood);
  a.inventory.wood -= fromInvW;
  wood -= fromInvW;
  const fromInvS = Math.min(stone, a.inventory.stone);
  a.inventory.stone -= fromInvS;
  stone -= fromInvS;
  if (s) {
    s.stock.wood -= wood;
    s.stock.stone -= stone;
  }
}

/** Unfertige Baustelle in der Nähe, an der die Figur mitbauen kann. */
export function unfinishedSite(w: World, a: Agent): Building | null {
  const s = settlementOf(w, a);
  let best: Building | null = null;
  let bestD = 20;
  for (const b of w.buildings.values()) {
    if (b.progress >= 1) continue;
    const mine = b.ownerId === a.id || b.ownerId === a.partnerId;
    const ours = s !== null && b.settlementId === s.id;
    const orphan = b.ownerId === null || !w.agents.has(b.ownerId);
    if (!mine && !ours && !orphan) continue;
    const d = dist(a.x, a.y, b.x, b.y);
    if (d < bestD) {
      best = b;
      bestD = d;
    }
  }
  return best;
}

/** Ab dieser Größe ziehen neugierige junge Leute gern los und gründen etwas Neues. */
const PIONEER_SETTLEMENT_SIZE = 14;

/** Prüft, ob die Figur zum Pionier wird (oder es nicht mehr ist). */
function updatePioneer(w: World, a: Agent): void {
  if (!needsOwnHome(w, a)) {
    a.pioneerSite = null;
    return;
  }
  if (a.pioneerSite) return;
  const partner = a.partnerId !== null ? w.agents.get(a.partnerId) : undefined;
  if (partner?.pioneerSite) {
    a.pioneerSite = partner.pioneerSite;
    return;
  }
  const s = settlementOf(w, a);
  if (!s || a.personality.curiosity < 0.55) return;
  if (w.settlementView(s).buildingCount < PIONEER_SETTLEMENT_SIZE) return;
  // Freien Ort in 18–32 Feldern Entfernung zu allen Siedlungen suchen.
  for (let i = 0; i < 20; i++) {
    const angle = w.rng.next() * Math.PI * 2;
    const r = w.rng.int(18, 32);
    const x = Math.round(s.x + Math.cos(angle) * r);
    const y = Math.round(s.y + Math.sin(angle) * r);
    if (!w.map.passable(x, y) || w.map.terrainAt(x, y) !== Terrain.Grass) continue;
    let free = true;
    for (const o of w.settlements.values()) if (dist(x, y, o.x, o.y) < 18) free = false;
    if (!free) continue;
    a.pioneerSite = [x, y];
    addMemory(a, 'Will fortziehen und einen neuen Ort gründen.');
    return;
  }
}

/** Ankerpunkt für neue Bauwerke einer Figur. */
function buildAnchor(w: World, a: Agent): [number, number] {
  if (a.pioneerSite) return a.pioneerSite;
  const s = settlementOf(w, a);
  if (s) return [s.x, s.y];
  if (a.homeId !== null) {
    const h = w.buildings.get(a.homeId);
    if (h) return [h.x, h.y];
  }
  // Ohne Zuhause: an die nächste Feuerstelle halten, statt überall neue zu bauen.
  const fire = nearestBuilding(w, a.x, a.y, 'campfire', 30);
  if (fire) return [fire.x, fire.y];
  return [a.x, a.y];
}

/** Sucht spiralförmig einen freien Bauplatz um den Anker. */
export function findBuildSite(w: World, a: Agent, kind: BuildingKind): [number, number] | null {
  const [ax, ay] = buildAnchor(w, a);
  const spacing = kind === 'statue' ? 2 : 1;
  const minR = kind === 'campfire' ? 0 : 1;
  for (let r = minR; r <= 14; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = ax + dx;
        const y = ay + dy;
        if (!w.map.passable(x, y)) continue;
        const t = w.map.terrainAt(x, y);
        if (t === Terrain.Rock) continue;
        if (kind === 'dock' ? !w.map.isShore(x, y) : t === Terrain.Forest && w.map.resourceAt(x, y) > 0) continue;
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

/** Arbeit an einer Baustelle. Gibt true zurück, wenn das Bauwerk fertig wurde. */
export function workOnBuilding(w: World, a: Agent, b: Building): boolean {
  if (b.progress >= 1) return true;
  const cost = BUILDING_COST[b.kind];
  b.progress = Math.min(1, b.progress + (1 + a.personality.diligence * 0.5) / cost.ticks);
  w.markBuildingDirty(b);
  if (b.progress >= 1) {
    completeBuilding(w, b, a);
    return true;
  }
  return false;
}

function completeBuilding(w: World, b: Building, builder: Agent): void {
  const label = BUILDING_LABELS[b.kind];
  const firstOfKind = ![...w.buildings.values()].some((o) => o.id !== b.id && o.kind === b.kind && o.progress >= 1);
  builder.needs.meaning = Math.min(1, builder.needs.meaning + 0.25);
  addMemory(builder, `Hat eine ${label} fertiggestellt.`);

  if (b.kind === 'hut') {
    const owner = b.ownerId !== null ? w.agents.get(b.ownerId) : undefined;
    const resident = owner ?? builder;
    if (needsOwnHome(w, resident)) moveIn(w, resident, b);
  }

  assignSettlement(w, b);

  if (b.kind === 'statue') {
    const s = b.settlementId !== null ? w.settlements.get(b.settlementId) : undefined;
    const place = s ? ` in ${s.name}` : '';
    const fallbackName = pickStatueName(w, builder);
    w.requestThought(
      'statue',
      builder,
      `${builder.name} hat${place} eine Statue aus Stein fertiggestellt. Wem oder was ist sie gewidmet?`,
      [],
      { choice: null, name: fallbackName, thought: `Möge diese Statue an ${fallbackName} erinnern.` },
      { wantsName: true, priority: 3, data: { buildingId: b.id } },
    );
    return;
  }

  if (firstOfKind) {
    const first: Record<BuildingKind, string> = {
      campfire: 'entzündet die erste Feuerstelle',
      hut: 'baut das erste Haus der Welt',
      storage: 'errichtet das erste Lager',
      dock: 'baut den ersten Steg ins Wasser',
      statue: 'errichtet die erste Statue',
    };
    w.addChronicle('building', `${builder.name} ${first[b.kind]}.`);
  }
}

function pickStatueName(w: World, a: Agent): string {
  // Bevorzugt einen verstorbenen Elternteil – sonst ein Naturmotiv.
  for (const p of a.parents) if (!w.agents.has(p)) return w.nameOf(p);
  return w.rng.pick(['die Sonne', 'das Meer', 'die Ahnen', 'den Wald', 'die Hoffnung', 'den ersten Winter']);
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

/** Ordnet ein Bauwerk (auch eine Baustelle) einer bestehenden Siedlung in der Nähe zu. */
export function joinNearbySettlement(w: World, b: Building): boolean {
  if (b.settlementId !== null) return true;
  for (const s of w.settlements.values()) {
    if (dist(b.x, b.y, s.x, s.y) <= SETTLEMENT_RADIUS * 1.5) {
      b.settlementId = s.id;
      w.markBuildingDirty(b);
      w.markSettlementDirty(s);
      return true;
    }
  }
  return false;
}

/** Ordnet ein fertiges Bauwerk einer Siedlung zu oder gründet eine neue. */
export function assignSettlement(w: World, b: Building): void {
  if (joinNearbySettlement(w, b)) return;
  const cluster: Building[] = [];
  for (const o of w.buildings.values()) {
    if (o.settlementId === null && o.progress >= 1 && dist(b.x, b.y, o.x, o.y) <= SETTLEMENT_RADIUS) cluster.push(o);
  }
  if (cluster.length < SETTLEMENT_MIN_BUILDINGS) return;

  const cx = Math.round(cluster.reduce((sum, o) => sum + o.x, 0) / cluster.length);
  const cy = Math.round(cluster.reduce((sum, o) => sum + o.y, 0) / cluster.length);
  const fallback = uniqueSettlementName(w);
  const s = w.addSettlement(fallback, cx, cy);
  for (const o of cluster) {
    o.settlementId = s.id;
    w.markBuildingDirty(o);
  }
  const founder = b.ownerId !== null ? (w.agents.get(b.ownerId) ?? null) : null;
  w.requestThought(
    'nameSettlement',
    founder,
    `Aus ${cluster.length} Bauwerken ist eine kleine Siedlung entstanden. Sie braucht einen Namen.`,
    [],
    { choice: null, name: fallback, thought: `Hier gehören wir hin: ${fallback}.` },
    { wantsName: true, priority: 3, data: { settlementId: s.id } },
  );
}

function uniqueSettlementName(w: World): string {
  const used = new Set([...w.settlements.values()].map((s) => s.name));
  for (let i = 0; i < 10; i++) {
    const n = generateSettlementName(w.rng);
    if (!used.has(n)) return n;
  }
  return generateSettlementName(w.rng) + ' ' + (w.settlements.size + 1);
}

/** Lagert Überschuss in den Vorrat der Siedlung ein. */
export function depositSurplus(w: World, a: Agent): void {
  const s = accessibleStock(w, a);
  if (!s) return;
  const keepWood = 8;
  const keepStone = 6;
  const keepFood = 4;
  if (a.inventory.wood > keepWood) {
    s.stock.wood += a.inventory.wood - keepWood;
    a.inventory.wood = keepWood;
  }
  if (a.inventory.stone > keepStone) {
    s.stock.stone += a.inventory.stone - keepStone;
    a.inventory.stone = keepStone;
  }
  if (a.inventory.fish > keepFood) {
    s.stock.fish += a.inventory.fish - keepFood;
    a.inventory.fish = keepFood;
  }
  if (a.inventory.berries > keepFood) {
    s.stock.berries += a.inventory.berries - keepFood;
    a.inventory.berries = keepFood;
  }
}

// ---------------------------------------------------------------------------
// Beziehungen
// ---------------------------------------------------------------------------

/** Wie gut passen zwei Persönlichkeiten zusammen? 0.3–1 */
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

/** Gemeinsame Zeit erhöht die Zuneigung (pro Gesprächstick). */
export function growAffection(w: World, a: Agent, b: Agent, nearFire: boolean): void {
  const gain = 0.012 * compatibility(a, b) * (nearFire ? 1.4 : 1);
  a.relations[b.id] = Math.min(1, (a.relations[b.id] ?? 0) + gain);
}

/** Nach einem Gespräch: kann daraus Liebe werden? */
export function considerLove(w: World, a: Agent, b: Agent): void {
  if (a.partnerId !== null || b.partnerId !== null) return;
  if (w.ageYears(a) < MIN_PARENT_AGE - 1 || w.ageYears(b) < MIN_PARENT_AGE - 1) return;
  if (areRelated(a, b)) return;
  if (a.pendingThought !== null || w.tick < a.loveCooldown) return;
  if ((a.relations[b.id] ?? 0) < PARTNER_THRESHOLD || (b.relations[a.id] ?? 0) < PARTNER_THRESHOLD * 0.85) return;

  const confess = a.personality.sociability + w.rng.next() * 0.6 > 0.55;
  w.requestThought(
    'love',
    a,
    `${a.name} verbringt viel Zeit mit ${b.name} und spürt starke Zuneigung. Soll ${a.name} seine Gefühle gestehen?`,
    ['gestehen', 'abwarten'],
    {
      choice: confess ? 'gestehen' : 'abwarten',
      thought: confess ? `Ich muss ${b.name} sagen, was ich fühle.` : `Vielleicht ist es noch zu früh für ${b.name} und mich.`,
      name: null,
    },
    { priority: 4, data: { otherId: b.id } },
  );
}

function formCouple(w: World, a: Agent, b: Agent): void {
  a.partnerId = b.id;
  b.partnerId = a.id;
  a.needs.meaning = Math.min(1, a.needs.meaning + 0.2);
  b.needs.meaning = Math.min(1, b.needs.meaning + 0.2);
  addMemory(a, `Hat sich in ${b.name} verliebt.`);
  addMemory(b, `${a.name} hat mir die Liebe gestanden.`);
  // Wer kein Zuhause hat, zieht beim anderen ein.
  if (a.homeId === null && b.homeId !== null) a.homeId = b.homeId;
  else if (b.homeId === null && a.homeId !== null) b.homeId = a.homeId;
  w.addChronicle('love', `${a.name} und ${b.name} haben sich ineinander verliebt.`);
}

// ---------------------------------------------------------------------------
// Lebenszyklus
// ---------------------------------------------------------------------------

/** Kleine Prüfungen in jedem Tick: Tod durch Entkräftung, Lebenskrisen. */
export function perTickLife(w: World): void {
  for (const a of [...w.agents.values()]) {
    if (a.health <= 0) {
      die(w, a, a.needs.hunger > 0.9 ? 'ist verhungert' : 'ist an Erschöpfung gestorben');
      continue;
    }
    if (a.needs.meaning < 0.12 && w.tick >= a.crisisCooldown && a.pendingThought === null && !w.isChild(a)) {
      startCrisis(w, a);
    }
  }
}

/** Ereignisse einmal pro Tag: Altern, Nachwuchs, Tagebuch. */
export function dailyLife(w: World): void {
  for (const a of [...w.agents.values()]) {
    const age = w.ageYears(a);
    if (age >= MAX_AGE) {
      die(w, a, 'ist hochbetagt gestorben');
      continue;
    }
    if (age > OLD_AGE) {
      const p = Math.pow((age - OLD_AGE) / (MAX_AGE - OLD_AGE), 2) * 0.18;
      if (w.rng.chance(p)) {
        die(w, a, 'ist im hohen Alter friedlich eingeschlafen');
        continue;
      }
    }
    // Kinder, die erwachsen werden
    if (a.parents.length > 0 && age >= ADULT_AGE && age < ADULT_AGE + 1 / YEAR_DAYS) {
      addMemory(a, 'Wurde erwachsen.');
    }
    // Zuneigung verblasst langsam ohne gemeinsame Zeit
    for (const id of Object.keys(a.relations)) {
      const k = Number(id);
      if (k === a.partnerId) continue;
      a.relations[k] *= 0.985;
      if (a.relations[k] < 0.02) delete a.relations[k];
    }
    // Tagebuch
    if (!w.isChild(a) && a.pendingThought === null && w.rng.chance(0.07)) requestDiary(w, a);
  }

  // Nachwuchs
  for (const a of [...w.agents.values()]) {
    if (a.partnerId === null || a.id > a.partnerId) continue;
    const b = w.agents.get(a.partnerId);
    if (!b) continue;
    tryHaveChild(w, a, b);
  }

  decayBuildings(w);

  // Wanderer stoßen gelegentlich zu kleinen Gemeinschaften dazu.
  if (w.agents.size > 0 && w.agents.size < WANDERER_BELOW && w.rng.chance(0.08)) arriveWanderer(w);
}

const WANDERER_BELOW = 14;

/** Nach so vielen Tagen ohne Nutzung verfällt ein Bauwerk. */
export const DECAY_DAYS: Record<BuildingKind, number> = {
  campfire: 8,
  hut: 15,
  storage: 30,
  dock: 30,
  statue: 120,
};
/** Unfertige Baustellen ohne Bauherrn verfallen schneller. */
const SITE_DECAY_DAYS = 6;

/**
 * Verlassene Bauwerke verfallen, leere Siedlungen werden aufgegeben.
 * Das hält die Zahl der Bauwerke im Dauerbetrieb begrenzt.
 */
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
    let used: boolean;
    if (b.progress < 1) {
      used = b.ownerId !== null && w.agents.has(b.ownerId);
    } else if (b.kind === 'hut') {
      used = homes.has(b.id);
    } else if (b.settlementId !== null) {
      used = inhabited.has(b.settlementId);
    } else {
      // Freistehend: genutzt, solange jemand in der Nähe wohnt.
      used = [...w.agents.values()].some((a) => {
        const h = a.homeId !== null ? w.buildings.get(a.homeId) : undefined;
        return h !== undefined && dist(h.x, h.y, b.x, b.y) <= 12;
      });
    }
    if (used) {
      b.abandonedDays = 0;
      continue;
    }
    b.abandonedDays++;
    const limit = b.progress < 1 ? SITE_DECAY_DAYS : DECAY_DAYS[b.kind];
    if (b.abandonedDays > limit) w.removeBuilding(b);
  }
  for (const s of [...w.settlements.values()]) {
    if (![...w.buildings.values()].some((b) => b.settlementId === s.id)) {
      w.removeSettlement(s);
      w.addChronicle('settlement', `${s.name} ist verlassen und verfallen.`);
    }
  }
}

function arriveWanderer(w: World): void {
  // Startpunkt am Rand des besiedelten Gebiets
  const anchor = [...w.agents.values()][w.rng.int(0, w.agents.size - 1)];
  for (let i = 0; i < 30; i++) {
    const x = anchor.x + w.rng.int(-15, 15);
    const y = anchor.y + w.rng.int(-15, 15);
    if (!w.map.passable(x, y)) continue;
    const age = w.rng.int(18, 32);
    const a = w.createAgent({
      name: generateName(w.rng),
      x,
      y,
      birthTick: w.tick - age * YEAR_TICKS,
      personality: randomPersonality(w.rng),
      parents: [],
      generation: 1,
    });
    addMemory(a, 'Kam als Wanderer aus der Ferne.');
    w.addChronicle('arrival', `Ein Wanderer namens ${a.name} stößt zur Gemeinschaft.`);
    return;
  }
}

export function canHaveChild(w: World, a: Agent, b: Agent): boolean {
  if (w.agents.size >= MAX_POPULATION) return false;
  const ages = [w.ageYears(a), w.ageYears(b)];
  if (ages.some((x) => x < MIN_PARENT_AGE || x > MAX_PARENT_AGE)) return false;
  if (a.homeId === null && b.homeId === null) return false;
  if (w.tick - Math.max(a.lastChildTick, b.lastChildTick) < YEAR_TICKS * 2) return false;
  if (a.children.length >= 4) return false;
  if (a.health < 0.5 || b.health < 0.5) return false;
  return true;
}

function tryHaveChild(w: World, a: Agent, b: Agent): void {
  if (!canHaveChild(w, a, b)) return;
  // Volle Welt -> seltener Nachwuchs
  const crowd = 1 - w.agents.size / MAX_POPULATION;
  if (!w.rng.chance(0.18 * crowd)) return;
  bearChild(w, a, b);
}

export function bearChild(w: World, a: Agent, b: Agent): Agent {
  const home = w.buildings.get((a.homeId ?? b.homeId)!);
  const x = home?.x ?? a.x;
  const y = home?.y ?? a.y;
  const fallback = generateName(w.rng);
  const child = w.createAgent({
    name: fallback,
    x,
    y,
    birthTick: w.tick,
    personality: inheritPersonality(w.rng, a.personality, b.personality),
    parents: [a.id, b.id],
    generation: Math.max(a.generation, b.generation) + 1,
  });
  child.homeId = a.homeId ?? b.homeId;
  child.needs.meaning = 0.9;
  child.relations[a.id] = 0.8;
  child.relations[b.id] = 0.8;
  a.relations[child.id] = 0.8;
  b.relations[child.id] = 0.8;
  a.children.push(child.id);
  b.children.push(child.id);
  a.lastChildTick = w.tick;
  b.lastChildTick = w.tick;
  for (const p of [a, b]) p.needs.meaning = Math.min(1, p.needs.meaning + 0.3);
  w.stats.births++;
  w.requestThought(
    'nameChild',
    a.pendingThought === null ? a : null,
    `${a.name} und ${b.name} haben ein Kind bekommen. Welchen Namen geben sie ihm?`,
    [],
    { choice: null, name: fallback, thought: `Willkommen, kleines ${fallback}.` },
    { wantsName: true, priority: 2, data: { childId: child.id, parentA: a.id, parentB: b.id } },
  );
  return child;
}

export function die(w: World, a: Agent, cause: string): void {
  const age = Math.floor(w.ageYears(a));
  w.removeAgent(a);
  w.stats.deaths++;
  const partner = a.partnerId !== null ? w.agents.get(a.partnerId) : undefined;
  if (partner) {
    partner.partnerId = null;
    partner.needs.meaning = Math.max(0, partner.needs.meaning - 0.3);
    addMemory(partner, `Hat ${a.name} verloren.`);
  }
  for (const cid of a.children) {
    const c = w.agents.get(cid);
    if (c) {
      c.needs.meaning = Math.max(0, c.needs.meaning - 0.15);
      addMemory(c, `Trauert um ${a.name}.`);
    }
  }
  // Gebäude ohne Besitzer bleiben stehen; Hütte geht an den Partner.
  for (const b of w.buildings.values()) {
    if (b.ownerId === a.id) {
      b.ownerId = partner?.id ?? null;
      w.markBuildingDirty(b);
    }
  }
  w.addChronicle('death', `${a.name} ${cause} (${age} Jahre).`);
}

// ---------------------------------------------------------------------------
// Krisen und Tagebuch
// ---------------------------------------------------------------------------

export const CRISIS_CHOICES = ['aufbrechen', 'bauen', 'zurückziehen', 'gesellschaft suchen'] as const;

function startCrisis(w: World, a: Agent): void {
  a.crisisCooldown = w.tick + DAY_TICKS * 3;
  const p = a.personality;
  const options: [string, number][] = [
    ['aufbrechen', p.curiosity],
    ['bauen', p.diligence],
    ['zurückziehen', p.melancholy],
    ['gesellschaft suchen', p.sociability],
  ];
  options.sort((x, y) => y[1] - x[1]);
  const choice = options[0][0];
  const thoughts: Record<string, string> = {
    aufbrechen: 'Vielleicht finde ich hinter dem Horizont, was mir fehlt.',
    bauen: 'Ich will etwas schaffen, das bleibt.',
    zurückziehen: 'Ich brauche Ruhe, um mich selbst wiederzufinden.',
    'gesellschaft suchen': 'Allein halte ich das nicht aus. Ich suche die anderen.',
  };
  w.requestThought(
    'crisis',
    a,
    `${a.name} steckt in einer Lebenskrise und fragt sich, wozu das alles gut ist.`,
    [...CRISIS_CHOICES],
    { choice, thought: thoughts[choice], name: null },
    { priority: 3 },
  );
}

function requestDiary(w: World, a: Agent): void {
  const last = a.memory[a.memory.length - 1];
  const n = a.needs;
  let mood = 'Ein ruhiger Tag.';
  if (n.hunger > 0.6) mood = 'Mein Magen knurrt, ich muss mehr Essen finden.';
  else if (n.loneliness > 0.6) mood = 'Ich fühle mich einsam.';
  else if (n.meaning > 0.75) mood = 'Ich bin zufrieden mit dem, was ich geschaffen habe.';
  else if (n.boredom > 0.6) mood = 'Jeder Tag gleicht dem anderen.';
  const fallback = last ? `${mood} ${last}` : mood;
  w.requestThought('diary', a, `${a.name} schreibt am Abend einen kurzen Tagebucheintrag.`, [], {
    choice: null,
    thought: fallback,
    name: null,
  }, { priority: 0 });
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
  const thought = (r.thought || req.fallback.thought).slice(0, 200);
  const choice = r.choice !== null && req.choices.includes(r.choice) ? r.choice : req.fallback.choice;
  const name = sanitizeName(r.name, 24, req.kind !== 'statue') ?? req.fallback.name;

  switch (req.kind) {
    case 'love': {
      if (!a) return;
      a.thought = thought;
      const b = w.agents.get(Number(req.data.otherId));
      if (!b) return;
      if (choice === 'gestehen' && a.partnerId === null && b.partnerId === null) {
        formCouple(w, a, b);
      } else {
        addMemory(a, `Zögerte, ${b.name} die Gefühle zu gestehen.`);
        a.loveCooldown = w.tick + DAY_TICKS * 2;
      }
      return;
    }
    case 'crisis': {
      if (!a) return;
      a.thought = thought;
      a.needs.meaning = Math.min(1, a.needs.meaning + 0.25);
      addMemory(a, `Lebenskrise – Entschluss: ${choice}.`);
      a.goal = `Entschluss: ${choice}`;
      a.task = null;
      if (choice === 'aufbrechen') a.needs.boredom = 1;
      else if (choice === 'zurückziehen') a.needs.meaning = Math.min(1, a.needs.meaning + 0.1);
      else if (choice === 'gesellschaft suchen') a.needs.loneliness = 1;
      else if (choice === 'bauen') a.personality.diligence = Math.min(1, a.personality.diligence + 0.05);
      w.addChronicle('crisis', `${a.name} steckt in einer Lebenskrise und beschließt: ${choice}. „${thought}“`);
      return;
    }
    case 'statue': {
      const b = w.buildings.get(Number(req.data.buildingId));
      if (!b) return;
      b.name = name;
      w.markBuildingDirty(b);
      const s = b.settlementId !== null ? w.settlements.get(b.settlementId) : undefined;
      if (a) a.thought = thought;
      const who = a?.name ?? 'Jemand';
      w.addChronicle('statue', `${who} enthüllt${s ? ` in ${s.name}` : ''} eine Statue für ${name}. „${thought}“`);
      if (s) {
        for (const other of w.agents.values()) {
          if (settlementOf(w, other)?.id === s.id) other.needs.meaning = Math.min(1, other.needs.meaning + 0.2);
        }
      }
      return;
    }
    case 'nameChild': {
      const child = w.agents.get(Number(req.data.childId));
      if (!child) return;
      if (name) child.name = name;
      if (a) a.thought = thought;
      const pa = w.nameOf(Number(req.data.parentA));
      const pb = w.nameOf(Number(req.data.parentB));
      w.addChronicle('birth', `${pa} und ${pb} bekommen ein Kind: ${child.name}.`);
      return;
    }
    case 'nameSettlement': {
      const s = w.settlements.get(Number(req.data.settlementId));
      if (!s) return;
      if (name && ![...w.settlements.values()].some((o) => o.id !== s.id && o.name === name)) s.name = name;
      s.announced = true;
      w.markSettlementDirty(s);
      if (a) a.thought = thought;
      w.addChronicle('settlement', `Eine Siedlung entsteht: ${s.name}.`);
      return;
    }
    case 'diary': {
      if (!a) return;
      a.thought = thought;
      return;
    }
  }
}

// ---------------------------------------------------------------------------
// Beschreibung einer Figur für Prompts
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
  return {
    name: a.name,
    ageYears: Math.floor(w.ageYears(a)),
    traits: traits || 'ausgeglichen',
    needs: needs || 'zufrieden',
    memories: a.memory.slice(-4),
  };
}
