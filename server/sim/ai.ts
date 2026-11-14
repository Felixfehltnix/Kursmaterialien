// Alltag der Figuren: Wahrnehmung, Entscheidung (Utility-AI mit Absichten vom LLM)
// und körperliche Ausführung der Aufgaben.

import { type ActionKind, type Material, MATERIALS, Terrain } from '../../shared/types.js';
import { Agent, Task, addMemory, rawFood } from './agent.js';
import {
  adjustRelation,
  defenderReflex,
  fightTask,
  fleeTask,
  giveFood,
  makePeace,
  nearestEnemy,
  raidStep,
  reactToAttack,
  relation,
  stealFrom,
  strike,
  wrong,
} from './conflict.js';
import { finishPrayer, hardship } from './faith.js';
import { failInvention, inventionOf, observe, proveInvention, requestIdea, structureNear, toolStrength } from './inventions.js';
import { NEIGHBORS4 } from './map.js';
import { healthDelta, updateNeeds } from './needs.js';
import { findPath } from './pathfinding.js';
import { foodValue } from './physics.js';
import {
  accessibleStock,
  canAfford,
  carryLimit,
  considerLove,
  converse,
  depositSurplus,
  findBuildSite,
  growAffection,
  homeOf,
  isShelter,
  joinNearbySettlement,
  maybeSpontaneousIdea,
  missingFor,
  payCost,
  requestIntent,
  unfinishedSite,
  updateProject,
  workOnBuilding,
} from './society.js';
import { type Perception, rankActions } from './utility.js';
import type { World } from './world.js';

const TALK_RADIUS = 14;
const FOOD_KINDS: ReadonlySet<ActionKind> = new Set(['eat', 'fish', 'forage']);

const dist = (ax: number, ay: number, bx: number, by: number): number => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

/** Ein Tick im Leben einer Figur. */
export function agentTick(w: World, a: Agent): void {
  const task = a.task;
  const working = task !== null && task.path !== null && task.path.length === 0 && !task.waiting && atTarget(a, task);
  const home = homeOf(w, a);
  const atHome = home !== undefined && a.x === home.x && a.y === home.y && isShelter(w, home);
  const homeStrength = atHome ? (w.inventions.get(home.inventionId)?.strength ?? 0) : 0;
  const warmth = Math.max(
    structureNear(w, a.x, a.y, 'warmth', 3),
    toolStrength(w, a, 'shelter') * 0.8,
    toolStrength(w, a, 'warmth') * 0.5,
    homeStrength * 0.5,
  );
  a.needs = updateNeeds(a.needs, a.personality, {
    action: task?.kind ?? 'idle',
    working: working || task?.kind === 'idle' || (task?.waiting ?? false),
    child: w.isChild(a),
    isNight: w.isNight,
    shelter: homeStrength,
    warmth,
    monotony: Math.min(1, Math.max(0, a.sameActionCount - 3) * 0.1),
  });
  // Schönes in der Nähe oder am Körper stiftet ein wenig Sinn
  const beauty = Math.max(structureNear(w, a.x, a.y, 'beauty', 6), toolStrength(w, a, 'beauty'));
  if (beauty > 0) a.needs.meaning = Math.min(1, a.needs.meaning + beauty * 0.0003);
  a.health = Math.max(0, Math.min(1, a.health + healthDelta(a.needs) + (warmth > 0 && w.isNight ? 0.0002 : 0)));

  if (a.intent && w.tick > a.intent.until) a.intent = null;

  // Reflexe: angegriffen werden, Angreifer im eigenen Dorf
  for (const o of w.agents.values()) {
    if (o.task?.kind === 'fight' && o.task.targetId === a.id && dist(o.x, o.y, a.x, a.y) <= 2) {
      reactToAttack(w, a, o);
      break;
    }
  }
  defenderReflex(w, a);
  // Teil eines Überfalls: auf zur fremden Siedlung
  if (a.raidId !== null && (!a.task || (a.task.kind !== 'raid' && a.task.kind !== 'fight' && a.task.kind !== 'flee'))) {
    const t = planTask(w, a, 'raid');
    if (t) a.task = t;
  }

  if (a.task && shouldInterrupt(w, a, a.task)) endTask(a, false);
  if (!a.task) decide(w, a);
  if (a.task) runTask(w, a, a.task);
  maybeSpontaneousIdea(w, a);
}

function atTarget(a: Agent, t: Task): boolean {
  return a.x === t.tx && a.y === t.ty;
}

function shouldInterrupt(w: World, a: Agent, t: Task): boolean {
  if (w.tick > t.deadline) return true;
  if (t.kind === 'flee') return false;
  // Verletzt im Kampf: fliehen
  if ((t.kind === 'fight' || t.kind === 'raid') && a.health < 0.45) {
    const foe = t.targetId !== undefined ? w.agents.get(t.targetId) : undefined;
    a.task = foe ? fleeTask(w, a, foe.x, foe.y) : null;
    if (a.raidId !== null) a.raidId = null;
    return false;
  }
  if (t.kind === 'fight') return false;
  const n = a.needs;
  if (n.hunger > 0.85 && !FOOD_KINDS.has(t.kind) && t.kind !== 'build') return true;
  if (n.energy < 0.05 && t.kind !== 'sleep' && !FOOD_KINDS.has(t.kind)) return true;
  if (t.kind === 'sleep' && n.hunger > 0.9) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Wahrnehmung und Entscheidung
// ---------------------------------------------------------------------------

function foodItems(w: World, a: Agent): number {
  let n = 0;
  for (const [id, c] of Object.entries(a.items)) if (w.inventions.get(Number(id))?.kind === 'food') n += c;
  return n;
}

/** Am dringendsten gebrauchtes Material für das Projekt. */
function neededMaterial(w: World, a: Agent): Material | null {
  const inv = inventionOf(w, a.project);
  if (!inv) return null;
  const missing = missingFor(w, a, inv);
  let best: Material | null = null;
  let most = 0;
  for (const m of MATERIALS) {
    const v = missing[m] ?? 0;
    if (v > most && a.inventory[m] < carryLimit(w, a, m)) {
      best = m;
      most = v;
    }
  }
  return best;
}

export function perceive(w: World, a: Agent): Perception {
  const child = w.isChild(a);
  if (!child) updateProject(w, a);
  const stock = accessibleStock(w, a);
  const inv = inventionOf(w, a.project);
  const missing = inv ? missingFor(w, a, inv) : {};
  const missingUnits = Object.values(missing).reduce((s, v) => s + (v ?? 0), 0);
  const affordable = inv !== undefined && missingUnits === 0;
  const site = child ? null : unfinishedSite(w, a);
  const need = neededMaterial(w, a);
  return {
    child,
    isNight: w.isNight,
    food: rawFood(a.inventory) + foodItems(w, a),
    sharedFood: stock !== null && stock.stock.fish + stock.stock.berries > 0,
    talkPartnerNearby: findTalkPartner(w, a) !== null,
    projectKind: inv?.kind ?? null,
    materialsMissing: missingUnits,
    canBuild: site !== null || (inv?.kind === 'structure' && affordable),
    canCraft: (inv?.kind === 'tool' || inv?.kind === 'food') && affordable,
    carryFull: inv !== undefined && missingUnits > 0 && need === null,
    enemyHate: child ? 0 : nearestEnemy(w, a, 8).hate,
    hungryFriendNearby: findHungryFriend(w, a) !== null,
    stealTargetNearby: findStealTarget(w, a) !== null,
    faith: a.faith,
    hardship: hardship(a),
    intent: a.intent?.action ?? null,
    lastAction: a.lastAction,
    sameActionCount: a.sameActionCount,
  };
}

function decide(w: World, a: Agent): void {
  const per = perceive(w, a);
  const ranked = rankActions(a.needs, a.personality, per, w.rng);
  // Neue Absicht beim LLM erfragen (die Figur macht derweil weiter)
  if (w.tick >= a.nextIntentTick && a.pendingThought === null && !w.isNight) {
    a.nextIntentTick = w.tick + 60;
    requestIntent(w, a, ranked[0]?.kind ?? 'idle');
  }
  for (let i = 0; i < Math.min(4, ranked.length); i++) {
    const task = planTask(w, a, ranked[i].kind);
    if (task) {
      a.task = task;
      return;
    }
  }
  a.task = planTask(w, a, 'idle');
}

function makeTask(w: World, a: Agent, kind: ActionKind, tx: number, ty: number, workTicks: number): Task | null {
  let path: [number, number][] | null;
  if (tx === a.x && ty === a.y) path = [];
  else {
    path = findPath(w.map, a.x, a.y, tx, ty);
    if (!path) return null;
  }
  return { kind, tx, ty, path, workTicks, worked: 0, deadline: w.tick + path.length * 3 + workTicks + 40 };
}

/** Plant eine konkrete Aufgabe für eine Aktion. Gibt null zurück, wenn das gerade nicht geht. */
export function planTask(w: World, a: Agent, kind: ActionKind): Task | null {
  switch (kind) {
    case 'eat': {
      if (rawFood(a.inventory) + foodItems(w, a) > 0) return makeTask(w, a, 'eat', a.x, a.y, 3);
      const s = accessibleStock(w, a);
      if (s && s.stock.fish + s.stock.berries > 0) return makeTask(w, a, 'eat', a.x, a.y, 3);
      return null;
    }
    case 'fish': {
      for (const [x, y] of nearestTiles(w, a.x, a.y, 30, 3, (x, y) => fishingSpot(w, x, y) !== null)) {
        const t = makeTask(w, a, 'fish', x, y, 10);
        if (t) {
          const spot = fishingSpot(w, x, y)!;
          t.wx = spot[0];
          t.wy = spot[1];
          return t;
        }
      }
      return null;
    }
    case 'forage':
      return firstReachable(w, a, 'forage', 25, 5, (x, y) => w.map.resourceAt(x, y) > 0 && isBerrySpot(w, x, y));
    case 'gather': {
      const want = a.intent?.action === 'gather' && a.intent.material ? a.intent.material : neededMaterial(w, a);
      if (want === 'fish') return planTask(w, a, 'fish');
      if (want === 'berries') return planTask(w, a, 'forage');
      const material: Material = want ?? w.rng.pick(['wood', 'stone', 'fiber'] as Material[]);
      if (a.inventory[material] >= carryLimit(w, a, material)) return null;
      const t = planGather(w, a, material);
      return t;
    }
    case 'sleep': {
      const home = homeOf(w, a);
      if (home && isShelter(w, home) && dist(a.x, a.y, home.x, home.y) <= 40) {
        const t = makeTask(w, a, 'sleep', home.x, home.y, 400);
        if (t) return t;
      }
      return makeTask(w, a, 'sleep', a.x, a.y, 400);
    }
    case 'talk': {
      const other = findTalkPartner(w, a);
      if (!other) return null;
      const t = makeTask(w, a, 'talk', other.x, other.y, 12);
      if (!t) return null;
      t.targetId = other.id;
      other.task = {
        kind: 'talk',
        tx: other.x,
        ty: other.y,
        path: [],
        workTicks: 12,
        worked: 0,
        deadline: w.tick + (t.path?.length ?? 0) * 2 + 25,
        targetId: a.id,
        waiting: true,
      };
      return t;
    }
    case 'explore': {
      for (let i = 0; i < 8; i++) {
        const angle = w.rng.next() * Math.PI * 2;
        const r = w.rng.int(12, 28);
        const x = Math.round(a.x + Math.cos(angle) * r);
        const y = Math.round(a.y + Math.sin(angle) * r);
        if (!w.map.passable(x, y)) continue;
        const t = makeTask(w, a, 'explore', x, y, 4);
        if (t) return t;
      }
      return null;
    }
    case 'wander': {
      for (let i = 0; i < 6; i++) {
        const x = a.x + w.rng.int(-6, 6);
        const y = a.y + w.rng.int(-6, 6);
        if (!w.map.passable(x, y)) continue;
        const t = makeTask(w, a, 'wander', x, y, 2);
        if (t) return t;
      }
      return null;
    }
    case 'idle':
      return makeTask(w, a, 'idle', a.x, a.y, w.rng.int(8, 25));
    case 'think':
      if (a.pendingThought !== null) return null;
      return makeTask(w, a, 'think', a.x, a.y, 15);
    case 'fight': {
      const target =
        a.intent?.action === 'fight' && a.intent.targetId !== undefined ? w.agents.get(a.intent.targetId) : nearestEnemy(w, a, 10).enemy;
      if (!target || w.isChild(a) || a.health < 0.35 || dist(a.x, a.y, target.x, target.y) > 25) return null;
      return fightTask(w, a, target);
    }
    case 'flee': {
      const { enemy } = nearestEnemy(w, a, 8);
      return enemy ? fleeTask(w, a, enemy.x, enemy.y) : null;
    }
    case 'steal': {
      const target =
        a.intent?.action === 'steal' && a.intent.targetId !== undefined ? w.agents.get(a.intent.targetId) : findStealTarget(w, a);
      if (!target || w.isChild(a)) return null;
      const t = makeTask(w, a, 'steal', target.x, target.y, 2);
      if (t) t.targetId = target.id;
      return t;
    }
    case 'give': {
      if (a.intent?.action === 'give' && a.intent.settlementId !== undefined) {
        const s = w.settlements.get(a.intent.settlementId);
        if (!s) return null;
        const t = makeTask(w, a, 'give', s.x, s.y, 3);
        if (t) t.buildingId = -s.id; // negative ID = Friedensbesuch bei einer Siedlung
        return t;
      }
      const target =
        a.intent?.action === 'give' && a.intent.targetId !== undefined ? w.agents.get(a.intent.targetId) : findHungryFriend(w, a);
      if (!target || rawFood(a.inventory) === 0) return null;
      const t = makeTask(w, a, 'give', target.x, target.y, 2);
      if (t) t.targetId = target.id;
      return t;
    }
    case 'raid': {
      const raid = a.raidId !== null ? w.raids.get(a.raidId) : undefined;
      const s = raid ? w.settlements.get(raid.targetSettlement) : undefined;
      if (!raid || !s) return null;
      // Ziel: ein begehbares Feld nahe der Mitte der fremden Siedlung
      for (let r = 0; r <= 4; r++) {
        for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
          if (!w.map.passable(s.x + dx, s.y + dy)) continue;
          const t = makeTask(w, a, 'raid', s.x + dx, s.y + dy, 9999);
          if (t) {
            t.deadline = raid.endTick;
            return t;
          }
        }
      }
      return null;
    }
    case 'pray': {
      if (a.faith < 0.3) return null;
      // Am liebsten an einem besonderen Ort (Statue, Treffpunkt)
      const shrine = [...w.buildings.values()]
        .filter((b) => b.progress >= 1 && dist(a.x, a.y, b.x, b.y) <= 10)
        .find((b) => {
          const p = w.inventions.get(b.inventionId)?.purpose;
          return p === 'beauty' || p === 'community';
        });
      const t = shrine ? makeTask(w, a, 'pray', shrine.x, shrine.y, 12) : null;
      if (t) {
        t.buildingId = shrine!.id;
        return t;
      }
      return makeTask(w, a, 'pray', a.x, a.y, 12);
    }
    case 'build':
      return planBuild(w, a);
    case 'craft': {
      const inv = inventionOf(w, a.project);
      if (!inv || inv.kind === 'structure' || !canAfford(w, a, inv)) return null;
      const t = makeTask(w, a, 'craft', a.x, a.y, inv.workTicks);
      if (t) t.inventionId = inv.id;
      return t;
    }
  }
}

function planGather(w: World, a: Agent, m: Material): Task | null {
  const pred =
    m === 'wood'
      ? (x: number, y: number) => w.map.terrainAt(x, y) === Terrain.Forest && w.map.resourceAt(x, y) > 0
      : m === 'stone'
        ? (x: number, y: number) => w.map.terrainAt(x, y) === Terrain.Rock && w.map.resourceAt(x, y) > 0
        : (x: number, y: number) => w.map.terrainAt(x, y) === Terrain.Grass || w.map.terrainAt(x, y) === Terrain.Sand;
  const work = m === 'stone' ? 9 : m === 'wood' ? 7 : 5;
  const t = firstReachable(w, a, 'gather', 35, work, pred);
  if (t) t.material = m;
  return t;
}

function planBuild(w: World, a: Agent): Task | null {
  const site = unfinishedSite(w, a);
  if (site) {
    const t = makeTask(w, a, 'build', site.x, site.y, 9999);
    if (t) {
      t.buildingId = site.id;
      t.deadline = w.tick + (t.path?.length ?? 0) * 3 + 600;
      return t;
    }
  }
  const inv = inventionOf(w, a.project);
  if (!inv || inv.kind !== 'structure' || !canAfford(w, a, inv)) return null;
  const spot = findBuildSite(w, a, inv);
  if (!spot) return null;
  const t = makeTask(w, a, 'build', spot[0], spot[1], 9999);
  if (!t) return null;
  payCost(w, a, inv);
  const b = w.addBuilding(inv.id, spot[0], spot[1], a.id);
  joinNearbySettlement(w, b);
  t.buildingId = b.id;
  t.inventionId = inv.id;
  t.deadline = w.tick + (t.path?.length ?? 0) * 3 + inv.workTicks * 2 + 40;
  return t;
}

function isBerrySpot(w: World, x: number, y: number): boolean {
  if (w.map.terrainAt(x, y) === Terrain.Grass) return true;
  // Beete
  const bid = w.buildingAt.get(w.map.idx(x, y));
  if (bid === undefined) return false;
  return w.inventions.get(w.buildings.get(bid)?.inventionId ?? -1)?.purpose === 'food';
}

function firstReachable(
  w: World,
  a: Agent,
  kind: ActionKind,
  radius: number,
  workTicks: number,
  pred: (x: number, y: number) => boolean,
): Task | null {
  for (const [x, y] of nearestTiles(w, a.x, a.y, radius, 3, pred)) {
    const t = makeTask(w, a, kind, x, y, workTicks);
    if (t) return t;
  }
  return null;
}

/** Sucht ringförmig um (x, y) bis zu `limit` passende Felder, nächste zuerst. */
function nearestTiles(
  w: World,
  cx: number,
  cy: number,
  radius: number,
  limit: number,
  pred: (x: number, y: number) => boolean,
): [number, number][] {
  const found: [number, number][] = [];
  for (let r = 0; r <= radius && found.length < limit; r++) {
    for (let dy = -r; dy <= r && found.length < limit; dy++) {
      for (let dx = -r; dx <= r && found.length < limit; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (w.map.inBounds(x, y) && pred(x, y)) found.push([x, y]);
      }
    }
  }
  return found;
}

function fishingSpot(w: World, x: number, y: number): [number, number] | null {
  if (!w.map.passable(x, y)) return null;
  for (const [dx, dy] of NEIGHBORS4) {
    const nx = x + dx;
    const ny = y + dy;
    if (w.map.inBounds(nx, ny) && w.map.terrainAt(nx, ny) === Terrain.Water && w.map.resourceAt(nx, ny) > 0) return [nx, ny];
  }
  return null;
}

function findHungryFriend(w: World, a: Agent): Agent | null {
  if (rawFood(a.inventory) < 2) return null;
  for (const o of w.agents.values()) {
    if (o.id === a.id || dist(a.x, a.y, o.x, o.y) > 10) continue;
    if (o.needs.hunger > 0.55 && rawFood(o.inventory) === 0 && relation(a, o.id) > 0.1) return o;
  }
  return null;
}

function findStealTarget(w: World, a: Agent): Agent | null {
  let best: Agent | null = null;
  let bestScore = 0;
  for (const o of w.agents.values()) {
    if (o.id === a.id || dist(a.x, a.y, o.x, o.y) > 10 || rawFood(o.inventory) < 2) continue;
    // Lieber bei Fremden und Ungeliebten
    const score = rawFood(o.inventory) * (1 - relation(a, o.id));
    if (score > bestScore) {
      best = o;
      bestScore = score;
    }
  }
  return best;
}

function findTalkPartner(w: World, a: Agent): Agent | null {
  // Gewollte Versöhnung geht vor
  if (a.intent?.action === 'talk' && a.intent.targetId !== undefined) {
    const t = w.agents.get(a.intent.targetId);
    if (t && dist(a.x, a.y, t.x, t.y) <= TALK_RADIUS * 2 && t.task?.kind !== 'sleep' && t.task?.kind !== 'fight') return t;
  }
  let best: Agent | null = null;
  let bestScore = -1;
  for (const o of w.agents.values()) {
    if (o.id === a.id || a.avoid.includes(o.id) || relation(a, o.id) < -0.2) continue;
    if (dist(a.x, a.y, o.x, o.y) > TALK_RADIUS) continue;
    const busy =
      o.task !== null &&
      (o.task.kind === 'sleep' || o.task.kind === 'talk' || o.task.kind === 'build' || o.task.kind === 'craft' || FOOD_KINDS.has(o.task.kind));
    if (busy) continue;
    const score = (a.relations[o.id] ?? 0) + (o.id === a.partnerId ? 0.5 : 0) + 1 / (1 + dist(a.x, a.y, o.x, o.y));
    if (score > bestScore) {
      best = o;
      bestScore = score;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Ausführung
// ---------------------------------------------------------------------------

/** Ziele, die sich bewegen (Gegner, Beschenkte, Bestohlene), werden verfolgt. */
const CHASE: ReadonlySet<ActionKind> = new Set(['fight', 'give', 'steal']);

function runTask(w: World, a: Agent, t: Task): void {
  if (t.waiting) return;

  if (CHASE.has(t.kind) && t.targetId !== undefined) {
    const o = w.agents.get(t.targetId);
    if (!o || dist(a.x, a.y, o.x, o.y) > 30) {
      endTask(a, false);
      return;
    }
    if (dist(a.x, a.y, o.x, o.y) <= 1) {
      // Angekommen: am Ziel arbeiten
      t.tx = a.x;
      t.ty = a.y;
      t.path = [];
    } else if (t.path === null || dist(o.x, o.y, t.tx, t.ty) > 1 || t.path.length === 0) {
      t.tx = o.x;
      t.ty = o.y;
      t.path = findPath(w.map, a.x, a.y, o.x, o.y, 1500);
      if (!t.path) {
        endTask(a, false);
        return;
      }
    }
    if (t.path.length > 0) {
      const [nx, ny] = t.path.shift()!;
      if (w.map.passable(nx, ny)) {
        a.x = nx;
        a.y = ny;
      }
      return;
    }
    t.worked++;
    workTick(w, a, t);
    if (a.task === t && t.worked >= t.workTicks) completeTask(w, a, t);
    return;
  }

  if (t.path === null) {
    t.path = atTarget(a, t) ? [] : findPath(w.map, a.x, a.y, t.tx, t.ty);
    if (t.path === null) {
      endTask(a, false);
      return;
    }
  }

  if (t.path.length > 0) {
    const [nx, ny] = t.path.shift()!;
    if (!w.map.passable(nx, ny)) {
      t.path = null;
      return;
    }
    a.x = nx;
    a.y = ny;
    if (t.path.length > 0) return;
    if (t.kind === 'talk') startConversation(w, a, t);
    return;
  }

  if (t.kind === 'talk' && t.worked === 0 && !conversationActive(w, a, t)) {
    startConversation(w, a, t);
    if (!a.task) return;
  }

  t.worked++;
  workTick(w, a, t);
  if (a.task === t && t.worked >= t.workTicks) completeTask(w, a, t);
}

function conversationActive(w: World, a: Agent, t: Task): boolean {
  const o = t.targetId !== undefined ? w.agents.get(t.targetId) : undefined;
  return o?.task?.kind === 'talk' && o.task.targetId === a.id && !o.task.waiting;
}

function startConversation(w: World, a: Agent, t: Task): void {
  const o = t.targetId !== undefined ? w.agents.get(t.targetId) : undefined;
  if (!o || o.task?.kind !== 'talk' || o.task.targetId !== a.id || dist(a.x, a.y, o.x, o.y) > 2) {
    endTask(a, false);
    return;
  }
  o.task.waiting = false;
  o.task.workTicks = t.workTicks;
  o.task.deadline = w.tick + t.workTicks + 5;
}

function workTick(w: World, a: Agent, t: Task): void {
  switch (t.kind) {
    case 'talk': {
      const o = t.targetId !== undefined ? w.agents.get(t.targetId) : undefined;
      if (!o || dist(a.x, a.y, o.x, o.y) > 2) {
        endTask(a, false);
        return;
      }
      growAffection(w, a, o);
      // Abwechselnd "sprechen": der Initiator in geraden, der andere in ungeraden Ticks
      const offset = t.waiting === undefined ? 1 : 2;
      if (t.worked % 4 === offset) converse(w, a, o);
      return;
    }
    case 'fight': {
      const o = t.targetId !== undefined ? w.agents.get(t.targetId) : undefined;
      if (!o) {
        endTask(a, true);
        return;
      }
      if (t.worked === 1) {
        const retaliation = o.task?.kind === 'fight' && o.task.targetId === a.id;
        if (!retaliation) {
          // Wer angegriffen wird, erinnert sich – und Zeugen ergreifen Partei
          wrong(w, o, a, 0.5, 'attack');
          reactToAttack(w, o, a);
        }
      }
      // Sanftere lassen von Besiegten ab – nur bittere Feindschaft kämpft bis zum Ende
      if (o.health < 0.3 && (a.personality.temper < 0.7 || relation(a, o.id) > -0.8)) {
        w.showBubble(a, '😤');
        endTask(a, true);
        return;
      }
      if (t.worked % 3 === 0 && strike(w, a, o)) endTask(a, true);
      return;
    }
    case 'raid': {
      const raid = a.raidId !== null ? w.raids.get(a.raidId) : undefined;
      if (!raid) {
        endTask(a, false);
        return;
      }
      raidStep(w, a, raid);
      return;
    }
    case 'sleep':
      if (a.needs.energy >= 0.995 || (a.needs.energy >= 0.92 && !w.isNight)) completeTask(w, a, t);
      return;
    case 'build': {
      const b = t.buildingId !== undefined ? w.buildings.get(t.buildingId) : undefined;
      if (!b) {
        endTask(a, false);
        return;
      }
      if (workOnBuilding(w, a, b)) completeTask(w, a, t);
      return;
    }
    default:
      return;
  }
}

function completeTask(w: World, a: Agent, t: Task): void {
  const inv = a.inventory;
  switch (t.kind) {
    case 'gather': {
      const m = t.material ?? 'wood';
      const extra = (w.rng.chance(toolStrength(w, a, 'gathering')) ? 1 : 0) + (w.rng.chance(a.personality.diligence * 0.3) ? 1 : 0);
      const amount = 1 + extra;
      // Fasern wachsen überall nach, Holz und Stein sind begrenzt
      const got = m === 'fiber' ? amount : w.map.take(t.tx, t.ty, amount);
      // Wer den letzten Rest wegschnappt, verärgert andere, die darauf aus waren
      if (m !== 'fiber' && w.map.resourceAt(t.tx, t.ty) === 0) {
        for (const o of w.agents.values()) {
          if (o.id !== a.id && o.task?.kind === 'gather' && o.task.tx === t.tx && o.task.ty === t.ty) {
            wrong(w, o, a, 0.06 + o.personality.temper * 0.06, 'competition', false);
            o.task = null;
          }
        }
      }
      inv[m] = Math.min(carryLimit(w, a, m), inv[m] + got);
      a.lastMaterial = m;
      depositSurplus(w, a);
      break;
    }
    case 'forage':
      inv.berries = Math.min(carryLimit(w, a, 'berries'), inv.berries + w.map.take(t.tx, t.ty, 2));
      a.lastMaterial = 'berries';
      break;
    case 'fish': {
      if (t.wx !== undefined && t.wy !== undefined) {
        const tool = toolStrength(w, a, 'fishing');
        const pier = structureNear(w, a.x, a.y, 'fishing', 4);
        const p = 0.25 + tool * 0.45 + pier * 0.3 + a.personality.diligence * 0.1;
        let caught = 0;
        for (let i = 0; i < (pier > 0 ? 2 : 1); i++) if (w.rng.chance(p)) caught += w.map.take(t.wx, t.wy, 1);
        inv.fish = Math.min(carryLimit(w, a, 'fish'), inv.fish + caught);
        a.lastMaterial = 'fish';
        if (caught > 0) w.showBubble(a, '🐟');
      }
      if (rawFood(inv) > 6) depositSurplus(w, a);
      break;
    }
    case 'eat':
      eat(w, a);
      break;
    case 'explore':
      a.needs.meaning = Math.min(1, a.needs.meaning + 0.03);
      if (w.rng.chance(0.2)) addMemory(a, '🧭', `Erkundete die Gegend um (${a.x}, ${a.y}).`);
      break;
    case 'think':
      if (a.pendingThought === null) {
        w.showBubble(a, '💭');
        requestIdea(w, a);
      }
      break;
    case 'craft':
      craft(w, a, t);
      break;
    case 'pray':
      finishPrayer(w, a, t.buildingId !== undefined);
      if (a.intent?.action === 'pray') a.intent = null;
      break;
    case 'steal': {
      const o = t.targetId !== undefined ? w.agents.get(t.targetId) : undefined;
      if (o) stealFrom(w, a, o);
      if (a.intent?.action === 'steal') a.intent = null;
      break;
    }
    case 'give': {
      if (t.buildingId !== undefined && t.buildingId < 0) makePeace(w, a, -t.buildingId);
      else {
        const o = t.targetId !== undefined ? w.agents.get(t.targetId) : undefined;
        if (o) giveFood(w, a, o);
      }
      if (a.intent?.action === 'give') a.intent = null;
      break;
    }
    case 'fight':
      if (a.intent?.action === 'fight') a.intent = null;
      break;
    case 'talk': {
      const o = t.targetId !== undefined ? w.agents.get(t.targetId) : undefined;
      if (o) {
        if (w.rng.chance(0.25)) addMemory(a, `💬 ${o.name}`, `Verbrachte Zeit mit ${o.name}.`);
        if (relation(a, o.id) < 0 || relation(o, a.id) < 0) {
          // Ein Gespräch unter Streitenden: Versöhnung
          adjustRelation(a, o.id, 0.25);
          adjustRelation(o, a.id, 0.2);
          a.avoid = a.avoid.filter((id) => id !== o.id);
          w.showBubble(a, '🕊️');
          if (a.intent?.targetId === o.id) a.intent = null;
        }
        if (t.waiting === undefined) considerLove(w, a, o);
      }
      break;
    }
    default:
      break;
  }
  endTask(a, true);
}

function craft(w: World, a: Agent, t: Task): void {
  const inv = inventionOf(w, t.inventionId);
  if (!inv || !canAfford(w, a, inv)) return;
  payCost(w, a, inv);
  if (inv.strength <= 0) {
    failInvention(w, a, inv);
    return;
  }
  if (inv.kind === 'food') {
    // Mit Feuer in der Nähe wird gekocht: nahrhafter
    const cooked = structureNear(w, a.x, a.y, 'warmth', 3) > 0;
    a.items[inv.id] = (a.items[inv.id] ?? 0) + (cooked ? 2 : 1);
  } else {
    a.items[inv.id] = 1;
    if (a.project === inv.id) a.project = null;
  }
  proveInvention(w, a, inv);
  observe(w, a, inv, 4, 0.25);
  a.needs.meaning = Math.min(1, a.needs.meaning + 0.1);
  addMemory(a, `${inv.emoji}✅`, `Stellte ${inv.emoji} her.`);
}

function eat(w: World, a: Agent): void {
  // Zubereitetes Essen zuerst (nahrhafter)
  for (const [id, c] of Object.entries(a.items)) {
    if (a.needs.hunger <= 0.15) break;
    const inv = w.inventions.get(Number(id));
    if (!inv || inv.kind !== 'food' || c <= 0) continue;
    let left = c;
    while (left > 0 && a.needs.hunger > 0.15) {
      left--;
      a.needs.hunger = Math.max(0, a.needs.hunger - foodValue(inv.strength, false));
    }
    if (left > 0) a.items[inv.id] = left;
    else delete a.items[inv.id];
  }
  const own = a.inventory;
  const src = rawFood(own) === 0 ? (accessibleStock(w, a)?.stock ?? own) : own;
  while (a.needs.hunger > 0.15 && src.fish + src.berries > 0) {
    if (src.fish > 0) {
      src.fish--;
      a.needs.hunger = Math.max(0, a.needs.hunger - 0.4);
    } else {
      src.berries--;
      a.needs.hunger = Math.max(0, a.needs.hunger - 0.22);
    }
  }
  // Kinder in der Nähe bekommen etwas ab
  for (const cid of a.children) {
    const c = w.agents.get(cid);
    if (!c || !w.isChild(c) || dist(a.x, a.y, c.x, c.y) > 3 || c.needs.hunger < 0.4) continue;
    if (src.fish > 0) {
      src.fish--;
      c.needs.hunger = Math.max(0, c.needs.hunger - 0.4);
    } else if (src.berries > 0) {
      src.berries--;
      c.needs.hunger = Math.max(0, c.needs.hunger - 0.22);
    }
  }
}

function endTask(a: Agent, completed: boolean): void {
  const t = a.task;
  if (!t) return;
  if (completed) {
    if (t.kind === a.lastAction) a.sameActionCount++;
    else {
      a.lastAction = t.kind;
      a.sameActionCount = 1;
    }
  }
  a.task = null;
}
