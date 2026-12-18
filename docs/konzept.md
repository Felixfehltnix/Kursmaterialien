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

- **2D auf 3D:** Figuren und Monster sind Pixel-Sprites (Ansicht vorn, Seite, hinten; Seite
  gespiegelt), die immer zur Kamera zeigen. Karten sind 3D: Gelände mit Pixel-Textur,
  Low-Poly-Bäume, Steine, Wasser.
- **Kamera:** fester Neigungswinkel (ca. 53°), drehbar mit der rechten Maustaste, Zoom per Mausrad.
- **Grafiken entstehen im Code.** Sprites und Texturen werden prozedural gezeichnet
  (`client/src/sprites.ts`, `client/src/world.ts`). Dadurch lassen sich Farben, Ausrüstung und
  Varianten frei kombinieren.

## Fortschritt

| Stufe | Job-Level | Danach |
| --- | --- | --- |
| Novice | 1–10 | Wahl der ersten Klasse |
| Erste Klasse | 1–50 | ab Job-Level 40 Wechsel möglich |
| Zweite Klasse | 1–50 | Ende des Klassenwegs |

- Base-Level bis 99, getrennt vom Job-Level.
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

## Kampf (Stand Meilenstein 1)

- Klicken zum Angreifen, danach automatische Schläge im Takt des Angriffstempos.
- Trefferchance aus HIT gegen FLEE (5–95 %), kritische Treffer ignorieren die Verteidigung.
- Schaden schwankt um ±10 %, Verteidigung wird abgezogen, mindestens 1.
- Novice-Fähigkeit **Wuchtschlag**: 160 % Schaden für 6 SP.
- Hinsetzen verdoppelt die Erholung.
- Geplant: Elemente, Größen, Rassen, Statuseffekte, Fundstücke in Sockeln.

## Technik

- **TypeScript** überall. Gemeinsamer Kern in `shared/` (Karte, Wegfindung, Werte, Kampf,
  Protokoll), den Server und Client gleichermaßen nutzen.
- **Server:** Node.js, autoritativ mit fester Tick-Schleife (50 ms) und WebSockets. Clients
  schicken nur Wünsche (laufen, angreifen), der Server entscheidet.
- **Client:** three.js im Browser, gebaut mit Vite.
- **Karten** werden aus einem Seed erzeugt. Server und Client berechnen sie identisch, nur der
  Seed wird übertragen.
- Läuft vorerst nur lokal. Ein späterer Server braucht wenig Leistung, solange es kein lokales LLM gibt.

## Fahrplan

| Meilenstein | Inhalt | Stand |
| --- | --- | --- |
| 1 | Waldkarte mit Weg, Lichtung und Weiher; Laufen; Übungspuppen; Novice-Angriffe; Werte verteilen | ✅ |
| 2 | Erste Monster mit KI, Erfahrung, Base- und Job-Level, Tod und Wiederbelebung | |
| 3 | Inventar, Beute, Ausrüstung, Gewicht; eine kleine Siedlung mit Händler | |
| 4 | Speichern (Konten, Figuren), mehrere Karten mit Übergängen | |
| 5 | Erste Klassen (Entwurf + Jobwechsel-Prüfung), Skillbäume | |
| 6 | Gruppen, Chat, Emotes, Handel zwischen Spielern | |
| 7 | Musik und Geräusche, Tageszeit und Wetter | |
| … | Zweite Klassen, Dungeons, Bosse, Gilden | |

## Offene Fragen

- Welt und Setting: Wie heißt die Welt, welche Stimmung, welche Geschichte?
- Die sechs ersten Klassen: Namen, Rollen, Kernfähigkeiten.
- Wie hart soll es sein? (Erfahrungsverlust beim Tod, Tempo beim Leveln)
- Monster-Stil: niedlich, unheimlich, beides je nach Gebiet?
