<div align="center">

<img src="docs/images/logo.png" width="104" alt="Kinbox logo">

# Kinbox

**Die Medienkiste für die Familie**

Videos und Musik von YouTube, TikTok & 1.000+ Seiten mit einem Klick auf den eigenen PC laden –<br>mit Browser-Erweiterung, Web-Mediathek und eigenem Profil für jede Person. Ganz ohne Terminal.

[![Release](https://img.shields.io/github/v/release/B4turnatur/Kinbox?style=for-the-badge&color=3d6af2&label=Release)](https://github.com/B4turnatur/Kinbox/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/B4turnatur/Kinbox/total?style=for-the-badge&color=a48bff&label=Downloads)](https://github.com/B4turnatur/Kinbox/releases)
[![License](https://img.shields.io/github/license/B4turnatur/Kinbox?style=for-the-badge&color=3ecf8e&label=Lizenz)](LICENSE)
<br>
![Windows](https://img.shields.io/badge/Windows-0078D4?style=for-the-badge&logo=windows&logoColor=white)
![Linux](https://img.shields.io/badge/Linux-333?style=for-the-badge&logo=linux&logoColor=white)
![Chrome](https://img.shields.io/badge/Chrome%20%C2%B7%20Edge%20%C2%B7%20Brave-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)
![yt-dlp](https://img.shields.io/badge/powered%20by-yt--dlp-ff6b6b?style=for-the-badge)

🇬🇧 [English](README.md) · 🇩🇪 **Deutsch**

<h3>
  <a href="https://github.com/B4turnatur/Kinbox/releases/latest">⬇️ Kinbox.exe herunterladen</a>
  &nbsp;·&nbsp;
  <a href="#1-server-einrichten-einmalig">🚀 Einrichten</a>
  &nbsp;·&nbsp;
  <a href="#-familie--profile">👨‍👩‍👧 Familie</a>
</h3>

<br>

<img src="docs/images/hero-de.png" alt="Kinbox-Mediathek auf PC und Handy">

https://github.com/user-attachments/assets/62fb7eb1-e7ff-404e-94bf-f0cfa957e14a

</div>

<br>

<table>
<tr>
<td width="33%" valign="top">

### 🎬 Ein Klick genügt
Kinbox-Button direkt auf YouTube, TikTok, Instagram, X und Reddit – oder Rechtsklick auf jeder Seite.

</td>
<td width="33%" valign="top">

### 🎚️ Alles einstellbar
Bis 8K & 60 fps, MP3/FLAC, Zuschneiden, Kapitel, Untertitel, Playlists, GIF oder klein für WhatsApp.

</td>
<td width="33%" valign="top">

### 📚 Eigene Mediathek
Suchen, abspielen, weiterschauen, aufs Handy laden – und Kanäle abonnieren, damit neue Videos von selbst kommen.

</td>
</tr>
<tr>
<td valign="top">

### 👨‍👩‍👧 Für die ganze Familie
„Wer schaut?“ mit PIN, eigener Ordner, Teilen, Speicher-Kontingent und Einladungslinks.

</td>
<td valign="top">

### 🧹 Räumt selbst auf
Nach dem Laden aufs Gerät, nach X Tagen oder ab einer Größe – pro Person, mit 📌 zum Behalten.

</td>
<td valign="top">

### 🏠 Bleibt bei dir
Läuft auf deinem PC, keine Cloud, kein Konto. Nur dieser PC oder fürs ganze Heimnetz.

</td>
</tr>
</table>

## 1. Server einrichten (einmalig)

### Am einfachsten: Kinbox.exe (Windows, ohne Python)

1. Im [neuesten Release](https://github.com/B4turnatur/Kinbox/releases/latest) **`Kinbox.exe`** herunterladen. Die Browser-Erweiterung ist schon dabei.
2. `Kinbox.exe` in einen eigenen Ordner legen, z. B. `C:\Kinbox`, und doppelklicken. Windows warnt eventuell „Der Computer wurde durch Windows geschützt“. Dann auf **Weitere Informationen → Trotzdem ausführen** klicken. Die exe ist nicht signiert.
3. Ein Einrichtungsfenster öffnet sich. **Nur auf diesem PC** oder **Server fürs Heimnetz** wählen und auf **Einrichten** klicken. Kinbox lädt yt-dlp, gallery-dl, ffmpeg und deno herunter (ca. 160 MB) und legt sie in `tools\` ab. Beim Heimnetz die Nachfrage der Windows-Firewall mit „Zugriff zulassen“ bestätigen.
4. Danach auf **Erweiterung einrichten** klicken: Die Mediathek zeigt die drei Schritte dafür (siehe Abschnitt 2). Adresse und Token stehen auch im Fenster. Kinbox startet ab jetzt bei der Anmeldung automatisch. Ein erneuter Doppelklick auf `Kinbox.exe` öffnet die Mediathek.

<p align="center"><img src="docs/images/setup-de.png" alt="Kinbox-Einrichtungsfenster"></p>

yt-dlp aktualisierst du in den Einstellungen der Erweiterung mit „yt-dlp aktualisieren“.

**Kinbox selbst** aktualisierst du in der Mediathek als Admin → Profil → **Server-Einstellungen** → „Jetzt aktualisieren“. Kinbox lädt die neueste Version von GitHub und startet sich selbst neu (geht mit `Kinbox.exe` und mit der Python-Installation; vorher laufende Downloads abwarten). Die Browser-Erweiterung auf demselben PC aktualisiert sich dabei mit.

### Windows mit Python (install.bat)

1. Den Ordner `server` irgendwohin kopieren, z. B. `C:\Kinbox`.
2. **Rechtsklick auf `install.bat` → „Als Administrator ausführen"**.
   Installiert Python (falls nötig), yt-dlp, gallery-dl, Flask, Waitress, ffmpeg und deno.
   Falls Python neu installiert wurde, `install.bat` danach ein zweites Mal starten.
3. Auswählen, wie du Kinbox nutzen willst:
   - **1 = Nur auf diesem PC (Standalone)** – für alle mit nur einem Computer. Kinbox läuft unsichtbar im Hintergrund, startet bei der Anmeldung und ist aus dem Netzwerk nicht erreichbar. Keine Admin-Rechte nötig. Der Installer zeigt den **Token** an. In der Erweiterung als Adresse `http://127.0.0.1:8765` eintragen. Die Desktop-Verknüpfung „Kinbox“ öffnet die Mediathek.
   - **2 = Server fürs Heimnetz** – für Handy und andere PCs. Gibt Port 8765 in der Firewall frei (nur privates Netzwerk) und richtet auf Wunsch den Autostart beim Hochfahren ein (auch ohne Anmeldung). Danach `start.bat` starten. Im Fenster stehen **Token** und Download-Ordner. Die IP des Rechners findest du mit `ipconfig` → „IPv4-Adresse", z. B. `192.168.178.20`.
4. Einmal ab- und wieder anmelden (damit Windows ffmpeg/deno findet).

Umstellen geht jederzeit, indem du `install.bat` erneut startest. Autostart nachträglich: Rechtsklick auf `autostart.bat` → „Als Administrator ausführen". Den Token findest du auch in `settings.json`.

### Docker / NAS (Portainer, Synology, Unraid …)

Kein Windows-PC nötig – Kinbox läuft als Container, ffmpeg und deno sind schon drin (amd64 + arm64).
In Portainer: **Stacks → Add stack**, Inhalt von [`docker-compose.yml`](docker-compose.yml) einfügen, die beiden Ordner links anpassen, **Deploy the stack**.

```yaml
services:
  kinbox:
    image: ghcr.io/b4turnatur/kinbox:latest
    restart: unless-stopped
    ports: ["8765:8765"]
    volumes:
      - ./kinbox-data:/data            # Einstellungen, Profile, Mediathek
      - ./kinbox-downloads:/downloads  # deine Videos
```

Den Admin-Token findest du im Container-Log (Portainer → Containers → kinbox → Logs) und in `kinbox-data/settings.json`.
Die Mediathek unter `http://<NAS-IP>:8765/library` funktioniert wie gewohnt – auch beide Update-Knöpfe (yt-dlp und Kinbox); Kinbox startet den Container danach selbst neu. Alternativ neueres Image ziehen (Portainer: *Recreate → Re-pull image*).

**Von unterwegs:** per VPN wie [Tailscale](https://tailscale.com) – Port nie im Router freigeben. In Erweiterung und Android-App die Tailscale-Adresse als *Unterwegs-Adresse* eintragen; Kinbox wechselt automatisch, wenn die Heim-Adresse nicht antwortet.

### Linux / macOS

```bash
pip install "yt-dlp[default]" gallery-dl flask waitress   # dazu ffmpeg und deno über den Paketmanager
python3 server/server.py
```

## 2. Erweiterung im Browser installieren

**Auf dem PC, auf dem `Kinbox.exe` läuft – einmal einrichten, danach aktualisiert sie sich von selbst:** Mediathek → Profil → **App & Verbindung** öffnen und den drei Schritten folgen. Kinbox legt die Erweiterung dafür in den Ordner `Erweiterung` neben `Kinbox.exe` und hält ihn aktuell; die Erweiterung startet sich nach einem Update selbst neu. Der Entwicklermodus muss in Chrome eingeschaltet bleiben.

**Auf anderen PCs:**

1. `chrome://extensions` öffnen (Edge: `edge://extensions`).
2. Oben rechts **Entwicklermodus** einschalten.
3. **„Entpackte Erweiterung laden"** → den Ordner `extension` auswählen (oder die entpackte `Kinbox-Extension.zip` aus dem [neuesten Release](https://github.com/B4turnatur/Kinbox/releases/latest)). Danach in den Einstellungen der Erweiterung unter **Aktualisierung** einmal diesen Ordner auswählen: Ab dann genügt bei einer neuen Version ein Klick auf „Aktualisieren“, sie holt die Dateien selbst von GitHub. Bietet Chrome dabei an, den Zugriff bei jedem Besuch zu erlauben, geht es künftig ganz von selbst. Das klappt auch, wenn Kinbox auf einem NAS läuft. **Brave** hat die Ordnerauswahl ab Werk abgeschaltet: dort zuerst `brave://flags/#file-system-access-api` auf „Enabled“ stellen und Brave neu starten.
4. Die Einstellungsseite öffnet sich: Adresse `http://192.168.178.20:8765` und Token eintragen → **Speichern & testen**.
5. Tipp: Erweiterung über das Puzzle-Symbol anheften.

<p align="center"><img src="docs/images/extension-de.png" width="720" alt="Popup der Kinbox-Erweiterung"></p>

## 3. Android-App (optional)

1. **`Kinbox.apk`** aus dem [neuesten Release](https://github.com/B4turnatur/Kinbox/releases/latest) am Handy laden und öffnen. Android fragt einmal, ob Installationen aus dieser Quelle erlaubt sind → **Zulassen**.
2. Verbinden: den **Einladungslink** (z. B. in WhatsApp) lange drücken → **Teilen → Kinbox**. Oder am Handy die Mediathek öffnen → Profil → **Android-App einrichten → Mit der App verbinden**.
3. Ab jetzt: in YouTube, TikTok, Instagram oder im Browser **Teilen → Kinbox**. Es gibt dieselben Optionen wie in der Erweiterung – Qualität, Audio, Zuschneiden mit Vorschau-Player, Kapitel, Presets, Warteschlange – und „Aufs Handy“ speichert die Datei unter `Downloads/Kinbox`.

Nur im WLAN zu Hause nutzbar. Du kannst gleich zurück zu YouTube & Co.: Solange ein Download läuft, zeigt Kinbox eine leise Benachrichtigung („Warte auf deinen Download …“) und speichert die Datei aufs Handy, sobald sie fertig ist. Die App speichert die Datei selbst (mit Fortschrittsbalken in der Benachrichtigung); reißt das WLAN kurz ab, geht es dort weiter, wo es stand, und klappt das Speichern wirklich nicht, steht der Grund in der Benachrichtigung. Lange aufs App-Symbol tippen → **Aus Zwischenablage** öffnet einen kopierten Link in Kinbox.

**Download-Seite:** Link einfügen, oben **Video**, **Musik**, **Klein** (für WhatsApp), **GIF** oder **Bild** wählen, darunter die passende Pille (z. B. „Beste“, „1080p“, „Podcast“), herunterladen. Mit **＋ Merken** speicherst du deine eigene Auswahl als weitere Pille. Mit dem **Stift** neben dem Titel gibst du der Datei vorher einen eigenen Namen. Alles Weitere – Zuschneiden, Untertitel, Werbung rausschneiden, Ordner, Format … – steht unter **Mehr Optionen**. Hast du vorher einen Link kopiert, schlägt die App ihn vor. Deine Auswahl bleibt erhalten, solange App bzw. Browser offen sind.

**Leiste unten:** Download · Warteschlange (mit Zahl der laufenden Aufträge) · Mediathek · Profil. Unter **Profil** findest du alles zum Einstellen: Profil bearbeiten, Design, Aufräumen, Abos, Familie, Server-Einstellungen und „App & Verbindung“ (Server-Adresse, Token, Benachrichtigungen, gemerkte Auswahl, Startanimation, Startton, App-Update). Der Punkt am Profilbild zeigt, ob dein Kinbox-Server erreichbar ist (grün) oder nicht (rot). Beim Tippen, im Player und bei Clips verschwindet die Leiste.

**Design** (Stil und Farbe) gehört zu deinem Profil und gilt in App, Mediathek und Browser-Erweiterung. **Startanimation:** antippen überspringt sie; ausschalten kannst du sie unter Profil → App & Verbindung – in der App und im Browser jeweils für dieses Gerät.

**Updates (ab 3.26.0):** Sobald dein Kinbox-Server aktualisiert ist, bietet die App beim Öffnen die passende neue Version an – **Aktualisieren** tippen und in Android bestätigen (beim ersten Mal „Aus dieser Quelle zulassen“ einschalten). Selbst nachsehen: Einstellungen der App → ganz unten → **Nach Update suchen**. Wer eine ältere App hat, installiert 3.26.0 einmal wie oben von Hand.

## 👨‍👩‍👧 Familie & Profile

<p align="center"><img src="docs/images/profiles-de.png" width="720" alt="Profilauswahl „Wer schaut?“"></p>

Jede Person hat ihren **eigenen Bereich**: eigener Ordner, eigene Mediathek, eigene Warteschlange, eigene Aufräum-Regeln und ein eigener Schlüssel (Token) für Erweiterung und Handy.

**Person hinzufügen (Admin):** Mediathek → Profil → **Familie** → Name, Bild, optional PIN und Speicher-Kontingent → **＋ Hinzufügen** → **✉ Einladen**. Die Einladung enthält einen Link, der die Person direkt anmeldet, plus Adresse und Token für die Browser-Erweiterung – einfach per Messenger schicken.

| | |
|---|---|
| **Eigenes Profilbild** | Mediathek → dein Profil oben rechts → **Eigenes Bild hochladen**. Kinbox schneidet und verkleinert es automatisch; wer einen anderen Ausschnitt will, zieht, zoomt oder dreht das Bild, dann **Übernehmen** → **Speichern**. JPG, PNG, WebP und alles, was der Browser anzeigen kann. Für andere: Admin → **Familie → Bild**. |
| **Profil-Auswahl** | Wie bei Netflix: „Wer schaut?" – mit optionaler PIN (4–8 Ziffern). Nach 8 falschen Versuchen 5 Minuten Pause. |
| **Meine / Familie / Alle Profile** | *Meine* = nur eigene Dateien. *Familie* = was andere im Player mit „Teilen“ freigegeben haben (ansehen & herunterladen, nicht löschen). *Alle Profile* = nur für Admins, über das Filter-Symbol in der Suchleiste, auch nach Person. |
| **Eigene Ordner** | `Downloads\Kinbox\Mama\…`, `…\Lena\…` – der Admin behält den Hauptordner |
| **Speicher-Kontingent** | Pro Person einstellbar (z. B. 20 GB). Ist es voll, startet kein neuer Download, bis etwas gelöscht wird. |
| **Aufräumen pro Person** | Jede Person stellt selbst ein, ob und wann *ihre* Dateien gelöscht werden. |
| **Admin-Rechte** | Familie verwalten, Nachtfenster, Server-Einstellungen, yt-dlp aktualisieren. Es können mehrere Admins sein. |
| **Neuer Token** | Macht alte Einladungslinks und Zugänge (App, Erweiterung) einer Person ungültig – z. B. wenn ein Handy verloren ging. Kinbox fragt vorher nach und zeigt danach den neuen Token, der auf den anderen Geräten einzutragen ist. |

**Datenschutz in der Familie:** Admins können im Bereich *Alle* sämtliche Dateien sehen. Sag das der Familie.

## Was sie kann

| | |
|---|---|
| **Qualität** | Beste, 8K … 144p – mit Größenschätzung pro Stufe, 60 fps bevorzugen (die Auflösung geht immer vor – 60 fps und Codec entscheiden nur bei gleicher Auflösung) |
| **Format** | MP4 / MKV / WebM / MOV, Codec H.264 (läuft überall), H.265, VP9, AV1 |
| **Nur Audio** | MP3, M4A, Opus, FLAC, WAV, Original · Bitrate 96–320 kbps · Lautstärke angleichen |
| **Zuschneiden** | Start/Ende per Regler, Eingabe oder „⏱ jetzt" (übernimmt die Position im laufenden Video). Framegenau oder schnell. |
| **Kapitel** | Einzelne Kapitel auswählen oder jedes Kapitel als eigene Datei |
| **Playlists** | Nur dieses Video, ganze Playlist oder Auswahl wie `1-5,8,10-` |
| **Untertitel** | Sprachen wählen, automatische Untertitel, einbetten oder als .srt |
| **SponsorBlock** | Sponsoren, Intros, Abo-Aufrufe … herausschneiden oder als Kapitel markieren |
| **Umwandeln** | Als **GIF** oder **verkleinern** auf 8 MB (Discord), 15 MB (WhatsApp), 25 MB (E-Mail) … |
| **Video + MP3** | Beides mit einem Download (Pille „Video + MP3“) – z. B. MP4 für OBS und MP3 für Voicemod |
| **Nachträglich bearbeiten** | In der Mediathek Datei öffnen → ✂ *Bearbeiten*: zuschneiden (mit „Jetzt“ aus dem Player), als Audio speichern / Format ändern, in MP4 umwandeln, GIF, verkleinern, Ton entfernen, drehen, Lautstärke angleichen. Das Ergebnis kommt als neue Datei dazu, das Original bleibt (außer „Original behalten“ ist aus). |
| **Foto-Beiträge** | Instagram-Bilder und -Karussells, TikTok-Foto-Slideshows (samt Musik), X, Reddit & Co. – einfach „Herunterladen“ drücken, Kinbox nimmt dann von selbst [gallery-dl](https://github.com/mikf/gallery-dl). Ein Beitrag mit mehreren Bildern bekommt einen eigenen Ordner und erscheint in der Mediathek als ein Album – „Alle aufs Gerät“ speichert alle Bilder auf einmal. Instagram braucht meist Cookies (siehe unten). Schon die Vorschau zeigt „Foto-Beitrag · 5 Bilder“ statt einer Fehlermeldung, TikTok-Slideshows werden auch hinter einem `/video/`-Link erkannt, und im Modus „Audio“ kommt nur die Musik. |
| **Eigener Player** | Die Mediathek zeigt nicht mehr die nackte Browser-Leiste, sondern eine eigene Steuerung im gewählten Design – Play/Pause, Zeitleiste mit Ladeanzeige, Lautstärkeregler, Vollbild; bei laufendem Video blendet sie sich aus. Lautstärke und Stumm werden pro Gerät gemerkt (Tasten: Leertaste, M, ↑/↓, F). Beim Überfahren oder Ziehen der Zeitleiste erscheint ein Vorschaubild der Stelle, wie bei YouTube – Kinbox erzeugt den Vorschau-Streifen einmal pro Video beim ersten Öffnen (ein paar Sekunden, danach gemerkt). |
| **Automatisch weiter** | Im Player gibt es den Knopf „Automatisch weiter“ (Taste A) – ist ein Video zu Ende, startet das nächste der Liste. Wird pro Gerät gemerkt. |
| **Repariert sich selbst** | Schlägt ein Download fehl, versucht Kinbox es von selbst nochmal (Standard: zweimal, nach 5 und 20 Sekunden); hat sich eine Seite geändert, wird vorher yt-dlp aktualisiert (höchstens alle 12 Stunden). Fehler kommen mit verständlicher Erklärung (privat, gelöscht, im Land gesperrt …). Eine Playlist mit einem gelöschten Video wird trotzdem fertig – mit Hinweis. Ein durch Ausschalten unterbrochener Download läuft beim nächsten Start einmal von selbst weiter. |
| **TikTok-Sounds & Profilbilder** | Link zu einem **TikTok-Sound** (Song-Seite, auch geteilte Kurzlinks) → Kinbox lädt die Musik als Audio-Datei, egal welche Art gewählt ist. Link zu einem **Profil** (Instagram/TikTok) → im Popup und in der App erscheint „Nur das Profilbild laden“; in der Mediathek unter *＋ Link* die Art „Bild / Profilbild“ wählen |
| **Profilbilder & TikTok-Sounds** | Instagram- oder TikTok-Profil öffnen, „Bild“ wählen – Kinbox speichert das Profilbild. Im Audio-Modus speichert „TikTok: nur die Musik“ nur den Song statt des Originaltons mit Stimme. |
| **Musik-Modus** | Interpret und Titel werden sauber aus „Interpret – Titel" gelesen, Cover quadratisch zugeschnitten |
| **Ordnerstruktur** | Alles in einen Ordner, nach Kanal, **Plex/Jellyfin** (Kanal › Season Jahr › Folge) oder Musik (Interpret › Titel) |
| **Nachts laden** | 🌙-Schalter: Download startet erst im Nachtfenster (Standard 01:00–07:00) |
| **Doppelt-Warnung** | Das Popup zeigt „Schon in der Kinbox", wenn das Video schon geladen wurde. Lädt man ein einzelnes Video trotzdem nochmal (z. B. in besserer Qualität), ersetzt es die alte Datei |
| **Auswahl** | Passende Pillen je Art (u. a. WhatsApp, Läuft überall, Video + MP3, Musik mit Cover, Podcast) + beliebig viele eigene über „＋ Merken“. Die Knöpfe auf YouTube & Co. nutzen dieselben Vorlagen. |
| **Schnellzugriff** | „Kinbox"-Button unter YouTube-Videos, schwebender Button auf TikTok, Instagram, X und Reddit (Ecke wählbar, pro Seite abschaltbar: Menü ▾ am Knopf oder *Einstellungen → Verhalten*), Rechtsklick, Tastenkürzel |
| **Benachrichtigung** | wenn fertig – mit Knopf „Auf diesen PC speichern" |
| **Aufbau der Webseite** | am Computer drei zur Auswahl (Profil → Design): **Seitenleiste** (Standard: Menü und Sammlungen links), **Kino** (großes Bild bis zum Rand, Menü schwebt darüber) und **Legacy** (wie bis Version 4.1); am Handy und in der App bleibt der Aufbau gleich |
| **Nur ein Stück laden** | Im Erweiterungs-Fenster **Zuschneiden** aufklappen und Start und Ende eintragen (z. B. 0:40 bis 0:52), den Regler ziehen oder mit „jetzt“ die Stelle übernehmen, an der das Video gerade steht. Auf YouTube auch direkt im Menü des Kinbox-Knopfs: „Nur ein Stück laden …“. Das Stück bekommt einen eigenen Dateinamen und überschreibt nie das ganze Video |
| **Erweiterungs-Fenster** | vier Seiten: Download, Warteschlange, kleine **Mediathek** (zuletzt Geladenes suchen und abspielen) und **Profil** (mit PIN wechseln, Design, Knöpfe auf Webseiten); beim Herunterladen gleich **in eine Sammlung** einsortieren; Kanal oder Playlist mit einem Schalter **abonnieren**; die Knöpfe auf YouTube, TikTok & Co. haben dasselbe Aussehen und kennen die Sammlung auch; Aufbau, Stil und Farbe kommen aus deinem Profil auf dem Server |
| **Aussehen** | fünf Stile (Klassisch, Schlicht = Tiefschwarz für OLED, Papier, Terminal, Verlauf mit einer oder zwei Farben), acht fertige Farben und eine **eigene Farbe** aus dem Farbkreis oder per Hex-Code, schlichte Linien-Icons – Erweiterung: *Einstellungen → Aussehen*, Mediathek (pro Profil): *dein Profil → Design* |

Tastenkürzel: **Alt+Shift+D** Popup · **Alt+Shift+Q** aktuelle Seite sofort laden · **Alt+Shift+M** als MP3. Unter `chrome://extensions/shortcuts` änderbar.

yt-dlp kann über 1.000 Seiten – Popup und Rechtsklick-Menü funktionieren überall.

## 📚 Mediathek – auch am Handy

Im Browser `http://<IP-des-Servers>:8765` öffnen (oder in der Erweiterung auf 📚).

- **Startseite:** große Bühne mit dem zuletzt angefangenen oder neuesten Video (läuft kurz stumm an) und Reihen zum Stöbern – Weiterschauen, Neu bei dir, Clips, Von der Familie, Favoriten, deine Sammlungen, Musik. **Überrasch mich** startet ein zufälliges Video
- **Clips:** Hochkant-Videos (bis 10 Minuten) bildschirmfüllend zum Wischen. Tippen = Pause, Doppeltipp = Favorit, ↑/↓ am PC; auf Wunsch automatisch weiter
- **Zeitleiste:** in langen Listen am PC mit der Maus an den rechten Rand gehen – es klappt eine Leiste mit Monat und Jahr auf; klicken oder ziehen springt dorthin (nach Name sortiert: Buchstaben)
- **Löschen mit einem Klick:** Taste „Löschen“ im Player, ohne Nachfrage – sechs Sekunden lang holt „Rückgängig“ die Datei zurück
- **Mini-Player:** Knopf ⌄ im Player (Taste O) – Video oder Musik läuft unten in der Ecke weiter, während du stöberst
- **Karten-Vorschau:** mit der Maus über eine Karte fahren und durchs Video blättern. **Umgebungslicht:** der Hintergrund des Players nimmt die Farben des Bildes an (abschaltbar unter ⚙ im Player)
- Alle Downloads mit Vorschaubild, Suche, Filter und Sortierung; direkt abspielen
- **⬇ Auf dieses Gerät** lädt die Datei aufs Handy/den PC · **📌 Behalten** schützt vor dem Aufräumen
- **Organisieren:** ⭐ Favoriten und eigene **Sammlungen** (z. B. „Kinderlieder“) – pro Person, auch mit geteilten Dateien der Familie; Dateien bleiben dabei, wo sie sind. **Umbenennen** (auf Wunsch samt Dateiname). **Auswählen** → mehrere Dateien auf einmal zur Sammlung, als Favorit, teilen, behalten, aufs Gerät laden oder löschen
- **Automatische Sammlungen:** Gib einer Sammlung Stichwörter (Zauberstab-Knopf, z. B. `gta, gta5, los santos`) – passende Videos landen von selbst darin. Kinbox schaut in Titel, Kanal, Hashtags, Beschreibung und Ordner, „GTA“ muss also nicht im Titel stehen. Von Hand herausgenommene Videos bleiben draußen. Die Suche findet auch Hashtags. Für Videos von vor 3.22: Admin → ⚙ → Server → „Hashtags alter Videos“ → *Jetzt nachladen* (fragt YouTube/TikTok langsam nacheinander)
- **Player:** **Weiterschauen auf jedem Gerät** – am Handy anfangen, am PC an derselben Stelle weiter (pro Person). **Kapitel** zum Anspringen (auch als Marken auf der Zeitleiste, Kapitelname in der Leiste und in der Vorschau), **Untertitel** (im Video eingebettet oder als `.srt`/`.vtt` daneben – beim Herunterladen „Untertitel“ einschalten), Bild-in-Bild, Steuerung vom Sperrbildschirm und per Kopfhörer. Zeigt die echte Auflösung der Datei (z. B. „1080p“) über dem Titel. **Zoomen** mit dem Mausrad (am Handy mit zwei Fingern), gezoomtes Bild per Ziehen verschieben.
- **Player-Einstellungen (⚙ in der Leiste):**
  - **Untertitel:** Sprache wählen oder ausschalten (Knopf **CC** / Taste C), **zweite Sprache** kleiner darüber (praktisch zum Sprachenlernen), **Verzögerung** ±, falls sie nicht synchron sind (Tasten G/H). Noch keine Untertitel? **„Weitere Sprachen aus dem Internet“** holt sie vom Original-Video (vom Ersteller oder automatisch erstellt, jede Sprache, die YouTube anbietet) und speichert sie neben der Datei – für alle, die das Video sehen dürfen.
  - **Untertitel-Stil** (pro Profil): Schrift (Standard, gut lesbar, Serifen, Schreibmaschine, verspielt, schmal), Größe 50–300 % (Tasten +/−), fett, Textfarbe, Hintergrund, Rand (Kontur, Schatten, erhaben), oben oder unten und Abstand zum Rand – mit Live-Vorschau. Kinbox zeichnet die Untertitel selbst: im Vollbild werden sie mit dem Bild größer, **beim Zoomen bleiben sie lesbar** statt abgeschnitten zu werden, und sie rutschen nach oben, solange die Leiste zu sehen ist.
  - **Geschwindigkeit** 0,25–3× (Tasten S, < >), **Bild** Helligkeit/Kontrast/Sättigung, **Ton** verstärken bis 300 % und **Nachtmodus** (leise Stellen lauter, laute leiser), **Wiederholen**, **A–B-Wiederholung** (Taste B, auf der Zeitleiste markiert), **Schlaf-Timer** (15–90 min oder Ende des Videos, blendet sanft aus), **Standbild speichern** als PNG, **Tastenkürzel** (Taste ?).
  - Außerdem: Klick auf die Zeit zeigt die Restzeit, am Handy Doppeltipp links/rechts = 10 s zurück/vor (öfter tippen = weiter), Mausrad über dem Lautstärkeregler.
- Tasten: Leertaste/K Pause · ←/→ 5 s · J/L 10 s · , . Einzelbild · 0–9 springen · ↑/↓ Lautstärke · **M** Ton · **S** Tempo · **C** Untertitel · **G**/**H** Untertitel-Verzögerung · **R** Wiederholen · **B** A–B · **I** Bild-in-Bild · **F** Vollbild · **Z** Zoom zurück · **N**/**P** nächstes/vorheriges · **?** Hilfe
- **＋ Link**: Link einfügen, auf Wunsch einen Namen vergeben, Art wählen, fertig (in der Android-App stattdessen unten auf „Download“)
- Am Handy: „Zum Startbildschirm hinzufügen" – dann wirkt sie wie eine App

**Direkt aus „Teilen" am Handy:** Android → die Kinbox-App (siehe oben). iPhone → in der Mediathek unter „＋ Link" → „📱 Direkt aus der Teilen-Funktion" steht die Anleitung für die App „Kurzbefehle".

## 🧹 Automatisch aufräumen

| Option | Was passiert |
|---|---|
| Nach dem Laden aufs Gerät löschen | Sobald eine Datei komplett auf PC/Handy geladen wurde, wird sie nach einer Minute vom Server gelöscht. |
| Nach X Tagen löschen | Dateien, die älter als X Tage sind, werden entfernt |
| Speicherlimit in GB | Wird der Ordner größer, werden die ältesten Dateien zuerst gelöscht |

Gelöscht werden **nur Dateien, die Kinbox selbst geladen hat** – und nie welche mit 📌.

## 🔔 Abos

Mediathek → Profil → **Abos**: Link zu einem YouTube-Kanal oder einer Playlist einfügen (oder ein TikTok-Profil – alles, was yt-dlp als Playlist kennt), Video oder Audio wählen und wie oft geprüft wird. Kinbox schaut im Hintergrund nach neuen Videos und lädt sie in deine Mediathek (Unterordner = Name des Abos). „Nur Videos ab jetzt“ überspringt alles, was schon da ist. Kontingent und Nachtzeit gelten; Fehler stehen beim Abo.

## Server-Einstellungen (`server/settings.json`)

Wird beim ersten Start angelegt. Nach Änderungen den Server neu starten.

| Schlüssel | Bedeutung |
|---|---|
| `port` | Standard 8765 |
| `token` | Schlüssel des Admin-Profils (alle Profile stehen in `users.json`) |
| `download_dir` | Zielordner, z. B. `"D:\\Medien\\Downloads"` (doppelte Backslashes!) |
| `max_parallel` | Wie viele Downloads gleichzeitig laufen |
| `cookies_file` | Pfad zu einer `cookies.txt` für altersbeschränkte oder Mitglieder-Videos |
| `ffmpeg_location` | Ordner mit `ffmpeg.exe`, falls ffmpeg nicht gefunden wird |
| `extra_args` | Zusätzliche yt-dlp-Argumente für jeden Download |
| `site_args` | Zusätzliche Argumente nur für bestimmte Seiten (enthält schon einen TikTok-Fix) |
| `night` | Nachtfenster, z. B. `{"start": "01:00", "end": "07:00"}` |
| `cookies_all_profiles` | `true` (Standard): Cookies gelten für die Downloads aller Profile; `false`: nur für den Admin. YouTube-Verlauf, „Später ansehen“ und „Mag ich“ sind für andere Profile immer gesperrt |
| `rate_limit_mb` | Tempolimit für alle Downloads in MB/s (`0` = volle Leitung). Einstellbar in der Mediathek unter Profil → Server-Einstellungen. Ein niedrigeres Limit aus dem Popup gilt weiter, ein höheres wird gedeckelt |
| `min_free_gb` | Sind auf der Download-Platte weniger GB frei, nimmt Kinbox keine neuen Downloads an (Standard `1`, `0` = aus). Der Reiter „Server“ zeigt den freien Platz |
| `auto_retry` | Wie oft ein fehlgeschlagener Download von selbst wiederholt wird (Standard `2`, `0` = aus, höchstens 5) |
| `auto_update_ytdlp` | `true` (Standard): yt-dlp von selbst aktualisieren, wenn ein Fehler nach „Seite hat sich geändert“ aussieht |
| `allowed_hosts` | Zusätzliche Adressnamen, unter denen die Mediathek geöffnet werden darf (z. B. DynDNS). IP-Adressen, `localhost`, `*.local`, `*.ts.net` und Namen ohne Punkt gehen immer; andere Namen werden automatisch gelernt, sobald sie einmal mit gültigem Token benutzt wurden |

**Cookies (für Instagram und den YouTube-Bot-Check):** Im Browser einloggen, mit einer Erweiterung wie „Get cookies.txt LOCALLY" eine `cookies.txt` exportieren und in der Mediathek unter Profil → Server-Einstellungen → **cookies.txt hochladen** auswählen – fertig. Mehrere Seiten (z. B. Instagram und YouTube) nacheinander hochladen geht, sie werden zusammengeführt. Alternativ die Datei selbst auf den Server legen und den Pfad in `cookies_file` eintragen. Kinbox nutzt sie dann automatisch für alle Downloads (auch vom Handy). Statt der Datei darf auch ihr Ordner angegeben werden.

## Wenn etwas nicht geht

- **„Server nicht erreichbar"** – Läuft `start.bat`? Stimmt die IP? `install.bat` als Admin ausgeführt (Firewall)? Im Browser `http://IP:8765` öffnen. Das Netzwerk muss in Windows als **privat** eingestuft sein.
- **„Falscher Token"** – Token aus dem Server-Fenster bzw. `settings.json` kopieren.
- **YouTube-Downloads scheitern plötzlich** – Einstellungen → „yt-dlp aktualisieren".
- **Windows Defender meldet `Kinbox.exe` als Trojaner (z. B. `Bearfoos!ml`)** – Fehlalarm der KI-Erkennung: Unsignierte Programme, die andere Programme herunterladen und mit Windows starten, wirken auf sie verdächtig. Versionen vor 3.5.1 lösten das häufiger aus (unsichtbares PowerShell); bitte aktualisieren. Die Datei kannst du bei Microsoft als Fehlalarm melden: [microsoft.com/wdsi/filesubmission](https://www.microsoft.com/wdsi/filesubmission). Der komplette Quellcode steht in `server/server.py`.
- **„Sign in to confirm you're not a bot" / Instagram „login required"** – Cookies einrichten (siehe oben).
- **Kein „Kinbox"-Button auf TikTok & Co.** – Seite neu laden und *Einstellungen → Knöpfe und Hinweise → Anzeigen auf* prüfen. Rechtsklick → „Mit Kinbox herunterladen" und das Popup funktionieren immer.
- **Der schwebende Knopf verdeckt etwas** – Menü ▾ am Knopf → „Knopf in andere Ecke“ oder „Auf dieser Seite ausblenden“.
- **Video spielt in der Mediathek nicht** – Format (z. B. MKV/H.265) kann der Browser nicht; „Auf dieses Gerät" laden oder MP4 wählen.
- **Fehlerdetails** – in der Warteschlange beim Auftrag auf „⋯“ und dann auf „Details“ klicken.

## Umstieg vom alten „NAS-Downloader"

Kinbox hieß früher NAS-Downloader. `server.py`, `static/` und die `.bat`-Dateien ersetzen, `settings.json`, `users.json`, `jobs.json` und `library.json` behalten. Der Download-Ordner bleibt, wo er war. Danach `install.bat` und ggf. `autostart.bat` einmal neu ausführen (alte Firewall-Regel und Aufgabe werden automatisch entfernt) und in `chrome://extensions` die alte Erweiterung entfernen und den neuen `extension`-Ordner laden.

## Sicherheit & Rechtliches

Der Server ist für dein Heimnetz gedacht. Gib Port 8765 **nicht** im Router frei – für unterwegs besser ein VPN wie Tailscale oder WireGuard.
Lade nur Inhalte herunter, die du herunterladen darfst; beachte die Nutzungsbedingungen der jeweiligen Seiten und das Urheberrecht.

## Mitentwickeln

Einrichten, Testen und Release: [CONTRIBUTING.md](CONTRIBUTING.md). Stand und nächste Schritte: [PROGRESS.md](PROGRESS.md).

## Lizenz

[MIT](LICENSE). Kinbox nutzt [yt-dlp](https://github.com/yt-dlp/yt-dlp), [gallery-dl](https://github.com/mikf/gallery-dl), [ffmpeg](https://ffmpeg.org) und [deno](https://deno.com) – diese werden getrennt installiert und haben eigene Lizenzen. Der Schriftzug „Kinbox“ nutzt [Unbounded](https://github.com/googlefonts/unbounded) (SIL Open Font License 1.1). Das versteckte Geräusch (`furz.mp3`) ist ein gekürzter, lauter gestellter Ausschnitt aus [„farts, pieruja“](https://freesound.org/people/YleArkisto/sounds/425594/) von Yle Arkisto / Zache ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)).
