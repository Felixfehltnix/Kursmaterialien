// Vorschau: neue Kampfgeräusche in zwei Richtungen neben dem bisherigen Klang.
// Gebaut mit: npm run build:vorschau:kampfklang

import { type CombatName, type CombatStyle, COMBAT_NAMES, RATE, renderCombat } from './sound/combat.js';
import { Sfx, type SfxName, renderSfx } from './sound/sfx.js';

type Set = 'alt' | CombatStyle;
const SETS: [Set, string, string][] = [
  ['klassisch', 'Klassisch', 'kurz, trocken, knackig'],
  ['wuchtig', 'Wuchtig', 'tiefer und dicker, mit etwas Raum'],
  ['alt', 'Bisher', 'so klingt es jetzt im Spiel'],
];
const VARIANTS = 4;
const ac = new AudioContext(), master = ac.createGain();
master.gain.value = 0.8;
master.connect(ac.destination);
// neue Wellen: auf die Lautheit des bisherigen Klangs angeglichen, Spitzen gefangen
const fresh = ac.createGain(), limit = ac.createDynamicsCompressor();
fresh.gain.value = 0.7;
limit.threshold.value = -6;
limit.ratio.value = 12;
limit.attack.value = 0.002;
limit.release.value = 0.08;
fresh.connect(limit).connect(master);
const old = new Sfx();
old.useContext(ac, master);
old.volume = 1;
const isCombat = (n: string): n is CombatName => (COMBAT_NAMES as string[]).includes(n);
const cache = new Map<string, AudioBuffer>();
function buffer(name: CombatName, style: CombatStyle, v: number): AudioBuffer {
  const key = `${name}|${style}|${v}`;
  let b = cache.get(key);
  if (!b) {
    const d = renderCombat(name, style, v);
    b = ac.createBuffer(1, d.length, RATE);
    b.getChannelData(0).set(d);
    cache.set(key, b);
  }
  return b;
}
let last = -1;
function play(set: Set, name: SfxName, delay = 0): void {
  if (set === 'alt' || !isCombat(name)) return old.play(name, { delay });
  let v = Math.floor(Math.random() * VARIANTS);
  if (v === last) v = (v + 1) % VARIANTS;
  last = v;
  const s = ac.createBufferSource();
  s.buffer = buffer(name, set, v);
  s.playbackRate.value = 0.95 + Math.random() * 0.1;
  s.connect(fresh);
  s.start(ac.currentTime + 0.01 + delay);
}

type Step = [number, SfxName];
/** Eine Folge von Schlägen im Takt des Spiels: Schwung, Treffer, Reaktion des Gegners */
const fight = (swing: SfxName, hit: SfxName, hurt: SfxName | null, every: number, n: number, crit = -1): Step[] => {
  const out: Step[] = [];
  for (let i = 0; i < n; i++) {
    out.push([i * every, swing], [i * every + 0.16, hit]);
    if (hurt) out.push([i * every + 0.2, hurt]);
    if (i === crit) out.push([i * every + 0.175, 'crit']);
  }
  return out;
};
const SCENES: [string, string, Step[]][] = [
  ['Schwert gegen Wolf', 'fünf Schläge, der vierte kritisch', fight('swingSword', 'hitSword', 'wolfHurt', 0.62, 5, 3)],
  ['Dolch gegen Glibber', 'sechs schnelle Stiche', fight('swingDagger', 'hitDagger', 'glibberHurt', 0.42, 6)],
  ['Keule gegen Käfer', 'vier Schläge auf den Panzer', fight('swingClub', 'hitClub', 'kaeferHurt', 0.7, 4)],
  ['Streitkolben gegen Ratte', 'drei schwere Schläge, der letzte kritisch', fight('swingMace', 'hitMace', 'ratSqueak', 0.85, 3, 2)],
  ['Beil gegen Ameise', 'erst daneben, dann zwei Treffer', [[0, 'swingAxe'], [0.16, 'miss'], ...fight('swingAxe', 'hitAxe', 'antHurt', 0.75, 2).map(([t, n]): Step => [t + 0.75, n])]],
  ['Wuchtschlag', 'Schlag, Wuchtschlag, Schlag', [[0, 'swingSword'], [0.16, 'hitSword'], [0.55, 'wuchtSwing'], [0.87, 'wuchtHit'], [0.9, 'wolfHurt'], [1.4, 'swingSword'], [1.56, 'hitSword']]],
  ['Du wirst getroffen', 'zwei Bisse vom Wolf', [[0, 'wolfBite'], [0.22, 'hitFist'], [1, 'wolfBite'], [1.22, 'hitFist']]],
];
const SINGLE: [SfxName, string][] = [
  ['hitSword', 'Schwert'], ['hitDagger', 'Dolch'], ['hitClub', 'Keule und Stab'], ['hitMace', 'Streitkolben'], ['hitAxe', 'Beil'], ['hitFist', 'Faust'],
  ['crit', 'Kritisch'], ['wuchtHit', 'Wuchtschlag'], ['kaeferHurt', 'Käferpanzer'], ['miss', 'Daneben'],
];

const row = (host: HTMLElement, title: string, sub: string, fn: (set: Set) => void): void => {
  const r = document.createElement('div'), t = document.createElement('div'), h = document.createElement('b');
  r.className = 'row';
  h.textContent = title;
  t.append(h);
  if (sub) {
    const s = document.createElement('small');
    s.textContent = sub;
    t.append(s);
  }
  r.append(t);
  for (const [set, label] of SETS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.className = set;
    b.setAttribute('aria-label', `${title}: ${label}`);
    b.addEventListener('click', () => {
      void ac.resume();
      fn(set);
    });
    r.append(b);
  }
  host.append(r);
};
for (const [title, sub, steps] of SCENES) row(document.getElementById('scenes')!, title, sub, (set) => steps.forEach(([t, n]) => play(set, n, t)));
for (const [name, title] of SINGLE) row(document.getElementById('single')!, title, '', (set) => play(set, name));
const vol = document.getElementById('vol') as HTMLInputElement;
vol.addEventListener('input', () => (master.gain.value = Number(vol.value) / 100));

// zum Prüfen von außen
(window as unknown as { probe: unknown }).probe = { renderCombat, renderSfx, COMBAT_NAMES };
