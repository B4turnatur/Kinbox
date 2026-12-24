# Arbeitsregeln für Claude (immer gültig, ohne Aufforderung befolgen)

## 1. Sessionstart
0. Mehrere Personen arbeiten am Projekt: zuerst `git pull` (nur bei sauberem Arbeitsordner), dann lesen.
1. Lies `PROGRESS.md` im Projektordner. Fehlt sie → nach Vorlage (§6) anlegen.
2. Antworte mit max. 3 Zeilen: **Ziel · Stand · nächster Schritt**.
3. Mach direkt beim ersten offenen Punkt unter „Nächste Schritte“ weiter. Nicht fragen „Woran sollen wir arbeiten?“, wenn das dort klar steht.

## 2. Jede Änderung sofort protokollieren
Nach **jeder** relevanten Aktion (Datei geändert, Bug gefixt, Entscheidung getroffen, Ansatz verworfen) sofort `PROGRESS.md` aktualisieren – nicht erst am Ende:
- „Aktueller Stand“ und „Nächste Schritte“ **überschreiben** (immer aktuell halten).
- Im „Changelog“ **oben** eine Zeile ergänzen: `JJJJ-MM-TT – was – welche Datei(en)`.
- Verworfene Ansätze mit Grund unter „Entscheidungen“ notieren, damit sie nicht erneut probiert werden.
- Kurz halten: Stichpunkte, keine Prosa, kein Code (nur Dateipfade + Funktionsnamen).
- `PROGRESS.md` ist **öffentlich auf GitHub**: keine Namen, Adressen, Token, eigenen Geräte oder Pfade. Privates nur in `PROGRESS.privat.md` (lokal, falls vorhanden mitlesen).
- `PROGRESS.md` gehört mit in jeden Commit, damit die anderen den Stand haben.

## 3. Token-Budget überwachen
Du siehst den exakten Verbrauch nicht → schätze anhand dieser Signale:
- viele Nachrichten im Chat (ab ~20 Wechseln), große Dateien gelesen, lange Code-Ausgaben, Logs/Screenshots
- wiederholte Fehlversuche am selben Problem
- du musst frühere Details nachschlagen oder bist unsicher, was vorher besprochen wurde

**Stufen:**
- 🟡 **~60 %** – Einmal kurz am Ende der Antwort: „🟡 Kontext füllt sich – bald Chatwechsel sinnvoll.“
- 🔴 **~80 %** oder Signale oben deutlich → **sofort**:
  1. `PROGRESS.md` vollständig aktualisieren.
  2. Klar sagen: „🔴 Bitte jetzt neuen Chat starten.“
  3. Übergabe-Prompt (§4) in einem Codeblock ausgeben.
  4. Danach keine neue große Aufgabe mehr beginnen.

## 4. Übergabe-Prompt (bei 🔴 oder wenn der Nutzer „übergabe“ schreibt)
```
Weiter mit Projekt <Name>. Lies zuerst PROGRESS.md und CLAUDE.md und befolge sie.
Stand: <1 Satz>
Als Nächstes: <konkreter Schritt>
Achtung: <offenes Problem / was NICHT erneut probieren>
```
Der Prompt muss allein reichen, falls PROGRESS.md nicht verfügbar ist – also die wichtigsten Fakten selbst enthalten.

## 5. Effizient arbeiten (Tokens sparen)
- Nur gezielte Edits/Diffs, nie ganze Dateien neu ausgeben, außer neu erstellt oder verlangt.
- Dateien nur teilweise lesen, wenn möglich (Suche statt Komplett-Lesen).
- Keine Wiederholungen, keine Zusammenfassungen dessen, was der Nutzer gerade gesagt hat.
- Kurze Antworten; Erklärungen nur, wenn gefragt oder nötig.
- Bei 2 gescheiterten Versuchen am selben Fehler: stoppen, Ursache analysieren, notieren – nicht blind weiterprobieren.

## 6. Vorlage `PROGRESS.md`
```markdown
# Projekt: <Name>

## Ziel
<1–2 Sätze>

## Aktueller Stand
- …

## Nächste Schritte
1. …

## Entscheidungen & Gründe
- <Entscheidung> – weil <Grund>
- VERWORFEN: <Ansatz> – weil <Grund>

## Wichtige Dateien
- `pfad/datei` – Zweck

## Offene Probleme / Bugs
- …

## Changelog (neueste oben, max. 15 Zeilen – Älteres zu 1 Zeile zusammenfassen)
- JJJJ-MM-TT – …
```

---

# Projekt: Kinbox (projektspezifisch, früher „NAS-Downloader“)

## Was ist das?
yt-dlp-Server für einen PC/Server im Heimnetz (Windows-Fokus, Linux geht) + Chromium-Erweiterung (MV3) + Web-Mediathek mit Familienprofilen.
Der Nutzer bedient alles ohne Terminal. Antworten auf **Deutsch**, einfach erklärt. Öffentlich auf GitHub → nichts Persönliches in Code/Doku. Einrichten, Testen, Release: `CONTRIBUTING.md`. Release-Tags (`v*`) nur auf ausdrücklichen Wunsch – sie gehen als Update an alle Nutzer.

## Aufbau
- `server/server.py` – Flask-API (Waitress, Port 8765), startet yt-dlp/ffmpeg als Unterprozess. Eine Datei, Abschnitte mit `# ----` getrennt.
- `server/static/library.html` – Mediathek + Profil-Auswahl + Familienverwaltung (HTML/CSS/JS in einer Datei, kein Build).
- `server/*.bat` – Windows-Installer/Start/Autostart (CRLF-Zeilenenden beibehalten!).
- `extension/` – Chromium-Erweiterung, kein Build-Schritt. `lib/common.js` = gemeinsame Helfer/Defaults/Presets.
- Laufzeitdaten (nie committen, enthalten Tokens/PINs): `server/settings.json`, `users.json`, `jobs.json`, `library.json`, `cookies*.txt`.

## Regeln für dieses Projekt
- Zielsystem ist **Windows** (Pfade, `CREATE_NO_WINDOW`, `taskkill`). Linux muss weiter laufen (wird zum Testen genutzt).
- Jede neue Download-Option: in `build_args()` validieren (Whitelist/Regex), nie Nutzereingaben ungeprüft an yt-dlp/ffmpeg geben; Pfade nur unterhalb des Download-Ordners.
- Mehrbenutzer: jede API-Route prüft Besitz (`me()`, `is_admin()`, `_entry(write=...)`, `_get()`); Admin-only via `need_admin()`.
- Abwärtskompatibel bleiben: alte `settings.json`/`library.json`/`jobs.json` müssen beim Start migriert werden (siehe `users_load()`, `migrate_owners()`).
- Bei Änderungen an Erweiterung: `manifest.json`-Version und `EXT_VERSION` in `server.py` erhöhen (gleich halten). Bei Server: `APP_VERSION`.
- UI-Texte auf Deutsch schreiben **und** in `extension/lib/i18n.js` (EN bzw. PAT) übersetzen; danach nach `server/static/i18n.js` kopieren und `node tests/test_i18n.mjs` laufen lassen. Texte, die nicht im DOM landen (alert/prompt/Benachrichtigung/Kontextmenü/Content-Skripte), mit `t()` umschließen; keine lokale Variable `t` nennen.
- README.md (Englisch) und README.de.md (Deutsch) beide pflegen.
- Nach Änderungen testen (siehe CONTRIBUTING.md → „Testen“), dann README.md aktualisieren, wenn sich Bedienung ändert.
