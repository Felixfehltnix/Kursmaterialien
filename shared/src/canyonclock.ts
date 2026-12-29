// Was in der Klapperschlucht nach der Uhr läuft: die Böen auf den Hängebrücken und die beiden Körbe
// am Seil. Server und Client rechnen beides aus derselben Serverzeit, es braucht dafür keine Nachrichten.

import { CANYON_BRIDGES, CANYON_CABLE } from './klapperschlucht.js';

/** Schlucht Ost (0) und West (1): eigener Takt, damit sie nicht zugleich pfeifen */
const GUSTS = [{ period: 17_000, offset: 4000 }, { period: 20_000, offset: 11_000 }];
/** So lange klappert es vorher, dann weht es so lange */
export const CANYON_WARN_MS = 1900;
export const CANYON_BLOW_MS = 2700;
/** Kurze Gnadenfrist, bis die Böe wirklich packt (Reaktionszeit und Netz) */
const GUST_GRACE_MS = 350;

const gustAt = (canyon: number, now: number): number => {
  const g = GUSTS[canyon];
  return (((now - g.offset) % g.period) + g.period) % g.period;
};
/** Für das Bild: wie stark es klappert und weht, je 0 bis 1 */
export function canyonGust(canyon: number, now: number): { warn: number; blow: number } {
  const t = gustAt(canyon, now), end = CANYON_WARN_MS + CANYON_BLOW_MS;
  const ramp = (a: number, b: number, soft: number): number => Math.max(0, Math.min(1, (t - a) / soft, (b - t) / soft));
  return { warn: ramp(0, end, 350), blow: ramp(CANYON_WARN_MS, end + 300, 300) };
}
/** Für die Regeln: Ruhe, Vorwarnung, oder die Böe packt zu */
export function gustPhase(canyon: number, now: number): 'calm' | 'warn' | 'blow' {
  const t = gustAt(canyon, now);
  return t < CANYON_WARN_MS + GUST_GRACE_MS ? 'warn' : t < CANYON_WARN_MS + CANYON_BLOW_MS ? 'blow' : 'calm';
}
/** Zu welcher Schlucht eine Stelle gehört (die Nordbrücke hängt über der westlichen) */
export const canyonOf = (x: number): 0 | 1 => (x > 36.99 ? 0 : 1);

/** Hängt die Zelle in der Luft? Die Enden der Brücken liegen auf dem Fels auf und zählen nicht. */
export function onCanyonBridge(x: number, y: number): boolean {
  return CANYON_BRIDGES.some(({ r, along }) => x >= r[0] + (along ? 1 : 0) && x <= r[2] - (along ? 1 : 0) && y >= r[1] + (along ? 0 : 1) && y <= r[3] - (along ? 0 : 1));
}

// ---------------------------------------------------------------- Seilkorb

/** Zwei Körbe pendeln gegenläufig: So steht immer an jeder Seite einer, oder er ist gleich da */
export const BASKET_RIDE_MS = 13_000;
export const BASKET_WAIT_MS = 5000;
const HALF = BASKET_RIDE_MS + BASKET_WAIT_MS;
/** Abstand jedes Seils von der Mitte */
export const BASKET_LANE = 0.92;

/** Wo Korb 0 oder 1 auf dem Seil ist: 0 = Station Ost, 1 = Station West */
export function basketPlace(basket: number, now: number): number {
  const t = ((now % (2 * HALF)) + 2 * HALF) % (2 * HALF), back = t >= HALF, q = Math.max(0, Math.min(1, ((t % HALF) - BASKET_WAIT_MS) / BASKET_RIDE_MS)), e = q * q * (3 - 2 * q);
  return (basket === 0) !== back ? e : 1 - e;
}
/** Steht an dieser Station (0 = Ost, 1 = West) gerade ein Korb? Dann welcher, und wann er drüben ist. */
export function basketAtStation(station: number, now: number): { basket: number; arrives: number } | null {
  const t = ((now % (2 * HALF)) + 2 * HALF) % (2 * HALF), leg = t % HALF;
  if (leg > BASKET_WAIT_MS - 400) return null;
  return { basket: (t >= HALF ? 1 : 0) === station ? 0 : 1, arrives: now - leg + HALF };
}
/** Seil: Anfang, Ende, Höhe an den Rollen und Durchhang */
export const CABLE_LINE = { x0: CANYON_CABLE[0][0] + 1.2, x1: CANYON_CABLE[1][0] - 1.2, y: CANYON_CABLE[0][1], h: 2.75, sag: 0.7 };
/** Mitte des Korbs (x, z) und Höhe des Seils darüber */
export function basketSpot(basket: number, now: number): { x: number; y: number; h: number } {
  const c = CABLE_LINE, u = 0.02 + basketPlace(basket, now) * 0.96;
  return { x: c.x0 + (c.x1 - c.x0) * u, y: c.y + (basket ? -1 : 1) * BASKET_LANE, h: c.h - c.sag * 4 * u * (1 - u) };
}
/** Hier steigt man aus: vor der Station Ost und West */
export const BASKET_STEPS: readonly (readonly [number, number])[] = [[59, 6], [11, 6]];
