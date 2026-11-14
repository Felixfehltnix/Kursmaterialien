# Welt-Simulation

Eine Website, auf der dauerhaft eine kleine Welt läuft. Sie beginnt mit nur **zwei** Wesen,
und die beginnen mit **nichts:**
ohne Besitz, ohne Wissen und ohne Sprache. Alles Weitere entsteht von selbst. Sie
verständigen sich zuerst mit Emojis und erfinden mit der Zeit eigene Wörter. Sie haben Ideen,
probieren sie aus und geben weiter, was funktioniert. Sie verlieben sich, bekommen Kinder und
gründen Siedlungen. Besucher schauen nur zu. Es gibt keine Chronik und keine Erklärtexte, nur
die Welt selbst. Sie läuft auch weiter, wenn niemand zusieht.

- **Regeln = Physik:** Die Regeln legen nur fest, was körperlich möglich ist. Dazu gehören die
  Eigenschaften der Materialien (Stabilität, Brennbarkeit, Bindekraft, Nährwert …), Tragegrenzen,
  Arbeitsaufwand sowie Hunger und Müdigkeit. Bauwerke, Werkzeuge und Speisen sind nicht
  vorgegeben, sie entstehen als Ideen.
- **LLM (optional):** Ein kleines lokales Modell über llama.cpp, z. B. Qwen2.5 0.5B Instruct Q4.
  Es liefert die Ideen, die Absichten der Figuren (auch Teilen, Stehlen, Angreifen, Überfälle,
  Frieden), ihre Reaktion auf Unrecht, die Eigenschaften neuer Figuren und die Entscheidung, ob
  jemand seine Liebe gesteht. Ohne LLM übernimmt eine zufalls- und regelbasierte
  Ersatzlogik.
- **Technik:** Node.js und TypeScript, Speicherung in SQLite, WebSockets, HTML5-Canvas mit
  prozeduraler Pixelgrafik, ohne Framework. Ausgelegt für **2 GB RAM und nur CPU**.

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
| `npx tsx scripts/simulate.ts 50000 42` | Welt ohne Server im Schnelllauf simulieren (Ticks, Seed): Ereignisse, Erfindungen, Wörter |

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
| `LOG_EVENTS` | `1` | `0` schaltet das Ereignis-Log (Ideen, Bauten, Geburten …) im Server-Log ab |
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
  main.ts          Start, Tick-Schleife, Speichern, Herunterfahren, /health, /api/wishes
  hub.ts           WebSocket: Snapshot beim Verbinden, Deltas nach jedem Tick, Figurendetails
  persistence.ts   SQLite (Weltzustand als JSON-Dokument)
  static.ts        Auslieferung der Client-Dateien
  sim/             Simulation, ohne Netzwerk und ohne Darstellung, vollständig testbar
    world.ts       Weltzustand, Tick-Ablauf, Deltas, Speichern/Laden
    ai.ts          Wahrnehmung, Entscheidung (Utility-AI + Absicht), körperliche Ausführung
    utility.ts     Bewertung der Aktionen aus Bedürfnissen, Persönlichkeit und Absicht
    needs.ts       Veränderung der Bedürfnisse pro Tick
    physics.ts     Materialeigenschaften: Was funktioniert, und wie gut?
    inventions.ts  Ideen, Erfindungsregister, Lernen durch Zusehen, Vergessen
    language.ts    Entstehende Sprache (Wortschatz, Lautvorlieben, Naming Game)
    society.ts     Projekte, Bauwerke, Siedlungen, Gespräche, Absichten, Liebe, Geburt, Tod, Verfall
    conflict.ts    Groll, Parteinahme, Kampf, Diebstahl, Teilen, Reaktionen, Überfälle, Frieden
    faith.ts       Glaube, Gebete, Wünsche an die Schöpfer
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
- Nach jedem Tick gehen nur Änderungen an die Browser: geänderte Figuren (inklusive Sprech- und
  Gedankenblasen), Bauwerke, Siedlungen, Erfindungen und Rohstofffelder. Details wie
  Bedürfnisse, Wissen, Wörter und Erinnerungen bekommt nur, wer gerade eine Figur ausgewählt
  hat.

## Simulationsmodell

- **Zeit:** Ein Tick entspricht einer Spielminute. Ein Tag hat 240 Ticks (4 Minuten Echtzeit),
  ein Jahr hat 6 Tage (24 Minuten). Nachts wird es dunkel und kühl.
- **Welt:** Eine Inselkarte von 128 × 128 Feldern mit Gras, Wald, Wasser, Fels und Sand. Holz,
  Steine, Fische und Beeren wachsen langsam nach, Fasern gibt es überall auf Gras.
- **Figuren:** Sie haben Bedürfnisse (Hunger, Energie, Einsamkeit, Langeweile, Sinn), eine
  Persönlichkeit (Neugier, Fleiß, Geselligkeit, Melancholie, Reizbarkeit), Besitz, Beziehungen, Erinnerungen,
  Wissen und einen eigenen Wortschatz.
- **Körperliche Fähigkeiten:** Gehen, sammeln, fischen (von Hand mit wenig Erfolg), Beeren
  pflücken, essen, schlafen, reden, nachdenken sowie Bekanntes bauen oder herstellen.
- **Reflexe (Regeln):** Hunger führt zum Essen, Erschöpfung zum Schlafen. Diese Reflexe gehen
  jeder Absicht vor, damit niemand verhungert, während er auf eine Antwort des LLM wartet.
- **Absichten (LLM):** Etwa einmal pro Spieltag wählt jede Figur aus dem, was sie körperlich
  gerade tun könnte, ihr nächstes Vorhaben aus. Die Absicht gibt der Utility-AI einen starken
  Schub. Ohne LLM gilt die beste Bewertung.
- **Ideen (LLM, frei):** Beim Nachdenken oder spontan hat eine Figur eine Idee: ein Emoji, eine Art
  (Bauwerk, Werkzeug, Essen), einen Zweck und Materialien. Erst die Physik entscheidet, ob und wie
  gut das funktioniert. Ein Unterstand aus Beeren stürzt ein 💥, ein Werkzeug ohne Schneide
  taugt nichts ❌. Die Figur merkt das erst beim Ausprobieren.
- **Wirkungen der Physik:** Ein Unterstand bietet besseren Schlaf und ein Zuhause, dort kommen
  Kinder eher zur Welt. Wärme hilft gegen kalte Nächte und fördert Nähe, gekochtes Essen macht
  satter. Dazu kommen Lager (gemeinsamer Vorrat), Stege (bessere Fänge), Werkzeuge (mehr Ertrag,
  bessere Fänge, mehr Tragkraft, Kleidung), Treffpunkte (mehr Zuneigung), Schönes (mehr Sinn)
  und Beete (Beeren).
- **Wissen:** Wer zusieht, wie etwas gebaut wird, lernt es vielleicht. Wer darüber „redet“, gibt
  es weiter, und gemeinsame Wörter helfen dabei sehr. Ungenutztes gerät in Vergessenheit, mehr
  als 12 Erfindungen merkt sich niemand.
- **Sprache:** Am Anfang zeigen die Figuren nur Emojis. Wer kein Wort für etwas hat, erfindet
  manchmal eines aus den eigenen Lauten. Der Zuhörer übernimmt es, erfolgreiche Wörter werden
  stärker und Konkurrenten verschwinden („Naming Game“). Kinder erben Laute und Wortschatz ihrer
  Eltern, getrennte Gruppen bilden Dialekte. Siedlungen heißen nach dem Wort ihrer Gründer für
  „Zuhause“.
- **Freier Wille im Miteinander:** Das LLM wählt Absichten auch gegenüber anderen: Essen
  teilen, jemandem etwas wegnehmen, angreifen, sich versöhnen, wegziehen und neu anfangen,
  einen Überfall auf eine andere Siedlung anführen oder Frieden suchen. Wer Unrecht erleidet,
  entscheidet selbst, ob er verzeiht, sich rächt, den Täter meidet oder Freunde holt.
- **Konflikte entstehen, sie sind nicht vorgegeben:** Beziehungen reichen von −1 (Feindschaft)
  bis +1 (Zuneigung). Groll entsteht durch Diebstahl, Angriffe, Eifersucht und weggeschnappte
  Rohstoffe, und Zeugen ergreifen Partei. Reizbare Figuren grollen stärker und schlagen eher zu.
  Siedlungen sind Gruppen mit eigener Farbe (Banner und Halstuch). Wer in einer fremden
  Siedlung Feinde hat, zieht bei einem Überfall mit. Überfälle führen zu Vergeltung, daraus
  entstehen Fehden und Kriege, bis jemand Frieden sucht.
- **Physik des Kampfes:** Es zählen Kraft (Alter, Energie, Gesundheit) und Waffen. Schilde und
  Palisaden schützen. Waffen, Schilde und Palisaden sind ebenfalls freie Erfindungen. Mutige
  wehren sich, Ängstliche fliehen. Sanftmütige lassen von Besiegten ab, nur bittere
  Feindschaft kämpft bis zum Tod. Tote hinterlassen Gräber.
- **Glaube und Wünsche:** Jedes Wesen glaubt mehr oder weniger an „die Schöpfer“. Manche glauben
  gar nicht. Glaube wird vererbt (manche Kinder lehnen sich dagegen auf), färbt in Gesprächen
  ab, und wer in Not betet, ohne dass sich etwas bessert, beginnt zu zweifeln. Gläubige beten
  🙏, am liebsten an einer Statue oder einem Treffpunkt. Das tröstet sie. Beim Beten äußern
  sie Wünsche: Das LLM formuliert sie als Emojis plus kurze deutsche Umsetzungsidee, ohne LLM
  gibt es Vorlagen passend zur Lage. In der Welt sieht man nur die Gebetsblase. Gesammelt
  werden die Wünsche auf **`/wuensche.html`** (Daten unter `/api/wishes`), gleiche Wünsche
  werden gezählt, und man kann nach Thema filtern. So entsteht eine Ideenliste für die
  Weiterentwicklung.
- **Lebenszyklus:** Zuneigung wächst durch gemeinsame Zeit, dann folgen Partnerschaft und Kinder.
  Die Eigenschaften der Kinder schlägt das LLM vor, sie bleiben aber nahe an denen der Eltern.
  Figuren altern und sterben, die Bevölkerung ist auf 60 begrenzt, und kleine Gemeinschaften
  bekommen Zuwachs durch Wanderer.
- **Verfall:** Verlassene Bauwerke verfallen, leere Siedlungen werden aufgegeben. Erfindungen, die
  niemand mehr kennt, verschwinden.

Die Stellschrauben stehen in `server/sim/config.ts`, `server/sim/physics.ts`
(Materialeigenschaften) und `server/sim/society.ts`.

## Ressourcen

Gemessen auf einem gewöhnlichen x86-Server:

| | Wert |
| --- | --- |
| Rechenzeit pro Tick (45–60 Figuren) | ca. 0,3 ms, mit Versand an Zuschauer etwa 1 ms |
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

**Nach einem Update** mit geändertem Spielstand-Format startet automatisch eine neue Welt.

**Neue Welt:** einmal mit `WORLD_RESET=1` starten oder bei gestopptem Dienst `data/world.db`
löschen.
