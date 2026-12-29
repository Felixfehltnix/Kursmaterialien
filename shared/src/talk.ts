// Figuren der Welt, mit denen man spricht (keine Händler): Name und Aussehen. Was sie sagen,
// entscheidet der Server (server/src/dialogs.ts), je nach Fortschritt der Figur, die fragt.

import type { Look } from './look.js';

export interface Talker {
  name: string;
  /** Kurz, was die Figur ist (steht im Gesprächsfenster unter dem Namen) */
  role: string;
  look: Look;
}

const L = (l: Partial<Look> & Pick<Look, 'sex' | 'hair' | 'hue'>): Look => ({ build: 'slim', weapon: 'none', shield: 'none', top: 'none', mid: 'none', low: 'none', ...l });

export const TALKERS: Record<string, Talker> = {
  jorn: { name: 'Jorn', role: 'Holzfäller', look: L({ sex: 'm', build: 'strong', hair: 'mane', hue: 22, weapon: 'axe', top: 'cap' }) },
  greta: { name: 'Greta', role: 'Hüttenwirtin am Windkamm', look: L({ sex: 'f', build: 'strong', hair: 'bun', hue: 0, low: 'scarf', apron: true }) },
  ole: { name: 'Ole', role: 'Seilbahner am Möwenkap', look: L({ sex: 'm', hair: 'short', hue: 30, top: 'cap', low: 'pipe' }) },
  mira: { name: 'Mira', role: 'Seilbahnerin', look: L({ sex: 'f', hair: 'tail', hue: 200, top: 'cap' }) },
  hauke: { name: 'Hauke', role: 'Prüfer der Gilde', look: L({ sex: 'm', build: 'strong', hair: 'short', hue: 40, weapon: 'sword', shield: 'round', top: 'band', outfit: 'schwert' }) },
  varga: { name: 'Meisterin Varga', role: 'Gildenmeisterin der Klingen', look: L({ sex: 'f', build: 'strong', hair: 'long', hue: 0, weapon: 'greatsword', mid: 'patch', outfit: 'schwert' }) },
  wache: { name: 'Bennet', role: 'Wache der Gilde', look: L({ sex: 'm', build: 'strong', hair: 'spiky', hue: 15, weapon: 'sword', shield: 'round', outfit: 'schwert' }) },
  fiete: { name: 'Fiete', role: 'Hafenmeister', look: L({ sex: 'm', hair: 'parted', hue: 45, low: 'pipe', top: 'hat' }) },
  lene: { name: 'Lene', role: 'Fischhändlerin', look: L({ sex: 'f', hair: 'twin', hue: 25, top: 'ribbon', apron: true }) },
  tamme: { name: 'Tamme', role: 'Müller', look: L({ sex: 'm', build: 'strong', hair: 'parted', hue: 0, low: 'straw', apron: true }) },
  okke: { name: 'Okke', role: 'Fischer', look: L({ sex: 'm', hair: 'mane', hue: 200, top: 'hat', low: 'pipe' }) },
  rieke: { name: 'Rieke', role: 'Matrosin der Seeschwalbe', look: L({ sex: 'f', build: 'strong', hair: 'tail', hue: 0, top: 'band', low: 'scarf' }) },
  tilo: { name: 'Tilo', role: 'Rekrut der Gilde', look: L({ sex: 'm', hair: 'spiky', hue: 35, weapon: 'sword' }) },
  hinnerk: { name: 'Hinnerk', role: 'alter Seebär', look: L({ sex: 'm', hair: 'short', hue: 0, top: 'cap', low: 'pipe', mid: 'glasses' }) },
  pia: { name: 'Pia', role: 'Blumenmädchen', look: L({ sex: 'f', hair: 'twin', hue: 330, top: 'ribbon' }) },
  jonte: { name: 'Jonte', role: 'Junge vom Hafen', look: L({ sex: 'm', hair: 'spiky', hue: 28, weapon: 'club' }) },
  isolde: { name: 'Mutter Isolde', role: 'Hüterin der Flamme', look: L({ sex: 'f', hair: 'bun', hue: 42, outfit: 'heiler' }) },
  anselm: { name: 'Bruder Anselm', role: 'Prüfer des Laternenordens', look: L({ sex: 'm', hair: 'parted', hue: 22, mid: 'glasses', outfit: 'heiler' }) },
  fenja: { name: 'Fenja', role: 'Schülerin des Laternenordens', look: L({ sex: 'f', hair: 'twin', hue: 14, outfit: 'heiler' }) },
  kord: { name: 'Kord', role: 'Korbmann, Station Ost', look: L({ sex: 'm', build: 'strong', hair: 'short', hue: 18, top: 'cap', low: 'pipe' }) },
  hilke: { name: 'Hilke', role: 'Korbfrau, Station West', look: L({ sex: 'f', hair: 'twin', hue: 32, top: 'band', low: 'scarf' }) },
  // Krankenlager (Almas Weg)
  kranke1: { name: 'Bertha', role: 'alte Bäckerin', look: L({ sex: 'f', hair: 'bun', hue: 0 }) },
  kranke2: { name: 'Kurt', role: 'Fuhrmann', look: L({ sex: 'm', hair: 'short', hue: 25 }) },
  kranke3: { name: 'Nele', role: 'Botenmädchen', look: L({ sex: 'f', hair: 'twin', hue: 35 }) },
  kranke4: { name: 'Ansgar', role: 'Nachtwächter', look: L({ sex: 'm', hair: 'mane', hue: 210 }) },
  kranke5: { name: 'Ida', role: 'Weberin', look: L({ sex: 'f', hair: 'long', hue: 18 }) },
  kranke6: { name: 'Till', role: 'Lehrling', look: L({ sex: 'm', hair: 'spiky', hue: 45 }) },
};
