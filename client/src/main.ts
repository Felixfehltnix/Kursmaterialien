// Einstiegspunkt des Clients: Szene, Kamera, Eingabe, Server-Nachrichten und Bildschleife.

import { skillIconHtml } from './figure/skill-icons.js';
import { itemIcon } from './figure/icons.js';
import { canyonGusts, setCanyonClock } from './canyon.js';
import { setServerClock } from './harbor.js';
import { sinkPlanks } from './moor.js';
import * as THREE from 'three';
import { type MapData, canyonGust, canyonOf, raceOf, type EntityState, type GroundItem, MISSILE_MS_PER_CELL, MONSTER_DEFS, SAY_MAX, SHOP_RANGE, SKILLS, type SelfState, type ServerMessage, cleanSay, directionToward, generateMap, jobGain, sayDurationMs, statPointsForLevel } from '../../shared/src/index.js';
import { AccountScreens } from './account.js';
import { Music } from './music.js';
import { GameSound } from './sound/game-sound.js';
import { type Character, createCharacter, loadCharacter, saveCharacter } from './create.js';
import { EntityView } from './entities.js';
import { Effects } from './effects.js';
import { GroundLayer } from './ground.js';
import { Hud } from './hud.js';
import { InventoryWindow, type ItemDrag } from './inventory.js';
import { LocalNet } from './localnet.js';
import { Net } from './net.js';
import { ShopWindow } from './shop.js';
import { DialogWindow } from './dialog.js';
import { PartyUi } from './party.js';
import { CastBars, TrialUi } from './trial.js';
import { ExitMarkers } from './exits.js';
import { DevWindow } from './devtools.js';
import { DRAG, OptionsWindow, SkillBook, Skillbar, barsShown, initHelp } from './skillbar.js';
import { World } from './world.js';
import { Minimap } from './minimap.js';
import { WorldMap } from './worldmap.js';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const overlay = document.getElementById('overlay') as HTMLDivElement;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Ohne Tone-Mapping bleiben die Farben satt und gemalt

const scene = new THREE.Scene();
let world: World | null = null;
const FOG = 0xb9cfc4;
scene.background = new THREE.Color(FOG);
scene.fog = new THREE.Fog(FOG, 26, 62);

const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 200);
const cam = { yaw: 0, pitch: 0.92, dist: 20, target: new THREE.Vector3(36, 0, 60) };
/** Startansicht der Kamera; Doppel-Rechtsklick fährt sanft dorthin zurück */
const CAM_START = { yaw: 0, pitch: 0.92, dist: 20 };
const CAM_RESET_MS = 350;
let camReset: { at: number; yaw: number; pitch: number; dist: number } | null = null;
let lastRight = { at: -1e9, x: 0, y: 0 };

let myId = -1;
const entities = new Map<number, EntityView>();
let target: number | null = null;
/** Sitzt die eigene Figur? Dann dreht ein Klick auf den Boden nur Kopf und Körper. */
let meSitting = false;

let ground: GroundLayer | null = null;
let effects: Effects | null = null;
let selfState: SelfState | null = null;

// Umgefallen: Hinweis mit Knopf, um am Startpunkt wieder aufzustehen
const respawnBox = document.createElement('div');
respawnBox.id = 'respawn';
respawnBox.hidden = true;
respawnBox.innerHTML = '<p>Du bist umgefallen.</p><button type="button">Am Startpunkt aufstehen</button>';
respawnBox.querySelector('button')!.addEventListener('click', () => net.send({ t: 'respawn' }));
document.body.append(respawnBox);
const hud = new Hud({ raiseStat: (stat) => net.send({ t: 'stat', stat }) });

// Skillleiste, Skillbuch, Optionen und Inventar
const countOf = (itemId: string): number => selfState?.inventory.filter((i) => i.itemId === itemId).reduce((n, i) => n + i.count, 0) ?? 0;
const skillbar = new Skillbar({
  levelOf: (id) => selfState?.skills[id] ?? 0,
  activate: (c) => {
    if (c.type === 'skill') useSkill(c.id);
    else {
      const it = selfState?.inventory.find((i) => i.itemId === c.itemId);
      if (it) net.send({ t: 'useItem', uid: it.uid });
      else hud.info('Davon ist nichts mehr in den Taschen.');
    }
  },
  countOf,
  openWindow: (w) => {
    if (w === 'sit') net.send({ t: 'sit' });
    else if (w === 'stats') hud.toggleStats();
    else if (w === 'inventory') inventory.toggle();
    else if (w === 'skills') skillbook.toggle();
    else if (w === 'world') worldMap.toggle();
    else options.toggle();
  },
});
const worldMap = new WorldMap();
const minimap = new Minimap(() => worldMap.toggle());
const shop = new ShopWindow({
  sell: (items) => net.send({ t: 'sell', items }),
  buy: (items) => net.send({ t: 'buy', items }),
  craft: (index) => net.send({ t: 'craft', index }),
});
const dialog = new DialogWindow((npc, option) => net.send({ t: 'answer', npc, option }));
const exitMarkers = new ExitMarkers(scene);
const party = new PartyUi({
  invite: (target) => net.send({ t: 'partyInvite', target }),
  answer: (accept) => net.send({ t: 'partyAnswer', accept }),
  leave: () => net.send({ t: 'partyLeave' }),
  pick: (id) => castOn(id),
});
const trial = new TrialUi(scene, overlay, (npc) => net.send({ t: 'talk', id: npc }));
const castBars = new CastBars(overlay);
/** Offene Lichttore: Wo sie stehen, damit man sie anklicken kann */
let gates: { x: number; y: number; until: number }[] = [];
const skillbook = new SkillBook((id) => useSkill(id), (id) => net.send({ t: 'learnSkill', skill: id }));
// Hintergrundmusik (startet mit der ersten Eingabe)
const music = new Music();
const sound = new GameSound();
const options = new OptionsWindow(skillbar, music, sound);
initHelp(() => hud.info('Tastenhilfe ausgeblendet – in den Optionen (O) kannst du sie wieder einblenden.'));
const dev = new DevWindow((m) => net.send({ t: 'dev', ...m }));
const inventory = new InventoryWindow({
  equip: (uid) => net.send({ t: 'equip', uid }),
  unequip: (slot) => net.send({ t: 'unequip', slot }),
  use: (uid) => net.send({ t: 'useItem', uid }),
  socket: (core, target) => net.send({ t: 'socket', core, target }),
});

// Wirkungen auf der eigenen Figur mit Restzeit (z. B. Standhaft und seine restlichen Treffer)
const buffBox = document.createElement('div');
buffBox.id = 'buffs';
buffBox.setAttribute('aria-label', 'Wirkungen');
document.body.append(buffBox);
/** Würfe der Gegner und was dabei fliegt */
const THROWN: Record<string, 'acorn' | 'acid' | 'bone'> = { eichelwurf: 'acorn', saeurewurf: 'acid', knochenwurf: 'bone' };
const CORE_BUFFS: Record<string, string> = { wolfskern: 'Blutrausch: schneller zuschlagen', sturmherz: 'Windstoß: schneller laufen', harpyienherz: 'Aufwind: schneller laufen' };
function renderBuffs(): void {
  const list = (selfState?.buffs ?? []).filter((b) => b.until > net.serverNow());
  const html = list
    .map((b) => {
      const k = SKILLS[b.id];
      const left = Math.ceil((b.until - net.serverNow()) / 1000);
      // Wirkung eines Kerns: sein Symbol statt eines Fertigkeitsbilds
      const icon = k ? skillIconHtml(b.id) : `<img class="skill-img" src="${itemIcon(b.id).toDataURL()}" alt="">`;
      return `<div class="buff" title="${k?.name ?? CORE_BUFFS[b.id] ?? b.id}">${icon}${left} s${b.hits !== undefined ? ` · ${b.hits}×` : ''}</div>`;
    })
    .join('');
  if (buffBox.innerHTML !== html) buffBox.innerHTML = html;
}
setInterval(renderBuffs, 250);

function setSelf(s: SelfState): void {
  selfState = s;
  meSitting = s.sitting;
  hud.setSelf(s);
  inventory.setSelf(s);
  shop.setSelf(s);
  skillbook.setSelf(s);
  dev.setSelf(s);
  entities.get(s.id)?.updateSp(s.sp, s.maxSp);
  skillbar.refreshCounts();
}

function addGround(g: GroundItem): void {
  ground?.add(g);
}

let character: Character | null = null;
/** Begrüßung beim Betreten einer Karte (mit dem richtigen Artikel) */
const GREETINGS: Record<string, string> = {
  perseia: 'Willkommen in Perseia.',
  lichtung: 'Willkommen auf der Lichtung am Moosbach.',
  moderbruch: 'Du betrittst den Moderbruch. Im Totholz rascheln Käfer.',
  irrlichtmoor: 'Du betrittst das Irrlichtmoor. Folge dem blauen Licht, nicht dem grünen.',
  klapperschlucht: 'Du betrittst die Klapperschlucht. Klappern die Knochenspiele, bleib auf der Brücke stehen.',
  kaeferwald: 'Du betrittst den Käferwald. Überall knistert es unter der Rinde.',
  glutsaum: 'Du betrittst den Glutsaum. Vorsicht: Hier ist alles Level 20 und höher.',
  duenenmeer: 'Du betrittst das Dünenmeer. Irgendwo heult ein Wolf.',
  hoelle1: 'Du steigst hinab in die Ameisenhölle. Überall kratzt und klickt es.',
  hoelle2: 'Du betrittst die Brutkammern. Die Wände pulsieren vor Eiern.',
  hoelle3: 'Du betrittst die Thronkammer. Es duftet süß und gefährlich.',
  laternenkirche: 'Du betrittst die Laternenkirche. Es riecht nach Bienenwachs.',
  gewoelbe: 'Almas Weg, erster Teil: Trag die Flamme durch das Gewölbe.',
  krankenlager: 'Almas Weg, zweiter Teil: Kümmere dich um die Kranken.',
  nebelnacht: 'Almas Weg, letzter Teil: Lass die Laternen nicht ausgehen.',
  pilzwelt: 'Du betrittst die Pilzwelt. Hoch über dir leuchten Hüte statt Kronen.',
};
// Einzelspieler-Bau (npm run build:offline) oder ?offline: Server läuft im Browser
const OFFLINE = import.meta.env.MODE === 'offline' || new URLSearchParams(location.search).has('offline');
const net = new (OFFLINE ? LocalNet : Net)(handle, (online) => hud.setOnline(online));
setServerClock(() => net.serverNow());
setCanyonClock(() => net.serverNow());
// Mit Anmeldepflicht: Anmeldung und Figurenauswahl (sonst bleibt das unsichtbar)
const accounts = new AccountScreens((m) => net.send(m));
let creating = false;

/** Ohne Anmeldung (Entwicklung, Einzelspieler): Figur aus dem Browser oder neu erstellen, dann hinein. */
function joinWithoutLogin(): void {
  if (character) {
    net.send({ t: 'join', name: character.name, look: character.look });
    return;
  }
  if (creating) return;
  creating = true;
  void createCharacter(loadCharacter()).then((c) => {
    creating = false;
    character = c;
    saveCharacter(c);
    net.send({ t: 'join', name: c.name, look: c.look });
  });
}


// ------------------------------------------------------------ Nachrichten

function handle(msg: ServerMessage): void {
  const now = performance.now();
  switch (msg.t) {
    case 'transform':
      entities.get(msg.id)?.transform(msg.kind, msg.ms, now);
      return;
    case 'effect':
      if (msg.kind === 'silk') effects?.silk(msg.x, msg.y, msg.ms, now);
      else if (msg.kind === 'bleed') effects?.bleed(msg.x, msg.y, msg.ms, now);
      else if (msg.kind === 'spores') effects?.spores(msg.x, msg.y, msg.ms, now);
      else if (msg.kind === 'poison') effects?.poison(msg.x, msg.y, msg.ms, now);
      else if (msg.kind === 'glow') effects?.glow(msg.x, msg.y, msg.ms, now);
      else if (msg.kind === 'roots') effects?.roots(msg.x, msg.y, msg.ms, now);
      else if (msg.kind === 'rootline') effects?.rootline(msg.x, msg.y, msg.ms, now);
      else if (msg.kind === 'leaves') effects?.leaves(msg.x, msg.y, msg.ms, now);
      else if (msg.kind === 'dust') effects?.dust(msg.x, msg.y, msg.ms, now);
      else if (msg.kind === 'scream') effects?.scream(msg.x, msg.y, msg.ms, now);
      else if (msg.kind === 'gust') effects?.gust(msg.x, msg.y, msg.ms, now);
      else if (msg.kind === 'howl') {
        effects?.howl(msg.x, msg.y, msg.ms, now);
        sound.skill('geheul', msg);
      } else if (msg.kind === 'scent') effects?.scent(msg.x, msg.y, msg.ms, now);
      else if (msg.kind === 'burn') effects?.burn(msg.x, msg.y, msg.ms, now);
      else if (msg.kind === 'splash') {
        effects?.splash(msg.x, msg.y, msg.ms, now);
        if (world?.map.id === 'irrlichtmoor') sound.moor('moorSplash', msg);
      } else if (msg.kind === 'glare') effects?.glare(msg.x, msg.y, msg.ms, now);
      else if (msg.kind === 'mud') {
        effects?.mud(msg.x, msg.y, now);
        sound.moor('mudSplat', msg);
      } else if (msg.kind === 'puff') {
        effects?.puff(msg.x, msg.y, msg.ms, now);
        sound.moor('gulpInflate', msg);
      } else if (msg.kind === 'slam') {
        effects?.slam(msg.x, msg.y, msg.ms, now);
        sound.moor('gulpSlam', msg);
      } else if (msg.kind === 'wispout') {
        effects?.wispout(msg.x, msg.y, msg.ms, now);
        sound.moor('wispOut', msg);
      }
      else if (msg.kind === 'galewarn' || msg.kind === 'gale' || msg.kind === 'sweep' || msg.kind === 'bones' || msg.kind === 'updraft' || msg.kind === 'fall') canyonEffect(msg.kind, msg, now);
      else if (msg.kind === 'flame') {
        effects?.flame(msg.x, msg.y, msg.ms, now);
        sound.skill('flammenstoss', msg);
      } else if (msg.kind === 'provoke') {
        effects?.provoke(msg.x, msg.y, msg.ms, now);
        sound.skill('herausfordern', msg);
      } else if (msg.kind === 'endure') {
        effects?.endure(msg.x, msg.y, msg.ms, now);
        sound.skill('standhaft', msg);
      } else healerEffect(msg, now);
      return;
    case 'tongue': {
      const a = entities.get(msg.from), b = entities.get(msg.to);
      if (!a || !b) return;
      b.dragUntil = now + 500;
      effects?.tongue(a.pos.clone(), () => b.pos, now, a.monster === 'schlammschlucker' ? 1.1 : msg.core ? 0.9 : 0.4);
      sound.moor('tongueSnap', a.pos);
      return;
    }
    case 'ride':
      entities.get(msg.id)?.setRide(msg.basket);
      return;
    case 'cast': {
      const e = entities.get(msg.id);
      if (!e) return;
      castBars.start(msg.id, msg.skill, msg.ms, now);
      effects?.cast(msg.id, () => entities.get(msg.id)?.pos ?? null, msg.ms, now);
      sound.spell('zauberStart', e.pos);
      return;
    }
    case 'castEnd':
      castBars.end(msg.id);
      effects?.endCast(msg.id);
      return;
    case 'trial': {
      const what = trial.set(msg.id, myId, msg.state, now), e = entities.get(msg.id);
      if (what && e) sound.spell(what === 'an' ? 'flammeAn' : 'flammeAus', e.pos);
      return;
    }
    case 'form': {
      const e = entities.get(msg.id);
      if (e) sound.form(e, e.currentForm, msg.form);
      e?.setForm(msg.form, now);
      return;
    }
    case 'ballshot': {
      const e = entities.get(msg.id);
      e?.ballShot(msg.to, msg.ms, now);
      if (e) sound.ballShot(e);
      return;
    }
    case 'hello':
      // Neue Version auf dem Server: Seite neu laden (danach geht es mit derselben Figur weiter)
      if (msg.version && newVersion(msg.version)) return;
      hud.setRestart(null);
      // Bei jeder (Wieder-)Verbindung: entweder direkt hinein oder anmelden
      if (msg.login) accounts.start();
      else joinWithoutLogin();
      return;
    case 'restart':
      hud.setRestart(msg.at === null ? null : msg.at - net.serverNow() + Date.now());
      if (msg.at === null) hud.info('Der Neustart wurde abgesagt.');
      else hud.info(`Der Server startet in ${Math.round((msg.at - net.serverNow()) / 1000)} Sekunden neu. Dein Fortschritt wird gespeichert.`);
      return;
    case 'auth':
      accounts.onAuth(msg.account, msg.token, msg.characters);
      return;
    case 'authError':
      accounts.onError(msg.text);
      return;
    case 'chars':
      accounts.onChars(msg.characters);
      return;
    case 'welcome': {
      accounts.onWelcome();
      for (const e of entities.values()) e.dispose(scene);
      entities.clear();
      // Erste Karte aufbauen oder auf eine andere Karte wechseln
      const changed = !world || world.map.id !== msg.mapId;
      if (!world) world = new World(generateMap(msg.mapId, msg.seed), scene);
      else if (changed) world.setMap(generateMap(msg.mapId, msg.seed));
      if (changed) exitMarkers.setMap(world.map);
      if (changed) sound.setMap(world.map);
      if (changed) minimap.setMap(world.map);
      trial.setMap(world.map);
      castBars.clear();
      effects?.clear();
      gates = [];
      worldMap.setMap(msg.mapId, msg.seed);
      target = null;
      myId = msg.you;
      for (const e of msg.entities) addEntity(e);
      setSelf(msg.self);
      if (!ground) ground = new GroundLayer(world, scene);
      effects ??= new Effects(world, scene);
      ground.clear();
      for (const g of msg.ground) addGround(g);
      const me = entities.get(myId);
      if (me) cam.target.copy(clampView(new THREE.Vector3(me.pos.x, 0, me.pos.y)));
      if (changed) hud.info(GREETINGS[msg.mapId] ?? (world.map.indoor ? `Du betrittst ${world.map.name}.` : `Willkommen: ${world.map.name}.`));
      return;
    }
    case 'spawn':
      addEntity(msg.e);
      // neue Gegner fließen zusammen statt aufzuploppen – außer sie entstehen aus einer Verwandlung
      if (msg.e.monster && !msg.quiet) {
        const e = entities.get(msg.e.id);
        e?.emerge(now);
        if (e) sound.emerged(e);
      }
      return;
    case 'despawn':
      entities.get(msg.id)?.dispose(scene);
      entities.delete(msg.id);
      trial.drop(msg.id);
      return;
    case 'walk':
      entities.get(msg.id)?.startWalk(msg.walk);
      return;
    case 'stop':
      entities.get(msg.id)?.stop(msg.x, msg.y, msg.dir);
      return;
    case 'face':
      entities.get(msg.id)?.turn(msg.dir, msg.head);
      return;
    case 'attack': {
      const a = entities.get(msg.id);
      a?.attack(msg.dir, now, entities.get(msg.target)?.pos, msg.ms);
      // Eichling: die Eichel fliegt so lange, wie der Server bis zum Treffer wartet
      const tgt = entities.get(msg.target);
      if (msg.skill && THROWN[msg.skill] && a && tgt) effects?.missile(a.pos, tgt.pos, Math.max(1, Math.max(Math.abs(Math.round(tgt.pos.x - a.pos.x)), Math.abs(Math.round(tgt.pos.y - a.pos.y)))) * MISSILE_MS_PER_CELL, now, 0.6, THROWN[msg.skill]);
      if (a && msg.skill !== 'ballenstoss') sound.attack(a, msg.skill);
      if (msg.skill && msg.id === myId) hud.info(`${SKILLS[msg.skill].name}!`);
      return;
    }
    case 'hit': {
      const t = entities.get(msg.dst);
      if (!t) return;
      // Treffer erst, wenn der Schlag im Trefferbild ankommt
      const delay = msg.skill && THROWN[msg.skill] ? 0 : (entities.get(msg.src)?.impactDelay() ?? 140);
      setTimeout(() => {
        t.updateHp(msg.hp, msg.maxHp);
        if (!msg.miss) t.hurt(performance.now());
        if (!msg.miss && msg.skill === 'wuchtschlag') effects?.smash(t.pos.x, t.pos.y, performance.now(), t.midHeight());
        sound.hit(entities.get(msg.src), t, msg.miss, msg.crit, msg.skill);
        const p = project(t.headPosition(camUp));
        const text = msg.miss ? 'Miss' : String(msg.damage);
        // Schaden an der eigenen Figur rot, damit man ihn sofort von eigenen Treffern unterscheidet;
        // kritische Treffer bekommen zusätzlich den Zackenstern
        const kind = msg.miss ? 'miss' : msg.dst === myId ? 'taken' : msg.crit ? 'crit' : msg.skill ? 'skill' : 'normal';
        hud.damageNumber(p.x, p.y, text, kind, !msg.miss && msg.crit);
      }, delay);
      return;
    }
    case 'dead': {
      const e = entities.get(msg.id);
      e?.setDead(true, now);
      if (e) sound.died(e);
      if (msg.id === target) target = null;
      if (msg.id === myId) {
        target = null;
        respawnBox.hidden = false;
      } else if (e && e.state.kind !== 'monster') hud.info(`${e.state.name} fällt um.`);
      return;
    }
    case 'revive':
      if (msg.id === myId) respawnBox.hidden = true;
      entities.get(msg.id)?.setDead(false, now);
      entities.get(msg.id)?.updateHp(msg.hp, msg.maxHp);
      return;
    case 'say':
      entities.get(msg.id)?.say(msg.text, now, sayDurationMs(msg.text));
      return;
    case 'stoop':
      entities.get(msg.id)?.stoop(now);
      return;
    case 'sit':
      if (msg.id === myId) meSitting = msg.sitting;
      entities.get(msg.id)?.setSitting(msg.sitting, now);
      return;
    case 'heal': {
      const t = entities.get(msg.id);
      if (!t) return;
      t.updateHp(msg.hp, msg.maxHp);
      // jede Heilung: kurzer hellgrüner Lichtschein um die Figur
      if (msg.amount > 0) effects?.heal(t.pos.x, t.pos.y, now);
      if (msg.skill === 'heilen') {
        effects?.lanternHeal(t.pos.x, t.pos.y, now);
        sound.spell('lichtHeilen', t.pos);
      }
      if (msg.amount > 0) {
        const p = project(t.headPosition(camUp));
        hud.damageNumber(p.x, p.y, `+${msg.amount}`, 'heal');
      }
      if (msg.skill && msg.id === myId) hud.info(`${SKILLS[msg.skill].name}: +${msg.amount} HP`);
      return;
    }
    case 'levelup': {
      const t = entities.get(msg.id);
      if (!t) return;
      // Base oben, Job etwas darunter und kurz danach, damit sich beide nicht überdecken
      const show = (): void => {
        const p = project(t.headPosition(camUp));
        if (msg.kind === 'base') hud.banner(p.x, p.y - 22, 'Level Up!', 'level');
        else hud.banner(p.x, p.y + 10, 'Job Level Up!', 'job');
      };
      if (msg.kind === 'base') show();
      else setTimeout(show, 350);
      if (msg.id === myId) {
        // was das Level bringt: beim eigenen Aufstieg klein über „Level Up!“ bzw. unter „Job Level Up!“
        const gains = msg.kind === 'base' ? [`+${statPointsForLevel(msg.level)} Statuspunkte`] : jobGain(hud.job, msg.level);
        const what = gains.join(', ');
        if (what) setTimeout(() => {
          const p = project(t.headPosition(camUp));
          hud.banner(p.x, p.y + (msg.kind === 'base' ? -48 : 36), what, 'gain');
        }, msg.kind === 'base' ? 500 : 850);
        hud.info(`Du bist jetzt ${msg.kind === 'base' ? 'Base' : 'Job'}-Level ${msg.level}${what ? `: ${what}` : ''}.`);
      }
      return;
    }
    case 'exp':
      hud.info(`+${msg.base} Base-EXP · +${msg.job} Job-EXP`);
      return;
    case 'look':
      entities.get(msg.id)?.setLook(msg.look);
      if (msg.id === myId && character) {
        // Ausrüstung bleibt für das nächste Mal gemerkt (die Figur selbst kommt aus der Erstellung)
        character.look = msg.look;
        saveCharacter(character);
      }
      return;
    case 'groundAdd':
      addGround(msg.item);
      return;
    case 'groundRemove':
      ground?.remove(msg.id);
      return;
    case 'self':
      setSelf(msg.self);
      entities.get(msg.self.id)?.updateHp(msg.self.hp, msg.self.maxHp);
      return;
    case 'info':
      hud.info(msg.text);
      return;
    case 'shop':
      shop.show(msg.shop, msg.npc);
      return;
    case 'dialog':
      dialog.show(msg.npc, msg.name, msg.role, msg.text, msg.options);
      return;
    case 'partyAsk':
      party.ask(msg.from);
      return;
    case 'party':
      party.set(msg.members, world?.map.id ?? null);
      minimap.party = msg.members ?? [];
      return;
  }
}

/** Klapperschlucht: Wind, Schwanzfeger, Knochen. Wer weggeweht wird, gleitet, statt zu springen. */
function canyonEffect(kind: 'galewarn' | 'gale' | 'sweep' | 'bones' | 'updraft' | 'fall', msg: { x: number; y: number; ms: number }, now: number): void {
  effects?.[kind](msg.x, msg.y, msg.ms, now);
  sound.canyon(({ galewarn: 'boneChime', gale: 'galeBlow', sweep: 'sandSweep', bones: 'boneDie', updraft: 'galeBlow', fall: 'galeBlow' } as const)[kind], msg);
  const near = kind === 'gale' ? 9 : kind === 'sweep' ? 2.5 : kind === 'fall' || kind === 'updraft' ? 1.5 : 0;
  if (near) for (const e of entities.values()) if (e.state.kind === 'player' && Math.hypot(e.pos.x - msg.x, e.pos.y - msg.y) < near) e.dragUntil = now + 600;
}

/** Böen der Klapperschlucht nach der Serveruhr; kurz vorher klappert das nächste Knochenspiel */
const chimed = [false, false];
function canyonWind(map: MapData, me: EntityView, serverNow: number): void {
  for (const c of [0, 1] as const) {
    const g = canyonGust(c, serverNow);
    Object.assign(canyonGusts[c], g);
    if (g.warn > 0 && !chimed[c] && canyonOf(me.pos.x) === c) {
      const d = (s: { x: number; y: number }): number => Math.hypot(s.x - me.pos.x, s.y - me.pos.y);
      const chime = map.structures.filter((s) => s.kind === 'bonechime').sort((a, b) => d(a) - d(b))[0];
      if (chime) sound.canyon('boneChime', chime);
      setTimeout(() => sound.canyon('galeBlow', me.pos, 0.6), 1900);
    }
    chimed[c] = g.warn > 0;
  }
}

/** Wirkungen der Heiler-Fertigkeiten; `id`: die Figur, mit der das Licht wandert */
function healerEffect(msg: Extract<ServerMessage, { t: 'effect' }>, now: number): void {
  const { x, y, ms } = msg, who = msg.id === undefined ? undefined : entities.get(msg.id);
  const at = (): { x: number; y: number } => who?.pos ?? msg;
  const p = at();
  if (!effects) return;
  switch (msg.kind) {
    case 'segen': effects.segen(p.x, p.y, ms, now, at); sound.spell('lichtSegen', p); return;
    case 'gebet': effects.gebet(p.x, p.y, ms, now); sound.spell('lichtSegen', p); return;
    case 'beschwingen': effects.beschwingen(p.x, p.y, ms, now, at); sound.spell('lichtSchwung', p); return;
    case 'bleibeine': effects.bleibeine(p.x, p.y, ms, now); sound.spell('lichtSchwer', p); return;
    case 'laeutern': effects.laeutern(p.x, p.y, ms, now); sound.spell('lichtHeilen', p); return;
    case 'strahl': effects.strahl(p.x, p.y, ms, now, who?.midHeight()); sound.spell('lichtStrahl', p); return;
    case 'schein': effects.schein(ms, now, () => (who && entities.has(who.id) && !who.state.dead ? who.pos : null)); sound.spell('flammeAn', p); return;
    case 'stilleluft': effects.stilleluft(x, y, ms, now); sound.spell('luftStill', p); return;
    case 'sprung': effects.sprung(x, y, ms, now); sound.spell('lichtSchwung', p); return;
    case 'lichttor':
      effects.lichttor(x, y, ms, now);
      sound.spell('lichtTor', p);
      gates.push({ x: Math.floor(x), y: Math.floor(y), until: now + ms });
  }
}

function addEntity(e: EntityState): void {
  if (!world || entities.has(e.id)) return;
  const view = new EntityView(e, world, scene, overlay);
  if (e.id === myId) view.label.classList.add('self');
  const def = e.monster ? MONSTER_DEFS[e.monster] : undefined;
  if (def) {
    view.label.textContent = view.state.ally ? view.state.name : `${def.name} · Lv ${def.level}`;
    view.label.classList.add(def.boss || def.phase || def.respawnAs ? 'boss' : 'monster');
  }
  if (e.id === myId) respawnBox.hidden = !e.dead;
  if (e.kind === 'npc') view.label.classList.add('npc');
  entities.set(e.id, view);
}

// ------------------------------------------------------------ Eingabe

/** Mindest-Fangbereich um Figuren und Gegner in Bildpunkten (kleine Ziele bleiben gut klickbar) */
const PICK_SLACK_PX = 16;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

const deckPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const deckHit = new THREE.Vector3();
/**
 * Welche Zelle liegt unter dem Mauszeiger? Stege und Brücken liegen hoch über dem Grund (im Meer
 * weit darüber): Der Strahl wird zuerst gegen ihre Oberfläche geprüft, sonst landete ein Klick auf
 * die Planken ein paar Felder versetzt im Wasser. Danach das Gelände; im Meer zählt die Wasserfläche.
 */
function clickCell(w: World): [number, number] | null {
  let best: [number, number] | null = null, bestD = Infinity;
  for (const d of w.map.decks ?? []) {
    deckPlane.constant = -d.h;
    if (!raycaster.ray.intersectPlane(deckPlane, deckHit)) continue;
    // Hängebrücke: der Laufhöhe an dieser Stelle folgen
    for (let k = 0; d.sag && k < 3; k++) {
      const t = Math.max(0, Math.min(1, d.along ? (deckHit.x - d.x0) / (d.x1 - d.x0) : (deckHit.z - d.y0) / (d.y1 - d.y0)));
      deckPlane.constant = d.sag * 4 * t * (1 - t) - d.h;
      raycaster.ray.intersectPlane(deckPlane, deckHit);
    }
    // etwas Spielraum am Rand, damit ein Klick knapp neben die Kante noch auf dem Steg landet
    if (deckHit.x < d.x0 - 0.35 || deckHit.x > d.x1 + 0.35 || deckHit.z < d.y0 - 0.35 || deckHit.z > d.y1 + 0.35) continue;
    const dist = raycaster.ray.origin.distanceTo(deckHit);
    if (dist < bestD) {
      bestD = dist;
      best = [Math.floor(Math.min(d.x1 - 0.01, Math.max(d.x0, deckHit.x))), Math.floor(Math.min(d.y1 - 0.01, Math.max(d.y0, deckHit.z)))];
    }
  }
  const hit = raycaster.intersectObject(w.terrain, false)[0];
  if (hit) {
    let p = hit.point;
    // im Meer: dort klicken, wo man die Wasseroberfläche sieht
    const sea = w.map.sea?.level;
    if (sea !== undefined && p.y < sea) {
      deckPlane.constant = -sea;
      if (raycaster.ray.intersectPlane(deckPlane, deckHit)) p = deckHit;
    }
    const dist = raycaster.ray.origin.distanceTo(p);
    if (dist < bestD) best = [Math.floor(p.x), Math.floor(p.z)];
  }
  return best;
}

/** Was der Zeiger meint, das kein Boden ist: offenes Lichttor, in der Prüfung Laternen und Tische */
const gateBox = new THREE.Box3(), gateHit = new THREE.Vector3();
function pickSpot(): [number, number] | null {
  const now = performance.now();
  for (const g of gates) {
    if (g.until < now || !world) continue;
    const h = world.heightAt(g.x + 0.5, g.y + 0.5);
    gateBox.min.set(g.x - 0.3, h, g.y + 0.2);
    gateBox.max.set(g.x + 1.3, h + 2.3, g.y + 0.8);
    if (raycaster.ray.intersectBox(gateBox, gateHit)) return [g.x, g.y];
  }
  return trial.pick(raycaster.ray);
}

/** Ziel für Heilung und Segen: Spielfiguren; Heilen verletzt dazu Untote */
const blessable = (e: EntityView): boolean => e.state.kind === 'player' || (hud.armed === 'heilen' && !!e.monster && !e.state.ally && raceOf(e.monster) === 'untote');
/** `friends`: nur Spielfiguren, auch die eigene (für Heilung und Segen) */
function pick(clientX: number, clientY: number, friends = false): { entity: EntityView | null; cell: [number, number] | null; item: number | null } {
  const r = canvas.getBoundingClientRect();
  pointer.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const sprites = [...entities.values()].filter((e) => (friends ? blessable(e) && !e.state.dead : e.id !== myId && !e.state.dead && !e.state.ally && !e.currentForm.out)).map((e) => e.sprite);
  // Nur sichtbare Pixel zählen: Der Strahl trifft das ganze Bildrechteck, geprüft wird das Pixel darunter
  let entity: EntityView | null = null;
  for (const hit of raycaster.intersectObjects(sprites, false)) {
    const ev = entities.get(hit.object.userData.entityId as number);
    if (ev && hit.uv && ev.hitTest(hit.uv)) {
      entity = ev;
      break;
    }
  }
  // Danebengeklickt? Gegner, Händler und Mitspieler haben einen Fangbereich um ihre Mitte:
  // ein Streifen von den Füßen bis zum Kopf, ein Stück breiter als die Figur selbst
  const item = ground && !friends ? ground.pickAt(clientX - r.left, clientY - r.top, camera, r.width, r.height) : null;
  if (!entity && item === null) {
    let bestD = Infinity;
    const px = clientX - r.left, py = clientY - r.top;
    const toScreen = (v: THREE.Vector3): [number, number, number] => {
      v.project(camera);
      return [((v.x + 1) / 2) * r.width, ((1 - v.y) / 2) * r.height, v.z];
    };
    for (const ev of entities.values()) {
      if (ev.state.dead || ev.currentForm.out || (friends ? !blessable(ev) : ev.id === myId || ev.state.ally || ev.state.kind === 'player')) continue;
      const [fx, fy, fz] = toScreen(ev.footPosition());
      const [hx, hy] = toScreen(ev.headPosition(camUp));
      if (fz > 1) continue;
      // Abstand zur Strecke Füße–Kopf
      const dx = hx - fx, dy = hy - fy, len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((px - fx) * dx + (py - fy) * dy) / len2));
      const d = Math.hypot(px - (fx + dx * t), py - (fy + dy * t));
      const reach = Math.max(PICK_SLACK_PX, Math.sqrt(len2) * 0.28);
      if (d <= reach && d < bestD) {
        bestD = d;
        entity = ev;
      }
    }
  }
  let cell: [number, number] | null = null;
  if (world) {
    cell = clickCell(world);
  }
  return { entity, cell, item };
}

let dragging = false;
let lastX = 0;
/** Wo die rechte Maustaste gedrückt wurde (zum Unterscheiden: Klick oder Kamera drehen) */
let rightDown: { x: number; y: number } | null = null;
// Linke Maustaste gedrückt halten: Die Figur folgt laufend dem Mauszeiger
const hold = { active: false, x: 0, y: 0, cell: '', sentAt: 0 };
const HOLD_RESEND_MS = 160;
function followPointer(now: number): void {
  if (!hold.active || now - hold.sentAt < HOLD_RESEND_MS) return;
  const { cell } = pick(hold.x, hold.y);
  if (!cell) return;
  const key = `${cell[0]},${cell[1]}`;
  if (key === hold.cell) return;
  hold.cell = key;
  hold.sentAt = now;
  net.send({ t: 'move', x: cell[0], y: cell[1] });
}
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
// Gegenstand aus dem Inventar in die Welt ziehen: auf den Boden werfen
canvas.addEventListener('dragover', (e) => {
  if (e.dataTransfer?.types.includes(DRAG.item)) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  }
});
canvas.addEventListener('drop', (e) => {
  if (!e.dataTransfer?.types.includes(DRAG.item)) return;
  e.preventDefault();
  const data = JSON.parse(e.dataTransfer.getData(DRAG.item)) as ItemDrag;
  if (data.slot) net.send({ t: 'drop', slot: data.slot });
  else if (data.uid !== undefined) net.send({ t: 'drop', uid: data.uid });
});
canvas.addEventListener('pointerdown', (e) => {
  if (e.button === 2) {
    // Doppel-Rechtsklick: Kamera zurück in die Startansicht
    const now = performance.now();
    if (now - lastRight.at < 400 && Math.hypot(e.clientX - lastRight.x, e.clientY - lastRight.y) < 10) {
      // auf dem kürzesten Weg zurückdrehen
      const yaw = cam.yaw - Math.round((cam.yaw - CAM_START.yaw) / (Math.PI * 2)) * Math.PI * 2;
      camReset = { at: now, yaw, pitch: cam.pitch, dist: cam.dist };
      lastRight = { at: -1e9, x: 0, y: 0 };
    } else lastRight = { at: now, x: e.clientX, y: e.clientY };
    rightDown = { x: e.clientX, y: e.clientY };
    dragging = true;
    lastX = e.clientX;
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  if (e.button !== 0) return;
  if (supportArmed()) {
    // Heilung oder Segen in der Hand: Figur anklicken (auch die eigene); daneben geklickt legt sie weg
    const friend = pick(e.clientX, e.clientY, true).entity;
    if (friend) {
      castOn(friend.id);
      return;
    }
    hud.setArmedSkill(null);
  }
  const { entity, cell, item } = pick(e.clientX, e.clientY);
  if (item !== null && !entity) {
    // Gegenstand aufheben: Die Figur läuft hin, falls sie nicht daneben steht
    target = null;
    net.send({ t: 'pickup', id: item });
    return;
  }
  if (entity && entity.state.kind === 'npc') {
    // Händlerin ansprechen: Die Figur läuft hin, dann öffnet sich der Laden
    target = null;
    hud.setArmedSkill(null);
    net.send({ t: 'talk', id: entity.id });
    return;
  }
  if (entity && (entity.state.kind === 'dummy' || entity.state.kind === 'monster')) {
    target = entity.id;
    if (hud.armed) {
      net.send({ t: 'skill', skill: hud.armed, target: entity.id });
      hud.setArmedSkill(null);
    } else {
      net.send({ t: 'attack', target: entity.id });
    }
    return;
  }
  hud.setArmedSkill(null);
  const me = entities.get(myId);
  if (cell && me && (meSitting || e.shiftKey)) {
    // Umschauen statt Laufen: erster Klick dreht den Kopf, ein weiterer den Körper
    net.send({ t: 'face', dir: directionToward(me.state.x, me.state.y, cell[0], cell[1]) });
    return;
  }
  // Laterne, Tisch oder Lichttor angeklickt: hingehen
  const spot = pickSpot();
  if (spot) {
    target = null;
    net.send({ t: 'move', x: spot[0], y: spot[1] });
    showMarker(spot);
    return;
  }
  // Tür, Torbogen oder Wand neben einem Eingang angeklickt: hineingehen
  const exit = exitMarkers.pick(raycaster.ray, cell);
  const me2 = entities.get(myId);
  const into = exit && me2 ? exitMarkers.cellOf(exit, me2.state.x, me2.state.y) : null;
  if (into) {
    target = null;
    net.send({ t: 'move', x: into[0], y: into[1] });
    showMarker(into);
    return;
  }
  if (cell) {
    target = null;
    net.send({ t: 'move', x: cell[0], y: cell[1] });
    showMarker(cell);
    Object.assign(hold, { active: true, x: e.clientX, y: e.clientY, cell: `${cell[0]},${cell[1]}`, sentAt: performance.now() });
    canvas.setPointerCapture(e.pointerId);
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (hold.active) {
    hold.x = e.clientX;
    hold.y = e.clientY;
  }
  if (dragging) {
    if (e.clientX !== lastX) camReset = null; // selbst drehen bricht die Rückfahrt ab
    cam.yaw -= (e.clientX - lastX) * 0.008;
    lastX = e.clientX;
    return;
  }
  const { entity, item, cell } = pick(e.clientX, e.clientY, supportArmed());
  // Zeiger passend zum Ziel: Schwert über Gegnern, Sprechblase über Händlern, Tür über Eingängen, Hand über Beute
  const kind = entity?.state.kind;
  const over = kind === 'monster' || kind === 'dummy' ? 'attack' : kind === 'npc' ? 'talk' : item !== null ? 'loot' : !entity && pickSpot() ? 'target' : !entity && exitMarkers.pick(raycaster.ray, cell) ? 'door' : entity ? 'target' : null;
  setHoverCursor(over);
  hovered = entity?.id ?? null;
  hoveredItem = entity ? null : item;
});
canvas.addEventListener('pointerup', (e) => {
  if (e.button === 2) {
    dragging = false;
    // Rechtsklick ohne Ziehen auf eine andere Spielfigur: Menü (z. B. in die Gruppe einladen)
    if (rightDown && Math.hypot(e.clientX - rightDown.x, e.clientY - rightDown.y) < 6) {
      const { entity } = pick(e.clientX, e.clientY);
      if (entity && entity.state.kind === 'player' && entity.id !== myId) party.menu(e.clientX, e.clientY, entity.state.name, entity.id);
    }
    rightDown = null;
  }
  if (e.button === 0) hold.active = false;
});
canvas.addEventListener('lostpointercapture', () => {
  hold.active = false;
  dragging = false;
});
window.addEventListener('blur', () => (hold.active = false));
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    camReset = null;
    cam.dist = Math.max(9, Math.min(34, cam.dist * Math.exp(e.deltaY * 0.001)));
  },
  { passive: false },
);
// Chat: Enter öffnet eine schmale Eingabezeile über der Skillleiste, Enter schickt ab, Esc bricht ab.
// Kein Chatfenster: Was gesagt wird, steht als Sprechblase über der Figur.
const chatInput = document.createElement('input');
chatInput.id = 'chat-input';
chatInput.maxLength = SAY_MAX;
chatInput.placeholder = 'Sagen … (Enter schickt ab, Esc schließt)';
chatInput.autocomplete = 'off';
chatInput.hidden = true;
document.body.append(chatInput);
function closeChat(): void {
  chatInput.value = '';
  chatInput.hidden = true;
  chatInput.blur();
}
chatInput.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter') {
    const text = cleanSay(chatInput.value);
    if (text) net.send({ t: 'say', text });
    closeChat();
  } else if (e.key === 'Escape') closeChat();
});
chatInput.addEventListener('blur', () => {
  if (!chatInput.value) chatInput.hidden = true;
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.repeat && myId >= 0 && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement) && !options.busy) {
    e.preventDefault();
    chatInput.hidden = false;
    chatInput.focus();
    return;
  }
  if (e.repeat || myId < 0 || e.target instanceof HTMLInputElement) return;
  if (options.busy) return;
  const slot = skillbar.slotForKey(e.key);
  if (slot >= 0) {
    e.preventDefault();
    skillbar.trigger(slot);
  }
  else if (e.key === 'x' || e.key === 'X') net.send({ t: 'sit' });
  else if (e.key === 'a' || e.key === 'A') hud.toggleStats();
  else if (e.key === 'i' || e.key === 'I' || e.key === 'e' || e.key === 'E') inventory.toggle();
  else if (e.key === 's' || e.key === 'S') skillbook.toggle();
  else if (e.key === 'o' || e.key === 'O') options.toggle();
  else if (e.key === 'm' || e.key === 'M') worldMap.toggle();
  else if (e.key === 'F2') {
    e.preventDefault();
    dev.toggle();
  } else if (e.key === 'Escape') {
    hud.setArmedSkill(null);
    hud.toggleStats(false);
    inventory.toggle(false);
    skillbook.toggle(false);
    options.toggle(false);
    worldMap.toggle(false);
    dev.toggle(false);
    shop.close();
    dialog.close();
  }
});

let hovered: number | null = null;
const HOVER_CLASSES = ['over-target', 'over-attack', 'over-talk', 'over-door', 'over-loot'];
let hoverCursor: string | null = null;
function setHoverCursor(over: string | null): void {
  if (over === hoverCursor) return;
  hoverCursor = over;
  document.body.classList.remove(...HOVER_CLASSES);
  if (over) document.body.classList.add(`over-${over}`);
}
let hoveredItem: number | null = null;
const itemLabel = document.createElement('div');
itemLabel.className = 'name-label item-label';
itemLabel.hidden = true;
overlay.append(itemLabel);

/**
 * Passt die Version des Servers nicht zum geladenen Spiel, wird neu geladen (true). Einmal pro
 * Version: Kommt danach immer noch das alte Spiel (Zwischenspeicher), steht ein Hinweis da.
 */
function newVersion(server: string): boolean {
  if (server === 'dev' || __SWIFT_VERSION__ === 'dev' || server === __SWIFT_VERSION__) return false;
  const KEY = 'swift-tuttle:neu-geladen-fuer';
  let tried: string | null = null;
  try {
    tried = sessionStorage.getItem(KEY);
    sessionStorage.setItem(KEY, server);
  } catch {
    // ohne Speicher: einfach neu laden
  }
  if (tried === server) {
    hud.setStatus('Es gibt eine neue Version. Bitte lade die Seite neu (Strg + F5).');
    return true;
  }
  accounts.continueAfterReload();
  location.reload();
  return true;
}

/** Fähigkeit: auf das aktuelle Ziel anwenden oder auf den nächsten Klick warten. */
function useSkill(id: string): void {
  if (selfState && !selfState.skills[id]) {
    hud.info(`${SKILLS[id]?.name ?? 'Das'} hast du noch nicht gelernt – im Skillbuch (S), ab Job-Level ${SKILLS[id]?.jobLevel ?? 1}.`);
    return;
  }
  const kind = SKILLS[id]?.kind;
  if (kind === 'passive') {
    hud.info(`${SKILLS[id].name} wirkt von selbst.`);
    return;
  }
  if (kind === 'self' || kind === 'area') {
    net.send({ t: 'skill', skill: id, target: myId });
    return;
  }
  if (kind === 'menu') {
    net.send({ t: 'skill', skill: id, target: myId });
    return;
  }
  if (kind === 'support') {
    // zweimal drücken wirkt auf die eigene Figur, sonst wartet sie auf einen Klick
    if (hud.armed === id) castOn(myId);
    else {
      hud.setArmedSkill(id);
      hud.info(`${SKILLS[id].name}: Figur anklicken${id === 'heilen' ? ' (verletzt Untote)' : ''} – oder die Taste noch einmal drücken für dich selbst.`);
    }
    return;
  }
  if (target !== null && entities.get(target) && !entities.get(target)!.state.dead) {
    net.send({ t: 'skill', skill: id, target });
  } else {
    hud.setArmedSkill(hud.armed === id ? null : id);
  }
}

/** Liegt gerade eine Fertigkeit für andere in der Hand? */
function supportArmed(): boolean {
  return hud.armed !== null && SKILLS[hud.armed]?.kind === 'support';
}

/** Die Fertigkeit in der Hand auf eine Figur wirken */
function castOn(id: number): void {
  if (!supportArmed()) return;
  net.send({ t: 'skill', skill: hud.armed!, target: id });
  hud.setArmedSkill(null);
}

// Markierung für das Laufziel: vier kleine Winkel an den Ecken des Feldes
function cornerMarks(): THREE.BufferGeometry {
  const at = 0.4, len = 0.17, w = 0.05, v: number[] = [];
  const box = (x0: number, z0: number, x1: number, z1: number): void => void v.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0);
  for (const [x, z] of [[-at, -at], [at - len, -at], [-at, at - w], [at - len, at - w]]) box(x, z, x + len, z + w);
  for (const [x, z] of [[-at, -at], [at - w, -at], [-at, at - len], [at - w, at - len]]) box(x, z, x + w, z + len);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
}
const marker = new THREE.Mesh(
  cornerMarks(),
  new THREE.MeshBasicMaterial({ color: 0xfff1c2, transparent: true, opacity: 0, depthWrite: false }),
);
scene.add(marker);
let markerAt = 0;
function showMarker([x, y]: [number, number]): void {
  if (!world) return;
  marker.position.set(x + 0.5, world.heightAt(x + 0.5, y + 0.5) + 0.04, y + 0.5);
  markerAt = performance.now();
}

// ------------------------------------------------------------ Bildschleife

function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const tmp = new THREE.Vector3();
const camUp = new THREE.Vector3(0, 1, 0);
function project(v: THREE.Vector3): { x: number; y: number; visible: boolean } {
  tmp.copy(v).project(camera);
  return {
    x: ((tmp.x + 1) / 2) * window.innerWidth,
    y: ((1 - tmp.y) / 2) * window.innerHeight,
    visible: tmp.z < 1 && Math.abs(tmp.x) < 1.2 && Math.abs(tmp.y) < 1.2,
  };
}

/**
 * Der Kartenrand ist der Bildrand (überall, wie in der Stadt): Das Kameraziel wird so verschoben,
 * dass die sichtbare Bodenfläche innerhalb der Karte bleibt (oder innerhalb von map.view). Dafür werden die Bildecken auf den
 * Boden projiziert; die Fläche hängt nur von Drehung, Neigung und Abstand ab, nicht vom Ziel.
 */
const viewCam = new THREE.PerspectiveCamera();
function clampView(t: THREE.Vector3): THREE.Vector3 {
  if (!world) return t;
  viewCam.copy(camera);
  const horiz = Math.cos(cam.pitch) * cam.dist;
  viewCam.position.set(t.x + Math.sin(cam.yaw) * horiz, t.y + Math.sin(cam.pitch) * cam.dist, t.z + Math.cos(cam.yaw) * horiz);
  viewCam.lookAt(t.x, t.y + 0.6, t.z);
  viewCam.updateMatrixWorld();
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  // Bildmitte links/rechts und oben/unten: so bleibt die eigene Figur (nahe der Mitte) immer im Bild
  for (const [nx, ny] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) {
    const dir = new THREE.Vector3(nx, ny, 0.5).unproject(viewCam).sub(viewCam.position);
    // über dem Horizont: so weit wie die Sicht reicht
    const k = dir.y < -1e-3 ? (t.y - viewCam.position.y) / dir.y : 60 / dir.length();
    const hx = viewCam.position.x + dir.x * k, hz = viewCam.position.z + dir.z * k;
    x0 = Math.min(x0, hx); x1 = Math.max(x1, hx); z0 = Math.min(z0, hz); z1 = Math.max(z1, hz);
  }
  const v = world.map.view ?? { x0: 0, y0: 0, x1: world.map.width, y1: world.map.height };
  // Passt der Ausschnitt nicht hinein (kleine Räume), wird mittig ausgerichtet
  const fit = (lo: number, hi: number, a: number, b: number): number => (hi - lo >= b - a ? (a + b) / 2 - (lo + hi) / 2 : lo < a ? a - lo : hi > b ? b - hi : 0);
  t.x += fit(x0, x1, v.x0, v.x1);
  t.z += fit(z0, z1, v.y0, v.y1);
  return t;
}

function frame(now: number): void {
  const serverNow = net.serverNow();
  const me = entities.get(myId);
  if (me && world) {
    // Kamera folgt weich der eigenen Figur (in der Stadt nicht über die Mauer hinaus)
    cam.target.lerp(clampView(new THREE.Vector3(me.pos.x, me.groundY(), me.pos.y)), 0.12);
    world.follow(cam.target.x, cam.target.z);
    world.fadeAround(me.pos.x, me.pos.y);
  }
  if (camReset) {
    const k = Math.min(1, (now - camReset.at) / CAM_RESET_MS), ease = 1 - (1 - k) ** 3;
    cam.yaw = THREE.MathUtils.lerp(camReset.yaw, CAM_START.yaw, ease);
    cam.pitch = THREE.MathUtils.lerp(camReset.pitch, CAM_START.pitch, ease);
    cam.dist = THREE.MathUtils.lerp(camReset.dist, CAM_START.dist, ease);
    if (k >= 1) camReset = null;
  }
  const horiz = Math.cos(cam.pitch) * cam.dist;
  camera.position.set(
    cam.target.x + Math.sin(cam.yaw) * horiz,
    cam.target.y + Math.sin(cam.pitch) * cam.dist,
    cam.target.z + Math.cos(cam.yaw) * horiz,
  );
  camera.lookAt(cam.target.x, cam.target.y + 0.6, cam.target.z);

  camera.updateMatrixWorld();
  followPointer(now);
  camUp.setFromMatrixColumn(camera.matrixWorld, 1);
  if (world?.map.id === 'irrlichtmoor') sinkPlanks(world.map, entities.values(), now);
  if (world?.map.id === 'klapperschlucht' && me) canyonWind(world.map, me, serverNow);
  world?.update(now);
  exitMarkers.update(now);
  ground?.update(now);
  effects?.update(now, camUp);
  const hoverPos = hoveredItem !== null ? ground?.positionOf(hoveredItem) : null;
  if (hoveredItem !== null && hoverPos) {
    const p = project(hoverPos.addScaledVector(camUp, 0.45));
    itemLabel.textContent = ground!.nameOf(hoveredItem);
    itemLabel.hidden = !p.visible;
    itemLabel.style.left = `${p.x}px`;
    itemLabel.style.top = `${p.y}px`;
  } else itemLabel.hidden = true;
  // Wer vom Stand weggeht, schließt den Laden
  if (shop.open && shop.npc !== null) {
    const n = entities.get(shop.npc), me = entities.get(myId);
    // (mit der aktuellen Position, nicht mit dem Startpunkt eines Laufwegs)
    if (!n || !me || Math.max(Math.abs(n.pos.x - me.pos.x), Math.abs(n.pos.y - me.pos.y)) > SHOP_RANGE + 1.5) shop.close();
  }
  if (dialog.open && dialog.npc !== null) {
    const n = entities.get(dialog.npc), me = entities.get(myId);
    if (!n || !me || Math.max(Math.abs(n.pos.x - me.pos.x), Math.abs(n.pos.y - me.pos.y)) > SHOP_RANGE + 1.5) dialog.close();
  }
  sound.update(now, entities.get(myId)?.pos ?? null, cam.yaw, entities.values());
  for (const e of entities.values()) {
    e.update(now, serverNow, cam.yaw);
    // Namen bei Ziel, Maus und eigener Figur; HP-Balken bei verletzten Puppen und Gegnern, dem Ziel und der eigenen Figur
    const showName = (e.id === myId || e.id === hovered || e.id === target || !!e.state.ally) && !(e.monster && e.state.dead);
    const head = project(e.headPosition(camUp));
    const foot = project(e.footPosition());
    e.label.hidden = !showName || !head.visible;
    e.label.style.left = `${head.x}px`;
    e.label.style.top = `${head.y - 26}px`;
    // Sprechblase über dem Kopf (über dem Namen, falls der zu sehen ist); blendet am Ende aus
    const talking = now < e.bubbleUntil && head.visible;
    e.bubble.hidden = !talking;
    if (talking) {
      e.bubble.style.left = `${head.x}px`;
      e.bubble.style.top = `${head.y - (showName ? 34 : 14)}px`;
      const left = e.bubbleUntil - now, age = now - e.bubbleAt;
      e.bubble.style.opacity = String(Math.min(1, left / 400, age / 120));
    }
    const showHp = barsShown() && ((e.state.kind !== 'player' && e.state.hp < e.state.maxHp) || e.id === myId || e.id === target);
    e.hpBar.hidden = !showHp || !!e.currentForm.out || e.state.dead || !foot.visible;
    e.hpBar.style.left = `${foot.x}px`;
    e.hpBar.style.top = `${foot.y + 6}px`;
  }
  minimap.update(now, me, entities.values());
  trial.update(now, me, entities, project, camUp);
  castBars.update(now, entities, project, camUp);
  const mt = (now - markerAt) / 700;
  (marker.material as THREE.MeshBasicMaterial).opacity = mt < 1 ? 0.9 * (1 - mt) : 0;
  marker.scale.setScalar(1.15 - Math.min(1, mt * 3) * 0.15);

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
// Erst die Figur erstellen (oder die letzte übernehmen), dann verbinden
// Erst verbinden: Der Server sagt mit `hello`, ob eine Anmeldung nötig ist
net.connect();

// Nur im Entwicklungsmodus: Zugriff für automatische Tests und die Browser-Konsole
if (import.meta.env.DEV) {
  (window as unknown as { swift: unknown }).swift = { net, entities, get ground() { return ground; }, cam, camera, hud, music, useSkill, get myId() { return myId; }, exitMarkers, renderer, scene, THREE, sound, get effects() { return effects; } };
}
