// Die 3D-Welt: Gelände mit Pixel-Textur, Bäume, Steine, Wasser, Licht und Atmosphäre.
// Koordinaten: Zelle (x, y) liegt in Three.js bei (x, Höhe, y); Süden zeigt zur Kamera.

import * as THREE from 'three';
import { desertDecor, desertTree, sunTint } from './desert.js';
import { CANYON_HAZE, canyonDecor, canyonTerrain, canyonTree } from './canyon.js';
import { MOOR_HAZE, moorDecor, moorTree } from './moor.js';
import { NEST_DARK, buildNestShell } from './nest.js';
import { chunkedInstances } from './instancing.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Ground, type MapData, hash2, heightAt, valueNoise } from '../../shared/src/index.js';
import { buildCanal, buildStructures, streamCenter } from './city.js';
import { giantMushroom, glowshroomParts } from './fungi.js';
import { buildGulls, buildScatter, lumpyStone } from './scatter.js';
import { type Sea, buildSea } from './sea.js';
import { vaultDawn } from './vault.js';
import { SewerLights, buildSewerShell } from './sewer.js';
import { boxUV, textures } from './textures.js';
import { STAND_OFFSET_Z, buildFruitStand } from './stand.js';

const PX = 16; // Texturpixel pro Zelle

type RGB = [number, number, number];
export const GROUND_COLORS: Record<number, RGB> = {
  [Ground.Grass]: [108, 158, 82],
  [Ground.Meadow]: [122, 168, 88],
  [Ground.Moss]: [92, 138, 76],
  [Ground.Forest]: [74, 112, 62],
  [Ground.Path]: [168, 140, 98],
  [Ground.Water]: [70, 98, 92],
  [Ground.Cobble]: [158, 146, 128],
  [Ground.Plaza]: [196, 184, 158],
  [Ground.Stone]: [150, 144, 132],
  [Ground.Wood]: [150, 108, 70],
  [Ground.Leaves]: [128, 104, 64],
  [Ground.Rock]: [138, 132, 124],
  [Ground.Sand]: [214, 196, 150],
  [Ground.Heath]: [118, 140, 86],
  [Ground.Mycel]: [104, 88, 104],
  [Ground.Bog]: [74, 62, 46],
  [Ground.Dune]: [230, 200, 140],
  [Ground.Steppe]: [184, 168, 94],
  [Ground.Cracked]: [190, 146, 100],
  [Ground.Nest]: [134, 96, 62],
};

/** Sonne von vorn links oben (relativ zum Blickpunkt) */
const SUN_OFFSET = new THREE.Vector3(-14, 26, 6);
const UP = new THREE.Vector3(0, 1, 0);
/** Dunst über der Wüste und das Dunkel zwischen den Gängen des Ameisenbaus */
const DESERT_HAZE = 0xe9d3a4;

/** Umland: so viele Zellen rund um die Karte werden als Kulisse gezeichnet */
const OUT = 40;
const OUT_PX = 4;

export class World {
  readonly group = new THREE.Group();
  terrain!: THREE.Mesh;
  private water: THREE.Mesh | null = null;
  private readonly motes: THREE.Points;
  readonly sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private sewerLights: SewerLights;
  private followAt = { x: 0, z: 0 };
  map!: MapData;

  /** Himmel und Nebel draußen (für den Wechsel zwischen draußen und Innenräumen) */
  private readonly sky: { bg: THREE.Color | null; fog: THREE.Fog | null; near: number; far: number };

  constructor(
    map: MapData,
    private readonly scene: THREE.Scene,
  ) {
    scene.add(this.group);
    this.sky = { bg: scene.background instanceof THREE.Color ? scene.background.clone() : null, fog: scene.fog instanceof THREE.Fog ? scene.fog : null, near: scene.fog instanceof THREE.Fog ? scene.fog.near : 0, far: scene.fog instanceof THREE.Fog ? scene.fog.far : 0 };

    // Licht: weicher Himmel, warme tiefstehende Sonne mit Schatten
    const hemi = new THREE.HemisphereLight(0xdcebff, 0x5a6a44, 1.0);
    this.hemi = hemi;
    scene.add(hemi);
    this.sewerLights = new SewerLights(scene);
    this.sun = new THREE.DirectionalLight(0xfff0d2, 1.7);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -24;
    sc.right = 24;
    sc.top = 24;
    sc.bottom = -24;
    sc.near = 1;
    sc.far = 80;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.03;
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.motes = this.buildMotes();
    scene.add(this.motes);
    this.setMap(map);
  }

  /** Baut die Karte (neu) auf, z. B. beim Wechsel auf eine andere Karte. */
  setMap(map: MapData): void {
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      o.traverse((x) => {
        const m = x as THREE.Mesh;
        m.geometry?.dispose();
        for (const mat of [m.material ?? []].flat()) {
          (mat as THREE.MeshLambertMaterial).map?.dispose();
          mat.dispose();
        }
      });
    }
    this.map = map;
    // Innenräume: dunkler Hintergrund, kein Nebel, kein Umland
    this.scene.background = map.sewer ? new THREE.Color(map.vault ? 0x100c0c : 0x0a0b09) : map.nest ? new THREE.Color(NEST_DARK) : map.mood === 'wueste' ? new THREE.Color(DESERT_HAZE) : map.mood === 'moor' ? new THREE.Color(MOOR_HAZE) : map.mood === 'schlucht' ? new THREE.Color(CANYON_HAZE) : map.indoor ? new THREE.Color(0x1c1712) : this.sky.bg;
    // Pilzwelt: violettes Dämmerlicht, damit das Leuchten der Pilze zur Geltung kommt
    const dusk = map.mood === 'pilz';
    // Kanäle: kaum Tageslicht, grünlich-dunkle Grundhelligkeit, dafür Fackeln
    // Wüste: gleißend und warm; Ameisenbau: warmes Halbdunkel wie unter Bernstein
    const desert = map.mood === 'wueste', moor = map.mood === 'moor', gorge = map.mood === 'schlucht';
    this.hemi.color.set(map.sewer ? 0x9fb0a0 : map.nest ? 0xd8b088 : desert ? 0xfff0d8 : gorge ? 0xf4e2d4 : moor ? 0xc4d6cc : dusk ? 0xb4b8f0 : 0xdcebff);
    this.hemi.groundColor.set(map.sewer ? 0x2a2a20 : map.nest ? 0x3a2416 : desert ? 0x9a7448 : gorge ? 0x7a5648 : moor ? 0x3c4638 : dusk ? 0x54406a : 0x5a6a44);
    this.hemi.intensity = map.sewer ? 0.95 : 1.0;
    this.sun.intensity = map.sewer || map.nest ? 0.8 : moor ? 0.85 : dusk ? 0.95 : desert ? 1.85 : 1.7;
    this.sun.color.set(map.sewer ? 0xb8c8d8 : map.nest ? 0xffcf9a : desert || gorge ? 0xffe6b8 : moor ? 0xdfe6c4 : dusk ? 0xd8c4f4 : 0xfff0d2);
    (this.motes?.material as THREE.PointsMaterial | undefined)?.color.set(dusk ? 0x7fd8ff : map.nest ? 0xffb850 : desert ? 0xffe0a0 : 0xffffff);
    // Gewölbe unter der Kirche: warm wie Kerzenschein; die Nebelnacht kühl und dunkel
    if (map.vault) this.vaultLight(map.id === 'nebelnacht' ? 0 : 1);
    this.scene.fog = map.indoor ? null : this.sky.fog;
    this.sky.fog?.color.copy(desert ? new THREE.Color(DESERT_HAZE) : gorge ? new THREE.Color(CANYON_HAZE) : moor ? new THREE.Color(MOOR_HAZE) : (this.sky.bg ?? new THREE.Color(0xb9cfc4)));
    // Im Moor schließt sich der Nebel viel früher
    if (this.sky.fog) { this.sky.fog.near = this.sky.near * (moor ? 0.72 : 1); this.sky.fog.far = this.sky.far * (moor ? 0.72 : 1); }
    this.terrain = this.buildTerrain();
    // Kanäle: feuchter, dunklerer Stein
    if (map.sewer) (this.terrain.material as THREE.MeshLambertMaterial).color.set(map.vault ? 0xc8b49a : 0x9a958a);
    this.group.add(this.terrain);
    // Liegt das Umland tiefer (Gebirge), fällt der Kartenrand als Felswand dorthin ab
    if (map.outsideHeight !== undefined && !map.indoor && !gorge) this.group.add(this.buildSkirt(map.outsideHeight));
    if (map.sea) this.group.add(this.buildSea(map.sea.level));
    if (!map.indoor && !gorge) this.group.add(this.buildOutside());
    this.buildTrees();
    this.buildDecorations();
    // Gemauerter Bach (Stadt) statt einer Wasserfläche über den ganzen Bereich
    this.flow = null;
    if (map.stream) {
      const canal = buildCanal(map.stream, map.width, map.waterLevel, map.structures.filter((s) => s.kind === 'bridge'));
      this.flow = canal.tex;
      this.water = null;
      this.group.add(canal.group);
    } else this.water = map.sea ? null : this.buildWater();
    if (map.shop) {
      // Obststand: Mitte der Zelle, etwas nach Süden versetzt
      const stand = buildFruitStand();
      const x = map.shop.x + 0.5, z = map.shop.y + 0.5 + STAND_OFFSET_Z;
      stand.position.set(x, heightAt(map, x, z), z);
      this.group.add(stand);
    }
    this.faders = [];
    this.tickers = [];
    if (!map.sea) this.sea = null;
    if (map.structures.length) {
      const city = buildStructures(map.structures, (x, y) => heightAt(map, x, y));
      city.traverse((o) => {
        if (o.userData.fade) this.faders.push(o);
        if (o.userData.tick) this.tickers.push(o.userData.tick as (t: number) => void);
      });
      this.group.add(city);
    }
    // Gras, Blumen, Kiesel; über dem Meer Möwen
    if (map.sewer) this.group.add(buildSewerShell(map));
    if (map.nest) this.group.add(buildNestShell(map));
    const torches: THREE.Vector3[] = [];
    this.group.traverse((o) => {
      if (o.userData.torch) torches.push(o.position.clone());
    });
    this.sewerLights.setTorches(torches);
    if (!map.indoor) this.group.add(buildScatter(map, (x, y) => this.groundY(x, y)));
    if (map.sea) {
      const gulls = buildGulls(map, map.id === 'brandungswacht' ? 9 : 6);
      this.tickers.push(gulls.userData.tick as (t: number) => void);
      this.group.add(gulls);
    }
  }

  /** Textur des fließenden Wassers im Kanal (wird verschoben) */
  private flow: THREE.Texture | null = null;

  /** Bewegte Teile (z. B. Gondeln der Seilbahn), bekommen jedes Bild die Zeit */
  private tickers: ((time: number) => void)[] = [];

  /** Bauteile, die durchscheinend werden, wenn die eigene Figur darunter steht (Torsturz) */
  private faders: THREE.Object3D[] = [];

  /** Blendet Bauteile über der eigenen Figur weich aus und wieder ein. */
  fadeAround(x: number, y: number): void {
    for (const f of this.faders) {
      const r = f.userData.fade as { x0: number; y0: number; x1: number; y1: number };
      const want = x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1 ? ((f.userData.fadeTo as number | undefined) ?? 0.28) : 1;
      f.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (!m) return;
        m.opacity += (want - m.opacity) * 0.15;
        m.depthWrite = m.opacity > 0.95;
      });
    }
  }

  /** Felswand rund um den Kartenrand bis hinunter zum Umland. */
  private buildSkirt(bottom: number): THREE.Mesh {
    const { width: w, height: h, heights } = this.map;
    const pos: number[] = [];
    const col: number[] = [];
    const hAt = (x: number, z: number): number => heights[z * (w + 1) + x];
    const quad = (ax: number, az: number, bx: number, bz: number): void => {
      const ha = hAt(ax, az), hb = hAt(bx, bz);
      if (ha <= bottom + 0.05 && hb <= bottom + 0.05) return;
      pos.push(ax, ha, az, bx, hb, bz, bx, bottom - 0.5, bz, ax, ha, az, bx, bottom - 0.5, bz, ax, bottom - 0.5, az);
      for (let k = 0; k < 6; k++) {
        const s = 0.42 + hash2(ax * 3 + bx, az * 3 + bz + k, 5) * 0.08;
        col.push(s, s * 0.96, s * 0.9);
      }
    };
    for (let x = 0; x < w; x++) {
      quad(x, 0, x + 1, 0);
      quad(x + 1, h, x, h);
    }
    for (let z = 0; z < h; z++) {
      quad(0, z + 1, 0, z);
      quad(w, z, w, z + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true }));
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Meer: weite Wasserfläche, die bis an den Horizont reicht. */
  private buildSea(level: number): THREE.Mesh {
    this.sea = buildSea(this.map, level, OUT);
    return this.sea.mesh;
  }

  private sea: Sea | null = null;

  /** Umland rund um die Karte: flacher Boden in den Farben des Geländes (nur Kulisse). */
  private buildOutside(): THREE.Group {
    const { width: w, height: h, outside } = this.map;
    const W = w + OUT * 2, H = h + OUT * 2;
    const canvas = document.createElement('canvas');
    canvas.width = W * OUT_PX;
    canvas.height = H * OUT_PX;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(canvas.width, canvas.height);
    const d = img.data;
    const groundAt = (x: number, y: number): number => {
      let g: number = outside.ground;
      for (const z of outside.zones) if (x >= z.x0 && x < z.x1 && y >= z.y0 && y < z.y1) g = z.ground;
      return g;
    };
    for (let py = 0; py < canvas.height; py++) {
      for (let px = 0; px < canvas.width; px++) {
        const wx = px / OUT_PX - OUT, wy = py / OUT_PX - OUT;
        const jx = (valueNoise(wx * 2.2, wy * 2.2, 7) - 0.5) * 0.9;
        const [r, g, b] = GROUND_COLORS[groundAt(Math.floor(wx + jx), Math.floor(wy))];
        const f = 0.9 + valueNoise(wx * 0.35, wy * 0.35, 11) * 0.18 + (hash2(px, py, 3) > 0.9 ? 0.06 : 0);
        const i = (py * canvas.width + px) * 4;
        d[i] = Math.min(255, r * f);
        d[i + 1] = Math.min(255, g * f);
        d[i + 2] = Math.min(255, b * f);
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    const mat = new THREE.MeshLambertMaterial({ map: tex });
    // Vier Streifen um die Karte herum (die Karte selbst liegt in der Mitte frei)
    const g = new THREE.Group();
    const strip = (x0: number, z0: number, x1: number, z1: number): void => {
      const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
      geo.rotateX(-Math.PI / 2);
      geo.translate((x0 + x1) / 2, (this.map.outsideHeight ?? 0) - 0.01, (z0 + z1) / 2);
      const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + OUT) / W, 1 - (pos.getZ(i) + OUT) / H);
      const m = new THREE.Mesh(geo, mat);
      m.receiveShadow = true;
      g.add(m);
    };
    strip(-OUT, -OUT, w + OUT, 0);
    strip(-OUT, h, w + OUT, h + OUT);
    strip(-OUT, 0, 0, h);
    strip(w, 0, w + OUT, h);
    return g;
  }

  /** Sonne und Schattenbereich folgen dem Blickpunkt. */
  follow(x: number, z: number): void {
    // Den Schattenbereich am Pixelraster der Schattenkarte einrasten, sonst flimmern
    // Schattenkanten beim Laufen, weil sie bei jeder kleinen Verschiebung neu gerastert werden
    const sc = this.sun.shadow.camera;
    const texel = (sc.right - sc.left) / this.sun.shadow.mapSize.x;
    const f = SUN_OFFSET.clone().normalize().negate();
    const u = new THREE.Vector3().crossVectors(f, UP).normalize();
    const v = new THREE.Vector3().crossVectors(u, f);
    const t = new THREE.Vector3(x, 0, z);
    const a = t.dot(u), b = t.dot(v);
    t.addScaledVector(u, Math.round(a / texel) * texel - a).addScaledVector(v, Math.round(b / texel) * texel - b);
    this.sun.position.copy(t).add(SUN_OFFSET);
    this.sun.target.position.copy(t);
    this.motes.position.set(x, 0, z);
    this.followAt = { x, z };
  }

  /** k: 0 kalte Nebelnacht, 1 warmer Kerzenschein (dazwischen: der Morgen kommt) */
  private vaultLight(k: number): void {
    this.hemi.color.set(0x7f92c8).lerp(new THREE.Color(0xffe2b8), k);
    this.hemi.groundColor.set(0x1c2038).lerp(new THREE.Color(0x4a3422), k);
    this.hemi.intensity = 0.75 + 0.35 * k;
    this.sun.color.set(0x8fa4e0).lerp(new THREE.Color(0xffdcae), k);
    this.sun.intensity = 0.55 + 0.45 * k;
  }

  update(time: number): void {
    if (this.map.id === 'nebelnacht') this.vaultLight(vaultDawn() * 1.25);
    for (const t of this.tickers) t(time);
    this.sewerLights.update(this.followAt.x, this.followAt.z, time);
    // Das Meer hebt und senkt sich ein wenig
    this.sea?.update(time % 3_600_000);
    // Strömung von West nach Ost
    if (this.flow) this.flow.offset.x = -time * 0.00012;
    if (this.water) {
      const m = this.water.material as THREE.MeshStandardMaterial;
      m.opacity = 0.72 + Math.sin(time * 0.0012) * 0.04;
      this.water.position.y = this.map.waterLevel + Math.sin(time * 0.0009) * 0.015;
    }
    // Lichtpunkte schweben langsam
    const pos = this.motes.geometry.getAttribute('position') as THREE.BufferAttribute;
    const base = this.motes.userData.base as Float32Array;
    for (let i = 0; i < pos.count; i++) {
      const t = time * 0.0004 + i * 1.7;
      pos.setXYZ(i, base[i * 3] + Math.sin(t) * 0.6, base[i * 3 + 1] + Math.sin(t * 1.3) * 0.35, base[i * 3 + 2] + Math.cos(t * 0.8) * 0.6);
    }
    pos.needsUpdate = true;
    (this.motes.material as THREE.PointsMaterial).opacity = 0.55 + Math.sin(time * 0.002) * 0.15;
  }

  heightAt(x: number, y: number): number {
    return heightAt(this.map, x, y);
  }

  /** Bodenhöhe auch außerhalb der Karte (dort das Umland, falls es tiefer liegt) */
  private groundY(x: number, y: number): number {
    const m = this.map;
    if (m.outsideHeight !== undefined && (x < 0 || y < 0 || x > m.width || y > m.height)) return m.outsideHeight;
    return heightAt(m, x, y);
  }

  // ---------------------------------------------------------------- Gelände

  private buildTerrain(): THREE.Mesh {
    const { width: w, height: h } = this.map;
    const geo = new THREE.PlaneGeometry(w, h, w, h);
    geo.rotateX(-Math.PI / 2);
    geo.translate(w / 2, 0, h / 2);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = Math.round(pos.getX(i));
      const z = Math.round(pos.getZ(i));
      pos.setY(i, this.map.heights[z * (w + 1) + x]);
    }
    geo.computeVertexNormals();

    const tex = new THREE.CanvasTexture(this.paintGround());
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 4;
    const mesh = this.map.mood === 'schlucht' ? canyonTerrain(this.map, tex) : new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex }));
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    return mesh;
  }

  /** Malt die Bodentextur Pixel für Pixel; Ränder zwischen Bodenarten werden unregelmäßig. */
  private paintGround(): HTMLCanvasElement {
    const { width: w, height: h, ground, stream } = this.map;
    const canvas = document.createElement('canvas');
    canvas.width = w * PX;
    canvas.height = h * PX;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(canvas.width, canvas.height);
    const d = img.data;
    const groundAt = (wx: number, wy: number): number => {
      const x = Math.max(0, Math.min(w - 1, Math.floor(wx)));
      const y = Math.max(0, Math.min(h - 1, Math.floor(wy)));
      return ground[y * w + x];
    };
    for (let py = 0; py < canvas.height; py++) {
      for (let px = 0; px < canvas.width; px++) {
        const wx = px / PX;
        const wy = py / PX;
        // Unregelmäßige Grenzen: leicht verschobene Abfrage
        const jx = (valueNoise(wx * 2.2, wy * 2.2, 7) - 0.5) * 0.9;
        const jy = (valueNoise(wx * 2.2 + 50, wy * 2.2, 7) - 0.5) * 0.9;
        let g = groundAt(wx + jx, wy + jy);
        // am Kanal: Wasserzellen außerhalb der Kaimauer sind Ufer (Gras), im Kanal immer Wasser
        if (stream) {
          const d = Math.abs(wy - streamCenter(stream.pts, wx));
          if (g === Ground.Water && d > stream.half + 0.25) g = Ground.Grass;
        }
        // Im Ameisenbau liegt auch unter Wänden und Teichen Erde
        if (this.map.nest) g = Ground.Nest;
        const base = GROUND_COLORS[g];
        const n = hash2(px, py, 3);
        const broad = valueNoise(wx * 0.35, wy * 0.35, 11);
        let f = 0.9 + broad * 0.18;
        if (n > 0.93) f *= 1.12;
        else if (n < 0.07) f *= 0.86;
        let [r, gg, b] = base;
        // Im Moor ist das Moos blasser und fahler
        if (g === Ground.Moss && this.map.mood === 'moor') [r, gg, b] = [92, 112, 70];
        // … und unter Wasser liegt dunkler Schlamm statt hellem Grund
        else if (this.map.mood === 'schlucht' && g === Ground.Rock) [r, gg, b] = [196, 142, 104];
        else if (this.map.mood === 'schlucht' && g === Ground.Heath) [r, gg, b] = [160, 146, 88];
        else if (this.map.mood === 'schlucht' && g === Ground.Cracked) [r, gg, b] = [204, 154, 112];
        else if (g === Ground.Water && this.map.mood === 'moor') [r, gg, b] = [58, 54, 40];
        if (g === Ground.Wood) {
          // Dielen: lange Bretter mit dunklen Fugen, versetzte Stöße
          const board = Math.floor(py / 5);
          const joint = py % 5 === 0 || (px + board * 23) % 37 === 0;
          f = joint ? 0.72 : 0.9 + hash2(Math.floor((px + board * 23) / 37), board, 19) * 0.16 + (n > 0.95 ? -0.06 : 0);
        } else if (g === Ground.Cobble || g === Ground.Plaza || g === Ground.Stone) {
          // Pflaster: unregelmäßige, gewölbte Steine mit Fugen (Zellen um verschobene Mittelpunkte)
          const size = g === Ground.Plaza ? 9 : g === Ground.Stone ? 8 : 6;
          const cx = px / size, cy = py / (size * 0.8);
          const ix = Math.floor(cx), iy = Math.floor(cy);
          let d1 = 9, d2 = 9, id = 0, ox = 0, oy = 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const qx = ix + dx, qy = iy + dy;
            const fx = qx + 0.15 + hash2(qx, qy, 61) * 0.7, fy = qy + 0.15 + hash2(qx, qy, 62) * 0.7;
            const dd = Math.hypot(cx - fx, cy - fy);
            if (dd < d1) { d2 = d1; d1 = dd; id = hash2(qx, qy, 63); ox = cx - fx; oy = cy - fy; } else if (dd < d2) d2 = dd;
          }
          const edge = d2 - d1;
          if (edge < 0.09) f = 0.66 + broad * 0.06;
          else {
            // Licht von oben links: obere linke Steinseite heller, untere rechte dunkler
            f = 0.88 + id * 0.14 + broad * 0.04 - (ox + oy) * 0.12 + (edge < 0.16 ? -0.06 : 0);
            if (n > 0.97) f *= 0.93;
          }
        }
        if (g === Ground.Path) {
          // Erdweg: helle und dunkle Stellen, kleine Kiesel mit Lichtpunkt, Risse, zum Rand hin dunkler
          const patch = valueNoise(wx * 1.4, wy * 1.4, 71);
          f = 0.86 + broad * 0.1 + patch * 0.12;
          const pb = hash2(Math.floor(px / 2), Math.floor(py / 2), 72);
          if (pb > 0.955) {
            [r, gg, b] = [150, 142, 128];
            f = px % 2 === 0 && py % 2 === 0 ? 1.08 : 0.92;
          } else if (pb < 0.02) f *= 0.82;
          if (Math.abs(valueNoise(wx * 2.4, wy * 2.4, 73) - 0.5) < 0.01) f *= 0.86;
          let edgeN = 0;
          for (const [ex, ey] of [[0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) if (groundAt(wx + jx + ex, wy + jy + ey) !== Ground.Path) edgeN++;
          f *= 1 - edgeN * 0.035;
        }
        if (g === Ground.Leaves) {
          // Laub: einzelne Blätter in Herbstfarben auf brauner Erde, in sanften Flecken mal wärmer, mal grüner
          const warm = valueNoise(wx * 0.6, wy * 0.6, 41);
          r += (warm - 0.5) * 24;
          gg += (0.5 - warm) * 10;
          if (n > 0.9) [r, gg, b] = warm > 0.55 ? [176, 108, 46] : [160, 132, 58];
          else if (n > 0.84) [r, gg, b] = [146, 116, 62];
          else if (n < 0.05) [r, gg, b] = [96, 76, 50];
        } else if (g === Ground.Rock) {
          // Fels: breite helle und dunkle Platten mit Rissen
          const slab = valueNoise(wx * 1.3, wy * 1.3, 29);
          f = 0.86 + slab * 0.22 + broad * 0.06;
          if (Math.abs(valueNoise(wx * 1.6, wy * 1.6, 31) - 0.5) < 0.012) f *= 0.84;
          if (n > 0.96) [r, gg, b] = [118, 126, 96];
        } else if (g === Ground.Mycel) {
          // Myzel: dunkle Erde, darüber ein Netz aus hellen Fäden, hier und da ein Leuchtpunkt
          const v1 = Math.abs(valueNoise(wx * 1.1, wy * 1.1, 81) - 0.5), v2 = Math.abs(valueNoise(wx * 2.3 + 9, wy * 2.3, 82) - 0.5);
          f = 0.84 + valueNoise(wx * 0.8, wy * 0.8, 83) * 0.24;
          if (v1 < 0.022 || v2 < 0.014) [r, gg, b] = [168, 152, 172];
          else if (n > 0.985) [r, gg, b] = [120, 196, 220];
          else if (n < 0.06) f *= 0.86;
        } else if (g === Ground.Bog) {
          // Torf: dunkle, nasse Erde mit Pfützen, Moosflecken und hellen Faserresten
          const wet = valueNoise(wx * 0.9, wy * 0.9, 111), tuft = valueNoise(wx * 1.7, wy * 1.7, 112);
          f = 0.84 + broad * 0.12 + wet * 0.2;
          if (wet < 0.24) [r, gg, b] = [44, 50, 46];
          else if (tuft > 0.7) [r, gg, b] = [84, 100, 54];
          if (n > 0.965) [r, gg, b] = [128, 108, 72];
          else if (n < 0.05) f *= 0.8;
        } else if (g === Ground.Sand) {
          f = 0.94 + broad * 0.1 + (n > 0.93 ? 0.05 : 0);
          if (n < 0.03) [r, gg, b] = [176, 164, 140];
        } else if (g === Ground.Dune) {
          // Windrippeln: gewundene, dicht liegende Linien, Licht auf der einen Flanke, Schatten auf der anderen
          const bend = valueNoise(wx * 0.35, wy * 0.35, 91) * 5 + valueNoise(wx * 0.9, wy * 0.9, 92) * 1.1;
          const w = Math.sin((wx * 0.45 + wy * 1.5 + bend) * 6.6), soft = valueNoise(wx * 0.5, wy * 0.5, 93);
          f = 0.95 + broad * 0.09 + w * (0.03 + soft * 0.045) + (n > 0.95 ? 0.04 : 0);
        } else if (g === Ground.Steppe) {
          // trockenes Gras: gelbe und braune Halme, dazwischen nackter Boden
          const bare = valueNoise(wx * 0.9, wy * 0.9, 94);
          if (bare > 0.64) [r, gg, b] = [200, 170, 112];
          else if (hash2(Math.floor(px / 2), Math.floor(py / 3), 95) > 0.74) f *= py % 3 ? 1.14 : 0.86;
          if (n < 0.05) f *= 0.84;
        } else if (g === Ground.Cracked) {
          // rissiger Lehm: Schollen mit dunklen Fugen
          const cx = wx * 1.9, cy = wy * 1.9, ix = Math.floor(cx), iy = Math.floor(cy);
          let d1 = 9, d2 = 9, id = 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const dd = Math.hypot(cx - ix - dx - hash2(ix + dx, iy + dy, 96), cy - iy - dy - hash2(ix + dx, iy + dy, 97));
            if (dd < d1) { d2 = d1; d1 = dd; id = hash2(ix + dx, iy + dy, 98); } else if (dd < d2) d2 = dd;
          }
          f = d2 - d1 < 0.07 ? 0.66 : 0.92 + id * 0.14 + (d2 - d1 < 0.14 ? 0.05 : 0);
        } else if (g === Ground.Nest) {
          // festgetretene Erde mit Körnern und dunklen Adern
          f = 0.86 + broad * 0.1 + valueNoise(wx * 1.5, wy * 1.5, 99) * 0.18;
          if (Math.abs(valueNoise(wx * 1.2, wy * 1.2, 100) - 0.5) < 0.014) f *= 0.8;
          if (n > 0.975) [r, gg, b] = [206, 168, 112];
          else if (n < 0.04) f *= 0.82;
        } else if (g === Ground.Heath) {
          const h = hash2(Math.floor(px / 2), Math.floor(py / 2), 37);
          if (h > (this.map.mood === 'schlucht' ? 0.955 : 0.88)) [r, gg, b] = [150, 96, 140];
          else if (h > 0.8) [r, gg, b] = [96, 112, 70];
        }
        if (g === Ground.Grass || g === Ground.Meadow || g === Ground.Moss || g === Ground.Forest || g === Ground.Heath) {
          // Grashalme: kurze, hellere senkrechte Striche
          if (hash2(Math.floor(px / 2), Math.floor(py / 3), 9) > 0.86 && py % 3 !== 0) f *= 1.13;
        }
        const i = (py * canvas.width + px) * 4;
        d[i] = Math.min(255, r * f);
        d[i + 1] = Math.min(255, gg * f);
        d[i + 2] = Math.min(255, b * f);
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // Blumen auf Wiesen
    const flowers = ['#f6f1df', '#f3d25b', '#e9a0bd', '#b9a6ef', '#f08a6a'];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const g = ground[y * w + x];
        const count = g === Ground.Meadow ? 4 : g === Ground.Grass ? (hash2(x, y, 21) > 0.8 ? 1 : 0) : 0;
        for (let k = 0; k < count; k++) {
          const fx = x * PX + 2 + Math.floor(hash2(x, y, 30 + k) * 12);
          const fy = y * PX + 2 + Math.floor(hash2(x, y, 40 + k) * 12);
          ctx.fillStyle = flowers[Math.floor(hash2(x, y, 50 + k) * flowers.length)];
          ctx.fillRect(fx - 1, fy, 3, 1);
          ctx.fillRect(fx, fy - 1, 1, 3);
          ctx.fillStyle = '#f2c14e';
          ctx.fillRect(fx, fy, 1, 1);
        }
      }
    }
    return canvas;
  }

  // ---------------------------------------------------------------- Bäume

  private buildTrees(): void {
    /** Rote Äpfel rund um die Krone eines Apfelbaums (eine Geometrie, alle Bäume gleich) */
    function appleCluster(): THREE.BufferGeometry {
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 9; i++) {
        const a = i * 2.39996, y = 1.45 + ((i * 0.37) % 1) * 0.6;
        const r = 0.8 * Math.sqrt(Math.max(0.2, 1 - ((y - 1.75) / 0.66) ** 2));
        parts.push(new THREE.SphereGeometry(0.085, 6, 5).translate(Math.cos(a) * r, y, Math.sin(a) * r));
      }
      return mergeGeometries(parts)!;
    }
    const trees = this.map.trees;
    const tx = textures();
    const bark = (color: number, rep = 2): THREE.MeshLambertMaterial => {
      const t = tx.bark.clone();
      t.repeat.set(rep, 1.5);
      t.needsUpdate = true;
      return new THREE.MeshLambertMaterial({ color: new THREE.Color(color).multiplyScalar(1.15), map: t });
    };
    const mats = {
      trunk: bark(0x6b4a30),
      birch: new THREE.MeshLambertMaterial({ color: 0xe8e2d6, map: birchTexture() }),
      apple: new THREE.MeshLambertMaterial({ color: 0xc8302a }),
      oak: bark(0x5e4630, 3),
      leaf: new THREE.MeshLambertMaterial({ color: 0xffffff, map: tx.leaves, vertexColors: true }),
      needle: new THREE.MeshLambertMaterial({ color: 0xffffff, map: tx.needles, vertexColors: true }),
    };
    /** Laubballen: feine Kugel, deren Oberfläche zu Büscheln ausgebeult ist */
    const clump = (r: number, seed: number): THREE.BufferGeometry => {
      const ico = new THREE.IcosahedronGeometry(r, 2);
      ico.deleteAttribute('uv');
      ico.deleteAttribute('normal');
      const g = mergeVertices(ico); // weiche Schattierung statt Facetten
      const p = g.getAttribute('position') as THREE.BufferAttribute;
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize();
        const bump = Math.sin(v.x * 7 + seed) * Math.sin(v.y * 6 + seed * 2) * Math.sin(v.z * 7 - seed) * 0.5 + 0.5;
        const k = r * (0.9 + bump * 0.2 + (Math.sin(v.x * 17 + v.z * 13 + seed) * 0.5 + 0.5) * 0.05);
        p.setXYZ(i, v.x * k, v.y * k * 0.92, v.z * k);
      }
      g.computeVertexNormals();
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2));
      return g;
    };
    const crown = (lumps: [number, number, number, number][]): THREE.BufferGeometry =>
      mergeGeometries(lumps.map(([r, x, y, z], k) => clump(r, k * 1.7 + x * 3).translate(x, y, z)))!;
    /** Tannenstufe: Kegel mit gezacktem, leicht hängendem Rand */
    const tier = (r: number, h: number, y: number, seed: number): THREE.BufferGeometry => {
      const g = new THREE.ConeGeometry(r, h, 16, 3);
      const p = g.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const py = p.getY(i);
        const ring = 1 - (py + h / 2) / h; // 1 = unten
        const a = Math.atan2(p.getZ(i), p.getX(i));
        const jag = 1 + Math.sin(a * 8 + seed) * 0.12 * ring;
        p.setXYZ(i, p.getX(i) * jag, py - (ring > 0.99 ? (Math.sin(a * 8 + seed) * 0.5 + 0.5) * 0.12 : 0), p.getZ(i) * jag);
      }
      g.computeVertexNormals();
      return g.translate(0, y, 0);
    };
    const geos = {
      trunk: new THREE.CylinderGeometry(0.08, 0.15, 1.2, 9).translate(0, 0.6, 0),
      crownA: crown([[0.6, 0, 1.68, 0], [0.42, 0.38, 1.55, 0.18], [0.4, -0.34, 1.6, -0.12], [0.38, 0.05, 2.0, -0.05]]),
      crownB: crown([[0.4, 0.28, 2.2, -0.12], [0.3, -0.12, 2.32, 0.2]]),
      cone1: tier(0.74, 1.1, 1.2, 1),
      cone2: tier(0.56, 0.95, 1.8, 2),
      cone3: tier(0.37, 0.8, 2.35, 3),
      birchCrown: crown([[0.42, 0, 2.05, 0], [0.3, 0.22, 1.82, 0.15], [0.28, -0.2, 2.3, -0.08]]),
      appleCrown: crown([[0.66, 0, 1.75, 0], [0.44, 0.45, 1.65, 0.1], [0.42, -0.42, 1.7, -0.15], [0.4, 0.1, 1.68, 0.48], [0.4, 0, 2.1, -0.2]]),
      apples: appleCluster(),
      // Birken: schlanker, hoher Stamm, der bis in die Krone reicht (sonst schwebt sie)
      birchTrunk: new THREE.CylinderGeometry(0.07, 0.12, 1.85, 6).translate(0, 0.925, 0),
      // Knorreiche: dicker, kurzer Stamm mit zwei schrägen Ästen und breiter, flacher Krone
      oakTrunk: mergeGeometries([
        new THREE.CylinderGeometry(0.17, 0.3, 1.15, 7).translate(0, 0.575, 0),
        new THREE.CylinderGeometry(0.07, 0.12, 0.8, 5).rotateZ(0.85).translate(0.36, 1.25, 0.05),
        new THREE.CylinderGeometry(0.06, 0.11, 0.75, 5).rotateZ(-0.8).rotateY(0.6).translate(-0.3, 1.2, -0.15),
      ])!,
      oakCrownA: crown([[0.62, 0, 1.75, 0], [0.5, 0.55, 1.68, 0.2], [0.5, -0.5, 1.7, -0.1], [0.42, 0.1, 1.72, 0.55], [0.44, -0.1, 1.95, -0.4]]).scale(1, 0.72, 1).translate(0, 0.5, 0),
      oakCrownB: crown([[0.42, 0.72, 1.55, 0.2], [0.3, 0.95, 1.45, -0.15]]),
      oakCrownC: crown([[0.4, -0.66, 1.5, -0.25], [0.3, -0.9, 1.42, 0.12]]),
    };
    // Laub: Texturkoordinaten rundherum, unten dunkel (Eigenschatten), oben vom Licht aufgehellt
    for (const g of [geos.crownA, geos.crownB, geos.birchCrown, geos.appleCrown, geos.oakCrownA, geos.oakCrownB, geos.oakCrownC, geos.cone1, geos.cone2, geos.cone3]) {
      const p = g.getAttribute('position') as THREE.BufferAttribute;
      const uv = new Float32Array(p.count * 2), col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        // Projektion von oben schräg (wie die Kamera blickt): keine Naht und kein Wirbel am Pol
        uv[i * 2] = x * 1.5 + z * 1.0;
        uv[i * 2 + 1] = z * 1.3 - y * 1.1;
        const h = (y - 1.0) / 1.6;
        const k = Math.min(1.08, 0.55 + Math.max(0, h) * 0.45 + (x < 0 ? 0.03 : 0) + (z > 0 ? 0.04 : 0));
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = Math.max(0.5, k);
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }

    const byVariant = [0, 1, 2, 3, 4].map((v) => trees.filter((t) => t.variant === v));
    const parts: [THREE.BufferGeometry, THREE.Material, typeof trees, (i: number) => THREE.Color | null][] = [
      [geos.trunk, mats.trunk, [...byVariant[0], ...byVariant[1], ...byVariant[3]], () => null],
      [geos.birchTrunk, mats.birch, byVariant[2], () => null],
      [geos.crownA, mats.leaf, byVariant[0], (i) => leafColor(byVariant[0][i], 0)],
      [geos.crownB, mats.leaf, byVariant[0], (i) => leafColor(byVariant[0][i], 0.06)],
      [geos.cone1, mats.needle, byVariant[1], (i) => pineColor(byVariant[1][i], 0)],
      [geos.cone2, mats.needle, byVariant[1], (i) => pineColor(byVariant[1][i], 0.04)],
      [geos.cone3, mats.needle, byVariant[1], (i) => pineColor(byVariant[1][i], 0.08)],
      [geos.birchCrown, mats.leaf, byVariant[2], (i) => new THREE.Color().setHSL(0.22, 0.55, 0.42 + hash2(i, 2, 9) * 0.06)],
      // Apfelbäume: runde, saftig grüne Krone mit roten Äpfeln darin
      [geos.appleCrown, mats.leaf, byVariant[3], () => new THREE.Color().setHSL(0.27, 0.58, 0.38)],
      [geos.apples, mats.apple, byVariant[3], () => null],
      [geos.oakTrunk, mats.oak, byVariant[4], () => null],
      [geos.oakCrownA, mats.leaf, byVariant[4], (i) => oakColor(byVariant[4][i], 0)],
      [geos.oakCrownB, mats.leaf, byVariant[4], (i) => oakColor(byVariant[4][i], 0.04)],
      [geos.oakCrownC, mats.leaf, byVariant[4], (i) => oakColor(byVariant[4][i], -0.03)],
    ];
    // Pilzwelt: Riesenpilze statt Bäumen
    const flat = new Set<THREE.BufferGeometry>();
    for (const v of [5, 6, 7]) {
      const list = trees.filter((t) => t.variant === v);
      if (list.length) for (const [geo, mat, color] of giantMushroom(v)) {
        parts.push([geo, mat, list, (i) => color(list[i])]);
        // Tupfen und Lamellen werfen keinen eigenen Schatten, der Hut deckt sie ab
        if (geo.userData.noShadow) flat.add(geo);
      }
    }
    // Wüste: Palmen, Kakteen, Schirmakazien, tote Bäume
    for (const v of [8, 9, 10, 11]) {
      const list = trees.filter((t) => t.variant === v);
      if (list.length) for (const [geo, mat] of desertTree(v)) parts.push([geo, mat, list, (i) => sunTint(list[i])]);
    }
    for (const v of [12, 13]) {
      const list = trees.filter((t) => t.variant === v);
      if (list.length) for (const [geo, mat] of moorTree(v)) parts.push([geo, mat, list, (i) => sunTint(list[i])]);
    }
    const pines = trees.filter((t) => t.variant === 14);
    if (pines.length) for (const [geo, mat] of canyonTree()) parts.push([geo, mat, pines, (i) => sunTint(pines[i])]);
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (const [geo, mat, list, color] of parts) {
      if (!list.length) continue;
      const meshes = chunkedInstances(list, geo, mat, (t, i, mm) => {
        const s = t.scale;
        q.setFromAxisAngle(up, t.rot);
        mm.compose(new THREE.Vector3(t.x, this.groundY(t.x, t.y) - 0.05, t.y), q, new THREE.Vector3(s, s * (0.9 + (t.scale - 0.8) * 0.3), s));
        return color(i);
      }, { castShadow: !flat.has(geo) });
      this.group.add(...meshes);
    }
  }

  // ---------------------------------------------------------------- Dekoration

  private buildDecorations(): void {
    const tx = textures();
    const stoneGeo = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
      const n = g.index ? g.toNonIndexed() : g;
      boxUV(n, 0.9);
      return n;
    };
    const rockMat = (): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ flatShading: true, color: 0xffffff, map: tx.rock });
    const barkMat = (color: number): THREE.MeshLambertMaterial => {
      const t = tx.bark.clone();
      t.repeat.set(2, 1);
      t.needsUpdate = true;
      return new THREE.MeshLambertMaterial({ color: new THREE.Color(color).multiplyScalar(1.15), map: t });
    };
    const bushGeo = (): THREE.BufferGeometry => {
      const g = new THREE.IcosahedronGeometry(0.42, 2).scale(1, 0.75, 1).translate(0, 0.28, 0);
      const p = g.getAttribute('position') as THREE.BufferAttribute;
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 1.6 + p.getZ(i) * 1.0, p.getZ(i) * 1.4 - p.getY(i) * 1.2);
      return g;
    };
    const kinds: Record<string, { geo: THREE.BufferGeometry; mat: THREE.Material; color?: (i: number) => THREE.Color }[]> = {
      rock: [
        {
          geo: stoneGeo(lumpyStone(0.35, 1, 1, 0.7, 1).translate(0, 0.15, 0)),
          mat: rockMat(),
          color: (i) => new THREE.Color().setHSL(0.1, 0.06, 0.6 + hash2(i, 1, 2) * 0.1),
        },
      ],
      bush: [
        {
          geo: bushGeo(),
          mat: new THREE.MeshLambertMaterial({ color: 0xffffff, map: tx.leaves }),
          color: (i) => new THREE.Color().setHSL(0.27 + hash2(i, 3, 2) * 0.04, 0.45, 0.42 + hash2(i, 4, 2) * 0.08),
        },
      ],
      mushroom: [
        { geo: new THREE.CylinderGeometry(0.04, 0.05, 0.18, 6).translate(0, 0.09, 0), mat: new THREE.MeshLambertMaterial({ color: 0xf0e6d2 }) },
        {
          geo: new THREE.SphereGeometry(0.12, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.17, 0),
          mat: new THREE.MeshLambertMaterial({ color: 0xffffff }),
          color: (i) => new THREE.Color(hash2(i, 5, 2) > 0.5 ? 0xc0483a : 0xc98a4a),
        },
      ],
      stump: [
        { geo: new THREE.CylinderGeometry(0.22, 0.28, 0.32, 10, 1, true).translate(0, 0.16, 0), mat: barkMat(0x7a5636) },
        { geo: new THREE.CircleGeometry(0.22, 10).rotateX(-Math.PI / 2).translate(0, 0.32, 0), mat: new THREE.MeshLambertMaterial({ color: 0xd6b27a }) },
      ],
      log: [
        {
          geo: new THREE.CylinderGeometry(0.17, 0.17, 1.4, 10).rotateZ(Math.PI / 2).translate(0, 0.17, 0),
          mat: barkMat(0x6e4c30),
        },
      ],
      // Felsbrocken im Gebirge: groß, kantig, halb im Boden
      boulder: [
        {
          geo: stoneGeo(lumpyStone(0.62, 2, 1.15, 0.8, 1).translate(0, 0.28, 0)),
          mat: rockMat(),
          color: (i) => new THREE.Color().setHSL(0.09, 0.05, 0.58 + hash2(i, 6, 2) * 0.1),
        },
        {
          geo: stoneGeo(lumpyStone(0.34, 3).translate(0.42, 0.14, 0.22)),
          mat: rockMat(),
          color: (i) => new THREE.Color().setHSL(0.09, 0.05, 0.53 + hash2(i, 7, 2) * 0.1),
        },
      ],
      // Farn: ein Büschel flacher Wedel
      fern: [
        {
          geo: fernGeometry(),
          mat: new THREE.MeshLambertMaterial({ flatShading: true, color: 0xffffff, side: THREE.DoubleSide }),
          color: (i) => new THREE.Color().setHSL(0.25 + hash2(i, 8, 2) * 0.04, 0.5, 0.3 + hash2(i, 9, 2) * 0.06),
        },
      ],
      // Laubhaufen: flacher Hügel aus Herbstlaub
      leafpile: [
        {
          geo: new THREE.SphereGeometry(0.42, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.2, 0.38, 1),
          mat: new THREE.MeshLambertMaterial({ flatShading: true, color: 0xffffff }),
          color: (i) => new THREE.Color().setHSL(0.07 + hash2(i, 10, 2) * 0.04, 0.55, 0.38 + hash2(i, 11, 2) * 0.08),
        },
      ],
      // Steinmann: aufgeschichtete Steine, die den Weg im Gebirge zeigen
      cairn: [
        {
          geo: mergeGeometries([0.3, 0.24, 0.18, 0.12].map((r, k) => new THREE.DodecahedronGeometry(r, 0).scale(1, 0.55, 1).rotateY(k * 0.9).translate(0, 0.12 + k * 0.24 - k * k * 0.02, 0)))!,
          mat: new THREE.MeshLambertMaterial({ flatShading: true, color: 0xffffff }),
          color: (i) => new THREE.Color().setHSL(0.1, 0.05, 0.55 + hash2(i, 12, 2) * 0.08),
        },
      ],
      // Adlernest: ein Kranz aus Zweigen auf einem Felsen
      nest: [
        {
          geo: new THREE.DodecahedronGeometry(0.55, 0).scale(1.1, 0.9, 1).translate(0, 0.3, 0),
          mat: new THREE.MeshLambertMaterial({ flatShading: true, color: 0x8a8378 }),
        },
        {
          geo: new THREE.TorusGeometry(0.32, 0.12, 5, 10).rotateX(Math.PI / 2).translate(0, 0.78, 0),
          mat: new THREE.MeshLambertMaterial({ flatShading: true, color: 0x7b5a36 }),
        },
        {
          geo: mergeGeometries([0, 1, 2].map((k) => new THREE.SphereGeometry(0.075, 6, 4).scale(1, 1.25, 1).translate(Math.cos(k * 2.1) * 0.09, 0.78, Math.sin(k * 2.1) * 0.09)))!,
          mat: new THREE.MeshLambertMaterial({ color: 0xefe6d4 }),
        },
      ],
      // Poller am Kai: schwarzer Eisenpilz
      bollard: [
        {
          geo: mergeGeometries([new THREE.CylinderGeometry(0.13, 0.16, 0.5, 8).translate(0, 0.25, 0), new THREE.CylinderGeometry(0.22, 0.15, 0.12, 8).translate(0, 0.55, 0)])!,
          mat: new THREE.MeshLambertMaterial({ flatShading: true, color: 0x3a3836 }),
        },
      ],
      // Heidekraut: niedrige violette Polster
      heather: [
        {
          geo: mergeGeometries([[0, 0, 0.13], [0.13, 0.05, 0.1], [-0.1, -0.06, 0.1], [0.02, 0.12, 0.09]].map(([x, z, r]) => new THREE.IcosahedronGeometry(r, 0).scale(1, 0.75, 1).translate(x, r * 0.55, z)))!,
          mat: new THREE.MeshLambertMaterial({ flatShading: true, color: 0xffffff }),
          color: (i) => new THREE.Color().setHSL(0.82 + hash2(i, 13, 2) * 0.05, 0.28, 0.36 + hash2(i, 14, 2) * 0.06),
        },
      ],
    };
    if (this.map.decorations.some((d) => d.kind === 'glowshroom')) kinds.glowshroom = glowshroomParts();
    if (this.map.mood === 'wueste') Object.assign(kinds, desertDecor());
    if (this.map.mood === 'moor') Object.assign(kinds, moorDecor());
    if (this.map.mood === 'schlucht') Object.assign(kinds, canyonDecor());
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (const [kind, parts] of Object.entries(kinds)) {
      const list = this.map.decorations.filter((d) => d.kind === kind);
      if (!list.length) continue;
      for (const part of parts) {
        const meshes = chunkedInstances(list, part.geo, part.mat, (d, i, mm) => {
          q.setFromAxisAngle(up, d.rot);
          mm.compose(new THREE.Vector3(d.x, this.groundY(d.x, d.y) - 0.02, d.y), q, new THREE.Vector3(d.scale, d.scale, d.scale));
          return part.color ? part.color(i) : null;
        }, { castShadow: kind !== 'mushroom' && kind !== 'glowshroom' });
        this.group.add(...meshes);
      }
    }
  }

  // ---------------------------------------------------------------- Wasser

  private buildWater(): THREE.Mesh | null {
    const { width: w, height: h, ground } = this.map;
    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (ground[y * w + x] !== Ground.Water) continue;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
    if (maxX < minX) return null;
    const pad = 2;
    const geo = new THREE.PlaneGeometry(maxX - minX + 1 + pad * 2, maxY - minY + 1 + pad * 2);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: this.map.sewer ? 0x4f6648 : this.map.nest ? 0xe09a28 : this.map.mood === 'wueste' ? 0x3fa8b4 : this.map.mood === 'pilz' ? 0x4f8fd8 : this.map.mood === 'moor' ? 0x1e2c2a : 0x5a9bb8, transparent: true, opacity: this.map.mood === 'moor' ? 0.88 : 0.72, roughness: 0.15, metalness: 0.1 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((minX + maxX + 1) / 2, this.map.waterLevel, (minY + maxY + 1) / 2);
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // Seerosenblätter
    const pads = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.22, 8, 0.3, Math.PI * 1.8).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: 0x5f9a4c, side: THREE.DoubleSide }),
      14,
    );
    const m = new THREE.Matrix4();
    let n = 0;
    // Seerosen nur im Weiher, nicht im Bach
    for (let y = minY; y <= maxY && n < 14 && this.map.id !== 'perseia' && !this.map.sewer && !this.map.nest && this.map.mood !== 'wueste'; y++) {
      for (let x = minX; x <= maxX && n < 14; x++) {
        if (ground[y * w + x] !== Ground.Water || hash2(x, y, 77) < 0.75) continue;
        m.makeRotationY(hash2(x, y, 78) * 6.28);
        m.setPosition(x + 0.5, this.map.waterLevel + 0.02, y + 0.5);
        pads.setMatrixAt(n++, m);
      }
    }
    pads.count = n;
    this.group.add(pads);
    return mesh;
  }

  // ---------------------------------------------------------------- Lichtpunkte

  private buildMotes(): THREE.Points {
    const count = 70;
    const base = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      base[i * 3] = (hash2(i, 1, 5) - 0.5) * 34;
      base[i * 3 + 1] = 0.4 + hash2(i, 2, 5) * 3.2;
      base[i * 3 + 2] = (hash2(i, 3, 5) - 0.5) * 34;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3));
    const dot = document.createElement('canvas');
    dot.width = dot.height = 16;
    const g = dot.getContext('2d')!;
    const grad = g.createRadialGradient(8, 8, 0, 8, 8, 8);
    grad.addColorStop(0, 'rgba(255,250,220,1)');
    grad.addColorStop(1, 'rgba(255,250,220,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 16, 16);
    const mat = new THREE.PointsMaterial({
      size: 0.16,
      map: new THREE.CanvasTexture(dot),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.6,
    });
    const pts = new THREE.Points(geo, mat);
    pts.userData.base = base;
    return pts;
  }
}

/** Farnbüschel: sechs schmale, nach außen gebogene Wedel */
function fernGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) {
    const g = new THREE.PlaneGeometry(0.16, 0.62, 1, 3).translate(0, 0.31, 0);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      // spitz zulaufend und nach außen gebogen
      p.setX(i, p.getX(i) * (1 - y / 0.7));
      p.setZ(i, (y / 0.62) ** 2 * 0.32);
    }
    g.rotateX(-0.35).rotateY((k / 6) * Math.PI * 2);
    parts.push(g);
  }
  const m = mergeGeometries(parts)!;
  m.computeVertexNormals();
  return m;
}

/** Birkenrinde: weiß mit schwarzen Querstrichen */
function birchTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f2eee6';
  g.fillRect(0, 0, 32, 64);
  for (let k = 0; k < 22; k++) {
    g.fillStyle = k % 3 ? '#3a3530' : '#8a847a';
    g.fillRect(Math.floor(hash2(k, 1, 91) * 28), Math.floor(hash2(k, 2, 91) * 62), 2 + Math.floor(hash2(k, 3, 91) * 6), 1 + (k % 2));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function leafColor(t: { x: number; y: number }, shift: number): THREE.Color {
  const h = 0.26 + (hash2(Math.floor(t.x * 3), Math.floor(t.y * 3), 1) - 0.5) * 0.06;
  return new THREE.Color().setHSL(h, 0.55, 0.3 + shift + hash2(Math.floor(t.x * 3), Math.floor(t.y * 3), 2) * 0.06);
}

/** Knorreichen: sattes Olivgrün, einzelne schon goldgelb oder rostrot */
function oakColor(t: { x: number; y: number }, shift: number): THREE.Color {
  const k = hash2(Math.floor(t.x * 3), Math.floor(t.y * 3), 4);
  if (k > 0.9) return new THREE.Color().setHSL(0.085, 0.72, 0.3 + shift * 0.5); // rostrot
  if (k > 0.8) return new THREE.Color().setHSL(0.12, 0.7, 0.32 + shift * 0.5); // goldgelb
  const h = 0.21 + (hash2(Math.floor(t.x * 3), Math.floor(t.y * 3), 5) - 0.5) * 0.05;
  return new THREE.Color().setHSL(h, 0.48, 0.28 + shift + hash2(Math.floor(t.x * 3), Math.floor(t.y * 3), 6) * 0.05);
}

function pineColor(t: { x: number; y: number }, shift: number): THREE.Color {
  return new THREE.Color().setHSL(0.38, 0.42, 0.22 + shift + hash2(Math.floor(t.x * 3), Math.floor(t.y * 3), 3) * 0.05);
}
