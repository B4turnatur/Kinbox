# Projekt: Kinbox (früher NAS-Downloader)

> Diese Datei ist **öffentlich** auf GitHub. Nichts Persönliches eintragen (Namen, Adressen, Token, eigene Geräte und Pfade).
> Private Notizen gehören in `PROGRESS.privat.md` (bleibt lokal, steht in .gitignore).

## Ziel
yt-dlp auf einem PC/Server zu Hause, bedient per Browser-Erweiterung, Web-Mediathek und Handy-Teilen – mit eigenem Bereich für jedes Familienmitglied.

## Aktueller Stand
- Version **4.4.8** (Erweiterung 4.4.8) ist veröffentlicht: exe, Erweiterungs-Zip, apk und Docker-Image. `main` = Stand des Releases plus Doku. Neu gegenüber 4.4.6: Trennlinie je Monat in der Mediathek (4.4.7), Knopf „Eigene Farbe“ ohne Farbstreifen am Rand (4.4.8).
- **In Arbeit: 4.5.0** auf Branch `v4.5.0` (noch kein PR, nicht veröffentlicht): Anmeldungen mitgeben – die Erweiterung gibt auf Wunsch die Anmeldung bei Instagram, TikTok, X, Reddit und Facebook an den Server und hält sie aktuell.
- Fertig und in Benutzung: Server, Mediathek, Erweiterung, Android-App, Docker-Paket, Windows-exe mit Einrichtungsfenster, Selbstupdate.
- 4.1.1 am echten Handy, in der installierten Erweiterung und mit echten YouTube-/TikTok-Links geprüft: passt.
- Alle Tests in `tests/` sind grün.
- Funktionsübersicht: `README.de.md`. Was wann kam: Changelog unten + `git log`.

## Nächste Schritte
0. **4.5.0 veröffentlichen** (nur auf ausdrücklichen Wunsch). Danach am echten Konto prüfen: Schalter „Instagram“ an, privates bzw. geschütztes Bild laden, neu anmelden, nochmal laden (bisher nur mit erfundener Anmeldung in Chrome geprüft; Brave nicht).
0. **Neues Menü auf echtem TikTok/Instagram/X/Reddit prüfen** (bisher echtes YouTube, die anderen nur nachgestellt).
0. **Startton am echten Handy anhören** (bisher Emulator: spielt beim Kaltstart, Logo landet auf dem Schlag; der tiefe Schlag kann auf kleinen Lautsprechern schwach sein).
0. **Erweiterungs-Update mit Server auf einem NAS prüfen:** Server auf 4.4.8 bringen, dann muss die ältere Erweiterung (ab 4.4.2) sich per „Aktualisieren“ selbst erneuern (erster echter Durchlauf). Fragt der Browser wirklich nach „bei jedem Besuch“? In Brave vorher den Schalter für die Ordnerauswahl einschalten.
0. **An der echten Kinbox.exe prüfen:** Ordner `Erweiterung` erscheint (seit 4.4.0), Erweiterung einmal daraus laden, beim nächsten Update kommt sie von selbst mit (bisher in Chrome mit nachgestelltem Ordner geprüft; Inhalt der veröffentlichten exe geprüft, nicht gestartet). Außerdem „Nur ein Stück laden …“ auf echtem YouTube anklicken.
0. **Neue Erweiterung im Alltag prüfen** (Nutzer wollte vor dem Release nicht testen): Knöpfe auf echtem TikTok/Instagram/X/Reddit, Abo und Sammlung mit der echten Mediathek. YouTube-Seite wurde in Chrome angesehen.
0. **Rückmeldung zur neuen Webseite** mit der echten Mediathek am PC abwarten (bisher nur Testdaten).
1. **App-Update auf echtem Handy prüfen:** mit installierter 3.26.0 muss die App 4.4.8 selbst anbieten, sobald der Server auf 4.4.8 ist (bisher Emulator mit Debug-Schlüssel; Server liefert die echte APK aus, Signatur wie 3.25.1).
2. **GitHub-Seite:** Vorschaubild für geteilte Links (Social Preview) und Kurzbeschreibung/Themen des Repos kann nur der Besitzer in den Einstellungen setzen (Bild liegt fertig vor).
3. **Am echten Gerät prüfen** (bisher nur im Browser/Emulator): Profilbild hochladen, Clips wischen, Mini-Player, Leiste unten, Profil-Seite, Download-Seite mit Link-Vorschlag, PIN-Tastatur und Startanimation (auch älteres Android), Zwei-Finger-Zoom, Vollbild, Untertitel-Menü – im Handy-Browser und in der Android-App; dazu Firefox/Safari.
4. **Mit echten Seiten prüfen:** liefert yt-dlp bei YouTube/TikTok Hashtags (`tags`/`desc`)? Online-Untertitel bei YouTube? Knöpfe der Erweiterung auf echtem YouTube/TikTok/Instagram?
5. Ideen, noch nicht begonnen: Download-Seite (Fortschritt im Knopf, zuletzt geladen, größere Vorschau), Benachrichtigungen (ntfy/Telegram, braucht erst ein Konzept, s. u.), Kinderprofil, stilles Teilen in der Android-App, `.bat`-Texte und Server-Konsole zweisprachig, Jellyfin-Anbindung, Pflicht-PIN fürs Admin-Profil.

## Entscheidungen & Gründe
- Änderungen sammeln sich auf einem Branch je Version; ein PR erst beim Veröffentlichen, reine Doku direkt auf `main` – weil jeder PR allen Beobachtern Mails schickt. Commits, PRs und Release-Texte auf Englisch.
- GitHub-Seite: Bilder als WebP in `docs/images/` (`<name>-en/-de`), Videos und bewegte Vorschau auf dem eigenen Branch `media` – weil sonst jeder Klon 25 MB größer wird. Der Link geht über cdn.jsdelivr.net, weil GitHub selbst mp4 nur zum Herunterladen anbietet; der Link nennt den genauen Commit von `media`, weil der Branch-Name dort lange die alte Fassung liefert. Neues Video = neuer Commit auf `media` (nicht überschreiben), Link in beiden READMEs anpassen. Beispielinhalt nur freie Filme der Blender Foundation (Quelle steht unter „License“), nie Windows-Hintergründe oder fremde Bilder. Video ohne Musik (Nutzerwunsch).
**Allgemein**
- Anmeldungen (`lib/logins.js`, `/api/logins/<Seite>`): je Profil eine Datei `cookies-<Profil>.txt`, nie für andere Profile, Vorrang vor der gemeinsamen `cookies.txt` (je Seite ganz, Konten nie gemischt); ab Werk aus, Erlaubnis `cookies` erst beim Einschalten; Schalterstand nur auf dem PC (`storage.local`). Seitenliste steht doppelt (`LOGIN_SITES` in server.py und logins.js, Test vergleicht).
- VERWORFEN: YouTube-Anmeldung mitgeben – weil Google Konten sperren kann, mit denen heruntergeladen wird; dafür bleibt der Upload von Hand.
- Aufbau der Webseite (`user.look.layout`: `side`/`kino`/`legacy`, leer = `side`): jedes Bedienteil gibt es nur einmal, `kbPlace()` setzt es um, Aussehen im CSS unter `[data-layout]`. Unter 901 px und in der App immer `legacy`. Neue Teile im Kopf in `PLACES` für alle drei eintragen.
- Reiterwechsel: `markNav()` lässt eine Markierung (`.navglide`) gleiten; im Kino schiebt `pageTurn()` die ganze Seite per View Transition, Richtung aus `navPlace()`, Tempo in `TURN` und im CSS (0,7 s mit sanftem Anfang und Ende; 0,52 s war dem Nutzer zu hektisch, 0,95 s zu langsam). Kopf (`.bar`) und Mini-Player stehen still. `view-transition-name` nur während des Wechsels (`.kb-turn`), sonst verliert das Menü seine Unschärfe. Legacy bleibt ohne.
- Kino: Reiter „Sammlungen“ (`scope` = `colls`, nur im Browser; Daten kommen vom Bereich `home`) mit Kacheln (`drawTiles()`); Favoriten und einzelne Sammlungen gehören zu diesem Reiter. „Auswählen“ steht dort neben dem Seitentitel (`#pageSel`).
- Erweiterungs-Fenster am PC: Rahmen in `lib/shell.js` + `shell.css`, alles unter `[data-layout]` (setzt `theme.js`, nicht in der App). Aufbau, Stil und Farbe kommen per `syncLook()` aus dem Profil. Die App nutzt dieselbe `popup.html` und muss pixelgleich bleiben: neue Teile nie in `ui.css`, immer hinter `[data-layout]` bzw. `!inApp`.
- „In Sammlung“: Auswahl liegt in `storage.session` (bis Browser-Ende), nie in den gespeicherten Standards; Name steht auch auf dem Herunterladen-Knopf. Server ohne `GET /api/collections` (bis 4.2) → Zeile bleibt weg.
- Knöpfe auf Webseiten: Farben und Menü gemeinsam in `content/ui.js` + `content/kb.css`, Lage in `youtube.css`/`social.css`. Gewählte Sammlung (`storage.session`) gilt auch für Knöpfe, Rechtsklick und Tasten; gelöschte Sammlung → Download trotzdem, ohne Sammlung (`quickQueue()`).
- Abonnieren im Fenster: `/api/info` nennt den Kanal (`channel_link()`, nur YouTube/TikTok), Vorlage folgt der gewählten Art (`subPreset()`), immer nur neue Videos.
- Drei Entwürfe gezeigt; „Kacheln“ (Mosaik) nicht genommen.
- WebView vergrößert bei geänderter Android-Schriftgröße kleine und große Schrift verschieden stark: Größen nachmessen (`getBoundingClientRect`), nie `getComputedStyle().fontSize` weiterrechnen.
- Startton ist seit 4.4.4 eine Datei (`startton.mp3`, selbst berechnet mit `branding/startton.py`, keine fremden Rechte); der frühere Web-Audio-Ton war zu dünn. Darf der Ton nicht sofort spielen, läuft die kurze stille Animation. Auf der Webseite bleibt er meist still, weil Browser Ton ohne Antippen sperren. In Brave geprüft: Steht „Ton“ in den Website-Einstellungen auf „Zulassen“, spielt er ohne Klick.
- Seit 4.0 gemeinsame Bausteine in `theme.css`: `.switch` (Zeile mit Schalter rechts), `.prow` (Zeile mit Wert und Pfeil), `.plist`/`.pbox`, Felder als Pillen. Neue Seiten damit bauen, nicht eigene Varianten.
- Seit 4.0 eine Auswahl statt Kacheln + Qualität + Presets: `choicesFor()` in popup.js (`set`/`on`/`over`). Eingebaute Presets gibt es nur noch für die Knöpfe auf Webseiten.
- Gewählte Farbe unverfälscht: `--accent` für Flächen, `--accent2` für Symbole (nur bei zu wenig Kontrast angepasst), `--on` für Schrift darauf, alles in `theme.css` berechnet. VERWORFEN: Farbton im Verlauf drehen und Symbole aufhellen – Rot wurde dadurch Orange bzw. Lachs.
- Stil `clean` („Schlicht“) = Tiefschwarz für OLED, immer dunkel, Flächen ohne Rahmen, Gewähltes gefüllt.
- Stil `gradient` („Verlauf“): zweite Farbe als `look.accentB` im Profil, leer = eine Farbe; im CSS `--accent-b`, `--on-b`. VERWORFEN: `oklch(from color-mix(…))` – kann die WebView von Android 15 nicht, die ganze Regel fällt dann weg.
- Schalter und Auswahl gelten sofort, „Speichern“ nur bei Textfeldern. Strengeres Aufräumen fragt vorher nach.
- Knöpfe sind Pillen (`border-radius: var(--round)`), nur die Stile Clean/Papier/Terminal begrenzen die Rundung; Kacheln und Formularfelder bleiben eckiger.
- Flask + Waitress statt FastAPI – weniger Abhängigkeiten, läuft auf Windows ohne Build. yt-dlp als Unterprozess statt Python-API – Abbrechen per `taskkill`, Updates ohne Code-Neustart.
- Kein Build-Schritt für Mediathek und Erweiterung (reines HTML/CSS/JS).
- Übersetzung per Wörterbuch DE→EN + MutationObserver (`i18n.js`) statt Schlüsseln überall – kleiner Umbau, Server-Fehlertexte werden mit übersetzt.
- Icons als SVG-Sprite, Design per CSS-Variablen + `data-style`; Aussehen liegt pro Profil auf dem Server.
- Erweiterung aktualisiert sich seit 4.4 selbst (vom Nutzer gewünscht): exe bringt sie mit, `ext_sync()` hält `Erweiterung/` neben der exe aktuell (`manifest.json` zuletzt), `selfUpdate()` in background.js startet neu, wenn kein Kinbox-Fenster offen ist. `kinbox-server.json` im Ordner nennt nur die Adresse, nie den Token. Erstes Laden bleibt Handarbeit (Chrome erlaubt es nicht anders); Entwicklermodus muss an bleiben. VERWORFEN: Chrome Web Store (YouTube-Downloader werden abgelehnt), Registry-/Richtlinien-Tricks, `key` im Manifest (neue ID, Einstellungen weg).
- Server auf NAS/anderem PC: Erweiterung schreibt ihre Dateien selbst (File System Access, `lib/selfup.js`): Ordner einmal wählen, Probe-Datei beweist, dass es der eigene ist, Zip kommt immer vom GitHub-Release (nie vom Server, der nennt nur die Versionsnummer). Chrome prüft jede geschriebene .js einzeln (0,7–11 s) → nur Geändertes, gleichzeitig, `manifest.json` zuletzt. Mit dauerhafter Erlaubnis macht es `fetchUpdate()` in background.js ohne Klick. Eigener Tab nötig: das Fenster schließt sich beim Ordner-Dialog. Ordner unter AppData sperrt Chrome.
- VERWORFEN: PWA mit Share-Target (braucht HTTPS).

**Profile & Sicherheit**
- Token pro Person statt Benutzername/Passwort; PIN nur für die Profil-Auswahl. Admin behält den Hauptordner, andere bekommen `download_dir/<Name>`.
- Token der Erweiterung bleibt in `storage.sync`. VERWORFEN: nur `storage.local` – das Löschen aus sync wird auf alle PCs übertragen, dort fehlte dann der Token.
- Profilbild wird im Browser zugeschnitten (Canvas), Server kodiert nur neu – keine neue Abhängigkeit. HEIC wird mit klarer Meldung abgelehnt. Emoji bleibt als Rückfall gespeichert.
- VERWORFEN (vorerst): ntfy/Telegram – Server müsste an frei eingebbare Adressen senden (SSRF); höchstens mit Adresse nur vom Admin.
- Übersprungen: `host_permissions <all_urls>` einschränken (zu riskant). Offen: Token steht in Mediathek-/Datei-URLs (bräuchte kurzlebige Links oder Cookie).

**Download**
- Eigener Name wird erst nach dem Laden gesetzt (`place_named()`, eigener Arbeitsordner). VERWORFEN: Name in die yt-dlp-Vorlage – `%`, `$`, `~` würden ausgewertet und Vorhandenes überschrieben.
- Ausschnitt (`--download-sections`): ffmpeg lädt selbst, YouTube lehnt dabei einzelne Abrufe zufällig ab (gemessen: 1 von 8); ffmpeg meldet das nur als Zahl → `ffmpeg_http()` übersetzt, bis zu 6 Versuche mit 2 s Pause (`CUT_WAIT`). Ausschnitt bekommt eigenen Dateinamen, Titel und echte Länge (`cut_of()`), sonst überschriebe er das ganze Video.
- `-S`: Auflösung vor Codec vor fps – eigene Felder stehen bei yt-dlp vor dem Standard; Codec vorn hätte H.264-360p über VP9-1080p gestellt.
- Einzelvideos mit `--force-overwrites` – sonst überspringt yt-dlp still und die alte (schlechte) Datei bleibt.
- TikTok: Standard = Originalton; reine Musikspur (`audio`) ausgefiltert, nur per `musicOnly`. Sounds über die öffentliche Einbettungsseite `/embed/music/<Nr>`.
- Fotos über gallery-dl, Server fällt automatisch darauf zurück (yt-dlp kann keine Bild-Posts). Profil-Link lädt nicht von selbst das Profilbild.
- Cookies werden pro Auftrag kopiert – yt-dlp schreibt sie zurück (sonst Errno 13).
- Auto-Wiederholen im selben Auftrag; endgültige Fehler (privat, gelöscht …) nicht. Teil-Erfolg = „finished“ mit Hinweis in `error`.
- Tempolimit = Obergrenze pro Download, dann nur eine Verbindung. Speicherplatz-Wächter lehnt neue Aufträge ab, bricht keine laufenden ab.
- Handy-Download: Fortsetzen nur mit `If-Match`, kein `Accept-Ranges` – Samsungs DownloadManager hing sonst endlos. App lädt selbst. VERWORFEN: Android-DownloadManager (2 Versuche gescheitert).

**Mediathek & Player**
- Mini-Player = dasselbe `<dialog>` nicht-modal; Video in ein anderes Element verschieben unterbricht die Wiedergabe.
- Eigene Steuerleiste außerhalb von `#media`, Vollbild auf `#stage` (sonst kommt die Browser-Leiste).
- Spul-Vorschau als fertiges Bildraster per ffmpeg; Untertitel beim Abruf nach WebVTT; Position pro Person auf dem Server.
- Sammlungen/Favoriten pro Person in users.json; Dateien werden nie verschoben. Bearbeiten = normaler Auftrag, Ergebnis immer neue Datei.
- VERWORFEN: KI-Bildersuche mit CLIP (606 MB–2 GB Modell); nicht erneut vorschlagen. Sprach-KI zum Einordnen. Overlay über anderen Apps.
- Logo = K mit Download-Pfeil („Electric“), Quelle `branding/concepts/concept-e-electric.svg`; `logo.svg` in `extension/` und `server/static/` ist eine Kopie. 16/32 px ohne Leuchten und mit größerem K. Stile Papier/Terminal zeigen das K einfarbig (`icons.svg#logo`). Konzepte A–D nicht genommen.
- VERWORFEN (Logo): K mit Play im Arm, Box mit Klappen + Play, Popcorn mit Streifen.

**Windows/exe/Android/Docker**
- VERWORFEN: PowerShell für Verknüpfungen/Update-Helfer – Defender stuft es als Trojaner ein; stattdessen winreg + `os.replace`.
- exe startet sich selbst nur mit `PYINSTALLER_RESET_ENVIRONMENT=1` (sonst wird der Entpack-Ordner gelöscht); lädt ffmpeg/deno/yt-dlp beim ersten Start; certifi für Downloads.
- waitress kann einen Port unter Windows doppelt binden – nach Update warten, bis der alte Prozess weg ist.
- `.bat` haben CRLF: nur per Python/Editor ändern, nicht per msys-`sed -i`.
- `APP_VERSION` muss dem Tag entsprechen – sonst bietet das Selbstupdate endlos dieselbe Version an.
- App-Update: Server bietet immer die APK **seiner eigenen** Version an (`/api/android`), nicht die neueste – so passen App und Server zusammen. App prüft Paketname + Version, Android die Signatur. Installieren über PackageInstaller-Session; `CLEAR_TASK` nötig, sonst kommt nach einem Abbruch nur die alte Einstellungsseite nach vorn. Beim Teilen aus anderen Apps wird nicht gefragt.
- Download-Seite: drei Kacheln (`setKind()`/`kindOf()` = mode + convert.type), Rest unter „Mehr Optionen“; Auswahl bis zum Schließen gemerkt (`recall()`/`remember()`, App: sessionStorage, Erweiterung: storage.session). Gilt für App und Erweiterung.
- Kopierter Link: App fragt nur die Beschreibung der Zwischenablage ab (`clipLink()`), gelesen wird erst beim Antippen – VERWORFEN: automatisch einfügen, weil Nutzer lieber gefragt wird.
- Warteschlange in Gruppen, Fehler kurz (`splitError()` trennt den Text von `explain()`), Rest unter „⋯“.
- Design gehört zum Profil (`user.look` auf dem Server): Popup/Einstellungen übernehmen es per `syncLook()` aus `/api/ping`, die App zusätzlich sofort über `window.kbProfile` → `nav.js` → `Box.adopt()`. Darüber läuft auch „Profil wechseln“/neuer Token für die ganze App.
- Alle Einstellungen liegen unter Profil (`#setDlg`, Übersicht + Unterseiten, Zurück über `history.state.set`); in der App führt „App & Verbindung“ zu `options.html`. Server weg → „Profil“ öffnet direkt `options.html`.
- PIN: „Falsche PIN“ trotz richtiger PIN (bis 3.27.1) kam vom Doppelklick aufs Profil – der zweite Klick traf eine Zifferntaste. Seit 3.28 Eingabefeld statt Ziffernfeld, Klicks direkt nach dem Öffnen werden verschluckt (`pinShown`). Beim Festlegen ist die PIN lesbar (`.pinset`).
- Startanimation `intro.js` (identisch in `extension/lib/` und `server/static/`), pro Gerät abschaltbar, in der App nur beim normalen Öffnen (`&intro=1`).
- Standardfarbe = Blau aus dem Logo (`#3d6af2`), bei Blau dreht der Verlauf Richtung Türkis (`--shift` −28, sonst +28). Altes Standard-Violett in Profilen wird beim Serverstart zu Blau (`users_load`), weil die Mediathek es bei jedem Speichern mitschrieb; wählbares Violett der Mediathek ist deshalb `#7d5cff`.
- App-Name = `class="appname"` in Unbounded 600, in allen Stilen gleich; Schrift als Data-URI in `theme.css`, nur die Buchstaben „Kinbox“ (1 KB, offline). Bei anderem Namen neu erzeugen (fonttools `instancer` wght=600 → `subset --text=…`).
- App-Leiste unten (`NavBar.kt`) ist nativ, nicht Teil der Seiten – bleibt beim Seitenwechsel stehen und ist auch unter Dialogen der Mediathek sichtbar, funktioniert auch mit älteren Servern. `assets/nav.js` läuft in jeder eigenen Seite und meldet Bereich, Vollbild, Auftragszahl und Farben. Erweiterungs-Popup am PC bewusst unverändert (Kopfzeile nur per CSS in `app.js` umgebaut).
- Android-App = WebView mit der Erweiterungs-Oberfläche (eine Codebasis). Docker: Prozess beendet sich nach Update, `restart: unless-stopped` startet neu.
- Löschen im Player ohne Nachfrage, dafür 6 s rückgängig: Die Seite blendet die Datei aus und schickt `DELETE` erst danach (oder beim Schließen der Seite). Mehrfachauswahl fragt weiter nach.
- VERWORFEN: Geräusch bei fünf Klicks aufs Logo (4.4.3–4.4.4) – wieder entfernt; ein Klick aufs Logo führt jetzt zu Start.
- Webseite und Erweiterung ohne sichtbare Scrollleiste der Seite. VERWORFEN: Platz mit `scrollbar-gutter` freihalten – bei Verlauf, Clips und offenem Player bleibt rechts ein andersfarbiger Streifen. VERWORFEN: `overflow: hidden` auf `<html>` der Erweiterung – auf kleinen Bildschirmen wäre der Download-Knopf unerreichbar.

## Wichtige Dateien
- `CLAUDE.md` (Claude) / `AGENTS.md` (Codex) – Arbeitsregeln, inhaltlich gleich halten · `CONTRIBUTING.md` – Einrichten, Testen, Release
- `server/server.py` – alles Serverseitige: `build_args()` (Optionen → yt-dlp), `_run_job()`, `run_photos()`, `run_edit()`, `lib_add()`/`lib_delete()`, `users_load()`/`check_pin()`, `avatar_save()`, `auth()`
- `server/static/library.html` – Mediathek, Player, Profil-Auswahl, Einstellungen
- `extension/popup.js`, `lib/shell.js` + `shell.css` (Rahmen am PC), `background.js`, `options.js`, `content/social.js`, `content/youtube.js`, `content/ui.js` + `kb.css`, `lib/common.js`
- Doppelte Dateien, müssen gleich sein (Test prüft es): `i18n.js`, `theme.css`, `icons.svg`, `logo.svg` in `extension/` und `server/static/`
- `android/src/main/kotlin/…/MainActivity.kt` – Android-Hülle; `NavBar.kt` + `assets/nav.js` – Leiste unten; `Update.kt` – App-Update; `android/src/main/assets/app.js` – Ersatz für chrome.*
- `docs/superpowers/` – Entwurf und Plan der automatischen Sammlungen · `branding/concepts/` – Logo-Entwürfe
- Nicht im Repo (nur beim Inhaber): Signaturschlüssel der App (`android/signing/`), Quellen der Werbevideos (`launch-video/`)

## Testen
Siehe `CONTRIBUTING.md`.

## Offene Probleme / Bugs
- **Brave** hat die Ordnerauswahl (`showDirectoryPicker`) ab Werk abgeschaltet; seit 4.4.3 erklärt die Seite „Aktualisierung“ den Schalter (`brave://flags/#file-system-access-api`) und öffnet ihn. In leerem Brave-Testprofil geprüft, mit und ohne Schalter.
- Player: Untertitel-Stil pro Gerät statt auf dem Server; Standbild in der Android-App evtl. ohne Download (blob-Link); iPhone-Vollbild zeigt Untertitel ohne Stil.
- Auto-Sammlungen: Bearbeiten-Ergebnis verliert `tags`/`desc` (`run_edit`); TikTok-Sound erbt Tags des Quellvideos; users.json wird bei großen Playlists pro Datei geschrieben (`coll_auto`); Umbenennen prüft Auto-Sammlungen nicht neu; `.chip.on` ohne CSS; Automatik aus + an holt entfernte Videos zurück.
- Knöpfe auf TikTok/Instagram/X/Reddit hängen vom Seitenaufbau ab und können brechen (Rechtsklick/Popup bleibt als Ersatz).
- Läuft ein Video gerade im Player, kann das Ersetzen der Datei unter Windows scheitern (nicht geprüft).

## Changelog (neueste oben, max. 15 Zeilen – Älteres zu 1 Zeile zusammenfassen)
- 2026-12-28 – 4.5.0 (Branch) Anmeldungen mitgeben, abgelaufene Anmeldung verständlich gemeldet, `merge_cookies()` behält keine alte Anmeldung mehr – extension/lib/logins.js (neu), background.js, shell.js, popup.js, manifest.json, server.py (`login_save()`, `cookie_args()`, `ERR_KINDS`), library.html, i18n.js, READMEs, tests/test_logins.py + .mjs
- 2026-12-26 – GitHub-Seite neu: beide READMEs neu aufgebaut (erst zeigen, dann einrichten, Details zum Aufklappen), 10 neue Bilder je Sprache, neues Video ohne Ton – README.md, README.de.md, docs/images, Branch `media`
- 2026-12-26 – 4.4.8 Knopf „Eigene Farbe“: Farbkreis wiederholte sich unter dem durchsichtigen Rand, jetzt `border-box` – theme.css (`.ownc`)
- 2026-12-26 – 4.4.7 Trennlinie je Monat in den Listen (Sortierung Neueste/Älteste, nicht bei der Suche, nicht in der App) – library.html (`monthLine()`, `cardsHtml()`), READMEs
- 2026-12-26 – 4.4.6 Menü am Kinbox-Knopf: großer Knopf sagt, was er lädt, Reiter Video/Musik/Klein (gemerkt), Kacheln, unten Sammlung/Ausschnitt/Optionen – content/ui.js (`kbMenu()`, `TILES`), kb.css, common.js (`shortSummary()`)
- 2026-12-26 – 4.4.5 Klick aufs Logo führt zu Start (Erweiterung: Download) – library.html, popup.js, shell.css
- 2026-12-26 – 4.4.5 Zeitleiste mit Monat/Jahr am rechten Rand der Mediathek (Maus, Listen ab 12 Karten und 1,8 Fensterhöhen), klicken oder ziehen – library.html (`#times`, `drawTimes()`)
- 2026-12-26 – 4.4.5 kein Springen beim Reiterwechsel: Erweiterungs-Fenster wird beim Hereingleiten nicht mehr höher als 600 px, keine Scrollleiste der Seite – shell.css, library.html
- 2026-12-26 – 4.4.4 neuer Startton (Aufbau, Schlag, zwei Töne), Animation mit Ton 4,1 s statt 3,3 s – startton.mp3, intro.js (`kbTone`), branding/startton.py, tests/test_intro.mjs
- 2026-12-24 – 4.4.3 Player: Löschen-Taste in der Knopfreihe statt unter „Mehr“, ein Klick ohne Nachfrage, 6 s „Rückgängig“ – library.html (`#pDelete`, `gone`, `toast()`), i18n.js
- 2026-12-24 – 4.4.3 Brave: Seite „Aktualisierung“ erklärt die abgeschaltete Ordnerauswahl und öffnet den Schalter – options.html, options.js (`selfPanel()`), i18n.js, READMEs
- 2026-12-24 – 4.4.2 Erweiterung aktualisiert sich per Klick (oder von selbst), auch wenn Kinbox auf dem NAS läuft – lib/selfup.js, options.* (Seite „Aktualisierung“), background.js (`fetchUpdate()`), shell.js, tests/test_selfup.mjs
- 2026-12-24 – 4.4.1 Zuschneiden: Absagen von YouTube werden wiederholt, eigener Dateiname und richtige Länge, Zeile direkt sichtbar, „Nur ein Stück laden …“ im YouTube-Menü – server.py (`ffmpeg_http()`, `cut_of()`), popup.js (`startCut()`), shell.js, content/youtube.js, tests/test_retry.py, test_name.py, test_autocoll.py
- 2026-12-24 – 4.4.0 Erweiterung aktualisiert sich selbst, Einrichten in drei Schritten, Hinweis auf anderen PCs – server.py (`ext_sync()`, `/api/extension`), background.js (`selfUpdate()`), shell.js (`updateHint()`), library.html, release.yml, tests/test_extension_update.py
- 2026-09-27 bis 12-24 – 1.0–4.3.0 Erweiterungs-Fenster neu (Leiste/Kino/Legacy, kleine Mediathek, Profilseite, „In Sammlung“), gleitende Reiter, Webseite am PC mit drei Aufbauten, App merkt sich Stelle und Filter je Seite, Startton, Inhalt gleitet beim Seitenwechsel herein, Design „Verlauf“, Statuspunkt am Profilbild, eigene Farbe und „Schlicht“ als OLED-Design, Auswahl vereint, runde Knöpfe im Player, Umbenennen vor dem Herunterladen (Option `name`), Knöpfe als Pillen, Suchleiste mit Filter-Symbol, PIN-Eingabe, Leiste und Startanimation der App, Standardfarbe Blau, eigene Profilbilder, neues Logo, App-Update über den Server, Startseite, Clips, Mini-Player, automatische Sammlungen, Player mit Untertiteln, Server, Erweiterung, Mediathek, Profile, exe, Docker, Android-App, Bearbeiten, Sammlungen, Abos, Kapitel/Untertitel, TikTok-Sounds, Sicherheits-Prüfung, eigener Player
