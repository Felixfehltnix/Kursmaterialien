# Welt-Simulation

Eine Website, auf der dauerhaft eine kleine Welt läuft. Die Figuren starten mit nichts
und entwickeln sich von selbst weiter. Sie sammeln Holz, fischen, erkunden, faulenzen,
verlieben sich, bekommen Kinder und bauen irgendwann Siedlungen und Statuen.
Besucher schauen nur zu. Die Welt läuft auch weiter, wenn niemand zusieht.

- **Server:** Node.js und TypeScript, eine Tick-Schleife, Speicherung in SQLite, WebSockets
- **Client:** statische Seite mit HTML5-Canvas und prozedural gezeichneter Pixelgrafik, ohne Framework
- **LLM (optional):** llama.cpp mit einem kleinen Modell (z. B. Qwen2.5 0.5B Instruct, Q4). Es formuliert
  Gedanken und trifft seltene, große Entscheidungen. Ohne LLM greift eine regelbasierte Ersatzlogik.

Die Anwendung ist für einen kleinen Server mit **2 GB RAM und nur CPU** ausgelegt.

## Schnellstart

```bash
npm install
npm run build
npm start            # http://localhost:3000
```

Zum Entwickeln mit automatischem Neustart des Servers:

```bash
npm run dev
```

Weitere Skripte:

| Befehl | Zweck |
| --- | --- |
| `npm test` | Unit-Tests (Vitest) |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript-Prüfung für Server, Client und Tests |
| `npx tsx scripts/simulate.ts 50000 42` | Welt ohne Server im Schnelllauf simulieren (Ticks, Seed) und Chronik ausgeben |

## Konfiguration

Alle Einstellungen laufen über Umgebungsvariablen. Eine Vorlage liegt unter
`deploy/welt-simulation.env.example`.

| Variable | Standard | Bedeutung |
| --- | --- | --- |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | Adresse des HTTP- und WebSocket-Servers |
| `TICK_MS` | `1000` | Abstand der Ticks in ms (mindestens 100) |
| `SAVE_INTERVAL_MS` | `30000` | Speicherintervall |
| `DATA_DIR` | `data` | Ordner für `world.db` |
| `SEED` | zufällig | Seed für eine neue Welt (gilt nur, solange noch kein Spielstand existiert) |
| `WORLD_RESET` | – | `1` verwirft den Spielstand und erzeugt eine neue Welt |
| `MAX_CLIENTS` | `200` | Höchstzahl gleichzeitiger Zuschauer |
| `LLM_MODE` | `off` | `off`, `llamacpp` oder `openai` |
| `LLM_URL` | `http://127.0.0.1:8080` | Basis-URL der OpenAI-kompatiblen Schnittstelle |
| `LLM_MODEL` | `qwen2.5-0.5b-instruct` | Modellname, der mitgeschickt wird |
| `LLM_API_KEY` | – | Nur für externe APIs |
| `LLM_TIMEOUT_MS` | `20000` | Zeitlimit pro Anfrage, danach greift die Ersatzlogik |
| `LLM_MAX_QUEUE` | `12` | Höchstlänge der Warteschlange |
| `LLM_MAX_TOKENS` | `96` | Maximale Antwortlänge |

`GET /health` liefert den Zustand als JSON: Tick, Bevölkerung, Speicher, Tick- und Speicherdauer
sowie Statistiken des Gedanken-Workers.

## Architektur

```
server/
  main.ts          Start, Tick-Schleife, Speichern, Herunterfahren, /health, /api/chronicle
  hub.ts           WebSocket: Snapshot beim Verbinden, Deltas nach jedem Tick, Figurendetails
  persistence.ts   SQLite (Weltzustand als JSON-Dokument, vollständiges Chronik-Archiv)
  static.ts        Auslieferung der Client-Dateien
  sim/             Simulation, ohne Netzwerk und ohne Darstellung, vollständig testbar
    world.ts       Weltzustand, Tick-Ablauf, Deltas, Speichern/Laden
    ai.ts          Wahrnehmung, Entscheidung (Utility-AI), Ausführung der Aufgaben
    utility.ts     Bewertung der Aktionen aus Bedürfnissen und Persönlichkeit
    needs.ts       Veränderung der Bedürfnisse pro Tick
    society.ts     Bauwerke, Siedlungen, Beziehungen, Geburt, Tod, Krisen, Verfall
    map.ts         Karte, Rohstoffe, Nachwachsen, Kartenerzeugung per Seed
    pathfinding.ts A* auf dem Gitter
    rng.ts         Zufallsgenerator mit Seed (sfc32), Zustand speicherbar
  llm/             Gedanken-Worker: Client, Prompts, robuster Parser, Warteschlange
client/            Canvas-Renderer, Seitenleiste, WebSocket-Client
shared/types.ts    Gemeinsame Typen und Nachrichtenformate
test/              Unit-Tests
deploy/            systemd-Dienste, Umgebungsvorlage, nginx-Beispiel
```

**Grundsätze**

- Die Simulation ist die einzige Instanz, die den Zustand ändert. Antworten des LLM landen in
  einem Eingangskorb und werden erst im nächsten Tick angewendet.
- Sämtlicher Zufall läuft über einen Generator mit Seed. Bei gleichem Seed läuft die Welt
  identisch ab, auch nach Speichern und Laden. Die Tests prüfen das.
- Nach jedem Tick gehen nur Änderungen an die Browser: geänderte Figuren, Bauwerke, Siedlungen,
  Rohstofffelder und neue Chronik-Einträge. Details wie Bedürfnisse, Beziehungen und
  Erinnerungen bekommt nur, wer gerade eine Figur ausgewählt hat.

## Simulationsmodell

- **Zeit:** Ein Tick entspricht einer Spielminute. Ein Tag hat 240 Ticks (4 Minuten Echtzeit),
  ein Jahr hat 6 Tage (24 Minuten). Ein Leben dauert damit etwa einen Tag Echtzeit. Nachts wird
  es dunkel, die Figuren schlafen und die Feuerstellen leuchten.
- **Welt:** Eine Inselkarte von 128 × 128 Feldern mit Gras, Wald, Wasser, Fels und Sand. Bäume,
  Fische, Steine und Beerensträucher wachsen langsam nach.
- **Figuren:** Sie haben Bedürfnisse (Hunger, Energie, Einsamkeit, Langeweile, Sinn), eine
  Persönlichkeit (Neugier, Fleiß, Geselligkeit, Melancholie), ein Inventar, Beziehungen und ein
  kurzes Gedächtnis.
- **Alltag (Utility-AI):** Jede Aktion bekommt eine Bewertung, etwas Zufall kommt dazu. Die Figur
  plant die beste machbare Aktion und führt sie aus. Zur Auswahl stehen: wandern, erkunden, Holz
  und Steine sammeln, fischen, Beeren pflücken, essen, schlafen, reden, nichts tun und bauen.
  Monotonie macht eine Tätigkeit mit der Zeit unattraktiver.
- **Fortschritt:** Zuerst entsteht eine Feuerstelle, dann eine Hütte, dann ein Lager (gemeinsamer
  Vorrat) und ein Steg (besserer Fang). Ab 3 Bauwerken nah beieinander entsteht eine Siedlung mit
  Namen. Wächst sie und besteht lange genug, folgt eine Statue. Ist eine Siedlung groß geworden,
  ziehen neugierige junge Paare als Pioniere los und gründen anderswo einen neuen Ort.
- **Beziehungen:** Gemeinsame Zeit erhöht die Zuneigung, am Feuer stärker. Ab einem Schwellwert
  folgt ein Liebesgeständnis und eine Partnerschaft. Paare mit Zuhause bekommen Kinder. Die
  Kinder erben eine Mischung der Persönlichkeiten ihrer Eltern mit leichter Mutation.
- **Lebenszyklus:** Figuren altern und sterben, die Bevölkerung ist auf 60 Figuren begrenzt.
  Kleine Gemeinschaften bekommen gelegentlich Zuwachs durch Wanderer. Eine leere Welt wird neu
  besiedelt.
- **Verfall:** Verlassene Bauwerke verfallen, leere Siedlungen werden aufgegeben. Deshalb bleibt
  die Zahl der Bauwerke auch im Dauerbetrieb begrenzt (in Langzeitläufen etwa 50).
- **LLM-Momente:** Verlieben, Lebenskrise, Statuen-Widmung, Namen für Kinder und Siedlungen sowie
  gelegentliche Tagebucheinträge. Für jede Anfrage berechnet die Simulation vorab eine
  regelbasierte Ersatzantwort. Während die Figur auf eine Antwort wartet, geht ihr Alltag weiter.

Die Stellschrauben stehen in `server/sim/config.ts` (Kartengröße, Tageslänge, Alter,
Bevölkerungsgrenze) und `server/sim/society.ts` (Baukosten, Verfall).

## Ressourcen

Gemessen auf einem gewöhnlichen x86-Server:

| | Wert |
| --- | --- |
| Rechenzeit pro Tick (45–60 Figuren) | ca. 0,1–0,3 ms, mit Versand an 20 Zuschauer unter 1 ms |
| Node-Prozess (RSS) | ca. 75 MB, Obergrenze per systemd 400 MB |
| Datenrate pro Zuschauer | ca. 2–4 KB/s (Snapshot beim Verbinden ca. 60 KB) |
| Lebende Simulationsdaten (Heap nach GC) | unter 15 MB |
| Spielstand in SQLite | ca. 150–200 KB |
| llama.cpp mit Qwen2.5 0.5B Q4_K_M, Kontext 1024 | ca. 500–700 MB |

Zusammen bleibt reichlich Luft unter 2 GB. Der Node-Prozess startet mit
`--max-old-space-size=256`, die systemd-Dienste setzen zusätzlich harte Speichergrenzen.

## Deployment (Debian/Ubuntu mit systemd)

1. **Node.js LTS** installieren (z. B. über NodeSource oder die Paketquellen der Distribution).
   Zum Bauen von `better-sqlite3` braucht man notfalls `build-essential` und `python3`.
   Für gängige Plattformen gibt es aber fertige Binärpakete.

2. **Benutzer und Code**
   ```bash
   sudo useradd --system --create-home --home-dir /opt/welt-simulation welt
   sudo -u welt git clone <repo-url> /opt/welt-simulation
   cd /opt/welt-simulation
   sudo -u welt npm ci
   sudo -u welt npm run build
   sudo -u welt npm prune --omit=dev
   sudo -u welt mkdir -p data
   ```

3. **Konfiguration**
   ```bash
   sudo cp deploy/welt-simulation.env.example /etc/welt-simulation.env
   sudo nano /etc/welt-simulation.env   # z. B. LLM_MODE=off, wenn (noch) kein Modell läuft
   ```

4. **llama.cpp (optional)**
   ```bash
   sudo apt install -y build-essential cmake git
   sudo git clone https://github.com/ggml-org/llama.cpp /opt/llama.cpp
   cd /opt/llama.cpp && sudo cmake -B build -DGGML_NATIVE=ON && sudo cmake --build build -j --target llama-server
   sudo mkdir -p /opt/models
   # Modell herunterladen, z. B. qwen2.5-0.5b-instruct-q4_k_m.gguf von Hugging Face (Qwen/Qwen2.5-0.5B-Instruct-GGUF)
   sudo chown -R welt:welt /opt/models
   ```
   Pfade und Threads stehen in `deploy/llama-server.service`.

5. **Dienste einrichten**
   ```bash
   sudo cp deploy/welt-simulation.service /etc/systemd/system/
   sudo cp deploy/llama-server.service /etc/systemd/system/   # nur mit LLM
   sudo systemctl daemon-reload
   sudo systemctl enable --now llama-server                   # nur mit LLM
   sudo systemctl enable --now welt-simulation
   journalctl -u welt-simulation -f
   ```

6. **Reverse-Proxy und HTTPS:** Ein Beispiel für nginx mit WebSocket-Weiterleitung liegt in
   `deploy/nginx.conf.example`. Mit Caddy reicht `reverse_proxy 127.0.0.1:3000`.

**Aktualisieren:** `git pull && npm ci && npm run build && npm prune --omit=dev && sudo systemctl restart welt-simulation`.
Beim Stoppen speichert der Server die Welt, sie läuft danach dort weiter, wo sie war.

**Sicherung:** Es genügt, `data/world.db` zu kopieren. Im laufenden Betrieb geht das am besten
mit `sqlite3 data/world.db ".backup backup.db"`.

**Neue Welt:** einmal mit `WORLD_RESET=1` starten oder bei gestopptem Dienst `data/world.db`
löschen.
