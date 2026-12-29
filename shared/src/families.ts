// Gegnerfamilien und ihre Rassen. Jede Art gehört zu genau einer Familie, jede Familie zu genau
// einer Rasse; Kerne (und später Fertigkeiten) wirken gegen eine Familie oder gleich eine ganze Rasse.

/** Rasse: die grobe Einteilung aller Gegner */
export type Race = 'insekten' | 'tiere' | 'pflanzen' | 'formlose' | 'untote';
export const RACE_LABEL: Record<Race, string> = { insekten: 'Insekten', tiere: 'Tiere', pflanzen: 'Pflanzen und Pilze', formlose: 'Formlose', untote: 'Untote' };

/** Familie: nah verwandte Arten, die einander oft auch helfen */
export type Family = 'glibber' | 'raupen' | 'kaefer' | 'pilze' | 'holz' | 'ratten' | 'fledermaeuse' | 'adler' | 'woelfe' | 'ameisen' | 'kroeten' | 'irrlichter' | 'echsen' | 'gerippe' | 'harpyien';
export const FAMILY_LABEL: Record<Family, string> = { glibber: 'Glibber', raupen: 'Raupen und Falter', kaefer: 'Käfer', pilze: 'Pilzwesen', holz: 'Holzwesen', ratten: 'Ratten', fledermaeuse: 'Fledermäuse', adler: 'Adler', woelfe: 'Wüstenwölfe', ameisen: 'Ameisen', kroeten: 'Kröten', irrlichter: 'Irrlichter', echsen: 'Echsen', gerippe: 'Gerippe', harpyien: 'Harpyien' };
/** Für „Schaden von …“ */
export const FAMILY_DATIVE: Record<Family, string> = { glibber: 'Glibbern', raupen: 'Raupen und Faltern', kaefer: 'Käfern', pilze: 'Pilzwesen', holz: 'Holzwesen', ratten: 'Ratten', fledermaeuse: 'Fledermäusen', adler: 'Adlern', woelfe: 'Wüstenwölfen', ameisen: 'Ameisen', kroeten: 'Kröten', irrlichter: 'Irrlichtern', echsen: 'Echsen', gerippe: 'Gerippen', harpyien: 'Harpyien' };
export const FAMILY_OF: Record<string, Family> = {
  glibber: 'glibber', moosglibber: 'glibber', bachglibber: 'glibber', urglibber: 'glibber',
  stachelraupe: 'raupen', distelraupe: 'raupen', rostraupe: 'raupen', seidenkokon: 'raupen', daemmerfalter: 'raupen',
  borstenmutter: 'raupen', riesenkokon: 'raupen', daemmerkoenigin: 'raupen',
  kullerkaefer: 'kaefer', mooswaelzer: 'kaefer', dornwaelzer: 'kaefer', alterwaelzer: 'kaefer', alterwaelzer_wild: 'kaefer',
  kugelkaefer: 'kaefer', panzerkugler: 'kaefer', steinkugler: 'kaefer', kugelkoenig: 'kaefer',
  sporling: 'pilze', hutling: 'pilze', giftling: 'pilze', leuchtling: 'pilze', morchling: 'pilze', myzelkoenig: 'pilze',
  zweigling: 'holz', eichling: 'holz', rindenwicht: 'holz', moosknorz: 'holz', altknorr: 'holz',
  kanalratte: 'ratten', rattenlaeufer: 'ratten', pestratte: 'ratten', rattenkoenig: 'ratten',
  flederling: 'fledermaeuse', kreischer: 'fledermaeuse', saugflatterer: 'fledermaeuse', nachtschwinge: 'fledermaeuse',
  schlammwaelzer: 'kaefer', rohrkugler: 'kaefer',
  jungadler: 'adler', felsadler: 'adler', seeadler: 'adler', sturmkoenig: 'adler',
  duenenschakal: 'woelfe', wuestenwolf: 'woelfe', glutwolf: 'woelfe', fahlmaehne: 'woelfe',
  sandameise: 'ameisen', feuerameise: 'ameisen', saeureameise: 'ameisen', brutpflegerin: 'ameisen', soldatenameise: 'ameisen', schwarmameise: 'ameisen', ameisenkoenigin: 'ameisen',
  moorkroete: 'kroeten', feuerunke: 'kroeten', schlammschlucker: 'kroeten',
  irrlicht: 'irrlichter', moorlaterne: 'irrlichter',
  geroellechse: 'echsen', kluftwaran: 'echsen', klapperbein: 'gerippe', knochenschuetze: 'gerippe', schluchtharpyie: 'harpyien',
};

/** Rasse jeder Familie. Neue Familien verlangt der Typ hier von selbst. */
export const RACE_OF_FAMILY: Record<Family, Race> = {
  raupen: 'insekten', kaefer: 'insekten', ameisen: 'insekten',
  ratten: 'tiere', fledermaeuse: 'tiere', adler: 'tiere', woelfe: 'tiere', kroeten: 'tiere', echsen: 'tiere', harpyien: 'tiere',
  pilze: 'pflanzen', holz: 'pflanzen',
  glibber: 'formlose', irrlichter: 'formlose',
  gerippe: 'untote',
};

/** Rasse einer Gegnerart */
export function raceOf(monsterId: string): Race | undefined {
  const f = FAMILY_OF[monsterId];
  return f && RACE_OF_FAMILY[f];
}
