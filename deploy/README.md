# Deploy auf game.torpedo-dc.de

Das Spiel läuft als ein Docker-Container auf dem torpedo-dc-Server, hinter dem dort schon
laufenden nginx-proxy (Zertifikat über acme-companion). Vorlage für die Compose-Datei:
[`docker-compose.yml`](docker-compose.yml).

## Ablauf

1. Push auf den Deploy-Branch → GitHub Action [`deploy.yml`](../.github/workflows/deploy.yml):
   Typprüfung, Lint, Tests, dann `git bundle create - HEAD | ssh deploy@<server>`. Der Server
   braucht so keinen Zugang zu GitHub; das private Repo ist kein Problem.
2. Der SSH-Schlüssel darf auf dem Server nur ein festes Skript aufrufen (forced command,
   `/usr/local/sbin/deploy-swift-tuttle`). Das Skript gehört root, liegt außerhalb des Repos und
   - liest das Bundle von stdin, prüft es (`git bundle verify`) und übernimmt es nur per
     Fast-Forward (`git merge --ff-only FETCH_HEAD`) – nach einem Force-Push bricht es bewusst ab,
   - baut das Image (`GIT_REV=$(git rev-parse --short HEAD) docker compose build game`),
   - kündigt den Neustart an (siehe unten) und startet kurz vor Ende des Countdowns den Dienst
     `game` mit dem neuen Image neu,
   - wartet, bis der Docker-HEALTHCHECK „healthy“ meldet; `https://game.torpedo-dc.de/health` nur
     als Warnung mit Wiederholungen (beim ersten Start fehlt noch das Zertifikat),
   - räumt auf: `docker image prune -f` und `docker builder prune -f` (ohne `-a`; die Platte ist knapp).
3. Ändert sich `deploy/docker-compose.yml`, übernimmt der Server die Datei erst, nachdem der Diff
   von Hand angesehen wurde (kein Commit kann so Mounts oder Rechte einschleusen).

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
| `DEPLOY_HOST` | `195.201.90.22` |
| `DEPLOY_SSH_KEY` | privater Teil eines eigenen ed25519-Schlüssels nur für dieses Projekt; der öffentliche Teil steht beim User `deploy` mit `restrict,command=…` |
| `DEPLOY_KNOWN_HOSTS` | `195.201.90.22 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIETK8hUH3ypiX9GZgouiuO7eNe+RKfPNRIHBjREuHfrp` |
