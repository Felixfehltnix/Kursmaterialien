// Alltag der Figuren: Wahrnehmung, Entscheidung (Utility-AI) und Ausführung von Aufgaben.

import { type ActionKind, BUILDING_LABELS, type BuildingKind, Terrain } from '../../shared/types.js';
import { Agent, Task, addMemory, foodCount } from './agent.js';
import { NEIGHBORS4 } from './map.js';
import { healthDelta, updateNeeds } from './needs.js';
import { findPath } from './pathfinding.js';
import {
  BUILDING_COST,
  CARRY,
  accessibleStock,
  canAfford,
  considerLove,
  depositSurplus,
  desiredBuilding,
  findBuildSite,
  growAffection,
  joinNearbySettlement,
  missingFor,
  payCost,
  unfinishedSite,
  workOnBuilding,
} from './society.js';
import { type Perception, rankActions } from './utility.js';
import type { World } from './world.js';

const TALK_RADIUS = 14;
const FOOD_KINDS: ReadonlySet<ActionKind> = new Set(['eat', 'fish', 'forage']);

const dist = (ax: number, ay: number, bx: number, by: number): number => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

/** Ein Tick im Leben einer Figur. */
export function agentTick(w: World, a: Agent): void {
  // Bedürfnisse und Gesundheit
  const task = a.task;
  const working = task !== null && task.path !== null && task.path.length === 0 && !task.waiting && atTarget(a, task);
  const home = a.homeId !== null ? w.buildings.get(a.homeId) : undefined;
  a.needs = updateNeeds(a.needs, a.personality, {
    action: task?.kind ?? 'idle',
    working: working || (task?.kind === 'idle') || (task?.waiting ?? false),
    child: w.isChild(a),
    inHut: home !== undefined && home.progress >= 1 && a.x === home.x && a.y === home.y,
    nearFire: nearFire(w, a),
    monotony: Math.min(1, Math.max(0, a.sameActionCount - 3) * 0.1),
  });
  a.health = Math.max(0, Math.min(1, a.health + healthDelta(a.needs)));

  if (a.task && shouldInterrupt(w, a, a.task)) endTask(w, a, false);
  if (!a.task) decide(w, a);
  if (a.task) runTask(w, a, a.task);
}

function atTarget(a: Agent, t: Task): boolean {
  return a.x === t.tx && a.y === t.ty;
}

function nearFire(w: World, a: Agent): boolean {
  for (const b of w.buildings.values()) {
    if (b.kind === 'campfire' && b.progress >= 1 && dist(a.x, a.y, b.x, b.y) <= 3) return true;
  }
  return false;
}

function shouldInterrupt(w: World, a: Agent, t: Task): boolean {
  if (w.tick > t.deadline) return true;
  const n = a.needs;
  if (n.hunger > 0.85 && !FOOD_KINDS.has(t.kind) && t.kind !== 'build') return true;
  if (n.energy < 0.05 && t.kind !== 'sleep' && !FOOD_KINDS.has(t.kind)) return true;
  if (t.kind === 'sleep' && n.hunger > 0.9) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Entscheidung
// ---------------------------------------------------------------------------

export function perceive(w: World, a: Agent): Perception {
  const child = w.isChild(a);
  const stock = accessibleStock(w, a);
  const want = child ? null : desiredBuilding(w, a);
  const missing = want ? missingFor(w, a, want) : { wood: 0, stone: 0 };
  const site = child ? null : unfinishedSite(w, a);
  return {
    child,
    isNight: w.isNight,
    food: foodCount(a.inventory),
    sharedFood: stock !== null && stock.stock.fish + stock.stock.berries > 0,
    talkPartnerNearby: findTalkPartner(w, a) !== null,
    canBuild: site !== null || (want !== null && canAfford(w, a, want)),
    woodNeeded: missing.wood,
    stoneNeeded: missing.stone,
    woodFull: a.inventory.wood >= CARRY.wood,
    stoneFull: a.inventory.stone >= CARRY.stone,
    lastAction: a.lastAction,
    sameActionCount: a.sameActionCount,
  };
}

function decide(w: World, a: Agent): void {
  const ranked = rankActions(a.needs, a.personality, perceive(w, a), w.rng);
  // Die besten Optionen nacheinander versuchen, bis sich eine planen lässt.
  for (let i = 0; i < Math.min(4, ranked.length); i++) {
    const task = planTask(w, a, ranked[i].kind);
    if (task) {
      a.task = task;
      return;
    }
  }
  a.task = planTask(w, a, 'idle');
}

function makeTask(w: World, a: Agent, kind: ActionKind, tx: number, ty: number, workTicks: number, goal: string): Task | null {
  let path: [number, number][] | null;
  if (tx === a.x && ty === a.y) path = [];
  else {
    path = findPath(w.map, a.x, a.y, tx, ty);
    if (!path) return null;
  }
  a.goal = goal;
  return {
    kind,
    tx,
    ty,
    path,
    workTicks,
    worked: 0,
    deadline: w.tick + path.length * 3 + workTicks + 40,
  };
}

/** Plant eine konkrete Aufgabe für eine Aktion. Gibt null zurück, wenn das nicht möglich ist. */
export function planTask(w: World, a: Agent, kind: ActionKind): Task | null {
  switch (kind) {
    case 'eat': {
      if (foodCount(a.inventory) > 0) return makeTask(w, a, 'eat', a.x, a.y, 3, 'etwas essen');
      const s = accessibleStock(w, a);
      if (s && s.stock.fish + s.stock.berries > 0) return makeTask(w, a, 'eat', a.x, a.y, 3, 'aus dem Lager essen');
      return null;
    }
    case 'fish': {
      for (const [x, y] of nearestTiles(w, a.x, a.y, 30, 3, (x, y) => fishingSpot(w, x, y) !== null)) {
        const t = makeTask(w, a, 'fish', x, y, 10, 'fischen gehen');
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
      return firstReachable(w, a, 'forage', 25, 5, 'Beeren pflücken', (x, y) => w.map.terrainAt(x, y) === Terrain.Grass && w.map.resourceAt(x, y) > 0);
    case 'gatherWood': {
      const want = desiredBuilding(w, a);
      const goal = want ? `Holz sammeln für ${artikel(want)}` : 'Holz sammeln';
      return firstReachable(w, a, 'gatherWood', 30, 7, goal, (x, y) => w.map.terrainAt(x, y) === Terrain.Forest && w.map.resourceAt(x, y) > 0);
    }
    case 'gatherStone': {
      const want = desiredBuilding(w, a);
      const goal = want ? `Steine sammeln für ${artikel(want)}` : 'Steine sammeln';
      return firstReachable(w, a, 'gatherStone', 35, 9, goal, (x, y) => w.map.terrainAt(x, y) === Terrain.Rock && w.map.resourceAt(x, y) > 0);
    }
    case 'sleep': {
      const home = a.homeId !== null ? w.buildings.get(a.homeId) : undefined;
      if (home && home.progress >= 1 && dist(a.x, a.y, home.x, home.y) <= 40) {
        const t = makeTask(w, a, 'sleep', home.x, home.y, 400, 'nach Hause, schlafen');
        if (t) return t;
      }
      return makeTask(w, a, 'sleep', a.x, a.y, 400, 'unter freiem Himmel schlafen');
    }
    case 'talk': {
      const other = findTalkPartner(w, a);
      if (!other) return null;
      const t = makeTask(w, a, 'talk', other.x, other.y, 10, `mit ${other.name} reden`);
      if (!t) return null;
      t.targetId = other.id;
      // Der andere wartet auf uns.
      other.task = {
        kind: 'talk',
        tx: other.x,
        ty: other.y,
        path: [],
        workTicks: 10,
        worked: 0,
        deadline: w.tick + (t.path?.length ?? 0) * 2 + 25,
        targetId: a.id,
        waiting: true,
      };
      other.goal = `wartet auf ${a.name}`;
      return t;
    }
    case 'explore': {
      for (let i = 0; i < 8; i++) {
        const angle = w.rng.next() * Math.PI * 2;
        const r = w.rng.int(12, 28);
        const x = Math.round(a.x + Math.cos(angle) * r);
        const y = Math.round(a.y + Math.sin(angle) * r);
        if (!w.map.passable(x, y)) continue;
        const t = makeTask(w, a, 'explore', x, y, 4, 'die Gegend erkunden');
        if (t) return t;
      }
      return null;
    }
    case 'wander': {
      for (let i = 0; i < 6; i++) {
        const x = a.x + w.rng.int(-6, 6);
        const y = a.y + w.rng.int(-6, 6);
        if (!w.map.passable(x, y)) continue;
        const t = makeTask(w, a, 'wander', x, y, 2, 'umherschlendern');
        if (t) return t;
      }
      return null;
    }
    case 'idle':
      return makeTask(w, a, 'idle', a.x, a.y, w.rng.int(8, 25), 'ausruhen und nachdenken');
    case 'build':
      return planBuild(w, a);
  }
}

function planBuild(w: World, a: Agent): Task | null {
  const site = unfinishedSite(w, a);
  if (site) {
    const t = makeTask(w, a, 'build', site.x, site.y, 9999, `an ${artikel(site.kind)} bauen`);
    if (t) {
      t.buildingId = site.id;
      return t;
    }
  }
  const want = desiredBuilding(w, a);
  if (!want || !canAfford(w, a, want)) return null;
  const spot = findBuildSite(w, a, want);
  if (!spot) return null;
  const t = makeTask(w, a, 'build', spot[0], spot[1], 9999, `${artikel(want)} bauen`);
  if (!t) return null;
  payCost(w, a, want);
  const b = w.addBuilding(want, spot[0], spot[1], a.id);
  joinNearbySettlement(w, b);
  t.buildingId = b.id;
  t.buildKind = want;
  t.deadline = w.tick + (t.path?.length ?? 0) * 3 + BUILDING_COST[want].ticks * 2 + 40;
  return t;
}

function artikel(kind: BuildingKind): string {
  const label = BUILDING_LABELS[kind];
  return kind === 'hut' || kind === 'campfire' || kind === 'statue' ? `eine ${label}` : `einen ${label}`;
}

function firstReachable(
  w: World,
  a: Agent,
  kind: ActionKind,
  radius: number,
  workTicks: number,
  goal: string,
  pred: (x: number, y: number) => boolean,
): Task | null {
  for (const [x, y] of nearestTiles(w, a.x, a.y, radius, 3, pred)) {
    const t = makeTask(w, a, kind, x, y, workTicks, goal);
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

/** Wasserfeld mit Fischen neben einem begehbaren Feld, oder null. */
function fishingSpot(w: World, x: number, y: number): [number, number] | null {
  if (!w.map.passable(x, y)) return null;
  for (const [dx, dy] of NEIGHBORS4) {
    const nx = x + dx;
    const ny = y + dy;
    if (w.map.inBounds(nx, ny) && w.map.terrainAt(nx, ny) === Terrain.Water && w.map.resourceAt(nx, ny) > 0) return [nx, ny];
  }
  return null;
}

function findTalkPartner(w: World, a: Agent): Agent | null {
  let best: Agent | null = null;
  let bestScore = -1;
  for (const o of w.agents.values()) {
    if (o.id === a.id) continue;
    if (dist(a.x, a.y, o.x, o.y) > TALK_RADIUS) continue;
    const busy = o.task !== null && (o.task.kind === 'sleep' || o.task.kind === 'talk' || o.task.kind === 'build' || FOOD_KINDS.has(o.task.kind));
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

function runTask(w: World, a: Agent, t: Task): void {
  if (t.waiting) return; // Gesprächspartner ist unterwegs zu uns

  if (t.path === null) {
    t.path = atTarget(a, t) ? [] : findPath(w.map, a.x, a.y, t.tx, t.ty);
    if (t.path === null) {
      endTask(w, a, false);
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
    // Angekommen: beim Reden den wartenden Partner aktivieren.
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
    endTask(w, a, false);
    return;
  }
  o.task.waiting = false;
  o.task.workTicks = t.workTicks;
  o.task.deadline = w.tick + t.workTicks + 5;
  o.goal = `mit ${a.name} reden`;
}

/** Wirkung einer Tätigkeit pro Arbeitstick. */
function workTick(w: World, a: Agent, t: Task): void {
  switch (t.kind) {
    case 'talk': {
      const o = t.targetId !== undefined ? w.agents.get(t.targetId) : undefined;
      if (!o || dist(a.x, a.y, o.x, o.y) > 2) {
        endTask(w, a, false);
        return;
      }
      growAffection(w, a, o, nearFire(w, a));
      return;
    }
    case 'sleep': {
      // Aufwachen, wenn ausgeruht (nachts länger schlafen).
      if (a.needs.energy >= 0.995 || (a.needs.energy >= 0.92 && !w.isNight)) completeTask(w, a, t);
      return;
    }
    case 'build': {
      const b = t.buildingId !== undefined ? w.buildings.get(t.buildingId) : undefined;
      if (!b) {
        endTask(w, a, false);
        return;
      }
      if (workOnBuilding(w, a, b)) completeTask(w, a, t);
      return;
    }
    default:
      return;
  }
}

/** Wirkung beim Abschluss einer Tätigkeit. */
function completeTask(w: World, a: Agent, t: Task): void {
  const inv = a.inventory;
  switch (t.kind) {
    case 'gatherWood': {
      inv.wood += w.map.take(t.tx, t.ty, yieldOf(w, a));
      depositSurplus(w, a);
      break;
    }
    case 'gatherStone': {
      inv.stone += w.map.take(t.tx, t.ty, yieldOf(w, a));
      depositSurplus(w, a);
      break;
    }
    case 'forage': {
      inv.berries += w.map.take(t.tx, t.ty, 2);
      break;
    }
    case 'fish': {
      if (t.wx !== undefined && t.wy !== undefined) {
        const dock = [...w.buildings.values()].some((b) => b.kind === 'dock' && b.progress >= 1 && dist(a.x, a.y, b.x, b.y) <= 4);
        const p = 0.45 + a.personality.diligence * 0.2 + (dock ? 0.3 : 0);
        let caught = 0;
        for (let i = 0; i < (dock ? 2 : 1); i++) if (w.rng.chance(p)) caught += w.map.take(t.wx, t.wy, 1);
        inv.fish += caught;
        if (caught > 0 && inv.fish >= 3 && w.rng.chance(0.15)) addMemory(a, 'Hatte einen guten Fang am Wasser.');
      }
      if (inv.fish + inv.berries > CARRY.food) depositSurplus(w, a);
      break;
    }
    case 'eat':
      eat(w, a);
      break;
    case 'explore': {
      a.needs.meaning = Math.min(1, a.needs.meaning + 0.03);
      if (w.rng.chance(0.2)) addMemory(a, `Erkundete die Gegend um (${a.x}, ${a.y}).`);
      break;
    }
    case 'talk': {
      const o = t.targetId !== undefined ? w.agents.get(t.targetId) : undefined;
      if (o) {
        if (w.rng.chance(0.25)) addMemory(a, `Hat lange mit ${o.name} geredet.`);
        // Nur der Initiator (der gelaufen ist) prüft auf Liebe.
        if (t.waiting === undefined) considerLove(w, a, o);
      }
      break;
    }
    case 'build': {
      const b = t.buildingId !== undefined ? w.buildings.get(t.buildingId) : undefined;
      if (b && b.progress >= 1) a.goal = '';
      break;
    }
    default:
      break;
  }
  endTask(w, a, true);
}

/** Sammelertrag: 1, fleißige Figuren schaffen manchmal 2. */
function yieldOf(w: World, a: Agent): number {
  return w.rng.chance(a.personality.diligence * 0.5) ? 2 : 1;
}

function eat(w: World, a: Agent): void {
  const inv = a.inventory;
  const stock = foodCount(inv) === 0 ? accessibleStock(w, a)?.stock : undefined;
  const src = stock ?? inv;
  while (a.needs.hunger > 0.15 && src.fish + src.berries > 0) {
    if (src.fish > 0) {
      src.fish--;
      a.needs.hunger = Math.max(0, a.needs.hunger - 0.45);
    } else {
      src.berries--;
      a.needs.hunger = Math.max(0, a.needs.hunger - 0.22);
    }
  }
  // Kinder in der Nähe bekommen etwas ab.
  for (const cid of a.children) {
    const c = w.agents.get(cid);
    if (!c || !w.isChild(c) || dist(a.x, a.y, c.x, c.y) > 3 || c.needs.hunger < 0.4) continue;
    if (src.fish > 0) {
      src.fish--;
      c.needs.hunger = Math.max(0, c.needs.hunger - 0.45);
    } else if (src.berries > 0) {
      src.berries--;
      c.needs.hunger = Math.max(0, c.needs.hunger - 0.22);
    }
  }
}

function endTask(_w: World, a: Agent, completed: boolean): void {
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
