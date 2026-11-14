// Deterministischer Zufallsgenerator (sfc32) mit serialisierbarem Zustand.
// Sämtlicher Zufall in der Simulation läuft hierüber, damit Läufe reproduzierbar sind.

export type RngState = [number, number, number, number];

export class Rng {
  private a: number;
  private b: number;
  private c: number;
  private d: number;

  constructor(seed: number | RngState) {
    if (Array.isArray(seed)) {
      [this.a, this.b, this.c, this.d] = seed;
      return;
    }
    // Seed über splitmix32 auf vier Zustandswörter verteilen.
    let s = seed >>> 0;
    const next = (): number => {
      s = (s + 0x9e3779b9) >>> 0;
      let z = s;
      z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
      z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
      return (z ^ (z >>> 16)) >>> 0;
    };
    this.a = next();
    this.b = next();
    this.c = next();
    this.d = next();
    for (let i = 0; i < 12; i++) this.nextUint();
  }

  nextUint(): number {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return t >>> 0;
  }

  /** Gleichverteilt in [0, 1) */
  next(): number {
    return this.nextUint() / 4294967296;
  }

  /** Ganzzahl in [min, max] (beide inklusive) */
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)];
  }

  /** Näherungsweise normalverteilt (Summe von drei Gleichverteilungen), Mittel 0, Streuung ~1 */
  gauss(): number {
    return (this.next() + this.next() + this.next() - 1.5) * 2;
  }

  getState(): RngState {
    return [this.a, this.b, this.c, this.d];
  }
}
