# Deploy auf game.torpedo-dc.de

Das Spiel läuft als ein Docker-Container auf dem torpedo-dc-Server, hinter dem dort schon
laufenden nginx-proxy (Zertifikat über acme-companion). Vorlage für die Compose-Datei:
[`docker-compose.yml`](docker-compose.yml).

## Ablauf

1. Push auf den Deploy-Branch → GitHub Action [`deploy.yml`](../.github/workflows/deploy.yml):
   Typprüfung, Lint, Tests, dann `ssh deploy@<server>`.
2. Der SSH-Schlüssel darf auf dem Server nur ein festes Skript aufrufen (forced command). Das Skript
   gehört root, liegt außerhalb des Repos und
   - holt den Stand nur per Fast-Forward (`git pull --ff-only`),
   - baut das Image (`GIT_REV=$(git rev-parse --short HEAD) docker compose build`),
   - kündigt den Neustart an und wartet ihn ab (siehe unten), dann `docker compose up -d`,
   - prüft `https://game.torpedo-dc.de/health` auf 200,
   - räumt auf: `docker image prune -f` und `docker builder prune -f` (ohne `-a`; die Platte ist knapp).

## Neustart mit Ansage

```sh
docker compose exec game kill -USR2 1
```

Alle Spieler sehen einen Countdown (60 s), dann wird gespeichert und beendet; Docker startet den
Container von selbst neu. Ein zweites Signal während des Countdowns sagt ab.

**Nicht** `docker compose kill -s SIGUSR2 game` verwenden: Docker hält einen per `kill`
angestoßenen Container für „von Hand gestoppt“ und startet ihn dann nicht wieder.

## Gut zu wissen

- Spielstände liegen im Volume `swift-data` (SQLite `swift-tuttle.db`). Vor größeren Änderungen
  sichern, z. B. `docker compose cp game:/data ./backup-$(date +%F)`.
- Der Server schickt alle 25 s ein WebSocket-Ping, damit der Proxy ruhige Verbindungen nicht nach
  60 s trennt. Der Client verbindet sich nach einem Abbruch von selbst neu.
- `/health` antwortet mit `{"ok":true,…}`; das Image prüft das auch selbst (HEALTHCHECK).
- Docker-Logs kürzt der Server nach 14 Tagen. IP-Adressen werden nirgends gespeichert.

## Secrets in GitHub (Repository → Settings → Secrets and variables → Actions)

| Name | Inhalt |
| --- | --- |
| `DEPLOY_HOST` | Adresse des Servers |
| `DEPLOY_SSH_KEY` | privater Schlüssel des Deploy-Users (nur für dieses Skript freigeschaltet) |
| `DEPLOY_KNOWN_HOSTS` | Zeile(n) aus `ssh-keyscan <server>` |
