// Konflikte und Zusammenhalt: Groll, Parteinahme, Kampf, Diebstahl, Teilen,
// Reaktionen auf Unrecht, Überfälle zwischen Gruppen und Frieden.
//
// Nichts davon ist als "Krieg" vorgegeben. Die Regeln beschreiben nur, was
// körperlich passiert (Kraft, Waffen, Schutz, Verletzungen) und wie Figuren
// sich an Unrecht erinnern. Ob daraus Rache, Überfälle und Kriege werden,
// entscheiden die Figuren selbst (LLM bzw. Ersatzlogik).

import { MATERIALS, type Material, Terrain } from '../../shared/types.js';
import { Agent, Task, addMemory } from './agent.js';
import { DAY_TICKS, SETTLEMENT_RADIUS } from './config.js';
import { structureNear, toolStrength } from './inventions.js';
import { findPath } from './pathfinding.js';
import { die } from './society.js';
import type { Raid, Settlement, World } from './world.js';

/** Ab dieser Haltung gilt jemand als Feind. */
export const ENEMY = -0.35;

const dist = (ax: number, ay: number, bx: number, by: number): number => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export function relation(a: Agent, otherId: number): number {
  return a.relations[otherId] ?? 0;
}

export function adjustRelation(a: Agent, otherId: number, delta: number): void {
  if (otherId === a.id) return;
  a.relations[otherId] = clamp((a.relations[otherId] ?? 0) + delta, -1, 1);
}

function awake(a: Agent): boolean {
  return !(a.task?.kind === 'sleep' && a.task.path !== null && a.task.path.length === 0);
}

export type WrongKind = 'theft' | 'attack' | 'kill' | 'rivalry' | 'competition';

const WRONG_TEXT: Record<WrongKind, string> = {
  theft: 'hat die Figur bestohlen',
  attack: 'hat die Figur angegriffen',
  kill: 'hat einen geliebten Menschen getötet',
  rivalry: 'hat der Figur die große Liebe weggenommen',
  competition: 'hat ihr etwas vor der Nase weggeschnappt',
};

const WRONG_EMOJI: Record<WrongKind, string> = { theft: '🫳', attack: '💢', kill: '🕯️', rivalry: '💔', competition: '😠' };

/**
 * Unrecht: Das Opfer grollt dem Täter (reizbare Figuren mehr),
 * Zeugen ergreifen Partei, und das Opfer entscheidet, wie es reagiert.
 */
export function wrong(w: World, victim: Agent, offender: Agent, amount: number, kind: WrongKind, withWitnesses = true): void {
  adjustRelation(victim, offender.id, -amount * (0.6 + victim.personality.temper * 0.8));
  addMemory(victim, `${WRONG_EMOJI[kind]} ${offender.name}`, `${offender.name} ${WRONG_TEXT[kind]}.`);
  if (withWitnesses) {
    const victimGroup = w.groupOf(victim);
    for (const o of w.agents.values()) {
      if (o.id === victim.id || o.id === offender.id || !awake(o)) continue;
      if (dist(o.x, o.y, victim.x, victim.y) > 6) continue;
      const sidesWithVictim = relation(o, victim.id) >= relation(o, offender.id);
      const sameGroup = victimGroup !== null && w.groupOf(o) === victimGroup;
      adjustRelation(o, offender.id, -amount * (sidesWithVictim ? 0.45 : 0.12) * (sameGroup ? 1.3 : 1));
      if (sidesWithVictim) adjustRelation(o, victim.id, amount * 0.1);
    }
  }
  if (kind !== 'competition') requestReaction(w, victim, offender, kind);
}

// ---------------------------------------------------------------------------
// Reaktionen auf Unrecht (freier Wille)
// ---------------------------------------------------------------------------

export const REACTIONS = ['verzeihen', 'rächen', 'meiden', 'Freunde holen'] as const;

export function requestReaction(w: World, victim: Agent, offender: Agent, kind: WrongKind): void {
  if (victim.pendingThought !== null || w.tick < victim.reactionCooldown) return;
  victim.reactionCooldown = w.tick + Math.floor(DAY_TICKS / 2);
  const child = w.isChild(victim);
  const choices: string[] = child ? ['verzeihen', 'meiden'] : [...REACTIONS];
  const p = victim.personality;
  const weights: [string, number][] = [
    ['verzeihen', p.sociability * 0.5 + (1 - p.temper) * 0.5],
    ['rächen', child ? 0 : p.temper * 0.9 * victim.health],
    ['meiden', p.melancholy * 0.7 + 0.1],
    ['Freunde holen', child ? 0 : p.sociability * p.temper * 0.9],
  ];
  weights.sort((a, b) => b[1] - a[1]);
  const fallback = weights[0][0];
  const emoji: Record<string, string> = { verzeihen: '🕊️', rächen: '😤⚔️', meiden: '🙈', 'Freunde holen': '📣' };
  w.requestThought(
    'reaction',
    victim,
    `${offender.name} ${WRONG_TEXT[kind]}. Wie reagiert die Figur?`,
    choices,
    { choice: fallback, thought: emoji[fallback], idea: null, traits: null },
    { priority: 3, data: { offenderId: offender.id, kind } },
  );
}

export function applyReaction(w: World, a: Agent, choice: string | null, thought: string, offenderId: number): void {
  const offender = w.agents.get(offenderId);
  a.thought = thought;
  w.showBubble(a, thought);
  if (!offender) return;
  switch (choice) {
    case 'verzeihen':
      a.relations[offender.id] = Math.max(relation(a, offender.id), relation(a, offender.id) + 0.4);
      addMemory(a, `🕊️ ${offender.name}`, `Verzieh ${offender.name}.`);
      break;
    case 'rächen':
      a.intent = { action: 'fight', targetId: offender.id, emoji: `⚔️`, until: w.tick + Math.floor(DAY_TICKS / 2) };
      a.task = null;
      break;
    case 'meiden':
      if (!a.avoid.includes(offender.id)) a.avoid.push(offender.id);
      if (a.avoid.length > 5) a.avoid.shift();
      break;
    case 'Freunde holen':
      for (const f of w.agents.values()) {
        if (f.id === a.id || f.id === offender.id || relation(f, a.id) < 0.4) continue;
        if (dist(f.x, f.y, a.x, a.y) > 15) continue;
        adjustRelation(f, offender.id, -0.25);
        w.showBubble(f, '📣');
        if (!w.isChild(f) && f.personality.temper > 0.5 && f.health > 0.5) {
          f.intent = { action: 'fight', targetId: offender.id, emoji: '⚔️', until: w.tick + Math.floor(DAY_TICKS / 3) };
        }
      }
      break;
  }
}

// ---------------------------------------------------------------------------
// Kampf (Physik)
// ---------------------------------------------------------------------------

export function weaponStrength(w: World, a: Agent): number {
  return Math.max(toolStrength(w, a, 'weapon'), toolStrength(w, a, 'gathering') * 0.6);
}

export function shieldStrength(w: World, a: Agent): number {
  return toolStrength(w, a, 'defense');
}

/** Schutz durch Palisaden der eigenen Siedlung, wenn man sich darin aufhält. */
export function wallStrength(w: World, a: Agent): number {
  const g = w.groupOf(a);
  const s = g !== null ? w.settlements.get(g) : undefined;
  if (!s || dist(a.x, a.y, s.x, s.y) > SETTLEMENT_RADIUS * 1.5) return 0;
  return structureNear(w, s.x, s.y, 'defense', SETTLEMENT_RADIUS * 1.5);
}

/** Körperliche Kraft: Alter, Energie, Gesundheit und Waffe. */
export function strength(w: World, a: Agent): number {
  const age = w.ageYears(a);
  const base = w.isChild(a) ? 0.3 : age > 60 ? 0.55 : 1;
  return base * (0.5 + a.needs.energy * 0.5) * (0.6 + a.health * 0.4) * (1 + weaponStrength(w, a) * 0.8);
}

/** Mut entscheidet über Gegenwehr oder Flucht. */
export function courage(w: World, a: Agent): number {
  if (w.isChild(a)) return 0;
  return (1 - a.personality.melancholy) * 0.35 + a.personality.temper * 0.45 + a.health * 0.3 + weaponStrength(w, a) * 0.2;
}

/** Ein Schlag. Gibt true zurück, wenn das Ziel daran stirbt. */
export function strike(w: World, attacker: Agent, target: Agent): boolean {
  attacker.needs.energy = Math.max(0, attacker.needs.energy - 0.01);
  const sa = strength(w, attacker);
  const st = strength(w, target);
  const hit = w.rng.chance(clamp(0.5 + (sa - st) * 0.25, 0.15, 0.9));
  w.showBubble(attacker, '⚔️');
  if (!hit) {
    w.showBubble(target, '🛡️');
    return false;
  }
  const dmg = (0.04 + 0.05 * sa) * (1 - shieldStrength(w, target) * 0.5) * (1 - wallStrength(w, target) * 0.4);
  target.health = Math.max(0, target.health - dmg);
  w.showBubble(target, '💢');
  if (target.health <= 0) {
    kill(w, attacker, target);
    return true;
  }
  return false;
}

/** Wird jemand angegriffen, wehrt er sich oder flieht (Reflex). */
export function reactToAttack(w: World, victim: Agent, attacker: Agent): void {
  if (victim.task?.kind === 'fight' && victim.task.targetId === attacker.id) return;
  if (victim.task?.kind === 'flee') return;
  if (courage(w, victim) > 0.6 && victim.health > 0.4) victim.task = fightTask(w, victim, attacker);
  else victim.task = fleeTask(w, victim, attacker.x, attacker.y);
}

export function fightTask(w: World, a: Agent, target: Agent): Task {
  return {
    kind: 'fight',
    tx: target.x,
    ty: target.y,
    path: null,
    workTicks: 30,
    worked: 0,
    deadline: w.tick + 160,
    targetId: target.id,
  };
}

/** Weglaufen: weg vom Angreifer, möglichst Richtung Zuhause. */
export function fleeTask(w: World, a: Agent, fromX: number, fromY: number): Task | null {
  const home = a.homeId !== null ? w.buildings.get(a.homeId) : undefined;
  const candidates: [number, number][] = [];
  if (home && dist(home.x, home.y, fromX, fromY) > dist(a.x, a.y, fromX, fromY)) candidates.push([home.x, home.y]);
  const dx = Math.sign(a.x - fromX) || (w.rng.chance(0.5) ? 1 : -1);
  const dy = Math.sign(a.y - fromY) || (w.rng.chance(0.5) ? 1 : -1);
  for (let r = 10; r >= 4; r -= 3) candidates.push([a.x + dx * r, a.y + dy * r], [a.x + dx * r, a.y], [a.x, a.y + dy * r]);
  for (const [x, y] of candidates) {
    if (!w.map.passable(x, y)) continue;
    const path = findPath(w.map, a.x, a.y, x, y, 1500);
    if (!path) continue;
    w.showBubble(a, '😱');
    return { kind: 'flee', tx: x, ty: y, path, workTicks: 2, worked: 0, deadline: w.tick + path.length * 2 + 10 };
  }
  return null;
}

/** Tod im Kampf: Familie, Freunde und Gruppe des Opfers grollen dem Täter. */
export function kill(w: World, killer: Agent, victim: Agent): void {
  const victimGroup = w.groupOf(victim);
  for (const o of w.agents.values()) {
    if (o.id === killer.id || o.id === victim.id) continue;
    const close = relation(o, victim.id) > 0.3 || victim.children.includes(o.id) || victim.parents.includes(o.id);
    const sameGroup = victimGroup !== null && w.groupOf(o) === victimGroup;
    const sawIt = dist(o.x, o.y, victim.x, victim.y) <= 6 && awake(o);
    if (close) wrong(w, o, killer, 0.8, 'kill', false);
    else if (sameGroup || sawIt) adjustRelation(o, killer.id, -0.35);
  }
  addMemory(killer, `⚔️🕯️ ${victim.name}`, `Tötete ${victim.name} im Kampf.`);
  // Wer sanft ist, trägt schwer daran
  killer.needs.meaning = Math.max(0, killer.needs.meaning - 0.3 * (1 - killer.personality.temper));
  w.stats.killed++;
  w.log(`⚔️ ${killer.name} tötet ${victim.name}`);
  die(w, victim, 'Kampf');
}

// ---------------------------------------------------------------------------
// Diebstahl und Teilen
// ---------------------------------------------------------------------------

const FOOD: Material[] = ['fish', 'berries'];

/** Nimmt bis zu `max` Einheiten (Essen zuerst) aus einem Vorrat. */
function takeFrom(src: Record<Material, number>, dst: Record<Material, number>, max: number, foodFirst: boolean): number {
  let taken = 0;
  const order = foodFirst ? [...FOOD, ...MATERIALS.filter((m) => !FOOD.includes(m))] : [...MATERIALS].sort((x, y) => src[y] - src[x]);
  for (const m of order) {
    while (taken < max && src[m] > 0) {
      src[m]--;
      dst[m]++;
      taken++;
    }
  }
  return taken;
}

/** Diebstahl bei einer Figur. Gibt die erbeutete Menge zurück. */
export function stealFrom(w: World, thief: Agent, victim: Agent): number {
  const loot = takeFrom(victim.inventory, thief.inventory, 2, thief.needs.hunger > 0.4);
  if (loot === 0) return 0;
  const victimNotices = w.rng.chance(awake(victim) ? 0.6 : 0.15);
  if (victimNotices) wrong(w, victim, thief, 0.35, 'theft');
  else noticeByWitnesses(w, thief, 0.15);
  w.showBubble(thief, '🫳');
  return loot;
}

/** Diebstahl aus dem Vorrat einer fremden Siedlung. */
export function stealFromStock(w: World, thief: Agent, s: Settlement): number {
  const loot = takeFrom(s.stock, thief.inventory, 3, thief.needs.hunger > 0.4);
  if (loot > 0) {
    noticeByWitnesses(w, thief, 0.2);
    w.showBubble(thief, '🫳');
  }
  return loot;
}

function noticeByWitnesses(w: World, thief: Agent, amount: number): void {
  for (const o of w.agents.values()) {
    if (o.id === thief.id || !awake(o) || dist(o.x, o.y, thief.x, thief.y) > 5) continue;
    if (w.rng.chance(0.5)) {
      adjustRelation(o, thief.id, -amount);
      w.showBubble(o, '😠');
    }
  }
}

/** Teilen: Essen abgeben stärkt Bindungen – auch bei Zuschauern. */
export function giveFood(w: World, giver: Agent, receiver: Agent): boolean {
  let given = 0;
  for (const m of FOOD) {
    while (given < 2 && giver.inventory[m] > 0) {
      giver.inventory[m]--;
      receiver.inventory[m]++;
      given++;
    }
  }
  if (given === 0) return false;
  adjustRelation(receiver, giver.id, 0.15);
  adjustRelation(giver, receiver.id, 0.05);
  for (const o of w.agents.values()) {
    if (o.id !== giver.id && o.id !== receiver.id && dist(o.x, o.y, giver.x, giver.y) <= 5) adjustRelation(o, giver.id, 0.03);
  }
  w.showBubble(giver, '🎁');
  w.showBubble(receiver, '😊');
  addMemory(receiver, `🎁 ${giver.name}`, `${giver.name} teilte Essen.`);
  return true;
}

// ---------------------------------------------------------------------------
// Gruppen, Überfälle, Frieden
// ---------------------------------------------------------------------------

export function membersOf(w: World, group: number): Agent[] {
  const out: Agent[] = [];
  for (const a of w.agents.values()) if (w.groupOf(a) === group) out.push(a);
  return out;
}

/** Durchschnittliche Haltung der einen Gruppe gegenüber der anderen. */
export function groupFeeling(w: World, from: number, to: number): number {
  const A = membersOf(w, from);
  const B = membersOf(w, to);
  if (!A.length || !B.length) return 0;
  let sum = 0;
  for (const a of A) for (const b of B) sum += relation(a, b.id);
  return sum / (A.length * B.length);
}

/** Schlimmster persönlicher Groll einer Figur gegen jemanden aus einer Gruppe (0 = keiner). */
export function worstToward(w: World, a: Agent, group: number): number {
  let worst = 0;
  for (const o of membersOf(w, group)) worst = Math.min(worst, relation(a, o.id));
  return worst;
}

/** Ein Anführer ruft zum Überfall auf; wer mitzieht, entscheidet die eigene Haltung. */
export function startRaid(w: World, leader: Agent, targetSettlement: number): Raid | null {
  const target = w.settlements.get(targetSettlement);
  const from = w.groupOf(leader);
  if (!target || from === targetSettlement) return null;
  const feeling = from !== null ? groupFeeling(w, from, targetSettlement) : -0.5;
  const members = [leader.id];
  for (const o of w.agents.values()) {
    if (o.id === leader.id || w.isChild(o) || o.health < 0.5 || o.raidId !== null) continue;
    if (from === null || w.groupOf(o) !== from || dist(o.x, o.y, leader.x, leader.y) > 20) continue;
    const angry = (feeling < -0.1 || worstToward(w, o, targetSettlement) < -0.2) && o.personality.temper > 0.3;
    const loyal = relation(o, leader.id) > 0.45 && o.personality.temper > 0.2;
    if (angry || loyal) members.push(o.id);
  }
  // Allein zieht niemand in einen Überfall
  if (members.length < 2) {
    w.showBubble(leader, '🚩❓');
    return null;
  }
  const raid: Raid = {
    id: w.nextIds.raid++,
    leaderId: leader.id,
    fromSettlement: from,
    targetSettlement,
    members,
    startTick: w.tick,
    endTick: w.tick + Math.floor(DAY_TICKS * 0.6),
  };
  w.raids.set(raid.id, raid);
  for (const id of members) {
    const m = w.agents.get(id)!;
    m.raidId = raid.id;
    m.task = null;
    m.intent = { action: 'raid', settlementId: targetSettlement, emoji: '🚩', until: raid.endTick };
    w.showBubble(m, '🚩⚔️');
  }
  w.log(`🚩 ${leader.name} führt ${members.length} gegen ${target.name}`);
  return raid;
}

/** Beendet abgelaufene Überfälle. */
export function updateRaids(w: World): void {
  for (const raid of [...w.raids.values()]) {
    raid.members = raid.members.filter((id) => w.agents.get(id)?.raidId === raid.id);
    if (w.tick < raid.endTick && raid.members.length > 0 && w.settlements.has(raid.targetSettlement)) continue;
    for (const id of raid.members) {
      const m = w.agents.get(id);
      if (!m) continue;
      m.raidId = null;
      if (m.intent?.action === 'raid') m.intent = null;
      if (m.task?.kind === 'raid') m.task = null;
    }
    w.raids.delete(raid.id);
  }
}

/** Ziel eines Angreifers an der fremden Siedlung: Verteidiger, Vorrat oder Bauwerk. */
export function raidStep(w: World, a: Agent, raid: Raid): void {
  const s = w.settlements.get(raid.targetSettlement);
  if (!s) return;
  // Verteidiger in der Nähe? Dann kämpfen.
  let foe: Agent | null = null;
  let best = 7;
  for (const o of w.agents.values()) {
    if (w.groupOf(o) !== raid.targetSettlement) continue;
    const d = dist(a.x, a.y, o.x, o.y);
    if (d < best) {
      best = d;
      foe = o;
    }
  }
  if (foe) {
    a.task = fightTask(w, a, foe);
    return;
  }
  if (w.tick % 5 !== 0) return;
  if (s.stock.wood + s.stock.stone + s.stock.fiber + s.stock.fish + s.stock.berries > 0) {
    stealFromStock(w, a, s);
    return;
  }
  // Sonst ein Bauwerk beschädigen
  for (const b of w.buildings.values()) {
    if (b.settlementId !== s.id || dist(a.x, a.y, b.x, b.y) > 3) continue;
    b.progress = Math.max(0, b.progress - 0.04);
    w.markBuildingDirty(b);
    w.showBubble(a, '🔨💥');
    if (b.progress <= 0) w.removeBuilding(b);
    return;
  }
}

/** Reflex der Bewohner, wenn Angreifer im Dorf sind. */
export function defenderReflex(w: World, a: Agent): void {
  if (w.raids.size === 0 || a.task?.kind === 'fight' || a.task?.kind === 'flee' || a.raidId !== null) return;
  const g = w.groupOf(a);
  if (g === null) return;
  for (const raid of w.raids.values()) {
    if (raid.targetSettlement !== g) continue;
    for (const id of raid.members) {
      const r = w.agents.get(id);
      if (!r || dist(r.x, r.y, a.x, a.y) > 6) continue;
      if (courage(w, a) > 0.5 && a.health > 0.4) a.task = fightTask(w, a, r);
      else a.task = fleeTask(w, a, r.x, r.y);
      return;
    }
  }
}

/** Frieden: Wer mit Gaben kommt, mildert den Groll beider Gruppen. */
export function makePeace(w: World, a: Agent, settlementId: number): void {
  const own = w.groupOf(a);
  const them = membersOf(w, settlementId);
  const us = own !== null ? membersOf(w, own) : [a];
  const receiver = them.sort((x, y) => dist(x.x, x.y, a.x, a.y) - dist(y.x, y.y, a.x, a.y))[0];
  const gift = receiver ? giveFood(w, a, receiver) : false;
  const amount = gift ? 0.25 : 0.12;
  for (const x of us) for (const y of them) {
    adjustRelation(x, y.id, amount);
    adjustRelation(y, x.id, amount);
  }
  w.showBubble(a, '🕊️');
  if (receiver) w.showBubble(receiver, '🕊️');
  w.log(`🕊️ ${a.name} sucht Frieden mit ${w.settlements.get(settlementId)?.name ?? '?'}`);
}

/** Neu anfangen: ein freier Ort weit weg von allen Siedlungen. */
export function chooseNewStart(w: World, a: Agent): boolean {
  for (let i = 0; i < 25; i++) {
    const angle = w.rng.next() * Math.PI * 2;
    const r = w.rng.int(18, 32);
    const x = Math.round(a.x + Math.cos(angle) * r);
    const y = Math.round(a.y + Math.sin(angle) * r);
    if (!w.map.inBounds(x, y) || !w.map.passable(x, y) || w.map.terrainAt(x, y) !== Terrain.Grass) continue;
    if ([...w.settlements.values()].some((s) => dist(x, y, s.x, s.y) < 16)) continue;
    a.pioneerSite = [x, y];
    addMemory(a, '🧳', 'Beschloss, fortzuziehen und neu anzufangen.');
    w.showBubble(a, '🧳🌄');
    return true;
  }
  return false;
}

/** Stärkste Feindschaft in der Nähe (0 = keine, 1 = Todfeind) und wer es ist. */
export function nearestEnemy(w: World, a: Agent, radius: number): { enemy: Agent | null; hate: number } {
  let enemy: Agent | null = null;
  let hate = 0;
  for (const o of w.agents.values()) {
    if (o.id === a.id || dist(a.x, a.y, o.x, o.y) > radius) continue;
    const r = relation(a, o.id);
    if (r < ENEMY && -r > hate) {
      hate = -r;
      enemy = o;
    }
  }
  return { enemy, hate };
}
