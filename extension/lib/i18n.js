// Kinbox – Übersetzung. Die Oberfläche ist auf Deutsch geschrieben; ist der Browser
// nicht auf Deutsch eingestellt, übersetzt diese Datei alle sichtbaren Texte ins Englische.
// Liegt identisch in extension/lib/i18n.js und server/static/i18n.js – beide gleich halten!
// Neue Texte: unten in EN (feste Texte) bzw. PAT (Texte mit Platzhaltern {0}, {1} …) ergänzen.
// Führende/abschließende Symbole (⬇ ✓ … : ?) werden automatisch beibehalten.
(() => {
  const EN = {
    // ---- Startseite, Clips, Mini-Player
    "Clips": "Clips", "Klein weiterlaufen lassen": "Keep playing in mini player", "Groß anzeigen": "Expand", "Weiterschauen": "Continue watching", "Abspielen": "Play", "Überrasch mich": "Surprise me", "Neu bei dir": "New for you", "Von der Familie": "From the family", "Musik": "Music", "Zurückblättern": "Scroll back", "Weiterblättern": "Scroll forward", "Umgebungslicht": "Ambient light", "Im Player öffnen": "Open in player", "Klein weiterlaufen lassen (O)": "Keep playing in mini player (O)",
    // ---- allgemein
    "Einstellungen": "Settings", "Einstellungen öffnen": "Open settings", "Mediathek": "Library", "Mediathek öffnen": "Open library",
    "Speichern": "Save", "Abbrechen": "Cancel", "Löschen": "Delete", "Schließen": "Close", "Übernehmen": "Apply", "Ändern": "Change",
    "Entfernen": "Remove", "Kopieren": "Copy", "Kopiert": "Copied", "Gespeichert": "Saved", "Gelöscht": "Deleted", "Umbenennen": "Rename",
    "Exportieren": "Export", "Importieren": "Import", "Zurücksetzen": "Reset", "Fehler": "Error", "Unbekannter Fehler": "Unknown error",
    "Ja": "Yes", "Nein": "No", "Aus": "Off", "aus": "off", "An": "On", "Alle": "All", "alle": "all", "Keine": "None", "Auswahl": "Selection",
    "Name": "Name", "Bild": "Image", "Datei": "File", "Dateien": "Files", "Ordner": "Folder", "Farbe": "Color", "Link": "Link", "Hilfe": "Help",
    "Video": "Video", "Videos": "Videos", "Audio": "Audio", "Bilder": "Images", "Download": "Download", "Herunterladen": "Download",
    "Warteschlange": "Queue", "Qualität": "Quality", "Format": "Format", "Original": "Original", "Codec": "Codec", "Automatisch": "Automatic",
    "Breite": "Width", "Bitrate": "Bitrate", "Start": "Start", "Ende": "End", "Sprachen": "Languages", "Vorschau": "Preview",
    "Vorschaubild": "Thumbnail", "Von": "From", "von": "of", "Bis": "To", "Tagen": "days", "Beste": "Best", "Wartet": "Waiting",
    "Fertig": "Done", "Abgebrochen": "Cancelled", "Lädt": "Loading", "Lädt herunter": "Downloading", "Lädt Infos": "Fetching info",
    "Verarbeitet": "Processing", "Unterbrochen": "Interrupted", "Hallo": "Hello", "Meine": "Mine", "Neueste": "Newest", "Älteste": "Oldest",
    "Größte": "Largest", "Cookies": "Cookies", "Admin": "Admin", "Token": "Token", "Profil": "Profile", "gerade eben": "just now",
    "heute": "today", "gestern": "yesterday", "Server nicht erreichbar.": "Server not reachable.", "Verbinde …": "Connecting …",
    "Verbunden!": "Connected!", "Server": "Server", "server": "server",

    // ---- Popup
    "Noch kein Server eingerichtet.": "No server set up yet.", "Link einfügen oder Seite öffnen …": "Paste a link or open a page …",
    "Infos laden": "Load info", "MP4 (empfohlen)": "MP4 (recommended)", "H.264 (kompatibel)": "H.264 (compatible)", "AV1 (klein)": "AV1 (small)",
    "60 fps bevorzugen": "Prefer 60 fps", "Danach umwandeln": "Convert afterwards", "Verkleinern": "Shrink", "Bilder pro Sekunde": "Frames per second",
    "25 (flüssig)": "25 (smooth)", "Tipp: vorher zuschneiden – GIFs gehen bis 90 Sekunden.": "Tip: trim first – GIFs can be up to 90 seconds.",
    "25 MB · E-Mail": "25 MB · Email", "Original zusätzlich behalten": "Also keep the original", "VBR beste": "VBR best",
    "Musik-Modus: Interpret & Titel sauber, quadratisches Cover": "Music mode: clean artist & title, square cover",
    "Lautstärke angleichen (loudnorm)": "Normalize volume (loudnorm)", "TikTok: nur die Musik (ohne Stimme)": "TikTok: music only (no voice)", "nur Musik": "music only",
    "Auf einer Profilseite (Instagram, TikTok) wird das Profilbild gespeichert.": "On a profile page (Instagram, TikTok) the profile picture is saved.", "Vorschaubild speichern als": "Save thumbnail as", "Zuschneiden": "Trim",
    "ganzes Video": "whole video", "Aktuelle Position im Video übernehmen": "Use the current position in the video", "jetzt": "now",
    "Framegenau schneiden (etwas langsamer)": "Frame-accurate cut (a bit slower)", "Beim Ziehen im Video mitspringen": "Seek the video while dragging",
    "Kapitel": "Chapters", "Jedes Kapitel als eigene Datei": "Each chapter as its own file", "Playlist": "Playlist", "nur dieses Video": "only this video",
    "Nur dieses": "Only this one", "Ganze Playlist": "Whole playlist", "ganze Playlist": "whole playlist", "Untertitel": "Subtitles",
    "Untertitel herunterladen": "Download subtitles", "(Komma-getrennt, z. B. de,en oder en.*)": "(comma-separated, e.g. en,de or en.*)",
    "Automatische Untertitel verwenden": "Use automatic subtitles", "In Video einbetten (sonst als Datei)": "Embed in video (otherwise as a file)",
    "Als Kapitel markieren": "Mark as chapters", "Herausschneiden": "Cut out", "Sponsor": "Sponsor", "Eigenwerbung": "Self-promotion",
    "Intro": "Intro", "Abspann": "Outro", "Füller": "Filler", "Musik: Nicht-Musik": "Music: non-music", "Erweitert": "Advanced",
    "Vorschaubild einbetten": "Embed thumbnail", "Metadaten einbetten (Titel, Kanal …)": "Embed metadata (title, channel …)",
    "Kapitelmarken einbetten": "Embed chapter markers", "Vorschaubild zusätzlich als Datei": "Also save thumbnail as a file",
    "Beschreibung als .txt": "Description as .txt", "Info-JSON speichern": "Save info JSON", "Ordnerstruktur": "Folder structure",
    "Alles in einen Ordner": "Everything in one folder", "Nach Kanal / Account": "By channel / account",
    "Plex / Jellyfin (Kanal › Jahr › Folge)": "Plex / Jellyfin (channel › year › episode)", "Musik (Interpret › Titel)": "Music (artist › title)",
    "Unterordner auf dem Server": "Subfolder on the server", "z. B. Musik/Playlists": "e.g. Music/Playlists", "Dateiname": "File name",
    "Tempolimit": "Speed limit", "Parallele Teile": "Parallel fragments",
    "Schon geladene Videos überspringen (Archiv)": "Skip videos already downloaded (archive)", "Auf diesen PC": "To this PC", "Auf PC": "To PC",
    "Download startet erst im Nachtfenster (Einstellungen)": "Download only starts in the night window (settings)", "Nachts": "At night",
    "nachts": "at night", "Preset": "Preset", "Als Preset": "As preset", "Erledigte entfernen": "Remove finished", "Noch keine Downloads.": "No downloads yet.",
    "Öffne ein Video und klick auf „Herunterladen\".": "Open a video and click \"Download\".", "Kein Video auf dieser Seite": "No video on this page",
    "Öffne ein Video oder füge oben einen Link ein.": "Open a video or paste a link above.", "eingebettet": "embedded", "Beste Qualität": "Best quality",
    "beste Qualität": "best quality", "Standard": "Default", "Aktuelle Einstellungen speichern": "Save current settings",
    "Auch als Standard verwenden": "Also use as default", "Als Standard gespeichert": "Saved as default", "Ungültiger Link": "Invalid link",
    "Der Link muss mit http:// oder https:// beginnen.": "The link must start with http:// or https://", "Lade Infos …": "Loading info …",
    "Livestream – wird ab jetzt aufgenommen, bis er endet.": "Livestream – will be recorded from now until it ends.",
    "In Mediathek ansehen": "View in library", "Verfügbar": "Available", "Keine manuellen Untertitel": "No manual subtitles",
    "automatische Sprachen": "automatic languages", "Kein laufendes Video im Tab gefunden.": "No playing video found in the tab.",
    "Lade Playlist …": "Loading playlist …", "Bitte zuerst einen Link eingeben.": "Please enter a link first.",
    "Mindestens ein Kapitel auswählen.": "Select at least one chapter.", "Welche Playlist-Einträge? z. B. 1-5,8": "Which playlist items? e.g. 1-5,8",
    "Wird gesendet …": "Sending …", "Zur Warteschlange hinzugefügt": "Added to queue", "Kein Server eingestellt": "No server configured",
    "Auf dem Server fehlt ffmpeg – MP3, Zuschneiden und Zusammenführen funktionieren nicht.": "ffmpeg is missing on the server – MP3, trimming and merging won't work.",
    "Auf dem Server fehlt deno – YouTube funktioniert evtl. nicht zuverlässig.": "deno is missing on the server – YouTube may not work reliably.",
    "Geplant für die Nacht": "Scheduled for the night", "Datei gelöscht": "File deleted", "Jetzt starten": "Start now", "Nochmal": "Retry",
    "Datei löschen": "Delete file", "Wirklich löschen?": "Really delete?", "Log ausblenden": "Hide log", "Log": "Log",
    "Datei auf dem Server gelöscht": "File deleted on the server", "Herunterladen …": "Download …",

    // ---- Einstellungen der Erweiterung
    "Kinbox – Einstellungen": "Kinbox – Settings", "Mit deinem Server verbinden": "Connect to your server",
    "Die Adresse und den Token zeigt": "The address and token are shown by", "beim Start auf dem Server an (Token steht auch in": "when it starts on the server (the token is also in",
    "Server-Adresse": "Server address", "aus settings.json": "from settings.json", "Speichern & testen": "Save & test",
    "Unterwegs-Adresse (optional)": "Away address (optional)", "(über die Unterwegs-Adresse)": "(via the away address)",
    "Z. B. die Tailscale-Adresse. Antwortet die Server-Adresse nicht, nimmt Kinbox automatisch diese.": "E.g. the Tailscale address. If the server address doesn't respond, Kinbox uses this one automatically.", "Server": "Server",
    "(nur Admin)": "(admin only)", "Profile für die Familie verwaltest du in der": "You manage family profiles in the", "Mediathek → Profil → Familie": "library → Profile → Family",
    "Download-Ordner auf dem Server": "Download folder on the server", "Gleichzeitige Downloads": "Simultaneous downloads", "yt-dlp aktualisieren": "Update yt-dlp",
    "YouTube ändert oft etwas – wenn Downloads plötzlich scheitern, hilft meist ein Update.": "YouTube changes things often – if downloads suddenly fail, an update usually helps.",
    "Automatisch aufräumen": "Automatic clean-up", "Gilt nur für": "Applies only to", "deine": "your",
    "Dateien. Jederzeit umschaltbar und frei kombinierbar. Gelöscht werden nur Dateien, die Kinbox selbst geladen hat – und nie welche, die du in der Mediathek mit „Behalten“ markiert hast.": "files. Can be switched any time and combined freely. Only files Kinbox downloaded itself are deleted – never ones you marked \"Keep\" in the library.",
    "Löschen, sobald ich die Datei auf PC oder Handy geladen habe": "Delete once I've downloaded the file to my PC or phone",
    "Nach so vielen Tagen löschen": "Delete after this many days", "(0 = aus)": "(0 = off)", "Speicherlimit in GB": "Storage limit in GB",
    "(0 = aus, älteste zuerst)": "(0 = off, oldest first)", "Nachts laden": "Download at night",
    "Downloads mit „Nachts\" starten erst in diesem Zeitfenster (gilt für die ganze Familie).": "Downloads marked \"At night\" only start in this time window (applies to the whole family).",
    "Jetzt aufräumen": "Clean up now", "Verhalten": "Behavior", "Aussehen": "Appearance", "Presets": "Presets", "Stil": "Style", "Klassisch": "Classic", "Schlicht": "Clean", "Papier": "Paper", "Terminal": "Terminal",
    "Violett": "Violet", "Blau": "Blue", "Petrol": "Teal", "Grün": "Green", "Orange": "Orange", "Rot": "Red", "Pink": "Pink", "Graphit": "Graphite", "„Kinbox\"-Button unter YouTube-Videos anzeigen": "Show the \"Kinbox\" button below YouTube videos",
    "„Kinbox\"-Button über Videos auf TikTok, Instagram, X und Reddit": "\"Kinbox\" button on videos on TikTok, Instagram, X and Reddit",
    "Benachrichtigung, wenn ein Download fertig ist": "Notify me when a download is finished", "Tastenkürzel": "Keyboard shortcuts",
    "Popup ·": "popup ·", "sofort laden ·": "download now ·", "als MP3.": "as MP3.",
    "Eigene Presets legst du im Popup über „★ Als Preset\" an. Dort kannst du sie auch als Standard festlegen.": "Create your own presets in the popup via \"★ As preset\". You can also set one as default there.",
    "Standard-Einstellungen zurücksetzen": "Reset default settings",
    "Nur im Heimnetz nutzen – den Port nicht im Router freigeben. Für unterwegs lieber VPN (z. B. WireGuard/Tailscale).": "Use only on your home network – don't forward the port on your router. For on the go, use a VPN (e.g. WireGuard/Tailscale).",
    "Zurückgesetzt": "Reset", "Bitte die Adresse des Servers eintragen.": "Please enter the server's address.", "fehlt": "missing", "vorhanden": "available",
    "Angemeldet als": "Signed in as", "Der Token stimmt nicht. Kopiere ihn aus dem Server-Fenster oder aus settings.json.": "The token is wrong. Copy it from the server window or from settings.json.",
    "Prüfe: Läuft start.bat auf dem Server? Stimmt die IP? Ist Port 8765 in der Windows-Firewall freigegeben (install.bat als Admin)?": "Check: is start.bat running on the server? Is the IP right? Is port 8765 open in the Windows firewall (install.bat as admin)?",
    "nach dem Laden aufs Gerät": "after downloading to a device", "Gespeichert. Automatisches Aufräumen ist aus.": "Saved. Automatic clean-up is off.",
    "Nichts zu löschen – alles innerhalb deiner Regeln.": "Nothing to delete – everything is within your rules.", "Aktualisiere … (kann dauern)": "Updating … (may take a while)",
    "Video → GIF": "Video → GIF", "Eingebaut ·": "Built-in ·", "Als Standard": "As default", "Neuer Name:": "New name:",
    // 4.0
    "Höchstens wie viele MB?": "At most how many MB?", "Sprachen (mit Komma trennen, z. B. de,en)": "Languages (comma-separated, e.g. de,en)", "Werbung rausschneiden": "Cut out sponsors",
    "Nur YouTube: Stellen, die andere Zuschauer bei SponsorBlock gemeldet haben.": "YouTube only: segments other viewers reported to SponsorBlock.", "Nur markieren": "Only mark",
    "Abo-Aufrufe": "Subscribe reminders", "TikTok: nur die Musik, ohne Stimme": "TikTok: music only, no voice", "Sortieren": "Sort into", "sortiert": "sorted",
    "Schon geladene Videos überspringen": "Skip videos already downloaded", "Beschreibung als Textdatei": "Description as text file", "Für Profis": "For experts", "Format, Tempo …": "Format, speed …",
    "Ordner und Dateien": "Folders and files", "8 (klein)": "8 (small)", "Zusätzlich als MP3": "Also as MP3", "Beste (variabel)": "Best (variable)",
    "Interpret und Titel sauber, quadratisches Cover": "Clean artist and title, square cover", "Dateiname-Vorlage": "File name template", "Hilfe zur Dateiname-Vorlage": "Help for the file name template",
    "Auf Standard zurücksetzen": "Reset to my defaults", "Was laden?": "What to download?",
    "Adresse und Token stehen im Fenster des Servers, wenn du Kinbox dort startest.": "Address and token are shown in the server window when you start Kinbox there.",
    "Adresse für unterwegs (optional)": "Address when away (optional)",
    "Zum Beispiel über Tailscale. Kinbox nimmt sie von selbst, wenn die normale Adresse nicht antwortet.": "For example via Tailscale. Kinbox uses it automatically if the normal address does not answer.",
    "aus dem Fenster des Servers": "from the server window", "Gemerkte Auswahl": "Saved selections",
    "Eine eigene Auswahl speicherst du auf der Download-Seite mit „＋ Merken“. Hier kannst du sie umbenennen, löschen oder zum Standard machen.": "Save your own selection on the download page with \"＋ Save\". Here you can rename it, delete it or make it the default.",
    "Mehr": "More", "Schneiden, GIF, Verkleinern …": "Trim, GIF, shrink …", "Nie automatisch löschen": "Never delete automatically", "Original öffnen": "Open original",
    "Gilt sofort und nur für": "Applies immediately and only to",
    "Dateien. Was du im Player auf „Nie automatisch löschen“ stellst, bleibt immer.": "files. Anything set to \"Never delete automatically\" in the player always stays.",
    "Löschen, sobald ich die Datei aufs Gerät geladen habe": "Delete once I have saved the file to my device", "Nach einer Zeit löschen": "Delete after some time", "7 Tage": "7 days",
    "30 Tage": "30 days", "90 Tage": "90 days", "Eigene": "Custom", "Nach wie vielen Tagen?": "After how many days?", "Speicher begrenzen": "Limit storage", "Wie viele GB?": "How many GB?",
    "Alte Links und Verbindungen enden": "Old links and connections stop working", "Kanal öffnen": "Open channel", "Automatisch löschen?": "Delete automatically?", "Einschalten": "Turn on",
    "Bild ändern": "Change picture", "Abo löschen": "Delete subscription",
    "Dateien verschwinden aus Kinbox, sobald du sie aufs Gerät geladen hast.": "Files disappear from Kinbox once you have saved them to your device.",
    "Dateien mit „Nie automatisch löschen“ bleiben.": "Files set to \"Never delete automatically\" stay.", "Name, PIN, Speicher": "Name, PIN, storage",
    "Name, PIN, Speicher, Rechte": "Name, PIN, storage, rights", "＋ Merken": "＋ Save", "Auswahl speichern": "Save selection", "Auswahl merken": "Save selection", "Aus der Liste": "Remove from list",
    "Läuft überall": "Plays everywhere", "auch auf alten Geräten": "even on old devices", "beides auf einmal": "both at once", "Mit Cover": "With cover",
    "Titel und Interpret sauber": "clean title and artist", "ohne Werbung": "no sponsors", "Eigene Größe": "Custom size", "MB eingeben": "enter MB", "passt immer": "always works",
    "verlustfrei": "lossless", "für Apple-Geräte": "for Apple devices", "klein und gut": "small and good", "unkomprimiert": "uncompressed", "am kleinsten": "smallest",
    "HD, spart Platz": "HD, saves space", "für unterwegs": "for on the go", "ganz klein": "tiny", "schärfer": "sharper", "noch schärfer": "even sharper", "so gut es geht": "as good as possible",
    "Weitere": "More", "Weniger": "Less", "ausblenden": "hide", "Sehr groß": "Very large", "Groß": "Large", "Technische Angaben": "Technical details", "Noch nichts gemerkt.": "Nothing saved yet.",
    "Vorlagen für die Knöpfe auf Webseiten": "Templates for the buttons on websites", "Verbindung": "Connection", "Start und Hinweise": "Start and notifications", "App-Update": "App update",
    "Der Token stimmt nicht. Kopiere ihn aus dem Server-Fenster oder lass dir einen neuen Einladungslink schicken.": "The token is wrong. Copy it from the server window or ask for a new invite link.",
    "Öffne eine deiner Dateien und tippe auf „Teilen“.": "Open one of your files and tap \"Share\".",
    "Öffne eine Datei und tippe auf „Mehr“ → „Zur Sammlung“ – oder wähle mehrere mit „Auswählen“.": "Open a file and tap \"More\" → \"Add to collection\" – or pick several with \"Select\".",
    "Dein Browser hat die Ordnerauswahl abgeschaltet – bei Brave ist das ab Werk so. Ohne sie kann die Erweiterung sich nicht selbst erneuern.": "Your browser has folder selection turned off – Brave does this by default. Without it the extension cannot update itself.",
    "So geht es: Klick auf „Schalter öffnen“, stell „File System Access API“ auf „Enabled“ und starte den Browser neu. Danach kannst du hier den Ordner auswählen.": "Here is how: click “Open switch”, set “File System Access API” to “Enabled” and restart the browser. Then you can choose the folder here.",
    "läuft überall": "plays everywhere", "spart Platz": "saves space", "Titel und Bild": "title and picture", "zum Verschicken": "for sending", "kurz und stumm": "short and silent", "eigene Auswahl": "your own choice",
    "Ausschnitt": "Clip", "Optionen": "Options", "Andere Ecke": "Move", "Podcast": "Podcast", "WhatsApp (15 MB)": "WhatsApp (15 MB)",
    "Schalter öffnen": "Open switch", "Rückgängig": "Undo", "Wiederhergestellt": "Restored",
    "Eigener Name": "Your own name", "Eigene Farbe": "Your own colour", "Startton": "Start sound", "Bleibt still, wenn das Handy stumm ist oder schon etwas läuft": "Stays silent if the phone is muted or something is already playing", "Viele Browser spielen ihn erst ab, wenn sie dieser Seite Ton erlauben": "Many browsers only play it once they allow sound on this page", "Verlauf": "Gradient", "Eine oder zwei Farben": "One or two colours", "Eine Farbe": "One colour", "Zwei Farben": "Two colours", "Erste Farbe": "First colour", "Zweite Farbe": "Second colour", "Verbunden": "Connected", "Nicht verbunden": "Not connected", "Sehr dunkle Farben sieht man auf dunklem Hintergrund kaum.": "Very dark colours are hard to see on a dark background.", "Farbkreis": "Colour wheel", "Helligkeit": "Brightness", "Hex-Code": "Hex code", "Hell oder dunkel": "Light or dark", "Aufbau": "Layout", "Aktualisierung": "Update", "Sucht nach einer neuen Version …": "Looking for a new version …", "Zeig der Erweiterung einmal ihren eigenen Ordner auf diesem PC. Danach holt sie neue Versionen selbst.": "Show the extension its own folder on this PC once. After that it fetches new versions by itself.", "Du weißt nicht, wo er liegt? Öffne „chrome://extensions“, klick bei Kinbox auf „Details“ und sieh unter „Quelle“ nach.": "Not sure where it is? Open “chrome://extensions”, click “Details” on Kinbox and look at “Source”.", "Anderen Ordner wählen": "Choose another folder", "Ordner auswählen": "Choose folder", "Installiert": "Installed", "Neu": "New", "Du hast die neueste Version.": "You have the latest version.", "Fragt Chrome nach der Erlaubnis und bietet „bei jedem Besuch“ an, nimm das. Dann passiert es beim nächsten Mal ganz ohne Klick.": "If Chrome asks for permission and offers “on every visit”, choose that. Next time it then happens without a click.", "Das ist nicht der Ordner, aus dem diese Erweiterung geladen ist.": "This is not the folder this extension was loaded from.", "Ordner gemerkt.": "Folder saved.", "Ohne die Erlaubnis von Chrome kann sie ihre Dateien nicht austauschen.": "Without Chrome's permission it cannot replace its files.", "Der gemerkte Ordner passt nicht mehr – bitte noch einmal auswählen.": "The saved folder no longer matches – please choose it again.", "Fertig – startet neu …": "Done – restarting …", "Lädt herunter …": "Downloading …", "Tauscht die Dateien aus – das kann eine halbe Minute dauern …": "Replacing the files – this can take half a minute …", "Die Datei ist beschädigt": "The file is damaged", "Unbekannte Version": "Unknown version", "Die neue Version lässt sich gerade nicht herunterladen": "The new version cannot be downloaded right now", "Du hast schon die neueste Version": "You already have the latest version", "Aktualisieren": "Update", "Kinbox holt sie für dich, ganz ohne Zip-Datei.": "Kinbox fetches it for you, no zip file needed.", "Nur ein Stück laden …": "Download only a part …", "Noch nicht angemeldet – wähle dein Profil": "Not signed in yet – pick your profile", "Neue Version der Erweiterung": "New version of the extension", "Sie liegt schon bereit.": "It is ready to use.", "Jetzt neu starten": "Restart now", "Einmal einrichten, danach hält Kinbox die Erweiterung von selbst aktuell.": "Set it up once, after that Kinbox keeps the extension up to date by itself.", "1. Diese Adresse in einem neuen Tab öffnen und dort oben rechts den „Entwicklermodus“ einschalten:": "1. Open this address in a new tab and turn on “Developer mode” at the top right:", "2. Auf „Entpackte Erweiterung laden“ klicken, diesen Ordner einfügen und „Ordner auswählen“ drücken:": "2. Click “Load unpacked”, paste this folder and press “Select folder”:", "3. Es öffnet sich ein Kinbox-Fenster: dein Profil antippen, fertig. Eine ältere Kinbox-Erweiterung danach entfernen.": "3. A Kinbox window opens: tap your profile, done. Then remove any older Kinbox extension.", "Auf diesem PC läuft Kinbox nicht selbst:": "Kinbox does not run on this PC itself:", "Erweiterung herunterladen": "download the extension", ", entpacken und in Chrome unter „chrome://extensions“ mit „Entpackte Erweiterung laden“ hinzufügen. Danach in ihren Einstellungen unter „Aktualisierung“ einmal den Ordner zeigen, dann holt sie neue Versionen selbst.": ", unzip it and add it in Chrome under “chrome://extensions” with “Load unpacked”. Then show it the folder once in its settings under “Update”, after that it fetches new versions by itself.", "Zum Verbinden von Hand:": "To connect manually:", "Zeigen": "Show", "Seite der Erweiterungen": "Extensions page", "Ordner der Erweiterung": "Extension folder", "Das geht nur auf dem PC, auf dem Kinbox läuft": "This only works on the PC that runs Kinbox", "klein": "small", "Kanal abonnieren": "Subscribe to channel", "Playlist abonnieren": "Subscribe to playlist", "neue Videos kommen von selbst": "new videos arrive by themselves", "Abo beendet – geladene Videos bleiben": "Subscription ended – downloaded videos stay", "In Sammlung": "Add to collection", "Anlegen": "Create", "keine": "none", "Diese Sammlung gibt es nicht mehr": "This collection no longer exists", "Den Token kannst du auch leer lassen und dich danach im Kinbox-Fenster unter „Profil“ anmelden.": "You can also leave the token empty and sign in afterwards in the Kinbox window under “Profile”.", "Die Adresse stimmt. Klick jetzt oben im Browser auf das Kinbox-Symbol, dann auf „Profil“ und wähle dein Profil aus.": "The address is correct. Now click the Kinbox icon at the top of the browser, then “Profile”, and pick your profile.", "an": "on", "Anderen Link einfügen": "Paste another link", "Zuletzt geladen": "Recently downloaded", "Ganze Mediathek öffnen": "Open full library", "Auf diesen PC laden": "Save to this PC", "In der Mediathek ansehen": "View in library", "Wird auf diesen PC geladen": "Saving to this PC", "Lässt sich hier nicht abspielen – öffne es in der Mediathek.": "Cannot be played here – open it in the library.", "Knöpfe auf Webseiten": "Buttons on websites", "Unter YouTube-Videos": "Below YouTube videos", "Auf TikTok, Instagram, X und Reddit": "On TikTok, Instagram, X and Reddit", "Benachrichtigen, wenn fertig": "Notify me when done", "Server und alle Einstellungen": "Server and all settings", "Lade …": "Loading …", "Gilt für dein Profil: in der Mediathek, in der App und hier.": "Applies to your profile: in the library, in the app and here.", "Knöpfe und Hinweise": "Buttons and notifications", "Suche": "Search", "Sammlungen": "Collections", "1 Datei": "1 file", "Navigation": "Navigation", "Seitenleiste": "Sidebar", "Menü und Sammlungen links": "Menu and collections on the left", "Kino": "Cinema", "Großes Bild bis zum Rand": "Large picture, edge to edge", "Legacy": "Legacy", "Wie bis Version 4.1": "As in versions up to 4.1", "Gilt für die Webseite am Computer. Am Handy und in der App ändert sich nichts.": "Applies to the website on a computer. Nothing changes on phones or in the app.", "Tiefschwarz für OLED": "Pure black for OLED", "Warm und hell": "Warm and light", "Eckig, Computer-Schrift": "Square, computer font", "wie das Original": "same as the original", "Die Datei konnte nicht gelesen werden.": "The file could not be read.",

    // ---- Hintergrund & Seiten-Buttons
    "Mit Kinbox herunterladen": "Download with Kinbox", "Standard-Einstellungen": "Default settings", "Mit Optionen…": "With options…",
    "Mit Optionen …": "With options …", "Mit Optionen … (zuschneiden, Kapitel …)": "With options … (trim, chapters …)", "Mehr Optionen": "More options",
    "Download fehlgeschlagen": "Download failed", "Download fertig": "Download finished", "Auf diesen PC speichern": "Save to this PC",
    "Speichern fehlgeschlagen": "Saving failed", "Unbekannte Nachricht": "Unknown message", "1080p MP4 (überall abspielbar)": "1080p MP4 (plays everywhere)",
    "720p klein": "720p small", "Musik mit Tags & Cover": "Music with tags & cover", "Musik verlustfrei (FLAC)": "Lossless music (FLAC)",
    "WhatsApp-tauglich (≤ 15 MB)": "WhatsApp-ready (≤ 15 MB)", "Podcast (MP3, ohne Sponsoren)": "Podcast (MP3, no sponsors)",
    "Kein Server eingestellt – öffne die Einstellungen.": "No server configured – open the settings.", "Zeitüberschreitung – Server antwortet nicht.": "Timeout – server isn't responding.",
    "Server nicht erreichbar. Läuft er und stimmt die Adresse?": "Server not reachable. Is it running and is the address right?",
    "Kinbox: Erweiterung wurde neu geladen – bitte Seite aktualisieren.": "Kinbox: the extension was reloaded – please refresh the page.",
    "Adresse nicht gefunden": "Address not found", "Video-Adresse nicht gefunden – öffne das Video einzeln": "Video address not found – open the video on its own",
    "Seite neu laden": "Reload page",

    // ---- Mediathek
    "Mediathek · Kinbox": "Library · Kinbox", "Wer schaut": "Who's watching", "PIN eingeben": "Enter PIN", "Anderes Profil": "Other profile",
    "Profil & Einstellungen": "Profile & settings", "Familie": "Family", "Alle Personen": "Everyone", "Alle Profile": "All profiles", "Du siehst die Dateien aller Profile, auch nicht geteilte.": "You are seeing the files of all profiles, including unshared ones.", "nur meine zeigen": "show only mine", "Suchen": "Search", "Auf dieses Gerät": "To this device",
    "Link herunterladen": "Download a link", "Was": "What", "Video – beste Qualität": "Video – best quality", "Video – 1080p (überall abspielbar)": "Video – 1080p (plays everywhere)",
    "Video – 720p klein": "Video – 720p small", "FLAC verlustfrei": "FLAC lossless", "Podcast (ohne Sponsoren)": "Podcast (no sponsors)",
    "Erst nachts laden": "Download at night", "Direkt aus der Teilen-Funktion am Handy": "Straight from your phone's share menu",
    "Diese Adresse ruft der Kurzbefehl auf –": "The shortcut calls this address –", "wird durch den geteilten Link ersetzt. Sie enthält": "is replaced by the shared link. It contains",
    "persönlichen Schlüssel, Downloads landen also in deinem Bereich.": "personal key, so downloads land in your area.", "Android": "Android", "iPhone": "iPhone",
    "App „HTTP Shortcuts\" → ＋ → Create from scratch → Methode GET, obige Adresse, [LINK] durch eine globale „Static Variable\" mit „Allow Receiving Value from Share Dialog\" ersetzen.": "App \"HTTP Shortcuts\" → ＋ → Create from scratch → method GET, the address above, replace [LINK] with a global \"Static Variable\" with \"Allow Receiving Value from Share Dialog\".",
    "App „Kurzbefehle\" → neuer Kurzbefehl → „Im Share-Sheet anzeigen\" (URLs) → Aktion „URL\" mit obiger Adresse, [LINK] durch „Kurzbefehleingabe\" ersetzen → „Inhalte von URL abrufen\".": "App \"Shortcuts\" → new shortcut → \"Show in Share Sheet\" (URLs) → action \"URL\" with the address above, replace [LINK] with \"Shortcut Input\" → \"Get Contents of URL\".",
    "Mein Profil": "My profile", "Aufräumen": "Clean-up", "PIN (4–8 Ziffern, leer = ohne PIN)": "PIN (4–8 digits, empty = no PIN)", "unverändert": "unchanged",
    "Eigenes Bild hochladen": "Upload your own picture", "Ausschnitt ändern": "Adjust crop", "Bild entfernen": "Remove picture", "Bild zuschneiden": "Crop picture",
    "Schon automatisch zugeschnitten. Zum Anpassen das Bild ziehen und zoomen – im Kreis liegt, was in der kleinen Ansicht zu sehen ist.": "Already cropped automatically. Drag and zoom the picture to adjust it – the circle shows what is visible in the small view.",
    "Bildausschnitt – mit den Pfeiltasten verschieben, + und − zoomen": "Crop area – move with the arrow keys, zoom with + and −",
    "Dieses Bild kann der Browser nicht öffnen – bitte als JPG oder PNG speichern (iPhone-Fotos sind oft HEIC).": "The browser can't open this picture – please save it as JPG or PNG (iPhone photos are often HEIC).",
    "Das ist kein Bild (JPG, PNG oder WebP)": "That is not a picture (JPG, PNG or WebP)", "Das Bild konnte nicht gelesen werden": "The picture could not be read",
    "Auf dem Server fehlt ffmpeg": "ffmpeg is missing on the server",
    "PIN entfernen": "Remove PIN", "Browser-Erweiterung einrichten": "Set up the browser extension",
    "In den Einstellungen der Erweiterung diese beiden Werte eintragen:": "Enter these two values in the extension's settings:", "Profil wechseln": "Switch profile",
    "Dateien. Jederzeit umschaltbar und kombinierbar. Dateien mit „Behalten“ werden nie automatisch gelöscht.": "files. Can be switched any time and combined. Files marked \"Keep\" are never deleted automatically.",
    "Löschen, nachdem ich die Datei auf PC/Handy geladen habe": "Delete after I've downloaded the file to my PC/phone", "Nach Tagen löschen (0 = aus)": "Delete after days (0 = off)",
    "Speicherlimit in GB (0 = aus)": "Storage limit in GB (0 = off)", "Zuletzt aufgeräumt": "Recently cleaned up",
    "Jede Person hat einen eigenen Bereich, eine eigene Warteschlange und eigene Aufräum-Regeln. Über „Einladen\" bekommt jemand einen Link, der ihn direkt anmeldet.": "Everyone has their own area, their own queue and their own clean-up rules. \"Invite\" gives someone a link that signs them in directly.",
    "Person hinzufügen": "Add person", "PIN (optional)": "PIN (optional)", "Speicher-Kontingent in GB (0 = unbegrenzt)": "Storage quota in GB (0 = unlimited)",
    "Auch Admin (darf Familie & Server verwalten)": "Also admin (may manage family & server)", "Hinzufügen": "Add", "Bei allen aufräumen": "Clean up for everyone",
    "Bitte Profil wählen": "Please choose a profile", "Weitere Personen legt der Admin unter Profil → Familie an.": "The admin adds more people under Profile → Family.",
    "Deine Dateien werden automatisch gelöscht": "Your files are deleted automatically", "ändern": "change", "einschalten": "turn on",
    "Automatisches Aufräumen ist": "Automatic clean-up is", "– deine Dateien bleiben, bis du sie löschst.": "– your files stay until you delete them.",
    "Nichts gefunden.": "Nothing found.", "Noch nichts geteilt.": "Nothing shared yet.",
    "Öffne eine deiner Dateien und tippe auf „Mit Familie teilen“.": "Open one of your files and tap \"Share with family\".",
    "Noch nichts heruntergeladen.": "Nothing downloaded yet.", "Tippe unten auf „Download“ und füge einen Link ein.": "Tap \"Download\" below and paste a link.", "Tippe auf „＋ Link“ oder nutze die Browser-Erweiterung.": "Tap \"＋ Link\" or use the browser extension.",
    "Wird gleich gelöscht": "Will be deleted soon", "Wird nie automatisch gelöscht": "Never deleted automatically", "Mit der Familie geteilt": "Shared with the family",
    "Keine Vorschau": "No preview", "Dieses Format kann der Browser nicht abspielen – lade die Datei herunter.": "The browser can't play this format – download the file.",
    "Geteilt": "Shared", "Mit Familie teilen": "Share with family", "Behalten (an)": "Keep (on)", "Behalten": "Keep",
    "Auswählen": "Select", "Favorit": "Favourite", "Favorit (an)": "Favourite (on)", "Favoriten": "Favourites", "Sammlung": "Collection",
    "Zur Sammlung": "Add to collection", "Aus Sammlung": "Remove from collection", "Teilen": "Share", "Aufs Gerät": "To device",
    "Neue Sammlung, z. B. Kinderlieder": "New collection, e.g. Kids songs", "Dateiname auch ändern": "Also rename the file", "Neuer Name": "New name",
    "Zu den Favoriten hinzugefügt": "Added to favourites", "Aus den Favoriten entfernt": "Removed from favourites", "Umbenannt": "Renamed",
    "Aus der Sammlung entfernt": "Removed from the collection", "Noch keine Sammlung – leg unten eine an.": "No collection yet – create one below.",
    "Name der neuen Sammlung:": "Name of the new collection:", "Neuer Name:": "New name:", "Sammlung umbenennen": "Rename collection",
    "Sammlung löschen (Dateien bleiben)": "Delete collection (files stay)", "Bitte einen Namen eingeben": "Please enter a name",
    "Zu viele Sammlungen": "Too many collections", "Datei konnte nicht umbenannt werden (wird sie gerade benutzt?)": "File could not be renamed (is it in use?)",
    "Noch keine Favoriten.": "No favourites yet.", "Öffne eine Datei und tippe auf „Favorit“.": "Open a file and tap \"Favourite\".",
    "Diese Sammlung ist noch leer.": "This collection is still empty.",
    "Öffne eine Datei und tippe auf „Zur Sammlung“ – oder wähle mehrere mit „Auswählen“.": "Open a file and tap \"Add to collection\" – or pick several with \"Select\".",
    "Die ganze Familie sieht das jetzt": "The whole family can see this now", "Nur noch für dich sichtbar": "Now only visible to you",
    "Normal – darf aufgeräumt werden": "Normal – may be cleaned up", "Wird nachts geladen": "Will be downloaded at night", "Wird heruntergeladen …": "Downloading …",
    "keine PIN": "no PIN", "(Hauptordner)": "(main folder)", "Nichts zu löschen": "Nothing to delete", "Nichts zu löschen – alle halten ihre Regeln ein": "Nothing to delete – everyone is within their rules",
    "Einladen": "Invite", "Bearbeiten": "Edit", "Neuer Token": "New token", "Wirklich? Dateien behalten": "Really? Keep files", "und Dateien löschen": "and delete files",
    "Einladung kopiert – per WhatsApp o. ä. schicken": "Invitation copied – send it via WhatsApp or similar", "Einladung kopieren:": "Copy invitation:",
    "Neuen Token erstellen": "Create new token", "Fertig": "Done",
    "Bist du sicher? Dabei wird die Verbindung getrennt: App, Browser-Erweiterung und Einladungslinks mit dem alten Token funktionieren nicht mehr.": "Are you sure? This cuts the connection: the app, the browser extension and invite links using the old token stop working.",
    "Damit wieder eine Verbindung besteht, muss dort in den Einstellungen der neue Token eingetragen werden.": "To connect again, enter the new token in the settings there.",
    "Trage ihn auf den anderen Geräten in den Einstellungen ein oder schicke über „Einladen“ einen neuen Link.": "Enter it in the settings on the other devices, or send a new link with “Invite”.",
    "Musik": "Music", "Klein": "Small", "mit Ton": "with sound", "nur der Ton": "sound only", "für WhatsApp": "for WhatsApp", "Höchstens": "At most", "Mehr Optionen": "More options", "Als Preset": "Save as preset",
    "Etwas anderes laden": "Download something else", "Nur das Vorschaubild": "Thumbnail only", "Link einfügen …": "Paste a link …", "Aus der Zwischenablage einfügen": "Paste from clipboard", "Kopierten Link verwenden?": "Use copied link?", "Ausblenden": "Hide",
    "Was möchtest du laden?": "What do you want to download?", "Füge oben einen Link ein oder teile ein Video aus einer anderen App mit Kinbox.": "Paste a link above or share a video from another app with Kinbox.", "Kein Link in der Zwischenablage.": "No link in the clipboard.",
    "Läuft gerade": "In progress", "Hat nicht geklappt": "Didn't work", "Liste leeren": "Clear list", "Details": "Details", "Details ausblenden": "Hide details", "Weitere Aktionen": "More actions", "Aus der Liste entfernen": "Remove from list", "Das hat leider nicht geklappt": "Unfortunately that didn't work",
    "Filter": "Filter", "Updates": "Updates",
    "PIN (optional, 4–8 Ziffern)": "PIN (optional, 4–8 digits)", "4–8 Ziffern": "4–8 digits",
    "Profil bearbeiten": "Edit profile", "Design": "Design", "Server-Einstellungen": "Server settings", "App & Verbindung": "App & connection", "Emoji wählen": "Choose emoji", "Eigenes Bild": "Own picture", "Hintergrund": "Background",
    "Gilt für dein Profil: in der App, in der Mediathek und in der Browser-Erweiterung.": "Applies to your profile: in the app, the library and the browser extension.",
    "Gilt für dein Profil – auch in der Mediathek und in der App.": "Applies to your profile – also in the library and the app.",
    "Startanimation beim Öffnen zeigen": "Show start animation when opening", "Anmelden": "Sign in", "Zurück": "Back",
    "Wirklich?": "Really?", "keine (optional)": "none (optional)", "entfernen": "remove", "markieren": "mark", "Eingebaut": "Built-in", "Original-Audio": "Original audio", "Musik-Tags": "Music tags", "(du)": "(you)", "Alter Link & Erweiterung hören auf zu funktionieren": "The old link & extension stop working", "(Admin)": "(admin)",

    // ---- Server-Meldungen
    "Ungültige URL": "Invalid URL", "Ungültige Playlist-Auswahl (Beispiel: 1-5,8,10)": "Invalid playlist selection (example: 1-5,8,10)",
    "Dateinamen-Vorlage darf keine absoluten Pfade oder '..' enthalten": "The file name template must not contain absolute paths or '..'",
    "Unbekanntes Audioformat": "Unknown audio format", "Ungültige Audio-Bitrate": "Invalid audio bitrate", "Unbekanntes Bildformat": "Unknown image format",
    "Unbekannter Video-Codec": "Unknown video codec", "Unbekannter Container": "Unknown container", "Ungültige Qualität": "Invalid quality", "Unbekannter Modus": "Unknown mode",
    "Das Ende muss nach dem Start liegen": "The end must be after the start", "Ungültige Untertitel-Sprachen": "Invalid subtitle languages",
    "Unbekannte Umwandlung": "Unknown conversion", "GIF und Verkleinern gehen nur im Video-Modus": "GIF and shrinking only work in video mode",
    "Ungültiger Zeitpunkt": "Invalid time", "Ungültiges Tempolimit (z. B. 5M oder 500K)": "Invalid speed limit (e.g. 5M or 500K)",
    "Server wurde neu gestartet": "Server was restarted", "Video und Ton zusammenführen": "Merging video and audio", "Audio umwandeln": "Converting audio",
    "Metadaten schreiben": "Writing metadata", "Untertitel einbetten": "Embedding subtitles", "Abschnitte entfernen": "Removing segments",
    "Kapitel aufteilen": "Splitting chapters", "Container umwandeln": "Converting container", "Bild umwandeln": "Converting image",
    "Untertitel umwandeln": "Converting subtitles", "Kein Vorschaubild gefunden": "No thumbnail found", "Lädt Fotos": "Downloading photos", "Keine Fotos gefunden": "No photos found",
    "gallery-dl fehlt – bitte „pip install gallery-dl“ ausführen": "gallery-dl is missing – please run “pip install gallery-dl”",
    "Zu viele falsche Versuche – bitte 5 Minuten warten.": "Too many wrong attempts – please wait 5 minutes.",
    "Die PIN muss aus 4–8 Ziffern bestehen.": "The PIN must have 4–8 digits.", "auf Gerät geladen": "downloaded to device", "GIF erstellen": "Creating GIF",
    "Videolänge unbekannt – Verkleinern nicht möglich": "Video length unknown – can't shrink", "Verkleinern (1/2)": "Shrinking (1/2)", "Verkleinern (2/2)": "Shrinking (2/2)",
    "Falscher oder fehlender Token": "Wrong or missing token", "Nur für den Admin": "Admin only", "nicht gefunden": "not found", "eigene Einstellung": "own setting",
    "Profil nicht gefunden": "Profile not found", "Falsche PIN": "Wrong PIN", "Bitte einen Namen angeben": "Please enter a name", "Diesen Namen gibt es schon": "This name already exists",
    "Ungültiges Kontingent": "Invalid quota", "Es muss mindestens einen Admin geben": "There must be at least one admin",
    "Du kannst dein eigenes Profil nicht löschen": "You can't delete your own profile", "Zeitüberschreitung beim Abrufen der Infos": "Timeout while fetching info",
    "Kein Link gefunden": "No link found", "Auftrag läuft noch": "Job is still running", "Erst abbrechen, dann löschen": "Cancel first, then delete",
    "Das gehört jemand anderem": "That belongs to someone else", "Datei konnte nicht gelöscht werden (wird sie gerade benutzt?)": "File could not be deleted (is it in use?)",
    "Uhrzeit bitte als HH:MM angeben": "Please enter the time as HH:MM", "Update läuft bereits": "Update already running",
    "cookies.txt hochladen": "Upload cookies.txt", "Keine Cookies eingerichtet": "No cookies set up", "Cookies gespeichert": "Cookies saved",
    "Cookies auch für die anderen Profile nutzen": "Use the cookies for the other profiles too", "Server-Fehler": "Server error",
    "Aus: nur Admin-Aufträge laden mit deinen Cookies. YouTube-Verlauf, „Später ansehen“ und „Mag ich“ sind für andere Profile immer gesperrt.": "Off: only admin downloads use your cookies. YouTube history, “Watch later” and “Liked” are always blocked for other profiles.",
    "Alle Cookies entfernen?": "Remove all cookies?", "Datei zu groß": "File too large",
    "Das ist keine cookies.txt – bitte mit „Get cookies.txt LOCALLY“ exportieren": "This isn't a cookies.txt – please export it with \"Get cookies.txt LOCALLY\"",
    "Kinbox-Update": "Kinbox update", "Jetzt aktualisieren": "Update now", "Suche nach Updates …": "Checking for updates …",
    "Lade Update …": "Downloading update …", "Kinbox startet neu …": "Kinbox is restarting …",
    "Kinbox jetzt aktualisieren? Der Server startet dafür kurz neu.": "Update Kinbox now? The server will restart briefly.",
    "Kinbox antwortet nicht – bitte Seite neu laden": "Kinbox isn't responding – please reload the page",
    "Erst laufende Downloads abwarten, dann aktualisieren": "Wait for running downloads to finish, then update",
    "Kinbox ist schon aktuell": "Kinbox is already up to date",
    "Diese YouTube-Liste ist privat und nur für den Admin abrufbar": "This YouTube list is private and only available to the admin",
    "Start und Ende des Nachtfensters dürfen nicht gleich sein": "Start and end of the night window must not be the same",
    "Update hat zu lange gedauert": "The update took too long",
    "Unbekannte Adresse – Kinbox einmal mit Token (Erweiterung/App) über diese Adresse öffnen oder sie in settings.json unter allowed_hosts eintragen": "Unknown address – open Kinbox once with a token (extension/app) via this address or add it to allowed_hosts in settings.json",
    // ---- Android-App
    "App-Version": "App version", "Nach Update suchen": "Check for update", "Updates der App kommen von deinem Kinbox-Server.": "App updates come from your Kinbox server.",
    "Aufs Handy": "To phone", "Willkommen bei": "Welcome to",
    "Verbinde die App einmal mit deiner Kinbox zu Hause – danach kannst du Videos aus jeder App über „Teilen“ laden.": "Connect the app to your Kinbox at home once – then you can download videos from any app via \"Share\".",
    "Lass dir einen Einladungslink schicken – der Admin erstellt ihn unter Profil → Familie → Einladen.": "Ask for an invite link – the admin creates it under Profile → Family → Invite.",
    "Tippe in WhatsApp & Co. lange auf den Link → Teilen → Kinbox.": "In WhatsApp & co., long-press the link → Share → Kinbox.",
    "Oder kopiere den Link und tippe hier:": "Or copy the link and tap here:", "Link aus der Zwischenablage einfügen": "Paste link from clipboard",
    "Link von Hand eingeben": "Enter link manually", "Verbinden": "Connect", "Oder Adresse und Token einzeln:": "Or address and token separately:",
    "Funktioniert nur im WLAN zu Hause.": "Only works on the home Wi-Fi.", "Android-App einrichten": "Set up Android app",
    "1. „Kinbox.apk“ aus dem": "1. Get \"Kinbox.apk\" from the", "neuesten Release": "latest release", "aufs Handy laden und installieren.": "onto your phone and install it.",
    "2. Hier am Handy auf „Mit der App verbinden“ tippen.": "2. On your phone, tap \"Connect with the app\" here.", "Mit der App verbinden": "Connect with the app",

    // ---- Bearbeiten (Mediathek), Video + Audio, schwebender Knopf
    "Als Audio speichern": "Save as audio", "In MP4 umwandeln": "Convert to MP4", "Ton entfernen": "Remove sound", "Drehen": "Rotate",
    "Lautstärke angleichen": "Normalize volume", "Format ändern": "Change format", "Zielgröße": "Target size", "Richtung": "Direction",
    "90° nach rechts": "90° clockwise", "90° nach links": "90° counter-clockwise", "Original behalten": "Keep the original", "Starten": "Start", "Jetzt": "Now",
    "Regler ziehen oder abspielen und an der richtigen Stelle auf „Jetzt“ tippen.": "Drag the slider, or play it and tap \"Now\" at the right moment.",
    "Speichert nur den Ton – z. B. als MP3 für Voicemod, OBS oder Soundboards.": "Saves only the sound – e.g. as MP3 for Voicemod, OBS or soundboards.",
    "MP4 (H.264) spielt überall – OBS, Handy, Fernseher.": "MP4 (H.264) plays everywhere – OBS, phone, TV.",
    "GIFs gehen bis 90 Sekunden – vorher zuschneiden.": "GIFs can be up to 90 seconds – trim first.", "Für WhatsApp, Discord oder E-Mail.": "For WhatsApp, Discord or email.",
    "Macht zu leise oder zu laute Dateien gleichmäßig laut.": "Makes files that are too quiet or too loud evenly loud.",
    "Wird bearbeitet – erscheint gleich in der Mediathek": "Editing – it will show up in the library shortly",
    "Unbekannte Bearbeitung": "Unknown edit", "Das geht mit dieser Datei nicht": "That doesn't work with this file", "Bitte Start oder Ende angeben": "Please enter a start or end",
    "Ungültiger Winkel": "Invalid angle", "Diese Datei hat keinen Ton": "This file has no sound", "Die Datei gibt es nicht mehr": "The file no longer exists",
    "Bearbeitet": "Editing", "Audio-Datei erstellen": "Creating audio file", "Video + MP3 (beides)": "Video + MP3 (both)",
    "Zusätzlich als Audio-Datei (MP3 – Format wie unter „Audio“)": "Also save as audio file (MP3 – format as under \"Audio\")",
    "Knopf in andere Ecke": "Move button to another corner", "Auf dieser Seite ausblenden": "Hide on this site", "Position über dem Video": "Position on the video",
    "Oben links": "Top left", "Oben rechts": "Top right", "Unten links": "Bottom left", "Unten rechts": "Bottom right", "Anzeigen auf": "Show on",
    "Ganze Playlist laden": "Download whole playlist", "z. B. Musikvideos 4K": "e.g. music videos 4K",
    "Suchen (Taste /)": "Search (key /)", "Sortierung": "Sort order", "Längste": "Longest", "Seite": "Site", "Alle Seiten": "All sites", "Person": "Person",
    "Neue Sammlung": "New collection", "Sammlung anlegen": "Create collection", "Vorheriges": "Previous", "Vorheriges (P)": "Previous (P)",
    "Nächstes": "Next", "Nächstes (N)": "Next (N)", "Geschwindigkeit": "Speed", "Geschwindigkeit (S)": "Speed (S)", "Bild-in-Bild": "Picture-in-picture",
    "Bild-in-Bild (I)": "Picture-in-picture (I)", "Bild / Profilbild": "Image / profile picture",
    "TikTok-Sound – wird als Audio geladen (nur die Musik).": "TikTok sound – will be saved as audio (music only).",
    "Das ist ein Profil.": "This is a profile.", "Nur das Profilbild laden": "Download only the profile picture",
    "Profil – die Videos sind hier nicht abrufbar.": "Profile – its videos can't be listed here.",
    // ---- Selbstheilung: Wiederholen, Foto-Beitrag erkennen, verständliche Fehler
    "Wiedergabe": "Play", "Pause": "Pause", "Wiedergabe (Leertaste)": "Play (Space)", "Pause (Leertaste)": "Pause (Space)",
    "Ton aus": "Mute", "Ton an": "Unmute", "Ton aus (M)": "Mute (M)", "Ton an (M)": "Unmute (M)", "Lautstärke": "Volume", "Position": "Position",
    "Vollbild": "Fullscreen", "Vollbild (F)": "Fullscreen (F)", "Vollbild beenden": "Exit fullscreen", "Vollbild beenden (F)": "Exit fullscreen (F)",
    "Zoom zurücksetzen": "Reset zoom", "Zoom zurücksetzen (Z)": "Reset zoom (Z)",
    "Automatisch weiter": "Autoplay next", "Automatisch weiter (A)": "Autoplay next (A)", "Automatisch weiter: an": "Autoplay next: on",
    "Automatisch weiter: aus": "Autoplay next: off", "Tempolimit (MB/s)": "Speed limit (MB/s)", "Frei lassen (GB)": "Keep free (GB)",
    "Tempolimit: 0 = volle Leitung, gilt pro Download. Sind weniger GB frei als angegeben, nimmt Kinbox keine neuen Downloads an (0 = aus).": "Speed limit: 0 = full speed, applies per download. If less than this many GB are free, Kinbox accepts no new downloads (0 = off).",
    "Foto-Beitrag": "Photo post", "Aktualisiert yt-dlp": "Updating yt-dlp",
    "Foto-Beitrag erkannt – Kinbox lädt alle Bilder und die Musik. Im Modus „Audio“ nur die Musik.": "Photo post detected – Kinbox downloads all images and the music. In “Audio” mode only the music.",
    "Foto-Beitrag erkannt – Kinbox lädt alle Bilder.": "Photo post detected – Kinbox downloads all images.",
    "Dieser Foto-Beitrag hat keine Musik – für die Bilder „Video“ oder „Bild“ wählen": "This photo post has no music – choose “Video” or “Image” for the pictures",
    "Zu diesem TikTok-Sound wurde kein Video gefunden – teile stattdessen ein Video mit dem Sound und wähle Audio → „TikTok: nur die Musik“.":
      "No video found for this TikTok sound – share a video that uses the sound instead and choose Audio → “TikTok: music only”.", "Ungültige Position": "Invalid position", "Angefangen": "Started",
    // ---- Abos (Kanäle/Playlists automatisch laden)
    "Abos": "Subscriptions", "Abo hinzufügen": "Add subscription", "Abonnieren": "Subscribe", "Jetzt prüfen": "Check now", "Öffnen": "Open",
    "Kinbox schaut regelmäßig nach neuen Videos eines Kanals oder einer Playlist (YouTube, TikTok-Profil …) und lädt sie in deine Mediathek.": "Kinbox regularly checks a channel or playlist (YouTube, TikTok profile …) for new videos and downloads them to your library.",
    "Link zum Kanal oder zur Playlist": "Link to the channel or playlist", "Name (optional)": "Name (optional)", "wie der Kanal": "same as the channel",
    "Prüfen": "Check", "stündlich": "hourly", "täglich": "daily", "wöchentlich": "weekly", "Höchstens pro Prüfung": "At most per check",
    "Nur Videos ab jetzt (sonst gleich die neuesten laden)": "Only videos from now on (otherwise download the newest right away)",
    "Wird geprüft …": "Checking …", "Noch keine Abos.": "No subscriptions yet.", "Abo löschen? Bisher geladene Videos bleiben.": "Delete subscription? Videos downloaded so far stay.",
    "Abonniert – Kinbox schaut jetzt regelmäßig nach": "Subscribed – Kinbox will now check regularly", "Unbekannte Vorlage": "Unknown preset",
    "Intervall": "Interval", "Anzahl pro Prüfung": "Count per check", "Das hast du schon abonniert": "You're already subscribed to that", "Zu viele Abos": "Too many subscriptions",
    // ---- Auto-Sammlungen
    "Automatisch füllen": "Fill automatically", "Automatik aus": "Automatic off", "Hashtags alter Videos": "Hashtags of older videos",
    "Automatisch füllen: Stichwörter, mit Komma getrennt (z. B. gta, gta5, los santos). Leer = aus.": "Fill automatically: keywords, separated by commas (e.g. gta, gta5, los santos). Empty = off.",
    "Fragt bei YouTube/TikTok einmal die Hashtags der schon geladenen Videos ab, damit Suche und automatische Sammlungen sie finden. Läuft langsam im Hintergrund.": "Asks YouTube/TikTok once for the hashtags of videos you already downloaded, so search and automatic collections can find them. Runs slowly in the background.",
    "Jetzt nachladen": "Fetch now", "Angehalten:": "Stopped:", "Anhalten": "Stop", "Alle erledigt": "All done", "Läuft schon": "Already running",
    // ---- Player: Einstellungsmenü, Untertitel (Stil, Sprachen aus dem Internet), Bild, Ton, Schlaf-Timer, Tasten
    "Player-Einstellungen": "Player settings", "Untertitel (C)": "Subtitles (C)", "Restzeit anzeigen": "Show remaining time", "Zurück": "Back",
    "Untertitel-Stil": "Subtitle style", "Holen …": "Get …", "Kein": "None", "Angepasst": "Adjusted", "Ton": "Sound", "Nachtmodus": "Night mode",
    "Wiederholen": "Loop", "A–B-Wiederholung": "A–B repeat", "Start setzen": "Set start", "Ende setzen": "Set end", "Schlaf-Timer": "Sleep timer",
    "Standbild speichern": "Save still image", "Normal": "Normal", "automatisch": "auto-generated",
    "Weitere Sprachen aus dem Internet": "More languages from the internet", "Zweite Sprache": "Second language", "Verzögerung": "Delay",
    "Früher": "Earlier", "Später": "Later", "Verzögerung zurücksetzen": "Reset delay",
    "Dieses Video hat noch keine Untertitel – du kannst sie vom Original holen.": "This video has no subtitles yet – you can get them from the original.",
    "Dieses Video hat keine Untertitel. Tipp: beim Herunterladen unter „Mehr Optionen“ Untertitel einschalten.": "This video has no subtitles. Tip: turn on subtitles under “More options” when downloading.",
    "Erscheint kleiner über den normalen Untertiteln – praktisch zum Sprachenlernen.": "Shown smaller above the normal subtitles – handy for learning languages.",
    "Untertitel aus dem Internet": "Subtitles from the internet", "Frage beim Original nach …": "Asking the original …",
    "Nochmal versuchen": "Try again", "Das Original hat keine Untertitel.": "The original has no subtitles.",
    "Sprache suchen …": "Search language …",
    "Wird neben dem Video gespeichert und ist danach für alle da, die es sehen dürfen.": "Saved next to the video – then available to everyone who may watch it.",
    "Vom Ersteller": "From the creator", "Automatisch erstellt": "Auto-generated", "Nichts gefunden": "Nothing found",
    "So sehen deine Untertitel aus": "This is how your subtitles look", "Untertitel aus": "Subtitles off", "Schrift": "Font", "Größe": "Size",
    "Fett": "Bold", "Textfarbe": "Text color", "Hintergrund": "Background", "Rand": "Edge", "Unten": "Bottom", "Oben": "Top",
    "Abstand zum Rand": "Distance from edge", "Gut lesbar": "Easy to read", "Serifen": "Serif", "Schreibmaschine": "Typewriter",
    "Verspielt": "Playful", "Schmal": "Narrow", "Weiß": "White", "Gelb": "Yellow", "Türkis": "Turquoise", "Rosa": "Pink",
    "Designfarbe": "Theme color", "Leicht": "Light", "Halb": "Half", "Voll": "Full", "Kontur": "Outline", "Schatten": "Shadow", "Erhaben": "Raised",
    "Gilt für dein Profil auf diesem Gerät. Die Größe passt sich dem Bild an – im Vollbild werden die Untertitel größer, beim Zoomen bleiben sie lesbar.": "Applies to your profile on this device. The size follows the picture – bigger in fullscreen, and still readable when you zoom.",
    "Helligkeit": "Brightness", "Kontrast": "Contrast", "Sättigung": "Saturation",
    "Gilt für alle Videos, bis die Seite neu geladen wird.": "Applies to all videos until the page is reloaded.", "Verstärkung": "Boost",
    "Verstärkung hilft bei sehr leisen Videos (über 200 % kann es verzerren). Nachtmodus macht leise Stellen lauter und laute leiser – gut für abends.": "Boost helps with very quiet videos (above 200 % it may distort). Night mode makes quiet parts louder and loud parts quieter – good for evenings.",
    "Dieser Browser kann den Ton nicht verstärken": "This browser can't boost the sound", "Ende dieses Videos": "End of this video",
    "Hält an in": "Stops in", "Zum Schluss wird der Ton sanft leiser.": "The sound fades out gently at the end.",
    "Schlaf-Timer aus": "Sleep timer off", "Schlaf-Timer: Wiedergabe angehalten": "Sleep timer: playback paused",
    "Standbild gespeichert": "Still image saved", "Standbild ging nicht": "Couldn't save the still image", "Wiederholen: an": "Loop: on",
    "Wiederholen: aus": "Loop: off", "A–B-Wiederholung aus": "A–B repeat off", "Leertaste / K": "Space / K", "Wiedergabe / Pause": "Play / pause",
    "5 s zurück / vor": "Back / forward 5 s", "10 s zurück / vor": "Back / forward 10 s", "Einzelbild zurück / vor": "Previous / next frame",
    "Zu 0 % … 90 % springen": "Jump to 0 % … 90 %", "Lauter / leiser": "Louder / quieter", "Ton aus / an": "Mute / unmute",
    "Untertitel an / aus": "Subtitles on / off", "Untertitel größer / kleiner": "Subtitles bigger / smaller",
    "Untertitel früher / später": "Subtitles earlier / later", "Geschwindigkeit wechseln": "Change speed",
    "Langsamer / schneller": "Slower / faster", "Nächstes / Vorheriges": "Next / previous", "Diese Hilfe": "This help", "Mausrad": "Mouse wheel",
    "Zoomen": "Zoom", "Doppelklick": "Double-click", "Doppeltipp links / rechts": "Double-tap left / right",
    "Für dieses Video gibt es keinen Original-Link": "This video has no original link",
    "Gerade werden schon Untertitel geladen – bitte kurz warten": "Subtitles are already being loaded – please wait a moment",
    "Ungültige Sprache": "Invalid language", "Diese Sprache gibt es dort nicht": "That language isn't available there",
    "Zeitüberschreitung – bitte später nochmal versuchen": "Timed out – please try again later",
    "Untertitel konnten nicht abgefragt werden": "Couldn't look up subtitles", "Keine Untertitel bekommen": "Didn't receive any subtitles",
    "Privat oder nur mit Anmeldung sichtbar": "Private or only visible when signed in", "Anmeldungen": "Sign-ins", "Aktuell": "Up to date", "Im Browser nicht angemeldet": "Not signed in in this browser",
    "Wird übergeben, sobald der Server erreichbar ist": "Will be passed on once the server is reachable",
    "Manche Seiten zeigen Bilder und Videos nur, wenn man angemeldet ist. Hier gibst du Kinbox deine Anmeldung aus diesem Browser mit. Sie bleibt von selbst aktuell.": "Some sites only show pictures and videos when you're signed in. Here you give Kinbox your sign-in from this browser. It stays up to date on its own.",
    "Die Anmeldung liegt nur auf deinem Kinbox-Server und gilt nur für dein Profil. Ausschalten oder im Browser abmelden löscht sie dort wieder.": "The sign-in is stored only on your Kinbox server and is only used for your profile. Switching it off or signing out in the browser deletes it there again.",
    "Dafür braucht dein Kinbox-Server erst ein Update": "Your Kinbox server needs an update for this first", "Nicht mit Kinbox verbunden": "Not connected to Kinbox",
    "Anmeldung gelöscht": "Sign-in deleted", "Anmeldungen löschen": "Delete sign-ins",
    "Ohne diese Erlaubnis kann Kinbox die Anmeldung nicht lesen": "Without this permission Kinbox can't read the sign-in",
    "Du bist auf dieser Seite im Browser nicht angemeldet": "You're not signed in to this site in your browser",
    "Diese Seite kennt Kinbox nicht": "Kinbox doesn't know this site", "Diese Anmeldung gehört zu einem anderen Profil": "This sign-in belongs to another profile",
    "Für Instagram, TikTok, X, Reddit und Facebook geht es einfacher: in der Kinbox-Erweiterung unter Profil → Anmeldungen einschalten. Sonst (z. B. YouTube-Bot-Check, altersbeschränkte Videos): im Browser einloggen, mit der Erweiterung „Get cookies.txt LOCALLY“ exportieren und hier hochladen. Mehrere Seiten nacheinander hochladen geht.": "For Instagram, TikTok, X, Reddit and Facebook there's an easier way: switch it on in the Kinbox extension under Profile → Sign-ins. Otherwise (e.g. YouTube's bot check, age-restricted videos): log in in your browser, export with the \"Get cookies.txt LOCALLY\" extension and upload here. You can upload several sites one after another.",
  };
  // Texte mit Platzhaltern – {0}, {1} … werden selbst wieder übersetzt (z. B. „heute“).
  const PAT = [
    ["{0}-Anmeldung mitgeben", "Use my {0} sign-in"], ["{0}-Anmeldung übernommen", "{0} sign-in saved"],
    ["Melde dich im Browser bei {0} an – Kinbox übernimmt es dann von selbst", "Sign in to {0} in your browser – Kinbox then picks it up on its own"],
    ["Eigene Anmeldungen aus der Erweiterung: {0}. Dauerhaft ausschalten kannst du sie dort im Profil.", "Your sign-ins from the extension: {0}. To switch them off for good, use the profile page there."],
    ["Die Anmeldung für diese Seite gilt nicht mehr – melde dich dort im Browser neu an ({0})", "The sign-in for this site is no longer valid – sign in there again in your browser ({0})"],
    ["Die Anmeldung für diese Seite gilt nicht mehr – melde dich dort im Browser neu an", "The sign-in for this site is no longer valid – sign in there again in your browser"],
    ["Privat oder nur mit Anmeldung sichtbar – Cookies hochladen hilft meistens", "Private or only visible when signed in – uploading cookies usually helps"],
    ["Alle deine Dateien, die älter als {0} Tage sind, werden gelöscht – auch die schon vorhandenen.", "All your files older than {0} days will be deleted – including existing ones."], ["Brauchen deine Dateien mehr als {0} GB, werden die ältesten gelöscht – auch schon vorhandene.", "If your files take up more than {0} GB, the oldest are deleted – including existing ones."], ["„{0}“ gemerkt", "\"{0}\" saved"], ["bis {0} MB", "up to {0} MB"], ["{0} px breit", "{0} px wide"], ["{0} angelegt – jetzt auf „Einladen“ tippen", "{0} created – now tap \"Invite\""],
    ["{0} Videos hinzugefügt", "{0} videos added"], ["Läuft: {0} / {1}", "Running: {0} / {1}"], ["{0} Videos ohne Hashtags", "{0} videos without hashtags"],
    ["Audio-Datei: {0}", "Audio file: {0}"], ["Datei konnte nicht gespeichert werden: {0}", "File could not be saved: {0}"], ["{0} ausgewählt", "{0} selected"], ["{0} gingen nicht", "{0} failed"],
    ["{0} Dateien wirklich löschen?", "Really delete {0} files?"], ["Sammlung „{0}“ löschen? Die Dateien bleiben erhalten.", "Delete collection \"{0}\"? The files stay."],
    ["Aus „{0}“ entfernt", "Removed from \"{0}\""], ["In „{0}“ gelegt", "Added to \"{0}\""], ["Profilbild {0}", "Profile picture {0}"],
    ["{0} – Instagram-Profilbilder gehen nur mit Instagram-Cookies", "{0} – Instagram profile pictures only work with Instagram cookies"],
    ["Eingerichtet für: {0}", "Set up for: {0}"],
    ["Neuer Versuch ({0})", "Retrying ({0})"], ["{0} frei", "{0} free"],
    ["Zu wenig Speicherplatz frei ({0} GB) – in der Mediathek aufräumen oder die Grenze in den Einstellungen senken", "Not enough free disk space ({0} GB) – clean up in the library or lower the limit in the settings"], ["Foto-Beitrag · {0} Bilder · {1}", "Photo post · {0} images · {1}"], ["Foto-Beitrag · {0} Bilder", "Photo post · {0} images"],
    ["Fertig, aber nicht alles hat geklappt ({0}×): {1}", "Done, but not everything worked ({0}×): {1}"],
    ["Hier wurde nichts zum Herunterladen gefunden ({0})", "Nothing to download was found here ({0})"],
    ["Die Seite hat etwas geändert – yt-dlp kommt damit gerade nicht klar ({0})", "The site changed something – yt-dlp can't handle it right now ({0})"],
    ["Kein Speicherplatz mehr oder kein Schreibzugriff auf den Download-Ordner ({0})", "No disk space left or no write access to the download folder ({0})"],
    ["In deinem Land nicht verfügbar ({0})", "Not available in your country ({0})"],
    ["Privat oder nur mit Anmeldung sichtbar – Cookies hochladen hilft meistens ({0})", "Private or only visible when signed in – uploading cookies usually helps ({0})"],
    ["Die Seite bremst gerade (zu viele Anfragen) – später nochmal versuchen ({0})", "The site is throttling right now (too many requests) – try again later ({0})"],
    ["Nicht (mehr) verfügbar – gelöscht, gesperrt oder der Link stimmt nicht ({0})", "Not available (any more) – deleted, blocked or the link is wrong ({0})"],
    ["Keine Verbindung zur Seite ({0})", "No connection to the site ({0})"],
    ["Aufs Handy ({0})", "To phone ({0})"], ["Lädt herunter ({0})", "Downloading ({0})"], ["Lädt Fotos ({0})", "Downloading photos ({0})"], ["gallery-dl nicht gefunden: {0}", "gallery-dl not found: {0}"],
    ["Kein Video gefunden – Foto-Beitrag? Einfach „Herunterladen“ drücken, Kinbox lädt dann die Bilder. ({0})", "No video found – a photo post? Just press “Download”, Kinbox will fetch the images. ({0})"], ["Interner Fehler: {0}", "Internal error: {0}"], ["yt-dlp beendet mit Code {0}", "yt-dlp exited with code {0}"],
    ["Ungültige Zeitangabe: {0} (Format z. B. 1:23 oder 01:02:03)", "Invalid time: {0} (format e.g. 1:23 or 01:02:03)"],
    ["Ungültiger Wert für {0}", "Invalid value for {0}"], ["{0} muss zwischen {1} und {2} liegen", "{0} must be between {1} and {2}"],
    ["Dein Speicher ist voll ({0} GB). Lösche etwas in der Mediathek oder frag den Admin.", "Your storage is full ({0} GB). Delete something in the library or ask the admin."],
    ["älter als {0} Tage", "older than {0} days"], ["Speicherlimit {0} GB", "storage limit {0} GB"], ["ffmpeg-Fehler: {0}", "ffmpeg error: {0}"],
    ["Für ein GIF ist das Video zu lang ({0} s). Bitte vorher auf max. 90 s zuschneiden.", "The video is too long for a GIF ({0} s). Please trim it to max. 90 s first."],
    ["Zu lang für {0} MB – bei dieser Größe gehen etwa {1} Minuten. Bitte zuschneiden.", "Too long for {0} MB – that size fits about {1} minutes. Please trim."],
    ["Ordner nicht nutzbar: {0}", "Folder not usable: {0}"],
    ["Zu viele falsche Versuche – bitte {0} Minuten warten.", "Too many wrong attempts – please wait {0} minutes."], ["yt-dlp nicht gefunden: {0}", "yt-dlp not found: {0}"],
    ["Neue Version {0} verfügbar (installiert: {1})", "New version {0} available (installed: {1})"], ["Kinbox {0} ist aktuell", "Kinbox {0} is up to date"],
    ["Kinbox {0} ist installiert", "Kinbox {0} is installed"], ["Update fehlgeschlagen: {0}", "Update failed: {0}"], ["GitHub nicht erreichbar: {0}", "GitHub unreachable: {0}"],
    ["Preset „{0}\" gespeichert", "Preset \"{0}\" saved"], ["Playlist · {0} Videos · {1}", "Playlist · {0} videos · {1}"], ["Playlist · {0} Videos", "Playlist · {0} videos"],
    ["Schon in der Kinbox ({0})", "Already in Kinbox ({0})"], ["vor {0} Tagen", "{0} days ago"], ["vor {0} Min.", "{0} min ago"], ["vor {0} Std.", "{0} h ago"],
    ["+ {0} weitere", "+ {0} more"], ["{0} · Verbunden · {1}", "{0} · Connected · {1}"], ["Verbunden · {0}", "Connected · {0}"], ["Ziel: {0}", "Destination: {0}"],
    ["noch {0}", "{0} left"], ["{0} Dateien", "{0} files"], ["Angemeldet als {0}", "Signed in as {0}"], ["Alle aufs Gerät ({0})", "All to this device ({0})"], ["{0} Dateien werden geladen …", "Downloading {0} files …"], ["Auf PC ({0})", "To PC ({0})"], ["Videos in „{0}\"", "Videos in \"{0}\""],
    ["✓ Zur Warteschlange hinzugefügt: {0}", "✓ Added to queue: {0}"],
    ["{0} Dateien · {1}", "{0} files · {1}"], ["Gespeichert. Automatisch löschen: {0}", "Saved. Delete automatically: {0}"], ["{0} Dateien gelöscht.", "{0} files deleted."],
    ["{0} Dateien gelöscht", "{0} files deleted"], ["Gespeichert. Ordner: {0} · parallel: {1}", "Saved. Folder: {0} · parallel: {1}"],
    ["Audio · {0}", "Audio · {0}"], ["Video → max. {0} MB", "Video → max. {0} MB"], ["Video · {0} · {1}", "Video · {0} · {1}"],
    ["nach {0} Tagen", "after {0} days"], ["ab {0} GB (älteste zuerst)", "above {0} GB (oldest first)"], ["ab {0} GB", "above {0} GB"],
    ["{0} von {1} GB genutzt", "{0} of {1} GB used"], ["{0} genutzt von {1} GB · Ordner:", "{0} used of {1} GB · Folder:"], ["{0} genutzt · Ordner:", "{0} used · Folder:"],
    ["{0} · Ordner", "{0} · Folder"], ["{0} Downloads aktiv", "{0} downloads active"], ["{0} entfernt – Dateien gehören jetzt dir", "{0} removed – the files are yours now"],
    ["{0} entfernt, {1} Dateien gelöscht", "{0} removed, {1} files deleted"], ["{0} angelegt – jetzt auf „✉ Einladen“ tippen", "{0} added – now tap \"✉ Invite\""],
    ["Aktuell: yt-dlp {0}", "Up to date: yt-dlp {0}"], ["Update fehlgeschlagen: yt-dlp {0}", "Update failed: yt-dlp {0}"],
    ["Weiter bei {0}", "Resuming at {0}"],
    ["alle {0} Std.", "every {0} h"], ["Geprüft {0}", "Checked {0}"], ["{0} neu", "{0} new"],
    ["Neuen Token für {0} erstellen?", "Create a new token for {0}?"], ["Farbe {0}", "Color {0}"], ["Das Bild ist zu groß (höchstens {0} MB)", "The picture is too large (max. {0} MB)"], ["Akzentfarbe {0}", "Accent color {0}"],
  ];
  const lang = /^de\b/i.test((navigator.languages && navigator.languages[0]) || navigator.language || "") ? "de" : "en";
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pats = PAT.map(([de, en]) => [new RegExp("^" + esc(de).replace(/\\\{(\d)\\\}/g, "([\\s\\S]+?)") + "$"), en]);
  const SPLIT = /^([^\p{L}\p{N}(]*)([\s\S]*?)([^\p{L}\p{N})]*)$/u;
  const cache = new Map();

  function lookup(text) {
    if (EN[text] !== undefined) return EN[text];
    const [, a, c, z] = text.match(SPLIT);
    if (c !== text && EN[c] !== undefined) return a + EN[c] + z;
    for (const [re, en] of pats) {
      const m = text.match(re) || (c !== text && c.match(re));
      if (m) return (m[0] === text ? "" : a) + en.replace(/\{(\d)\}/g, (_, i) => tr(m[+i + 1])) + (m[0] === text ? "" : z);
    }
    return null;
  }
  // Übersetzt einen Text (Leerzeichen am Rand bleiben erhalten). Unbekanntes bleibt unverändert.
  // Der Zwischenspeicher ist begrenzt – Seiten mit vielen wechselnden Texten (Titel, Zahlen) füllen ihn sonst endlos.
  function tr(s) {
    if (lang === "de" || typeof s !== "string") return s;
    const key = s.trim();
    if (!key || !/\p{L}/u.test(key)) return s;
    let r = cache.get(key);
    if (r === undefined) {
      if (cache.size >= 2000) cache.clear();
      r = lookup(key);
      cache.set(key, r);
    }
    return r == null ? s : s.replace(key, r);
  }

  const ATTRS = ["title", "placeholder", "aria-label", "alt"];
  const SKIP = /^(SCRIPT|STYLE|TEXTAREA|CODE|PRE)$/;
  function attrs(el) {
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (v) { const n = tr(v); if (n !== v) el.setAttribute(a, n); }
    }
  }
  // Übersetzt ein Element samt Inhalt (für Seiten-Buttons der Content-Skripte).
  function walk(n) {
    if (n.nodeType === 3) {
      if (SKIP.test(n.parentNode?.nodeName || "") || n.nodeValue.length > 600) return;   // nie Code anfassen
      const v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; return;
    }
    if (n.nodeType !== 1 || SKIP.test(n.tagName) || n.getAttribute("translate") === "no") return;
    attrs(n);
    for (const c of n.childNodes) walk(c);
  }

  globalThis.t = tr;
  globalThis.translateEl = walk;
  globalThis.LANG = lang;

  // Seiten mit <script src="…i18n.js" data-auto> werden komplett und laufend übersetzt.
  const me = typeof document !== "undefined" && document.currentScript;
  if (lang === "en" && me && me.hasAttribute("data-auto")) {
    const start = () => {
      document.documentElement.lang = "en";
      document.title = tr(document.title);
      walk(document.body);
      new MutationObserver((ms) => {
        for (const m of ms) {
          if (m.type === "childList") m.addedNodes.forEach(walk);
          else if (m.type === "characterData") walk(m.target);
          else attrs(m.target);
        }
      }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    };
    document.body ? start() : document.addEventListener("DOMContentLoaded", start);
  }
})();
