// Das Meer: eine große Fläche mit eigenem Shader-Zusatz.
// - Farbe nach Abstand zur Küste: türkis im Flachen, tiefblau draußen
// - Schaum an allen Küsten und um Felsen im Wasser, leicht ausgefranst und atmend
// - Wellenlinien, die auf die Küste zulaufen und dort verebben
// - helle Kräuselungen und Glanzstreifen, die langsam über das Wasser ziehen
// - sanftes Auf und Ab der Oberfläche (draußen mehr als an der Küste)
// Der Küstenabstand wird einmal pro Karte auf der CPU berechnet und als Textur übergeben.

import * as THREE from 'three';
import type { MapData } from '../../shared/src/index.js';

/** Auflösung des Küstenfeldes: Texel je Feld */
const RES = 3;
/** Ab diesem Abstand (Felder) gilt das Wasser als tief */
const MAX_DIST = 8;

export interface Sea {
  mesh: THREE.Mesh;
  update(time: number): void;
}

/**
 * Abstandsfeld zur nächsten Küste (Land oder Fels), 0–1 entspricht 0–MAX_DIST Feldern.
 * margin: wie viele Felder rund um die Karte mit abgedeckt werden (dort ist offenes Meer).
 */
function shoreField(map: MapData, level: number, margin: number): THREE.DataTexture {
  const W = (map.width + margin * 2) * RES, H = (map.height + margin * 2) * RES;
  const land = new Uint8Array(W * H);
  const hw = map.width + 1;
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const x = px / RES - margin, y = py / RES - margin;
      if (x < 0 || y < 0 || x >= map.width || y >= map.height) continue;
      // bilinear zwischen den Eckhöhen
      const x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0;
      const h = (xx: number, yy: number): number => map.heights[yy * hw + xx];
      const top = h(x0, y0) * (1 - tx) + h(x0 + 1, y0) * tx, bot = h(x0, y0 + 1) * (1 - tx) + h(x0 + 1, y0 + 1) * tx;
      if (top * (1 - ty) + bot * ty > level - 0.08) land[py * W + px] = 1;
    }
  }
  // Felsen im Wasser zählen als Land
  for (const s of map.structures) {
    if (s.kind !== 'searock') continue;
    const r = (s.w / 2) * 1.05;
    for (let py = Math.floor((s.y - r + margin) * RES); py <= (s.y + r + margin) * RES; py++) {
      for (let px = Math.floor((s.x - r + margin) * RES); px <= (s.x + r + margin) * RES; px++) {
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        if (Math.hypot(px / RES - margin - s.x, py / RES - margin - s.y) <= r) land[py * W + px] = 1;
      }
    }
  }
  // Abstand per Zwei-Durchgang-Chamfer (gut genug für weiche Verläufe)
  const INF = 1e9, d = new Float32Array(W * H);
  for (let i = 0; i < d.length; i++) d[i] = land[i] ? 0 : INF;
  const a = 1, b = Math.SQRT2;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + a);
      if (y > 0) {
        v = Math.min(v, d[i - W] + a);
        if (x > 0) v = Math.min(v, d[i - W - 1] + b);
        if (x < W - 1) v = Math.min(v, d[i - W + 1] + b);
      }
      d[i] = v;
    }
  }
  for (let y = H - 1; y >= 0; y--) {
    for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x;
      let v = d[i];
      if (x < W - 1) v = Math.min(v, d[i + 1] + a);
      if (y < H - 1) {
        v = Math.min(v, d[i + W] + a);
        if (x < W - 1) v = Math.min(v, d[i + W + 1] + b);
        if (x > 0) v = Math.min(v, d[i + W - 1] + b);
      }
      d[i] = v;
    }
  }
  const data = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const v = Math.min(255, Math.round((d[i] / RES / MAX_DIST) * 255));
    data[i * 4] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

export function buildSea(map: MapData, level: number, out: number): Sea {
  const margin = 12;
  const field = shoreField(map, level, margin);
  const size = { w: map.width + out * 6, h: map.height + out * 6 };
  // feiner unterteilt, damit die Oberfläche sanft wogen kann
  const geo = new THREE.PlaneGeometry(size.w, size.h, Math.round(size.w / 1.5), Math.round(size.h / 1.5));
  geo.rotateX(-Math.PI / 2);
  geo.translate(map.width / 2, 0, map.height / 2);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, roughness: 0.35, metalness: 0.05 });
  const uniforms = {
    uTime: { value: 0 },
    uShore: { value: field },
    // Feldkoordinaten → Texturkoordinaten des Küstenfelds
    uFieldOrigin: { value: new THREE.Vector2(-margin, -margin) },
    uFieldSize: { value: new THREE.Vector2(map.width + margin * 2, map.height + margin * 2) },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime; uniform sampler2D uShore; uniform vec2 uFieldOrigin; uniform vec2 uFieldSize;
        varying vec2 vWorld; varying float vShore;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vec2 fuv = (wp.xz - uFieldOrigin) / uFieldSize;
        float sh = (fuv.x < 0.0 || fuv.y < 0.0 || fuv.x > 1.0 || fuv.y > 1.0) ? 1.0 : texture2D(uShore, fuv).r;
        vShore = sh;
        vWorld = wp.xz;
        // Dünung: zwei schräge Wellenzüge, an der Küste flacher
        float t = uTime * 0.001;
        float sw = sin(wp.x * 0.35 + wp.z * 0.2 + t * 1.3) * 0.6 + sin(wp.x * -0.18 + wp.z * 0.42 + t * 0.9) * 0.4;
        transformed.y += sw * 0.06 * smoothstep(0.05, 0.5, sh);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime; varying vec2 vWorld; varying float vShore;
        float sHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float sNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(sHash(i), sHash(i + vec2(1, 0)), f.x), mix(sHash(i + vec2(0, 1)), sHash(i + vec2(1, 1)), f.x), f.y);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float t = uTime * 0.001;
          float d = vShore * ${MAX_DIST.toFixed(1)}; // Abstand zur Küste in Feldern
          float n = sNoise(vWorld * 0.9 + vec2(t * 0.15, t * 0.1));
          float n2 = sNoise(vWorld * 2.3 - vec2(t * 0.22, -t * 0.12));
          // Grundfarbe: Flachwasser türkis, dann blau, draußen tief
          vec3 shallow = vec3(0.36, 0.74, 0.74), mid = vec3(0.20, 0.52, 0.66), deep = vec3(0.10, 0.30, 0.50);
          vec3 col = mix(shallow, mid, smoothstep(0.2, 2.6, d + (n - 0.5) * 0.8));
          col = mix(col, deep, smoothstep(2.5, 7.5, d + (n - 0.5) * 1.5));
          // dunklere Wellentäler und helle Kämme der Dünung
          float swell = sin(vWorld.x * 0.35 + vWorld.y * 0.2 + t * 1.3) * 0.6 + sin(vWorld.x * -0.18 + vWorld.y * 0.42 + t * 0.9) * 0.4;
          col *= 0.94 + swell * 0.06;
          // großflächige, weiche Helligkeitswolken (Wind auf dem Wasser)
          float cloud = sNoise(vWorld * 0.18 + vec2(t * 0.05, -t * 0.03));
          col *= 0.93 + cloud * 0.12;
          // Kräuselungen: wenige, feine helle Striche, schräg zum Wind gestreckt
          vec2 rp = vec2(vWorld.x * 1.6 + vWorld.y * 0.5, vWorld.y * 3.2 - vWorld.x * 0.4);
          float rn = sNoise(rp + vec2(t * 0.35, t * 0.6));
          float rip = smoothstep(0.80, 0.86, rn) * (1.0 - smoothstep(0.86, 0.93, rn));
          col += vec3(0.6, 0.8, 0.85) * rip * 0.07 * smoothstep(0.8, 2.5, d);
          // Glanzpunkte (Sonne): sehr wenige, kurz aufblitzend
          float glint = step(0.997, sNoise(vWorld * 5.0 + vec2(t * 0.8, t * 0.5)) * sNoise(vWorld * 1.3 - t * 0.2) * 1.4);
          col += vec3(1.0) * glint * 0.35 * smoothstep(1.5, 3.5, d);
          // Wellenlinien laufen auf die Küste zu und verebben
          float band = sin(d * 3.2 + t * 2.0 + (n - 0.5) * 2.5);
          float lines = smoothstep(0.86, 0.97, band) * (1.0 - smoothstep(0.6, 2.4, d)) * smoothstep(0.15, 0.45, d);
          // Schaumsaum direkt an der Küste: atmet und franst aus
          float edge = 0.32 + 0.12 * sin(t * 1.6 + n * 6.0) + (n2 - 0.5) * 0.25;
          float foam = 1.0 - smoothstep(edge - 0.08, edge + 0.08, d);
          foam = max(foam, lines * 0.85);
          // Schaum löchrig machen, damit er nicht wie ein Band aussieht
          foam *= smoothstep(0.25, 0.55, n2 + (1.0 - smoothstep(0.0, 0.25, d)) * 0.5);
          col = mix(col, vec3(0.95, 0.98, 0.98), clamp(foam, 0.0, 1.0));
          diffuseColor.rgb = col;
          diffuseColor.a = mix(0.78, 0.94, smoothstep(0.0, 3.0, d)) + foam * 0.1;
        }`,
      );
  };
  mat.customProgramCacheKey = () => 'sea-v3';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = level;
  mesh.receiveShadow = true;
  mesh.userData.sea = level;
  return {
    mesh,
    update(time) {
      uniforms.uTime.value = time;
    },
  };
}
