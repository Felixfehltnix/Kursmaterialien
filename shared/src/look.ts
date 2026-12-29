// Aussehen einer Spielfigur: bei der Erstellung gewählt, Ausrüstung sichtbar an der Figur.
// Die Kleidung selbst hängt an der Klasse und steht deshalb nicht hier.

export const SEXES = ['m', 'f'] as const;
export const BUILDS = ['slim', 'strong'] as const;
export const HAIR_STYLES = ['spiky', 'short', 'parted', 'tail', 'bun', 'twin', 'long', 'mane'] as const;
export const WEAPON_KINDS = ['none', 'dagger', 'sword', 'greatsword', 'club', 'bigclub', 'mace', 'axe', 'staff', 'knorrstab', 'zahndolch', 'fahlzahn', 'zepter', 'schilfstab', 'zackenklinge', 'sturmklinge', 'windstab', 'bow'] as const;
export const SHIELD_KINDS = ['none', 'round', 'chitin', 'dorn', 'hut', 'rinde', 'rohr'] as const;
export const HEAD_TOP = ['none', 'band', 'cap', 'hat', 'ribbon', 'borstenkrone', 'kokonkappe', 'fuehlerreif', 'asselhelm', 'waelzerhelm', 'schalenhelm', 'pilzhut', 'giftlingskappe', 'myzelkrone', 'zweigkranz', 'eichelhut', 'knorrkrone', 'lauscher', 'flederhaube', 'kopflaterne', 'mooskrone', 'raeuberband', 'schlapphut', 'federkrone'] as const;
export const HEAD_MID = ['none', 'glasses', 'patch', 'elf'] as const;
export const HEAD_LOW = ['none', 'pipe', 'scarf', 'straw', 'pestmaske'] as const;
/** Gewand der Klasse: kommt vom Job, nicht von der Ausrüstung. */
export const OUTFITS = ['novice', 'schwert', 'heiler', 'magier', 'erzmagier'] as const;

export type Sex = (typeof SEXES)[number];
export type Build = (typeof BUILDS)[number];
export type HairStyle = (typeof HAIR_STYLES)[number];
export type WeaponKind = (typeof WEAPON_KINDS)[number];
export type ShieldKind = (typeof SHIELD_KINDS)[number];
export type HeadTop = (typeof HEAD_TOP)[number];
export type HeadMid = (typeof HEAD_MID)[number];
export type HeadLow = (typeof HEAD_LOW)[number];
export type Outfit = (typeof OUTFITS)[number];

export interface Look {
  sex: Sex;
  build: Build;
  hair: HairStyle;
  /** Haarfarbe als Farbton 0–359 */
  hue: number;
  weapon: WeaponKind;
  shield: ShieldKind;
  top: HeadTop;
  mid: HeadMid;
  low: HeadLow;
  /** Nur für Händler und andere Figuren der Welt: Schürze über der Kleidung */
  apron?: boolean;
  /** Klassengewand, vom Server aus dem Job gesetzt; fehlt es, trägt die Figur das Novice-Gewand */
  outfit?: Outfit;
}

/** Waffen, die beide Hände brauchen: dann gibt es keinen Schild. */
export const TWO_HANDED: ReadonlySet<WeaponKind> = new Set<WeaponKind>(['greatsword', 'sturmklinge', 'bigclub', 'bow']);

export const LABELS = {
  sex: { m: 'Männlich', f: 'Weiblich' },
  build: { slim: 'Schlank', strong: 'Kräftig' },
  hair: { spiky: 'Strubbel', short: 'Kurz', parted: 'Seitenscheitel', tail: 'Zopf', bun: 'Dutt', twin: 'Zwei Zöpfe', long: 'Lang', mane: 'Mähne' },
  weapon: {
    none: 'Ohne', dagger: 'Dolch', sword: 'Einhandschwert', greatsword: 'Zweihandschwert', club: 'Knüppel',
    bigclub: 'Zweihandknüppel', mace: 'Streitkolben', axe: 'Axt', staff: 'Stab', knorrstab: 'Altknorrstab', zahndolch: 'Rattenzahndolch', fahlzahn: 'Fahlzahn', zepter: 'Bernsteinzepter', schilfstab: 'Schilfstab', zackenklinge: 'Zackenklinge', sturmklinge: 'Sturmklinge', windstab: 'Windstab', bow: 'Bogen',
  },
  shield: { none: 'Ohne', round: 'Holzschild' },
  top: { none: 'Ohne', band: 'Stirnband', cap: 'Kappe', hat: 'Wanderhut', ribbon: 'Schleife', borstenkrone: 'Borstenkrone', kokonkappe: 'Kokonhülle' },
  mid: { none: 'Ohne', glasses: 'Brille', patch: 'Augenklappe', elf: 'Spitzohren' },
  low: { none: 'Ohne', pipe: 'Pfeife', scarf: 'Halstuch', straw: 'Grashalm' },
} as const;

export function defaultLook(sex: Sex = 'm'): Look {
  return { sex, build: 'slim', hair: sex === 'f' ? 'long' : 'spiky', hue: 28, weapon: 'club', shield: 'none', top: 'none', mid: 'none', low: 'none' };
}

const pick = <T extends string>(list: readonly T[], v: unknown, fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);

/** Prüft ein Aussehen aus einer Nachricht und ersetzt Ungültiges durch Standardwerte. */
export function sanitizeLook(raw: unknown): Look {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const sex = pick(SEXES, r.sex, 'm');
  const d = defaultLook(sex);
  const hue = typeof r.hue === 'number' && Number.isFinite(r.hue) ? ((Math.round(r.hue) % 360) + 360) % 360 : d.hue;
  const weapon = pick(WEAPON_KINDS, r.weapon, d.weapon);
  return {
    sex,
    build: pick(BUILDS, r.build, d.build),
    hair: pick(HAIR_STYLES, r.hair, d.hair),
    hue,
    weapon,
    shield: TWO_HANDED.has(weapon) ? 'none' : pick(SHIELD_KINDS, r.shield, 'none'),
    top: pick(HEAD_TOP, r.top, 'none'),
    mid: pick(HEAD_MID, r.mid, 'none'),
    low: pick(HEAD_LOW, r.low, 'none'),
    ...(r.outfit && r.outfit !== 'novice' ? { outfit: pick(OUTFITS, r.outfit, 'novice') } : {}),
  };
}

/** Name prüfen: 2–16 Zeichen aus Buchstaben, Ziffern, Leerzeichen, Bindestrich und Unterstrich. */
export function sanitizeName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 16) return null;
  return /^[\p{L}\p{N} _-]+$/u.test(name) ? name : null;
}
