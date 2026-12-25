# Swift-Tuttle – Konzept

Arbeitstitel nach dem Kometen 109P/Swift-Tuttle, aus dem jeden August die Perseiden kommen.
Dieses Dokument wächst mit dem Projekt. Entscheidungen stehen hier, bevor sie im Code landen.

## Vision

Ein kleines, ruhiges MMORPG im Browser, das sich anfühlt wie die klassischen Online-Rollenspiele
der frühen 2000er: 2D-Figuren in einer 3D-Welt, viel Natur, entspanntes Leveln und ein klarer,
überschaubarer Weg vom Neuling zur zweiten Klasse. Keine Flut an Systemen, keine dritten oder
vierten Klassen.

## Was das Spiel ausmachen soll

1. **Ruhige Atmosphäre.** Wälder, Wiesen, weiches Licht, Nebel in der Ferne, schwebende
   Lichtpunkte. Musik und Geräusche, die man stundenlang hören kann. Die Welt ist ein Ort, an
   dem man gern ist, auch ohne Ziel.
2. **Klassischer Aufstieg.** Novice → erste Klasse → zweite Klasse (zwei Zweige je erster
   Klasse). Danach ist Schluss. Tiefe entsteht durch Werte, Ausrüstung und Spielweise, nicht durch
   immer neue Klassen.
3. **Freie Builds.** Sechs frei verteilbare Werte, die mit steigender Höhe teurer werden. Dieselbe
   Klasse kann sehr unterschiedlich gespielt werden.
4. **Gemeinschaft.** Gemeinsam leveln, handeln, sitzen und reden. Gruppen mit geteilter
   Erfahrung, später Gilden.
5. **Die Welt ist die Hauptfigur.** Viele Karten mit eigenem Charakter, keine Instanzen-Ketten.

## Abgrenzung

Vorbild für das Gefühl ist das klassische Ragnarok Online (vor dem „Renewal“). Übernommen werden
**Genre-Mechaniken**: zweistufiges Klassensystem, frei verteilbare Werte, Elemente und Größen im
Kampf, Ausrüstung mit Sockeln für seltene Monster-Fundstücke, Verfeinern mit Risiko,
Verkaufsstände von Spielern, Lager- und Reisedienste.

**Nicht** übernommen werden Inhalte, Namen und Optik: keine Städte, Monster, Klassen-Namen,
Skills, Karten, Grafiken oder Musik aus Ragnarok. Swift-Tuttle hat eine eigene Welt, eigene
Wesen und einen eigenen Stil.

## Darstellung

- **2D auf 3D:** Figuren und Monster sind Pixel-Sprites, die immer zur Kamera zeigen. Karten sind
  3D: Gelände mit Pixel-Textur, Low-Poly-Bäume, Steine, Wasser.
- **Fünf Richtungen:** vorn, schräg vorn, Seite, schräg hinten, hinten. Die drei Richtungen nach
  links sind gespiegelt.
- **Kamera:** fester Neigungswinkel (ca. 53°), drehbar mit der rechten Maustaste, Zoom per Mausrad.
- **Grafiken entstehen im Code.** Figuren sind ein kleines 3D-Gerüst aus Kugeln und Ellipsoiden,
  das für jede Richtung und jedes Bild direkt in Pixel gerendert wird: sechs Farbstufen pro
  Material, farbige Konturen, Licht von oben. Dadurch passen Ansichten, Bewegungen und Ausrüstung
  immer zusammen.

### Spielfigur

- Proportionen: etwa 3,5 Köpfe hoch, großer Kopf mit Haar, eher kurze Beine, schlanke Glieder,
  kräftige Stiefel. Niedlich, aber nicht albern.
- Gesicht schlicht: zwei Augen als dunkle Striche, kein Mund.
- **Ebenen:** Körper, Kopf mit Frisur, hinteres Haar (Zopf, lange Haare) und Kopfschmuck sind
  getrennte Ebenen. Der Körper liefert pro Bild einen Ankerpunkt für den Kopf. So passt jede
  Frisur und jeder Kopfschmuck zu jeder Klasse und Bewegung.
- **Kleidung hängt an der Klasse.** Ein Novice sieht immer wie ein Novice aus, jede Klasse hat ihr
  eigenes Gewand, jeweils in einer männlichen und einer weiblichen Fassung (der weibliche Novice
  trägt z. B. einen Rock mit Borte und eine Schleife statt der Schließe). Rüstungen, Umhänge und Schuhe ändern nur Werte, nicht das Aussehen.
- **Sichtbare Ausrüstung:** Waffe in der Hand, Schild am Arm, und Kopfschmuck auf drei Plätzen:
  - **oben:** Hüte, Mützen, Stirnbänder, Haarschmuck
  - **Mitte:** Augen und Ohren (Brillen, Augenklappen, Ohrenformen)
  - **unten:** Mund und Kinn (Pfeife, Halstuch, Grashalm)
  - Ein Gegenstand kann mehrere Plätze belegen, z. B. eine Maske für Mitte und unten.

### Charaktererstellung

- Wählbar: Name, Geschlecht (männlich oder weiblich), Körperbau (schlank oder kräftig), Frisur,
  Haarfarbe. Frisuren stehen beiden Geschlechtern offen.
- Mehrere eigene Frisuren; später kommen weitere beim Friseur in der Stadt dazu.
- Die Kleidung ergibt sich aus der Klasse, am Anfang also Novice.

### Kampfdarstellung

- Schläge in wenigen, gehaltenen Bildern wie im Vorbild: bereit, ausholen, ein kurzes Zwischenbild,
  zuschlagen. Das wirkt knackig und sympathisch.
- Jede Waffenart hat ihren eigenen Schlag: Knüppel, Streitkolben, Axt und Stab hauen waagerecht von
  der Seite, Einhandschwerter schneiden schräg von oben, Dolche stechen, Zweihandschwerter schneiden
  mit beiden Händen über die Schulter, Zweihandknüppel schlagen senkrecht von oben. Bögen werden
  gespannt und losgelassen.
- Schläge gehen in alle acht Richtungen: Die Figur bleibt stehen, wo sie ist, und dreht sich zum Ziel.
  Gerendert werden fünf Richtungen, die übrigen drei gespiegelt.
- Comic-Effekte: Die Waffe zieht eine helle Wischspur mit Speedlines hinter sich her, beim
  Treffer blitzt ein kleiner Stern auf. Schadenszahlen springen hoch.

## Fortschritt

| Stufe | Job-Level | Danach |
| --- | --- | --- |
| Novice | 1–10 | Wahl der ersten Klasse |
| Erste Klasse | 1–50 | ab Job-Level 40 Wechsel möglich |
| Zweite Klasse | 1–50 | Ende des Klassenwegs |

- Base-Level bis 99, getrennt vom Job-Level. Zwei schmale Erfahrungsbalken im Figurenfenster,
  genaue Zahlen im Tooltip. Pro Base-Level gibt es `3 + floor(Level / 5)` Statuspunkte.
- **Boni je Klasse** (`shared/src/jobs.ts`, Novizen bekommen keine): Jede Klasse hat eigene Faktoren für
  HP und SP je Level (Schwertkämpfer +30 % HP; Heiler +10 % HP und +70 % SP; Magier sollen später noch mehr SP bekommen), auf
  festen Job-Leveln +1 auf einen Wert und alle zehn Job-Level einen Meilenstein. Der Aufstieg zeigt an
  der Figur, was dazukommt, das Wertefenster den nächsten Bonus.
- **Zweite Klassen (geplant):** Der Wechsel geht ab Job-Level 40. Wer bis 50 bleibt, nimmt zehn
  Fertigkeitspunkte mehr und den 50er-Meilenstein dauerhaft mit; nachholen lässt sich das nicht.
- Bis es Monster gibt, geben Übungspuppen beim Umfallen etwas Erfahrung (14 Base, 10 Job).
- Ein Skillpunkt pro Job-Level, Skillbäume mit Voraussetzungen.
- Jobwechsel über Prüfungen (Quests), nicht per Knopfdruck.
- Die ersten Klassen und ihre Zweige werden noch entworfen (eigene Namen und Fähigkeiten).
  Ausgangspunkt sind die klassischen Archetypen: Nahkampf, Magie, Fernkampf, Heilung, Handwerk
  und Handel, List.

## Werte

| Wert | Wirkung |
| --- | --- |
| STR – Stärke | Nahkampfschaden, Tragkraft |
| AGI – Gewandtheit | Angriffstempo, Ausweichen |
| VIT – Ausdauer | Lebenspunkte, Verteidigung, Regeneration |
| INT – Intelligenz | Zauberkraft, Spirit (SP), Magieabwehr |
| DEX – Geschick | Treffsicherheit, stabiler Schaden, Fernkampf |
| LUK – Glück | Kritische Treffer, ein wenig von allem |

Ein Wert kostet `2 + floor((Wert − 1) / 10)` Punkte. Formeln: `shared/src/stats.ts`.

**Grundsatz:** Die Mechanik folgt dem klassischen Vorbild. Die einzige feste Grenze ist 99 je Wert;
sonst gibt es keine Deckel. Wer sich spezialisiert, soll in seiner Richtung absurd stark werden
können (ein STR-Riese mit Zweihandknüppel trifft selten, aber gewaltig; ein AGI-Wirbel schlägt
rasend schnell) – die Grenze sind die Statuspunkte, nicht die Formeln.

- **Angriffstempo:** Jede Waffenart hat ein Grundtempo (Dolch flink, Zweihandknüppel träge).
  Pause = Grundtempo × (1 − AGI/250 − DEX/1000) × 20 ms; Tempo-Boni (z. B. aus Kernen) kürzen weiter.
  Anders als im Vorbild gibt es keine Obergrenze beim Tempo (dort ASPD 190).
- **Schaden:** Status-ATK = STR + (STR/10)² + DEX/5 + LUK/5, dazu der Waffenwurf zwischen der
  DEX-Untergrenze und dem Waffen-ATK.
- **Verteidigung:** Rüstungs-DEF zieht Prozent ab, VIT zieht zusätzlich einen gewürfelten Rest ab.
- **Treffen:** HIT = Level + DEX, FLEE = Level + AGI, Trefferchance 80 + HIT − FLEE (5–95 %).
  LUK gibt glückliches Ausweichen (1 + LUK/10 %), das auch kritische Treffer abfängt.
- **Kritisch:** 1 + LUK × 0,3 %. Kritische Treffer treffen immer, würfeln die Waffe voll aus und
  ignorieren jede Verteidigung.

## Kampf (Stand Meilenstein 1)

- Klicken zum Angreifen, danach automatische Schläge im Takt des Angriffstempos.
- Formeln nach klassischem Vorbild (siehe „Werte“), mindestens 1 Schaden.
- Trefferanzeige: weiße Zahlen, kritische Treffer gelb auf rotem Zackenstern, „Miss“ bei Fehlschlägen,
  Schaden an der eigenen Figur rot.
- Der Novice kann nur schlagen; Angriffsfertigkeiten bekommen erst die Klassen. Fertigkeiten lernt
  man mit Skillpunkten (einer je Job-Level) im Skillbuch. Seine erste ist **Erste Hilfe** (heilt 5 HP
  und 4 % der maximalen HP für 3 SP), lernbar ab Job-Level 3.
- Novices führen wie im klassischen Vorbild nur Dolche und Einhandschwerter (dazu ihren Knüppel);
  Job-Level höchstens 10, also 9 Skillpunkte.
- Hinsetzen verdoppelt die Erholung.
- Geplant: Elemente, Größen, Rassen, Statuseffekte, Fundstücke in Sockeln.

## Inventar und Ausrüstung

- **Inventar** mit Gewicht statt fester Platzzahl. Die Tragkraft steigt mit STR. Ab 50 % Last keine
  natürliche Erholung mehr, ab 90 % kein Angriff mehr.
- Gegenstandsarten: Verbrauchsgüter (Tränke, Essen), Ausrüstung, Fundstücke für Sockel,
  Handwerks- und Questgegenstände.
- **Ausrüstungsplätze:** rechte Hand, linke Hand, Kopf oben, Kopf Mitte, Kopf unten, Rüstung, Umhang,
  Schuhe, zwei Accessoires.
- **Zwei Hände statt Waffe und Schild:** Rechts liegt die Hauptwaffe, links ein Schild oder – bei
  Klassen, die das können – eine zweite Einhandwaffe. Zweihandwaffen belegen beide Hände.
- **Umgang:** Inventar-Fenster (Taste I) mit Ausrüstungsplätzen und Taschen. Ziehen auf einen Platz
  legt an, in die Taschen legt ab, in die Welt wirft auf den Boden. Doppelklick legt an oder benutzt.
- **Fallenlassen und Beute:** Gegenstände werden ein Stück hochgeworfen und landen 0 bis 1,5 m
  entfernt in zufälliger Richtung – beim Wegwerfen von der Figur aus, bei Beute vom Gegner aus.
  Sie liegen maßstabsgetreu am Boden: flache Dinge (Waffen, Schilde) flach und zufällig gedreht,
  runde Dinge (Äpfel) aufrecht. Beim Überfahren erscheint der Name; ein Klick lässt die Figur
  hinlaufen und aufheben. Weggeworfenes und Beute liegen eine Stunde (Glibber sammeln manches vorher ein).
- Bis es Monster gibt, werfen Übungspuppen beim Umfallen manchmal einen Apfel aus, und rund um den
  Start liegen ein paar Äpfel, die nach dem Aufheben wiederkommen.
- Gegenstands-Symbole entstehen aus demselben Gerüst wie die Figur, also im selben Pixelstil.
- **Qualität vor Menge:** Ein Gegenstand kommt erst ins Spiel, wenn er an der Figur, als Symbol, am
  Boden und – bei Waffen – im Schlag (Bewegung und Tempo) sauber ausgearbeitet und abgenommen ist.
  Neue Gegenstände entstehen einzeln, mit Vorschau (`npm run build:vorschau`). Derzeit im Spiel:
  Holzknüppel, Holzschild und Apfel.
- **Beute:** Jeder Gegner hat eine eigene, kleine Droptabelle, kein Gegner kann alles fallen lassen.
  Wer etwas Bestimmtes sucht, muss den richtigen Gegner jagen. Details und erste Gegner:
  [gegner.md](gegner.md).
- Jede Waffenart hat ihr eigenes Grundtempo: schwere Zweihandwaffen schlagen deutlich langsamer.
- Ausrüstung kann Sockel für Fundstücke haben und verfeinert werden.
- Jede Klasse darf nur bestimmte Waffenarten tragen. Waffenarten: Dolch, Einhandschwert,
  Zweihandschwert, Knüppel, Zweihandknüppel, Streitkolben, Axt, Stab, Bogen; weitere folgen mit den Klassen.

## Skillleiste

- Neun frei belegbare Slots. Fertigkeiten kommen per Ziehen aus dem Skillbuch (Taste S),
  Gegenstände (z. B. Äpfel) aus dem Inventar. Ziehen zwischen Slots tauscht, aus der Leiste
  herausziehen leert den Slot.
- Tasten der Slots lassen sich in den Optionen (Taste O) ändern; Standard ist 1–9.
- Belegung und Tasten speichert vorerst der Browser, später das Konto.

## Technik

- **TypeScript** überall. Gemeinsamer Kern in `shared/` (Karte, Wegfindung, Werte, Kampf,
  Protokoll), den Server und Client gleichermaßen nutzen.
- **Server:** Node.js, autoritativ mit fester Tick-Schleife (50 ms) und WebSockets. Clients
  schicken nur Wünsche (laufen, angreifen), der Server entscheidet.
- **Client:** three.js im Browser, gebaut mit Vite.
- **Karten** werden aus einem Seed erzeugt. Server und Client berechnen sie identisch, nur der
  Seed wird übertragen.
- Läuft vorerst nur lokal. Ein späterer Server braucht wenig Leistung, solange es kein lokales LLM gibt.

## Währung und Händler

- **Gambila** ist die Währung. Das Zeichen ist ein G mit zwei Strichen in der Mitte. Gambila
  stehen als Betrag unten im Inventar, sind kein Gegenstand und wiegen nichts.
- Händler kaufen alles aus den Taschen, wofür sie einen Preis haben, aber nie angelegte
  Ausrüstung. Was sie verkaufen, kostet mehr, als sie dafür zahlen.
- **Marlas Obststand** steht am Nordende des Wegs. Marla kauft Glibberschleim (3), Äpfel (6),
  den Holzknüppel (25) und den Holzschild (60) und verkauft Äpfel (15). Man spricht sie per
  Klick an; die Figur läuft hin, und das Ladenfenster öffnet sich. Wer weggeht, schließt es.

## Konten

- Jedes Konto hat bis zu **5 Figuren**. Ablauf: anmelden (oder Konto erstellen) → Figur wählen oder
  in einem freien Platz neu anlegen → spielen. Figurennamen sind weltweit eindeutig.
- Gespeichert werden Level, Erfahrung, Werte, Punkte, Inventar, Ausrüstung und Gambila – beim
  Verlassen, jede Minute und beim Beenden des Servers. Man startet immer am Startpunkt.
- Passwörter liegen nur als scrypt-Hash mit eigenem Salz vor. Nach mehreren Fehlversuchen wird
  die Anmeldung kurz gesperrt. Jede Figur kann nur einmal gleichzeitig in der Welt sein.
- **Vorbereitet, aber noch aus:** Solange wir entwickeln, geht es ohne Anmeldung direkt ins Spiel.
  Eingeschaltet wird die Anmeldepflicht mit `SWIFT_LOGIN=1`; die Konten liegen in
  `DATA_DIR/accounts.json` (Standard `data/`). Der Einzelspieler-Bau fragt nie nach einer Anmeldung.

## Musik

- Zwei ruhige Instrumentalstücke laufen abwechselnd mit kurzer Pause: „The Village at Dawn“ und
  „The Village Home“ (erstellt mit Suno; vor einer Veröffentlichung die Nutzungsrechte prüfen).
- Dateien in `client/public/music/` (MP3, 128 kbit/s). Die Musik startet mit der ersten Eingabe
  (Browser-Vorgabe), blendet sanft ein und ist in den Optionen (O) regelbar und abschaltbar.
- Später: Musik je Gebiet mit Überblenden beim Wechsel.

## Fahrplan

| Meilenstein | Inhalt | Stand |
| --- | --- | --- |
| 1 | Waldkarte mit Weg, Lichtung und Weiher; Laufen; Übungspuppen; Novice-Angriffe; Werte verteilen | ✅ |
| 1b | Neue Spielfigur (Pixel, fünf Richtungen, Ebenen), Charaktererstellung, Schlag mit Comic-Effekten | ✅ |
| 2 | Erste Monster mit KI, Erfahrung, Base- und Job-Level, Tod und Wiederbelebung | 🟡 Glibber-Familie (4 Arten, Zwischengegner), Erfahrung, Level, Umfallen und Aufstehen fertig; weitere Gegner offen |
| 3 | Inventar, Beute, Ausrüstung mit sichtbarer Waffe, Schild und Kopfschmuck, Gewicht; eine kleine Siedlung mit Händler | ✅ Inventar, Ausrüstung, Bodenbeute, Gewicht, Gambila, Marlas Obststand; Hauptstadt Perseia mit Waffenladen (Brom) und Kräuterstube (Selma), Kräuter- und Manatränke |
| 4 | Speichern (Konten, Figuren), mehrere Karten mit Übergängen | 🟡 Konten mit 5 Figuren und Speichern vorbereitet (Anmeldepflicht noch aus); zwei Karten (Lichtung, Perseia) mit Übergang am Südtor; gespeichert wird noch nicht, auf welcher Karte man steht |
| 5 | Erste Klassen (Entwurf + Jobwechsel-Prüfung), Skillbäume | |
| 6 | Gruppen, Chat, Emotes, Handel zwischen Spielern | |
| 7 | Musik und Geräusche, Tageszeit und Wetter | |
| … | Zweite Klassen, Dungeons, Bosse, Gilden | |

## Offene Fragen

- Welt und Setting: Wie heißt die Welt, welche Stimmung, welche Geschichte?
- Die sechs ersten Klassen: Namen, Rollen, Kernfähigkeiten.
- Wie hart soll es sein? (Tempo beim Leveln; Umfallen kostet 1 % EXP zum nächsten Level)
- Monster-Stil: zwischen süß und gruselig (Entwurf in [gegner.md](gegner.md), noch abzunehmen).

## Heiler und ihre Prüfung: Almas Weg

Ort: Laternenkirche im Nordwesten von Perseia. Mutter Isolde nimmt Novizen ab Job-Level 10 an, Bruder
Anselm schickt sie durch die Luke ins Gewölbe. Karten und Zahlen: `shared/src/almasweg.ts`, Regeln:
`server/src/almasweg.ts`. Jede Figur hat ihren eigenen Stand; geschaffte Teile bleiben gespeichert.

1. **Die Flamme tragen:** Feuer durch vier zugige Strecken bringen; Wind im Takt mit Vorwarnung, windstill
   ist es hinter Pfeilern. Angezündete Laternen geben neues Feuer.
2. **Das Krankenlager:** sechs Kranke, vier Tische. Zwölfmal das Richtige bringen, höchstens zwei versäumen.
3. **Die Nacht ohne Morgen:** drei Laternen 70 Sekunden gegen Nebel und Nebelstöße am Brennen halten.

Fertigkeiten nach dem Vorbild klassischer Unterstützerklassen: Heilen, Schutzsegen, Wehrhaft, Segen,
Beschwingen, Bleierne Beine, Gemeinsames Gebet, Läutern, Lichtstrahl (Geschenk zum Jobwechsel),
Laternenschein, Heimweg, Lichttor, Stille Luft. Bewusst noch offen: alles gegen Untote, denn die gibt es
noch nicht.

## Schwertkämpferprüfung: der Brandungslauf

Ein Lauf von West nach Ost über Stege, Planken und Felsen in der Brandung. Wegsteine merken sich den
Fortschritt; wer erwischt wird, landet am letzten erreichten Wegstein.

1. **Brecher:** Fünf Wellenbahnen kreuzen den Weg in festem Takt. Die Welle ist 1,5 s vorher zu sehen.
2. **Gischtlöcher:** Ein Felsplateau mit acht Löchern. Vor jedem Ausbruch brodelt Schaum im Loch,
   und ein heller Rahmen zeigt die Felder in Reichweite (1 Feld rundherum). Dann schießt eine
   Fontäne hoch.
3. **Kreuzsee:** Einzelne Trittsteine durch zwei schmale, schnelle Brecherbahnen, die gegeneinander
   versetzt sind.
4. **Ziel:** Hauke auf dem Felsen im Osten; das Tor dahinter führt zurück nach Brandungswacht.

Klicks auf Stege werden auf Plankenhöhe ausgewertet, nicht auf dem Meeresgrund darunter (sonst landete
das Ziel ein paar Felder versetzt im Wasser).

## Chat

Enter öffnet eine Eingabezeile über der Skillleiste; Enter schickt ab, Esc schließt. Es gibt kein
Chatfenster: Was gesagt wird, steht als Sprechblase über der Figur, 3–12 Sekunden lang je nach
Textlänge. Höchstens 120 Zeichen, höchstens eine Nachricht je 0,7 s.

## Minimap, Weltkarte und kleine Balken

- **Minimap** oben rechts: die aktuelle Karte, halb durchsichtig und ohne Rahmen. Rote Punkte sind
  Ausgänge, weiße Punkte Händler und andere Bewohner, blaue Punkte Gruppenmitglieder, der helle Pfeil
  ist die eigene Figur. Ein Klick öffnet die Weltkarte.
- **Weltkarte** (Knopf in der Leiste oder Taste M): Pergamentraster wie im Planungsentwurf, Norden
  oben. Jedes Feld ist eine Karte in der Farbe ihres Geländes, rote Striche sind Übergänge. Ein Klick
  zeigt rechts Kartenbild, Beschreibung, Gegner, Bosse und Wege.
- **Dungeons** stehen nicht im Raster. Die Karte mit dem Eingang trägt ein kleines Torsymbol; ein Klick
  darauf öffnet den Plan des Dungeons mit allen Ebenen. Ist man selbst darin, öffnet M gleich diesen
  Plan. Anordnung und Texte stehen in `shared/src/atlas.ts`.
- **Kleine Balken:** Unter der eigenen Figur liegt unter dem Lebensbalken ein Manabalken. Die kleinen
  Balken lassen sich in den Optionen ausschalten.

## Neue Gebiete am Moderbruch

- **Käferwald** (Norden): Mooswälzer, Dornwälzer, Panzerkugler, Steinkugler und Kugelkäfer, dazu die
  Bosse Der Alte Wälzer und Der Kugelkönig.
- **Pilzwelt** (Westen): dämmriger Wald aus Riesenpilzen mit Giftling, Leuchtling, Morchling, Hutling
  und Sporling, Boss ist Der Myzelkönig.
- Der Weg nach Süden ist noch versperrt.

## Leistung

Bäume, Büsche, Pilze, Gras und Steinchen werden als Instanzen gezeichnet, aufgeteilt in Kacheln von
10 × 10 Feldern (`client/src/instancing.ts`). So überspringt three.js alles außerhalb des Bildes und des
Schattenausschnitts. Vorher lag über jeder Art eine einzige Hülle so groß wie die Karte, und in jedem
Bild wurden alle Bäume gezeichnet, für den Schatten gleich zweimal. Laubkronen sind Ikosaeder der
Stufe 2 (80 Dreiecke je Ballen statt 320); optisch ist kaum ein Unterschied zu sehen.

| Karte | Dreiecke je Bild vorher | nachher |
|---|---|---|
| Knorrhain | 18,7 Mio. | 1,4 Mio. |
| Perseia | 3,6 Mio. | 0,2 Mio. |
