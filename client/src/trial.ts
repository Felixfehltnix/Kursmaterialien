// Anzeige der Prüfung „Almas Weg“: Aufgabe und Fortschritt oben, Flammen in der Hand, was die Kranken
// brauchen, und bequeme Klickflächen für Laternen und Tische. Dazu der Balken beim Zaubern.

import * as THREE from 'three';
import { CARE_GOAL, CARE_LOST_MAX, LAMPS, type MapData, NEEDS, NIGHT_MS, SKILLS, STANDS, SUPPLIES, type TrialState } from '../../shared/src/index.js';
import type { EntityView } from './entities.js';
import { skillIconHtml } from './figure/skill-icons.js';
import { glowDisc } from './sewer.js';
import { setVaultState } from './vault.js';

type Project = (v: THREE.Vector3) => { x: number; y: number; visible: boolean };

interface Call { el: HTMLElement; bar: HTMLElement; end: number; of: number }

/** Flamme, die eine Figur vor sich herträgt */
class Carried {
  readonly group = new THREE.Group();
  /** Lichtschein am Boden (keine echte Lichtquelle: die müsste bei jedem Anzünden alles neu übersetzen) */
  private readonly pool = glowDisc(2.4, 0xffa850, 0.5);
  constructor(scene: THREE.Scene) {
    const drop = (r: number, c: number): THREE.Mesh => new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6).scale(1, 1.7, 1), new THREE.MeshBasicMaterial({ color: c }));
    const core = drop(0.1, 0xffb040);
    const inner = drop(0.055, 0xfff4c8);
    inner.position.z = 0.06;
    const halo = glowDisc(0.55, 0xffc060, 0.8);
    halo.rotation.x = 0.9;
    this.group.add(core, inner, halo);
    scene.add(this.group, this.pool);
  }
  update(e: EntityView, now: number, up: THREE.Vector3): void {
    const p = e.footPosition().addScaledVector(up, 0.95);
    // etwas zur Kamera hin, damit sie vor der Figur schwebt
    this.group.position.set(p.x + 0.34, p.y, p.z + 0.25);
    this.group.scale.setScalar(1 + Math.sin(now * 0.013) * 0.08 + Math.sin(now * 0.031) * 0.05);
    this.pool.position.set(p.x, e.footPosition().y + 0.05, e.footPosition().z);
    (this.pool.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(now * 0.017) * 0.06;
  }
  dispose(scene: THREE.Scene): void {
    scene.remove(this.group, this.pool);
  }
}

export class TrialUi {
  private readonly panel = document.createElement('section');
  private readonly hand = document.createElement('div');
  private readonly flames = new Map<number, Carried>();
  private readonly calls = new Map<number, Call>();
  private state: TrialState | null = null;
  /** Ende der Nacht (Ortszeit), damit die Anzeige zwischen zwei Nachrichten weiterläuft */
  private nightEnd = 0;
  private spots: { box: THREE.Box3; cell: [number, number] }[] = [];

  constructor(private readonly scene: THREE.Scene, private readonly overlay: HTMLElement, private readonly talk: (npc: number) => void) {
    this.panel.id = 'trial';
    this.panel.className = 'window';
    this.panel.hidden = true;
    this.panel.setAttribute('aria-live', 'off');
    this.hand.className = 'trial-hand';
    this.hand.hidden = true;
    overlay.append(this.hand);
    document.body.append(this.panel);
  }

  setMap(map: MapData): void {
    for (const f of this.flames.values()) f.dispose(this.scene);
    this.flames.clear();
    this.clearCalls();
    this.state = null;
    setVaultState(null);
    this.panel.hidden = true;
    this.hand.hidden = true;
    const spot = (x: number, y: number, w: number, h: number): void => void this.spots.push({ box: new THREE.Box3(new THREE.Vector3(x - 0.25, 0, y - 0.2), new THREE.Vector3(x + w + 0.25, h, y + 1.2)), cell: [x, y] });
    this.spots = [];
    if (map.id === 'gewoelbe') for (const s of STANDS) spot(s.x, s.y, 1, 1.7);
    if (map.id === 'krankenlager') for (const s of SUPPLIES) spot(s.x, s.y, 2, 1.9);
    if (map.id === 'nebelnacht') for (const s of LAMPS) spot(s.x, s.y, 1, 2.3);
  }

  /** Laterne oder Tisch unter dem Zeiger */
  pick(ray: THREE.Ray): [number, number] | null {
    const p = new THREE.Vector3();
    let best: [number, number] | null = null, d = Infinity;
    for (const s of this.spots) if (ray.intersectBox(s.box, p) && p.distanceTo(ray.origin) < d) {
      d = p.distanceTo(ray.origin);
      best = s.cell;
    }
    return best;
  }

  drop(id: number): void {
    this.flames.get(id)?.dispose(this.scene);
    this.flames.delete(id);
  }

  /** Neuer Stand vom Server. Zurück: was gerade mit der eigenen Flamme geschah (für das Geräusch) */
  set(id: number, me: number, s: TrialState, now: number): 'an' | 'aus' | null {
    let what: 'an' | 'aus' | null = null;
    if (s.part === 'flamme') {
      if (s.lit !== this.flames.has(id)) what = s.lit ? 'an' : 'aus';
      if (!s.lit) this.drop(id);
      else if (!this.flames.has(id)) this.flames.set(id, new Carried(this.scene));
    }
    if (id !== me) return what;
    if (s.part === 'kranke') this.setCalls(s, now);
    if (s.part === 'nacht' && s.left !== null) this.nightEnd = now + s.left;
    this.state = s;
    setVaultState(s);
    this.render();
    return what;
  }

  private clearCalls(): void {
    for (const c of this.calls.values()) c.el.remove();
    this.calls.clear();
  }

  private setCalls(s: Extract<TrialState, { part: 'kranke' }>, now: number): void {
    for (const [id, c] of this.calls) if (!s.calls.some((k) => k.npc === id)) {
      c.el.remove();
      this.calls.delete(id);
    }
    for (const k of s.calls) {
      let c = this.calls.get(k.npc);
      if (!c) {
        const el = document.createElement('div'), bar = document.createElement('i');
        el.className = 'trial-call';
        const text = document.createElement('span'), track = document.createElement('div');
        text.textContent = k.text;
        track.append(bar);
        el.append(text, track);
        // antippen führt hin, auch wenn der Kranke außerhalb des Bildes liegt
        el.addEventListener('pointerdown', (ev) => {
          ev.stopPropagation();
          this.talk(k.npc);
        });
        this.overlay.append(el);
        this.calls.set(k.npc, (c = { el, bar, end: 0, of: k.of }));
      }
      c.end = now + k.left;
    }
  }

  private render(): void {
    const s = this.state;
    this.panel.hidden = !s;
    this.hand.hidden = s?.part !== 'kranke' || !s.carry;
    if (!s) return;
    let title: string, text: string, extra = '';
    if (s.part === 'flamme') {
      title = 'Die Flamme tragen';
      text = s.done ? 'Geschafft! Weiter durch die Tür im Osten.' : s.lit ? 'Trag die Flamme nach Osten. Hinter Pfeilern ist es windstill.' : 'Hol dir Feuer an einer brennenden Laterne.';
      extra = `<div class="trial-dots">${STANDS.map((_, k) => `<i class="${s.stands & (1 << k) ? 'on' : ''}"></i>`).join('')}</div>`;
    } else if (s.part === 'kranke') {
      title = 'Das Krankenlager';
      text = s.done ? 'Geschafft! Weiter durch die Tür im Norden.' : s.carry ? `Du trägst: ${NEEDS[s.carry].name}. Klick an, wem du es bringst.` : 'Was fehlt wem? Hol es an einem der Tische.';
      if (s.carry) this.hand.innerHTML = skillIconHtml(`need_${s.carry}`);
      if (!s.done) extra = `<div class="trial-bar"><i style="width:${(100 * s.helped) / CARE_GOAL}%"></i></div><small>${s.helped} von ${CARE_GOAL} versorgt · ${s.lost} von höchstens ${CARE_LOST_MAX} versäumt</small>`;
    } else {
      title = 'Die Nacht ohne Morgen';
      text = s.done ? 'Der Morgen ist da. Geh durch das Tor im Norden zu Mutter Isolde.' : s.left === null ? 'Zünde alle drei Laternen an.' : s.gust !== null ? `Nebelstoß bei der Laterne im ${['Nordwesten', 'Nordosten', 'Süden'][s.gust]}!` : 'Halt alle drei Laternen am Brennen, bis der Morgen graut.';
      if (!s.done) extra = `<div class="trial-lamps">${s.lamps.map((v, k) => `<div class="${s.gust === k ? 'gust' : ''}${s.left !== null && v < 0.35 ? ' low' : ''}"><span>${['NW', 'NO', 'S'][k]}</span><div class="trial-bar"><i style="width:${v * 100}%"></i></div></div>`).join('')}</div>${s.left === null ? '' : '<small class="trial-night"></small>'}`;
    }
    this.panel.innerHTML = `<b>${title}</b><p>${text}</p>${extra}`;
  }

  update(now: number, me: EntityView | undefined, entities: Map<number, EntityView>, project: Project, up: THREE.Vector3): void {
    for (const [id, f] of this.flames) {
      const e = entities.get(id);
      if (e) f.update(e, now, up);
      else this.drop(id);
    }
    if (!this.state) return;
    if (!this.hand.hidden && me) {
      const p = project(me.headPosition(up));
      this.hand.style.left = `${p.x}px`;
      this.hand.style.top = `${p.y - 44}px`;
    }
    for (const [id, c] of this.calls) {
      const e = entities.get(id);
      if (!e) continue;
      const p = project(e.headPosition(up)), k = Math.max(0, (c.end - now) / c.of);
      // eine Antwort als Sprechblase geht vor
      c.el.hidden = p.visible && now < e.bubbleUntil;
      // am Bildrand bleiben Rufe sichtbar
      c.el.style.left = `${Math.max(84, Math.min(innerWidth - 84, p.x))}px`;
      c.el.style.top = `${Math.max(innerWidth < 900 ? 330 : 150, Math.min(innerHeight - 90, p.y - 8))}px`;
      c.bar.style.width = `${k * 100}%`;
      c.el.classList.toggle('low', k < 0.35);
    }
    const left = this.panel.querySelector('.trial-night');
    if (left) left.textContent = `Noch ${Math.max(0, Math.ceil((this.nightEnd - now) / 1000))} von ${NIGHT_MS / 1000} Sekunden bis zum Morgen`;
  }
}

/** Zauberbalken über den Köpfen */
export class CastBars {
  private readonly bars = new Map<number, { el: HTMLElement; fill: HTMLElement; at: number; ms: number }>();
  constructor(private readonly overlay: HTMLElement) {}
  start(id: number, skill: string, ms: number, now: number): void {
    this.end(id);
    const el = document.createElement('div'), fill = document.createElement('i'), name = document.createElement('span');
    el.className = 'cast-bar';
    name.textContent = SKILLS[skill]?.name ?? '';
    el.append(name, fill);
    this.overlay.append(el);
    this.bars.set(id, { el, fill, at: now, ms });
  }
  end(id: number): void {
    this.bars.get(id)?.el.remove();
    this.bars.delete(id);
  }
  clear(): void {
    for (const id of [...this.bars.keys()]) this.end(id);
  }
  update(now: number, entities: Map<number, EntityView>, project: Project, up: THREE.Vector3): void {
    for (const [id, b] of this.bars) {
      const e = entities.get(id), k = (now - b.at) / b.ms;
      if (!e || k > 1.5) {
        this.end(id);
        continue;
      }
      const p = project(e.headPosition(up));
      b.el.style.left = `${p.x}px`;
      b.el.style.top = `${p.y - 6}px`;
      b.fill.style.width = `${Math.min(1, k) * 100}%`;
    }
  }
}
