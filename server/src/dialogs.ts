// Was die Figuren der Welt sagen. Jedes Gespräch ist eine kleine Zustandsmaschine: `option` ist die
// gewählte Antwort (null beim Ansprechen), das Ergebnis der nächste Schritt oder null (Ende).
// Was dabei geschieht (Aufgabe weiterschalten, Jobwechsel, Rasten, Reisen), erledigt der Spielserver
// über die Hilfen in DialogCtx; hier steht nur, wer was wann sagt.

import { BRANDUNGSLAUF_START, BRANDUNGSWACHT_CABLE, GUILD_JOB_LEVEL, QUEST_HEILER, QUEST_SCHWERT, TRIAL_RETURN, WEG_MAPS, WEG_START } from '../../shared/src/index.js';

export interface DialogStep {
  text: string;
  options: { id: string; label: string }[];
}

export interface DialogCtx {
  job: string;
  jobLevel: number;
  mapId: string;
  quest(id: string): number;
  setQuest(id: string, step: number): void;
  /** Volle HP und SP */
  rest(): void;
  /** Klasse wechseln (prüft der Server); true, wenn es geklappt hat */
  changeJob(job: string): boolean;
  /** An einen anderen Ort bringen */
  warp(map: string, x: number, y: number, dir: number): void;
  /** Auf den nächsten Seilkorb warten (0 = Station Ost, 1 = Station West) */
  board(station: number): void;
}

const BYE = { id: 'bye', label: 'Auf Wiedersehen.' };
const say = (text: string, ...options: { id: string; label: string }[]): DialogStep => ({ text, options: options.length ? options : [BYE] });

type Talk = (option: string | null, c: DialogCtx) => DialogStep | null;

/** Kord und Hilke halten den Seilkorb der Klapperschlucht am Laufen, jeder auf seiner Seite */
const basket = (station: number, hello: string, wind: string): Talk => (o, c) => {
  if (o === 'einsteigen') {
    c.board(station);
    return say('Bleib hier bei mir stehen. Sobald der Korb da ist, hebe ich dich hinein. Drüben steigst du von selbst aus.', { id: 'bye', label: 'Gut, ich warte.' });
  }
  if (o === 'wind') return say(wind);
  if (o) return null;
  return say(hello, { id: 'einsteigen', label: 'Ich möchte hinüber.' }, { id: 'wind', label: 'Ist das sicher?' }, BYE);
};

const DIALOGS: Record<string, Talk> = {
  kord: basket(0, 'Seilkorb nach drüben, kostet nichts außer Nerven. Zwei Körbe, ein Seil: Fährt der eine los, kommt der andere.', 'Sicherer als die Brücken. Da pfeift der Wind durch, und wer dann weiterläuft, liegt unten in der Klamm. Hier oben musst du nur auf die Warane aufpassen, die mögen keinen Besuch.'),
  hilke: basket(1, 'Na, auch keine Lust auf die lange Brücke? Mein Mann Kord winkt dich drüben raus.', 'In all den Jahren ist uns nur ein Schaf herausgesprungen, und das wollte es so. Guck nicht runter, sonst siehst du die Klapperbeine tanzen.'),
  jorn: (o) => {
    if (o === 'eiche') return say('Die Uralte Knorreiche? Die stand schon da, als mein Urgroßvater hier die erste Axt geschwungen hat. Die fällt keiner. Manchmal knarrt sie nachts, als würde sie reden … Unsinn, sagt meine Frau.');
    if (o === 'weg') return say('Immer nach Osten, dann kommst du zum Adlerstieg. Dort oben fährt ein Lastenaufzug auf den Windkamm, und über den Kamm geht es zum Möwenkap. Von da bringt dich die Seilbahn nach Brandungswacht.');
    if (o) return null;
    return say('Na, auch unterwegs? Pass auf, wo du hintrittst – im Knorrhain liegt mehr Holz herum, als ich je spalten könnte.', { id: 'eiche', label: 'Was ist mit der großen Eiche?' }, { id: 'weg', label: 'Wohin führt der Weg?' }, BYE);
  },
  greta: (o, c) => {
    if (o === 'rasten') {
      c.rest();
      return say('So, ein Becher heißer Kräutertee und eine Weile am Ofen. Schon besser, oder?');
    }
    if (o === 'kap') return say('Hinter dem Kamm liegt das Möwenkap mit dem alten Leuchtturm. Dort fährt die Seilbahn hinunter nach Brandungswacht, zur Gilde der Klingen.');
    if (o) return null;
    return say('Willkommen in der Windkammhütte! Hier oben pfeift der Wind, aber drinnen ist es warm.', { id: 'rasten', label: 'Ich würde gern rasten.' }, { id: 'kap', label: 'Wohin geht es weiter?' }, BYE);
  },
  ole: (o, c) => {
    if (o === 'fahren') {
      c.warp('brandungswacht', BRANDUNGSWACHT_CABLE.x, BRANDUNGSWACHT_CABLE.y, BRANDUNGSWACHT_CABLE.dir);
      return null;
    }
    if (o) return null;
    return say('Die Seilbahn fährt hinunter nach Brandungswacht. Einfach in die Station gehen – oder soll ich dich gleich in die Gondel setzen?', { id: 'fahren', label: 'Ja, bitte runter in die Stadt.' }, BYE);
  },
  mira: (o) => {
    if (o) return null;
    return say('Willkommen in Brandungswacht! Die Seilbahn bringt dich hinauf zum Möwenkap. Die Gilde der Klingen? Den Turm siehst du von überall – geh einfach die Gasse hinunter.');
  },
  wache: (o, c) => {
    if (o) return null;
    if (c.job === 'Schwertkämpfer') return say('Klinge hoch, Kamerad! Meisterin Varga ist drinnen.');
    return say(`Die Gilde der Klingen. Wer Schwertkämpfer werden will, meldet sich drinnen bei Meisterin Varga – aber erst ab Job-Level ${GUILD_JOB_LEVEL}.`);
  },
  fiete: (o) => {
    if (o === 'schiff') return say('Die „Seeschwalbe“ wartet auf besseres Wetter. Weiter im Osten liegen Inseln, aber im Moment fährt keiner hinaus. Komm später wieder.');
    if (o) return null;
    return say('Hafenmeister Fiete. Hier läuft alles ein, was Brandungswacht braucht: Fisch, Salz, Eisen für die Gilde.', { id: 'schiff', label: 'Kann ich mitfahren?' }, BYE);
  },
  lene: (o) => {
    if (o) return null;
    return say('Frischer Fisch, heute Morgen gefangen! … Na gut, gestern Abend. Die Prüflinge der Gilde kommen oft triefend nass vom Prüfungssteg zurück und haben Hunger.');
  },
  okke: (o) => {
    if (o === 'beissen') return say('Heute? Nur die Möwen. Die klauen mir die Köder, sobald ich wegschaue. Frech wie Rekruten.');
    if (o) return null;
    return say('Psst – nicht so laut, sonst hauen die Fische ab.', { id: 'beissen', label: 'Beißen sie heute?' }, BYE);
  },
  rieke: (o) => {
    if (o) return null;
    return say('Die Seeschwalbe ist das schnellste Schiff an der ganzen Küste. Wenn der Kapitän endlich ablegt, zeig ich dir die Inseln im Osten. Bis dahin: Taue spleißen, Deck schrubben.');
  },
  tilo: (o, c) => {
    if (o) return null;
    if (c.job === 'Schwertkämpfer') return say('Du hast den Brandungslauf schon geschafft? Ich bin dreimal ins Wasser gefallen … Hauke lacht immer noch.');
    return say('Ich übe hier jeden Tag an den Puppen. Wenn ich Job-Level 10 habe, melde ich mich bei Meisterin Varga. Du auch?');
  },
  hinnerk: (o) => {
    if (o === 'frueher') return say('Früher, da gab es noch keine Seilbahn. Da sind wir über den Küstenweg gekommen, mit Karren voller Eisen aus Perseia. Und die Gilde? Die war damals nur ein Wachturm und drei Sturköpfe.');
    if (o) return null;
    return say('Setz dich ruhig, junger Freund. Von dieser Bank aus sieht man die ganze Stadt vorbeilaufen.', { id: 'frueher', label: 'Wie war es früher hier?' }, BYE);
  },
  pia: (o) => {
    if (o) return null;
    return say('Blumen für die Gilde! Meisterin Varga mag die blauen am liebsten – aber das darfst du ihr nicht sagen.');
  },
  jonte: (o) => {
    if (o) return null;
    return say('Wenn ich groß bin, werde ich Schwertkämpfer! Oder Kapitän. Oder beides! Hast du schon mal einen Brecher gesehen? Die sind so hoch wie ein Haus!');
  },
  tamme: (o) => {
    if (o) return null;
    return say('Der Küstenweg nach Westen ist seit dem letzten Sturm verschüttet. Bis der frei ist, kommt man nur über die Hängebrücke in die Stadt – und über die Seilbahn.');
  },
  varga: (o, c) => {
    const q = c.quest(QUEST_SCHWERT);
    if (c.job === 'Schwertkämpfer') {
      if (o) return null;
      return say('Eine Klinge ist ein Versprechen: Du stehst, wo andere fallen. Vergiss das nicht.');
    }
    if (c.job !== 'Novice') {
      if (o) return null;
      return say('Du hast deinen Weg schon gewählt. Die Gilde ehrt das.');
    }
    if (q >= 2) {
      if (o === 'wechsel') {
        if (!c.changeJob('Schwertkämpfer')) return say('Etwas stimmt nicht – komm gleich noch einmal zu mir.');
        c.setQuest(QUEST_SCHWERT, 3);
        return say('Dann knie nieder … und steh auf als Schwertkämpfer der Gilde der Klingen! Trag dieses Gewand mit Stolz.');
      }
      if (o) return null;
      return say('Hauke sagt, du hast den Brandungslauf geschafft, ohne zu zögern. Gut so. Bist du bereit, der Gilde beizutreten?', { id: 'wechsel', label: 'Ich bin bereit.' }, { id: 'bye', label: 'Noch einen Moment.' });
    }
    if (q === 1) {
      if (o) return null;
      return say('Hauke wartet am Prüfungssteg im Süden der Stadt. Lauf den Brandungslauf und lass dich nicht von den Brechern fortspülen.');
    }
    if (o === 'gilde') return say('Wir sind die Klingen von Brandungswacht. Wir stehen vorn, wenn es ernst wird, und halten, was andere nicht halten können. Schwertkämpfer schlagen hart, halten viel aus und lernen den Umgang mit Schwertern aller Art.', { id: 'werden', label: 'Ich will Schwertkämpfer werden.' }, BYE);
    if (o === 'werden') {
      if (c.jobLevel < GUILD_JOB_LEVEL) return say(`Du bist noch nicht so weit. Komm wieder, wenn du als Novize Job-Level ${GUILD_JOB_LEVEL} erreicht hast.`);
      c.setQuest(QUEST_SCHWERT, 1);
      return say('Gut. Dann zeig mir, dass du stehen kannst, wenn das Meer an dir zerrt. Geh zum Prüfungssteg im Süden der Stadt, Hauke bringt dich zum Brandungslauf. Kommst du ans Ziel, ist die Prüfung bestanden.');
    }
    if (o) return null;
    return say('Willkommen in der Halle der Klingen. Ich bin Varga, Meisterin dieser Gilde. Was führt dich her?', { id: 'werden', label: 'Ich will Schwertkämpfer werden.' }, { id: 'gilde', label: 'Was ist die Gilde der Klingen?' }, BYE);
  },
  hauke: (o, c) => {
    const q = c.quest(QUEST_SCHWERT);
    if (c.mapId === 'brandungslauf') {
      if (o === 'zurueck') {
        c.warp('brandungswacht', TRIAL_RETURN.x, TRIAL_RETURN.y, TRIAL_RETURN.dir);
        return null;
      }
      if (o) return null;
      if (q >= 2 && c.job === 'Novice') return say('Geschafft! Nass bis auf die Knochen, aber du stehst. Geh zurück zu Meisterin Varga und sag ihr, Hauke schickt dich.', { id: 'zurueck', label: 'Zurück in die Stadt.' }, BYE);
      return say('Ein schöner Ausblick, nicht wahr? Wenn du genug hast, bringe ich dich zurück.', { id: 'zurueck', label: 'Zurück in die Stadt.' }, BYE);
    }
    if (o === 'los') {
      c.warp('brandungslauf', BRANDUNGSLAUF_START.x, BRANDUNGSLAUF_START.y, BRANDUNGSLAUF_START.dir);
      return null;
    }
    if (o === 'regeln') return say('Der Lauf geht über Stege und Felsen weit hinaus. Quer darüber rollen Brecher, immer im selben Takt. Wer in ihrer Bahn steht, wenn sie brechen, wird zurück zum letzten Wegstein gespült. Auf den Felsen bist du sicher. Schau, warte, lauf!', { id: 'los', label: 'Los geht’s!' }, BYE);
    if (o) return null;
    if (c.job === 'Novice' && (q === 1 || q === 2)) {
      return say(q === 2 ? 'Du hast es schon geschafft – willst du noch eine Runde laufen?' : 'Varga schickt dich? Gut. Dann ab in den Brandungslauf!', { id: 'los', label: 'Los geht’s!' }, { id: 'regeln', label: 'Wie geht der Lauf?' }, BYE);
    }
    if (c.job === 'Schwertkämpfer') return say('Na, willst du noch einmal üben? Der Lauf hält dich wach.', { id: 'los', label: 'Ja, noch einmal.' }, BYE);
    return say('Das ist der Prüfungssteg der Gilde. Hinaus geht es nur mit Erlaubnis von Meisterin Varga in der Gildenhalle.');
  },
  // ---- Laternenkirche in Perseia, Prüfung „Almas Weg“
  isolde: (o, c) => {
    const q = c.quest(QUEST_HEILER), ask = { id: 'orden', label: 'Was ist der Laternenorden?' };
    if (o === 'orden') return say('Vor langer Zeit lag drei Tage lang Nebel über Perseia, und das Fieber ging um. Alma, eine Hebamme, ging mit ihrer Laterne von Tür zu Tür und ließ in jedem Haus eine Flamme zurück. Am vierten Morgen riss der Nebel auf. Wir tragen ihr Licht weiter.', { id: 'laterne', label: 'Brennt ihre Laterne noch?' }, BYE);
    if (o === 'laterne') return say('Sie steht hinter mir. Sie ist seither nie erloschen, und jeder Heiler zündet seine eigene an ihr an. Kein Licht wird kleiner, wenn man es teilt.');
    if (c.job === 'Heiler') {
      if (o === 'rat') return say('Bleib hinter denen, die du schützt, und behalte alle im Blick, nicht nur den, der am lautesten ruft. Und heile auch dich selbst. Das vergessen die Besten zuerst.');
      if (o) return null;
      return say('Dein Licht brennt ruhig. Das sehe ich gern.', { id: 'rat', label: 'Hast du einen Rat für mich?' }, ask, BYE);
    }
    if (c.job !== 'Novice') {
      if (o) return null;
      return say('Sei willkommen in der Laternenkirche. Wer einen anderen Weg gewählt hat, darf hier trotzdem ausruhen.', ask, BYE);
    }
    if (q >= 4) {
      if (o === 'wechsel') {
        if (!c.changeJob('Heiler')) return say('Etwas stimmt nicht. Komm gleich noch einmal zu mir.');
        c.setQuest(QUEST_HEILER, 5);
        return say('So. Eine Flamme mehr, und Almas Licht ist nicht kleiner geworden. Von heute an gehörst du zum Laternenorden. Den Lichtstrahl schenke ich dir dazu, denn auch wer heilt, muss sich wehren können. Das Heilen lernst du aus deinem Skillbuch.');
      }
      if (o) return null;
      return say('Du hast die Nacht ohne Morgen durchgestanden. Ich sehe es dir an. Willst du deine Laterne an Almas Flamme entzünden und Heiler werden?', { id: 'wechsel', label: 'Ja. Ich will Heiler sein.' }, { id: 'bye', label: 'Noch einen Moment.' });
    }
    if (q >= 1) {
      if (o) return null;
      return say(q === 1 ? 'Bruder Anselm wartet an der Luke auf dich. Hab keine Eile, eine Flamme mag keine Hast.' : 'Du bist schon ein Stück gegangen. Anselm bringt dich dorthin zurück, wo du aufgehört hast.', ask, BYE);
    }
    if (o === 'werden') {
      if (c.jobLevel < GUILD_JOB_LEVEL) return say(`Dein Wunsch ehrt dich. Aber wer andere tragen will, muss erst selbst sicher stehen. Komm wieder, wenn du Job-Level ${GUILD_JOB_LEVEL} erreicht hast.`);
      c.setQuest(QUEST_HEILER, 1);
      return say('Dann geh Almas Weg, wie wir alle ihn gegangen sind: Trag die Flamme durch das Gewölbe, steh den Kranken bei, und halte das Licht am Leben, bis der Morgen kommt. Bruder Anselm öffnet dir die Luke.');
    }
    if (o) return null;
    return say('Sei willkommen in der Laternenkirche. Ich bin Isolde und hüte die Flamme. Was führt dich zu uns?', { id: 'werden', label: 'Ich will Heiler werden.' }, ask, BYE);
  },
  anselm: (o, c) => {
    const q = c.quest(QUEST_HEILER), nose = { id: 'nase', label: 'Sie sitzt auf deiner Nase.' };
    const go = (part: number): null => {
      const map = WEG_MAPS[part], s = WEG_START[map];
      c.warp(map, s.x, s.y, s.dir);
      return null;
    };
    if (o === 'nase') return say('Auf meiner … oh. Ja. Nun. Das bleibt unter uns, verstanden?');
    if (c.job === 'Heiler') {
      const parts = [{ id: 'teil0', label: 'Die Flamme tragen' }, { id: 'teil1', label: 'Das Krankenlager' }, { id: 'teil2', label: 'Die Nacht ohne Morgen' }];
      const k = parts.findIndex((p) => p.id === o);
      if (k >= 0) return go(k);
      if (o) return null;
      return say('Willst du noch einmal hinunter? Zur Übung, versteht sich. Alma hätte das gefallen.', ...parts, BYE);
    }
    if (c.job === 'Novice' && q >= 1 && q <= 3) {
      if (o === 'los') return go(q - 1);
      if (o === 'regeln') {
        return say([
          'Nimm dir Feuer aus der ersten Laterne und bring es bis zur letzten. Unterwegs zieht es: Erst rieselt Staub, dann kommt der Wind. Hinter den Pfeilern ist es still, auf der Seite, die vom Wind weg zeigt. Jede Laterne, die du anzündest, gibt dir später neues Feuer.',
          'Sechs Kranke, vier Tische. Hör zu, was jemandem fehlt, hol das Richtige vom Tisch und bring es hin. Wessen Balken am kürzesten ist, der kommt zuerst. Zwölfmal helfen, höchstens zwei dürfen vergeblich warten.',
          'Zünde die drei Laternen an, dann kommt der Nebel. Stell dich neben eine Laterne, und sie wird wieder heller. Ballt sich der Nebel an einer, lauf hin. Keine darf ausgehen, bis der Morgen graut.',
        ][q - 1], { id: 'los', label: 'Ich bin bereit.' }, BYE);
      }
      if (o) return null;
      return say(['Mutter Isolde schickt dich? Dann hinunter mit dir! Und nicht rennen, das bekommt der Flamme nicht.', 'Die Flamme hast du heil durchgebracht. Als Nächstes wartet das Krankenlager.', 'Nur noch die Nacht. Die ist die schwerste, aber das weißt du sicher.'][q - 1], { id: 'los', label: 'Ich bin bereit.' }, { id: 'regeln', label: 'Was erwartet mich?' }, BYE);
    }
    if (c.job === 'Novice' && q >= 4) {
      if (o) return null;
      return say('Du hast es geschafft! Ich habe die ganze Zeit an der Luke gelauscht. Also … gebetet. Geh zu Mutter Isolde, sie erwartet dich.');
    }
    if (o === 'luke') return say('Das alte Gewölbe. Dort unten geht man Almas Weg, die Prüfung unseres Ordens. Es zieht wie Hechtsuppe. Hinunter darf nur, wen Mutter Isolde schickt.');
    if (o) return null;
    return say('Halt, nicht so nah an die Luke! Und falls du irgendwo eine Brille siehst: Das ist meine. Ich suche sie seit heute Morgen.', nose, { id: 'luke', label: 'Was ist da unten?' }, BYE);
  },
  fenja: (o, c) => {
    if (o === 'rasten') {
      c.rest();
      return say('Leg dich hin, das Bett ist frisch bezogen. … So, schon besser! Siehst du, das kann ich nämlich.');
    }
    if (o === 'pruefung') return say('Zweimal durchgefallen. Beim ersten Mal hat mir ein Luftzug das Licht ausgeblasen, beim zweiten bin ich vor Schreck selbst draufgetreten. Mein Rat: nicht rennen, und hinter den Pfeilern warten, bis es still ist.');
    if (o) return null;
    const rest = { id: 'rasten', label: 'Darf ich mich ausruhen?' };
    if (c.job === 'Heiler') return say('Du hast es geschafft! Beim ersten Versuch? Sag nichts, ich will es gar nicht wissen. … Doch, sag es mir.', rest, BYE);
    return say('Psst, da vorn schläft jemand! Ich bin Fenja und kümmere mich um die Kranken. Du siehst auch ein bisschen blass aus.', rest, { id: 'pruefung', label: 'Hast du die Prüfung schon gemacht?' }, BYE);
  },
  // Im Krankenlager, wenn niemand mehr Hilfe braucht
  ...Object.fromEntries(['kranke1', 'kranke2', 'kranke3', 'kranke4', 'kranke5', 'kranke6'].map((id): [string, Talk] => [id, (o) => (o ? null : say('Mir geht es schon viel besser. Danke, dass du da warst.'))])),
};

export function dialogFor(npc: string, option: string | null, c: DialogCtx): DialogStep | null {
  const d = DIALOGS[npc];
  if (!d) return null;
  if (option === 'bye') return null;
  return d(option, c);
}

export function hasDialog(npc: string): boolean {
  return npc in DIALOGS;
}
