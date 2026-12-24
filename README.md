# Swift-Tuttle

Ein ruhiges, klassisches MMORPG im Browser: 2D-Pixelfiguren in einer 3D-Welt, freie Werte und
ein überschaubarer Klassenweg (Novice → erste Klasse → zweite Klasse).

Konzept, Entscheidungen und Fahrplan: [docs/konzept.md](docs/konzept.md)

## Starten (lokal)

```bash
npm install
npm run dev
```

Dann http://localhost:5173 öffnen. Zuerst erstellst du eine Figur (Name, Geschlecht, Körperbau,
Frisur, Haarfarbe); der Browser merkt sie sich für das nächste Mal. Der Spielserver läuft auf
Port 7400, Vite leitet `/ws` dorthin. Mehrere Browser-Tabs sind mehrere Spieler.

**Steuerung:** Linksklick auf den Boden zum Laufen, auf einen Gegner oder eine Übungspuppe zum Angreifen,
auf Marla am Obststand (Nordende des Wegs) zum Handeln.
Linke Maustaste gedrückt halten: Die Figur folgt dem Mauszeiger. Im Sitzen oder mit gedrückter
Shift-Taste dreht ein Klick nur die Blickrichtung: erst den Kopf, beim nächsten Klick den Körper.
`1`–`9` Skillleiste (Tasten änderbar), `X` hinsetzen, `A` Werte, `I` Inventar, `S` Skillbuch, `O` Optionen,
rechte Maustaste Kamera drehen (Doppelklick rechts: zurück zur Startansicht), Mausrad Zoom.

## Weitere Befehle

| Befehl | Zweck |
| --- | --- |
| `npm test` | Tests (Karte, Wegfindung, Kampf, Aussehen, Server-Ablauf) |
| `npm run lint` / `npm run typecheck` | Prüfungen |
| `npm run build` und `npm start` | Produktionsbau: ein Server liefert Spiel und Seite auf Port 7400 |
| `SWIFT_LOGIN=1 npm run dev` | Mit Anmeldung und Figurenauswahl (Konten in der SQLite-Datenbank `data/swift-tuttle.db`, Ordner über `DATA_DIR`; braucht Node 22.13 oder neuer) |
| `npm run build:vorschau:gegner` | Vorschauseite der Gegner (Glibber-Familie) |
| `npm run build:vorschau:raupen` | Vorschauseite der Raupen-Familie (Raupen, Kokon, Falter, Verwandlung) |
| `npm run build:vorschau:beute` | Vorschauseite der Beute der Raupen-Familie und der Borstenkrone |
| `npm run build:vorschau:laden` | Vorschauseite für Glibberschleim, Taler und den Obststand |
| `npm run build:offline` | Einzelspieler-Testversion ohne Server: `dist/offline/swift-tuttle.html` (der Spielserver läuft im Browser) |

## Auf einem Server betreiben

Braucht Node 22.13 oder neuer. Konten und Figuren liegen in `data/swift-tuttle.db` (SQLite; Ordner über `DATA_DIR`).

Einmal einrichten, z. B. als systemd-Dienst `/etc/systemd/system/swift-tuttle.service`:

```ini
[Unit]
Description=Swift-Tuttle
After=network.target

[Service]
WorkingDirectory=/opt/swift-tuttle
Environment=PORT=7400 SWIFT_LOGIN=1 DATA_DIR=/opt/swift-tuttle/data
ExecStart=/usr/bin/node --disable-warning=ExperimentalWarning --max-old-space-size=256 dist/server/src/main.js
Restart=always
KillSignal=SIGTERM

[Install]
WantedBy=multi-user.target
```

Update einspielen:

```sh
git pull && npm ci && npm run build   # neue Version bauen, der Server läuft dabei weiter
npm run neustart                      # Ansage mit Countdown (60 s), dann speichern und beenden
```

systemd startet den Server danach mit der neuen Version neu. Die Browser verbinden sich von selbst
wieder, merken die neue Version, laden neu und spielen mit derselben Figur weiter (die Anmeldung
bleibt 7 Tage gültig). Ein zweites `npm run neustart` während des Countdowns sagt den Neustart ab;
die Dauer stellt `SWIFT_RESTART_SECONDS` ein.

Sicherung im laufenden Betrieb: `sqlite3 data/swift-tuttle.db ".backup sicherung.db"`.

## Desktop-Programm (Windows)

`desktop/` ist eine Electron-Hülle: ein Fenster ohne Browser-Leisten, das das Online-Spiel von
game.torpedo-dc.de lädt. Damit ist das Programm immer auf dem Stand des Servers; neu bauen muss man
es nur, wenn sich die Hülle selbst ändert. Ohne Verbindung zeigt es eine Seite mit „Erneut versuchen“
(probiert es auch alle 15 Sekunden von selbst).

```sh
cd desktop
npm ci
npm start                 # zum Ausprobieren
SWIFT_TUTTLE_URL=http://localhost:5173/?offline npm start   # gegen den lokalen Client
npm run build:win         # Windows: Setup.exe und ZIP nach dist/desktop
```

Der Installer lässt sich nur auf Windows bauen (unter Linux bräuchte er Wine). Das erledigt der
Workflow „Desktop (Windows)“ bei jeder Änderung in `desktop/` oder per Hand unter „Actions“ und legt
die Dateien öffentlich ins Release (feste Links, ohne GitHub-Konto):

- https://github.com/Felixfehltnix/Kursmaterialien/releases/latest/download/Swift-Tuttle-Setup.exe
- https://github.com/Felixfehltnix/Kursmaterialien/releases/latest/download/Swift-Tuttle-Windows.zip Tasten: F11 Vollbild, Strg+R neu laden.

## Aufbau

```
shared/src/   Gemeinsamer Kern: Karte, Wegfindung, Werte, Kampf, Fähigkeiten, Aussehen, Protokoll
server/src/   Autoritativer Spielserver (Tick-Schleife, WebSocket)
client/src/   three.js-Client: Welt, Figuren, Charaktererstellung, Oberfläche
  figure/     Pixel-Renderer der Spielfigur: Gerüst, Haltungen, Schläge, Ausrüstung, Ebenen
docs/         Konzept und Planung
test/         Tests
```
