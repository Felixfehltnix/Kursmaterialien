// Der Spielserver ist die einzige Instanz, die den Zustand ändert.
// Clients schicken nur Wünsche (laufen, angreifen, …); der Server prüft und entscheidet.

import {
  type ClientMessage,
  type Derived,
  type EntityKind,
  type EntityState,
  type Look,
  type MapData,
  type SelfState,
  type ServerMessage,
  SKILLS,
  STAT_KEYS,
  STAT_MAX,
  type StatKey,
  type Stats,
  WALK_MS_PER_CELL,
  type WalkState,
  derive,
  directionTo,
  turnToward,
  findPath,
  generateForestClearing,
  physicalAttack,
  baseExpToNext,
  jobExpToNext,
  statPointsForLevel,
  MAX_BASE_LEVEL,
  sanitizeLook,
  sanitizeName,
  statCost,
} from '../../shared/src/index.js';

export interface Connection {
  send(msg: ServerMessage): void;
}

interface Walk extends WalkState {
  /** Index der nächsten Zelle im Weg */
  next: number;
  /** Zeitpunkt, an dem die nächste Zelle erreicht ist */
  nextAt: number;
}

interface PlayerData {
  conn: Connection;
  baseLevel: number;
  jobLevel: number;
  baseExp: number;
  jobExp: number;
  skillPoints: number;
  stats: Stats;
  statPoints: number;
  sp: number;
  weaponAtk: number;
  armorDef: number;
  derived: Derived;
  target: number | null;
  pendingSkill: string | null;
  nextActionAt: number;
  lastRepathAt: number;
}

interface DummyData {
  lastHitAt: number;
  reviveAt: number;
  def: number;
  flee: number;
}

interface Entity {
  id: number;
  kind: EntityKind;
  name: string;
  x: number;
  y: number;
  dir: number;
  headDir: number;
  hp: number;
  maxHp: number;
  sitting: boolean;
  dead: boolean;
  look: Look | null;
  walk: Walk | null;
  player?: PlayerData;
  dummy?: DummyData;
}

const REGEN_MS = 4000;
const DUMMY_HP = 400;
const DUMMY_RESET_MS = 6000;
const DUMMY_REVIVE_MS = 3000;
const DUMMY_EXP = { base: 14, job: 10 };

const cheb = (ax: number, ay: number, bx: number, by: number): number => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

export class Game {
  readonly map: MapData;
  readonly seed: number;
  private readonly entities = new Map<number, Entity>();
  private nextId = 1;
  private lastRegen = 0;

  constructor(
    seed = 1907,
    private readonly now: () => number = Date.now,
    private readonly rand: () => number = Math.random,
  ) {
    this.seed = seed;
    this.map = generateForestClearing(seed);
    for (const [k, s] of this.map.dummySpawns.entries()) {
      this.add({
        kind: 'dummy',
        name: `Übungspuppe ${k + 1}`,
        x: s.x,
        y: s.y,
        dir: 0,
        hp: DUMMY_HP,
        maxHp: DUMMY_HP,
        look: null,
        dummy: { lastHitAt: 0, reviveAt: 0, def: 3, flee: 5 },
      });
    }
  }

  private add(e: Omit<Entity, 'id' | 'sitting' | 'dead' | 'walk' | 'headDir'>): Entity {
    const ent: Entity = { ...e, id: this.nextId++, headDir: e.dir, sitting: false, dead: false, walk: null };
    this.entities.set(ent.id, ent);
    return ent;
  }

  get entityCount(): number {
    return this.entities.size;
  }

  getEntity(id: number): Readonly<Entity> | undefined {
    return this.entities.get(id);
  }

  // ------------------------------------------------------------ Verbindungen

  join(conn: Connection, opts: { name?: unknown; look?: unknown } = {}): number {
    const stats: Stats = { str: 5, agi: 5, vit: 5, int: 5, dex: 5, luk: 5 };
    const player: PlayerData = {
      conn,
      baseLevel: 1,
      jobLevel: 1,
      baseExp: 0,
      jobExp: 0,
      skillPoints: 0,
      stats,
      statPoints: 30,
      sp: 0,
      weaponAtk: 12, // Holzknüppel
      armorDef: 1,
      derived: derive({ baseLevel: 1, stats, weaponAtk: 12, armorDef: 1 }),
      target: null,
      pendingSkill: null,
      nextActionAt: 0,
      lastRepathAt: 0,
    };
    player.sp = player.derived.maxSp;
    const spawn = this.map.playerSpawn;
    const e = this.add({
      kind: 'player',
      name: sanitizeName(opts.name) ?? `Novice ${this.nextId}`,
      x: spawn.x,
      y: spawn.y,
      dir: 4,
      hp: player.derived.maxHp,
      maxHp: player.derived.maxHp,
      look: sanitizeLook(opts.look),
      player,
    });
    conn.send({
      t: 'welcome',
      you: e.id,
      mapId: this.map.id,
      seed: this.seed,
      serverTime: this.now(),
      entities: [...this.entities.values()].map((x) => this.view(x)),
      self: this.selfView(e),
    });
    this.broadcast({ t: 'spawn', e: this.view(e) }, e.id);
    return e.id;
  }

  leave(id: number): void {
    if (!this.entities.delete(id)) return;
    for (const e of this.entities.values()) if (e.player?.target === id) e.player.target = null;
    this.broadcast({ t: 'despawn', id });
  }

  handle(id: number, msg: ClientMessage): void {
    const e = this.entities.get(id);
    const p = e?.player;
    if (!e || !p || e.dead) return;
    switch (msg.t) {
      case 'move': {
        if (!Number.isInteger(msg.x) || !Number.isInteger(msg.y)) return;
        p.target = null;
        p.pendingSkill = null;
        if (e.sitting) this.setSitting(e, false);
        this.walkTo(e, msg.x, msg.y);
        return;
      }
      case 'attack': {
        const t = this.entities.get(msg.target);
        if (!t || t.id === e.id || t.kind !== 'dummy' || t.dead) return;
        if (e.sitting) this.setSitting(e, false);
        p.target = t.id;
        p.pendingSkill = null;
        return;
      }
      case 'skill': {
        const skill = SKILLS[msg.skill];
        if (skill?.kind === 'self') {
          this.selfSkill(e, p, skill.id);
          return;
        }
        const t = this.entities.get(msg.target);
        if (!skill || skill.kind !== 'attack' || !t || t.kind !== 'dummy' || t.dead) return;
        if (p.sp < skill.sp) {
          p.conn.send({ t: 'info', text: 'Nicht genug SP.' });
          return;
        }
        if (e.sitting) this.setSitting(e, false);
        p.target = t.id;
        p.pendingSkill = skill.id;
        return;
      }
      case 'sit': {
        if (e.walk) this.stopWalk(e);
        p.target = null;
        this.setSitting(e, !e.sitting);
        return;
      }
      case 'stat': {
        if (!STAT_KEYS.includes(msg.stat)) return;
        this.raiseStat(e, msg.stat);
        return;
      }
      case 'face': {
        // Umschauen im Sitzen oder im Stehen (Shift): erst der Kopf, dann der Körper
        if (!Number.isInteger(msg.dir) || msg.dir < 0 || msg.dir > 7 || e.walk) return;
        const next = turnToward(e.dir, e.headDir, msg.dir);
        if (next.body === e.dir && next.head === e.headDir) return;
        e.dir = next.body;
        e.headDir = next.head;
        this.broadcast({ t: 'face', id: e.id, dir: e.dir, head: e.headDir });
        return;
      }
      case 'look': {
        // Probeausrüstung, solange es noch kein Inventar gibt: Waffe, Schild und Kopfschmuck frei
        // wählbar. Geschlecht, Körperbau, Frisur und Haarfarbe bleiben wie bei der Erstellung.
        const next = sanitizeLook({ ...msg.look, sex: e.look?.sex, build: e.look?.build, hair: e.look?.hair, hue: e.look?.hue });
        e.look = next;
        this.broadcast({ t: 'look', id: e.id, look: { ...next } });
        return;
      }
    }
  }

  // ------------------------------------------------------------ Hauptschleife

  tick(): void {
    const now = this.now();
    for (const e of this.entities.values()) {
      if (e.walk) this.advanceWalk(e, now);
      if (e.player) this.playerTick(e, e.player, now);
      if (e.dummy) this.dummyTick(e, e.dummy, now);
    }
    if (now - this.lastRegen >= REGEN_MS) {
      this.lastRegen = now;
      for (const e of this.entities.values()) if (e.player && !e.dead) this.regen(e, e.player);
    }
  }

  private playerTick(e: Entity, p: PlayerData, now: number): void {
    if (p.target === null) return;
    const t = this.entities.get(p.target);
    if (!t || t.dead) {
      p.target = null;
      p.pendingSkill = null;
      return;
    }
    const range = p.pendingSkill ? SKILLS[p.pendingSkill].range : 1;
    if (cheb(e.x, e.y, t.x, t.y) <= range) {
      if (e.walk) this.stopWalk(e);
      if (now < p.nextActionAt) return;
      this.strike(e, p, t, now);
      return;
    }
    // Hinlaufen (gelegentlich neu planen, falls sich das Ziel bewegt)
    const end = e.walk ? e.walk.path[e.walk.path.length - 1] : null;
    const stale = !end || cheb(end[0], end[1], t.x, t.y) > range;
    if (stale && now - p.lastRepathAt > 300) {
      p.lastRepathAt = now;
      const [ox, oy] = this.walkOrigin(e);
      const path = findPath(this.map, ox, oy, t.x, t.y);
      if (!path || (path.length === 0 && !e.walk)) {
        p.target = null;
        return;
      }
      // Nicht auf das Ziel treten, sondern davor stehen bleiben
      while (path.length && cheb(path[path.length - 1][0], path[path.length - 1][1], t.x, t.y) < 1) path.pop();
      this.startWalk(e, path, now);
    }
  }

  private strike(e: Entity, p: PlayerData, t: Entity, now: number): void {
    const skill = p.pendingSkill ? SKILLS[p.pendingSkill] : null;
    if (skill && p.sp < skill.sp) {
      p.pendingSkill = null;
      p.conn.send({ t: 'info', text: 'Nicht genug SP.' });
      return;
    }
    e.dir = directionTo(e.x, e.y, t.x, t.y);
    e.headDir = e.dir;
    const defense = t.dummy ? { def: t.dummy.def, flee: t.dummy.flee } : { def: 0, flee: 0 };
    const res = physicalAttack(p.derived, defense, this.rand, skill?.multiplier ?? 1);
    if (skill) {
      p.sp -= skill.sp;
      p.pendingSkill = null;
      p.nextActionAt = now + Math.max(skill.afterDelay, p.derived.attackDelay);
      this.sendSelf(e);
    } else {
      p.nextActionAt = now + p.derived.attackDelay;
    }
    this.broadcast({ t: 'attack', id: e.id, target: t.id, dir: e.dir, skill: skill?.id });
    if (!res.miss) t.hp = Math.max(0, t.hp - res.damage);
    if (t.dummy) t.dummy.lastHitAt = now;
    this.broadcast({
      t: 'hit',
      src: e.id,
      dst: t.id,
      damage: res.damage,
      crit: res.crit,
      miss: res.miss,
      skill: skill?.id,
      hp: t.hp,
      maxHp: t.maxHp,
    });
    if (t.hp <= 0) {
      t.dead = true;
      if (t.dummy) t.dummy.reviveAt = now + DUMMY_REVIVE_MS;
      this.broadcast({ t: 'dead', id: t.id });
      p.target = null;
      // Übungspuppen geben fürs Erste etwas Erfahrung, bis es Monster gibt
      if (t.dummy) this.gainExp(e, DUMMY_EXP.base, DUMMY_EXP.job);
    }
  }

  /** Fähigkeit auf sich selbst, z. B. Erste Hilfe. */
  private selfSkill(e: Entity, p: PlayerData, id: string): void {
    const skill = SKILLS[id];
    const now = this.now();
    if (now < p.nextActionAt) return;
    if (p.sp < skill.sp) {
      p.conn.send({ t: 'info', text: 'Nicht genug SP.' });
      return;
    }
    if (skill.heal && e.hp >= e.maxHp) {
      p.conn.send({ t: 'info', text: 'Du bist unverletzt.' });
      return;
    }
    p.sp -= skill.sp;
    p.nextActionAt = now + skill.afterDelay;
    if (skill.heal) {
      const amount = Math.min(e.maxHp - e.hp, skill.heal.flat + Math.floor(e.maxHp * skill.heal.ofMax));
      e.hp += amount;
      this.broadcast({ t: 'heal', id: e.id, amount, hp: e.hp, maxHp: e.maxHp, skill: skill.id });
    }
    this.sendSelf(e);
  }

  /** Erfahrung gutschreiben, Stufenaufstiege auslösen. */
  gainExp(e: Entity, base: number, job: number): void {
    const p = e.player;
    if (!p) return;
    p.conn.send({ t: 'exp', base, job });
    let baseUp = false;
    p.baseExp += base;
    for (let need = baseExpToNext(p.baseLevel); need > 0 && p.baseExp >= need; need = baseExpToNext(p.baseLevel)) {
      p.baseExp -= need;
      p.baseLevel++;
      p.statPoints += statPointsForLevel(p.baseLevel);
      baseUp = true;
      this.broadcast({ t: 'levelup', id: e.id, kind: 'base', level: p.baseLevel });
    }
    if (p.baseLevel >= MAX_BASE_LEVEL) p.baseExp = 0;
    p.jobExp += job;
    for (let need = jobExpToNext('Novice', p.jobLevel); need > 0 && p.jobExp >= need; need = jobExpToNext('Novice', p.jobLevel)) {
      p.jobExp -= need;
      p.jobLevel++;
      p.skillPoints++;
      this.broadcast({ t: 'levelup', id: e.id, kind: 'job', level: p.jobLevel });
    }
    if (jobExpToNext('Novice', p.jobLevel) === 0) p.jobExp = 0;
    if (baseUp) {
      // Neues Level: Werte neu berechnen und vollständig erholen
      p.derived = derive({ baseLevel: p.baseLevel, stats: p.stats, weaponAtk: p.weaponAtk, armorDef: p.armorDef });
      e.maxHp = p.derived.maxHp;
      e.hp = e.maxHp;
      p.sp = p.derived.maxSp;
      this.broadcast({ t: 'heal', id: e.id, amount: 0, hp: e.hp, maxHp: e.maxHp });
    }
    this.sendSelf(e);
  }

  private dummyTick(e: Entity, d: DummyData, now: number): void {
    if (e.dead && now >= d.reviveAt) {
      e.dead = false;
      e.hp = e.maxHp;
      this.broadcast({ t: 'revive', id: e.id, hp: e.hp, maxHp: e.maxHp });
    } else if (!e.dead && e.hp < e.maxHp && now - d.lastHitAt > DUMMY_RESET_MS) {
      e.hp = e.maxHp;
      this.broadcast({ t: 'revive', id: e.id, hp: e.hp, maxHp: e.maxHp });
    }
  }

  private regen(e: Entity, p: PlayerData): void {
    const factor = e.sitting ? 2 : 1;
    const hp = Math.min(e.maxHp, e.hp + p.derived.hpRegen * factor);
    const sp = Math.min(p.derived.maxSp, p.sp + p.derived.spRegen * factor);
    if (hp !== e.hp || sp !== p.sp) {
      e.hp = hp;
      p.sp = sp;
      this.sendSelf(e);
    }
  }

  // ------------------------------------------------------------ Laufen

  private walkTo(e: Entity, x: number, y: number): void {
    const [ox, oy] = this.walkOrigin(e);
    const path = findPath(this.map, ox, oy, x, y);
    if (!path) return;
    this.startWalk(e, path, this.now());
  }

  /**
   * Von wo aus ein neuer Weg geplant wird: Ist die Figur gerade zwischen zwei Zellen,
   * läuft sie den angefangenen Schritt zu Ende. So gibt es beim Richtungswechsel keinen Ruck zurück.
   */
  private walkOrigin(e: Entity): [number, number] {
    const w = e.walk;
    return w && w.next < w.path.length ? w.path[w.next] : [e.x, e.y];
  }

  /** Startet einen Weg, der an walkOrigin(e) beginnt. */
  private startWalk(e: Entity, path: [number, number][], now: number): void {
    const w = e.walk;
    let walk: Walk;
    if (w && w.next < w.path.length) {
      // angefangenen Schritt beibehalten: gleicher Startzeitpunkt, gleiche Ankunft
      const step = w.path[w.next];
      const full: [number, number][] = [step, ...path];
      const startedAt = w.nextAt - stepCost([e.x, e.y], step, w.msPerCell);
      walk = { from: [e.x, e.y], path: full, msPerCell: WALK_MS_PER_CELL, startedAt, next: 0, nextAt: w.nextAt };
    } else {
      if (path.length === 0) {
        if (w) this.stopWalk(e);
        return;
      }
      walk = { from: [e.x, e.y], path, msPerCell: WALK_MS_PER_CELL, startedAt: now, next: 0, nextAt: 0 };
      walk.nextAt = now + stepCost(walk.from, path[0], walk.msPerCell);
    }
    e.walk = walk;
    this.broadcast({ t: 'walk', id: e.id, walk: { from: walk.from, path: walk.path, msPerCell: walk.msPerCell, startedAt: walk.startedAt } });
  }

  private advanceWalk(e: Entity, now: number): void {
    const w = e.walk!;
    while (w.next < w.path.length && now >= w.nextAt) {
      const [nx, ny] = w.path[w.next];
      e.dir = directionTo(e.x, e.y, nx, ny);
      e.headDir = e.dir;
      e.x = nx;
      e.y = ny;
      w.next++;
      if (w.next < w.path.length) w.nextAt += stepCost([nx, ny], w.path[w.next], w.msPerCell);
    }
    if (w.next >= w.path.length) e.walk = null;
  }

  private stopWalk(e: Entity): void {
    e.walk = null;
    this.broadcast({ t: 'stop', id: e.id, x: e.x, y: e.y, dir: e.dir });
  }

  private setSitting(e: Entity, sitting: boolean): void {
    e.sitting = sitting;
    this.broadcast({ t: 'sit', id: e.id, sitting });
    this.sendSelf(e);
  }

  // ------------------------------------------------------------ Werte

  private raiseStat(e: Entity, stat: StatKey): void {
    const p = e.player!;
    const value = p.stats[stat];
    const cost = statCost(value);
    if (value >= STAT_MAX || p.statPoints < cost) return;
    p.stats[stat] = value + 1;
    p.statPoints -= cost;
    const hpRatio = e.hp / e.maxHp;
    const spRatio = p.sp / p.derived.maxSp;
    p.derived = derive({ baseLevel: p.baseLevel, stats: p.stats, weaponAtk: p.weaponAtk, armorDef: p.armorDef });
    e.maxHp = p.derived.maxHp;
    e.hp = Math.round(e.maxHp * hpRatio);
    p.sp = Math.round(p.derived.maxSp * spRatio);
    this.sendSelf(e);
  }

  // ------------------------------------------------------------ Ansichten

  private view(e: Entity): EntityState {
    return {
      id: e.id,
      kind: e.kind,
      name: e.name,
      x: e.x,
      y: e.y,
      dir: e.dir,
      headDir: e.headDir,
      hp: e.hp,
      maxHp: e.maxHp,
      sitting: e.sitting,
      dead: e.dead,
      look: e.look ? { ...e.look } : null,
      walk: e.walk
        ? { from: e.walk.from, path: e.walk.path, msPerCell: e.walk.msPerCell, startedAt: e.walk.startedAt }
        : null,
    };
  }

  private selfView(e: Entity): SelfState {
    const p = e.player!;
    return {
      id: e.id,
      name: e.name,
      job: 'Novice',
      baseLevel: p.baseLevel,
      jobLevel: p.jobLevel,
      hp: e.hp,
      maxHp: e.maxHp,
      sp: p.sp,
      maxSp: p.derived.maxSp,
      stats: { ...p.stats },
      statPoints: p.statPoints,
      derived: { ...p.derived },
      sitting: e.sitting,
      baseExp: p.baseExp,
      baseExpNext: baseExpToNext(p.baseLevel),
      jobExp: p.jobExp,
      jobExpNext: jobExpToNext('Novice', p.jobLevel),
      skillPoints: p.skillPoints,
    };
  }

  private sendSelf(e: Entity): void {
    e.player?.conn.send({ t: 'self', self: this.selfView(e) });
  }

  private broadcast(msg: ServerMessage, except?: number): void {
    for (const e of this.entities.values()) if (e.player && e.id !== except) e.player.conn.send(msg);
  }
}

/** Zeit für einen Schritt: diagonal dauert länger. */
export function stepCost(from: [number, number], to: [number, number], msPerCell: number): number {
  return from[0] !== to[0] && from[1] !== to[1] ? Math.round(msPerCell * Math.SQRT2) : msPerCell;
}
