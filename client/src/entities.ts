// Figuren in der Welt: 2D-Sprites, die immer zur Kamera zeigen, auf der 3D-Karte.

import * as THREE from 'three';
import { EMERGE_MS, type EntityState, type Look, type MonsterForm, type TransformKind, MONSTER_DEFS, WALK_MS_PER_CELL, type WalkState, basketSpot } from '../../shared/src/index.js';
import { type Anim, OX, OY, SH, SW, STYLES, STYLE_OF, dir8ForAngle, figureSprite, frameAt } from './figure/compose.js';
import { GLIBBER_KINDS, MONSTERS, type MonsterAnim } from './figure/monsters.js';
import { HOLZ_KINDS, type HolzId } from './figure/wood.js';
import { customSprite, riseSprite, monsterAnimMs, monsterFrame, monsterFrameAt, monsterHeightPx, monsterImpactMs, monsterSprite, transformSprite } from './figure/monster-sprites.js';
import { ballRadius, buildBall, buildKaefer, kaeferKindOf } from './figure/beetles.js';
import { buildPilz, pilzKindOf } from './figure/mushrooms.js';
import { FRAME_H, FRAME_W, POSE_FRAMES, type Pose, type SpriteSheet, type View, dummySheet } from './sprites.js';
import type { World } from './world.js';

/** So lange zeigt eine Figur nach einem Treffer die Zuck-Pose (ms) */
const HURT_MS = 260;
/** Bücken beim Aufheben: kurz und schnell (siehe FRAME_MS.stoop) */
const STOOP_MS = 320;
const SPRITE_HEIGHT = 1.75; // Welteinheiten (Puppen)
/** Spielraum beim Anklicken in Bildpixeln rund um die sichtbare Figur */
const HIT_TOLERANCE_PX = 6;
/** Spielfiguren: die Person ist etwa 82 von 100 Pixeln hoch und soll gut 1,75 Einheiten messen. */
const FIGURE_SCALE = 1.75 / 82;
/** Gegnerleichen verblassen zum Schluss (der Server entfernt sie nach 2,5 s). */
const CORPSE_FADE_FROM = 1700;
const CORPSE_FADE_MS = 800;
const sheetCache = new Map<string, THREE.Texture>();

/**
 * Sprites sind zur Kamera gekippt; bei schräger Kamera lehnt sich ihr oberer Teil nach hinten und
 * würde in Mauern, Stufen oder Geländer eintauchen. Deshalb bekommt die ganze Figur für die
 * Tiefenprüfung eine Tiefe: die eines Punkts senkrecht über den Füßen auf halber Körperhöhe.
 * Steht sie vor etwas, ist sie ganz zu sehen, steht sie dahinter, wird sie ganz verdeckt.
 */
function footDepth(mat: THREE.SpriteMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      'gl_Position = projectionMatrix * mvPosition;',
      `gl_Position = projectionMatrix * mvPosition;
      // Punkt senkrecht über den Füßen auf halber Höhe der Figur (höchstens 0,9 m)
      float figH = length( modelMatrix[ 1 ].xyz ) * ( 1.0 - center.y );
      vec4 footMv = modelViewMatrix[ 3 ] + viewMatrix * vec4( 0.0, min( 0.9, 0.45 * figH ), 0.0, 0.0 );
      footMv.z += 0.15;
      vec4 footClip = projectionMatrix * footMv;
      gl_Position.z = footClip.z / footClip.w * gl_Position.w;`,
    );
  };
  mat.customProgramCacheKey = () => 'footDepth';
}

function sheetTexture(key: string, make: () => SpriteSheet): { tex: THREE.Texture; sheet: SpriteSheet } {
  const sheet = make();
  let base = sheetCache.get(key);
  if (!base) {
    base = new THREE.CanvasTexture(sheet.canvas);
    base.colorSpace = THREE.SRGBColorSpace;
    base.magFilter = THREE.NearestFilter;
    base.minFilter = THREE.NearestFilter;
    base.generateMipmaps = false;
    sheetCache.set(key, base);
  }
  // Jede Figur braucht eigene Ausschnitt-Werte, teilt aber das Bild
  const tex = base.clone();
  tex.needsUpdate = true;
  return { tex, sheet };
}

/** Richtung 0–7 (0 = Süden, im Uhrzeigersinn) als Vektor in der Welt (x, z). */
const DIR_VEC: [number, number][] = [
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
];

export class EntityView {
  readonly id: number;
  state: EntityState;
  readonly sprite: THREE.Sprite;
  private readonly shadow: THREE.Mesh;
  private readonly tex: THREE.Texture;
  private readonly sheet: SpriteSheet | null;
  /** Spielfiguren zeichnen ihr aktuelles Bild in eine eigene kleine Leinwand. */
  private readonly figCanvas: HTMLCanvasElement | null = null;
  private figKey = '';
  /** Gegner: Art und eigene Leinwand in der Größe ihres Bildes */
  readonly monster: string | null = null;
  private readonly monCanvas: HTMLCanvasElement | null = null;
  /** Blickrichtung in der Welt (x, z); beim Schlag genau zum Ziel */
  private face = new THREE.Vector2(0, 1);
  /** Blickrichtung des Kopfes 0–7; weicht beim Umschauen vom Körper ab */
  private headDir = 0;
  private attackSpeed = 1;
  private lastAttackAt = -1e9;
  /** Gegner: Beginn des Zusammenfließens beim Erscheinen (oder -1) */
  private emergeAt = -1;
  /** Gegner: laufende Verwandlung */
  private transforming: { kind: TransformKind; at: number; ms: number } | null = null;
  /** Käfer: sichtbarer Zustand, seit wann (Ortszeit), Ballen als Geschoss und eigenes Ballenbild */
  private form: MonsterForm = {};
  /** Bewegt sich gerade (für Geräusche) */
  moving = false;
  private formAt = 0;
  private shot: { to: [number, number]; at: number; ms: number } | null = null;
  private prop: THREE.Sprite | null = null;
  private propCanvas: HTMLCanvasElement | null = null;
  private propTex: THREE.Texture | null = null;
  private propKey = '';
  private readonly scene: THREE.Scene;
  /** Aktuelle Position (Zellkoordinaten, fließend) */
  pos = new THREE.Vector2();
  private walk: WalkState | null = null;
  /** Höhe des Korbbodens während der Fahrt im Seilkorb */
  private rideY: number | null = null;
  private lift = 0;
  /** Höhe, auf der die Figur steht */
  groundY(): number {
    return this.rideY ?? this.world.heightAt(this.pos.x, this.pos.y);
  }
  setRide(basket: number | null): void {
    this.state.ride = basket ?? undefined;
    if (basket === null) this.rideY = null;
  }
  private pose: Pose = 'idle';
  private poseStart = 0;
  /** Bückt sich gerade (Aufheben): seit wann */
  private stoopAt = -1e9;
  private dir = 0;
  readonly label: HTMLDivElement;
  /** Sprechblase (Chat), solange etwas gesagt wird */
  readonly bubble: HTMLDivElement;
  bubbleUntil = 0;
  readonly hpBar: HTMLDivElement;
  private hpFill: HTMLDivElement;
  /** Manabalken direkt darunter (nur an der eigenen Figur) */
  private spFill: HTMLDivElement | null = null;

  constructor(
    state: EntityState,
    private readonly world: World,
    scene: THREE.Scene,
    overlay: HTMLElement,
  ) {
    this.id = state.id;
    this.state = state;
    this.scene = scene;
    this.form = state.form ?? {};
    if (state.monster) {
      this.monster = state.monster;
      const fr = monsterFrame(state.monster);
      this.monCanvas = document.createElement('canvas');
      this.monCanvas.width = fr.w;
      this.monCanvas.height = fr.h;
      this.tex = pixelTexture(this.monCanvas);
      this.sheet = null;
    } else if (state.look) {
      this.figCanvas = document.createElement('canvas');
      this.figCanvas.width = SW;
      this.figCanvas.height = SH;
      this.tex = pixelTexture(this.figCanvas);
      this.sheet = null;
    } else {
      const made = sheetTexture('dummy', dummySheet);
      this.tex = made.tex;
      this.sheet = made.sheet;
      this.tex.repeat.set(1 / made.sheet.cols, 1 / made.sheet.rows);
    }
    // Gegner dürfen beim Verschwinden verblassen, daher eine niedrige Alphaschwelle
    const mat = new THREE.SpriteMaterial({ map: this.tex, transparent: true, alphaTest: this.monster ? 0.02 : 0.5 });
    footDepth(mat);
    this.sprite = new THREE.Sprite(mat);
    if (this.monCanvas) {
      const fr = monsterFrame(this.monster!);
      this.sprite.center.set(fr.footX / fr.w, 1 - fr.footY / fr.h);
      this.sprite.scale.set(fr.w * FIGURE_SCALE, fr.h * FIGURE_SCALE, 1);
    } else if (this.figCanvas) {
      this.sprite.center.set(OX / SW, 1 - OY / SH);
      this.sprite.scale.set(SW * FIGURE_SCALE, SH * FIGURE_SCALE, 1);
    } else {
      this.sprite.center.set(0.5, 0.04);
      this.sprite.scale.set((SPRITE_HEIGHT * FRAME_W) / FRAME_H, SPRITE_HEIGHT, 1);
    }
    this.sprite.userData.entityId = state.id;
    scene.add(this.sprite);

    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.32, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x1a2416, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    if (this.monster) this.shadow.scale.setScalar(0.85 * (MONSTERS[this.monster]?.shadow ?? GLIBBER_KINDS[this.monster]?.scale ?? 1));
    scene.add(this.shadow);

    this.label = document.createElement('div');
    this.label.className = 'name-label';
    this.label.textContent = state.name;
    overlay.append(this.label);
    this.bubble = document.createElement('div');
    this.bubble.className = 'speech';
    this.bubble.hidden = true;
    overlay.append(this.bubble);
    this.hpBar = document.createElement('div');
    this.hpBar.className = 'hp-bar';
    this.hpFill = document.createElement('div');
    this.hpBar.append(this.hpFill);
    overlay.append(this.hpBar);

    this.pos.set(state.x + 0.5, state.y + 0.5);
    this.dir = state.dir;
    this.headDir = state.headDir ?? state.dir;
    this.face.set(...DIR_VEC[state.dir] ?? DIR_VEC[0]).normalize();
    this.walk = state.walk;
    if (state.sitting) this.setPose('sit', 0);
    if (state.dead) this.setPose('dead', 0);
    this.updateHp(state.hp, state.maxHp);
  }

  // ---------------------------------------------------------------- Ereignisse vom Server

  /** Eigene Uhr für die Laufanimation (läuft mit dem Lauftempo) */
  private walkClock = 0;
  private lastDrawAt = 0;

  startWalk(walk: WalkState): void {
    this.walk = walk;
    if (this.pose === 'sit') this.pose = 'idle';
  }

  /** Von einer Zunge gepackt: der nächste Sprung ist ein Gleiten */
  dragUntil = 0;

  stop(x: number, y: number, dir: number): void {
    this.walk = null;
    this.headDir = dir;
    this.state.x = x;
    this.state.y = y;
    this.dir = dir;
    // Kleine Abweichungen weich ausgleichen, große springen
    if (performance.now() > this.dragUntil && this.pos.distanceTo(new THREE.Vector2(x + 0.5, y + 0.5)) > 1.5) this.pos.set(x + 0.5, y + 0.5);
  }

  /** Schlag: Die Figur bleibt stehen und dreht sich genau zum Ziel. */
  attack(dir: number, now: number, targetPos?: THREE.Vector2, pauseMs?: number): void {
    this.dir = dir;
    this.headDir = dir;
    if (targetPos && targetPos.distanceTo(this.pos) > 0.05) this.face.copy(targetPos).sub(this.pos).normalize();
    else this.face.set(...DIR_VEC[dir]).normalize();
    // Ist die Pause bis zum nächsten Schlag kürzer als die Animation, wird sie entsprechend gestrafft –
    // ohne Untergrenze: wer durch seine Werte rasend schnell zuschlägt, sieht auch so aus. Die Pause
    // schickt der Server mit; fehlt sie, wird sie aus dem Abstand zum letzten Schlag geschätzt.
    const total = this.attackTotalMs();
    const pause = pauseMs ?? now - this.lastAttackAt;
    this.attackSpeed = pause < total * 1.05 ? Math.max(0.02, pause / (total * 1.05)) : 1;
    this.lastAttackAt = now;
    this.setPose('attack', now);
  }

  private attackTotalMs(): number {
    if (this.monster) return monsterAnimMs(this.monster, 'attack');
    const w = this.state.look?.weapon ?? 'none';
    return STYLES[STYLE_OF[w]].ms.reduce((a, b) => a + b, 0);
  }

  /** Millisekunden vom Beginn des Schlags bis zum Trefferbild. */
  impactDelay(): number {
    if (this.monster) return monsterImpactMs(this.monster) * this.attackSpeed;
    if (!this.state.look) return 140;
    const ms = STYLES[STYLE_OF[this.state.look.weapon]].ms;
    return (ms[0] + ms[1] + ms[2]) * this.attackSpeed;
  }

  /** Umschauen: Körper- und Kopfrichtung vom Server. */
  turn(dir: number, head: number): void {
    this.dir = dir;
    this.headDir = head;
    this.face.set(...DIR_VEC[dir]).normalize();
  }

  setLook(look: Look): void {
    this.state.look = look;
    this.figKey = '';
  }

  /** Gegner verwandelt sich (Einspinnen oder Schlüpfen); danach ersetzt ihn die neue Gestalt. */
  transform(kind: TransformKind, ms: number, now: number): void {
    if (this.monster) this.transforming = { kind, at: now, ms };
  }

  /** Käfer: neuer sichtbarer Zustand (eingraben, Bällchen liegen lassen, einrollen …). */
  /** Aktueller sichtbarer Zustand (Käfer) */
  get currentForm(): MonsterForm {
    return this.form;
  }

  setForm(form: MonsterForm, now: number): void {
    if (form.burrow !== this.form.burrow || form.heap !== this.form.heap) this.formAt = now;
    this.form = form;
    this.figKey = '';
  }

  /** Ballenstoß: der Ballen rollt bis zur Zelle und wieder zurück. */
  ballShot(to: [number, number], ms: number, now: number): void {
    this.shot = { to, at: now, ms };
  }

  /** Gegner taucht auf: fließt aus einer Pfütze zusammen (Zerfließen rückwärts). */
  emerge(now: number): void {
    if (this.monster) this.emergeAt = now;
  }

  hurt(now: number): void {
    if (this.pose !== 'dead') this.setPose('hurt', now);
  }

  /** Sprechblase zeigen: bleibt je nach Textlänge ein paar Sekunden stehen. */
  say(text: string, now: number, ms: number): void {
    this.bubble.textContent = text;
    this.bubble.classList.toggle('long', text.length > 40);
    this.bubbleUntil = now + ms;
    this.bubbleAt = now;
  }
  bubbleAt = 0;

  /** Kurz bücken, z. B. beim Aufheben von Beute (nur Figuren). */
  stoop(now: number): void {
    this.stoopAt = now;
  }

  setSitting(sitting: boolean, now: number): void {
    this.setPose(sitting ? 'sit' : 'idle', now);
  }

  setDead(dead: boolean, now: number): void {
    this.state.dead = dead;
    this.setPose(dead ? 'dead' : 'idle', now);
  }

  updateHp(hp: number, maxHp: number): void {
    this.state.hp = hp;
    this.state.maxHp = maxHp;
    this.hpFill.style.width = `${Math.max(0, Math.min(100, (hp / maxHp) * 100))}%`;
    this.hpFill.className = hp / maxHp < 0.3 ? 'low' : '';
  }

  /** Manabalken unter dem Lebensbalken (die SP anderer kennt nur der Server). */
  updateSp(sp: number, maxSp: number): void {
    if (!this.spFill) {
      this.spFill = document.createElement('div');
      this.spFill.className = 'sp';
      this.hpBar.classList.add('with-sp');
      this.hpBar.append(this.spFill);
    }
    this.spFill.style.width = `${Math.max(0, Math.min(100, (sp / Math.max(1, maxSp)) * 100))}%`;
  }

  /** Blickrichtung des Körpers 0–7 (0 = Süden, im Uhrzeigersinn) */
  get facing(): number {
    return this.dir;
  }

  private setPose(pose: Pose, now: number): void {
    this.pose = pose;
    this.poseStart = now;
  }

  // ---------------------------------------------------------------- Pro Bild

  update(now: number, serverNow: number, cameraYaw: number): void {
    // Laufen: Position aus dem Weg und der Serverzeit berechnen
    let moving = false;
    const basket = this.state.ride !== undefined ? basketSpot(this.state.ride, serverNow) : null;
    if (basket) {
      this.walk = null;
      this.pos.set(basket.x, basket.y);
    } else if (this.walk) {
      const p = walkPosition(this.walk, serverNow);
      this.pos.set(p.x + 0.5, p.y + 0.5);
      if (p.dir >= 0) this.dir = p.dir;
      moving = !p.done;
      if (p.done) {
        const last = this.walk.path[this.walk.path.length - 1] ?? this.walk.from;
        this.state.x = last[0];
        this.state.y = last[1];
        this.walk = null;
      }
    } else {
      // Sanft auf die Zelle zurückgleiten
      this.pos.lerp(new THREE.Vector2(this.state.x + 0.5, this.state.y + 0.5), 0.2);
    }

    this.moving = moving;
    if (this.monCanvas) {
      this.drawMonster(now, moving, cameraYaw);
    } else if (this.figCanvas && this.state.look) {
      this.drawFigure(now, moving, cameraYaw);
    } else this.drawSheet(now, moving, cameraYaw);

    // im Seilkorb steht man auf seinem Boden, ausholend schwebt die Harpyie höher
    this.lift += ((this.form.soar && !this.state.dead ? 1.1 : 0) - this.lift) * 0.12;
    this.rideY = basket ? basket.h - 1.96 : null;
    const h = this.groundY();
    // Umgefallene Spieler liegen: das Bild um 90° gedreht und etwas angehoben, damit nichts im Boden steckt
    const lying = !!this.figCanvas && this.state.dead;
    const mat = this.sprite.material as THREE.SpriteMaterial;
    if (lying !== (mat.rotation !== 0)) {
      mat.rotation = lying ? Math.PI / 2 : 0;
      if (lying) this.sprite.center.set(0.5, 0.5);
      else this.sprite.center.set(OX / SW, 1 - OY / SH);
    }
    this.sprite.position.set(this.pos.x, h + this.lift + (lying ? 0.32 : 0), this.pos.y);
    this.shadow.position.set(this.pos.x, h + 0.02, this.pos.y);
    this.shadow.visible = !this.form.burrow && !basket;
    if (this.monster && kaeferKindOf(this.monster)) this.updateProp(now);
  }

  /** Ballen außerhalb des Käfers: liegengelassenes Bällchen oder ein rollender Ballen (Ballenstoß). */
  private updateProp(now: number): void {
    const kind = kaeferKindOf(this.monster!)!;
    let at: [number, number] | null = null;
    let spin = 0;
    if (this.shot) {
      const k = (now - this.shot.at) / this.shot.ms;
      if (k >= 2) this.shot = null;
      else {
        const to = [this.shot.to[0] + 0.5, this.shot.to[1] + 0.5];
        const out = k < 1 ? k : 2 - k;
        at = [this.pos.x + (to[0] - this.pos.x) * out, this.pos.y + (to[1] - this.pos.y) * out];
        spin = Math.floor(now / 90) % 8;
      }
    }
    if (!at && this.form.ball && !this.state.dead) at = [this.form.ball[0] + 0.5, this.form.ball[1] + 0.5];
    if (!at) {
      if (this.prop) this.prop.visible = false;
      return;
    }
    if (!this.prop) {
      const big = { w: 160, h: 140 };
      this.propCanvas = document.createElement('canvas');
      this.propCanvas.width = big.w;
      this.propCanvas.height = big.h;
      this.propTex = pixelTexture(this.propCanvas);
      const mat = new THREE.SpriteMaterial({ map: this.propTex, transparent: true, alphaTest: 0.02 });
      footDepth(mat);
      this.prop = new THREE.Sprite(mat);
      this.prop.center.set(80 / big.w, 1 - 135 / big.h);
      this.prop.scale.set(big.w * FIGURE_SCALE, big.h * FIGURE_SCALE, 1);
      this.scene.add(this.prop);
    }
    this.prop.visible = true;
    const key = `${spin}`;
    if (key !== this.propKey) {
      this.propKey = key;
      const style = kind.ballStyle ?? 'moss', r = ballRadius(kind);
      const img = customSprite(this.monster!, `ball|${spin}`, () => buildBall(style, r, spin * 0.8), 2);
      const g = this.propCanvas!.getContext('2d')!;
      g.clearRect(0, 0, 160, 140);
      // Gegnerbilder haben den Fußpunkt bei (footX, footY); hier unten mittig bei (80, 135)
      const fr = monsterFrame(this.monster!);
      g.drawImage(img, 80 - fr.footX, 135 - fr.footY);
      this.propTex!.needsUpdate = true;
    }
    this.prop.position.set(at[0], this.world.heightAt(at[0], at[1]), at[1]);
  }

  /** Blickrichtung im Bild (0–7) für einen Weltvektor, je nach Kameradrehung. */
  private screen8(fx: number, fz: number, cameraYaw: number): number {
    return dir8ForAngle(Math.atan2(fx * Math.cos(cameraYaw) - fz * Math.sin(cameraYaw), fx * Math.sin(cameraYaw) + fz * Math.cos(cameraYaw)));
  }

  private drawMonster(now: number, moving: boolean, cameraYaw: number): void {
    const id = this.monster!;
    if (moving) {
      const [dx, dz] = DIR_VEC[this.dir] ?? DIR_VEC[0];
      this.face.set(dx, dz).normalize();
    }
    const elapsed = now - this.poseStart;
    let anim: MonsterAnim = moving ? 'move' : 'idle';
    let t = now;
    let hold = false;
    let fadeIn = 1;
    const sinceEmerge = now - this.emergeAt;
    if (this.state.dead) {
      anim = 'die';
      t = elapsed;
      hold = true;
    } else if (this.emergeAt >= 0 && sinceEmerge < EMERGE_MS) {
      // Zerfließen rückwärts, auf die Dauer des Erscheinens gestreckt; die Pfütze blendet sanft ein
      const total = monsterAnimMs(id, 'die');
      anim = 'die';
      t = Math.max(0, total * (1 - sinceEmerge / EMERGE_MS) - 1);
      fadeIn = Math.min(1, sinceEmerge / (EMERGE_MS * 0.3));
    } else if (this.pose === 'attack') {
      const scaled = elapsed / this.attackSpeed;
      if (scaled >= monsterAnimMs(id, 'attack')) this.pose = 'idle';
      else {
        anim = 'attack';
        t = scaled;
      }
    } else if (this.pose === 'hurt') {
      if (elapsed >= monsterAnimMs(id, 'hurt')) this.pose = 'idle';
      else {
        anim = 'hurt';
        t = elapsed;
      }
    }
    // Leiche verblasst zum Schluss
    const mat = this.sprite.material as THREE.SpriteMaterial;
    // Irrlicht erloschen: nicht zu sehen
    if (this.form.out && !this.state.dead) {
      mat.opacity = 0;
      (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0;
      return;
    }
    // Schlammschlucker holt Luft: Der Kehlsack bleibt prall und bebt
    if (this.form.puff && anim === 'idle') {
      anim = 'attack';
      t = Math.floor(now / 110) % 2 ? 0 : monsterAnimMs(id, 'attack') * 0.4;
    }
    // Harpyie steigt auf und schlägt mit den Schwingen, bevor sie alles wegfegt
    if (this.form.soar && !this.state.dead) {
      anim = 'attack';
      t = Math.floor(now / 170) % 2 ? 40 : monsterAnimMs(id, 'attack') * 0.4;
    }
    // Geröllechse drückt sich flach an den Boden und rührt sich nicht
    if (this.form.duck && !this.state.dead) {
      anim = 'idle';
      t = 1360;
    }
    // Klapperbein liegt zerfallen da und setzt sich zum Schluss rückwärts wieder zusammen
    if (this.form.heap && !this.state.dead) {
      const since = now - this.formAt, left = (MONSTER_DEFS[id]?.rebuild?.ms ?? 2400) - since;
      anim = 'die';
      t = left < 450 ? Math.max(0, left) * 0.88 : Math.min(since, 600);
    }
    // Verwandlung: Bildfolge über die angekündigte Dauer, die letzte Stufe bleibt stehen
    if (this.transforming && !this.state.dead) {
      const tr = this.transforming;
      const img = transformSprite(id, tr.kind, Math.min(1, (now - tr.at) / tr.ms), this.screen8(this.face.x, this.face.y, cameraYaw));
      if (img) {
        mat.opacity = 1;
        const c = this.monCanvas!;
        const g = c.getContext('2d')!;
        g.clearRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0);
        this.figKey = '';
        this.tex.needsUpdate = true;
        return;
      }
    }
    // Käfer: graben statt zusammenfließen, Erdhügel unter der Erde, eingerollt, ohne Ballen
    const kind = kaeferKindOf(id);
    if (kind && !this.state.dead) {
      const d8 = this.screen8(this.face.x, this.face.y, cameraYaw);
      let key = '', make: (() => ReturnType<typeof buildKaefer>) | null = null;
      const q = (v: number): number => Math.round(Math.max(0, Math.min(1, v)) * 20) / 20;
      const f = this.form;
      const since = now - this.formAt;
      if (this.emergeAt >= 0 && sinceEmerge < EMERGE_MS) {
        const t = q(sinceEmerge / EMERGE_MS);
        key = `dig|${t}`;
        make = () => buildKaefer(kind, 'idle', 0, { dig: t, ball: id !== 'alterwaelzer_wild' });
      } else if (f.burrow === 'in') {
        const t = q(1 - (since / (f.ms ?? 1000)) * 0.75);
        key = `dig|${t}`;
        make = () => buildKaefer(kind, 'idle', 0, { dig: t, ball: !f.ball && !f.ballAway && id !== 'alterwaelzer_wild' });
      } else if (f.burrow === 'under') {
        const t = Math.floor(now / 140) % 2 ? 0.2 : 0.27;
        key = `dig|${t}`;
        make = () => buildKaefer(kind, 'idle', 0, { dig: t });
      } else if (f.burrow === 'out') {
        const t = q(0.3 + (since / (f.ms ?? 1200)) * 0.7);
        key = `dig|${t}`;
        make = () => buildKaefer(kind, 'idle', 0, { dig: t, ball: !f.ball && id !== 'alterwaelzer_wild' });
      } else if (f.curl) {
        const spin = f.roll && moving ? Math.floor(now / 70) % 12 : 0;
        key = `curl|${spin}`;
        make = () => buildKaefer(kind, 'idle', 0, { curl: 1, rollSpin: spin * 0.55 });
      } else if (kind.ball && (f.ball || f.ballAway) && id !== 'alterwaelzer_wild') {
        const fr = monsterFrameAt(id, anim, t, hold);
        key = `bare|${anim}|${fr}`;
        make = () => buildKaefer(kind, anim, fr, { ball: false });
      } else if (kind.ball && anim === 'move' && id !== 'alterwaelzer_wild') {
        // der Ballen dreht sich beim Schieben mit
        const fr = monsterFrameAt(id, anim, t, hold);
        key = `push|${fr}`;
        make = () => buildKaefer(kind, 'move', fr, { ballSpin: fr * 0.9 });
      }
      if (make) {
        mat.opacity = 1;
        (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.32;
        const k2 = `${key}|${d8}`;
        if (k2 === this.figKey) return;
        this.figKey = k2;
        const c = this.monCanvas!;
        const g = c.getContext('2d')!;
        g.clearRect(0, 0, c.width, c.height);
        g.drawImage(customSprite(id, key, make, d8), 0, 0);
        this.tex.needsUpdate = true;
        return;
      }
    }
    // Holzwesen: richten sich beim Erscheinen aus einem Laubhaufen auf
    if (id in HOLZ_KINDS && !this.state.dead && this.emergeAt >= 0 && sinceEmerge < EMERGE_MS) {
      mat.opacity = 1;
      (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.32 * Math.min(1, sinceEmerge / EMERGE_MS);
      const d8 = this.screen8(this.face.x, this.face.y, cameraYaw);
      const q = Math.round(Math.min(1, sinceEmerge / EMERGE_MS) * 20) / 20;
      const k2 = `rise|${q}|${d8}`;
      if (k2 === this.figKey) return;
      this.figKey = k2;
      const c = this.monCanvas!;
      const g = c.getContext('2d')!;
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(riseSprite(id, q, d8, Math.max(8, HOLZ_KINDS[id as HolzId].shadow * 3.4)), 0, 0);
      this.tex.needsUpdate = true;
      return;
    }
    // Pilze: wachsen beim Erscheinen aus dem Boden; der getarnte Hutling steht still wie ein gewöhnlicher Pilz
    const pk = pilzKindOf(id);
    if (pk && !this.state.dead) {
      let key = '', make: (() => ReturnType<typeof buildPilz>) | null = null;
      if (this.emergeAt >= 0 && sinceEmerge < EMERGE_MS) {
        const s = Math.round(Math.min(1, sinceEmerge / EMERGE_MS) * 20) / 20;
        key = `sprout|${s}`;
        make = () => buildPilz(pk, 'idle', 0, { sprout: s });
      } else if (this.form.hidden) {
        key = 'hidden';
        make = () => buildPilz(pk, 'idle', 0, { hidden: true });
      }
      if (make) {
        mat.opacity = 1;
        (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.32;
        const k2 = `${key}|${this.screen8(this.face.x, this.face.y, cameraYaw)}`;
        if (k2 === this.figKey) return;
        this.figKey = k2;
        const c = this.monCanvas!;
        const g = c.getContext('2d')!;
        g.clearRect(0, 0, c.width, c.height);
        g.drawImage(customSprite(id, key, make, this.screen8(this.face.x, this.face.y, cameraYaw)), 0, 0);
        this.tex.needsUpdate = true;
        return;
      }
    }
    const fade = this.state.dead ? Math.max(0, Math.min(1, (elapsed - CORPSE_FADE_FROM) / CORPSE_FADE_MS)) : 0;
    mat.opacity = (1 - fade) * fadeIn;
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.32 * (1 - fade) * fadeIn;
    const f = monsterFrameAt(id, anim, t, hold);
    const d8 = this.screen8(this.face.x, this.face.y, cameraYaw);
    const key = `${anim}|${f}|${d8}`;
    if (key === this.figKey) return;
    this.figKey = key;
    const c = this.monCanvas!;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(monsterSprite(id, anim, f, d8), 0, 0);
    this.tex.needsUpdate = true;
  }

  private drawFigure(now: number, moving: boolean, cameraYaw: number): void {
    const look = this.state.look!;
    if (moving) {
      const [dx, dz] = DIR_VEC[this.dir] ?? DIR_VEC[0];
      this.face.set(dx, dz).normalize();
      this.headDir = this.dir;
    }
    let anim: Anim = 'idle';
    let t = now;
    const elapsed = now - this.poseStart;
    if (this.pose === 'attack') {
      const scaled = elapsed / this.attackSpeed;
      if (scaled >= this.attackTotalMs()) this.pose = 'idle';
      else {
        anim = 'attack';
        t = scaled;
      }
    }
    if (anim !== 'attack') {
      // Getroffen: kurz zusammenzucken (auch mitten im Schritt, wie im Vorbild)
      if (this.pose === 'hurt' && elapsed < HURT_MS) anim = 'hurt';
      else if (moving) anim = 'walk';
      else if (this.pose === 'sit') anim = 'sit';
      else if (now - this.stoopAt < STOOP_MS) {
        anim = 'stoop';
        t = now - this.stoopAt;
      }
      if (this.pose === 'hurt' && elapsed >= HURT_MS) this.pose = 'idle';
    }
    // Die Laufanimation läuft im Verhältnis zum Lauftempo: schneller laufen (Buff) heißt schneller
    // treten, verlangsamt (z. B. angespuckt) langsamer. Die Uhr läuft weiter, damit nichts springt.
    const dt = this.lastDrawAt ? Math.min(100, now - this.lastDrawAt) : 0;
    this.lastDrawAt = now;
    this.walkClock += dt * (WALK_MS_PER_CELL / (this.walk?.msPerCell ?? WALK_MS_PER_CELL));
    if (anim === 'walk') t = this.walkClock;
    const f = frameAt(anim, t, look.weapon);
    // Blickrichtung in Kamerakoordinaten: 0 = zur Kamera, +π/2 = nach rechts im Bild
    const screen8 = (fx: number, fz: number): number => this.screen8(fx, fz, cameraYaw);
    const body8 = screen8(this.face.x, this.face.y);
    // Der Kopf schaut nur im Stehen oder Sitzen eigenständig, beim Laufen und Schlagen mit dem Körper
    const [hx, hz] = DIR_VEC[this.headDir] ?? DIR_VEC[0];
    const head8 = anim === 'idle' || anim === 'sit' ? (this.headDir === this.dir ? body8 : screen8(hx, hz)) : body8;
    const key = `${anim}|${f}|${body8}|${head8}`;
    if (key === this.figKey) return;
    this.figKey = key;
    const g = this.figCanvas!.getContext('2d')!;
    g.clearRect(0, 0, SW, SH);
    g.drawImage(figureSprite(look, anim, f, body8, head8), 0, 0);
    this.tex.needsUpdate = true;
  }

  private drawSheet(now: number, moving: boolean, cameraYaw: number): void {
    const sheet = this.sheet!;
    // Pose bestimmen
    let pose = this.pose;
    const elapsed = now - this.poseStart;
    if (pose === 'attack' && elapsed > 330) pose = this.pose = 'idle';
    if (pose === 'hurt' && elapsed > 260) pose = this.pose = 'idle';
    if (moving && pose !== 'attack') pose = 'walk';
    const frameMs = pose === 'walk' ? 130 : pose === 'attack' ? 110 : pose === 'hurt' ? 90 : 600;
    const frame = Math.floor((pose === 'walk' || pose === 'idle' ? now : elapsed) / frameMs) % POSE_FRAMES[pose];

    // Ansicht relativ zur Kamera wählen
    const { view, mirror } = viewFor(this.dir, cameraYaw);
    const { col, row } = sheet.cell(view, pose, Math.min(frame, POSE_FRAMES[pose] - 1));
    const rx = 1 / sheet.cols;
    this.tex.repeat.x = mirror ? -rx : rx;
    this.tex.offset.x = mirror ? (col + 1) * rx : col * rx;
    this.tex.offset.y = 1 - (row + 1) / sheet.rows;
  }

  /**
   * Punkt über dem Kopf für Namen und Schadenszahlen. Sprites stehen zur Kamera gedreht,
   * daher wird entlang der Bild-Senkrechten der Kamera gemessen.
   */
  /** Höhe der Körpermitte über dem Boden (für Treffer-Effekte). */
  midHeight(): number {
    return this.monster ? monsterHeightPx(this.monster) * FIGURE_SCALE * 0.5 : this.figCanvas ? 0.9 : SPRITE_HEIGHT * 0.5;
  }

  headPosition(cameraUp: THREE.Vector3): THREE.Vector3 {
    const up = this.monster ? monsterHeightPx(this.monster) * FIGURE_SCALE + 0.12 : this.figCanvas ? (this.state.dead ? 0.6 : 1.84) : SPRITE_HEIGHT * 0.92;
    return this.sprite.position.clone().addScaledVector(cameraUp, up);
  }

  /**
   * Trifft ein Klick an dieser Stelle des Bildes (Bildkoordinaten 0–1 vom Strahl) die Figur selbst?
   * Nur sichtbare Pixel zählen, mit etwas Spielraum, damit kleine Ziele gut zu treffen bleiben.
   */
  hitTest(uv: THREE.Vector2, tolerance = HIT_TOLERANCE_PX): boolean {
    let canvas: HTMLCanvasElement;
    let u = uv.x, v = uv.y;
    if (this.monCanvas) canvas = this.monCanvas;
    else if (this.figCanvas) canvas = this.figCanvas;
    else {
      // Bildbogen der Puppen: Ausschnitt und Spiegelung wie beim Zeichnen
      canvas = this.sheet!.canvas;
      u = u * this.tex.repeat.x + this.tex.offset.x;
      v = v * this.tex.repeat.y + this.tex.offset.y;
    }
    const x = Math.floor(u * canvas.width), y = Math.floor((1 - v) * canvas.height);
    const r = tolerance, x0 = Math.max(0, x - r), y0 = Math.max(0, y - r);
    const w = Math.min(canvas.width, x + r + 1) - x0, h = Math.min(canvas.height, y + r + 1) - y0;
    if (w <= 0 || h <= 0) return false;
    const data = canvas.getContext('2d')!.getImageData(x0, y0, w, h).data;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 64) return true;
    return false;
  }

  footPosition(): THREE.Vector3 {
    return this.sprite.position.clone();
  }

  dispose(scene: THREE.Scene): void {
    if (this.prop) {
      scene.remove(this.prop);
      this.propTex?.dispose();
      (this.prop.material as THREE.SpriteMaterial).dispose();
    }
    scene.remove(this.sprite);
    scene.remove(this.shadow);
    this.label.remove();
    this.bubble.remove();
    this.hpBar.remove();
    this.tex.dispose();
    (this.sprite.material as THREE.SpriteMaterial).dispose();
  }
}

function pixelTexture(c: HTMLCanvasElement): THREE.Texture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

/** Position auf einem Weg zu einer bestimmten Serverzeit. */
export function walkPosition(walk: WalkState, serverNow: number): { x: number; y: number; dir: number; done: boolean } {
  let t = serverNow - walk.startedAt;
  let [px, py] = walk.from;
  for (const [nx, ny] of walk.path) {
    const diag = nx !== px && ny !== py;
    const cost = diag ? Math.round(walk.msPerCell * Math.SQRT2) : walk.msPerCell;
    const dir = DIR_VEC.findIndex(([dx, dz]) => dx === Math.sign(nx - px) && dz === Math.sign(ny - py));
    if (t < cost) {
      const f = Math.max(0, t / cost);
      return { x: px + (nx - px) * f, y: py + (ny - py) * f, dir, done: false };
    }
    t -= cost;
    px = nx;
    py = ny;
  }
  return { x: px, y: py, dir: -1, done: true };
}

/**
 * Welche Ansicht zeigt eine Figur, die in Richtung `dir` schaut, für eine Kamera mit Drehung `yaw`?
 * Schaut sie zur Kamera: vorn; weg: hinten; sonst seitlich (gespiegelt nach rechts).
 */
export function viewFor(dir: number, yaw: number): { view: View; mirror: boolean } {
  const [dx, dz] = DIR_VEC[dir] ?? DIR_VEC[0];
  // Richtung in Kamerakoordinaten drehen (Kamera blickt bei yaw = 0 nach Norden, also -z)
  const cx = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  const cz = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const angle = Math.atan2(cx, cz); // 0 = zur Kamera
  const a = Math.abs(angle);
  if (a < Math.PI * 0.27) return { view: 'front', mirror: cx > 0.3 };
  if (a > Math.PI * 0.73) return { view: 'back', mirror: cx < -0.3 };
  return { view: 'side', mirror: cx > 0 };
}
