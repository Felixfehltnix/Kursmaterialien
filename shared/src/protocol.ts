// Nachrichten zwischen Client und Server (JSON über WebSocket).

import type { TrialState } from './almasweg.js';
import type { CharacterSummary } from './accounts.js';
import type { EquipSlot, GroundItem, InvItem } from './items.js';
import type { Look } from './look.js';
import type { TransformKind } from './monsters.js';
import type { Derived, StatKey, Stats } from './stats.js';

export type EntityKind = 'player' | 'dummy' | 'monster' | 'npc';

/** Mitglied einer Gruppe, wie es die Gruppenanzeige zeigt. */
export interface PartyMember {
  name: string;
  /** Kennung der Karte, auf der die Figur gerade ist */
  map: string;
  /** Anzeigename dieser Karte */
  mapName: string;
  /** Kennung der Figur auf ihrer Karte (gilt nur, wenn sie auf derselben Karte ist wie man selbst) */
  id: number;
  hp: number;
  maxHp: number;
  level: number;
  job: string;
  dead: boolean;
  leader: boolean;
  you: boolean;
}

export interface EntityState {
  id: number;
  kind: EntityKind;
  name: string;
  x: number;
  y: number;
  /** Blickrichtung 0–7 (0 = Süden, im Uhrzeigersinn) */
  dir: number;
  /** Blickrichtung des Kopfes 0–7 (kann bis zu zwei Achtel vom Körper abweichen) */
  headDir: number;
  hp: number;
  maxHp: number;
  sitting: boolean;
  dead: boolean;
  /** Aussehen von Spielfiguren (Puppen haben keins) */
  look: Look | null;
  /** Art eines Gegners (siehe MONSTER_DEFS) */
  monster?: string;
  /** Helfer einer Figur (Leibwache): für niemanden angreifbar */
  ally?: boolean;
  /** Händlerin: welcher Laden (siehe SHOPS) */
  shop?: string;
  /** Käfer: sichtbarer Zustand (eingegraben, Bällchen liegen gelassen, eingerollt) */
  form?: MonsterForm;
  /** Fährt gerade im Seilkorb (welcher der beiden, siehe basketSpot) */
  ride?: number;
  /** Laufender Weg, falls die Figur sich bewegt */
  walk: WalkState | null;
}

/** Sichtbarer Zustand eines Käfers. */
export interface MonsterForm {
  /** Eingraben, als Erdhügel unterwegs, Auftauchen; `at` Serverzeit des Beginns, `ms` Dauer */
  burrow?: 'in' | 'under' | 'out';
  at?: number;
  ms?: number;
  /** Bällchen liegt hier am Boden (der Käfer hat es fallen lassen) */
  ball?: [number, number];
  /** Ballen ist gerade als Geschoss unterwegs */
  ballAway?: boolean;
  /** eingerollt; `roll`: rollt dabei */
  curl?: boolean;
  roll?: boolean;
  /** getarnt wie ein gewöhnlicher Pilz (Hutling) */
  hidden?: boolean;
  /** bläht den Kehlsack auf: gleich kommt der Bauchklatscher (Schlammschlucker) */
  puff?: boolean;
  /** drückt sich flach auf den Boden wie ein Steinhaufen (Geröllechse) */
  duck?: boolean;
  /** liegt zerfallen am Boden und setzt sich gleich wieder zusammen (Klapperbein) */
  heap?: boolean;
  /** steigt auf und holt mit den Schwingen aus: gleich kommt der Flügelschlag (Schluchtharpyie) */
  soar?: boolean;
  /** erloschen: unsichtbar und nicht zu treffen (Irrlicht) */
  out?: boolean;
}

export interface WalkState {
  /** Startzelle und die folgenden Zellen */
  from: [number, number];
  path: [number, number][];
  /** Millisekunden pro gerader Zelle (diagonal × √2) */
  msPerCell: number;
  /** Serverzeit beim Start */
  startedAt: number;
}

export interface SelfState {
  id: number;
  name: string;
  job: string;
  baseLevel: number;
  jobLevel: number;
  hp: number;
  maxHp: number;
  sp: number;
  maxSp: number;
  stats: Stats;
  /** Werte-Boni aus der Ausrüstung */
  bonus: Partial<Stats>;
  statPoints: number;
  derived: Derived;
  sitting: boolean;
  /** Erfahrung im aktuellen Level und bis zum nächsten (0 = Höchststufe) */
  baseExp: number;
  baseExpNext: number;
  jobExp: number;
  jobExpNext: number;
  skillPoints: number;
  /** Wirkungen auf der Figur mit Ablaufzeit (Serverzeit), z. B. Standhaft mit restlichen Treffern; `id`: Fertigkeit oder Kern */
  buffs?: { id: string; until: number; hits?: number }[];
  /** Entwickler-Optionen sind erlaubt (Einzelspieler oder Server mit SWIFT_DEV=1) */
  dev?: boolean;
  /** Gelernte Fertigkeiten (Kennung → Stufe) */
  skills: Record<string, number>;
  /** Taschen (nicht angelegt) und angelegte Ausrüstung */
  inventory: InvItem[];
  equipment: Partial<Record<EquipSlot, InvItem>>;
  weight: number;
  maxWeight: number;
  /** Geld in der Börse */
  gambila: number;
}

export type ServerMessage =
  | { t: 'welcome'; you: number; mapId: string; seed: number; serverTime: number; entities: EntityState[]; self: SelfState; ground: GroundItem[] }
  /** `quiet`: entsteht aus einer Verwandlung, ohne Zusammenfließen */
  | { t: 'spawn'; e: EntityState; quiet?: boolean }
  | { t: 'despawn'; id: number }
  | { t: 'walk'; id: number; walk: WalkState }
  | { t: 'stop'; id: number; x: number; y: number; dir: number }
  | { t: 'face'; id: number; dir: number; head: number }
  /** ms: Pause bis zum nächsten Schlag; so lang (höchstens) dauert die Schlaganimation */
  | { t: 'attack'; id: number; target: number; dir: number; skill?: string; ms?: number }
  | { t: 'hit'; src: number; dst: number; damage: number; crit: boolean; miss: boolean; skill?: string; hp: number; maxHp: number }
  | { t: 'dead'; id: number }
  | { t: 'revive'; id: number; hp: number; maxHp: number }
  | { t: 'sit'; id: number; sitting: boolean }
  /** Jemand sagt etwas (Sprechblase) */
  | { t: 'say'; id: number; text: string }
  /** Figur bückt sich kurz (hebt etwas vom Boden auf) */
  | { t: 'stoop'; id: number }
  | { t: 'look'; id: number; look: Look }
  | { t: 'heal'; id: number; amount: number; hp: number; maxHp: number; skill?: string }
  | { t: 'levelup'; id: number; kind: 'base' | 'job'; level: number }
  | { t: 'exp'; base: number; job: number }
  | { t: 'groundAdd'; item: GroundItem }
  | { t: 'groundRemove'; id: number }
  | { t: 'self'; self: SelfState }
  | { t: 'info'; text: string }
  /** Einladung in eine Gruppe: annehmen oder ablehnen mit `partyAnswer` */
  | { t: 'partyAsk'; from: string }
  /** Eigene Gruppe (null: in keiner Gruppe) */
  | { t: 'party'; members: PartyMember[] | null }
  /** Ladenfenster öffnen: die Figur steht jetzt bei der Händlerin */
  | { t: 'shop'; shop: string; npc: number }
  /** Prüfung „Almas Weg“: Stand einer Figur */
  | { t: 'trial'; id: number; state: TrialState }
  /** Jemand beginnt zu zaubern (ms Zauberzeit, danach geschieht es) oder hört damit auf */
  | { t: 'cast'; id: number; skill: string; ms: number }
  | { t: 'castEnd'; id: number }
  /** Gespräch mit einer Figur der Welt: Text und Antworten (leere Liste: nur Schließen) */
  | { t: 'dialog'; npc: number; name: string; role: string; text: string; options: { id: string; label: string }[] }
  /** Erste Nachricht nach dem Verbinden: Ist eine Anmeldung nötig? */
  /** Erste Nachricht: Anmeldung nötig? Dazu die Version des Servers; passt sie nicht zum Client, lädt er neu */
  | { t: 'hello'; login: boolean; version?: string }
  /** Neustart angekündigt (Serverzeit, zu der er passiert); null: abgesagt */
  | { t: 'restart'; at: number | null }
  /** Ein Gegner verwandelt sich (Einspinnen oder Schlüpfen); danach kommt die neue Gestalt */
  | { t: 'transform'; id: number; kind: TransformKind; ms: number }
  /** Käfer: neuer sichtbarer Zustand */
  | { t: 'form'; id: number; form: MonsterForm }
  /** Ballenstoß: der Ballen rollt von einem Gegner bis zu einer Zelle und zurück (ms je Weg) */
  | { t: 'ballshot'; id: number; to: [number, number]; ms: number }
  /** Sichtbare Wirkung am Boden: Seidenfleck oder Flügelstaub */
  /** Zunge schnellt von einer Figur zur anderen (Kröten; `core` = Schlundherz) */
  | { t: 'tongue'; from: number; to: number; core?: boolean }
  /** Steigt in den Seilkorb (0 oder 1) oder wieder aus (null; danach kommt `stop`) */
  | { t: 'ride'; id: number; basket: number | null }
  | { t: 'effect'; kind: 'gale' | 'galewarn' | 'bones' | 'sweep' | 'updraft' | 'fall' | 'silk' | 'dust' | 'leaves' | 'rootline' | 'bleed' | 'spores' | 'poison' | 'glow' | 'roots' | 'flame' | 'provoke' | 'endure' | 'splash' | 'scream' | 'gust' | 'howl' | 'scent' | 'glare' | 'mud' | 'slam' | 'puff' | 'wispout' | 'burn' | 'segen' | 'beschwingen' | 'bleibeine' | 'gebet' | 'laeutern' | 'strahl' | 'schein' | 'stilleluft' | 'lichttor' | 'sprung'; x: number; y: number; ms: number; /** folgt dieser Figur */ id?: number }
  /** Angemeldet: Konto, Schlüssel zum Wiederverbinden und die Figuren */
  | { t: 'auth'; account: string; token: string; characters: CharacterSummary[] }
  | { t: 'authError'; text: string }
  /** Neue Figurenliste (nach Erstellen oder Löschen) */
  | { t: 'chars'; characters: CharacterSummary[] };

export type ClientMessage =
  /** Ohne Anmeldung (Entwicklung, Einzelspieler): direkt mit Name und Aussehen in die Welt */
  | { t: 'join'; name: string; look: Look }
  | { t: 'register'; account: string; password: string }
  | { t: 'login'; account: string; password: string }
  /** Nach einem Verbindungsabbruch mit dem Schlüssel aus `auth` wieder anmelden */
  | { t: 'resume'; token: string }
  | { t: 'createChar'; slot: number; name: string; look: Look }
  | { t: 'deleteChar'; id: string }
  /** Mit einer Figur des Kontos die Welt betreten */
  | { t: 'play'; id: string }
  | { t: 'equip'; uid: number }
  | { t: 'unequip'; slot: EquipSlot }
  | { t: 'drop'; uid?: number; slot?: EquipSlot; count?: number }
  | { t: 'pickup'; id: number }
  | { t: 'useItem'; uid: number }
  /** Händlerin ansprechen: hinlaufen und das Ladenfenster öffnen */
  | { t: 'talk'; id: number }
  /** Antwort im Gespräch (eine der angebotenen Möglichkeiten) */
  | { t: 'answer'; npc: number; option: string }
  /** Kern (uid in den Taschen) in einen freien Sockel eines Gegenstands in den Taschen setzen */
  | { t: 'socket'; core: number; target: number }
  | { t: 'sell'; items: { uid: number; count: number }[] }
  | { t: 'buy'; items: { itemId: string; count: number }[] }
  /** Beim Händler anfertigen lassen: Nummer des Rezepts in SHOPS[…].crafts */
  | { t: 'craft'; index: number }
  | { t: 'move'; x: number; y: number }
  | { t: 'attack'; target: number }
  | { t: 'skill'; skill: string; target: number }
  /** Einen Skillpunkt in eine Fertigkeit stecken */
  | { t: 'learnSkill'; skill: string }
  | { t: 'sit' }
  /** Chat: kurzer Satz, erscheint als Sprechblase über der eigenen Figur */
  | { t: 'say'; text: string }
  | { t: 'respawn' }
  | { t: 'face'; dir: number }
  | { t: 'stat'; stat: StatKey }
  /** Mitspielerin (auf derselben Karte) in die eigene Gruppe einladen */
  | { t: 'partyInvite'; target: number }
  | { t: 'partyAnswer'; accept: boolean }
  | { t: 'partyLeave' }
  /** Entwickler-Optionen (nur wenn der Server sie erlaubt): Klasse und Stufen direkt setzen */
  | { t: 'dev'; job?: string; baseLevel?: number; jobLevel?: number; points?: boolean; map?: string; x?: number; y?: number };

export const SERVER_PORT = 7400;
export const TICK_MS = 50;
/** Ruhiges Lauftempo: Millisekunden pro gerader Zelle */
export const WALK_MS_PER_CELL = 210;

/** Höchstlänge einer Chatnachricht (Zeichen) */
export const SAY_MAX = 120;

/** Wie lange eine Sprechblase stehen bleibt: Grundzeit plus Lesezeit je Zeichen, gedeckelt. */
export function sayDurationMs(text: string): number {
  return Math.min(12_000, Math.max(3000, 1800 + text.length * 70));
}

/** Chattext säubern: Steuerzeichen raus, Leerraum zusammenfassen, kürzen. Leer = nichts senden. */
export function cleanSay(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return raw.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, SAY_MAX);
}
