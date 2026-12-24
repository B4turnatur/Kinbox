# Mitentwickeln

Kurzanleitung für alle, die an Kinbox weiterarbeiten – mit oder ohne Claude Code.

## Mit Claude Code loslegen

1. [Git](https://git-scm.com), [Python](https://www.python.org) (3.10 oder neuer), [Node.js](https://nodejs.org) und [ffmpeg](https://ffmpeg.org) installieren. Claude kann dabei helfen.
2. Projekt holen und den Ordner in Claude Code öffnen:
   ```
   git clone https://github.com/B4turnatur/Kinbox.git
   ```
3. Schreiben: **„Lies PROGRESS.md und CONTRIBUTING.md, richte alles ein und mach weiter.“**

Claude liest `CLAUDE.md` von selbst (Regeln und Aufbau). In `PROGRESS.md` stehen Stand, nächste Schritte und verworfene Ideen. Für Codex gilt `AGENTS.md`.

## Zu mehreren arbeiten

- **Vor dem Anfangen** `git pull`, **danach** committen und pushen – samt `PROGRESS.md`, sonst fehlt den anderen der Stand.
- Größere Änderungen auf einem eigenen Branch mit Pull Request. Kurz absprechen, wer woran sitzt: `server.py` und `library.html` sind je eine große Datei, gleichzeitige Änderungen geben schnell Konflikte.
- **Das Repo ist öffentlich.** Nie committen: Token, PINs, Cookies, `settings.json`, `users.json`, eigene Adressen und Pfade. Private Notizen: `PROGRESS.privat.md` und `CLAUDE.local.md` (beide in `.gitignore`).

## Einrichten und starten

```
python -m pip install "yt-dlp[default]" gallery-dl flask waitress certifi
python server/server.py
```

Danach läuft die Mediathek unter <http://localhost:8765/library>. Mit der Umgebungsvariable `KINBOX_DATA=<Ordner>` liegen Einstellungen und Profile in einem eigenen Ordner – gut für Testdaten.

Erweiterung: `chrome://extensions` → Entwicklermodus → „Entpackte Erweiterung laden“ → Ordner `extension/`. Kein Build-Schritt.

## Testen

Jeder Test ist ein eigenes Skript ohne Testframework; mehrere dürfen gleichzeitig laufen (Git Bash bzw. Linux/macOS):

```
ls tests/*.py  | xargs -P 6 -I{} sh -c 'python {} || echo "FEHLER {}"'
ls tests/*.mjs | xargs -P 6 -I{} sh -c 'node {} || echo "FEHLER {}"'
```

Änderungen an der Oberfläche zusätzlich im Browser ansehen, auch in Handybreite (375 px).

Android (JDK 21 + Android SDK, Pfad in `android/local.properties` als `sdk.dir=…`): `cd android && ./gradlew assembleDebug`. Vom Emulator aus ist der eigene PC `http://10.0.2.2:<Port>`.

## Release

1. `APP_VERSION` in `server/server.py` erhöhen, bei Änderungen in `extension/` auch `version` in `manifest.json` und `EXT_VERSION` in `server/server.py` (beide gleich) – nur mit neuer Nummer erneuert sich die Erweiterung bei den Nutzern.
2. Tests, READMEs (`README.md` Englisch, `README.de.md` Deutsch) und `PROGRESS.md` aktualisieren, committen, pushen.
3. `git tag vX.Y.Z` und `git push origin vX.Y.Z`. Der Tag muss zu `APP_VERSION` passen.

GitHub baut dann exe, Erweiterungs-Zip, Android-App und Docker-Image. **Alle Nutzer bekommen die Version als Update angeboten** – deshalb vorher mit dem Projektinhaber absprechen.

Der Signaturschlüssel der Android-App liegt nur beim Inhaber und in den GitHub-Secrets. Lokal gebaute Debug-Apps lassen sich nicht über die veröffentlichte App installieren.
