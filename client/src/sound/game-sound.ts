// Geräusche im Spiel: ordnet Ereignissen (Schlag, Treffer, Umfallen, Erscheinen, Bewegung) die
// Geräusche aus sfx.ts zu, macht sie leiser mit der Entfernung und lässt sie von links oder rechts
// kommen. Dazu die Umgebung je nach Karte (Vögel, Wind, Bach in der Nähe von Wasser).
// Schritte der Figur gibt es bewusst nicht. Lautstärke und Stummschalten merkt sich der Browser.

import { Ground, type MapData, type MonsterForm } from '../../../shared/src/index.js';
import { Ambience } from './ambience.js';
import { Sfx, type SfxName } from './sfx.js';

const STORE_KEY = 'swift-tuttle:geraeusche';
const DEFAULT_VOLUME = 0.7;
/** Ab dieser Entfernung (Felder) hört man einen Gegner nicht mehr */
const HEAR_RANGE = 14;

type Family = 'glibber' | 'raupe' | 'kokon' | 'falter' | 'kaefer' | 'pilz' | 'holz' | 'ratte' | 'fledermaus' | 'adler' | 'wolf' | 'ameise' | 'kroete' | 'irrlicht' | 'echse' | 'gerippe';
const FAMILY: Record<string, Family> = {
  glibber: 'glibber', moosglibber: 'glibber', bachglibber: 'glibber', urglibber: 'glibber', glutglibber: 'glibber', frostglibber: 'glibber', nebelglibber: 'glibber',
  stachelraupe: 'raupe', distelraupe: 'raupe', rostraupe: 'raupe', borstenmutter: 'raupe',
  seidenkokon: 'kokon', riesenkokon: 'kokon',
  daemmerfalter: 'falter', daemmerkoenigin: 'falter',
  kullerkaefer: 'kaefer', mooswaelzer: 'kaefer', dornwaelzer: 'kaefer', alterwaelzer: 'kaefer', alterwaelzer_wild: 'kaefer',
  kugelkaefer: 'kaefer', panzerkugler: 'kaefer', steinkugler: 'kaefer', kugelkoenig: 'kaefer',
  sporling: 'pilz', hutling: 'pilz', giftling: 'pilz', leuchtling: 'pilz', morchling: 'pilz', myzelkoenig: 'pilz',
  zweigling: 'holz', eichling: 'holz', rindenwicht: 'holz', moosknorz: 'holz', altknorr: 'holz',
  kanalratte: 'ratte', rattenlaeufer: 'ratte', pestratte: 'ratte', rattenkoenig: 'ratte',
  flederling: 'fledermaus', kreischer: 'fledermaus', saugflatterer: 'fledermaus', nachtschwinge: 'fledermaus',
  schlammwaelzer: 'kaefer', rohrkugler: 'kaefer',
  jungadler: 'adler', felsadler: 'adler', seeadler: 'adler', sturmkoenig: 'adler',
  duenenschakal: 'wolf', wuestenwolf: 'wolf', glutwolf: 'wolf', fahlmaehne: 'wolf',
  sandameise: 'ameise', feuerameise: 'ameise', saeureameise: 'ameise', brutpflegerin: 'ameise', soldatenameise: 'ameise', schwarmameise: 'ameise', ameisenkoenigin: 'ameise',
  moorkroete: 'kroete', feuerunke: 'kroete', schlammschlucker: 'kroete', irrlicht: 'irrlicht', moorlaterne: 'irrlicht',
  geroellechse: 'echse', kluftwaran: 'echse', klapperbein: 'gerippe', knochenschuetze: 'gerippe', schluchtharpyie: 'adler',
};
const HURT: Record<Family, SfxName> = { glibber: 'glibberHurt', raupe: 'raupeHurt', kokon: 'kokonPulse', falter: 'falterFlutter', kaefer: 'kaeferHurt', pilz: 'glibberHurt', holz: 'holzHurt', ratte: 'ratSqueak', fledermaus: 'batScreech', adler: 'eagleHurt', wolf: 'wolfHurt', ameise: 'antHurt', kroete: 'toadHurt', irrlicht: 'wispHurt', echse: 'lizardHurt', gerippe: 'boneHurt' };
const DIE: Record<Family, SfxName> = { glibber: 'glibberDie', raupe: 'raupeDie', kokon: 'raupeDie', falter: 'raupeDie', kaefer: 'kaeferDie', pilz: 'glibberDie', holz: 'kaeferDie', ratte: 'ratDie', fledermaus: 'batDie', adler: 'eagleDie', wolf: 'wolfDie', ameise: 'antDie', kroete: 'toadDie', irrlicht: 'wispOut', echse: 'lizardDie', gerippe: 'boneDie' };
/** Geräusch beim Fortbewegen und wie oft (ms) */
const MOVE: Partial<Record<Family, [SfxName, number]>> = { glibber: ['glibberHop', 620], raupe: ['raupeCrawl', 760], falter: ['falterFlutter', 520], kaefer: ['kaeferWalk', 380], pilz: ['glibberHop', 660], fledermaus: ['batFlutter', 560], adler: ['eagleWing', 720], kroete: ['toadHop', 740], irrlicht: ['wispFlicker', 900], gerippe: ['boneRattle', 520], echse: ['lizardStep', 460] };
/** Angriff eines Gegners: kurzes Ausholgeräusch seiner Familie */
const ATTACK: Record<Family, SfxName> = { glibber: 'glibberHop', raupe: 'raupeCrawl', kokon: 'kokonPulse', falter: 'falterFlutter', kaefer: 'kaeferWalk', pilz: 'glibberHop', holz: 'swingClub', ratte: 'ratBite', fledermaus: 'batFlutter', adler: 'eagleCry', wolf: 'wolfBite', ameise: 'antClick', kroete: 'toadCroak', irrlicht: 'wispStrike', echse: 'lizardHiss', gerippe: 'boneRattle' };

const WEAPON: Record<string, [SfxName, SfxName]> = {
  dagger: ['swingDagger', 'hitDagger'],
  sword: ['swingSword', 'hitSword'],
  greatsword: ['swingSword', 'hitSword'],
  club: ['swingClub', 'hitClub'],
  bigclub: ['swingClub', 'hitClub'],
  staff: ['swingClub', 'hitClub'],
  knorrstab: ['swingClub', 'hitClub'],
  zahndolch: ['swingDagger', 'hitDagger'],
  fahlzahn: ['swingSword', 'hitSword'],
  zepter: ['swingClub', 'hitClub'],
  schilfstab: ['swingClub', 'hitClub'],
  zackenklinge: ['swingSword', 'hitSword'],
  sturmklinge: ['swingSword', 'hitSword'],
  windstab: ['swingClub', 'hitClub'],
  mace: ['swingMace', 'hitMace'],
  axe: ['swingAxe', 'hitAxe'],
};
const weaponSounds = (weapon: string | undefined): [SfxName, SfxName] => WEAPON[weapon ?? 'none'] ?? ['swingFist', 'hitFist'];

/** Was die Sound-Steuerung über eine Figur in der Welt wissen muss. */
export interface Hearable {
  pos: { x: number; y: number };
  monster: string | null;
  state: { look: { weapon: string } | null; dead: boolean };
  moving?: boolean;
}

interface Settings {
  volume: number;
  muted: boolean;
}
function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as Partial<Settings> | null;
    const v = Number(raw?.volume);
    return { volume: Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : DEFAULT_VOLUME, muted: raw?.muted === true };
  } catch {
    return { volume: DEFAULT_VOLUME, muted: false };
  }
}

export class GameSound {
  private readonly sfx = new Sfx();
  private readonly amb = new Ambience();
  private settings = load();
  private ac: AudioContext | null = null;
  private out: GainNode | null = null;
  /** Hörposition (eigene Figur) und Kameradrehung für links/rechts */
  private ear = { x: 0, y: 0, yaw: 0 };
  private readonly loopAt = new WeakMap<object, number>();
  private map: MapData | null = null;
  private ambAt = 0;

  constructor() {
    // Browser spielen Ton erst nach einer Eingabe ab
    const start = (): void => {
      window.removeEventListener('pointerdown', start, true);
      window.removeEventListener('keydown', start, true);
      this.ensure();
    };
    window.addEventListener('pointerdown', start, true);
    window.addEventListener('keydown', start, true);
  }

  private ensure(): boolean {
    if (!this.ac) {
      try {
        this.ac = new AudioContext();
      } catch {
        return false;
      }
      this.out = this.ac.createGain();
      this.out.connect(this.ac.destination);
      this.sfx.useContext(this.ac, this.out);
      this.sfx.volume = 1;
      this.amb.useContext(this.ac, this.out);
      this.applyVolume();
    }
    if (this.ac.state === 'suspended') void this.ac.resume();
    return true;
  }

  private applyVolume(): void {
    if (this.out) this.out.gain.value = this.settings.muted ? 0 : this.settings.volume;
  }

  // ---- Einstellungen (Optionen)
  get volume(): number {
    return this.settings.volume;
  }
  get muted(): boolean {
    return this.settings.muted;
  }
  setVolume(v: number): void {
    this.settings.volume = Math.max(0, Math.min(1, v));
    this.save();
  }
  setMuted(m: boolean): void {
    this.settings.muted = m;
    this.save();
  }
  private save(): void {
    this.applyVolume();
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(this.settings));
    } catch {
      // ohne Speicher gilt die Einstellung nur bis zum Neuladen
    }
  }

  /** Abspielen an einer Stelle der Welt: leiser mit der Entfernung, links/rechts nach Kamera. */
  private at(name: SfxName, p: { x: number; y: number }, vol = 1, delay = 0): void {
    if (!this.ac || this.settings.muted) return;
    const dx = p.x - this.ear.x, dy = p.y - this.ear.y, d = Math.hypot(dx, dy);
    if (d > HEAR_RANGE) return;
    const fall = 1 - (d / HEAR_RANGE) ** 1.5;
    // rechts im Bild: Kamera-Rechtsvektor (cos yaw, −sin yaw) in Weltkoordinaten (x, z)
    const right = dx * Math.cos(this.ear.yaw) - dy * Math.sin(this.ear.yaw);
    this.sfx.play(name, { vol: vol * fall, pan: Math.max(-0.8, Math.min(0.8, right / 8)), delay });
  }

  /** Jemand holt zum Schlag aus (mit Fertigkeit eigener Schwung). */
  attack(e: Hearable, skill?: string): void {
    if (skill === 'wuchtschlag') this.at('wuchtSwing', e.pos);
    else if (skill === 'flammenstoss' || skill === 'herausfordern' || skill === 'standhaft' || skill === 'lichtstrahl') return; // eigene Geräusche über skill()
    else if (e.monster) {
      const f = FAMILY[e.monster];
      if (f) this.at(ATTACK[f], e.pos, 0.7);
    } else this.at(weaponSounds(e.state.look?.weapon)[0], e.pos);
  }

  /** Der Schlag kommt an (zum Zeitpunkt des Trefferbilds). */
  hit(src: Hearable | undefined, dst: Hearable, miss: boolean, crit: boolean, skill?: string): void {
    if (skill === 'bluten' || skill === 'absturz') return;
    if (miss) {
      this.at('miss', dst.pos);
      return;
    }
    // Zauber: der Strahl hat sein eigenes Geräusch
    if (skill === 'lichtstrahl' || skill === 'laternenschein' || skill === 'heilen') {
      const f = dst.monster ? FAMILY[dst.monster] : undefined;
      if (f) this.at(HURT[f], dst.pos, 0.9, 0.03);
      return;
    }
    this.at(src && !src.monster ? weaponSounds(src.state.look?.weapon)[1] : 'hitFist', dst.pos);
    if (crit) this.at('crit', dst.pos, 1, 0.015);
    if (skill === 'wuchtschlag') this.at('wuchtHit', dst.pos, 1, 0.005);
    const f = dst.monster ? FAMILY[dst.monster] : undefined;
    if (f) this.at(HURT[f], dst.pos, 0.9, 0.03);
  }

  /** Fertigkeit mit eigenem Geräusch an einer Stelle (Flammenstoß, Herausfordern, Standhaft). */
  skill(name: 'flammenstoss' | 'herausfordern' | 'standhaft' | 'geheul', p: { x: number; y: number }): void {
    if (name === 'herausfordern') this.at('schildschlag', p);
    this.at(name === 'geheul' ? 'wolfHowl' : name, p);
  }

  /** Geräusche des Irrlichtmoors */
  moor(name: 'tongueSnap' | 'wispOut' | 'gulpInflate' | 'gulpSlam' | 'mudSplat' | 'moorSplash', p: { x: number; y: number }): void {
    this.at(name, p);
  }

  /** Geräusche der Klapperschlucht */
  canyon(name: 'boneChime' | 'galeBlow' | 'sandSweep' | 'boneDie', p: { x: number; y: number }, vol = 1): void {
    this.at(name, p, vol);
  }

  /** Zauber und Prüfung der Heiler */
  spell(name: 'zauberStart' | 'lichtHeilen' | 'lichtSegen' | 'lichtSchwung' | 'lichtSchwer' | 'lichtStrahl' | 'lichtTor' | 'luftStill' | 'flammeAn' | 'flammeAus', p: { x: number; y: number }): void {
    this.at(name, p);
  }

  died(e: Hearable): void {
    const f = e.monster ? FAMILY[e.monster] : undefined;
    if (f) this.at(DIE[f], e.pos);
  }

  /** Ein Gegner erscheint: Glibber fließen zusammen, Käfer graben sich aus. */
  emerged(e: Hearable): void {
    const f = e.monster ? FAMILY[e.monster] : undefined;
    if (f === 'glibber') this.at('glibberEmerge', e.pos, 0.8);
    else if (f === 'kaefer' || f === 'ameise' || f === 'pilz' || f === 'holz') this.at('kaeferDig', e.pos, 0.8);
  }

  /** Käfer ändert seinen Zustand: graben, einrollen, rollen. */
  form(e: Hearable, prev: MonsterForm, next: MonsterForm): void {
    if (next.burrow && next.burrow !== prev.burrow && next.burrow !== 'under') this.at('kaeferDig', e.pos);
    if (next.curl && !prev.curl) this.at('kaeferCurl', e.pos);
    if (next.roll && !prev.roll) this.at('ballRoll', e.pos);
  }

  ballShot(e: Hearable): void {
    this.at('ballRoll', e.pos);
  }

  /** Neue Karte: Umgebung passt sich an. */
  setMap(map: MapData): void {
    this.map = map;
    this.ambAt = 0;
  }

  /** Jedes Bild: Hörposition, Bewegungsgeräusche der Gegner, Umgebung. */
  update(now: number, me: { x: number; y: number } | null, yaw: number, figures: Iterable<Hearable>): void {
    if (me) this.ear = { x: me.x, y: me.y, yaw };
    if (!this.ac || this.settings.muted) return;
    for (const e of figures) {
      if (!e.monster || e.state.dead) continue;
      const f = FAMILY[e.monster];
      if (!f) continue;
      // Kokons pulsieren im Stehen, alle anderen machen beim Fortbewegen Geräusche
      const loop: [SfxName, number] | undefined = f === 'kokon' ? ['kokonPulse', 1500] : e.moving ? MOVE[f] : f === 'kroete' ? ['toadCroak', 6500] : undefined;
      if (!loop) continue;
      const last = this.loopAt.get(e) ?? 0;
      if (now - last < loop[1]) continue;
      // Kröten quaken im Sitzen ab und zu, aber nicht im Chor
      if (f === 'kroete' && !e.moving && !last) {
        this.loopAt.set(e, now - Math.random() * loop[1]);
        continue;
      }
      this.loopAt.set(e, now + Math.random() * (f === 'kroete' && !e.moving ? 5000 : 120));
      this.at(loop[0], e.pos, 0.55);
    }
    if (now - this.ambAt > 500) {
      this.ambAt = now;
      this.ambience();
    }
  }

  private ambience(): void {
    const m = this.map;
    if (!m) return;
    if (m.indoor) {
      this.amb.set('birds', 0);
      this.amb.set('wind', 0);
      this.amb.set('stream', 0);
      return;
    }
    const city = m.walled === true;
    const desert = m.mood === 'wueste', moor = m.mood === 'moor', canyon = m.mood === 'schlucht';
    this.amb.set('birds', city ? 0.25 : desert ? 0.1 : moor ? 0.12 : canyon ? 0.15 : 1);
    this.amb.set('wind', city ? 0.35 : desert || canyon ? 1 : 0.6);
    // Bach: je näher Wasser, desto lauter (bis 7 Felder)
    let best = 99;
    const cx = Math.floor(this.ear.x), cy = Math.floor(this.ear.y);
    for (let y = cy - 7; y <= cy + 7; y++) for (let x = cx - 7; x <= cx + 7; x++) {
      if (x < 0 || y < 0 || x >= m.width || y >= m.height || m.ground[y * m.width + x] !== Ground.Water) continue;
      best = Math.min(best, Math.hypot(x + 0.5 - this.ear.x, y + 0.5 - this.ear.y));
    }
    this.amb.set('stream', best > 7 ? 0 : (1 - best / 7) * (moor ? 0.25 : 1));
  }
}
