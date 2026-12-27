"""
Kinbox Server – eine kleine HTTP-API um yt-dlp.

Läuft auf einem Windows- oder Linux-PC im Heimnetz, nimmt Aufträge von der Browser-Erweiterung an,
lädt mit yt-dlp herunter und meldet den Fortschritt zurück.

Start:  python server.py         (oder start.bat)
"""
from __future__ import annotations

import html
import json
import mimetypes
import os
import re
import secrets
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
import uuid
import zlib
from collections import deque
from pathlib import Path

from flask import Flask, Response, abort, g, jsonify, request, send_file

APP_VERSION = "4.5.0"
EXT_VERSION = "4.5.0"      # = version in extension/manifest.json (Test prüft es); ältere Erweiterungen zeigen dann einen Hinweis
FROZEN = getattr(sys, "frozen", False)   # Kinbox.exe (PyInstaller)
BASE_DIR = Path(sys.executable).parent if FROZEN else Path(__file__).resolve().parent
TOOLS_DIR = BASE_DIR / "tools"            # nur Kinbox.exe: yt-dlp, ffmpeg, deno
DOCKER = bool(os.environ.get("KINBOX_DOCKER"))
DATA_DIR = Path(os.environ.get("KINBOX_DATA") or BASE_DIR)   # Docker: Volume /data
SETTINGS_FILE = DATA_DIR / "settings.json"
JOBS_FILE = DATA_DIR / "jobs.json"
LIBRARY_FILE = DATA_DIR / "library.json"
STATIC_DIR = (Path(getattr(sys, "_MEIPASS", BASE_DIR))) / "static"
IS_WINDOWS = os.name == "nt"

DEFAULT_SETTINGS = {
    "host": "0.0.0.0",
    "port": 8765,
    "token": "",                      # wird beim ersten Start erzeugt
    "download_dir": os.environ.get("KINBOX_DOWNLOADS") or str(Path.home() / "Downloads" / "Kinbox"),
    "max_parallel": 2,
    "cookies_file": "",               # optional: Pfad zu cookies.txt (Netscape-Format)
    "ffmpeg_location": "",            # optional: Ordner mit ffmpeg.exe, falls nicht im PATH
    "ytdlp_command": [],              # leer = "python -m yt_dlp" mit diesem Python
    "extra_args": [],                 # wird an jeden Aufruf angehängt
    "site_args": {                    # Zusatz-Argumente nur für bestimmte Seiten
        "tiktok.com": [
            "--user-agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36",
            "--referer", "https://www.tiktok.com/",
        ],
    },
    "keep_history": 200,
    "rate_limit_mb": 0,               # Tempolimit für alle Downloads in MB/s (0 = volle Leitung)
    "min_free_gb": 1,                 # sind weniger GB frei, werden keine neuen Downloads angenommen (0 = aus)
    "auto_retry": 2,                  # so oft wird ein fehlgeschlagener Download von selbst wiederholt (0 = aus)
    "auto_update_ytdlp": True,        # yt-dlp selbst aktualisieren, wenn eine Seite „plötzlich“ nicht mehr geht
    "cleanup": {                      # automatisches Aufräumen (in der Erweiterung umschaltbar)
        "after_pc_download": False,   # nach dem Laden auf PC/Handy vom Server löschen
        "max_age_days": 0,            # 0 = aus, sonst nach X Tagen löschen
        "max_size_gb": 0,             # 0 = aus, sonst älteste löschen, wenn größer
    },
    "night": {"start": "01:00", "end": "07:00"},   # Zeitfenster für „nachts laden"
    "cookies_all_profiles": True,     # Admin-Cookies auch für Aufträge der anderen Profile
    "allowed_hosts": [],              # zusätzliche Hostnamen (z. B. DynDNS) für Profilauswahl/Anmeldung
}
NESTED_DEFAULTS = ("cleanup", "night")

# --------------------------------------------------------------------------- #
# Einstellungen
# --------------------------------------------------------------------------- #

def load_settings() -> dict:
    data = {}
    if SETTINGS_FILE.exists():
        try:
            data = json.loads(SETTINGS_FILE.read_text(encoding="utf-8-sig"))  # -sig: Windows-Editor speichert mit BOM
        except Exception as e:  # kaputte Datei nicht still überschreiben
            print(f"[!] settings.json konnte nicht gelesen werden: {e}")
            sys.exit(1)
    settings = {**DEFAULT_SETTINGS, **data}
    for k in NESTED_DEFAULTS:
        settings[k] = {**DEFAULT_SETTINGS[k], **(data.get(k) or {})}
    changed = data != settings
    if not settings["token"]:
        settings["token"] = secrets.token_urlsafe(18)
        changed = True
    if changed:
        save_settings(settings)
    return settings


def write_atomic(path: Path, text: str) -> None:
    """Erst eigene tmp-Datei, dann umbenennen – ein Absturz hinterlässt nie eine halbe JSON-Datei."""
    tmp = path.with_name(f"{path.name}.{uuid.uuid4().hex[:8]}.tmp")
    tmp.write_text(text, encoding="utf-8")
    replace_file(tmp, path)


def replace_file(tmp: Path, path: Path) -> None:
    for i in range(10):   # Windows: Virenscanner/Leser hält die Zieldatei kurz offen
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            if i == 9:
                tmp.unlink(missing_ok=True)
                raise
            time.sleep(0.1)


def save_settings(settings: dict) -> None:
    write_atomic(SETTINGS_FILE, json.dumps(settings, indent=2, ensure_ascii=False))


FIRST_RUN = not SETTINGS_FILE.exists()
SETTINGS = load_settings()
SETTINGS_LOCK = threading.Lock()


def ytdlp_base() -> list[str]:
    cmd = SETTINGS.get("ytdlp_command") or []
    if not cmd:
        cmd = [str(TOOLS_DIR / "yt-dlp.exe")] if FROZEN else [sys.executable, "-m", "yt_dlp"]
    return list(cmd) + cached("js_args", js_runtime_args)


def js_runtime_args() -> list[str]:
    """yt-dlp nimmt von sich aus nur deno aus dem PATH. Ohne Laufzeit fehlen bei YouTube Formate –
    deshalb eine anders gefundene Laufzeit (deno in ~/.deno, node, bun, quickjs) ausdrücklich angeben."""
    extra = " ".join(str(x) for x in SETTINGS.get("extra_args") or [])
    if "--js-runtimes" in extra or shutil.which("deno"):
        return []
    home_deno = Path.home() / ".deno" / "bin" / ("deno.exe" if IS_WINDOWS else "deno")
    if home_deno.exists():
        return ["--js-runtimes", f"deno:{home_deno}"]
    for exe, name in (("node", "node"), ("bun", "bun"), ("qjs", "quickjs")):
        if shutil.which(exe):
            return ["--js-runtimes", name]
    return []


def gallerydl_base() -> list[str]:
    return [str(TOOLS_DIR / "gallery-dl.exe")] if FROZEN else [sys.executable, "-m", "gallery_dl"]


def download_root() -> Path:
    p = Path(SETTINGS["download_dir"]).expanduser()
    p.mkdir(parents=True, exist_ok=True)
    return p


# --------------------------------------------------------------------------- #
# Validierung & Übersetzung der Optionen in yt-dlp-Argumente
# --------------------------------------------------------------------------- #

TIME_RE = re.compile(r"^\d{1,3}(:\d{1,2}){0,2}(\.\d+)?$")
ITEMS_RE = re.compile(r"^[\d:,\-\s]+$")
LANGS_RE = re.compile(r"^[\w.*,\-]+$")
RATE_RE = re.compile(r"^\d+(\.\d+)?[KMG]?$", re.I)
SB_CATS = {"sponsor", "intro", "outro", "selfpromo", "preview", "filler",
           "interaction", "music_offtopic", "poi_highlight", "chapter"}
AUDIO_FORMATS = {"best", "mp3", "m4a", "opus", "flac", "wav", "aac", "vorbis", "alac"}
CONTAINERS = {"auto", "mp4", "mkv", "webm", "mov"}
VCODECS = {"any": None, "h264": "vcodec:h264", "h265": "vcodec:h265", "vp9": "vcodec:vp9", "av1": "vcodec:av01"}
THUMB_FORMATS = {"jpg", "png", "webp"}


def site_args(url: str) -> list[str]:
    from urllib.parse import urlparse
    host = (urlparse(url).hostname or "").lower()
    out: list[str] = []
    for domain, args in (SETTINGS.get("site_args") or {}).items():
        d = domain.lower().lstrip(".")
        if host == d or host.endswith("." + d):
            out += [str(x) for x in args]
    return out


class OptionError(ValueError):
    pass


def to_seconds(t: str) -> float:
    parts = [float(x) for x in t.split(":")]
    s = 0.0
    for p in parts:
        s = s * 60 + p
    return s


WIN_RESERVED = re.compile(r"^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$", re.I)


def safe_subfolder(sub: str) -> str:
    """Unterordner aus Nutzereingabe: keine Pfad-Tricks, keine Windows-Gerätenamen, nicht beliebig lang/tief."""
    sub = (sub or "").strip().replace("\\", "/")
    parts = [p for p in sub.split("/") if p not in ("", ".", "..")]
    cleaned = [re.sub(r'[<>:"|?*\x00-\x1f]', "_", p)[:80].strip(" .") for p in parts]
    cleaned = ["_" + p if WIN_RESERVED.match(p) else p for p in cleaned if p]
    return "/".join(cleaned[:8])


NAME_MAX = 120                 # eigener Name: längster Dateiname ohne Endung
NAME_LOCK = threading.Lock()
CHAPTER_DIR = " - Kapitel"


def safe_name(name: str, maxlen: int, fallback: str) -> str:
    """Ein Datei-/Ordnername ohne Pfadzeichen; „CON“, „NUL“ … wären unter Windows Geräte statt Dateien."""
    n = re.sub(r'[\\/:*?"<>|\x00-\x1f]', "_", name)[:maxlen].strip(" .") or fallback
    return "_" + n if WIN_RESERVED.match(n) else n


def cut_of(opts: dict) -> tuple[str, str] | None:
    """Gewählter Ausschnitt als ("0:40", "0:52"), leeres Ende = bis zum Schluss; None = ganzes Video (oder Bearbeiten-Auftrag)."""
    trim = opts.get("trim")
    if not isinstance(trim, dict) or opts.get("edit") or opts.get("mode") == "thumbnail":
        return None
    s, e = (str(trim.get(k) or "").strip() for k in ("start", "end"))
    return (s or "0:00", e) if (s or e) and all(not t or TIME_RE.match(t) for t in (s, e)) else None


def custom_name(opts: dict) -> str:
    """Vom Nutzer vor dem Laden vergebener Name („name“) – nur bei einem einzelnen Beitrag, nicht bei Playlists."""
    n = opts.get("name")
    if not isinstance(n, str) or opts.get("playlist", "single") != "single":
        return ""
    return " ".join(re.sub(r"[\x00-\x1f\x7f]", " ", n).split())[:NAME_MAX].strip()


def build_args(opts: dict, job_dir: Path, temp_dir: Path | None = None, archive_dir: Path | None = None) -> list[str]:
    """Prüft alle Optionen (Whitelist) und übersetzt sie – falsche Typen aus dem JSON werden zu OptionError."""
    if not isinstance(opts, dict):
        raise OptionError("Ungültige Optionen")
    for k in ("url", "title", "name", "thumbnail", "subfolder", "filenameTemplate", "playlistItems", "rateLimit"):
        if opts.get(k) is not None and not isinstance(opts[k], str):
            raise OptionError(f"Ungültiger Wert für {k}")
    try:
        return _build_args(opts, job_dir, temp_dir, archive_dir)
    except OptionError:
        raise
    except (TypeError, ValueError, AttributeError) as e:   # z. B. Liste statt Text, {"trim": 5}
        raise OptionError(f"Ungültige Optionen ({e})")


def _build_args(opts: dict, job_dir: Path, temp_dir: Path | None, archive_dir: Path | None) -> list[str]:
    url = (opts.get("url") or "").strip()
    if not re.match(r"^https?://", url):
        raise OptionError("Ungültige URL")

    mode = opts.get("mode", "video")
    # TikTok bietet zusätzlich die reine Musik als Tonspur an – "ba" würde sie nehmen und Stimme/Originalton verlieren
    ba = "ba[format_id!=audio]" if "tiktok.com" in _host(url) else "ba"
    if ba != "ba" and opts.get("musicOnly"):
        ba = "audio"   # Nutzer will genau diese Musikspur (ohne Stimme)
    a: list[str] = [
        "--newline", "--progress", "--no-colors", "--no-simulate", "--ignore-config",
        "--windows-filenames", "--no-part" if opts.get("noPart") else "--part",
        "-P", f"home:{job_dir}",
        "-P", f"temp:{temp_dir or download_root() / '.tmp'}",
        "--progress-template", "download:@@P%(progress)j",
        "--progress-template", "postprocess:@@Q%(progress.status)s|%(progress.postprocessor)s",
        "--print", "before_dl:@@I%(.{title,thumbnail,id,playlist_index,n_entries,extractor_key,uploader,duration,webpage_url,track,vcodec,format_id,resolution,tags,categories,description})j",
        "--print", "after_move:@@F%(filepath|)j",
        "--no-mtime",
    ]

    # ---- Playlist ----------------------------------------------------------
    pl = opts.get("playlist", "single")
    if pl == "all":
        a += ["--yes-playlist"]
    elif pl == "items":
        items = (opts.get("playlistItems") or "").replace(" ", "")
        if not items or not ITEMS_RE.match(items):
            raise OptionError("Ungültige Playlist-Auswahl (Beispiel: 1-5,8,10)")
        a += ["--yes-playlist", "--playlist-items", items]
    else:
        # Einzelvideo bewusst nochmal geladen (z. B. andere Qualität) → vorhandene Datei ersetzen. Sonst meldet
        # yt-dlp still „schon da“ und die alte Datei bleibt. Playlists überspringen Vorhandenes weiter.
        a += ["--no-playlist", "--force-overwrites"]

    # ---- Dateiname ---------------------------------------------------------
    tpl = (opts.get("filenameTemplate") or "").strip()
    organize = opts.get("organize", "flat")
    music = bool(opts.get("musicTags")) and mode != "thumbnail"
    if not tpl:
        if organize == "channel":
            tpl = "%(uploader,channel,extractor)s/%(title)s [%(id)s].%(ext)s"
        elif organize == "plex":
            tpl = ("%(uploader,channel,extractor)s/Season %(upload_date>%Y|0000)s/"
                   "%(uploader,channel,extractor)s - S%(upload_date>%Y|0000)sE%(upload_date>%m%d|0000)s - %(title)s [%(id)s].%(ext)s")
        elif organize == "music" or (music and mode == "audio"):
            tpl = ("%(meta_artist,artist,uploader|Unbekannt)s/%(meta_title,track,title)s.%(ext)s" if organize == "music"
                   else "%(meta_artist,artist,uploader|Unbekannt)s - %(meta_title,track,title)s.%(ext)s")
        elif pl != "single":
            tpl = "%(playlist_title)s/%(playlist_index)03d - %(title)s.%(ext)s"
        else:
            tpl = "%(title)s [%(id)s].%(ext)s"
    # yt-dlp: „thumbnail:/pfad“ (Typ-Präfix) und ~, $VAR, %VAR% würden absolute Pfade außerhalb des Ordners ergeben
    if ".." in tpl or tpl.startswith(("/", "\\", "~")) or re.match(r"^\w+:", tpl) or "$" in tpl \
            or re.search(r"%[A-Za-z_][\w()]*%", re.sub(r"%\([^)]*\)", "", tpl)):
        raise OptionError("Dateinamen-Vorlage darf keine absoluten Pfade oder '..' enthalten")
    # Ausschnitt: eigener Dateiname, sonst überschriebe er das ganze Video (oder einen anderen Ausschnitt)
    if (cut := cut_of(opts)) and tpl.endswith(".%(ext)s"):
        tpl = f"{tpl[:-len('.%(ext)s')]} ({cut[0].replace(':', '.')}-{cut[1].replace(':', '.') or 'Ende'}).%(ext)s"
    a += ["-o", tpl]
    # Eigener Name: hier nur in die Titel-Angaben der Datei; den Dateinamen setzt place_named(), wenn alles fertig ist
    # (als Teil der Vorlage würden %, $ und ~ ausgewertet und Vorhandenes überschrieben)
    name = custom_name(opts)
    if name:
        a += ["--replace-in-metadata", "title", r"(?s)\A.*\Z", name.replace("\\", "\\\\"),
              "--parse-metadata", "%(title)s:%(meta_title)s"]

    # ---- Modus -------------------------------------------------------------
    if mode == "audio":
        fmt = opts.get("audioFormat", "mp3")
        if fmt not in AUDIO_FORMATS:
            raise OptionError("Unbekanntes Audioformat")
        a += ["-f", f"{ba}/b", "-x", "--audio-format", fmt]
        br = str(opts.get("audioBitrate", "best"))
        if fmt not in ("flac", "wav", "alac", "best"):
            if br == "best":
                a += ["--audio-quality", "0"]
            elif br.isdigit() and 32 <= int(br) <= 512:
                a += ["--audio-quality", f"{br}K"]
            else:
                raise OptionError("Ungültige Audio-Bitrate")
    elif mode == "thumbnail":
        tf = opts.get("thumbnailFormat", "jpg")
        if tf not in THUMB_FORMATS:
            raise OptionError("Unbekanntes Bildformat")
        a += ["--skip-download", "--write-thumbnail", "--convert-thumbnails", tf]
    elif mode == "video":
        q = str(opts.get("quality", "best"))
        vcodec = opts.get("vcodec", "any")
        container = opts.get("container", "mp4")
        if vcodec not in VCODECS:
            raise OptionError("Unbekannter Video-Codec")
        if container not in CONTAINERS:
            raise OptionError("Unbekannter Container")
        # Reihenfolge = Vorrang (eigene -S-Felder stehen bei yt-dlp VOR dessen Standard „res“):
        # Auflösung > gewählter Codec > 60 fps – sonst schlägt z. B. 720p60 ein 1440p30
        if q != "best" and not q.isdigit():
            raise OptionError("Ungültige Qualität")
        sort: list[str] = ["res" if q == "best" else f"res:{int(q)}"]
        if VCODECS[vcodec]:
            sort.append(VCODECS[vcodec])
        if opts.get("prefer60fps", True):
            sort.append("fps")
        if container == "mp4":
            sort.append("acodec:m4a")  # AAC-Ton, spielt überall
        a += ["-f", f"bv*+{ba}/b"]
        if sort:
            a += ["-S", ",".join(sort)]
        if container != "auto":
            a += ["--merge-output-format", container, "--remux-video", container]
    else:
        raise OptionError("Unbekannter Modus")

    if mode != "thumbnail":
        # ---- Zuschneiden ---------------------------------------------------
        trim = opts.get("trim") or {}
        start, end = (trim.get("start") or "").strip(), (trim.get("end") or "").strip()
        if start or end:
            for t in (start, end):
                if t and not TIME_RE.match(t):
                    raise OptionError(f"Ungültige Zeitangabe: {t} (Format z. B. 1:23 oder 01:02:03)")
            if start and end and to_seconds(end) <= to_seconds(start):
                raise OptionError("Das Ende muss nach dem Start liegen")
            a += ["--download-sections", f"*{start or '0'}-{end or 'inf'}"]
            if trim.get("precise", True):
                a += ["--force-keyframes-at-cuts"]

        # ---- Kapitel -------------------------------------------------------
        chapters = [c for c in (opts.get("chapters") or []) if isinstance(c, str) and c]
        if chapters:
            rx = "^(?:" + "|".join(re.escape(c) for c in chapters) + ")$"
            a += ["--download-sections", rx]
        if opts.get("splitChapters"):
            a += ["--split-chapters", "-o",
                  f"chapter:%(title)s{CHAPTER_DIR}/%(section_number)02d - %(section_title)s.%(ext)s"]

        # ---- Untertitel ----------------------------------------------------
        subs = opts.get("subs") or {}
        if subs.get("enabled"):
            langs = (subs.get("langs") or "de,en").replace(" ", "")
            if not LANGS_RE.match(langs):
                raise OptionError("Ungültige Untertitel-Sprachen")
            a += ["--write-subs", "--sub-langs", langs]
            if subs.get("auto"):
                a += ["--write-auto-subs"]
            if subs.get("embed") and mode == "video":
                a += ["--embed-subs"]
            else:
                a += ["--convert-subs", subs.get("format", "srt") if subs.get("format") in ("srt", "vtt", "ass") else "srt"]

        # ---- Metadaten -----------------------------------------------------
        if opts.get("embedThumbnail", True):
            a += ["--embed-thumbnail"]
        if opts.get("embedMetadata", True):
            a += ["--embed-metadata"]
        if opts.get("embedChapters", True):
            a += ["--embed-chapters"]
        if opts.get("writeThumbnail"):
            a += ["--write-thumbnail"]
        if opts.get("writeDescription"):
            a += ["--write-description"]
        if opts.get("writeInfoJson"):
            a += ["--write-info-json"]

        # ---- SponsorBlock --------------------------------------------------
        sb = opts.get("sponsorblock") or {}
        sb_mode = sb.get("mode", "off")
        cats = [c for c in (sb.get("categories") or []) if c in SB_CATS]
        if sb_mode in ("mark", "remove") and cats:
            a += [f"--sponsorblock-{sb_mode}", ",".join(cats)]

        # ---- Musik-Tags: Interpret/Titel sauber, quadratisches Cover --------
        if music:
            a += [
                "--parse-metadata", "%(artist,creator,uploader,channel|)s:(?P<meta_artist>.+)",
                "--parse-metadata", ("%(title)s" if name else "%(track,title)s") + ":%(meta_title)s",
                "--parse-metadata", "title:(?P<meta_artist>.+?)\\s+[-–—]\\s+(?P<meta_title>.+)",
                "--replace-in-metadata", "meta_artist", r"\s*-\s*Topic$", "",
                "--replace-in-metadata", "meta_title",
                r"(?i)\s*[\(\[](official|offizielles?|lyrics?|audio|video|music video|musikvideo|hd|hq|4k|visuali[sz]er|clip)[^\)\]]*[\)\]]", "",
            ]
            if mode == "audio" and opts.get("embedThumbnail", True):
                crop = "-c:v mjpeg -qmin 1 -qscale:v 1 -vf crop=\"'if(gt(ih,iw),iw,ih)':'if(gt(iw,ih),ih,iw)'\""
                a += ["--convert-thumbnails", "jpg",
                      "--postprocessor-args", f"ThumbnailsConvertor+ffmpeg_o:{crop}",
                      "--postprocessor-args", f"EmbedThumbnail+ffmpeg_o:{crop}"]

        # ---- Audio normalisieren (nur Audio-Modus) -------------------------
        if mode == "audio" and opts.get("normalize"):
            a += ["--postprocessor-args", "ExtractAudio:-af loudnorm=I=-16:TP=-1.5:LRA=11"]

    # ---- Nachbearbeitung (GIF / verkleinern) wird nach yt-dlp erledigt -------
    conv = opts.get("convert") or {}
    if conv.get("type", "none") not in ("none", "gif", "small"):
        raise OptionError("Unbekannte Umwandlung")
    if conv.get("type") in ("gif", "small") and mode != "video":
        raise OptionError("GIF und Verkleinern gehen nur im Video-Modus")
    for key, lo, hi in (("gifFps", 5, 30), ("gifWidth", 120, 1280), ("targetMB", 1, 4000)):
        if key in conv:
            try:
                v = float(conv[key])
            except (TypeError, ValueError):
                raise OptionError(f"Ungültiger Wert für {key}")
            if not lo <= v <= hi:
                raise OptionError(f"{key} muss zwischen {lo} und {hi} liegen")
    if opts.get("when", "now") not in ("now", "night"):
        raise OptionError("Ungültiger Zeitpunkt")

    # ---- Netzwerk ----------------------------------------------------------
    rate = (opts.get("rateLimit") or "").strip()
    if rate and not RATE_RE.match(rate):
        raise OptionError("Ungültiges Tempolimit (z. B. 5M oder 500K)")
    cap = setting_num("rate_limit_mb", 0, hi=1000) * 1024 ** 2      # Limit des Admins gilt als Obergrenze für alle
    if cap and (not rate or rate_bytes(rate) > cap):
        rate = str(int(cap))
    frag = int(opts.get("concurrentFragments") or 4)
    if rate:
        a += ["-r", rate]
        frag = 1            # das Limit gilt pro Verbindung – mit mehreren Teilen gleichzeitig wäre es ein Vielfaches
    a += ["-N", str(max(1, min(frag, 16)))]
    if opts.get("skipArchive"):
        a += ["--download-archive", str((archive_dir or download_root()) / "archive.txt")]

    if SETTINGS.get("ffmpeg_location"):
        a += ["--ffmpeg-location", SETTINGS["ffmpeg_location"]]
    a += list(SETTINGS.get("extra_args") or []) + site_args(url)
    a += ["--", url]
    return a


PRIVATE_FEED_RE = re.compile(r"youtube\.com/feed/|[?&]list=(WL|LL)(&|#|$)", re.I)


def check_private_url(url: str, user: dict | None):
    """„Später ansehen“, „Mag ich“, Verlauf & Co. gehören zum Google-Konto der Cookies (Admin) –
    andere Profile dürfen sie nie abrufen, auch wenn die Cookies für alle gelten."""
    if user is not None and user.get("role") != "admin" and PRIVATE_FEED_RE.search(url or ""):
        raise OptionError("Diese YouTube-Liste ist privat und nur für den Admin abrufbar")


def cookies_for(user: dict | None) -> bool:
    """None = Server selbst / alte Aufrufe → wie bisher; sonst Admin immer, andere nur, wenn erlaubt."""
    return user is None or user.get("role") == "admin" or SETTINGS.get("cookies_all_profiles", True) is not False


def shared_cookies(user: dict | None) -> Path | None:
    """Die gemeinsame cookies.txt (vom Admin hochgeladen), wenn dieses Profil sie nutzen darf."""
    src = Path(SETTINGS.get("cookies_file") or "")
    if not cookies_for(user) or not str(src).strip() or str(src) == ".":
        return None
    if src.is_dir():
        src = src / "cookies.txt"
    if not src.is_file():
        print(f"[Kinbox] cookies_file nicht gefunden: {src}", flush=True)
        return None
    return src


# ---- Anmeldungen, die die Browser-Erweiterung übergibt (extension/lib/logins.js): je Profil eine eigene Datei,
# gilt nur für dessen Downloads. YouTube fehlt absichtlich: dort riskiert man mit dem eigenen Konto eine Sperre.
LOGIN_SITES = {          # Seite → (Domains, Cookie, an dem man die Anmeldung erkennt)
    "instagram": (("instagram.com",), "sessionid"), "tiktok": (("tiktok.com",), "sessionid"),
    "x": (("x.com", "twitter.com"), "auth_token"), "reddit": (("reddit.com",), "reddit_session"),
    "facebook": (("facebook.com",), "xs"),
}
LOGINS_LOCK = threading.Lock()


def login_file(uid: str) -> Path:
    return DATA_DIR / f"cookies-{uid}.txt"


def cookie_rows(text: str) -> dict[tuple, str]:
    """cookies.txt (Netscape-Format) → {(Domain, Pfad, Name): Zeile}. „#HttpOnly_“ davor macht kein anderes Cookie daraus."""
    rows = {}
    for line in text.replace("\r", "").split("\n"):
        f = line.split("\t")
        if len(f) == 7 and not (line.startswith("#") and not line.startswith("#HttpOnly_")):
            rows[(f[0].removeprefix("#HttpOnly_"), f[2], f[5])] = line
    return rows


def cookie_text(rows) -> str:
    return "# Netscape HTTP Cookie File\n" + "\n".join(rows) + "\n"


def _domain_site(domain: str) -> str:
    d = domain.lower().lstrip(".")
    return next((k for k, (doms, _) in LOGIN_SITES.items() if any(d == x or d.endswith("." + x) for x in doms)), "")


def cookie_site(row: str) -> str:
    return _domain_site(row.split("\t")[0].removeprefix("#HttpOnly_"))


def login_rows(user: dict | None) -> list[str]:
    if not user:
        return []
    try:
        return list(cookie_rows(login_file(user["id"]).read_text(encoding="utf-8")).values())
    except OSError:
        return []


def login_sites(user: dict) -> list[str]:
    return sorted({cookie_site(r) for r in login_rows(user)})


def cookie_state(user: dict | None) -> str:
    """Für den Info-Cache: andere Anmeldung, andere Antwort der Seite."""
    try:
        own = f"{user['id']}@{login_file(user['id']).stat().st_mtime_ns}" if user else ""
    except OSError:
        own = ""
    return f"{cookies_for(user)}|{own}"


def login_save(user: dict, site: str, cookies: list | None):
    """Anmeldung einer Seite komplett ersetzen (cookies = Liste aus chrome.cookies) bzw. mit None vergessen."""
    new = []
    if cookies is not None:
        for c in cookies[:300]:
            c = c if isinstance(c, dict) else {}
            name, value, domain, path = (c.get(k) if isinstance(c.get(k), str) else "" for k in ("name", "value", "domain", "path"))
            if not name or len(name) + len(value) > 8192 or re.search(r"[\x00-\x1f\x7f]", name + value + domain + path):
                continue
            if _domain_site(domain) != site or not re.fullmatch(r"\.?[A-Za-z0-9.-]+", domain) or not path.startswith("/"):
                continue
            exp = c.get("expirationDate")
            exp = int(exp) if isinstance(exp, (int, float)) and 0 < exp < 1e11 else 0
            host = bool(c.get("hostOnly"))
            new.append("\t".join((domain.lstrip(".") if host else "." + domain.lstrip("."), "FALSE" if host else "TRUE", path,
                                  "TRUE" if c.get("secure") else "FALSE", str(exp), name, value)))
        if not any(r.split("\t")[5] == LOGIN_SITES[site][1] and r.split("\t")[6] for r in new):
            raise OptionError("Du bist auf dieser Seite im Browser nicht angemeldet")
    with LOGINS_LOCK:
        rows = [r for r in login_rows(user) if cookie_site(r) != site] + new
        f = login_file(user["id"])
        if not rows:
            return f.unlink(missing_ok=True)
        tmp = f.with_name(f"{f.name}.{uuid.uuid4().hex[:8]}.tmp")
        with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8", newline="\n") as out:
            out.write(cookie_text(rows))
        replace_file(tmp, f)


def cookie_args(work: Path, url: str = "", user: dict | None = None) -> list[str]:
    """Kopiert cookies_file nach work/ – yt-dlp schreibt Cookies am Ende zurück; bei schreibgeschützter
    oder gleichzeitig genutzter Originaldatei gab das „Errno 13 Permission denied“."""
    check_private_url(url, user)
    src, own = shared_cookies(user), login_rows(user)
    if not src and not own:
        return []
    work.mkdir(parents=True, exist_ok=True)
    dst = work / "cookies.txt"
    try:
        if own:          # eigene Anmeldung schlägt die gemeinsame Datei – je Seite ganz, nie zwei Konten gemischt
            sites = {cookie_site(r) for r in own}
            shared = cookie_rows(src.read_text(encoding="utf-8", errors="replace")).values() if src else ()
            dst.write_text(cookie_text([r for r in shared if cookie_site(r) not in sites] + own), encoding="utf-8")
        else:
            shutil.copyfile(src, dst)
    except OSError as e:
        raise OptionError(f"Cookie-Datei nicht lesbar: {e}")
    return ["--cookies", str(dst)]


NOWIN = {"creationflags": 0x08000000} if IS_WINDOWS else {}     # CREATE_NO_WINDOW
# eigene Prozessgruppe, damit Abbrechen auch Enkelprozesse (yt-dlp.exe entpackt sich und startet sich neu) erwischt
GROUP = {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP | 0x08000000} if IS_WINDOWS else {"start_new_session": True}


def kill_tree(p: subprocess.Popen):
    """Prozess samt Kindern beenden – p.kill() allein ließe bei yt-dlp.exe/pip den eigentlichen Prozess weiterlaufen."""
    if not p or p.poll() is not None:
        return
    try:
        if IS_WINDOWS:
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(p.pid)], capture_output=True, timeout=30, **NOWIN)
        else:
            os.killpg(p.pid, signal.SIGTERM)
    except Exception:
        pass
    try:
        p.kill()
    except Exception:
        pass


def run_tool(cmd: list[str], timeout: float, **kw) -> subprocess.CompletedProcess:
    """Wie subprocess.run(capture_output=True), aber bei Zeitüberschreitung wird der ganze Prozessbaum beendet –
    sonst hängt communicate() weiter, weil der Enkelprozess die Pipes offen hält."""
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                         stdin=kw.pop("stdin", subprocess.DEVNULL), **GROUP, **kw)
    try:
        out, err_ = p.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        kill_tree(p)
        try:
            p.communicate(timeout=10)
        except Exception:
            pass
        raise subprocess.TimeoutExpired(cmd, timeout)
    return subprocess.CompletedProcess(cmd, p.returncode, out, err_)


def merge_cookies(old: str, new: str) -> str:
    """Fügt eine neue cookies.txt (Netscape-Format) in die bisherige ein – so können Instagram und
    YouTube nacheinander hochgeladen werden. Gleiche Cookies (Domain, Pfad, Name) ersetzt die neue Datei."""
    new_rows = cookie_rows(new)
    if not new_rows:
        raise OptionError("Das ist keine cookies.txt – bitte mit „Get cookies.txt LOCALLY“ exportieren")
    return cookie_text({**cookie_rows(old), **new_rows}.values())


# --------------------------------------------------------------------------- #
# Aufträge
# --------------------------------------------------------------------------- #

class Job:
    PUBLIC = ("id", "url", "title", "thumbnail", "status", "stage", "percent", "speed",
              "eta", "downloaded", "total", "files", "error", "created", "finished",
              "options", "item", "subfolder", "playlist_pos", "when", "owner", "resumed")

    def __init__(self, options: dict, owner: str = ""):
        self.id = uuid.uuid4().hex[:12]
        self.owner = owner
        self.url = options.get("url", "")
        self.options = options
        self.title = custom_name(options) or options.get("title") or self.url
        self.thumbnail = options.get("thumbnail") or ""
        self.subfolder = safe_subfolder(options.get("subfolder", ""))
        self.when = options.get("when", "now")
        self.status = "scheduled" if self.when == "night" else "queued"   # + running, finished, error, cancelled
        self.stage = "Geplant" if self.status == "scheduled" else "Wartet"
        self.percent = 0.0
        self.speed = None
        self.eta = None
        self.downloaded = 0
        self.total = 0
        self.files: list[str] = []
        self.error = ""
        self.created = time.time()
        self.finished = None
        self.item = 0                   # laufende Nummer der Teil-Datei / Playlist-Eintrag
        self.playlist_pos = ""          # z. B. "3/12" bei Playlists
        self.log: deque[str] = deque(maxlen=300)
        self.proc: subprocess.Popen | None = None
        self.cancel_requested = False
        self.slideshow = ""             # TikTok-Fotos hinter einem /video/-Link: Link für gallery-dl
        self.resumed = 0                # 1 = lief beim letzten Beenden noch und wurde von selbst neu eingereiht
        self.meta: dict = {}                       # zuletzt gemeldete Video-Infos von yt-dlp
        self.file_meta: dict[str, dict] = {}       # Datei -> Video-Infos (für die Mediathek)
        self.lock = threading.Lock()               # Abbrechen vs. Prozessstart
        self._files_cache: tuple = (None, 0.0, [])  # (Dateiliste, Zeit, Ergebnis) – stat nicht bei jedem Abruf

    def files_public(self) -> list[dict]:
        """Größe/Existenz: bei laufenden und gerade fertigen Aufträgen frisch, sonst höchstens alle 5 min."""
        key, now = tuple(self.files), time.time()
        cached_key, t, res = self._files_cache
        active = self.status in ("running", "queued", "scheduled") or now - (self.finished or 0) < 120
        if active or cached_key != key or now - t > 300:
            res = [{"name": Path(f).name, "size": _size(f), "exists": os.path.exists(f)} for f in key]
            self._files_cache = (key, now, res)
        return res

    def public(self, with_log=False) -> dict:
        d = {k: getattr(self, k) for k in self.PUBLIC}
        d["files"] = self.files_public()
        if with_log:
            d["log"] = list(self.log)
        return d

    def to_disk(self) -> dict:
        d = {k: getattr(self, k) for k in self.PUBLIC}
        d["files"] = list(self.files)
        return d

    @classmethod
    def from_disk(cls, d: dict) -> "Job":
        j = cls(d.get("options") or {"url": d.get("url", "")})
        for k in cls.PUBLIC:
            if k in d:
                setattr(j, k, d[k])
        if j.status == "running" and not j.resumed:
            # PC aus / Server neu gestartet: einmal von selbst weitermachen (yt-dlp setzt angefangene Dateien fort).
            # Nur einmal – ein Auftrag, der den Server mitreißt, soll keine Endlosschleife ergeben.
            j.resumed, j.status, j.stage, j.percent, j.speed, j.eta = 1, "queued", "Wartet", 0.0, None, None
        elif j.status == "running":
            j.status, j.stage, j.error = "error", "Unterbrochen", "Server wurde neu gestartet"
        elif j.status in ("queued", "scheduled"):
            j.stage = "Wartet" if j.status == "queued" else "Geplant"
        return j


def _size(f: str) -> int:
    try:
        return os.path.getsize(f)
    except OSError:
        return 0


JOBS: dict[str, Job] = {}
JOBS_LOCK = threading.Lock()
QUEUE: deque[str] = deque()
QUEUE_COND = threading.Condition(JOBS_LOCK)
_save_pending = threading.Event()


def load_jobs():
    if JOBS_FILE.exists():
        try:
            data = json.loads(JOBS_FILE.read_text(encoding="utf-8-sig"))
        except Exception as e:
            print(f"[!] jobs.json ignoriert: {e}")
            return
        for d in data if isinstance(data, list) else []:
            try:   # ein kaputter Eintrag soll nicht alle anderen mitnehmen
                j = Job.from_disk(d)
                j.created = float(j.created or 0)
                j.files = [f for f in j.files if isinstance(f, str)] if isinstance(j.files, list) else []
            except Exception as e:
                print(f"[!] Auftrag in jobs.json ignoriert: {e}")
                continue
            JOBS[j.id] = j
            if j.status in ("queued", "scheduled"):
                QUEUE.append(j.id)


def save_jobs_soon():
    _save_pending.set()


def _saver():
    while True:
        _save_pending.wait()
        time.sleep(1.5)
        _save_pending.clear()
        save_jobs()


ACTIVE = ("queued", "scheduled", "running")


def save_jobs():
    """Wartende/geplante/laufende Aufträge immer behalten; von den fertigen nur die neuesten keep_history –
    auch im Speicher, sonst wächst JOBS bei jahrelangem Betrieb (Abos!) endlos."""
    try:
        keep = max(0, int(SETTINGS.get("keep_history") or 0))
    except (TypeError, ValueError):
        keep = 200
    with JOBS_LOCK:
        done = sorted((j for j in JOBS.values() if j.status not in ACTIVE), key=lambda j: j.created)
        for j in done[:max(0, len(done) - keep)]:
            JOBS.pop(j.id, None)
        jobs = sorted(JOBS.values(), key=lambda j: j.created)
        data = [j.to_disk() for j in jobs]
    try:
        write_atomic(JOBS_FILE, json.dumps(data, ensure_ascii=False))
    except Exception as e:   # z. B. Platte voll – der Thread darf nicht sterben, sonst wird nie wieder gespeichert
        print(f"[!] jobs.json nicht gespeichert: {e}")


def _running_count() -> int:
    return sum(1 for j in list(JOBS.values()) if j.status == "running")   # list(): Kopie, auch ohne JOBS_LOCK sicher


def in_night_window() -> bool:
    n = SETTINGS.get("night") or {}
    def mins(t):
        h, _, m = str(t).partition(":")
        return int(h) * 60 + int(m or 0)
    try:
        start, end = mins(n.get("start", "01:00")), mins(n.get("end", "07:00"))
    except ValueError:
        return True
    lt = time.localtime()
    now = lt.tm_hour * 60 + lt.tm_min
    return start <= now < end if start < end else (now >= start or now < end)


def _pick_job() -> str | None:
    night = None
    for jid in list(QUEUE):
        j = JOBS.get(jid)
        if not j or j.status not in ("queued", "scheduled"):
            QUEUE.remove(jid)
            continue
        if j.status == "queued":
            return jid
        if night is None:
            night = in_night_window()
        if night:
            return jid
    return None


def _worker():
    while True:
        with QUEUE_COND:
            while True:
                if _running_count() < int(SETTINGS["max_parallel"]):
                    jid = _pick_job()
                    if jid:
                        break
                QUEUE_COND.wait(timeout=30)   # regelmäßig prüfen, ob das Nachtfenster begonnen hat
            QUEUE.remove(jid)
            job = JOBS[jid]
            job.status, job.stage = "running", "Startet"
        try:
            run_job(job)
        except Exception as e:  # letzte Absicherung
            job.status, job.error = "error", f"Interner Fehler: {e}"
        finally:
            job.finished = time.time()
            job.proc = None
            save_jobs_soon()
            JANITOR_WAKE.set()
            with QUEUE_COND:
                QUEUE_COND.notify_all()


PP_NAMES = {
    "Merger": "Video und Ton zusammenführen", "ExtractAudio": "Audio umwandeln",
    "FFmpegExtractAudio": "Audio umwandeln", "EmbedThumbnail": "Vorschaubild einbetten",
    "FFmpegMetadata": "Metadaten schreiben", "Metadata": "Metadaten schreiben", "EmbedSubtitle": "Untertitel einbetten",
    "FFmpegEmbedSubtitle": "Untertitel einbetten", "SponsorBlock": "SponsorBlock",
    "ModifyChapters": "Abschnitte entfernen", "SplitChapters": "Kapitel aufteilen",
    "FFmpegSplitChapters": "Kapitel aufteilen", "VideoRemuxer": "Container umwandeln",
    "FFmpegVideoRemuxer": "Container umwandeln", "MoveFiles": "Verschieben",
    "FFmpegThumbnailsConvertor": "Bild umwandeln", "FFmpegSubtitlesConvertor": "Untertitel umwandeln",
}


# ---- Fehler verstehen: nochmal versuchen? yt-dlp aktualisieren? Und was sagt man dem Menschen davor?
ERR_KINDS = (     # Reihenfolge zählt – die erste passende Zeile gewinnt
    ("post", r"postprocess|ffmpeg|ffprobe"),         # Umwandeln scheitert beim zweiten Mal genauso
    ("novideo", r"unsupported url|there is no video|no video (could be|formats) found|no video in this|no media found"),
    ("extractor", r"please report this issue|you are on the latest version|requested format is not available"),
    ("expired", r"redirect to (home|challenge) page|cookies are no longer valid"),
    ("disk", r"no space left|errno 28|disk quota|permission denied|errno 13"),
    ("geo", r"geo[- ]?(restrict|block)|not available (in|from) your (country|region|location)|in your country"),
    ("login", r"\blog ?in\b|\bsign ?in\b|login required|private|members[- ]only|--cookies|age[- ]restricted|confirm your age"
              r"|not a bot|subscribers?[- ]only|premium|requires payment|registered users|redirect to login page|401 unauthorized|http error 401"
              r"|authenticat|needed to access|insufficient privileges|credentials required"),
    ("rate", r"http error 429|too many requests|rate[- ]?limit"),
    ("gone", r"unavailable|removed|deleted|does(n't| not) exist|no longer|terminated|http error 40[04]|(video|page) not found"
             r"|copyright|\bdrm\b"),
    ("extractor", r"unable to extract|nsig|signature|http error 403|failed to parse"),
    ("network", r"timed? ?out|connection|network|temporary failure|name resolution|getaddrinfo|ssl|incompleteread"
                r"|reset by peer|remote end closed|http error 5\d\d|unable to download"),
)
ERR_KINDS = tuple((k, re.compile(rx, re.I)) for k, rx in ERR_KINDS)
ERR_FINAL = ("post", "novideo", "disk", "geo", "expired", "login", "gone")    # Wiederholen bringt hier nichts
ERR_TEXT = {
    "novideo": "Hier wurde nichts zum Herunterladen gefunden",
    "extractor": "Die Seite hat etwas geändert – yt-dlp kommt damit gerade nicht klar",
    "disk": "Kein Speicherplatz mehr oder kein Schreibzugriff auf den Download-Ordner",
    "geo": "In deinem Land nicht verfügbar",
    "expired": "Die Anmeldung für diese Seite gilt nicht mehr – melde dich dort im Browser neu an",
    "login": "Privat oder nur mit Anmeldung sichtbar – Cookies hochladen hilft meistens",
    "rate": "Die Seite bremst gerade (zu viele Anfragen) – später nochmal versuchen",
    "gone": "Nicht (mehr) verfügbar – gelöscht, gesperrt oder der Link stimmt nicht",
    "network": "Keine Verbindung zur Seite",
}
RETRY_WAITS = (5, 20, 60)        # Sekunden Pause vor Versuch 2, 3, 4 …
CUT_WAIT = 2                     # Ausschnitt abgelehnt: gleich nochmal


def ffmpeg_http(msg: str) -> str:
    """Beim Zuschneiden lädt ffmpeg selbst und meldet eine Absage der Seite nur als Zahl („ffmpeg exited with code 3436169992“ = 403).
    → „HTTP Error 403“ bzw. leer, wenn es etwas anderes ist. Linux kürzt den Code auf ein Byte (8), dort bleibt nur „403“ zu vermuten."""
    m = re.search(r"ffmpeg exited with code (-?\d+)", msg or "")
    if not m:
        return ""
    tag = (-int(m.group(1)) & 0xFFFFFFFF).to_bytes(4, "little")      # FFERRTAG(0xF8, '4', '0', '3')
    if tag[0] == 0xF8 and re.fullmatch(rb"[45](\d\d|XX)", tag[1:]):
        code = tag[1:].decode()
        return f"HTTP Error {code.replace('XX', '03' if code[0] == '4' else '00')}"
    return "HTTP Error 403" if int(m.group(1)) == 8 and not IS_WINDOWS else ""


def error_kind(msg: str) -> str:
    return next((k for k, rx in ERR_KINDS if rx.search(msg or "")), "unknown")


def explain(msg: str) -> str:
    """yt-dlp-Meldung → verständlicher Satz, die Original-Meldung bleibt in Klammern dahinter."""
    text = ERR_TEXT.get(error_kind(msg))
    return f"{text} ({msg})" if text and msg else msg


def retry_count() -> int:
    try:
        return max(0, min(int(SETTINGS.get("auto_retry", 2)), 5))
    except (TypeError, ValueError):
        return 2


def _retry_wait(job: Job, nxt: int, tries: int, secs: float) -> bool:
    """Pause vor dem nächsten Versuch – False, wenn in der Zeit abgebrochen wurde."""
    job.percent, job.speed, job.eta = 0.0, None, None
    job.stage = f"Neuer Versuch ({nxt}/{tries})"
    job.log.append(f"--- {job.stage} in {secs:g} s ---")
    end = time.time() + secs
    while time.time() < end:
        if job.cancel_requested:
            return False
        time.sleep(0.25)
    return not job.cancel_requested


def photo_link(url: str) -> str:
    return url.replace("/video/", "/photo/", 1)


def _read_ytdlp(job: Job, sound: dict | None, spot_photos: bool = False) -> tuple[int, str, int]:
    """Ausgabe eines laufenden yt-dlp mitlesen → (Exit-Code, letzte Fehlermeldung, Anzahl Fehler).
    spot_photos: TikTok-Slideshows gibt es auch unter /video/-Links – yt-dlp sieht dort nur die Musik („Video“ ohne
    Bildspur). Dann sofort abbrechen und job.slideshow setzen, damit die Bilder geladen werden."""
    last_error, n_err = "", 0
    for raw in job.proc.stdout:
        line = raw.decode("utf-8", "replace").rstrip("\r\n")
        if not line:
            continue
        if line.startswith("@@P"):
            _progress(job, line[3:])
            continue
        if line.startswith("@@Q"):
            status, _, pp = line[3:].partition("|")
            if status == "started":
                job.stage = PP_NAMES.get(pp, pp)
            continue
        if line.startswith("@@I"):
            try:
                meta = json.loads(line[3:])
                if sound:       # in der Mediathek als Song zeigen, nicht als das Video, aus dem die Tonspur stammt
                    meta.update(title=meta.pop("track", None) or meta.get("title"), webpage_url=job.url,
                                uploader=sound["artist"] or meta.get("uploader"), thumbnail=sound["cover"] or meta.get("thumbnail"))
                    job.title = custom_name(job.options) or meta["title"] or job.title
                meta.pop("track", None)
                # --print macht yt-dlp still – gewähltes Format selbst ins Log schreiben (z. B. „Format: 401+140 · 3840x2160“)
                fid, res = meta.pop("format_id", None), meta.pop("resolution", None)
                if fid:
                    job.log.append(f"Format: {fid} · {res or '?'} · {meta.get('vcodec') or '?'}")
                if meta.pop("vcodec", None) == "none" and spot_photos and not job.files:
                    job.slideshow = photo_link(meta.get("webpage_url") or tiktok_full(job.url))
                    kill_tree(job.proc)
                    continue
                job.meta = meta
                if meta.get("title") and job.title == job.url:
                    job.title = meta["title"]
                if meta.get("thumbnail") and not job.thumbnail:
                    job.thumbnail = meta["thumbnail"]
                if meta.get("n_entries"):
                    job.playlist_pos = f"{meta.get('playlist_index') or '?'}/{meta['n_entries']}"
                job.stage = f"Lädt herunter ({job.playlist_pos})" if job.playlist_pos else "Lädt herunter"
                job.percent = 0.0
            except Exception:
                pass
            job.item += 1
            continue
        if line.startswith("@@F"):
            try:
                fp = json.loads(line[3:])
                if fp and fp not in job.files:
                    job.files.append(fp)
                    job.file_meta[fp] = dict(job.meta)
            except Exception:
                pass
            continue
        job.log.append(line)
        if line.startswith("ERROR:"):
            last_error, n_err = line[6:].strip(), n_err + 1
    return job.proc.wait(), last_error, n_err


def run_job(job: Job):
    try:
        _run_job(job)
    finally:
        shutil.rmtree(download_root() / ".tmp" / job.id, ignore_errors=True)


def _run_job(job: Job):
    try:
        check_space()       # auch für nachts geplante Aufträge und Abos, die erst später starten
    except OptionError as e:
        job.status, job.stage, job.error = "error", "Fehler", str(e)
        return
    if job.options.get("edit"):
        return run_edit(job)
    owner = USERS.get(job.owner)
    root = user_root(owner or admin_user())
    job_dir = root / job.subfolder if job.subfolder else root
    job_dir.mkdir(parents=True, exist_ok=True)
    thumb_mode = job.options.get("mode") == "thumbnail"
    try:
        temp_dir = download_root() / ".tmp" / job.id
        opts, sound = job.options, None
        if sid := sound_id(job.url):
            job.stage = "Lädt Infos"
            sound = sound_lookup(sid)
            # immer als Audio, nur die Musik; Auftrag selbst behält den Sound-Link (Wiederholen sucht neu)
            job.options = {**job.options, "mode": "audio", "musicOnly": True, "playlist": "single", "alsoAudio": False,
                           "convert": {"type": "none"}, "chapters": [], "splitChapters": False}
            opts = {**job.options, "url": sound["video"]}
            if not (opts.get("filenameTemplate") or "").strip() and opts.get("organize", "flat") == "flat" \
                    and not opts.get("musicTags"):
                opts["filenameTemplate"] = f"%(track,title)s [{sid}].%(ext)s"
        conv_type = (job.options.get("convert") or {}).get("type", "none")
        # GIF/Verkleinern/Bild landen erst im eigenen Arbeitsordner, damit sich Aufträge nicht in die Quere kommen
        # (Bild: das Ergebnis wird dort gesucht – im Zielordner könnten Bilder anderer Aufträge liegen)
        # Eigener Name: alles entsteht in einem eigenen Ordner und wird am Ende umbenannt ins Ziel verschoben
        name = custom_name(job.options)
        out_dir = temp_dir / "named" if name else job_dir
        out_dir.mkdir(parents=True, exist_ok=True)
        work_dir = temp_dir / "out" if conv_type in ("gif", "small") or thumb_mode else out_dir
        args = cookie_args(temp_dir, job.url, owner) + build_args(opts, work_dir, temp_dir, archive_dir=root)
    except OptionError as e:
        job.status, job.error, job.stage = "error", str(e), "Fehler"
        return
    if job.cancel_requested:
        return _cancelled(job, job_dir)
    if thumb_mode and (avatar := avatar_url(tiktok_full(job.url))):
        return run_photos(job, job_dir, url=avatar)
    audio_mode = job.options.get("mode") == "audio"
    if is_photo_post(job.url):      # TikTok-Slideshow: Bilder (+ Musik) – im Audio-Modus nur die Musik
        return run_photos(job, job_dir, audio_only=audio_mode)
    cmd = ytdlp_base() + args
    job.log.append("$ " + " ".join(cmd))

    env = {**os.environ, "PYTHONIOENCODING": "utf-8", "PYTHONUTF8": "1"}
    # Slideshow hinter /video/-Link erkennen – nur bei einem einzelnen Beitrag, nicht mitten in einem ganzen Profil
    spot = _tiktok(job.url) and job.options.get("mode", "video") == "video" and job.options.get("playlist", "single") == "single"
    tries, updated = 1 + retry_count(), False
    rc, last_error, n_err = 1, "", 0
    n = 0
    while True:
        n += 1
        try:
            start_proc(job, cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=env)
        except OptionError:
            return _cancelled(job, job_dir)
        except OSError as e:
            job.status, job.stage, job.error = "error", "Fehler", f"yt-dlp nicht gefunden: {e}"
            return
        job.stage = "Lädt Infos"
        rc, last_error, n_err = _read_ytdlp(job, sound, spot_photos=spot)
        if rc == 0 or job.cancel_requested or job.slideshow:
            break
        refused = ffmpeg_http(last_error)
        if refused:                                  # Ausschnitt: YouTube lehnt einzelne Abrufe zufällig ab, der nächste klappt meist
            last_error = refused
            tries = max(tries, 6) if tries > 1 else tries
        kind = error_kind(last_error)
        if kind in ERR_FINAL or n >= tries:
            break
        if kind == "extractor" and not updated and (not refused or n >= 3):      # meist ist yt-dlp nur zu alt für die geänderte Seite
            updated = True
            job.stage = "Aktualisiert yt-dlp"
            if ytdlp_autoupdate():
                job.log.append("--- yt-dlp aktualisiert ---")
        if not _retry_wait(job, n + 1, tries, CUT_WAIT if refused else RETRY_WAITS[min(n, len(RETRY_WAITS)) - 1] * (3 if kind == "rate" else 1)):
            break
    if job.cancel_requested:
        return _cancelled(job, job_dir)
    if job.slideshow:
        job.log.append("--- Foto-Beitrag erkannt ---")
        return run_photos(job, job_dir, url=job.slideshow)
    if thumb_mode:
        job.files = _collect_out(work_dir, out_dir, (".jpg", ".jpeg", ".png", ".webp"))
        for f in job.files:
            job.file_meta[f] = dict(job.meta)
        if rc == 0 and not job.files:
            job.status, job.stage, job.error = "error", "Fehler", "Kein Vorschaubild gefunden"
            return
    if rc != 0 and not any(os.path.exists(f) for f in job.files):
        if not audio_mode and photo_site(job.url):
            return run_photos(job, job_dir, explain(last_error))     # yt-dlp kann nur Videos – vielleicht ein Foto-Beitrag
        job.status, job.stage = "error", "Fehler"
        job.error = explain(last_error) or f"yt-dlp beendet mit Code {rc}"
        return
    # Ab hier ist mindestens eine Datei da. Meldet yt-dlp trotzdem einen Fehler (z. B. ein gelöschtes Video mitten in
    # der Playlist), gilt der Auftrag als fertig – mit Hinweis statt „Fehler“ und leerer Mediathek.
    audio_err = ""
    if job.options.get("alsoAudio") and job.options.get("mode") == "video":
        try:
            also_audio(job)
        except OptionError as e:
            if job.cancel_requested:
                return _cancelled(job, job_dir)
            audio_err = f"Audio-Datei: {e}"      # Video ist trotzdem fertig
    conv = (job.options.get("convert") or {}).get("type", "none")
    if conv in ("gif", "small"):
        try:
            convert_job_files(job, conv, out_dir)
        except OptionError as e:
            if job.cancel_requested:
                _cancelled(job, job_dir)
            else:
                job.status, job.stage, job.error = "error", "Fehler", str(e)
            return
    if name:
        try:
            place_named(job, out_dir, job_dir, name)
        except OSError as e:
            job.status, job.stage, job.error = "error", "Fehler", f"Datei konnte nicht gespeichert werden: {e}"
            return
    job.status, job.stage, job.percent = "finished", "Fertig", 100.0
    for f in job.files:
        if Path(f).exists():
            lib_add(f, job.file_meta.get(f) or job.meta, job)
    if audio_err:
        job.status, job.error = "error", audio_err
    elif rc != 0:
        job.error = f"Fertig, aber nicht alles hat geklappt ({n_err or 1}×): {explain(last_error) or f'Code {rc}'}"


def place_named(job: Job, stage: Path, dest: Path, name: str):
    """Fertige Dateien samt Untertiteln, Beschreibung und Kapitel-Ordner unter dem eigenen Namen ins Ziel verschieben.
    Gibt es den Namen schon, wird durchnummeriert – nie etwas überschrieben. Unterordner (Kanal …) bleiben."""
    key = lambda p: os.path.normcase(os.path.realpath(p))
    order = [key(f) for f in job.files]
    found = {key(p): p for p in sorted(stage.rglob("*")) if p.is_file()}
    media = [found[k] for k in order if k in found]
    if not media:
        return
    stem = min((p.stem for p in media), key=len)               # „Titel [id]“, daneben evtl. „Titel [id] (klein)“
    same_ext = len({p.suffix.lower() for p in media}) < len(media)
    base = safe_name(name, NAME_MAX, "Datei")

    def target(p: Path, b: str) -> Path:
        folder = p.relative_to(stage).parent
        if folder.name.endswith(CHAPTER_DIR):
            folder = folder.with_name(b + CHAPTER_DIR)
        rest = p.name[len(stem):] if p.name.startswith(stem) else None
        if p in media and not (same_ext and rest):
            return dest / folder / (b + p.suffix)
        return dest / folder / (p.name if rest is None else b + rest)

    with NAME_LOCK:                                            # zwei Aufträge mit demselben Namen gleichzeitig
        for i in range(1, 1000):
            b = base if i == 1 else f"{base} ({i})"
            plan = {k: target(p, b) for k, p in found.items()}
            if not any(t.exists() for t in plan.values()):
                break
        for k, t in plan.items():
            t.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(found[k]), unique_path(t))
    metas = {key(f): m for f, m in job.file_meta.items()}
    job.files = [str(plan[k]) for k in order if k in plan]
    job.file_meta = {str(plan[k]): {**(metas.get(k) or job.meta), "title": name} for k in order if k in plan}
    job.title = name


def _collect_out(work: Path, job_dir: Path, exts) -> list[str]:
    """Ergebnisse aus dem eigenen Arbeitsordner ins Ziel verschieben (Unterordner der Vorlage bleiben erhalten)."""
    out = []
    if not work.exists():
        return out
    for p in sorted(work.rglob("*")):
        if p.is_file() and p.suffix.lower() in exts:
            dest = unique_path(job_dir / p.relative_to(work))
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(p), dest)
            out.append(str(dest))
    return out


def _cancelled(job: Job, job_dir: Path):
    """Abgebrochen: schon fertige Dateien (z. B. erste Videos einer Playlist) in die Mediathek übernehmen statt sie
    verwaist liegen zu lassen. Originale aus dem Arbeitsordner (GIF/Verkleinern) vorher ins Ziel retten."""
    job.status, job.stage = "cancelled", "Abgebrochen"
    tmp = (download_root() / ".tmp" / job.id).resolve()
    kept = []
    for f in job.files:
        p = Path(f)
        if not p.is_file():
            continue
        if tmp in p.resolve().parents:
            dest = unique_path(job_dir / p.name)
            try:
                job_dir.mkdir(parents=True, exist_ok=True)
                shutil.move(str(p), dest)
            except OSError:
                continue
            job.file_meta[str(dest)] = job.file_meta.get(f) or dict(job.meta)
            p = dest
        kept.append(str(p))
    job.files = kept
    for f in kept:
        lib_add(f, job.file_meta.get(f) or job.meta, job)


def start_proc(job: Job, cmd: list[str], **kw) -> subprocess.Popen:
    """Prozess für einen Auftrag starten – nie, wenn schon abgebrochen wurde. Ohne diese Prüfung lief nach einem
    Abbrechen zwischen zwei Schritten (yt-dlp → ffmpeg) der nächste Schritt trotzdem los."""
    with job.lock:
        if job.cancel_requested:
            raise OptionError("Abgebrochen")
        job.proc = subprocess.Popen(cmd, stdin=subprocess.DEVNULL, **GROUP, **kw)
        return job.proc


def _progress(job: Job, payload: str):
    try:
        p = json.loads(payload)
    except Exception:
        return
    st = p.get("status")
    if st == "downloading":
        done = p.get("downloaded_bytes") or 0
        total = p.get("total_bytes") or p.get("total_bytes_estimate") or 0
        job.downloaded, job.total = done, total
        if total:
            job.percent = round(min(done / total * 100, 100), 1)
        elif p.get("fragment_count"):
            job.percent = round((p.get("fragment_index") or 0) / p["fragment_count"] * 100, 1)
        job.speed, job.eta = p.get("speed"), p.get("eta")
        job.stage = f"Lädt herunter ({job.playlist_pos})" if job.playlist_pos else "Lädt herunter"
    elif st == "finished":
        job.percent = 100.0
        job.speed = job.eta = None
        job.stage = "Verarbeitet"


def kill_job(job: Job):
    with job.lock:
        job.cancel_requested = True
        p = job.proc
    kill_tree(p)


# --------------------------------------------------------------------------- #
# Foto-Beiträge (Instagram-Bilder, TikTok-Slideshows …) – yt-dlp kann nur Videos, das macht gallery-dl
# --------------------------------------------------------------------------- #

PHOTO_SITES = ("instagram.com", "tiktok.com", "x.com", "twitter.com", "threads.net", "threads.com", "reddit.com",
               "pinterest.com", "pin.it", "bsky.app", "imgur.com", "tumblr.com", "facebook.com")
TIKTOK_SHORT = ("vm.tiktok.com", "vt.tiktok.com")


def _host(url: str) -> str:
    from urllib.parse import urlparse
    return (urlparse(url).hostname or "").lower()


def photo_site(url: str) -> bool:
    h = _host(url)
    return any(h == d or h.endswith("." + d) for d in PHOTO_SITES)


def _tiktok(url: str) -> bool:
    h = _host(url)
    return h == "tiktok.com" or h.endswith(".tiktok.com")


TIKTOK_LONG: dict[str, str] = {}     # Kurzlink → voller Link


def tiktok_full(url: str) -> str:
    """Geteilte TikTok-Links sind Kurzlinks (vm.tiktok.com/…, tiktok.com/t/…) – einmal auflösen und merken."""
    if not _tiktok(url) or not (_host(url) in TIKTOK_SHORT or "tiktok.com/t/" in url):
        return url
    if url not in TIKTOK_LONG:
        import urllib.request
        try:
            req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=10) as r:
                full = r.geturl()
        except Exception:
            return url             # dann probiert es yt-dlp, danach notfalls gallery-dl
        if not _tiktok(full):
            return url
        if len(TIKTOK_LONG) > 200:
            TIKTOK_LONG.clear()
        TIKTOK_LONG[url] = full
    return TIKTOK_LONG[url]


def is_photo_post(url: str) -> bool:
    """TikTok-Slideshows erkennt man am Link (/photo/)."""
    return _tiktok(url) and "/photo/" in tiktok_full(url)


# ---- TikTok-Sounds: Link zu einem Song („Diesen Sound verwenden“-Seite) → die Musik als Audio-Datei
SOUND_CACHE: dict[str, tuple] = {}
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"


def sound_id(url: str) -> str:
    """tiktok.com/music/<Name>-<Nummer> → Nummer, sonst ""."""
    from urllib.parse import urlparse
    if not _tiktok(url):
        return ""
    m = re.fullmatch(r"/music/(?:[^/]*-)?(\d{5,25})/?", urlparse(tiktok_full(url)).path)
    return m[1] if m else ""


def sound_lookup(sid: str) -> dict:
    """Einen Sound selbst kann yt-dlp nicht laden – aber jedes Video damit enthält die Musik als eigene Tonspur.
    TikToks öffentliche Einbettungsseite nennt Videos, die den Sound benutzen: {video, artist, cover}."""
    hit = SOUND_CACHE.get(sid)
    if hit and time.time() - hit[0] < 600:
        return hit[1]
    import urllib.request
    nothing = OptionError("Zu diesem TikTok-Sound wurde kein Video gefunden – teile stattdessen ein Video mit dem Sound "
                          "und wähle Audio → „TikTok: nur die Musik“.")
    try:
        req = urllib.request.Request(f"https://www.tiktok.com/embed/music/{sid}", headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=20) as r:
            page = r.read(3_000_000).decode("utf-8", "replace")
        m = re.search(r'<script[^>]*id="__FRONTITY_CONNECT_STATE__"[^>]*>(.*?)</script>', page, re.S)
        data = next(iter(json.loads(m[1])["source"]["data"].values()))
        vid = next(v for v in data.get("videoList") or [] if re.fullmatch(r"\d{5,25}", str(v.get("id") or ""))
                   and str(v.get("privateItem")).lower() != "true")
    except Exception:
        raise nothing
    emb = data.get("embedInfo") if isinstance(data.get("embedInfo"), dict) else {}
    user = str(vid.get("authorUniqueId") or "_")
    if not re.fullmatch(r"[\w.-]+", user):
        user = "_"
    out = {"video": f"https://www.tiktok.com/@{user}/video/{vid['id']}",
           "artist": str(emb.get("artist") or "")[:200],
           "cover": emb["coverUrl"] if str(emb.get("coverUrl") or "").startswith("https://") else ""}
    if len(SOUND_CACHE) > 200:
        SOUND_CACHE.clear()
    SOUND_CACHE[sid] = (time.time(), out)
    return out


def avatar_url(url: str) -> str:
    """Profilseite (Instagram/TikTok) → gallery-dl-Link fürs Profilbild, sonst ""."""
    from urllib.parse import urlparse
    h, path = _host(url), urlparse(url).path
    if h == "tiktok.com" or h.endswith(".tiktok.com"):
        m = re.fullmatch(r"/(@[\w.-]+)/?", path)
    elif h == "instagram.com" or h.endswith(".instagram.com"):
        m = re.fullmatch(r"/([\w.]+)/?", path)
        if m and m[1] in ("p", "reel", "reels", "tv", "stories", "explore", "accounts", "direct"):
            m = None
    else:
        m = None
    return f"https://www.{h.split('.')[-2]}.com/{m[1]}/avatar" if m else ""


def ensure_gallerydl():
    """Ältere Installationen (z. B. Docker nach Selbstupdate) haben gallery-dl noch nicht – einmal nachinstallieren."""
    import importlib.util
    if FROZEN or importlib.util.find_spec("gallery_dl"):
        return
    with _update_lock:
        if not importlib.util.find_spec("gallery_dl"):
            try:
                run_tool([sys.executable, "-m", "pip", "install", "gallery-dl"], timeout=300)
            except (OSError, subprocess.TimeoutExpired):
                pass
            importlib.invalidate_caches()
    if not importlib.util.find_spec("gallery_dl"):
        raise OptionError("gallery-dl fehlt – bitte „pip install gallery-dl“ ausführen")


def _photo_meta(js: dict) -> dict:
    def first(*keys):
        return next((js[k].strip() for k in keys if isinstance(js.get(k), str) and js[k].strip()), "")
    author = js.get("author") if isinstance(js.get("author"), dict) else {}
    title = first("description", "desc", "title", "content", "caption")
    uploader = first("fullname", "nickname", "username", "user", "author") or author.get("nickname") or ""
    if js.get("subcategory") == "avatar":
        title = f"Profilbild {uploader}".strip()
    tags = next((js[k] for k in ("tags", "hashtags") if isinstance(js.get(k), list)), [])
    return {"title": title.splitlines()[0][:100] if title else "", "uploader": uploader,
            "description": first("description", "desc", "content", "caption"), "tags": tags}


def run_photos(job: "Job", job_dir: Path, ytdlp_error: str = "", url: str = "", audio_only: bool = False):
    out = download_root() / ".tmp" / job.id / "photos"
    try:
        ensure_gallerydl()
        cmd = gallerydl_base() + cookie_args(out.parent, job.url, USERS.get(job.owner)) + \
            ["--write-metadata", "-D", str(out), "--", url or job.url]
    except OptionError as e:
        job.status, job.stage, job.error = "error", "Fehler", str(e)
        return
    job.log.append("$ " + " ".join(cmd))
    job.stage, job.percent = "Lädt Fotos", 0.0
    try:
        start_proc(job, cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                   env={**os.environ, "PYTHONIOENCODING": "utf-8", "PYTHONUTF8": "1"})
    except OptionError:
        return _cancelled(job, job_dir)
    except OSError as e:
        job.status, job.stage, job.error = "error", "Fehler", f"gallery-dl nicht gefunden: {e}"
        return
    last_error, n = "", 0
    for raw in job.proc.stdout:
        line = raw.decode("utf-8", "replace").rstrip("\r\n")
        if not line:
            continue
        job.log.append(line)
        if "[error]" in line:
            last_error = line.split("[error]", 1)[1].strip()
        elif not line.startswith("["):         # gallery-dl schreibt jede fertige Datei als Pfad
            n += 1
            job.stage = f"Lädt Fotos ({n})"
    job.proc.wait()
    cancelled = job.cancel_requested
    # .part = halb geladen (gallery-dl), beim Abbrechen nur die fertigen Bilder behalten
    media = sorted((f for f in out.glob("*") if f.is_file() and f.suffix.lower() not in (".json", ".part")),
                   key=lambda f: (kind_of(f.name) != "image", f.name)) if out.exists() else []
    if audio_only:                  # Modus „Audio“ bei einer Slideshow: nur die Musik behalten
        found, media = bool(media), [f for f in media if kind_of(f.name) == "audio"]
        if found and not media and not cancelled:
            job.status, job.stage = "error", "Fehler"
            job.error = "Dieser Foto-Beitrag hat keine Musik – für die Bilder „Video“ oder „Bild“ wählen"
            return
    if cancelled and not media:
        return _cancelled(job, job_dir)
    if not media:
        job.status, job.stage = "error", "Fehler"
        login = ("expired", "login")
        needs_login = error_kind(last_error) in login     # sagt mehr als „hier ist kein Video“ von yt-dlp
        job.error = explain(last_error) if needs_login and error_kind(ytdlp_error) not in login else ytdlp_error or last_error or "Keine Fotos gefunden"
        if url and "instagram" in url and not needs_login:
            job.error += " – Instagram-Profilbilder gehen nur mit Instagram-Cookies"
        return
    metas = []
    for f in media:
        try:
            metas.append(_photo_meta(json.loads(f.with_name(f.name + ".json").read_text(encoding="utf-8"))))
        except Exception:
            metas.append({"title": "", "uploader": ""})
    name = custom_name(job.options)
    title = name or next((m["title"] for m in metas if m["title"]), "") or (job.title if job.title != job.url else "") \
        or next((m["uploader"] for m in metas if m["uploader"]), "") or "Foto"
    base = safe_name(title, NAME_MAX if name else 60, "Foto")
    n = sum(kind_of(f.name) == "image" for f in media)
    album = job.id if n > 1 else ""     # mehrere Bilder: eigener Ordner + in der Mediathek als ein Album
    if album:
        job_dir = job_dir / base
    job_dir.mkdir(parents=True, exist_ok=True)
    for i, (f, m) in enumerate(zip(media, metas), 1):
        num = n > 1 and i <= n          # Bilder durchnummerieren; Musik der Slideshow (TikTok) heißt wie der Beitrag
        dst = unique_path(job_dir / (f"{base} {i:02d}{f.suffix}" if num else base + f.suffix))
        shutil.move(str(f), dst)
        job.files.append(str(dst))
        job.file_meta[str(dst)] = {"title": f"{title} ({i}/{n})" if num else title,
                                   "uploader": m["uploader"], "webpage_url": job.url, "album": album,
                                   "description": m.get("description"), "tags": m.get("tags")}
    if job.title == job.url:
        job.title = title
    if cancelled:
        return _cancelled(job, job_dir)       # übernimmt die fertigen Bilder in die Mediathek
    job.status, job.stage, job.percent = "finished", "Fertig", 100.0
    for f in job.files:
        lib_add(f, job.file_meta[f], job)


# --------------------------------------------------------------------------- #
# Mediathek: Register aller heruntergeladenen Dateien
# --------------------------------------------------------------------------- #

VIDEO_EXT = {".mp4", ".mkv", ".webm", ".mov", ".m4v", ".avi", ".flv", ".ts"}
AUDIO_EXT = {".mp3", ".m4a", ".opus", ".ogg", ".flac", ".wav", ".aac", ".alac", ".weba"}
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif"}

LIB: dict[str, dict] = {}
LIB_LOCK = threading.RLock()
CLEANUP_LOG: deque[dict] = deque(maxlen=50)
JANITOR_WAKE = threading.Event()


def kind_of(path: str) -> str:
    ext = Path(path).suffix.lower()
    if ext == ".gif":
        return "gif"
    if ext in VIDEO_EXT:
        return "video"
    if ext in AUDIO_EXT:
        return "audio"
    if ext in IMAGE_EXT:
        return "image"
    return "other"


def lib_load():
    if not LIBRARY_FILE.exists():
        return
    try:
        data = json.loads(LIBRARY_FILE.read_text(encoding="utf-8-sig"))
        entries, log = data.get("entries") or [], data.get("cleanup_log") or []
    except Exception as e:   # Sicherung behalten – der nächste Speichervorgang würde sie sonst überschreiben
        print(f"[!] library.json ignoriert (Kopie: library.json.kaputt): {e}")
        shutil.copyfile(LIBRARY_FILE, LIBRARY_FILE.with_name("library.json.kaputt"))
        return
    for e in entries if isinstance(entries, list) else []:
        if not isinstance(e, dict) or not isinstance(e.get("id"), str) or not isinstance(e.get("path"), str):
            continue
        try:
            e["added"] = float(e.get("added") or 0)
        except (TypeError, ValueError):
            e["added"] = 0.0
        e.setdefault("name", Path(e["path"]).name)
        e.setdefault("kind", kind_of(e["path"]))
        LIB[e["id"]] = e
    lib_prune_missing()
    CLEANUP_LOG.extend(l for l in (log if isinstance(log, list) else []) if isinstance(l, dict))
    # bis 3.11.1: Foto-Beiträge ohne Album – mehrere Bilder aus einem Auftrag nachträglich zusammenfassen
    old = [e for e in LIB.values() if "album" not in e and photo_site(e.get("url") or "")]
    for e in old:
        e["album"] = (e.get("job_id") or "") if sum(o.get("job_id") == e.get("job_id") and o.get("kind") == "image" for o in old) > 1 else ""


def lib_prune_missing() -> bool:
    """Einträge ohne Datei entfernen. Fehlen ALLE Dateien, ist eher die Platte (NAS, USB) gerade weg –
    dann nichts anfassen, sonst wären Titel, Favoriten und Freigaben verloren. False = Speicher fehlt."""
    global _last_prune
    with LIB_LOCK:
        gone = [eid for eid, e in LIB.items() if not Path(e["path"]).exists()]
        if gone and len(gone) == len(LIB):
            return False   # ponytail: alles-oder-nichts; fällt nur ein Unterordner aus, wird trotzdem aufgeräumt
        for eid in gone:
            LIB.pop(eid, None)
            for ext in (".jpg", ".none", ".strip.jpg", ".strip.none"):        # Vorschaubild gehört zum Eintrag
                try:
                    (THUMB_DIR / (eid + ext)).unlink(missing_ok=True)
                except OSError:
                    pass
        _last_prune = time.time()
        if gone:
            lib_save_soon()
        return True


_last_prune = 0.0
_LIB_WRITE = threading.Lock()        # Reihenfolge der Schreibvorgänge = Reihenfolge der Momentaufnahmen
_lib_dirty = threading.Event()


def lib_save():
    """Sofort speichern. Unter LIB_LOCK nur die Momentaufnahme – das Schreiben (Platte, Virenscanner) blockiert
    die Mediathek nicht."""
    with _LIB_WRITE:
        _lib_dirty.clear()
        with LIB_LOCK:
            text = json.dumps({"entries": list(LIB.values()), "cleanup_log": list(CLEANUP_LOG)}, ensure_ascii=False)
        write_atomic(LIBRARY_FILE, text)


def lib_save_soon():
    """Entprellt speichern: viele Änderungen kurz hintereinander (Playlist, Aufräumen) = ein Schreibvorgang."""
    _lib_dirty.set()
    _start_lib_saver()


_lib_saver_started = threading.Lock()
_lib_saver_running = False


def _start_lib_saver():
    global _lib_saver_running
    if _lib_saver_running:
        return
    with _lib_saver_started:
        if not _lib_saver_running:
            threading.Thread(target=_lib_saver, daemon=True).start()
            _lib_saver_running = True


def _lib_saver():
    while True:
        _lib_dirty.wait()
        time.sleep(1.5)
        if not _lib_dirty.is_set():      # inzwischen synchron gespeichert
            continue
        try:
            lib_save()
        except Exception as e:           # Thread darf nicht sterben
            print(f"[!] library.json nicht gespeichert: {e}")


def flush_all():
    """Vor Neustart/Beenden: ausstehende Änderungen sofort schreiben."""
    for f, pending in ((lib_save, _lib_dirty.is_set()), (save_jobs, _save_pending.is_set())):
        if pending:
            try:
                f()
            except Exception as e:
                print(f"[!] Speichern beim Beenden fehlgeschlagen: {e}")


_PATH_INDEX: dict[str, str] = {}      # normcase(abspath) → Eintrag-ID


def _pkey(path: str) -> str:
    return os.path.normcase(os.path.abspath(path))


def lib_by_path(path: str) -> dict | None:
    """Eintrag zu einem Pfad – über einen Index statt resolve() für jeden Eintrag (bei 10 000 Dateien spürbar)."""
    k = _pkey(path)
    with LIB_LOCK:
        eid = _PATH_INDEX.get(k)
        e = LIB.get(eid) if eid else None
        if e and _pkey(e["path"]) == k:
            return e
        if len(_PATH_INDEX) != len(LIB) or eid:     # Index veraltet (Eintrag umbenannt/entfernt) → neu aufbauen
            _PATH_INDEX.clear()
            _PATH_INDEX.update((_pkey(x["path"]), i) for i, x in LIB.items())
            eid = _PATH_INDEX.get(k)
            return LIB.get(eid) if eid else None
        return None


TAGS_MAX, TAG_LEN, DESC_MAX, DESC_PUBLIC = 50, 60, 2000, 300


def meta_tags(meta: dict) -> list[str]:
    """Suchbare Schlagwörter: yt-dlp-tags + categories + #hashtags aus der Beschreibung – klein, ohne #, ohne Doppelte."""
    out = []
    raw = [x for k in ("tags", "categories") if isinstance(meta.get(k), list) for x in meta[k]]
    desc = meta.get("description")
    raw += re.findall(r"#(\w+)", desc) if isinstance(desc, str) else []
    for x in raw:
        x = str(x).strip().lstrip("#").lower()[:TAG_LEN]
        if x and x not in out:
            out.append(x)
    return out[:TAGS_MAX]


def lib_add(path: str, meta: dict, job: "Job") -> dict:
    existing = lib_by_path(path)
    size = _size(path)
    tags, desc = meta_tags(meta), str(meta.get("description") or "")[:DESC_MAX]
    # Infos kamen von yt-dlp/gallery-dl (auch wenn leer) → später nicht nochmal nachfragen
    fetched = any(k in meta for k in ("tags", "categories", "description"))
    title, duration = meta.get("title") or job.title or Path(path).stem, meta.get("duration") or 0
    if cut := cut_of(job.options):       # yt-dlp nennt Titel und Länge des ganzen Videos
        end = to_seconds(cut[1]) if cut[1] else duration
        duration = max(0, round((min(end, duration) if duration else end) - to_seconds(cut[0]), 1))
        if not custom_name(job.options):
            title = f"{title} ({cut[0]}–{cut[1] or 'Ende'})"
    with LIB_LOCK:
        # Profil inzwischen gelöscht (Auftrag lief noch) → Datei gehört dem Admin statt niemandem
        owner = job.owner if job.owner in USERS or not USERS else admin_user()["id"]
        if existing:
            existing.update(size=size, added=time.time(), job_id=job.id)
            existing.pop("w", None); existing.pop("h", None)      # neue Datei, evtl. anderes Format
            if tags:
                existing["tags"] = tags
            if desc:
                existing["desc"] = desc
            entry = existing
        else:
            entry = {
                "id": uuid.uuid4().hex[:12], "path": str(path), "name": Path(path).name,
                "title": title,
                "url": meta.get("webpage_url") or job.url,
                "thumbnail": meta.get("thumbnail") or job.thumbnail or "",
                "vid": meta.get("id") or "", "extractor": meta.get("extractor_key") or "",
                "uploader": meta.get("uploader") or "", "duration": duration,
                "added": time.time(), "size": size, "kind": kind_of(path), "pinned": False,
                "job_id": job.id, "pc_downloaded": None, "delete_at": None,
                "owner": owner, "shared": False, "album": meta.get("album") or "",
                "tags": tags, "desc": desc,
            }
            LIB[entry["id"]] = entry
            _PATH_INDEX[_pkey(path)] = entry["id"]
        if fetched:
            entry["meta_ok"] = 1
    lib_save_soon()
    coll_auto(entry)
    coll_put(entry, job.options.get("collection"))
    threading.Thread(target=lambda: (thumb_file(entry), dims_fill([entry])), daemon=True).start()   # Bild, bevor der Link abläuft
    return entry


def _remove_empty_dirs(p: Path):
    root = download_root().resolve()
    d = p.parent.resolve()
    while d != root and root in d.parents:
        try:
            d.rmdir()          # klappt nur, wenn leer
        except OSError:
            break
        d = d.parent


def drop_sidecar_subs(p: Path):
    """„Titel.de.srt“ & Co. neben einem gelöschten Video – sonst bleiben sie verwaist im Ordner liegen."""
    try:
        near = [f for f in p.parent.iterdir() if f.name.startswith(p.stem + ".") and f.suffix.lower() in SUB_EXT and f.is_file()]
    except OSError:
        return
    for f in near:
        try:
            f.unlink()
        except OSError:
            pass


def lib_delete(eid: str, reason: str = "") -> bool:
    with LIB_LOCK:
        e = LIB.get(eid)
        if not e:
            return False
        p = Path(e["path"])
        try:
            if p.exists():
                p.unlink()
        except OSError:
            return False       # z. B. unter Windows noch geöffnet – später erneut versuchen
        LIB.pop(eid, None)
        _PATH_INDEX.pop(_pkey(e["path"]), None)
        if e.get("kind") == "video" and not any(Path(x["path"]).parent == p.parent and Path(x["path"]).stem == p.stem
                                                for x in LIB.values()):
            drop_sidecar_subs(p)
        _remove_empty_dirs(p)
        for ext in (".jpg", ".none", ".strip.jpg", ".strip.none"):
            (THUMB_DIR / (eid + ext)).unlink(missing_ok=True)
        if reason:
            CLEANUP_LOG.appendleft({"time": time.time(), "name": e["name"], "size": e.get("size", 0),
                                    "reason": reason, "owner": e.get("owner")})
    lib_save_soon()
    return True


def lib_public(e: dict, roots: dict | None = None) -> dict:
    """roots: Zwischenspeicher Besitzer → Ordner für eine ganze Liste (sonst pro Eintrag mkdir + Pfadrechnung)."""
    d = {k: e.get(k) for k in ("id", "name", "title", "url", "thumbnail", "uploader", "duration",
                               "added", "size", "kind", "pinned", "extractor", "pc_downloaded", "delete_at",
                               "owner", "shared", "album", "w", "h")}
    owner = USERS.get(e.get("owner") or "")
    d["tags"] = e.get("tags") or []
    d["desc"] = (e.get("desc") or "")[:DESC_PUBLIC]
    d["owner_name"] = owner["name"] if owner else "?"
    d["owner_avatar"] = owner["avatar"] if owner else "❔"
    d["owner_pic"] = (owner.get("pic") or "") if owner else ""
    if roots is None:
        roots = {}
    oid = owner["id"] if owner else ""
    if oid not in roots:
        roots[oid] = user_root(owner, create=False) if owner else download_root()
    try:
        d["folder"] = str(Path(e["path"]).parent.relative_to(roots[oid]))
    except ValueError:
        d["folder"] = ""
    if d["folder"] == ".":
        d["folder"] = ""
    return d


THUMB_DIR = DATA_DIR / "thumbs"
THUMB_SEM = threading.Semaphore(2)      # Mediathek lädt viele Karten gleichzeitig – ffmpeg nicht 50-mal parallel


def thumb_file(e: dict) -> Path | None:
    """Vorschaubild lokal speichern – Links von TikTok/Instagram laufen nach Stunden ab. Erst das Bild der Seite,
    sonst ein Bild aus der Datei selbst (Videobild bzw. eingebettetes Cover); klappt beides nicht: <id>.none."""
    out, none = THUMB_DIR / f"{e['id']}.jpg", THUMB_DIR / f"{e['id']}.none"
    if out.exists() or none.exists():
        return out if out.exists() else None
    with THUMB_SEM:
        if out.exists() or none.exists():
            return out if out.exists() else None
        THUMB_DIR.mkdir(parents=True, exist_ok=True)
        web = THUMB_DIR / f"{e['id']}.web"
        tries = []
        if (e.get("thumbnail") or "").startswith("http") and fetch_image(e["thumbnail"], web):
            tries.append(["-i", str(web)])
        if e.get("kind") == "video":
            tries.append(["-ss", str(min(1.0, (e.get("duration") or 0) / 3)), "-i", e["path"]])
        if e.get("kind") in ("video", "audio", "image", "gif"):   # Bild/GIF: kleine Vorschau statt Originaldatei
            tries.append(["-i", e["path"]])
        try:
            for src in tries:
                tmp = out.with_suffix(".part.jpg")
                try:
                    subprocess.run([ffmpeg_bin("ffmpeg"), "-v", "error", "-y"] + src + ["-an", "-frames:v", "1",
                                   "-vf", "scale='min(480,iw)':-2", str(tmp)], capture_output=True, timeout=30, **NOWIN)
                except (OSError, subprocess.TimeoutExpired):
                    continue
                if tmp.exists() and tmp.stat().st_size:
                    os.replace(tmp, out)
                    return out
                tmp.unlink(missing_ok=True)
        finally:
            web.unlink(missing_ok=True)
        none.touch()
        return None


def media_dims(path: str) -> tuple[int, int]:
    """Breite × Höhe, wie das Video angezeigt wird (Handy-Videos liegen oft quer mit Dreh-Vermerk). (0, 0) = unbekannt."""
    try:
        r = run_tool([ffmpeg_bin("ffprobe"), "-v", "error", "-select_streams", "v:0", "-show_entries",
                      "stream=width,height:stream_tags=rotate:stream_side_data=rotation", "-of", "json", path], timeout=60)
        s = json.loads(r.stdout.decode("utf-8", "replace"))["streams"][0]
        w, h = int(s["width"]), int(s["height"])
        rot = next((d["rotation"] for d in s.get("side_data_list") or [] if "rotation" in d), (s.get("tags") or {}).get("rotate", 0))
        return (h, w) if round(abs(float(rot))) % 180 == 90 else (w, h)
    except (OSError, subprocess.TimeoutExpired, ValueError, KeyError, IndexError, TypeError):
        return 0, 0


def dims_fill(entries: list[dict]):
    """Bildgröße einmal pro Video merken (Hochkant-Videos für die „Clips“, 4K-Marke auf der Karte)."""
    for e in entries:
        if e.get("kind") != "video" or "w" in e or not os.path.exists(e["path"]):
            continue
        with THUMB_SEM:
            w, h = media_dims(e["path"])
        with LIB_LOCK:
            e["w"], e["h"] = w, h
        lib_save_soon()


def thumbs_migrate():
    """Bis 3.17: Bilder/GIFs ohne Vorschaubild der Seite bekamen sofort <id>.none – einmalig entfernen, damit sie jetzt
    eine kleine Vorschau aus der Datei bekommen (statt die Mediathek die ganze Originaldatei laden zu lassen)."""
    mark = THUMB_DIR / ".bilder-v2"
    if mark.exists() or not THUMB_DIR.exists():
        return
    with LIB_LOCK:
        ids = [e["id"] for e in LIB.values() if e.get("kind") in ("image", "gif")]
    for eid in ids:
        try:
            (THUMB_DIR / f"{eid}.none").unlink(missing_ok=True)
        except OSError:
            pass
    mark.touch()


IMAGE_MAGIC = (b"\xff\xd8\xff", b"\x89PNG", b"GIF8", b"RIFF", b"BM")


def public_ip(ip: str) -> bool:
    import ipaddress
    try:
        a = ipaddress.ip_address(ip.split("%")[0])
    except ValueError:
        return False
    if getattr(a, "ipv4_mapped", None):
        a = a.ipv4_mapped
    return a.is_global and not a.is_multicast


def public_http_url(url: str) -> bool:
    """Nur http(s) zu öffentlichen Adressen – sonst könnte ein Auftrag mit thumbnail=http://192.168.…/ den Server
    Geräte im Heimnetz (Router, NAS) abfragen lassen (SSRF). Alle aufgelösten Adressen müssen öffentlich sein."""
    import socket
    from urllib.parse import urlparse
    try:
        u = urlparse(url)
        if u.scheme not in ("http", "https") or not u.hostname:
            return False
        infos = socket.getaddrinfo(u.hostname, u.port or (443 if u.scheme == "https" else 80), proto=socket.IPPROTO_TCP)
    except (ValueError, OSError):
        return False
    return bool(infos) and all(public_ip(i[4][0]) for i in infos)


def fetch_image(url: str, dst: Path, limit: int = 10_000_000) -> bool:
    """Vorschaubild der Seite selbst laden (statt ffmpeg die URL zu geben): jede Weiterleitung wird erneut geprüft,
    und ffmpeg bekommt nur eine lokale Datei, die wirklich ein Bild ist (keine Playlists/andere Protokolle)."""
    import urllib.request

    class Check(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            if not public_http_url(newurl):
                raise OSError("Weiterleitung zu nicht erlaubter Adresse")
            return super().redirect_request(req, fp, code, msg, headers, newurl)

    if not public_http_url(url):
        return False
    try:
        opener = urllib.request.build_opener(Check)
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with opener.open(req, timeout=20) as r:
            data = r.read(limit + 1)
    except Exception:
        return False
    if len(data) > limit or not data.startswith(IMAGE_MAGIC) and data[4:8] != b"ftyp":
        return False
    if data.startswith(b"RIFF") and data[8:12] != b"WEBP":
        return False
    dst.write_bytes(data)
    return True


def lib_stats(owner: str | None = None, items=None) -> dict:
    """Anzahl/Belegung aus der gespeicherten Größe – ohne stat pro Datei. items: schon geprüfte Liste (vorhanden)."""
    with LIB_LOCK:
        mine = [e for e in (LIB.values() if items is None else items) if owner is None or e.get("owner") == owner]
        return {"count": len(mine), "size": sum(_esize(e) for e in mine)}


def _esize(e: dict) -> int:
    if "size" not in e:                  # sehr alte Einträge: einmal nachmessen
        e["size"] = _size(e.get("path") or "")
    try:
        return int(e.get("size") or 0)
    except (TypeError, ValueError):
        return 0


# --------------------------------------------------------------------------- #
# Benutzer & Profile (Familie)
# --------------------------------------------------------------------------- #

import hashlib
import hmac

USERS_FILE = DATA_DIR / "users.json"
USERS: dict[str, dict] = {}
USERS_LOCK = threading.RLock()
AVATARS = ["😀", "😎", "🦊", "🐼", "🐯", "🦄", "🐸", "🐙", "🦁", "🐶", "🐱", "🐻", "🚀", "⚽", "🎮", "🎧", "🌸", "👑"]
COLORS = ["#3d6af2", "#7c5cff", "#ff6b6b", "#3ecf8e", "#f5a524", "#2fb7ff", "#ff5cc8", "#9aa0a6", "#00c2a8"]
DEFAULT_USER_CLEANUP = {"after_pc_download": False, "max_age_days": 0, "max_size_gb": 0}
_pin_fails: dict[str, dict] = {}       # "ip:<Adresse>" / "u:<Profil>" → Zähler, Sperre
_PIN_LOCK = threading.Lock()


def _hash_pin(pin: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", pin.encode(), salt.encode(), 120_000).hex()


_USERS_WRITE = threading.Lock()


def users_save():
    """Unter USERS_LOCK nur die Momentaufnahme; geschrieben wird außerhalb (Reihenfolge über _USERS_WRITE)."""
    with _USERS_WRITE:
        with USERS_LOCK:
            text = json.dumps(list(USERS.values()), indent=2, ensure_ascii=False)
        write_atomic(USERS_FILE, text)


def folder_name(name: str) -> str:
    return safe_name(name, 40, "Profil")


def new_user(name: str, role: str = "member", avatar: str = "", color: str = "", folder: str | None = None) -> dict:
    with USERS_LOCK:
        taken = {u["folder"].lower() for u in USERS.values()}
        base = folder if folder is not None else folder_name(name)
        f = base
        i = 2
        while folder is None and f.lower() in taken:
            f = f"{base} {i}"
            i += 1
        u = {
            "id": uuid.uuid4().hex[:10], "name": name.strip()[:30] or "Profil", "role": role,
            "avatar": avatar or AVATARS[len(USERS) % len(AVATARS)], "color": color or COLORS[len(USERS) % len(COLORS)],
            "token": secrets.token_urlsafe(18), "pin_hash": "", "pin_salt": "", "folder": f,
            "quota_gb": 0, "cleanup": dict(DEFAULT_USER_CLEANUP), "created": time.time(),
        }
        USERS[u["id"]] = u
    users_save()
    return u


def users_load():
    """Lädt users.json – beim ersten Start wird der bisherige Token zum Admin-Profil."""
    if USERS_FILE.exists():
        try:
            data = json.loads(USERS_FILE.read_text(encoding="utf-8-sig"))
            if not isinstance(data, list):
                raise ValueError("keine Liste")
        except Exception as e:  # nicht still ein neues Admin-Profil anlegen und die Datei überschreiben
            print(f"[!] users.json konnte nicht gelesen werden: {e}")
            sys.exit(1)
        for u in data:
            if not isinstance(u, dict) or not u.get("id"):
                continue
            u["id"] = str(u["id"])
            if not isinstance(u.get("token"), str) or not u["token"]:
                u["token"] = secrets.token_urlsafe(18)   # ohne Token könnte sich niemand mehr anmelden
            for k, v in (("name", "Profil"), ("role", "member"), ("avatar", "❔"), ("color", COLORS[0]),
                         ("pin_hash", ""), ("pin_salt", ""), ("created", 0), ("quota_gb", 0)):
                u.setdefault(k, v)
            u.setdefault("folder", "" if u["role"] == "admin" else u["id"])   # Mitglied nie im Admin-Ordner
            if not isinstance(u.get("cleanup"), dict):
                u["cleanup"] = dict(DEFAULT_USER_CLEANUP)
            look = u.get("look")          # altes Standard-Violett (bis 3.27.0) wurde bei jedem Profil-Speichern mitgeschrieben
            if isinstance(look, dict) and look.get("accent") == "#7c5cff":
                look["accent"] = "#3d6af2"
            USERS[u["id"]] = u
    if not USERS:
        admin = new_user("Admin", role="admin", avatar="👑", folder="")
        admin["token"] = SETTINGS["token"]
        admin["cleanup"] = {**DEFAULT_USER_CLEANUP, **(SETTINGS.get("cleanup") or {})}
        users_save()
        print(" [i] Profile eingerichtet – dein bisheriger Token gehört jetzt zum Admin-Profil.")


def admin_user() -> dict:
    with USERS_LOCK:
        return next((u for u in USERS.values() if u["role"] == "admin"), next(iter(USERS.values())))


def user_by_token(token: str) -> dict | None:
    if not token:
        return None
    token = token.encode()   # compare_digest wirft bei Nicht-ASCII-Text TypeError → 500
    with USERS_LOCK:
        for u in USERS.values():
            if hmac.compare_digest(token, u["token"].encode()):
                return u
    return None


def user_root(u: dict, create: bool = True) -> Path:
    p = download_root() / safe_subfolder(u.get("folder", "")) if u.get("folder") else download_root()
    if create:
        p.mkdir(parents=True, exist_ok=True)
    return p


LOOK_STYLES = ("classic", "clean", "paper", "mono", "gradient")   # Aussehen der Mediathek (theme.css)
LOOK_LAYOUTS = ("side", "kino", "legacy")   # Aufbau der Webseite am PC; nichts gespeichert = "side"


def user_public(u: dict, private=False) -> dict:
    d = {k: u.get(k) for k in ("id", "name", "avatar", "color", "role", "look")}
    d["pic"] = u.get("pic") or ""             # eigenes Profilbild: Marke für /api/avatar/<id>?v=…, leer = Emoji
    d["has_pin"] = bool(u.get("pin_hash"))
    if private:
        d.update(folder=u.get("folder"), quota_gb=u.get("quota_gb", 0), cleanup=u.get("cleanup"), created=u.get("created"))
    return d


AVATAR_DIR = DATA_DIR / "avatars"
AVATAR_PX, AVATAR_MAX = 512, 15 * 1024 ** 2


def avatar_file(uid: str) -> Path:
    return AVATAR_DIR / f"{uid}.jpg"


def avatar_save(u: dict, data: bytes):
    """Hochgeladenes Bild → quadratisches JPEG (Überstehendes fällt weg, bei Hochkant mehr unten als oben – da ist der Kopf).
    Immer neu kodiert: ausgeliefert werden nie fremde Bytes, Ortsangaben aus Handyfotos fallen weg. Das Format wird
    am Dateianfang erkannt und ffmpeg vorgegeben – sonst könnte eine getarnte Playlist fremde Dateien einlesen."""
    kind = "jpeg_pipe" if data[:3] == b"\xff\xd8\xff" else "png_pipe" if data[:8] == b"\x89PNG\r\n\x1a\n" else \
        "webp_pipe" if data[:4] == b"RIFF" and data[8:12] == b"WEBP" else ""
    if not kind:
        raise OptionError("Das ist kein Bild (JPG, PNG oder WebP)")
    AVATAR_DIR.mkdir(parents=True, exist_ok=True)
    ver = uuid.uuid4().hex[:8]
    src, tmp = AVATAR_DIR / f"{ver}.in", AVATAR_DIR / f"{ver}.part"
    try:
        src.write_bytes(data)
        try:
            run_tool([ffmpeg_bin("ffmpeg"), "-v", "error", "-y", "-protocol_whitelist", "file", "-max_pixels", "80000000",
                      "-f", kind, "-i", str(src), "-frames:v", "1", "-map_metadata", "-1", "-vf",
                      f"scale={AVATAR_PX}:{AVATAR_PX}:force_original_aspect_ratio=increase,"
                      f"crop={AVATAR_PX}:{AVATAR_PX}:(iw-ow)/2:(ih-oh)/3",
                      "-pix_fmt", "yuvj420p", "-q:v", "3", "-f", "mjpeg", str(tmp)], timeout=30)
        except FileNotFoundError:
            raise OptionError("Auf dem Server fehlt ffmpeg")
        except (OSError, subprocess.TimeoutExpired):
            pass
        if not tmp.exists() or not tmp.stat().st_size:
            raise OptionError("Das Bild konnte nicht gelesen werden")
        replace_file(tmp, avatar_file(u["id"]))
    finally:
        src.unlink(missing_ok=True)
        tmp.unlink(missing_ok=True)
    with USERS_LOCK:
        u["pic"] = ver
    users_save()


def avatar_drop(u: dict):
    u.pop("pic", None)
    try:
        avatar_file(u["id"]).unlink(missing_ok=True)
    except OSError:      # Windows: wird gerade ausgeliefert – ohne Marke zeigt es trotzdem niemand mehr an
        pass


def user_usage(uid: str) -> int:
    """Belegung aus der gespeicherten Größe (fehlende Dateien räumt der Aufräumer stündlich weg)."""
    with LIB_LOCK:
        return sum(_esize(e) for e in LIB.values() if e.get("owner") == uid)


def setting_num(key: str, default: float, hi: float = 1e6) -> float:
    try:
        return max(0.0, min(float(SETTINGS.get(key, default) or 0), hi))
    except (TypeError, ValueError):
        return default


def rate_bytes(rate: str) -> float:
    """„5M“ / „500K“ / „1000“ → Bytes pro Sekunde."""
    unit = {"K": 1024, "M": 1024 ** 2, "G": 1024 ** 3}.get(rate[-1:].upper())
    return float(rate[:-1]) * unit if unit else float(rate)


def free_space() -> int:
    """Freier Platz auf der Platte des Download-Ordners in Bytes (-1 = unbekannt)."""
    try:
        return shutil.disk_usage(download_root()).free
    except OSError:
        return -1


def check_space():
    """Speicherplatz-Wächter: lieber gar nicht erst anfangen, als die Platte bis zum letzten Byte zu füllen."""
    need, free = setting_num("min_free_gb", 1), free_space()
    if need and 0 <= free < need * 1024 ** 3:
        raise OptionError(f"Zu wenig Speicherplatz frei ({free / 1024 ** 3:.1f} GB) – in der Mediathek aufräumen "
                          f"oder die Grenze in den Einstellungen senken")


def check_quota(u: dict):
    check_space()
    q = float(u.get("quota_gb") or 0)
    if q and user_usage(u["id"]) >= q * 1024 ** 3:
        raise OptionError(f"Dein Speicher ist voll ({q:g} GB). Lösche etwas in der Mediathek oder frag den Admin.")


PIN_IP_TRIES, PIN_USER_TRIES = 8, 30      # Fehlversuche bis zur Sperre: pro Gerät (IP) / pro Profil (alle Geräte)
PIN_LOCK_BASE, PIN_LOCK_MAX = 300, 86400   # erste Sperre 5 min, jede weitere doppelt so lang, höchstens 1 Tag


def _pin_state(key: str, now: float) -> dict:
    st = _pin_fails.setdefault(key, {"n": 0, "until": 0.0, "level": 0, "last": 0.0})
    if now - st["last"] > 3600:          # eine Stunde Ruhe: Zähler zurück
        st["n"] = 0
    if now - st["last"] > 86400:         # einen Tag Ruhe: Sperrstufe zurück
        st["level"] = 0
    return st


def check_pin(u: dict, pin: str, ip: str = "") -> bool:
    """Sperre vor allem pro Gerät (IP): ein Angreifer sperrt sich selbst aus, nicht den Admin an seinem Gerät.
    Zusätzlich pro Profil mit höherer Schwelle (viele Geräte), jeweils exponentiell länger."""
    # Sperre um Zählen + Prüfen: sonst sehen parallele Anfragen alle denselben Zählerstand und umgehen das Limit
    with _PIN_LOCK:
        now = time.time()
        sts = [(_pin_state("ip:" + ip, now), PIN_IP_TRIES), (_pin_state("u:" + u["id"], now), PIN_USER_TRIES)]
        wait = max(st["until"] for st, _ in sts) - now
        if wait > 0 and u.get("pin_hash"):     # Profile ohne PIN bleiben erreichbar
            mins = max(1, int(wait // 60 + 0.999))
            raise OptionError(f"Zu viele falsche Versuche – bitte {mins} Minuten warten.")
        ok = not u.get("pin_hash") or hmac.compare_digest(_hash_pin(pin or "", u.get("pin_salt", "")), u["pin_hash"])
        if not ok:
            for st, limit in sts:
                st["n"] += 1
                st["last"] = now
                if st["n"] >= limit:
                    st["until"] = now + min(PIN_LOCK_BASE * 2 ** st["level"], PIN_LOCK_MAX)
                    st["level"] += 1
                    st["n"] = 0
        elif u.get("pin_hash"):
            sts[1][0]["n"] = 0          # Profil-Zähler zurück; Geräte-Zähler nicht (sonst: eigene PIN eingeben,
            #                             dann wieder 7 Versuche auf das Admin-Profil – endlos)
        if len(_pin_fails) > 5000:        # Speicher begrenzen
            for k in [k for k, st in _pin_fails.items() if st["until"] < now and now - st["last"] > 3600]:
                _pin_fails.pop(k, None)
    if not ok:
        time.sleep(0.8)
    return ok


def set_pin(u: dict, pin: str):
    pin = (pin or "").strip()
    if pin and not re.fullmatch(r"\d{4,8}", pin):
        raise OptionError("Die PIN muss aus 4–8 Ziffern bestehen.")
    with USERS_LOCK:
        if pin:
            u["pin_salt"] = secrets.token_hex(8)
            u["pin_hash"] = _hash_pin(pin, u["pin_salt"])
        else:
            u["pin_salt"] = u["pin_hash"] = ""
    users_save()


# --------------------------------------------------------------------------- #
# Aufräumen (umschaltbar: nach PC-Download, nach X Tagen, ab Speicherlimit)
# --------------------------------------------------------------------------- #

def janitor_once(only_user: str | None = None, prune: bool = True) -> int:
    """Jede Person hat eigene Regeln – sie gelten nur für ihre eigenen Dateien.
    prune=False: ohne Existenzprüfung aller Dateien (der Hintergrund-Aufräumer macht die nur stündlich)."""
    now = time.time()
    removed = 0
    with LIB_LOCK:
        if prune and not lib_prune_missing():
            return 0           # Speicher nicht erreichbar – Regeln später anwenden
        for uid, u in list(USERS.items()):
            if only_user and uid != only_user:
                continue
            c = u.get("cleanup") or {}
            mine = sorted((e for e in LIB.values() if e.get("owner") == uid), key=lambda e: e["added"])
            for e in mine:
                if e.get("pinned"):
                    continue
                if e.get("delete_at") and e["delete_at"] <= now:
                    removed += lib_delete(e["id"], "auf Gerät geladen")
                elif c.get("max_age_days") and now - e["added"] > float(c["max_age_days"]) * 86400:
                    removed += lib_delete(e["id"], f"älter als {c['max_age_days']} Tage")
            if c.get("max_size_gb"):
                limit = float(c["max_size_gb"]) * 1024 ** 3
                alive = [e for e in LIB.values() if e.get("owner") == uid]
                alive.sort(key=lambda e: e["added"])
                total = sum(_esize(e) for e in alive)
                for e in alive:
                    if total <= limit:
                        break
                    if e.get("pinned"):
                        continue
                    size = _esize(e)
                    if lib_delete(e["id"], f"Speicherlimit {c['max_size_gb']} GB"):
                        total -= size
                        removed += 1
    if removed:
        lib_save_soon()
    return removed


def _janitor():
    while True:
        JANITOR_WAKE.wait(timeout=300)
        JANITOR_WAKE.clear()
        time.sleep(2)
        try:   # alle Dateien auf Existenz prüfen ist auf NAS/USB teuer – nur stündlich
            janitor_once(prune=time.time() - _last_prune >= 3600)
        except Exception as e:  # darf den Server nie stoppen
            print(f"[!] Aufräumen fehlgeschlagen: {e}")


def mark_pc_downloaded(path: str, by_user: str | None = None):
    e = lib_by_path(path)
    if not e:
        return
    owner = USERS.get(e.get("owner") or "") or {}
    if by_user and by_user != e.get("owner"):
        return          # Laden durch andere Familienmitglieder (geteilte Datei) löscht nichts
    with LIB_LOCK:
        e["pc_downloaded"] = time.time()
        if (owner.get("cleanup") or {}).get("after_pc_download") and not e.get("pinned"):
            e["delete_at"] = time.time() + 60   # kurze Gnadenfrist, falls der Download wiederholt wird
            threading.Timer(65, JANITOR_WAKE.set).start()
    lib_save_soon()


# Handys öffnen die Datei mit der App, die zum Typ passt – „application/octet-stream“ bot Wallet & Co. an
MIME_EXTRA = {".webp": "image/webp", ".m4a": "audio/mp4", ".opus": "audio/ogg", ".aac": "audio/aac",
              ".flac": "audio/flac", ".srt": "text/plain", ".vtt": "text/vtt"}


def mime_of(path) -> str:
    ext = Path(path).suffix.lower()
    return MIME_EXTRA.get(ext) or mimetypes.guess_type("x" + ext)[0] or "application/octet-stream"


def _byte_range(header: str, size: int):
    """„bytes=A-B“ / „bytes=A-“ / „bytes=-N“ → (start, ende) inkl.; None = ganze Datei, False = außerhalb (416)."""
    m = re.fullmatch(r"\s*bytes=(\d*)-(\d*)\s*", header or "")
    if not m or m.group(1) == m.group(2) == "":
        return None   # fehlt, kaputt oder mehrere Bereiche → einfach ganz senden (erlaubt laut HTTP)
    if m.group(1) == "":
        n = int(m.group(2))
        return (max(0, size - n), size - 1) if n else False
    start = int(m.group(1))
    end = min(int(m.group(2)), size - 1) if m.group(2) else size - 1
    return (start, end) if start < size and start <= end else False


def stream_download(path: Path, on_complete=None) -> Response:
    """Datei als Download senden; on_complete wird nur aufgerufen, wenn das letzte Byte übertragen wurde.
    Fortsetzen nach Funkloch/Netzwechsel: Androids DownloadManager merkt sich das ETag und fragt dann mit
    „Range“ + „If-Match“ nach dem Rest – ohne das brach er bei großen Videos mit „can't resume“ ab.
    Bewusst KEIN „Accept-Ranges“ und keine Teilstücke ohne If-Match: Samsungs DownloadManager lädt sonst in
    mehreren Teilen gleichzeitig und blieb dabei endlos hängen (3.21.3, Galaxy S26 Ultra)."""
    from urllib.parse import quote
    st = path.stat()
    size = st.st_size
    etag = f'"{st.st_mtime_ns:x}-{size:x}"'
    ascii_name = re.sub(r'[^\x20-\x7e]|["\\]', "_", path.name)
    headers = {
        "ETag": etag,
        "Content-Disposition": f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(path.name)}",
    }
    match = (request.headers.get("If-Match") or "").strip()
    if match and match != "*" and etag not in [t.strip() for t in match.split(",")]:
        return Response(status=412, headers=headers)   # Datei hat sich geändert → Teilstücke passen nicht mehr
    rng = _byte_range(request.headers.get("Range", ""), size) if match else None
    if rng is False:
        return Response(status=416, headers={**headers, "Content-Range": f"bytes */{size}"})
    start, end = rng or (0, size - 1)
    length = max(0, end - start + 1)

    def gen():
        left = length
        with open(path, "rb") as f:
            f.seek(start)
            while left > 0:
                chunk = f.read(min(1 << 20, left))
                if not chunk:
                    break
                left -= len(chunk)
                yield chunk
        if on_complete and left <= 0 and start + length >= size:
            on_complete()

    headers["Content-Length"] = str(length)
    if rng:
        headers["Content-Range"] = f"bytes {start}-{end}/{size}"
    return Response(gen(), status=206 if rng else 200, mimetype=mime_of(path), headers=headers,
                    direct_passthrough=True)


# --------------------------------------------------------------------------- #
# Nachbearbeitung mit ffmpeg: GIF und „klein" (für WhatsApp, Discord …)
# --------------------------------------------------------------------------- #

def ffmpeg_bin(name: str) -> str:
    loc = SETTINGS.get("ffmpeg_location")
    if loc:
        p = Path(loc)
        if p.is_file():
            p = p.parent
        for cand in (p / f"{name}.exe", p / name):
            if cand.exists():
                return str(cand)
    return shutil.which(name) or name


def probe(path: str) -> dict:
    r = subprocess.run([ffmpeg_bin("ffprobe"), "-v", "error", "-show_entries", "format=duration:stream=codec_type",
                        "-of", "json", path], capture_output=True, timeout=60,
                       **({"creationflags": 0x08000000} if IS_WINDOWS else {}))
    try:
        d = json.loads(r.stdout.decode("utf-8", "replace"))
    except Exception:
        d = {}
    return {"duration": float((d.get("format") or {}).get("duration") or 0),
            "audio": any(s.get("codec_type") == "audio" for s in d.get("streams", []))}


def run_ffmpeg(job: "Job", args: list[str], duration: float, stage: str, lo: float, hi: float):
    cmd = [ffmpeg_bin("ffmpeg"), "-hide_banner", "-nostats", "-loglevel", "error", "-progress", "pipe:1", "-y"] + args
    job.log.append("$ " + " ".join(cmd))
    job.stage, job.percent = stage, lo
    # stderr in eine Datei statt Pipe: schreibt ffmpeg viel Fehlertext, während wir nur stdout lesen, liefe die
    # stderr-Pipe voll und beide Seiten warteten ewig aufeinander
    tmp = download_root() / ".tmp" / job.id
    tmp.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryFile(dir=tmp) as errf:
        start_proc(job, cmd, stdout=subprocess.PIPE, stderr=errf)
        for raw in job.proc.stdout:
            line = raw.decode("utf-8", "replace").strip()
            if line.startswith(("out_time_us=", "out_time_ms=")) and duration:
                try:
                    t = int(line.split("=", 1)[1]) / 1e6
                    job.percent = round(lo + (hi - lo) * min(t / duration, 1), 1)
                except ValueError:
                    pass
        rc = job.proc.wait()
        errf.seek(0)
        err_out = errf.read()[-20000:].decode("utf-8", "replace").strip()
    job.proc = None
    if err_out:
        job.log.extend(err_out.splitlines()[-10:])
    if job.cancel_requested:
        raise OptionError("Abgebrochen")
    if rc != 0:
        raise OptionError(f"ffmpeg-Fehler: {err_out.splitlines()[-1] if err_out else rc}")


def unique_path(p: Path) -> Path:
    if not p.exists():
        return p
    for i in range(2, 1000):
        cand = p.with_name(f"{p.stem} ({i}){p.suffix}")
        if not cand.exists():
            return cand
    return p.with_name(f"{p.stem} {uuid.uuid4().hex[:6]}{p.suffix}")


def convert_one(job: "Job", src: Path, kind: str, conv: dict, out_dir: Path) -> Path:
    """GIF oder „klein“ aus einem Video – für Download-Umwandlung und Mediathek-Bearbeitung."""
    f = str(src)
    info = probe(f)
    dur = info["duration"]
    if kind == "gif":
        if dur > 90:
            raise OptionError(f"Für ein GIF ist das Video zu lang ({int(dur)} s). Bitte vorher auf max. 90 s zuschneiden.")
        fps, width = int(conv.get("gifFps", 12)), int(conv.get("gifWidth", 480))
        out = unique_path(out_dir / (src.stem + ".gif"))
        vf = (f"fps={fps},scale={width}:-2:flags=lanczos,split[a][b];"
              f"[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5")
        try:
            run_ffmpeg(job, ["-i", f, "-vf", vf, "-loop", "0", str(out)], dur, "GIF erstellen", 0, 100)
        except OptionError:
            out.unlink(missing_ok=True)      # halbe Datei nicht im Zielordner liegen lassen
            raise
        return out
    target = float(conv.get("targetMB", 16))
    if not dur:
        raise OptionError("Videolänge unbekannt – Verkleinern nicht möglich")
    total_k = target * 8000 * 0.92 / dur            # verfügbare kbit/s insgesamt
    audio_k = (96 if total_k > 400 else 64) if info["audio"] else 0
    video_k = int(total_k - audio_k)
    if video_k < 90:
        mins = target * 8000 * 0.92 / (90 + audio_k) / 60
        raise OptionError(f"Zu lang für {target:g} MB – bei dieser Größe gehen etwa {mins:.1f} Minuten. Bitte zuschneiden.")
    h = 480 if video_k < 600 else 720 if video_k < 1800 else 1080
    out = unique_path(out_dir / f"{src.stem} (klein).mp4")
    tmp = download_root() / ".tmp" / job.id / "pass"
    tmp.mkdir(parents=True, exist_ok=True)
    log = str(tmp / "pass")
    vf = f"scale=-2:'min(ih,{h})'"
    common = ["-i", f, "-vf", vf, "-c:v", "libx264", "-preset", "medium", "-b:v", f"{video_k}k",
              "-maxrate", f"{int(video_k * 1.4)}k", "-bufsize", f"{video_k * 2}k", "-passlogfile", log]
    try:
        run_ffmpeg(job, common + ["-pass", "1", "-an", "-f", "null", os.devnull], dur, "Verkleinern (1/2)", 0, 45)
        audio = ["-c:a", "aac", "-b:a", f"{audio_k}k"] if audio_k else ["-an"]
        run_ffmpeg(job, common + ["-pass", "2"] + audio + ["-movflags", "+faststart", str(out)],
                   dur, "Verkleinern (2/2)", 45, 100)
    except OptionError:
        out.unlink(missing_ok=True)
        raise
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return out


def convert_job_files(job: "Job", kind: str, final_dir: Path):
    conv = job.options.get("convert") or {}
    new_files = []
    for i, f in enumerate(job.files):
        src = Path(f)
        if not src.exists() or kind_of(f) != "video":
            new_files.append(f)
            continue
        try:
            out = convert_one(job, src, kind, conv, final_dir)
        except OptionError:
            job.files = new_files + job.files[i:]     # Abbrechen: Fertiges + Unbearbeitetes bleibt bekannt
            raise
        job.file_meta[str(out)] = job.file_meta.get(f) or dict(job.meta)
        new_files.append(str(out))
        if conv.get("keepOriginal"):
            dest = unique_path(final_dir / src.name)
            shutil.move(str(src), dest)
            job.file_meta[str(dest)] = job.file_meta.get(f) or dict(job.meta)
            new_files.append(str(dest))
    # Nicht umgewandelte Nebendateien (Untertitel usw.) aus dem Arbeitsordner mitnehmen
    for i, f in enumerate(new_files):
        p = Path(f)
        if p.exists() and final_dir.resolve() not in p.resolve().parents and p.parent.resolve() != final_dir.resolve():
            dest = unique_path(final_dir / p.name)
            shutil.move(str(p), dest)
            job.file_meta[str(dest)] = job.file_meta.get(f) or dict(job.meta)
            new_files[i] = str(dest)
    job.files = new_files


# --------------------------------------------------------------------------- #
# Nachträglich bearbeiten (Mediathek) und „Video + Audio“ beim Download
# --------------------------------------------------------------------------- #

AUDIO_ENC = {"mp3": ["-c:a", "libmp3lame"], "m4a": ["-c:a", "aac"], "opus": ["-c:a", "libopus"],
             "flac": ["-c:a", "flac"], "wav": ["-c:a", "pcm_s16le"]}
VENC = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-sn"]
ROTATE = {"90": "transpose=1", "180": "hflip,vflip", "270": "transpose=2"}
# Bearbeitung → erlaubte Dateiarten
EDIT_OPS = {"cut": ("video", "audio"), "audio": ("video", "audio"), "loudnorm": ("video", "audio"),
            "gif": ("video",), "small": ("video",), "mp4": ("video",), "mute": ("video",), "rotate": ("video",)}


def audio_enc(fmt: str, bitrate) -> list[str]:
    br = str(bitrate or "320")
    br = int(br) if br.isdigit() and 32 <= int(br) <= 512 else 320
    return AUDIO_ENC[fmt] + (["-b:a", f"{br}k"] if fmt in ("mp3", "m4a", "opus") else [])


def fmt_time(sec: float) -> str:
    m, s = divmod(int(sec), 60)
    return f"{m // 60}:{m % 60:02d}:{s:02d}" if m >= 60 else f"{m}:{s:02d}"


def edit_check(kind: str, body: dict) -> dict:
    """Prüft eine Bearbeitung und gibt nur erlaubte Felder zurück."""
    op = str(body.get("op") or "")
    if op not in EDIT_OPS:
        raise OptionError("Unbekannte Bearbeitung")
    if kind not in EDIT_OPS[op]:
        raise OptionError("Das geht mit dieser Datei nicht")
    ed = {"op": op, "keep": body.get("keep", True) is not False}
    if op == "cut":
        start, end = str(body.get("start") or "").strip(), str(body.get("end") or "").strip()
        if not start and not end:
            raise OptionError("Bitte Start oder Ende angeben")
        for t in (start, end):
            if t and not TIME_RE.match(t):
                raise OptionError(f"Ungültige Zeitangabe: {t} (Format z. B. 1:23 oder 01:02:03)")
        if start and end and to_seconds(end) <= to_seconds(start):
            raise OptionError("Das Ende muss nach dem Start liegen")
        ed.update(start=start, end=end)
    elif op == "audio":
        fmt = str(body.get("format") or "mp3")
        if fmt not in AUDIO_ENC:
            raise OptionError("Unbekanntes Audioformat")
        ed.update(format=fmt, bitrate=str(body.get("bitrate") or "320"))
    elif op == "rotate":
        if str(body.get("angle")) not in ROTATE:
            raise OptionError("Ungültiger Winkel")
        ed["angle"] = str(body["angle"])
    elif op in ("gif", "small"):
        for key, lo, hi, dflt in (("gifFps", 5, 30, 12), ("gifWidth", 120, 1280, 480), ("targetMB", 1, 4000, 15)):
            try:
                v = float(body.get(key, dflt))
            except (TypeError, ValueError):
                raise OptionError(f"Ungültiger Wert für {key}")
            if not lo <= v <= hi:
                raise OptionError(f"{key} muss zwischen {lo} und {hi} liegen")
            ed[key] = v
    return ed


def edit_label(ed: dict) -> str:
    op = ed["op"]
    if op == "cut":
        return f"{fmt_time(to_seconds(ed['start'] or '0'))}–{fmt_time(to_seconds(ed['end'])) if ed['end'] else 'Ende'}"
    return {"audio": ed.get("format", "").upper(), "gif": "GIF", "small": f"{ed.get('targetMB', 15):g} MB", "mp4": "MP4",
            "mute": "ohne Ton", "rotate": f"{ed.get('angle')}°", "loudnorm": "normalisiert"}[op]


def edit_file(job: "Job", src: Path, kind: str, ed: dict, out_dir: Path) -> Path:
    """Eine Bearbeitung mit ffmpeg ausführen; Ergebnis landet in out_dir."""
    op = ed["op"]
    if op in ("gif", "small"):
        return convert_one(job, src, op, ed, out_dir)
    f = str(src)
    info = probe(f)
    dur = info["duration"]
    if op in ("audio", "loudnorm") and not info["audio"]:
        raise OptionError("Diese Datei hat keinen Ton")
    ext = src.suffix
    if op == "cut":
        a = to_seconds(ed["start"] or "0")
        cut = ["-ss", f"{a:g}"] + (["-to", f"{to_seconds(ed['end']):g}"] if ed["end"] else [])
        dur = (to_seconds(ed["end"]) if ed["end"] else dur) - a
        if kind == "video":
            args, ext = cut + ["-i", f] + VENC, ".mp4"   # neu kodieren = auf das Bild genau
        else:
            args = cut + ["-i", f, "-map", "0", "-c", "copy"]
    elif op == "audio":
        args, ext = ["-i", f, "-map", "0:a:0", "-vn", "-sn"] + audio_enc(ed["format"], ed.get("bitrate")), "." + ed["format"]
    elif op == "mp4":
        args, ext = ["-i", f] + VENC, ".mp4"
    elif op == "mute":
        args = ["-i", f, "-map", "0:v:0", "-c", "copy", "-an", "-sn"]
    elif op == "rotate":
        args, ext = ["-i", f, "-vf", ROTATE[ed["angle"]]] + VENC, ".mp4"
    else:  # loudnorm – ohne -ar würde loudnorm auf 192 kHz hochrechnen
        af = ["-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "48000"]
        if kind == "video":
            args, ext = ["-i", f, "-map", "0:v:0", "-map", "0:a:0", "-c:v", "copy"] + af + \
                        ["-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"], ".mp4"
        else:
            fmt = ext.lower().lstrip(".")
            fmt = fmt if fmt in AUDIO_ENC else "mp3"
            args, ext = ["-i", f, "-map", "0:a:0"] + af + audio_enc(fmt, 320), "." + fmt
    name = re.sub(r'[<>:"/\\|?*]', ".", edit_label(ed))
    out = unique_path(out_dir / f"{src.stem} ({name}){ext}")
    run_ffmpeg(job, args + [str(out)], dur, "Bearbeitet", 0, 100)
    return out


def run_edit(job: "Job"):
    body = job.options.get("edit") or {}
    with LIB_LOCK:
        e = LIB.get(body.get("eid") or "")
    if not e or e.get("owner") != job.owner or not Path(e["path"]).exists():
        job.status, job.stage, job.error = "error", "Fehler", "Die Datei gibt es nicht mehr"
        return
    src = Path(e["path"])
    work = download_root() / ".tmp" / job.id / "edit"
    work.mkdir(parents=True, exist_ok=True)
    try:
        ed = edit_check(e.get("kind", ""), body)     # auch bei „Wiederholen“ erneut prüfen
        out = edit_file(job, src, e.get("kind", ""), ed, work)
    except OptionError as ex:
        if job.cancel_requested:
            job.status, job.stage = "cancelled", "Abgebrochen"
        else:
            job.status, job.stage, job.error = "error", "Fehler", str(ex)
        return
    dest = unique_path(src.parent / out.name)
    shutil.move(str(out), dest)
    job.files = [str(dest)]
    meta = {"title": f"{e.get('title') or src.stem} ({edit_label(ed)})", "webpage_url": e.get("url"),
            "thumbnail": e.get("thumbnail"), "id": e.get("vid"), "extractor_key": e.get("extractor"),
            "uploader": e.get("uploader"), "duration": round(probe(str(dest))["duration"])}
    new = lib_add(str(dest), meta, job)
    if not ed["keep"]:
        with LIB_LOCK:
            new.update(pinned=e.get("pinned", False), shared=e.get("shared", False))
        lib_delete(e["id"])
    job.status, job.stage, job.percent = "finished", "Fertig", 100.0


def also_audio(job: "Job"):
    """„Video + Audio“: aus jedem fertigen Video zusätzlich eine Audiodatei daneben legen."""
    fmt = job.options.get("audioFormat")
    fmt = fmt if fmt in AUDIO_ENC else "mp3"
    for f in list(job.files):
        src = Path(f)
        if kind_of(f) != "video" or not src.exists():
            continue
        info = probe(f)
        if not info["audio"]:
            continue
        out = unique_path(src.with_suffix("." + fmt))
        try:
            run_ffmpeg(job, ["-i", f, "-map", "0:a:0", "-vn", "-sn"] + audio_enc(fmt, job.options.get("audioBitrate")) +
                       [str(out)], info["duration"], "Audio-Datei erstellen", 0, 100)
        except OptionError:
            out.unlink(missing_ok=True)
            raise
        job.files.append(str(out))
        job.file_meta[str(out)] = job.file_meta.get(f) or dict(job.meta)


# --------------------------------------------------------------------------- #
# Presets für Handy-Kurzbefehle (/api/add?preset=…)
# --------------------------------------------------------------------------- #

SERVER_PRESETS = {
    "image": {"mode": "thumbnail"},      # Vorschaubild; auf einer Profilseite (Instagram/TikTok) das Profilbild
    "best": {"mode": "video", "quality": "best", "container": "mp4"},
    "1080": {"mode": "video", "quality": "1080", "container": "mp4", "vcodec": "h264"},
    "720": {"mode": "video", "quality": "720", "container": "mp4", "vcodec": "h264"},
    "mp3": {"mode": "audio", "audioFormat": "mp3", "audioBitrate": "320"},
    "music": {"mode": "audio", "audioFormat": "mp3", "audioBitrate": "320", "musicTags": True},
    "flac": {"mode": "audio", "audioFormat": "flac"},
    "podcast": {"mode": "audio", "audioFormat": "mp3", "audioBitrate": "128", "normalize": True,
                "sponsorblock": {"mode": "remove", "categories": ["sponsor", "selfpromo", "interaction", "intro", "outro"]}},
    "whatsapp": {"mode": "video", "quality": "720", "container": "mp4", "vcodec": "h264",
                 "convert": {"type": "small", "targetMB": 15}},
    "gif": {"mode": "video", "quality": "720", "container": "mp4", "convert": {"type": "gif"}},
    "both": {"mode": "video", "quality": "best", "container": "mp4", "vcodec": "h264",
             "alsoAudio": True, "audioFormat": "mp3", "audioBitrate": "320"},
}
BASE_OPTIONS = {"embedThumbnail": True, "embedMetadata": True, "embedChapters": True, "concurrentFragments": 4}


# --------------------------------------------------------------------------- #
# Info-Abfrage (mit kleinem Cache)
# --------------------------------------------------------------------------- #

INFO_CACHE: dict[str, tuple[float, dict]] = {}


def fetch_info(url: str, playlist: bool, user: dict | None = None) -> dict:
    check_private_url(url, user)
    key = f"{playlist}|{cookie_state(user)}|{url}"     # mit/ohne Cookies können unterschiedliche Infos liefern
    hit = INFO_CACHE.get(key)
    if hit and time.time() - hit[0] < 600:
        return hit[1]
    cmd = ytdlp_base() + ["-J", "--no-warnings", "--ignore-config", "--flat-playlist",
                          "--yes-playlist" if playlist else "--no-playlist"]
    with tempfile.TemporaryDirectory() as tmp:
        cmd += cookie_args(Path(tmp), url, user) + list(SETTINGS.get("extra_args") or []) + site_args(url) + ["--", url]
        r = run_tool(cmd, timeout=90, env={**os.environ, "PYTHONIOENCODING": "utf-8"})
    if r.returncode != 0:
        err = r.stderr.decode("utf-8", "replace").strip().splitlines()
        msg = next((l[6:].strip() for l in reversed(err) if l.startswith("ERROR:")), err[-1] if err else "Unbekannter Fehler")
        raise OptionError(explain(msg))
    try:
        info = json.loads(r.stdout.decode("utf-8", "replace"))
    except ValueError:
        raise OptionError("yt-dlp hat keine gültigen Infos geliefert")
    out = summarize_info(info)
    now = time.time()
    for k in [k for k, (t, _) in list(INFO_CACHE.items()) if now - t >= 600]:   # sonst wächst der Cache endlos
        INFO_CACHE.pop(k, None)
    INFO_CACHE[key] = (now, out)
    return out


def _gallery_error(msgs, stderr: str) -> str:
    """Fehlertext aus „gallery-dl -j“: neuere Versionen schreiben ihn ins JSON ([-1, {error, message}]), ältere nach stderr."""
    for m in msgs if isinstance(msgs, list) else []:
        if isinstance(m, list) and len(m) == 2 and m[0] == -1 and isinstance(m[1], dict):
            return str(m[1].get("message") or m[1].get("error") or "")
    return next((l.split("[error]", 1)[1].strip() for l in stderr.splitlines() if "[error]" in l), "")


def photo_info(url: str, user: dict | None = None, tell: bool = False) -> dict | None:
    """Foto-Beitrag schon in der Vorschau erkennen (gallery-dl listet nur auf, lädt nichts):
    {type: photos, title, uploader, count, audio, thumbnail} – oder None, wenn dort keine Bilder sind.
    tell: verlangt die Seite eine (gültige) Anmeldung, das als OptionError sagen."""
    key = f"photos|{cookie_state(user)}|{url}"
    hit = INFO_CACHE.get(key)
    if hit and time.time() - hit[0] < 600:
        return hit[1]
    try:
        ensure_gallerydl()
        with tempfile.TemporaryDirectory() as tmp:
            r = run_tool(gallerydl_base() + cookie_args(Path(tmp), url, user) + ["-j", "--range", "1-60", "--", url],
                         timeout=60, env={**os.environ, "PYTHONIOENCODING": "utf-8", "PYTHONUTF8": "1"})
        msgs = json.loads(r.stdout.decode("utf-8", "replace") or "[]")
    except (OptionError, OSError, subprocess.TimeoutExpired, ValueError):
        return None
    files = [m for m in msgs if isinstance(m, list) and len(m) >= 3 and m[0] == 3
             and isinstance(m[1], str) and isinstance(m[2], dict)]
    kinds = [kind_of("x." + str(m[2].get("extension") or "")) for m in files]
    images = [m for m, k in zip(files, kinds) if k == "image"]
    if not images:
        msg = _gallery_error(msgs, r.stderr.decode("utf-8", "replace"))
        if tell and error_kind(msg) in ("expired", "login"):
            raise OptionError(explain(msg))
        return None
    meta = next((pm for pm in map(_photo_meta, (m[2] for m in files)) if pm["title"]), None) or _photo_meta(images[0][2])
    out = {"type": "photos", "title": meta["title"] or meta["uploader"] or "Foto-Beitrag", "uploader": meta["uploader"],
           "count": len(images), "audio": "audio" in kinds, "webpage_url": url,
           "thumbnail": images[0][1] if images[0][1].startswith("https://") else ""}
    INFO_CACHE[key] = (time.time(), out)
    return out


def channel_link(info: dict) -> str:
    """Kanal zum Video oder zur Liste, wenn man ihn abonnieren kann (YouTube, TikTok); @name bevorzugt."""
    for u in (info.get("uploader_url"), info.get("channel_url")):
        if isinstance(u, str) and len(u) < 300 and (YT_CHANNEL_RE.match(u) or re.match(r"https?://www\.tiktok\.com/@[\w.-]+/?$", u)):
            return u
    return ""


def summarize_info(info: dict) -> dict:
    if info.get("_type") == "playlist":
        entries = info.get("entries") or []
        return {
            "type": "playlist", "title": info.get("title"), "uploader": info.get("uploader") or info.get("channel"),
            "channel_url": channel_link(info),
            "count": info.get("playlist_count") or len(entries),
            "thumbnail": (info.get("thumbnails") or [{}])[-1].get("url"),
            "entries": [{"title": e.get("title"), "duration": e.get("duration")} for e in entries[:500]],
        }
    formats = info.get("formats") or []
    duration = info.get("duration") or 0
    audio = [f for f in formats if f.get("vcodec") == "none" and f.get("acodec") not in (None, "none")]
    best_audio = max((f.get("filesize") or f.get("filesize_approx") or 0 for f in audio), default=0)
    heights: dict[int, dict] = {}
    for f in formats:
        h = f.get("height")
        if not h or f.get("vcodec") in (None, "none"):
            continue
        size = f.get("filesize") or f.get("filesize_approx") or 0
        if not size and f.get("tbr") and duration:
            size = f["tbr"] * 1000 / 8 * duration
        cur = heights.setdefault(h, {"height": h, "fps": 0, "size": 0, "codecs": set()})
        cur["fps"] = max(cur["fps"], int(f.get("fps") or 0))
        cur["size"] = max(cur["size"], size)
        cur["codecs"].add((f.get("vcodec") or "").split(".")[0])
    qualities = []
    for h in sorted(heights, reverse=True):
        q = heights[h]
        qualities.append({"height": h, "fps": q["fps"],
                          "size": int(q["size"] + best_audio) if q["size"] else 0,
                          "codecs": sorted(c for c in q["codecs"] if c)})
    subs = sorted((info.get("subtitles") or {}).keys())
    auto = sorted((info.get("automatic_captions") or {}).keys())
    return {
        "type": "video", "channel_url": channel_link(info), "id": info.get("id"), "title": info.get("title"),
        "uploader": info.get("uploader") or info.get("channel"), "duration": duration,
        "thumbnail": info.get("thumbnail"), "extractor": info.get("extractor_key"),
        "webpage_url": info.get("webpage_url"), "is_live": bool(info.get("is_live")), "track": info.get("track"),
        "qualities": qualities, "audio_size": int(best_audio),
        "chapters": [{"title": c.get("title"), "start": c.get("start_time"), "end": c.get("end_time")}
                     for c in (info.get("chapters") or [])],
        "subtitles": subs, "auto_subtitles": [l for l in auto if "-" not in l or l.endswith("-orig")][:80],
    }


# --------------------------------------------------------------------------- #
# HTTP
# --------------------------------------------------------------------------- #

app = Flask(__name__)
app.json.ensure_ascii = False


PUBLIC_PATHS = ("/", "/favicon.ico", "/library", "/manifest.webmanifest", "/api/profiles", "/api/login")
NO_CORS = ("/api/profiles", "/api/login")     # liefern Tokens (Profile ohne PIN) – nur für die Mediathek selbst
LEARNED_HOSTS: set[str] = set()                # Hostnamen, unter denen schon jemand mit gültigem Token kam


def _hostname(h: str) -> str:
    """'Name:Port' / '[::1]:8765' → kleingeschriebener Name ohne Port."""
    h = (h or "").strip().lower()
    if h.startswith("["):
        return h[1:h.find("]")] if "]" in h else h
    return h.rsplit(":", 1)[0] if h.count(":") == 1 else h


def host_ok(host: str) -> bool:
    """Gegen DNS-Rebinding: Eine fremde Webseite (boese.de → zeigt plötzlich auf 192.168.x.x) wäre für den Browser
    „gleiche Herkunft“. Großzügig erlaubt: IP-Adressen, localhost, Namen ohne Punkt (Rechnername, Docker),
    .local/.lan/.home.arpa/.internal/.ts.net, Einstellung allowed_hosts und Namen, die schon mit Token benutzt wurden."""
    import ipaddress
    h = _hostname(host).rstrip(".")
    if not h:
        return True
    try:
        ipaddress.ip_address(h)
        return True
    except ValueError:
        pass
    if "." not in h or h == "localhost" or h.endswith((".localhost", ".local", ".lan", ".home", ".home.arpa",
                                                       ".internal", ".ts.net", ".invalid")):
        return True
    extra = {str(x).lower().strip().rstrip(".") for x in SETTINGS.get("allowed_hosts") or [] if isinstance(x, str)}
    return h in extra or h in LEARNED_HOSTS


def _learn_host(host: str):
    """Die „Unterwegs-Adresse“ (DynDNS) lernen: Erweiterung/App senden dort ihren Token mit."""
    h = _hostname(host).rstrip(".")
    if h and not host_ok(h) and len(LEARNED_HOSTS) < 50:
        LEARNED_HOSTS.add(h)
        with SETTINGS_LOCK:
            hosts = [x for x in SETTINGS.get("allowed_hosts") or [] if isinstance(x, str)]
            if h not in hosts:
                SETTINGS["allowed_hosts"] = (hosts + [h])[-50:]
                try:
                    save_settings(SETTINGS)
                except OSError:
                    pass


def origin_ok(origin: str) -> bool:
    """Wer darf Antworten per CORS lesen: Erweiterung, Android-Einrichtungsseite, die eigene Adresse und Adressen
    im Heimnetz (Mediathek unter der LAN-Adresse fragt bei Ausfall die Unterwegs-Adresse) – keine fremden Webseiten."""
    from urllib.parse import urlparse
    if origin.startswith(("chrome-extension://", "moz-extension://", "safari-web-extension://")):
        return True
    try:
        u = urlparse(origin)
    except ValueError:
        return False
    if u.scheme not in ("http", "https") or not u.hostname:
        return False
    if u.netloc.lower() == (request.host or "").lower():
        return True
    return host_ok(u.hostname)


@app.after_request
def cors(resp: Response):
    origin = request.headers.get("Origin") or ""
    if origin and request.path not in NO_CORS and origin_ok(origin):
        resp.headers["Access-Control-Allow-Origin"] = origin
        resp.headers["Access-Control-Allow-Headers"] = "Content-Type, X-Token"
        resp.headers["Access-Control-Allow-Methods"] = "GET, POST, PATCH, DELETE, OPTIONS"
        resp.headers["Access-Control-Allow-Private-Network"] = "true"
    resp.headers["Vary"] = "Origin"
    return resp


@app.before_request
def auth():
    if request.method == "OPTIONS":
        return Response(status=204)
    pic = request.path.startswith("/api/avatar/")    # Profil-Auswahl zeigt die Bilder schon vor der Anmeldung
    if (pic or request.path in NO_CORS) and not host_ok(request.host):
        return jsonify(error="Unbekannte Adresse – Kinbox einmal mit Token (Erweiterung/App) über diese Adresse "
                             "öffnen oder sie in settings.json unter allowed_hosts eintragen"), 403
    if pic or request.path in PUBLIC_PATHS or request.path.startswith("/static/"):
        return None
    u = user_by_token(request.headers.get("X-Token") or request.args.get("token") or "")
    if not u:
        return jsonify(error="Falscher oder fehlender Token"), 401
    g.user = u
    if not host_ok(request.host):
        _learn_host(request.host)


def me() -> dict:
    return g.user


def is_admin() -> bool:
    return g.user.get("role") == "admin"


def need_admin():
    if not is_admin():
        abort(Response(json.dumps({"error": "Nur für den Admin"}), 403, mimetype="application/json"))


def err(msg, code=400):
    return jsonify(error=msg), code


def json_body() -> dict:
    """JSON-Körper als dict – eine Liste oder Zahl statt Objekt gäbe sonst überall AttributeError (500)."""
    b = request.get_json(silent=True)
    return b if isinstance(b, dict) else {}


@app.get("/")
def index():
    from flask import redirect
    return redirect("/library")


@app.get("/library")
def library_page():
    p = STATIC_DIR / "library.html"
    if not p.exists():
        return Response(f"Kinbox {APP_VERSION} läuft.", mimetype="text/plain; charset=utf-8")
    return send_file(p, mimetype="text/html", max_age=0)


@app.get("/static/<path:name>")
def static_file(name):
    p = (STATIC_DIR / name).resolve()
    if STATIC_DIR.resolve() not in p.parents or not p.is_file():
        abort(404)
    return send_file(p, max_age=0)


@app.get("/manifest.webmanifest")
def manifest():
    return jsonify(name="Kinbox", short_name="Kinbox", start_url="/library", display="standalone",
                   background_color="#121216", theme_color="#3d6af2",
                   icons=[{"src": "/static/icon.png", "sizes": "192x192", "type": "image/png"}])


def has_ffmpeg() -> bool:
    loc = SETTINGS.get("ffmpeg_location")
    if loc:
        return any((Path(loc) / n).exists() for n in ("ffmpeg.exe", "ffmpeg")) or Path(loc).is_file()
    return bool(shutil.which("ffmpeg"))


_version_cache = {}
_version_lock = threading.Lock()


def _read_ytdlp_version(block: bool = False):
    if not _version_lock.acquire(blocking=block):
        return                      # läuft schon
    try:
        try:
            r = run_tool(ytdlp_base() + ["--version"], timeout=30)
            v = r.stdout.decode("utf-8", "replace").strip() or "?"
        except Exception:
            v = "nicht gefunden"
        _version_cache.update(v=v, t=time.time())
    finally:
        _version_lock.release()


def ytdlp_version(wait: bool = False) -> str:
    """/api/ping wird oft abgefragt – yt-dlp (bei der exe: entpacken!) nicht dabei starten, sondern im Hintergrund
    höchstens stündlich neu lesen. wait=True: jetzt lesen (Start, nach Update)."""
    if wait:
        _read_ytdlp_version(block=True)
    elif "v" not in _version_cache or time.time() - _version_cache.get("t", 0) > 3600:
        threading.Thread(target=_read_ytdlp_version, daemon=True).start()
    return _version_cache.get("v", "…")


_tool_cache: dict[str, tuple] = {}


def cached(name: str, fn, ttl: float = 300):
    """Ergebnis von fn() einige Minuten merken (PATH-Suche bei jedem /api/ping ist auf Windows langsam)."""
    hit = _tool_cache.get(name)
    if hit and time.time() - hit[0] < ttl:
        return hit[1]
    v = fn()
    _tool_cache[name] = (time.time(), v)
    return v


def js_runtime():
    for r in ("deno", "node", "bun", "qjs"):
        if shutil.which(r):
            return r
    extra = " ".join(str(x) for x in SETTINGS.get("extra_args") or [])
    if "--js-runtimes" in extra:
        return "eigene Einstellung"
    home_deno = Path.home() / ".deno" / "bin" / ("deno.exe" if IS_WINDOWS else "deno")
    return "deno" if home_deno.exists() else None


def _my_log(limit: int) -> list:
    uid = me()["id"]
    return [l for l in list(CLEANUP_LOG) if is_admin() or l.get("owner") == uid][:limit]   # Kopie: Janitor schreibt parallel


@app.get("/api/ping")
def ping():
    u = me()
    return jsonify(ok=True, version=APP_VERSION, extension=EXT_VERSION, ytdlp=ytdlp_version(),
                   ffmpeg=cached("ffmpeg", has_ffmpeg), js_runtime=cached("js", js_runtime),
                   download_dir=str(user_root(u)) if not is_admin() else str(download_root()),
                   max_parallel=SETTINGS["max_parallel"],
                   rate_limit_mb=setting_num("rate_limit_mb", 0, hi=1000), min_free_gb=setting_num("min_free_gb", 1),
                   free=cached("free", free_space, 30),
                   cookies=bool(SETTINGS.get("cookies_file")),
                   cookies_all=SETTINGS.get("cookies_all_profiles", True) is not False,
                   user=user_public(u, private=True), is_admin=is_admin(), logins=login_sites(u),
                   cleanup=u.get("cleanup"), night=SETTINGS.get("night"), night_active=in_night_window(),
                   library=lib_stats(u["id"]), usage=user_usage(u["id"]), quota_gb=u.get("quota_gb", 0),
                   cleanup_log=_my_log(8))


# ---- Profile & Anmeldung ----------------------------------------------------

@app.get("/api/profiles")
def profiles():
    with USERS_LOCK:
        users = sorted(USERS.values(), key=lambda u: (u["role"] != "admin", u["created"]))
        return jsonify([user_public(u) for u in users])


@app.post("/api/login")
def login():
    body = json_body()
    u = USERS.get(str(body.get("id", "")))
    if not u:
        return err("Profil nicht gefunden", 404)
    try:
        if not check_pin(u, str(body.get("pin", "")), request.remote_addr or ""):
            return err("Falsche PIN", 403)
    except OptionError as e:
        return err(str(e), 429)
    return jsonify(token=u["token"], user=user_public(u, private=True))


@app.get("/api/me")
def get_me():
    u = me()
    return jsonify(user=user_public(u, private=True), token=u["token"], usage=user_usage(u["id"]))


@app.post("/api/me")
def update_me():
    u = me()
    body = json_body()
    try:
        _apply_profile(u, body, admin_fields=False)
        if "pin" in body:
            set_pin(u, str(body.get("pin") or ""))
    except OptionError as e:
        return err(str(e))
    users_save()
    return jsonify(user=user_public(u, private=True))


@app.get("/api/avatar/<uid>")
def get_avatar(uid):
    u = USERS.get(uid)
    if not u or not u.get("pic") or not avatar_file(uid).is_file():
        abort(404)
    return send_file(avatar_file(uid), mimetype="image/jpeg", max_age=365 * 86400)   # neue Marke = neue Adresse


@app.post("/api/me/avatar")
@app.post("/api/users/<uid>/avatar")
def upload_avatar(uid=None):
    if uid is not None:
        need_admin()
    u = me() if uid is None else USERS.get(uid) or abort(404)
    data = b"" if (request.content_length or 0) > AVATAR_MAX else request.stream.read(AVATAR_MAX + 1)
    if (request.content_length or 0) > AVATAR_MAX or len(data) > AVATAR_MAX:
        return err(f"Das Bild ist zu groß (höchstens {AVATAR_MAX // 1024 ** 2} MB)", 413)
    try:
        avatar_save(u, data)
    except OptionError as e:
        return err(str(e))
    return jsonify(user=user_public(u, private=True))


def _apply_profile(u: dict, body: dict, admin_fields: bool):
    with USERS_LOCK:
        if "name" in body:
            name = str(body["name"]).strip()[:30]
            if not name:
                raise OptionError("Bitte einen Namen angeben")
            if any(x["name"].lower() == name.lower() and x["id"] != u["id"] for x in USERS.values()):
                raise OptionError("Diesen Namen gibt es schon")
            u["name"] = name
        if "avatar" in body and 0 < len(str(body["avatar"])) <= 8:
            u["avatar"] = str(body["avatar"])
        if body.get("pic") == "":            # zurück zum Emoji (neues Bild: /api/me/avatar)
            avatar_drop(u)
        if "color" in body and re.fullmatch(r"#[0-9a-fA-F]{6}", str(body["color"])):
            u["color"] = str(body["color"])
        look = body.get("look")
        if isinstance(look, dict) and look.get("style") in LOOK_STYLES and re.fullmatch(r"#[0-9a-fA-F]{6}", str(look.get("accent"))):
            # zweite Farbe für „Verlauf“; ältere Apps schicken sie nicht mit – dann bleibt sie, wie sie war
            second = look.get("accentB", (u.get("look") or {}).get("accentB"))
            layout = look.get("layout", (u.get("look") or {}).get("layout"))   # Erweiterung und App schicken ihn nicht mit
            u["look"] = {"style": look["style"], "accent": look["accent"]}
            if re.fullmatch(r"#[0-9a-fA-F]{6}", str(second)):
                u["look"]["accentB"] = second
            if layout in LOOK_LAYOUTS:
                u["look"]["layout"] = layout
        if admin_fields:
            if "quota_gb" in body:
                try:
                    u["quota_gb"] = max(0, float(body["quota_gb"] or 0))
                except (TypeError, ValueError):
                    raise OptionError("Ungültiges Kontingent")
            if body.get("role") in ("admin", "member"):
                if u["role"] == "admin" and body["role"] == "member" and \
                        sum(1 for x in USERS.values() if x["role"] == "admin") <= 1:
                    raise OptionError("Es muss mindestens einen Admin geben")
                u["role"] = body["role"]


# ---- Familie verwalten (nur Admin) --------------------------------------------

@app.get("/api/users")
def list_users():
    need_admin()
    per: dict[str, list] = {}               # ein Durchlauf über die Mediathek statt einer pro Profil
    with LIB_LOCK:
        for e in LIB.values():
            c = per.setdefault(e.get("owner") or "", [0, 0])
            c[0] += 1
            c[1] += _esize(e)
    active: dict[str, int] = {}
    for j in list(JOBS.values()):
        if j.status in ACTIVE:
            active[j.owner] = active.get(j.owner, 0) + 1
    with USERS_LOCK:
        out = []
        for u in sorted(USERS.values(), key=lambda u: (u["role"] != "admin", u["created"])):
            d = user_public(u, private=True)
            d["token"] = u["token"]
            d["files"], d["usage"] = per.get(u["id"], [0, 0])
            d["active_jobs"] = active.get(u["id"], 0)
            out.append(d)
    return jsonify(out)


@app.post("/api/users")
def create_user():
    need_admin()
    body = json_body()
    name = str(body.get("name", "")).strip()
    if not name:
        return err("Bitte einen Namen angeben")
    if any(u["name"].lower() == name.lower() for u in USERS.values()):
        return err("Diesen Namen gibt es schon")
    u = new_user(name, role="admin" if body.get("role") == "admin" else "member",
                 avatar=str(body.get("avatar") or ""), color=str(body.get("color") or ""))
    try:
        _apply_profile(u, {k: v for k, v in body.items() if k in ("quota_gb",)}, admin_fields=True)
        if body.get("pin"):
            set_pin(u, str(body["pin"]))
    except OptionError as e:
        with USERS_LOCK:
            USERS.pop(u["id"], None)
        users_save()
        return err(str(e))
    users_save()
    d = user_public(u, private=True)
    d["token"] = u["token"]
    return jsonify(d), 201


@app.patch("/api/users/<uid>")
def patch_user(uid):
    need_admin()
    u = USERS.get(uid) or abort(404)
    body = json_body()
    try:
        _apply_profile(u, body, admin_fields=True)
        if "pin" in body:
            set_pin(u, str(body.get("pin") or ""))
    except OptionError as e:
        return err(str(e))
    users_save()
    return jsonify(user_public(u, private=True))


@app.post("/api/users/<uid>/token")
def reset_token(uid):
    need_admin()
    u = USERS.get(uid) or abort(404)
    with USERS_LOCK:
        u["token"] = secrets.token_urlsafe(18)
        if u["role"] == "admin" and u["id"] == admin_user()["id"]:
            SETTINGS["token"] = u["token"]
            save_settings(SETTINGS)
    users_save()
    return jsonify(token=u["token"])


@app.delete("/api/users/<uid>")
def delete_user(uid):
    need_admin()
    u = USERS.get(uid) or abort(404)
    if u["id"] == me()["id"]:
        return err("Du kannst dein eigenes Profil nicht löschen")
    if u["role"] == "admin" and sum(1 for x in USERS.values() if x["role"] == "admin") <= 1:
        return err("Es muss mindestens einen Admin geben")
    running = []
    with QUEUE_COND:
        for j in list(JOBS.values()):
            if j.owner != uid:
                continue
            if j.status in ("queued", "scheduled"):
                j.status, j.stage = "cancelled", "Abgebrochen"
                if j.id in QUEUE:
                    QUEUE.remove(j.id)
            elif j.status == "running":
                running.append(j)
    for j in running:
        kill_job(j)
    # Laufende Aufträge erst zu Ende kommen lassen (übernehmen fertige Teile noch in die Mediathek) – sonst
    # landen danach Dateien mit gelöschtem Besitzer in der Mediathek bzw. bleiben beim Löschen übrig
    end = time.time() + 15
    while any(j.status == "running" for j in running) and time.time() < end:
        time.sleep(0.2)
    removed = 0
    if request.args.get("files") == "1":
        with LIB_LOCK:
            for e in [e for e in LIB.values() if e.get("owner") == uid]:
                removed += lib_delete(e["id"])
    else:   # Dateien bleiben – sie gehören dann dir
        with LIB_LOCK:
            for e in LIB.values():
                if e.get("owner") == uid:
                    e["owner"] = me()["id"]
        lib_save_soon()
    with JOBS_LOCK:
        for jid in [j.id for j in JOBS.values() if j.owner == uid]:
            JOBS.pop(jid, None)
    with USERS_LOCK:
        USERS.pop(uid, None)
        avatar_drop(u)
    with LOGINS_LOCK:
        login_file(uid).unlink(missing_ok=True)
    users_save()
    save_jobs_soon()
    return jsonify(ok=True, removed_files=removed)


# ---- Aufträge -----------------------------------------------------------------

@app.post("/api/info")
def info():
    body = json_body()
    url = str(body.get("url") or "").strip()
    if not re.match(r"^https?://", url):
        return err("Ungültige URL")
    try:
        check_private_url(url, me())
    except OptionError as e:
        return err(str(e), 403)
    profile = avatar_url(tiktok_full(url))
    try:
        if sid := sound_id(url):
            snd = sound_lookup(sid)
            data = dict(fetch_info(snd["video"], False, user=me()))
            data.update(sound=True, title=data.get("track") or data.get("title"), uploader=snd["artist"] or data.get("uploader"),
                        thumbnail=snd["cover"] or data.get("thumbnail"), webpage_url=url, chapters=[], subtitles=[],
                        auto_subtitles=[], qualities=[])
            return jsonify(data)
        if is_photo_post(url) and (photos := photo_info(url, me())):     # TikTok-Slideshow: yt-dlp gar nicht erst fragen
            return jsonify(photos)
        data = dict(fetch_info(url, bool(body.get("playlist")), user=me()))
        # TikTok-Slideshow hinter einem /video/-Link: yt-dlp findet nur die Musik (keine Bildspur)
        if _tiktok(url) and data.get("type") == "video" and not data.get("qualities")                 and (photos := photo_info(photo_link(data.get("webpage_url") or tiktok_full(url)), me())):
            return jsonify(photos)
        data["profile"] = bool(profile)
        if data.get("type") == "video" and data.get("id"):
            uid, roots = me()["id"], {}
            with LIB_LOCK:
                data["already"] = [lib_public(e, roots) for e in sorted(LIB.values(), key=lambda e: e["added"], reverse=True)
                                   if e.get("vid") == data["id"] and (e.get("extractor") or "") == (data.get("extractor") or "")
                                   and Path(e["path"]).exists() and (e.get("owner") == uid or e.get("shared"))]
        return jsonify(data)
    except OptionError as e:
        if profile:            # Videos des Profils nicht abrufbar (z. B. Instagram) – das Profilbild geht trotzdem
            return jsonify(type="profile", profile=True, title=profile.rstrip("/").split("/")[-2], error=str(e))
        try:
            if photo_site(url) and (photos := photo_info(url, me(), tell=True)):    # kein Video, aber Bilder → als Foto-Beitrag zeigen
                return jsonify(photos)
        except OptionError as e2:
            return err(str(e2), 422)
        return err(str(e), 422)
    except subprocess.TimeoutExpired:
        return err("Zeitüberschreitung beim Abrufen der Infos", 504)


@app.post("/api/jobs")
def create_job():
    opts = json_body()
    try:
        check_quota(me())
        build_args(opts, download_root())  # vorab prüfen, damit Fehler sofort sichtbar sind
        check_private_url(opts["url"], me())
        if opts.get("collection") and opts["collection"] != "favs" and not _coll(opts["collection"]):
            raise OptionError("Diese Sammlung gibt es nicht mehr")
    except OptionError as e:
        return err(str(e))
    return jsonify(enqueue(opts).public()), 201


def enqueue(opts: dict, owner: str = "") -> Job:
    job = Job(opts, owner=owner or me()["id"])
    with QUEUE_COND:
        JOBS[job.id] = job
        QUEUE.append(job.id)
        QUEUE_COND.notify_all()
    save_jobs_soon()
    return job


@app.get("/api/add")
def add_via_get():
    """Für Handy-Kurzbefehle: /api/add?url=…&preset=mp3&token=…"""
    url = (request.args.get("url") or "").strip()
    m = re.search(r"https?://\S+", url)          # geteilter Text enthält oft mehr als nur den Link
    if not m:
        return err("Kein Link gefunden")
    preset = request.args.get("preset", "best")
    opts = {**BASE_OPTIONS, **SERVER_PRESETS.get(preset, SERVER_PRESETS["best"]), "url": m.group(0).rstrip(").,;")}
    if request.args.get("when") == "night":
        opts["when"] = "night"
    if request.args.get("name"):
        opts["name"] = request.args["name"]
    try:
        check_quota(me())
        build_args(opts, download_root())
        check_private_url(opts["url"], me())
    except OptionError as e:
        return err(str(e))
    job = enqueue(opts)
    if "text/html" in (request.headers.get("Accept") or ""):
        return Response(f"""<!doctype html><meta name=viewport content="width=device-width,initial-scale=1">
<body style="-webkit-tap-highlight-color:transparent;font:18px system-ui;background:#121216;color:#eee;display:grid;place-items:center;height:90vh;text-align:center">
<div><div style="font-size:48px">✓</div>Zur Warteschlange hinzugefügt<br><small style="color:#999">{html.escape(preset)}</small>
<p><a style="color:#a48bff" href="/library">Zur Mediathek</a></p></div>""", mimetype="text/html")
    return jsonify(job.public()), 201


@app.get("/api/jobs")
def list_jobs():
    show_all = is_admin() and request.args.get("all") == "1"
    uid = me()["id"]
    with JOBS_LOCK:
        jobs = sorted((j for j in JOBS.values() if show_all or j.owner == uid), key=lambda j: j.created, reverse=True)
        return jsonify([j.public() for j in jobs])


def _get(jid) -> Job:
    job = JOBS.get(jid)
    if not job or not (job.owner == me()["id"] or is_admin()):
        abort(404)
    return job


@app.get("/api/jobs/<jid>")
def get_job(jid):
    return jsonify(_get(jid).public(with_log=True))


@app.post("/api/jobs/<jid>/cancel")
def cancel_job(jid):
    job = _get(jid)
    with QUEUE_COND:
        if job.status in ("queued", "scheduled"):
            job.status, job.stage = "cancelled", "Abgebrochen"
            if jid in QUEUE:
                QUEUE.remove(jid)
    if job.status == "running":
        kill_job(job)
    save_jobs_soon()
    return jsonify(job.public())


@app.post("/api/jobs/<jid>/start")
def start_now(jid):
    job = _get(jid)
    with QUEUE_COND:
        if job.status == "scheduled":
            job.status, job.stage, job.when = "queued", "Wartet", "now"
            job.options["when"] = "now"
            QUEUE_COND.notify_all()
    save_jobs_soon()
    return jsonify(job.public())


@app.post("/api/jobs/<jid>/retry")
def retry_job(jid):
    old = _get(jid)
    if old.status in ("queued", "running", "scheduled"):
        return err("Auftrag läuft noch")
    try:
        check_quota(USERS.get(old.owner) or me())   # sonst ließe sich das Kontingent per „Wiederholen“ umgehen
    except OptionError as e:
        return err(str(e))
    job = Job({**old.options, "title": old.title, "thumbnail": old.thumbnail}, owner=old.owner)
    with QUEUE_COND:
        JOBS.pop(jid, None)
        JOBS[job.id] = job
        QUEUE.append(job.id)
        QUEUE_COND.notify_all()
    save_jobs_soon()
    return jsonify(job.public()), 201


@app.delete("/api/jobs/<jid>")
def delete_job(jid):
    job = _get(jid)
    if job.status in ("queued", "running", "scheduled"):
        return err("Erst abbrechen, dann löschen")
    removed = 0
    if request.args.get("files") == "1":
        root = download_root().resolve()
        for f in job.files:
            e = lib_by_path(f)
            if e:
                removed += lib_delete(e["id"])
                continue
            p = Path(f).resolve()
            if root in p.parents and p.exists():
                p.unlink()
                _remove_empty_dirs(p)
                removed += 1
    with JOBS_LOCK:
        JOBS.pop(jid, None)
    save_jobs_soon()
    return jsonify(ok=True, removed_files=removed)


@app.post("/api/jobs/clear")
def clear_jobs():
    uid = me()["id"]
    with JOBS_LOCK:
        for jid in [j.id for j in JOBS.values() if j.status in ("finished", "error", "cancelled") and j.owner == uid]:
            JOBS.pop(jid)
    save_jobs_soon()
    return jsonify(ok=True)


@app.get("/api/jobs/<jid>/files/<int:idx>")
def get_file(jid, idx):
    job = _get(jid)
    if idx < 0 or idx >= len(job.files):
        abort(404)
    p = Path(job.files[idx]).resolve()
    if download_root().resolve() not in p.parents or not p.exists():
        abort(404)
    uid = me()["id"]
    return stream_download(p, lambda: mark_pc_downloaded(str(p), uid))


# ---- Mediathek -------------------------------------------------------------

def _entry(eid, write=False) -> dict:
    e = LIB.get(eid)
    if not e or not Path(e["path"]).exists():
        abort(404)
    mine = e.get("owner") == me()["id"]
    if write and not (mine or is_admin()):
        abort(Response(json.dumps({"error": "Das gehört jemand anderem"}), 403, mimetype="application/json"))
    if not write and not (mine or e.get("shared") or is_admin()):
        abort(404)
    return e


@app.get("/api/library")
def library_list():
    """scope: mine (Standard) · home (Startseite: eigene + geteilte) · family (geteilte von allen) · all (nur Admin) · favs · coll:<id> (eigene Sammlung)"""
    scope = request.args.get("scope", "mine")
    uid = me()["id"]
    with LIB_LOCK:
        alive = [e for e in LIB.values() if os.path.exists(e["path"])]     # einziger Existenz-Durchlauf
        items = alive
        if scope == "favs" or scope.startswith("coll:"):
            c = _coll(scope[5:]) if scope != "favs" else None
            ids = set(c["items"] if c else me().get("favs") or [])
            items = [e for e in items if e["id"] in ids and _readable(e)]
        elif scope == "family":
            items = [e for e in items if e.get("shared")]
        elif scope == "home":
            items = [e for e in items if e.get("owner") == uid or e.get("shared")]
        elif scope == "all" and is_admin():
            owner = request.args.get("owner")
            items = [e for e in items if not owner or e.get("owner") == owner]
        else:
            items = [e for e in items if e.get("owner") == uid]
        items.sort(key=lambda e: e["added"], reverse=True)
        u, roots = me(), {}
        mine = lib_stats(uid, alive)
        return jsonify(items=[lib_public(e, roots) for e in items], stats=mine, user=user_public(u, private=True),
                       is_admin=is_admin(), usage=mine["size"], quota_gb=u.get("quota_gb", 0),
                       cleanup=u.get("cleanup"), cleanup_log=_my_log(20),
                       pos={i: s for i, s in (u.get("pos") or {}).items() if i in LIB},
                       pos_recent=[i for i in reversed(list(u.get("pos") or {})) if i in LIB], favs=[i for i in u.get("favs") or [] if i in LIB],
                       collections=[{**c, "items": [i for i in c["items"] if i in LIB]} for c in u.get("collections") or []],
                       family_count=sum(1 for e in alive if e.get("shared")))


@app.get("/api/library/<eid>/stream")
def library_stream(eid):
    e = _entry(eid)
    mt = mime_of(e["path"])
    if e["path"].lower().endswith(".mkv"):
        mt = "video/webm"   # Chrome spielt die meisten MKV so ab
    return send_file(e["path"], mimetype=mt, conditional=True, max_age=0)


@app.get("/api/library/<eid>/thumb")
def library_thumb(eid):
    p = thumb_file(_entry(eid))
    if not p:
        abort(404)
    return send_file(p, mimetype="image/jpeg", max_age=86400)


# ---- Vorschau beim Spulen (wie bei YouTube): pro Video ein Raster aus STRIP_N kleinen Bildern, einmal erzeugt
STRIP_N, STRIP_COLS, STRIP_PX = 60, 10, 200
STRIP_LOCK = threading.Lock()          # immer nur ein Video gleichzeitig – ffmpeg liest dafür die ganze Datei
STRIP_BUSY: set[str] = set()


def strip_paths(eid: str) -> tuple[Path, Path]:
    return THUMB_DIR / f"{eid}.strip.jpg", THUMB_DIR / f"{eid}.strip.none"


def strip_make(e: dict) -> Path | None:
    """Raster erzeugen (oder das fertige liefern); geht es nicht: <id>.strip.none, damit es nicht jedes Mal neu versucht wird."""
    out, none = strip_paths(e["id"])
    with STRIP_LOCK:
        if out.exists() or none.exists():
            return out if out.exists() else None
        THUMB_DIR.mkdir(parents=True, exist_ok=True)
        tmp = THUMB_DIR / f"{e['id']}.strip.part.jpg"
        try:
            dur = float(e.get("duration") or 0) or probe(e["path"])["duration"]
            if dur > 0:
                rows = -(-STRIP_N // STRIP_COLS)
                # lange Videos: nur Schlüsselbilder dekodieren – sonst rechnet ffmpeg an einem Film minutenlang
                fast = ["-skip_frame", "nokey"] if dur > 120 else []
                vf = (f"fps={STRIP_N / dur:.6f},scale=w={STRIP_PX}:h={STRIP_PX}:force_original_aspect_ratio=decrease"
                      f":force_divisible_by=2,tile={STRIP_COLS}x{rows}")
                run_tool([ffmpeg_bin("ffmpeg"), "-v", "error", "-nostdin", "-y"] + fast +
                         ["-i", e["path"], "-an", "-sn", "-vf", vf, "-frames:v", "1", "-q:v", "5", str(tmp)], timeout=600)
        except (OSError, subprocess.TimeoutExpired, ValueError, TypeError):
            pass
        if tmp.exists() and tmp.stat().st_size:
            os.replace(tmp, out)
            return out
        tmp.unlink(missing_ok=True)
        none.touch()
        return None


@app.get("/api/library/<eid>/strip")
def library_strip(eid):
    """200 = Raster (JPEG) · 202 = wird gerade erzeugt, gleich nochmal fragen · 404 = gibt es für diese Datei nicht."""
    e = _entry(eid)
    if e.get("kind") != "video":
        abort(404)
    out, none = strip_paths(eid)
    if out.exists():
        return send_file(out, mimetype="image/jpeg", max_age=86400)
    if none.exists() or not os.path.exists(e["path"]):
        abort(404)
    if eid not in STRIP_BUSY:
        STRIP_BUSY.add(eid)

        def work(entry=dict(e)):
            try:
                strip_make(entry)
            finally:
                STRIP_BUSY.discard(eid)
        threading.Thread(target=work, daemon=True).start()
    return jsonify(pending=True), 202


@app.get("/api/library/<eid>/download")
def library_download(eid):
    e = _entry(eid)
    uid = me()["id"]
    return stream_download(Path(e["path"]), lambda: mark_pc_downloaded(e["path"], uid))


@app.post("/api/library/<eid>/pin")
def library_pin(eid):
    e = _entry(eid, write=True)
    body = json_body()
    with LIB_LOCK:
        e["pinned"] = bool(body.get("pinned", not e.get("pinned")))
        if e["pinned"]:
            e["delete_at"] = None
    lib_save_soon()
    return jsonify(lib_public(e))


@app.post("/api/library/<eid>/share")
def library_share(eid):
    e = _entry(eid, write=True)
    body = json_body()
    with LIB_LOCK:
        e["shared"] = bool(body.get("shared", not e.get("shared")))
    lib_save_soon()
    coll_auto(e)
    return jsonify(lib_public(e))


COMPANION_EXT = (".info.json", ".description")


def rename_companions(old: Path, new: Path):
    """Begleitdateien („Titel.de.srt“, „Titel.info.json“, „Titel.description“) mit umbenennen – sonst findet der
    Player die Untertitel nicht mehr und sie liegen verwaist im Ordner."""
    try:
        near = [f for f in old.parent.iterdir() if f.name.startswith(old.stem + ".") and f.is_file()]
    except OSError:
        return
    for f in near:
        rest = f.name[len(old.stem):]                    # z. B. „.de.srt“
        if not (f.suffix.lower() in SUB_EXT or rest.lower() in COMPANION_EXT):
            continue
        try:
            os.replace(f, unique_path(new.parent / (new.stem + rest)))
        except OSError:
            pass


@app.post("/api/library/<eid>/rename")
def library_rename(eid):
    """Titel ändern, auf Wunsch auch den Dateinamen (bleibt im selben Ordner)."""
    e = _entry(eid, write=True)
    body = json_body()
    title = str(body.get("title") or "").strip()[:200]
    if not title:
        return err("Bitte einen Namen eingeben")
    with LIB_LOCK:
        if body.get("file"):
            old = Path(e["path"])
            new = old.with_name(safe_name(title, 120, "Datei") + old.suffix)
            if new != old:
                new = unique_path(new)
                try:
                    os.replace(old, new)
                except OSError:
                    return err("Datei konnte nicht umbenannt werden (wird sie gerade benutzt?)", 409)
                _PATH_INDEX.pop(_pkey(str(old)), None)
                _PATH_INDEX[_pkey(str(new))] = e["id"]
                e["path"], e["name"] = str(new), new.name
                rename_companions(old, new)
        e["title"] = title
    lib_save_soon()
    return jsonify(lib_public(e))


# ---- Player: Kapitel, Untertitel, Weiterschauen auf allen Geräten ----------------
EXTRAS_CACHE: dict[str, tuple] = {}     # Eintrag → ((Pfad, Änderungszeit), Kapitel/Untertitel)
VTT_CACHE: dict[tuple, bytes] = {}
SUB_EXT = (".vtt", ".srt", ".ass")
TEXT_SUBS = ("subrip", "ass", "ssa", "mov_text", "webvtt", "text")     # Bild-Untertitel (PGS/DVD) kann der Browser nicht
POS_MAX = 300


def media_extras(e: dict) -> dict:
    """Kapitel und Untertitel einer Datei: eingebettete (ffprobe) + Untertitel-Dateien daneben („Titel.de.srt“)."""
    p = Path(e["path"])
    try:
        key = (str(p), p.stat().st_mtime)
    except OSError:
        return {"chapters": [], "subs": []}
    hit = EXTRAS_CACHE.get(e["id"])
    if hit and hit[0] == key:
        return hit[1]
    chapters, subs = [], []
    if e.get("kind") in ("video", "audio"):
        try:
            r = subprocess.run([ffmpeg_bin("ffprobe"), "-v", "error", "-show_entries",
                                "chapter=start_time:chapter_tags=title:stream=codec_type,codec_name:stream_tags=language,title",
                                "-of", "json", str(p)], capture_output=True, timeout=60, **NOWIN)
            d = json.loads(r.stdout.decode("utf-8", "replace"))
        except (OSError, subprocess.TimeoutExpired, ValueError):
            d = {}
        for c in d.get("chapters") or []:
            try:
                chapters.append({"title": str((c.get("tags") or {}).get("title") or "")[:200],
                                 "start": round(float(c.get("start_time") or 0), 2)})
            except (TypeError, ValueError):
                pass
        n = 0       # Zähler über alle Untertitel-Spuren – ffmpeg wählt sie mit 0:s:<n>
        for s in d.get("streams") or []:
            if s.get("codec_type") != "subtitle":
                continue
            if s.get("codec_name") in TEXT_SUBS:
                tags = s.get("tags") or {}
                subs.append({"src": n, "lang": str(tags.get("language") or "")[:20], "label": str(tags.get("title") or "")[:60],
                             "v": zlib.crc32(f"{n}|{key[1]}".encode())})
            n += 1
        if e.get("kind") == "video":
            try:
                near = sorted(f for f in p.parent.iterdir() if f.name.startswith(p.stem + ".") and f.suffix.lower() in SUB_EXT)
            except OSError:
                near = []
            for f in near[:20]:
                try:
                    ver = zlib.crc32(f"{f.name}|{f.stat().st_mtime}".encode())
                except OSError:
                    continue
                # „v“ ändert sich, wenn eine Datei dazukommt/ersetzt wird → Browser nimmt nicht die alte Spur aus dem Zwischenspeicher
                subs.append({"src": f.name, "lang": f.name[len(p.stem) + 1:-len(f.suffix)].strip(".")[:20], "label": "", "v": ver})
    x = {"chapters": chapters if len(chapters) > 1 else [], "subs": subs}
    if len(EXTRAS_CACHE) > 500:
        EXTRAS_CACHE.clear()
    EXTRAS_CACHE[e["id"]] = (key, x)
    return x


@app.get("/api/library/<eid>/extras")
def library_extras(eid):
    e = _entry(eid)
    return jsonify(_extras_public(e, media_extras(e)))


def _extras_public(e: dict, x: dict) -> dict:
    return {"chapters": x["chapters"], "subs": [{"lang": s["lang"], "label": s["label"], "v": s["v"]} for s in x["subs"]],
            "online": bool(_sub_source(e))}


@app.get("/api/library/<eid>/subs/<int:idx>")
def library_subs(eid, idx):
    """Untertitel als WebVTT – das einzige Format, das der Browser im Player anzeigt."""
    e = _entry(eid)
    subs = media_extras(e)["subs"]
    if not 0 <= idx < len(subs):
        abort(404)
    p, src = Path(e["path"]), subs[idx]["src"]
    key = (eid, subs[idx]["v"])
    vtt = VTT_CACHE.get(key)
    if vtt is None:
        inp = ["-i", str(p), "-map", f"0:s:{src}"] if isinstance(src, int) else ["-i", str(p.parent / src)]
        try:
            r = subprocess.run([ffmpeg_bin("ffmpeg"), "-v", "error", "-nostdin"] + inp + ["-f", "webvtt", "-"],
                               capture_output=True, timeout=180, **NOWIN)
        except (OSError, subprocess.TimeoutExpired):
            abort(404)
        vtt = r.stdout
        if r.returncode or not vtt.lstrip(b"\xef\xbb\xbf").startswith(b"WEBVTT"):
            abort(404)
        if len(VTT_CACHE) > 20:
            VTT_CACHE.clear()
        VTT_CACHE[key] = vtt
    resp = Response(vtt, mimetype="text/vtt")
    resp.headers["Cache-Control"] = "private, max-age=3600"
    return resp


# Untertitel nachträglich aus dem Internet holen (über den Original-Link) – landen als „Titel.<sprache>.vtt“
# neben dem Video und erscheinen damit wie mitgeladene Untertitel im Player.
ONLINE_SUBS: dict[str, tuple] = {}      # Link → (Zeit, {"manual": […], "auto": […], "orig": Sprache})
ONLINE_SUBS_TTL = 600
SUBS_SEM = threading.BoundedSemaphore(2)    # höchstens zwei yt-dlp-Abfragen gleichzeitig
SUB_LANG_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,30}$")


def _sub_source(e: dict) -> str:
    """Original-Link, über den sich Untertitel abfragen lassen ('' = keiner)."""
    url = str(e.get("url") or "")
    if e.get("kind") != "video" or e.get("album") or not re.match(r"https?://", url) or not _refresh_single(url):
        return ""
    return url


def _sub_langs(d, auto: bool) -> list[dict]:
    out = []
    for k, fmts in (d if isinstance(d, dict) else {}).items():
        if not isinstance(k, str) or not SUB_LANG_RE.match(k) or k == "live_chat":
            continue
        if auto and "-" in k and not k.endswith("-orig"):     # YouTube: Übersetzungs-Varianten („de-en“) weglassen
            continue
        name = next((f.get("name") for f in (fmts if isinstance(fmts, list) else []) if isinstance(f, dict) and f.get("name")), "")
        out.append({"lang": k, "name": str(name)[:60]})
    return out[:250]


def _ytdlp_subs(url: str, owner: dict | None, extra: list[str], tmp: Path) -> subprocess.CompletedProcess:
    cmd = ytdlp_base() + ["--no-warnings", "--ignore-config", "--no-playlist", "-I", "1"] + extra
    if SETTINGS.get("ffmpeg_location"):
        cmd += ["--ffmpeg-location", SETTINGS["ffmpeg_location"]]
    cmd += cookie_args(tmp, url, owner) + list(SETTINGS.get("extra_args") or []) + site_args(url) + ["--", url]
    return run_tool(cmd, timeout=90, env={**os.environ, "PYTHONIOENCODING": "utf-8"})


def _ytdlp_fail(r: subprocess.CompletedProcess) -> str:
    lines = r.stderr.decode("utf-8", "replace").strip().splitlines()
    msg = next((l for l in reversed(lines) if l.startswith("ERROR:")), lines[-1] if lines else "")
    return explain(msg) or msg[:300] or "Untertitel konnten nicht abgefragt werden"


def online_subs(url: str, owner: dict | None) -> tuple[dict | None, str]:
    hit = ONLINE_SUBS.get(url)
    if hit and time.time() - hit[0] < ONLINE_SUBS_TTL:
        return hit[1], ""
    try:
        with tempfile.TemporaryDirectory() as tmp:
            r = _ytdlp_subs(url, owner, ["--skip-download", "--print", "%(.{subtitles,automatic_captions,language})j"], Path(tmp))
    except subprocess.TimeoutExpired:
        return None, "Zeitüberschreitung – bitte später nochmal versuchen"
    except OSError as ex:
        return None, str(ex)
    if r.returncode != 0:
        return None, _ytdlp_fail(r)
    try:
        meta = json.loads(r.stdout.decode("utf-8", "replace").strip().splitlines()[-1])
    except (ValueError, IndexError):
        meta = None
    if not isinstance(meta, dict):
        return None, "Untertitel konnten nicht abgefragt werden"
    res = {"manual": _sub_langs(meta.get("subtitles"), False), "auto": _sub_langs(meta.get("automatic_captions"), True),
           "orig": str(meta.get("language") or "")[:20]}
    if len(ONLINE_SUBS) > 200:
        ONLINE_SUBS.clear()
    ONLINE_SUBS[url] = (time.time(), res)
    return res, ""


def _forget_extras(eid: str):
    EXTRAS_CACHE.pop(eid, None)
    for k in [k for k in VTT_CACHE if k[0] == eid]:
        VTT_CACHE.pop(k, None)


@app.get("/api/library/<eid>/subs/online")
def library_subs_online(eid):
    """Welche Untertitel gibt es beim Original? (vom Ersteller + automatisch erstellte)"""
    e = _entry(eid)
    url = _sub_source(e)
    if not url:
        return err("Für dieses Video gibt es keinen Original-Link")
    if not SUBS_SEM.acquire(timeout=30):
        return err("Gerade werden schon Untertitel geladen – bitte kurz warten", 429)
    try:
        res, msg = online_subs(url, USERS.get(e.get("owner") or ""))
    finally:
        SUBS_SEM.release()
    return jsonify(res) if res is not None else err(msg, 502)


@app.post("/api/library/<eid>/subs/online")
def library_subs_fetch(eid):
    """{lang, auto}: diese Sprache vom Original laden und neben dem Video speichern. Wer das Video sehen darf, darf auch
    Untertitel dazuholen – das Video selbst bleibt unverändert."""
    e = _entry(eid)
    url = _sub_source(e)
    if not url:
        return err("Für dieses Video gibt es keinen Original-Link")
    body = json_body()
    lang, auto = str(body.get("lang") or ""), body.get("auto") is True
    if not SUB_LANG_RE.match(lang) or lang == "live_chat":
        return err("Ungültige Sprache")
    if not SUBS_SEM.acquire(timeout=30):
        return err("Gerade werden schon Untertitel geladen – bitte kurz warten", 429)
    try:
        owner = USERS.get(e.get("owner") or "")
        res, msg = online_subs(url, owner)
        if res is None:
            return err(msg, 502)
        if not any(x["lang"] == lang for x in res["auto" if auto else "manual"]):
            return err("Diese Sprache gibt es dort nicht")
        p = Path(e["path"])
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            try:
                r = _ytdlp_subs(url, owner, ["--skip-download", "--write-auto-subs" if auto else "--write-subs",
                                             "--sub-langs", lang, "--sub-format", "vtt/srt/best", "--convert-subs", "vtt",
                                             "-P", str(tmp), "-o", "sub.%(ext)s"], tmp)
            except subprocess.TimeoutExpired:
                return err("Zeitüberschreitung – bitte später nochmal versuchen", 502)
            except OSError as ex:
                return err(str(ex), 502)
            got = [f for f in tmp.glob("sub.*") if f.suffix.lower() in SUB_EXT and f.stat().st_size > 0]
            if not got:
                return err(_ytdlp_fail(r) if r.returncode else "Keine Untertitel bekommen", 502)
            # automatische bekommen „.auto“ – sonst überschreiben sie die vom Ersteller in derselben Sprache
            dest = p.parent / f"{p.stem}.{lang}{'.auto' if auto else ''}{got[0].suffix.lower()}"
            try:
                shutil.move(str(got[0]), dest)
            except OSError as ex:
                return err(str(ex), 500)
    finally:
        SUBS_SEM.release()
    _forget_extras(e["id"])
    x = media_extras(e)
    return jsonify({**_extras_public(e, x), "added": next((i for i, s in enumerate(x["subs"]) if s["src"] == dest.name), -1)})


@app.post("/api/library/pos")
def library_pos():
    """{id, pos}: Abspielposition in Sekunden merken (pro Person, für alle Geräte); 0 = vergessen."""
    body = json_body()
    eid, sec = body.get("id"), body.get("pos")
    if not isinstance(eid, str) or isinstance(sec, bool) or not isinstance(sec, (int, float)) or not 0 <= sec < 1e6:
        return err("Ungültige Position")
    with LIB_LOCK:
        e = LIB.get(eid)
        if not e or not _readable(e):
            abort(404)
    with USERS_LOCK:
        u = me()
        pos = {k: v for k, v in (u.get("pos") or {}).items() if k != eid}
        if sec >= 1:
            pos[eid] = int(sec)                 # zuletzt Gesehenes steht hinten
        for k in list(pos)[:max(0, len(pos) - POS_MAX)]:
            del pos[k]
        u["pos"] = pos
    users_save()
    return jsonify(ok=True)


# ---- Favoriten & Sammlungen: pro Person (users.json), auch für geteilte Einträge anderer
def _readable(e: dict) -> bool:
    return e.get("owner") == me()["id"] or bool(e.get("shared")) or is_admin()


def _coll(cid: str) -> dict | None:
    return next((c for c in me().get("collections") or [] if c["id"] == cid), None)


def _readable_ids(ids) -> list[str]:
    if not isinstance(ids, list):
        return []
    with LIB_LOCK:
        return [i for i in dict.fromkeys(x for x in ids if isinstance(x, str)) if i in LIB and _readable(LIB[i])]


@app.post("/api/library/favs")
def library_favs():
    """{add: [ids], remove: [ids]}"""
    body = json_body()
    add = _readable_ids(body.get("add") or [])
    with USERS_LOCK:
        u = me()
        rm = {x for x in body.get("remove") or [] if isinstance(x, str)}
        favs = [i for i in u.get("favs") or [] if i not in rm]
        favs += [i for i in add if i not in favs]
        u["favs"] = favs
    users_save()
    return jsonify(favs=favs)


@app.get("/api/collections")
def collection_list():
    """Nur Namen und Anzahl (für das Fenster der Erweiterung); die Einträge selbst stehen in /api/library."""
    with USERS_LOCK:
        u = me()
        cols, favs = [(c["id"], c["name"], list(c["items"])) for c in u.get("collections") or []], list(u.get("favs") or [])
    count = lambda ids: sum(1 for i in ids if i in LIB)
    return jsonify(favs=count(favs), collections=[{"id": i, "name": n, "count": count(x)} for i, n, x in cols])


@app.post("/api/collections")
def collection_new():
    body = json_body()
    name = str(body.get("name") or "").strip()[:60]
    if not name:
        return err("Bitte einen Namen eingeben")
    words = coll_words(body.get("words"))
    with USERS_LOCK:
        cols = me().setdefault("collections", [])
        if len(cols) >= 100:
            return err("Zu viele Sammlungen")
        c = {"id": uuid.uuid4().hex[:8], "name": name, "items": []}
        if words:
            c.update(words=words, skip=[])
            coll_fill(me(), c)
        cols.append(c)
    users_save()
    return jsonify(c), 201


@app.post("/api/collections/<cid>")
def collection_update(cid):
    """{name?, add?: [ids], remove?: [ids], words?: "a, b" | [..] (leer = Automatik aus)}"""
    body = json_body()
    add = _readable_ids(body.get("add") or [])
    out = {}
    with USERS_LOCK:
        c = _coll(cid)
        if not c:
            abort(404)
        if str(body.get("name") or "").strip():
            c["name"] = str(body["name"]).strip()[:60]
        rm = {x for x in body.get("remove") or [] if isinstance(x, str)}
        removed = [i for i in c["items"] if i in rm]       # nur was wirklich drin war – sonst wächst users.json beliebig
        c["items"] = [i for i in c["items"] if i not in rm]
        c["items"] += [i for i in add if i not in c["items"]]
        if c.get("words"):          # von Hand rausgenommen → bleibt draußen; von Hand rein → nicht mehr gesperrt
            old = [i for i in c.get("skip") or [] if i not in add and i in LIB]
            c["skip"] = (old + [i for i in removed if i not in old])[-SKIP_MAX:]
        if "words" in body:
            words = coll_words(body["words"])
            if words:
                c["words"] = words
                c.setdefault("skip", [])
                out["added"] = coll_fill(me(), c)
            else:
                c.pop("words", None); c.pop("skip", None)
        out.update(c)
    users_save()
    return jsonify(out)


@app.delete("/api/collections/<cid>")
def collection_delete(cid):
    """Nur die Sammlung – die Dateien bleiben."""
    with USERS_LOCK:
        u = me()
        u["collections"] = [c for c in u.get("collections") or [] if c["id"] != cid]
    users_save()
    return jsonify(ok=True)


# ---- Auto-Sammlungen: Sammlung mit Stichwörtern füllt sich selbst (Titel, Kanal, Hashtags, Beschreibung, Ordner)
WORDS_MAX, WORD_LEN, SKIP_MAX = 20, 40, 5000
# Sperr-Reihenfolge: USERS_LOCK vor LIB_LOCK (coll_fill), nie umgekehrt – coll_auto() erst nach dem LIB_LOCK-Block aufrufen


def coll_words(raw) -> list[str]:
    if isinstance(raw, str):
        raw = re.split(r"[,\n]", raw)
    if not isinstance(raw, list):
        return []
    out = []
    for w in raw:
        w = " ".join(str(w).split()).lstrip("#").lower()[:WORD_LEN]
        if len(w) >= 2 and w not in out:
            out.append(w)
    return out[:WORDS_MAX]


def coll_match(e: dict, words: list[str], roots: dict | None = None) -> bool:
    folder = lib_public(e, roots)["folder"] if e.get("path") else ""
    text = " ".join([str(e.get("title") or ""), str(e.get("uploader") or ""), " ".join(e.get("tags") or []),
                     str(e.get("desc") or ""), folder]).lower()
    return any(re.search(r"(?<!\w)" + re.escape(w), text) for w in words)   # nur am Wortanfang: „gta“ ≠ „agta“


def coll_eligible(e: dict, u: dict) -> bool:
    """Auch beim Admin nur Eigenes + Geteiltes – sonst landen private Videos der Kinder in seiner Sammlung."""
    return e.get("owner") == u["id"] or bool(e.get("shared"))


def coll_fill(u: dict, c: dict) -> int:
    """Ganze Mediathek der Person durchgehen; Aufrufer hält USERS_LOCK."""
    skip, have, n, roots = set(c.get("skip") or []), set(c["items"]), 0, {}
    with LIB_LOCK:
        for e in LIB.values():
            if e["id"] not in have and e["id"] not in skip and coll_eligible(e, u) and coll_match(e, c["words"], roots):
                c["items"].append(e["id"]); n += 1
    return n


def coll_auto(e: dict) -> None:
    """Neuer/geänderter Eintrag → in alle passenden Stichwort-Sammlungen aller Personen."""
    changed = False
    with USERS_LOCK:
        for u in USERS.values():
            if not coll_eligible(e, u):
                continue
            for c in u.get("collections") or []:
                if c.get("words") and e["id"] not in c["items"] and e["id"] not in (c.get("skip") or []) \
                        and coll_match(e, c["words"]):
                    c["items"].append(e["id"]); changed = True
    if changed:
        users_save()


def coll_put(e: dict, cid) -> None:
    """Beim Herunterladen gewählte Sammlung („favs“ = Favoriten) der Person, der die Datei gehört. Inzwischen gelöscht → nichts tun."""
    if not cid:
        return
    with USERS_LOCK:
        u = USERS.get(e.get("owner")) or {}
        if cid == "favs":
            items = u.setdefault("favs", []) if u else None
        else:
            c = next((c for c in u.get("collections") or [] if c["id"] == cid), None)
            items = c["items"] if c else None
            if c and e["id"] in (c.get("skip") or []):       # von Hand gewählt → nicht mehr gesperrt
                c["skip"] = [i for i in c["skip"] if i != e["id"]]
        if items is None or e["id"] in items:
            return
        items.append(e["id"])
    users_save()


# Alte Einträge: Hashtags einmal nachladen (yt-dlp ohne Download, langsam nacheinander – sonst sperrt YouTube)
REFRESH = {"running": False, "done": 0, "total": 0, "failed": 0, "stop": False, "error": ""}
REFRESH_WAIT = 2.5
REFRESH_MAX_FAILS = 3          # so viele vorübergehende Fehler am Stück → Lauf beenden (Netz weg, yt-dlp kaputt …)
REFRESH_GONE = ("gone", "novideo", "geo", "login")      # endgültig: gelöscht, privat, gesperrt → nie wieder fragen


def _refresh_single(url: str) -> bool:
    """Nur Einzelvideos: Sound-, Profil- und Listen-Links würde yt-dlp Video für Video durchgehen."""
    from urllib.parse import urlparse
    return not (avatar_url(url) or (_tiktok(url) and "/music/" in urlparse(url).path))


def _refresh_todo() -> dict[str, list[dict]]:
    """Link → Einträge (Video + MP3 vom selben Link = ein Aufruf). Ohne Link, Foto-Album, Bild: nichts abzufragen."""
    out: dict[str, list[dict]] = {}
    with LIB_LOCK:
        for e in LIB.values():
            url = str(e.get("url") or "")
            if "meta_ok" not in e and not e.get("album") and e.get("kind") not in ("image", "gif")                     and re.match(r"https?://", url) and _refresh_single(url):
                out.setdefault(url, []).append(e)
    # verschiedene Videos unter einem Link (z. B. Playlist-Link alter Einträge) → Infos wären für alle falsch
    return {u: es for u, es in out.items() if len({e.get("vid") for e in es if e.get("vid")}) <= 1}


def refresh_meta_url(url: str, owner: dict | None) -> tuple[dict | None, str]:
    """(Infos, Fehlertext) – Infos None bei Fehler."""
    cmd = ytdlp_base() + ["--skip-download", "--no-warnings", "--ignore-config", "--no-playlist", "-I", "1",
                          "--print", "%(.{tags,categories,description})j"]
    try:
        with tempfile.TemporaryDirectory() as tmp:
            cmd += cookie_args(Path(tmp), url, owner) + list(SETTINGS.get("extra_args") or []) + site_args(url) + ["--", url]
            r = run_tool(cmd, timeout=60, env={**os.environ, "PYTHONIOENCODING": "utf-8"})
    except subprocess.TimeoutExpired:
        return None, "timed out"
    except OSError as e:
        return None, str(e)
    if r.returncode != 0:
        lines = r.stderr.decode("utf-8", "replace").strip().splitlines()
        return None, next((l for l in reversed(lines) if l.startswith("ERROR:")), lines[-1] if lines else "unknown")
    try:
        meta = json.loads(r.stdout.decode("utf-8", "replace").strip().splitlines()[-1])
    except (ValueError, IndexError):
        return None, "no json"
    return (meta, "") if isinstance(meta, dict) else (None, "no json")


def refresh_meta_all() -> None:
    REFRESH.update(running=True, done=0, failed=0, total=0, stop=False, error="")
    try:
        todo = _refresh_todo()
        REFRESH["total"] = len(todo)
        fails = 0
        for i, (url, entries) in enumerate(todo.items()):
            if REFRESH["stop"]:
                break
            if i:
                time.sleep(REFRESH_WAIT)
            meta, msg = refresh_meta_url(url, USERS.get(entries[0].get("owner") or ""))
            if meta is None:
                REFRESH["failed"] += 1
                kind = error_kind(msg)
                if kind == "rate" or re.search(r"not a bot|confirm you.?re not", msg, re.I):
                    REFRESH["error"] = explain(msg)       # YouTube/TikTok bremst → aufhören, später erneut
                    break
                if kind in REFRESH_GONE:
                    with LIB_LOCK:
                        for e in entries:
                            e["meta_ok"] = -1
                    lib_save_soon()
                else:                                  # vorübergehend: beim nächsten Lauf nochmal
                    fails += 1
                    if fails >= REFRESH_MAX_FAILS:
                        REFRESH["error"] = explain(msg)
                        break
                REFRESH["done"] += 1
                continue
            fails = 0
            with LIB_LOCK:
                for e in entries:
                    e.update(tags=meta_tags(meta) or e.get("tags") or [], meta_ok=1,
                             desc=str(meta.get("description") or "")[:DESC_MAX] or e.get("desc") or "")
            for e in entries:
                coll_auto(e)
            REFRESH["done"] += 1
            lib_save_soon()
    finally:
        REFRESH["running"] = False


@app.get("/api/library/refresh-meta")
def refresh_meta_state():
    need_admin()
    return jsonify(**{k: v for k, v in REFRESH.items() if k != "stop"}, todo=sum(map(len, _refresh_todo().values())))


@app.post("/api/library/refresh-meta")
def refresh_meta_start():
    need_admin()
    if REFRESH["running"]:
        return err("Läuft schon", 409)
    REFRESH["running"] = True           # sofort, damit ein Doppelklick nicht zwei Läufe startet
    threading.Thread(target=refresh_meta_all, daemon=True).start()
    return jsonify(ok=True)


@app.delete("/api/library/refresh-meta")
def refresh_meta_stop():
    need_admin()
    REFRESH["stop"] = True
    return jsonify(ok=True)


@app.post("/api/library/<eid>/edit")
def library_edit(eid):
    """Nachträglich bearbeiten: läuft als Auftrag, das Ergebnis kommt als neue Datei in die Mediathek."""
    e = _entry(eid, write=True)
    body = json_body()
    owner = USERS.get(e.get("owner") or "") or me()
    try:
        check_quota(owner)
        ed = edit_check(e.get("kind", ""), body)
    except OptionError as ex:
        return err(str(ex))
    ed["eid"] = eid
    job = enqueue({"url": e.get("url") or "", "title": f"{e.get('title') or e['name']} ({edit_label(ed)})",
                   "thumbnail": e.get("thumbnail") or "", "edit": ed}, owner=owner["id"])
    return jsonify(job.public()), 201


@app.delete("/api/library/<eid>")
def library_delete(eid):
    _entry(eid, write=True)
    if not lib_delete(eid):
        return err("Datei konnte nicht gelöscht werden (wird sie gerade benutzt?)", 409)
    return jsonify(ok=True)


@app.post("/api/cleanup/run")
def cleanup_run():
    uid = me()["id"]
    removed = janitor_once(only_user=None if is_admin() and request.args.get("all") == "1" else uid)
    return jsonify(removed=removed, library=lib_stats(uid), cleanup_log=_my_log(8))


@app.post("/api/settings")
def update_settings():
    body = json_body()
    u = me()
    # Eigene Aufräum-Regeln darf jede Person selbst einstellen
    if isinstance(body.get("cleanup"), dict):
        c = dict(u.get("cleanup") or DEFAULT_USER_CLEANUP)
        b = body["cleanup"]
        if "after_pc_download" in b:
            c["after_pc_download"] = bool(b["after_pc_download"])
        for k, hi in (("max_age_days", 3650), ("max_size_gb", 100000)):
            if k in b:
                try:
                    c[k] = max(0, min(float(b[k] or 0), hi))
                except (TypeError, ValueError):
                    return err(f"Ungültiger Wert für {k}")
                if c[k] == int(c[k]):
                    c[k] = int(c[k])
        with USERS_LOCK:
            u["cleanup"] = c
        users_save()
    server_keys = {"max_parallel", "download_dir", "night", "cookies_all_profiles", "rate_limit_mb", "min_free_gb"} & set(body)
    if server_keys:
        need_admin()
        if "download_dir" in body and body["download_dir"] and not isinstance(body["download_dir"], str):
            return err("Ungültiger Wert für download_dir")
        if "night" in body and not isinstance(body["night"], dict):
            return err("Ungültiger Wert für night")
        with SETTINGS_LOCK:
            if "max_parallel" in body:
                try:
                    SETTINGS["max_parallel"] = max(1, min(int(body["max_parallel"]), 8))
                except (TypeError, ValueError):
                    return err("Ungültiger Wert für max_parallel")
            if "download_dir" in body and body["download_dir"]:
                p = Path(body["download_dir"]).expanduser()
                try:
                    p.mkdir(parents=True, exist_ok=True)
                except OSError as e:
                    return err(f"Ordner nicht nutzbar: {e}")
                SETTINGS["download_dir"] = str(p)
            if isinstance(body.get("night"), dict):
                n = dict(SETTINGS.get("night") or {})
                for k in ("start", "end"):
                    v = str(body["night"].get(k, n.get(k, ""))).strip()
                    if not re.match(r"^([01]?\d|2[0-3]):[0-5]\d$", v):
                        return err("Uhrzeit bitte als HH:MM angeben")
                    n[k] = v
                if n["start"] == n["end"]:           # leeres Fenster: „nachts“-Aufträge liefen nie
                    return err("Start und Ende des Nachtfensters dürfen nicht gleich sein")
                SETTINGS["night"] = n
            for k, hi in (("rate_limit_mb", 1000), ("min_free_gb", 100000)):
                if k in body:
                    try:
                        v = max(0.0, min(float(body[k] or 0), hi))
                    except (TypeError, ValueError):
                        return err(f"Ungültiger Wert für {k}")
                    SETTINGS[k] = int(v) if v == int(v) else v
            if "cookies_all_profiles" in body:
                SETTINGS["cookies_all_profiles"] = bool(body["cookies_all_profiles"])
                INFO_CACHE.clear()
            save_settings(SETTINGS)
        _tool_cache.clear()
    JANITOR_WAKE.set()
    with QUEUE_COND:
        QUEUE_COND.notify_all()
    return ping()


_update_lock = threading.Lock()


def _update_tools() -> subprocess.CompletedProcess:
    if SETTINGS.get("ytdlp_command") or FROZEN:
        cmd = ytdlp_base() + ["-U"]
    else:
        cmd = [sys.executable, "-m", "pip", "install", "-U", "yt-dlp[default]", "gallery-dl"]
    r = run_tool(cmd, timeout=300)
    if FROZEN and (TOOLS_DIR / "gallery-dl.exe").exists():   # Foto-Beiträge
        run_tool(gallerydl_base() + ["-U"], timeout=300)
    return r


_auto_update_at = 0.0


def ytdlp_autoupdate() -> bool:
    """Von einem Auftrag aus, dessen Fehler nach „Seite hat sich geändert“ aussieht: yt-dlp aktualisieren –
    höchstens alle 12 Stunden. True, wenn danach eine andere Version da ist."""
    global _auto_update_at
    if SETTINGS.get("auto_update_ytdlp", True) is False or time.time() - _auto_update_at < 12 * 3600:
        return False
    if not _update_lock.acquire(blocking=False):
        return False
    try:
        _auto_update_at = time.time()
        before = ytdlp_version(wait=True)
        try:
            _update_tools()
        except (OSError, subprocess.TimeoutExpired):
            return False
        return ytdlp_version(wait=True) != before
    finally:
        _update_lock.release()


@app.post("/api/update")
def update_ytdlp():
    need_admin()
    if not _update_lock.acquire(blocking=False):
        return err("Update läuft bereits")
    try:
        try:
            r = _update_tools()
        except subprocess.TimeoutExpired:
            return err("Update hat zu lange gedauert", 504)
        except OSError as e:
            return err(f"Update fehlgeschlagen: {e}", 502)
        out = (r.stdout + r.stderr).decode("utf-8", "replace").strip().splitlines()[-6:]
        return jsonify(ok=r.returncode == 0, ytdlp=ytdlp_version(wait=True), output="\n".join(out))
    finally:
        _update_lock.release()


COOKIES_FILE = DATA_DIR / "cookies.txt"


def cookie_sites() -> list[str]:
    try:
        text = Path(SETTINGS.get("cookies_file") or "").read_text(encoding="utf-8", errors="replace")
    except OSError:
        return []
    sites = {l.split("\t")[0].removeprefix("#HttpOnly_").lstrip(".").removeprefix("www.")
             for l in text.splitlines() if l.count("\t") == 6}
    return sorted(sites)


@app.get("/api/cookies")
def get_cookies():
    need_admin()
    return jsonify(sites=cookie_sites())


@app.post("/api/cookies")
def upload_cookies():
    need_admin()
    text = str((json_body()).get("text") or "")
    if len(text) > 2_000_000:
        return err("Datei zu groß")
    old = ""
    try:
        old = Path(SETTINGS.get("cookies_file") or "").read_text(encoding="utf-8", errors="replace")
    except OSError:
        pass
    try:
        data = merge_cookies(old, text)
    except OptionError as e:
        return err(str(e))
    with SETTINGS_LOCK:
        COOKIES_FILE.write_text(data, encoding="utf-8")
        SETTINGS["cookies_file"] = str(COOKIES_FILE)
        save_settings(SETTINGS)
    return jsonify(sites=cookie_sites())


@app.delete("/api/cookies")
def delete_cookies():
    need_admin()
    with SETTINGS_LOCK:
        COOKIES_FILE.unlink(missing_ok=True)
        SETTINGS["cookies_file"] = ""
        save_settings(SETTINGS)
    return jsonify(sites=[])



# Eigene Anmeldungen (Erweiterung → Profil → Anmeldungen). Der Inhalt geht nie wieder hinaus, nur die Namen der Seiten.
@app.get("/api/logins")
def get_logins():
    return jsonify(sites=login_sites(me()))


@app.post("/api/logins/<site>")
def set_login(site):
    b = json_body()
    if site not in LOGIN_SITES or not isinstance(b.get("cookies"), list):
        return err("Diese Seite kennt Kinbox nicht")
    if b.get("user") and b["user"] != me()["id"]:       # in der Erweiterung wurde das Profil gewechselt: nie beim Falschen ablegen
        return err("Diese Anmeldung gehört zu einem anderen Profil", 409)
    try:
        login_save(me(), site, b["cookies"])
    except OptionError as e:
        return err(str(e))
    return jsonify(sites=login_sites(me()))


@app.delete("/api/logins/<site>")
def drop_login(site):
    if site not in LOGIN_SITES:
        return err("Diese Seite kennt Kinbox nicht")
    login_save(me(), site, None)
    return jsonify(sites=login_sites(me()))


# ---- Kinbox selbst aktualisieren ---------------------------------------------

REPO = "B4turnatur/Kinbox"


def _https(url: str, timeout: int = 60):
    import ssl
    import urllib.request
    try:  # eigene Zertifikatsliste (siehe ensure_tools)
        import certifi
        ctx = ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        ctx = None
    req = urllib.request.Request(url, headers={"User-Agent": f"Kinbox/{APP_VERSION}"})
    return urllib.request.urlopen(req, context=ctx, timeout=timeout)


def _vtuple(v: str) -> tuple:
    return tuple(int(x) for x in re.findall(r"\d+", v)[:3])


def _latest_release() -> dict:
    with _https(f"https://api.github.com/repos/{REPO}/releases/latest", 15) as r:
        return json.load(r)


@app.get("/api/app-update")
def app_update_check():
    need_admin()
    try:
        latest = _latest_release()["tag_name"].lstrip("v")
    except Exception as e:
        return err(f"GitHub nicht erreichbar: {e}", 502)
    return jsonify(current=APP_VERSION, latest=latest, available=_vtuple(latest) > _vtuple(APP_VERSION))


# ---- Browser-Erweiterung aktuell halten ----
# Chrome erlaubt auf privaten PCs keine automatische Installation. Die Erweiterung wird deshalb einmal von Hand aus einem festen
# Ordner geladen; Kinbox hält diesen Ordner aktuell, und sie startet sich selbst neu, sobald dort eine neuere Version liegt
# (selfUpdate() in extension/background.js).

def ext_dir() -> Path | None:
    """Ordner, aus dem der Browser die Erweiterung lädt. exe: „Erweiterung“ neben Kinbox.exe, Quelltext: extension/ daneben."""
    if FROZEN:
        return BASE_DIR / "Erweiterung"
    d = BASE_DIR.parent / "extension"
    return d if (d / "manifest.json").is_file() else None


def ext_write(files: dict[Path, bytes]) -> bool:
    """Geänderte Dateien ersetzen, manifest.json zuletzt – erst dann sieht die Erweiterung die neue Version, nie eine halbe."""
    changed = False
    for dest, data in sorted(files.items(), key=lambda x: x[0].name == "manifest.json"):
        if dest.is_file() and dest.read_bytes() == data:
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        tmp = dest.with_name(dest.name + ".neu")
        tmp.write_bytes(data)
        os.replace(tmp, dest)
        changed = True
    return changed


def ext_sync(src: Path | None = None) -> bool:
    """Kinbox.exe: mitgelieferte Erweiterung in ihren Ordner legen. Dazu die Adresse dieses Servers, damit niemand sie eintippen muss."""
    src, dst = src or Path(getattr(sys, "_MEIPASS", BASE_DIR)) / "extension", ext_dir()
    if not dst or not (src / "manifest.json").is_file():
        return False
    files = {dst / f.relative_to(src): f.read_bytes() for f in src.rglob("*") if f.is_file()}
    files[dst / "kinbox-server.json"] = json.dumps({"server": f"http://127.0.0.1:{int(SETTINGS['port'])}"}).encode()
    try:
        return ext_write(files)
    except OSError as e:                  # Datei gerade gesperrt: beim nächsten Start klappt es
        print(f"[!] Erweiterung nicht aktualisiert: {e}")
        return False


def _this_pc() -> bool:
    """Kommt die Anfrage vom selben PC, auf dem Kinbox läuft?"""
    return not DOCKER and (request.remote_addr or "") in ("127.0.0.1", "::1", lan_ip())


@app.get("/api/extension")
def extension_info():
    """Wie kommt die Erweiterung in den Browser? folder nur auf diesem PC (und nur für Admins: verrät einen Pfad)."""
    here = _this_pc() and is_admin() and (d := ext_dir())
    return jsonify(version=EXT_VERSION, folder=str(d) if here else "", can_open=bool(here and IS_WINDOWS),
                   zip=f"https://github.com/{REPO}/releases/download/v{APP_VERSION}/Kinbox-Extension.zip")


@app.post("/api/extension/open")
def extension_open():
    """Ordner der Erweiterung im Explorer zeigen – nur, wenn man vor diesem PC sitzt."""
    need_admin()
    d = ext_dir()
    if not _this_pc() or not IS_WINDOWS or not d or not d.is_dir():
        return err("Das geht nur auf dem PC, auf dem Kinbox läuft")
    os.startfile(d)                       # fester Ordner, keine Eingabe von außen
    return jsonify(ok=True)


def _fetch_update(rel: dict) -> None:
    """Neue Version einspielen: exe → umbenennen + austauschen, sonst server.py + static/ überschreiben."""
    if FROZEN:
        url = next(a["browser_download_url"] for a in rel["assets"] if a["name"] == "Kinbox.exe")
        tmp = BASE_DIR / "Kinbox.new.exe.part"
        with _https(url, 120) as r, open(tmp, "wb") as fh:
            shutil.copyfileobj(r, fh)
        if tmp.stat().st_size < 1_000_000:
            raise RuntimeError("Download unvollständig")
        exe, old = Path(sys.executable), BASE_DIR / "Kinbox.old.exe"
        old.unlink(missing_ok=True)
        os.replace(exe, old)  # laufende exe darf umbenannt (nur nicht gelöscht) werden
        try:
            os.replace(tmp, exe)
        except OSError:
            os.replace(old, exe)
            raise
        return
    import io
    import zipfile
    with _https(f"https://github.com/{REPO}/archive/refs/tags/{rel['tag_name']}.zip", 120) as r:
        z = zipfile.ZipFile(io.BytesIO(r.read()))
    files, ext_files = {}, {}
    for m in z.namelist():
        path = m.split("/", 1)[-1]  # Archiv-Ordner „Kinbox-3.x.y/“ abschneiden
        if path.startswith("extension/") and not m.endswith("/") and not DOCKER and (ext := ext_dir()):
            dest = (ext / path[len("extension/"):]).resolve()
            if ext.resolve() in dest.parents:
                ext_files[dest] = z.read(m)
            continue
        if m.endswith("/") or not (path == "server/server.py" or path.startswith("server/static/")):
            continue
        dest = (BASE_DIR / path[len("server/"):]).resolve()
        if BASE_DIR.resolve() not in dest.parents:
            continue
        files[dest] = z.read(m)
    if not any(p.name == "server.py" for p in files):
        raise RuntimeError("server.py fehlt im Archiv")
    for dest, data in files.items():  # erst alles laden, dann schreiben – kein halbes Update bei Netzfehler
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
    ext_write(ext_files)


def _restart() -> None:
    time.sleep(1)  # Antwort an den Browser noch rausschicken
    flush_all()    # os._exit überspringt atexit – entprellte Speichervorgänge jetzt schreiben
    if DOCKER:  # Container startet per „restart: unless-stopped“ neu, neue server.py bleibt im Container
        os._exit(0)
    env = {**os.environ, "PYINSTALLER_RESET_ENVIRONMENT": "1", "KB_UPDATED": "1"}
    if FROZEN:  # neue exe liegt schon an Ort und Stelle (siehe _fetch_update)
        subprocess.Popen([sys.executable], cwd=BASE_DIR, env=env, creationflags=0x00000008 | 0x00000200)
    else:
        cmd = [sys.executable, str(Path(__file__).resolve())] + sys.argv[1:]
        if IS_WINDOWS:  # pythonw → wieder unsichtbar, python (start.bat) → neues Konsolenfenster
            hidden = Path(sys.executable).stem.lower() == "pythonw"
            kw = {"creationflags": (0x00000008 if hidden else 0x00000010) | 0x00000200}
        else:
            kw = {"start_new_session": True}  # ponytail: unter systemd lieber Restart=always nutzen
        subprocess.Popen(cmd, cwd=BASE_DIR, env=env, **kw)
    os._exit(0)


@app.post("/api/app-update")
def app_update_run():
    need_admin()
    if _running_count():
        return err("Erst laufende Downloads abwarten, dann aktualisieren")
    if not _update_lock.acquire(blocking=False):
        return err("Update läuft bereits")
    try:
        rel = _latest_release()
        if _vtuple(rel["tag_name"]) <= _vtuple(APP_VERSION):
            raise RuntimeError("Kinbox ist schon aktuell")
        _fetch_update(rel)
    except Exception as e:
        _update_lock.release()
        return err(f"Update fehlgeschlagen: {e}", 502)
    save_jobs_soon()
    threading.Thread(target=_restart, daemon=True).start()  # Sperre bleibt bis zum Beenden gesetzt
    return jsonify(ok=True, version=rel["tag_name"].lstrip("v"))


# ---- Android-App aktualisieren: die App fragt hier nach und lädt die APK von hier ----
# Immer die Version, die zu diesem Server gehört (nicht „neueste“) – so passen App und Server zusammen.
# Echtheit prüft Android selbst: Ein Update muss mit demselben Schlüssel signiert sein wie die installierte App.

APK_URL = f"https://github.com/{REPO}/releases/download/v{APP_VERSION}/Kinbox.apk"
_apk_lock = threading.Lock()
_apk_seen = {"ok": False, "at": 0.0}      # gibt es die APK auf GitHub? Nein/kein Netz: nach 10 min neu fragen


def _apk_file() -> Path:
    return DATA_DIR / "apk" / f"Kinbox-{APP_VERSION}.apk"


def _apk_available() -> bool:
    if _apk_file().is_file():
        return True
    with _apk_lock:
        if not _apk_seen["ok"] and time.time() - _apk_seen["at"] > 600:
            try:
                with _https(APK_URL, 10):
                    _apk_seen["ok"] = True
            except OSError:      # auch HTTP 404: Release ohne App oder Entwicklungsversion
                pass
            _apk_seen["at"] = time.time()
        return _apk_seen["ok"]


def _apk_get() -> Path:
    """APK einmal von GitHub holen und behalten; Dateien älterer Versionen verschwinden."""
    f = _apk_file()
    with _apk_lock:
        if not f.is_file():
            f.parent.mkdir(parents=True, exist_ok=True)
            tmp = f.with_suffix(".part")
            with _https(APK_URL, 60) as r, open(tmp, "wb") as fh:
                shutil.copyfileobj(r, fh)
                want = int(r.headers.get("Content-Length") or 0)
            if (want and tmp.stat().st_size != want) or tmp.read_bytes()[:4] != b"PK\x03\x04":
                tmp.unlink(missing_ok=True)
                raise OSError("Download unvollständig")
            os.replace(tmp, f)
            for old in f.parent.glob("Kinbox-*"):
                if old != f:
                    try:
                        old.unlink()
                    except OSError:      # wird gerade noch ausgeliefert → beim nächsten Mal
                        pass
    return f


@app.get("/api/android")
def android_check():
    """?v=<Version der App> → gibt es für sie ein Update?"""
    have = _vtuple(request.args.get("v") or "")
    newer = len(have) == 3 and _vtuple(APP_VERSION) > have
    return jsonify(version=APP_VERSION, available=newer and _apk_available())


@app.get("/api/android/Kinbox.apk")
def android_apk():
    try:
        f = _apk_get()
    except OSError as e:
        return err(f"App-Update nicht verfügbar: {e}", 502)
    return send_file(f, mimetype="application/vnd.android.package-archive", as_attachment=True,
                     download_name="Kinbox.apk", max_age=0)


# --------------------------------------------------------------------------- #
# Abos: Kanäle/Playlists regelmäßig auf neue Videos prüfen (subs.json, fehlt = keine Abos)
# Eigene „gesehen“-Liste statt --download-archive: „ab jetzt“ braucht nur die IDs, und neue Videos
# laufen als ganz normale Aufträge (Kontingent, Nachtfenster, Mediathek).
# --------------------------------------------------------------------------- #

SUBS_FILE = DATA_DIR / "subs.json"
SUBS: dict[str, dict] = {}
SUBS_LOCK = threading.RLock()
SUB_SCAN = 50             # so viele neueste Einträge pro Prüfung ansehen (Playlists mit list=: alle)
SUB_SEEN_MAX = 5000
SUB_PUBLIC = ("id", "owner", "url", "name", "preset", "interval_h", "max_items", "night", "from_now",
              "created", "last_check", "last_new", "error", "checking")
YT_CHANNEL_RE = re.compile(r"^(https?://(?:www\.|m\.)?youtube\.com/(?:@|channel/|c/|user/)[^/?#]+)/?(?:[?#].*)?$", re.I)


def subs_load():
    if not SUBS_FILE.exists():
        return
    try:
        data = json.loads(SUBS_FILE.read_text(encoding="utf-8-sig"))
        if not isinstance(data, list):
            raise ValueError("keine Liste")
    except Exception as e:   # Sicherung behalten – der nächste Speichervorgang würde sie sonst überschreiben
        print(f"[!] subs.json ignoriert (Kopie: subs.json.kaputt): {e}")
        try:
            shutil.copyfile(SUBS_FILE, SUBS_FILE.with_name("subs.json.kaputt"))
        except OSError:
            pass
        return
    for s in data:
        try:   # ein kaputtes Abo soll nicht alle anderen mitnehmen
            if not isinstance(s, dict) or not isinstance(s.get("id"), str) or not isinstance(s.get("url"), str) \
                    or s.get("preset") not in SERVER_PRESETS:
                raise ValueError(f"ungültiges Abo {str(s)[:60]}")
            s["interval_h"], s["max_items"] = float(s.get("interval_h") or 6), int(s.get("max_items") or 5)
            s.setdefault("owner", "")
            s.setdefault("created", 0)
            s["checking"] = False
            SUBS[s["id"]] = s
        except Exception as e:
            print(f"[!] Abo in subs.json ignoriert: {e}")


def subs_save():
    with SUBS_LOCK:
        write_atomic(SUBS_FILE, json.dumps(list(SUBS.values()), ensure_ascii=False))


def sub_public(s: dict) -> dict:
    d = {k: s.get(k) for k in SUB_PUBLIC}
    d["seen_count"] = len(s.get("seen") or [])
    d["owner_name"] = (USERS.get(s["owner"]) or {}).get("name", "")
    return d


def sub_url(url: str) -> str:
    """Kanal-Startseite → nur der Reiter „Videos“ (sonst kommen Livestreams und alle Reiter mit)."""
    url = url.strip()
    m = YT_CHANNEL_RE.match(url)
    return m.group(1) + "/videos" if m else url


def sub_opts(s: dict, url: str, title: str = "") -> dict:
    opts = {**BASE_OPTIONS, **SERVER_PRESETS[s["preset"]], "url": url, "title": title,
            "subfolder": folder_name(s["name"]) if s.get("name") else "", "sub": s["id"]}
    if s.get("night"):
        opts["when"] = "night"
    return opts


def sub_scan(url: str, user: dict | None = None) -> list[dict]:
    """Neueste Einträge (ohne Download): [{id, url, title, …}] in Playlist-Reihenfolge."""
    cmd = ytdlp_base() + ["--flat-playlist", "--yes-playlist", "--ignore-config", "--no-warnings",
                          "--print", "%(.{id,url,webpage_url,title,playlist_title,playlist_uploader,live_status})j"]
    if "list=" not in url:
        cmd += ["--playlist-end", str(SUB_SCAN)]
    with tempfile.TemporaryDirectory() as tmp:
        cmd += cookie_args(Path(tmp), url, user) + list(SETTINGS.get("extra_args") or []) + site_args(url) + ["--", url]
        r = run_tool(cmd, timeout=300, env={**os.environ, "PYTHONIOENCODING": "utf-8"})
    out = []
    for line in r.stdout.decode("utf-8", "replace").splitlines():
        try:
            e = json.loads(line)
        except ValueError:
            continue
        link = next((x for x in (e.get("url"), e.get("webpage_url")) if isinstance(x, str) and re.match(r"^https?://", x)), "")
        if e.get("id") and link:
            out.append({**e, "id": str(e["id"]), "url": link})
    if not out and r.returncode != 0:
        err_lines = r.stderr.decode("utf-8", "replace").strip().splitlines()
        raise OptionError(next((l[6:].strip() for l in reversed(err_lines) if l.startswith("ERROR:")),
                               err_lines[-1] if err_lines else f"yt-dlp beendet mit Code {r.returncode}"))
    if "list=" in url:
        out.reverse()          # Playlists wachsen hinten – neueste zuerst wie bei Kanälen
    return out


def sub_check(sid: str):
    """Einmal prüfen. Läuft im Hintergrund; Fehler landen im Abo, nie im Server."""
    with SUBS_LOCK:
        s = SUBS.get(sid)
        if not s or s.get("checking"):
            return
        owner = USERS.get(s["owner"])
        if not owner:                     # Profil gelöscht → Abo auch
            SUBS.pop(sid, None)
            subs_save()
            return
        s["checking"] = True
    new, error, seen = 0, "", None
    try:
        entries = [e for e in sub_scan(s["url"], owner) if e.get("live_status") not in ("is_live", "is_upcoming")]
        with SUBS_LOCK:
            first = s.get("seen") is None     # noch nie geprüft
            seen = list(s.get("seen") or [])
            if not s.get("name"):
                e0 = entries[0] if entries else {}
                s["name"] = str(e0.get("playlist_uploader") or e0.get("playlist_title") or "")[:60]
        known = set(seen)
        fresh = [e for e in dict((e["id"], e) for e in entries).values() if e["id"] not in known]
        if first and s.get("from_now"):
            take, skip = [], fresh
        else:
            take, skip = fresh[:int(s["max_items"])], fresh[int(s["max_items"]):]
        for e in reversed(take):          # älteste zuerst, damit das neueste oben in der Mediathek landet
            check_quota(owner)
            enqueue(sub_opts(s, e["url"], str(e.get("title") or "")), owner=owner["id"])
            seen.append(e["id"])
            new += 1
        seen += [e["id"] for e in skip]   # mehr als max_items: Rest überspringen statt nachladen
    except OptionError as e:
        error = str(e)
    except subprocess.TimeoutExpired:
        error = "Zeitüberschreitung beim Abrufen der Infos"
    except Exception as e:
        error = f"Interner Fehler: {e}"
    finally:
        with SUBS_LOCK:
            if seen is not None:
                s["seen"] = seen[-SUB_SEEN_MAX:]
            s.update(checking=False, last_check=time.time(), last_new=new, error=error)
            if sid in SUBS:
                subs_save()


def sub_check_soon(sid: str):
    threading.Thread(target=sub_check, args=(sid,), daemon=True).start()


def _subs_loop():
    while True:
        time.sleep(60)
        try:   # ein Fehler (kaputtes Abo, Platte voll) darf die Abo-Prüfung nicht für immer beenden
            now = time.time()
            with SUBS_LOCK:
                due = [s["id"] for s in SUBS.values()
                       if not s.get("checking") and now - (s.get("last_check") or 0) >= float(s["interval_h"]) * 3600]
            for sid in due:                   # nacheinander – schont YouTube & Co.
                sub_check(sid)
        except Exception as e:
            print(f"[!] Abo-Prüfung fehlgeschlagen: {e}")


def _sub(sid: str) -> dict:
    s = SUBS.get(sid)
    if not s or (s["owner"] != me()["id"] and not is_admin()):
        abort(404)
    return s


@app.get("/api/subs")
def subs_list():
    uid = me()["id"]
    with SUBS_LOCK:
        mine = [s for s in SUBS.values() if s["owner"] in USERS and (is_admin() or s["owner"] == uid)]
        return jsonify(sorted((sub_public(s) for s in mine), key=lambda s: (s["owner"] != uid, -s["created"])))


@app.post("/api/subs")
def subs_new():
    body = json_body()
    url = sub_url(str(body.get("url") or ""))
    preset = str(body.get("preset") or "best")
    if preset not in SERVER_PRESETS:
        return err("Unbekannte Vorlage")
    try:
        interval, max_items = float(body.get("interval_h") or 6), int(body.get("max_items") or 5)
    except (TypeError, ValueError):
        return err("Ungültiger Wert für Intervall")
    if not 1 <= interval <= 168:
        return err("Intervall muss zwischen 1 und 168 liegen")
    if not 1 <= max_items <= 50:
        return err("Anzahl pro Prüfung muss zwischen 1 und 50 liegen")
    s = {"id": uuid.uuid4().hex[:10], "owner": me()["id"], "url": url, "name": str(body.get("name") or "").strip()[:60],
         "preset": preset, "interval_h": interval, "max_items": max_items, "night": bool(body.get("night")),
         "from_now": body.get("from_now", True) is not False, "created": time.time(),
         "last_check": 0, "last_new": 0, "error": "", "checking": False, "seen": None}
    try:
        build_args(sub_opts(s, url), download_root())   # gleiche Prüfung wie jeder Auftrag (URL, Vorlage)
        check_private_url(url, me())
    except OptionError as e:
        return err(str(e))
    with SUBS_LOCK:
        if any(x["owner"] == s["owner"] and x["url"] == url for x in SUBS.values()):
            return err("Das hast du schon abonniert")
        if sum(1 for x in SUBS.values() if x["owner"] == s["owner"]) >= 50:
            return err("Zu viele Abos")
        SUBS[s["id"]] = s
        subs_save()
    sub_check_soon(s["id"])               # „ab jetzt“: merkt sich gleich die vorhandenen Videos
    return jsonify(sub_public(s)), 201


@app.delete("/api/subs/<sid>")
def subs_delete(sid):
    """Nur das Abo – bisher geladene Dateien bleiben."""
    with SUBS_LOCK:
        _sub(sid)
        SUBS.pop(sid, None)
        subs_save()
    return jsonify(ok=True)


@app.post("/api/subs/<sid>/check")
def subs_check_now(sid):
    s = _sub(sid)
    if not s.get("checking"):
        sub_check_soon(sid)
    return jsonify(sub_public({**s, "checking": True})), 202


def migrate_owners():
    """Alte Aufträge/Dateien ohne Besitzer gehören dem Admin."""
    aid = admin_user()["id"]
    changed = False
    with LIB_LOCK:
        for e in LIB.values():
            if not e.get("owner") or e["owner"] not in USERS:
                e["owner"] = aid
                changed = True
            e.setdefault("shared", False)
    if changed:
        lib_save()
    for j in JOBS.values():
        if not j.owner or j.owner not in USERS:
            j.owner = aid
    save_jobs_soon()


def already_running(host: str, port: int) -> bool:
    """Läuft Kinbox schon auf diesem Port? (Windows: waitress kann denselben Port doppelt binden – dann
    teilten sich zwei Server Anfragen und arbeiteten dieselbe Warteschlange doppelt ab.)"""
    import socket
    target = "127.0.0.1" if host in ("", "0.0.0.0", "::", "*") else host
    try:
        with socket.create_connection((target, port), timeout=1):
            return True
    except OSError:
        return False


def main():
    host, port = SETTINGS["host"], int(SETTINGS["port"])
    wait_for_old_server(port)
    if already_running(host, port):
        print(f" Kinbox läuft bereits (Port {port}) – dieser Start wird beendet.")
        if FROZEN:
            import webbrowser
            users_load()
            webbrowser.open(f"http://127.0.0.1:{port}/library?token={admin_user()['token']}")
        return
    import atexit
    atexit.register(flush_all)       # Strg+C / normales Ende: entprellte Änderungen nicht verlieren
    users_load()
    lib_load()
    load_jobs()
    migrate_owners()
    subs_load()
    threading.Thread(target=_subs_loop, daemon=True).start()
    threading.Thread(target=_janitor, daemon=True).start()
    threading.Thread(target=lambda: [thumbs_migrate()] + [thumb_file(e) for e in list(LIB.values())]
                     + [dims_fill(list(LIB.values()))], daemon=True).start()
    JANITOR_WAKE.set()
    for _ in range(8):
        threading.Thread(target=_worker, daemon=True).start()
    threading.Thread(target=_saver, daemon=True).start()
    if FROZEN:
        threading.Thread(target=ext_sync, daemon=True).start()
    # exe startet immer mit Windows; alte PowerShell-Verknüpfung (≤3.5.0, evtl. von Defender entfernt) → Registry
    if IS_WINDOWS and (FROZEN or (Path(os.environ.get("APPDATA", "")) / STARTUP_LNK).exists()):
        try:
            set_autostart(True)
        except OSError as e:
            print(f"[!] Autostart nicht umgestellt: {e}")
    print("=" * 60)
    print(f" Kinbox {APP_VERSION}")
    print(f" Adresse : http://<IP-dieses-PCs>:{port}")
    print(f" Mediathek: http://<IP-dieses-PCs>:{port}/library")
    print(f" Admin-Token: {admin_user()['token']}")
    print(f" Profile : {', '.join(u['avatar'] + ' ' + u['name'] for u in USERS.values())}")
    print(f" Ordner  : {download_root()}")
    print(f" yt-dlp  : {ytdlp_version(wait=True)}")
    if not has_ffmpeg():
        print(" [!] ffmpeg nicht gefunden – Zusammenführen, MP3 und Zuschneiden gehen dann nicht.")
    if not js_runtime():
        print(" [!] Keine JavaScript-Laufzeit (deno) gefunden – YouTube braucht sie.")
    print("=" * 60)
    try:
        from waitress import serve
        serve(app, host=host, port=port, threads=16)
    except ImportError:
        app.run(host=host, port=port, threaded=True)


STARTUP_LNK = r"Microsoft\Windows\Start Menu\Programs\Startup\Kinbox.lnk"  # bis 3.5.0


def _desktop() -> Path:
    import winreg
    try:  # echter Desktop-Pfad (z. B. in OneDrive umgeleitet)
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER,
                            r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders") as k:
            return Path(os.path.expandvars(winreg.QueryValueEx(k, "Desktop")[0]))
    except OSError:
        return Path.home() / "Desktop"


def set_autostart(on: bool) -> None:
    """Windows: Autostart bei der Anmeldung über HKCU\\…\\Run (ohne Admin); alte Startup-Verknüpfung weg."""
    import winreg
    (Path(os.environ.get("APPDATA", "")) / STARTUP_LNK).unlink(missing_ok=True)
    cmd = f'"{sys.executable}"' if FROZEN else \
        f'"{Path(sys.executable).with_name("pythonw.exe")}" "{BASE_DIR / "server.py"}"'
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Run", 0,
                        winreg.KEY_SET_VALUE) as k:
        if on:
            winreg.SetValueEx(k, "Kinbox", 0, winreg.REG_SZ, cmd)
        else:
            try:
                winreg.DeleteValue(k, "Kinbox")
            except FileNotFoundError:
                pass


def wait_for_old_server(port: int) -> None:
    """Nach Selbst-Update: warten, bis der alte Prozess den Port freigibt (Windows erlaubt sonst Doppel-Bindung)."""
    if not os.environ.pop("KB_UPDATED", None):
        return
    import socket
    for _ in range(60):
        with socket.socket() as sock:
            if sock.connect_ex(("127.0.0.1", port)) != 0:
                return
        time.sleep(0.5)


def setup(mode: str) -> None:
    """Vom Installer aufgerufen: „local“ = nur dieser PC (Standalone), „lan“ = Server fürs Heimnetz."""
    local = mode == "local"
    SETTINGS["host"] = "127.0.0.1" if local else "0.0.0.0"
    save_settings(SETTINGS)
    users_load()
    token, port = admin_user()["token"], int(SETTINGS["port"])
    if IS_WINDOWS:
        # Desktop-Link zur Mediathek + Autostart bei der Anmeldung (exe immer, sonst nur „local“) – ohne PowerShell,
        # das unsichtbare „powershell -ExecutionPolicy Bypass“ hielt Defender für einen Trojaner (Bearfoos)
        url = f"http://127.0.0.1:{port}/library" + (f"?token={token}" if local else "")
        (_desktop() / "Kinbox.url").write_text(f"[InternetShortcut]\nURL={url}\n", encoding="utf-8", newline="\r\n")
        set_autostart(local or FROZEN)
        pyw = Path(sys.executable).with_name("pythonw.exe")
        if local and pyw.exists() and not FROZEN:
            subprocess.Popen([str(pyw), str(BASE_DIR / "server.py")], cwd=BASE_DIR,
                             creationflags=0x00000008 | 0x00000200)  # DETACHED_PROCESS | NEW_PROCESS_GROUP
    print()
    print(" Browser-Erweiterung -> Einstellungen:")
    print(f"   Adresse: http://{'127.0.0.1' if local else '<IP-dieses-PCs>'}:{port}")
    print(f"   Token  : {token}")
    if local:
        print(" Kinbox laeuft jetzt unsichtbar im Hintergrund und startet bei jeder Anmeldung mit.")
        print(" Mediathek: Desktop-Verknuepfung \"Kinbox\".")


TOOL_DOWNLOADS = {  # offizielle Quellen, jeweils neueste Version
    "yt-dlp.exe": "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe",
    "ffmpeg.exe": "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip",
    "deno.exe": "https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip",
    "gallery-dl.exe": "https://codeberg.org/mikf/gallery-dl/releases/download/latest/gallery-dl.exe",   # Foto-Beiträge (seit 1.32 nur noch auf Codeberg)
}


def ensure_tools(progress=None) -> None:
    """Kinbox.exe: fehlende Programme beim ersten Start nach tools/ laden."""
    import ssl
    import urllib.request
    import zipfile
    try:  # eigene Zertifikatsliste: frisches Windows (Server) hat die GitHub-Stammzertifikate noch nicht
        import certifi
        ctx = ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        ctx = None
    TOOLS_DIR.mkdir(exist_ok=True)
    os.environ["PATH"] = str(TOOLS_DIR) + os.pathsep + os.environ.get("PATH", "")
    for name, url in TOOL_DOWNLOADS.items():
        if (TOOLS_DIR / name).exists():
            continue
        print(f" Lade {name} herunter ...", flush=True)
        tmp = TOOLS_DIR / (name + ".part")
        with urllib.request.urlopen(url, context=ctx, timeout=60) as r, open(tmp, "wb") as f:
            total, done = int(r.headers.get("Content-Length") or 0), 0
            while chunk := r.read(1 << 16):
                f.write(chunk)
                done += len(chunk)
                if progress:
                    progress(name, done, total)
        if url.endswith(".zip"):
            with zipfile.ZipFile(tmp) as z:
                for m in z.namelist():
                    base = m.rsplit("/", 1)[-1]
                    if base in ("ffmpeg.exe", "ffprobe.exe", "deno.exe"):
                        (TOOLS_DIR / base).write_bytes(z.read(m))
            tmp.unlink()
        else:
            tmp.replace(TOOLS_DIR / name)


def lan_ip() -> str:
    import socket
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("192.0.2.1", 80))  # schickt nichts, wählt nur die Netzwerkkarte
            return s.getsockname()[0]
    except OSError:
        return "<IP-dieses-PCs>"


def setup_gui() -> None:
    """Kinbox.exe, erster Start: Einrichtungsfenster – Modus wählen, Programme laden, Adresse + Token anzeigen."""
    import ctypes
    import tkinter as tk
    import webbrowser
    from tkinter import ttk
    de = ctypes.windll.kernel32.GetUserDefaultUILanguage() & 0x3FF == 0x07
    L = lambda d, e: d if de else e  # noqa: E731
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(1)  # scharf statt verwaschen bei 125 %/150 %
    except Exception:
        pass
    BG, BG2, BG3, LINE, TEXT, MUTED, ACC, ACC2 = ("#121216", "#1b1b21", "#24242c", "#2e2e38", "#ececf1", "#9a9aa8",
                                                  "#3d6af2", "#5c84f7")
    root = tk.Tk()
    root.title(L("Kinbox einrichten", "Kinbox setup"))
    root.configure(bg=BG)
    root.resizable(False, False)
    logo = tk.PhotoImage(file=str(STATIC_DIR / "icon.png"))
    small = logo.subsample(2)
    root.iconphoto(True, logo)
    root.update()
    try:  # dunkle Titelleiste (Windows 10 20H1+/11)
        hwnd = ctypes.windll.user32.GetParent(root.winfo_id())
        ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, 20, ctypes.byref(ctypes.c_int(1)), 4)
    except Exception:
        pass
    font = lambda size, bold=False: ("Segoe UI Semibold" if bold else "Segoe UI", size)  # noqa: E731
    style = ttk.Style()
    style.theme_use("clam")
    style.configure("K.Horizontal.TProgressbar", troughcolor=BG3, background=ACC, bordercolor=BG3,
                    lightcolor=ACC, darkcolor=ACC, thickness=10)
    body = tk.Frame(root, bg=BG, padx=40, pady=30)
    body.pack(fill="both", expand=True)
    st = {"mode": "local", "file": "", "done_b": 0, "total_b": 0, "error": None, "ready": False}

    def clear():
        for w in body.winfo_children():
            w.destroy()

    def button(parent, text, cmd, primary=True):
        bg, hover = (ACC, ACC2) if primary else (BG3, LINE)
        b = tk.Label(parent, text=text, font=font(11, True), bg=bg, fg="white" if primary else TEXT,
                     padx=22, pady=9, cursor="hand2")
        b.bind("<Enter>", lambda e: b.config(bg=hover))
        b.bind("<Leave>", lambda e: b.config(bg=bg))
        b.bind("<Button-1>", lambda e: cmd())
        return b

    def header(title, sub):
        tk.Label(body, image=small, bg=BG).pack()
        tk.Label(body, text=title, font=font(18, True), bg=BG, fg=TEXT).pack(pady=(10, 2))
        tk.Label(body, text=sub, font=font(10), bg=BG, fg=MUTED, wraplength=460).pack(pady=(0, 18))

    def center():
        root.update_idletasks()
        w, h = root.winfo_reqwidth(), root.winfo_reqheight()
        root.geometry(f"+{(root.winfo_screenwidth() - w) // 2}+{(root.winfo_screenheight() - h) // 3}")

    def page_choose():
        clear()
        header(L("Willkommen bei Kinbox", "Welcome to Kinbox"), L("Wie willst du Kinbox nutzen?", "How do you want to use Kinbox?"))
        cards = {}

        def pick(mode):
            st["mode"] = mode
            for m, c in cards.items():
                bg = BG3 if m == mode else BG2
                c.config(bg=bg, highlightbackground=ACC if m == mode else LINE)
                for w in c.winfo_children():
                    w.config(bg=bg)

        for mode, title, text in (
            ("local", L("Nur auf diesem PC", "Just this PC"),
             L("Kinbox läuft unsichtbar im Hintergrund und startet bei jeder Anmeldung mit. Kein Zugriff aus dem Netzwerk.",
               "Kinbox runs invisibly in the background and starts when you sign in. No network access.")),
            ("lan", L("Server fürs Heimnetz", "Server for your home network"),
             L("Handys, Tablets und andere PCs im WLAN können Kinbox nutzen. Die Windows-Firewall fragt einmal nach.",
               "Phones, tablets and other PCs on your Wi-Fi can use Kinbox. Windows Firewall will ask once.")),
        ):
            c = tk.Frame(body, bg=BG2, highlightthickness=2, highlightbackground=LINE, padx=18, pady=14, cursor="hand2")
            c.pack(fill="x", pady=5)
            tk.Label(c, text=title, font=font(12, True), bg=BG2, fg=TEXT, anchor="w").pack(fill="x")
            tk.Label(c, text=text, font=font(10), bg=BG2, fg=MUTED, anchor="w", justify="left",
                     wraplength=430).pack(fill="x", pady=(2, 0))
            for w in (c, *c.winfo_children()):
                w.bind("<Button-1>", lambda e, m=mode: pick(m))
            cards[mode] = c
        pick(st["mode"])
        bar = tk.Frame(body, bg=BG)
        bar.pack(fill="x", pady=(22, 0))
        button(bar, L("Einrichten", "Set up"), page_install).pack(side="right")
        center()

    def work():
        try:
            ensure_tools(lambda name, done, total: st.update(file=name, done_b=done, total_b=total))
            setup(st["mode"])
            # eigener Entpack-Ordner: sonst nutzt der Server den des Fensters, der beim Schließen gelöscht wird
            # (dann fehlt library.html → nur „Kinbox läuft.“)
            env = {**os.environ, "PYINSTALLER_RESET_ENVIRONMENT": "1"}
            subprocess.Popen([sys.executable], cwd=BASE_DIR, env=env,
                             creationflags=0x00000008 | 0x00000200)  # Server unsichtbar
            st["ready"] = True
        except Exception as e:
            st["error"] = str(e)

    def page_install():
        clear()
        header(L("Kinbox wird eingerichtet …", "Setting up Kinbox …"),
               L("yt-dlp, ffmpeg und deno werden heruntergeladen (ca. 150 MB). Das dauert einen Moment.",
                 "Downloading yt-dlp, ffmpeg and deno (about 150 MB). This takes a moment."))
        info = tk.Label(body, text="", font=font(10), bg=BG, fg=TEXT, anchor="w")
        info.pack(fill="x")
        pb = ttk.Progressbar(body, style="K.Horizontal.TProgressbar", length=460, maximum=100)
        pb.pack(fill="x", pady=(6, 10))
        st.update(error=None, file="")
        threading.Thread(target=work, daemon=True).start()

        def poll():
            if st["error"]:
                return page_error()
            if st["ready"]:
                return page_done()
            if st["file"]:
                mb = lambda n: f"{n / 1e6:.0f} MB"  # noqa: E731
                info.config(text=f"{st['file']}  ·  {mb(st['done_b'])}" + (f" / {mb(st['total_b'])}" if st["total_b"] else ""))
                pb.config(value=st["done_b"] * 100 / st["total_b"] if st["total_b"] else 0)
            else:
                info.config(text=L("Richte ein …", "Configuring …"))
            root.after(100, poll)
        poll()
        center()

    def page_error():
        clear()
        header(L("Das hat nicht geklappt", "That didn't work"),
               L("Prüfe die Internetverbindung und versuch es nochmal.", "Check your internet connection and try again."))
        tk.Label(body, text=st["error"], font=font(9), bg=BG2, fg="#ff6b6b", wraplength=440, justify="left",
                 padx=12, pady=10).pack(fill="x")
        bar = tk.Frame(body, bg=BG)
        bar.pack(fill="x", pady=(22, 0))
        button(bar, L("Nochmal versuchen", "Try again"), page_install).pack(side="right")
        button(bar, L("Zurück", "Back"), page_choose, primary=False).pack(side="right", padx=8)
        center()

    def field(label, value):
        tk.Label(body, text=label, font=font(9, True), bg=BG, fg=MUTED, anchor="w").pack(fill="x", pady=(8, 2))
        row = tk.Frame(body, bg=BG2, highlightthickness=1, highlightbackground=LINE)
        row.pack(fill="x")
        e = tk.Entry(row, font=("Consolas", 11), bg=BG2, fg=TEXT, readonlybackground=BG2, relief="flat", bd=0)
        e.insert(0, value)
        e.config(state="readonly")
        e.pack(side="left", fill="x", expand=True, padx=10, pady=8)
        copy = tk.Label(row, text=L("Kopieren", "Copy"), font=font(9, True), bg=BG3, fg=TEXT, padx=10, pady=4, cursor="hand2")

        def do_copy(_):
            root.clipboard_clear()
            root.clipboard_append(value)
            copy.config(text=L("Kopiert ✓", "Copied ✓"))
            root.after(1500, lambda: copy.winfo_exists() and copy.config(text=L("Kopieren", "Copy")))
        copy.bind("<Button-1>", do_copy)
        copy.pack(side="right", padx=6)

    def page_done():
        clear()
        users_load()
        local, port, token = st["mode"] == "local", int(SETTINGS["port"]), admin_user()["token"]
        header(L("Fertig! Kinbox läuft.", "Done! Kinbox is running."),
               L("Als Nächstes die Browser-Erweiterung einrichten – einmal, danach aktualisiert sie sich selbst. "
                 "Kinbox startet ab jetzt automatisch; ein Doppelklick auf Kinbox.exe öffnet die Mediathek.",
                 "Next, set up the browser extension – once, after that it updates itself. "
                 "Kinbox now starts automatically; double-click Kinbox.exe to open the library."))
        field(L("Adresse", "Address"), f"http://{'127.0.0.1' if local else lan_ip()}:{port}")
        field("Token", token)
        bar = tk.Frame(body, bg=BG)
        bar.pack(fill="x", pady=(24, 0))
        button(bar, L("Erweiterung einrichten", "Set up extension"),
               lambda: webbrowser.open(f"http://127.0.0.1:{port}/library?token={token}#erweiterung")).pack(side="right")
        button(bar, L("Mediathek öffnen", "Open library"),
               lambda: webbrowser.open(f"http://127.0.0.1:{port}/library?token={token}"), primary=False).pack(side="right", padx=8)
        button(bar, L("Schließen", "Close"), root.destroy, primary=False).pack(side="right", padx=8)
        center()

    page_choose()
    root.mainloop()
    if not st["ready"]:
        SETTINGS_FILE.unlink(missing_ok=True)  # abgebrochen → beim nächsten Start erneut fragen


def exe_start() -> None:
    """Doppelklick auf Kinbox.exe (ohne Konsole gebaut): läuft schon → Mediathek öffnen; erster Start →
    Einrichtungsfenster; sonst Server unsichtbar starten (Ausgaben in kinbox.log)."""
    import socket
    import webbrowser
    port = int(SETTINGS["port"])
    wait_for_old_server(port)
    try:
        Path(sys.executable).with_name("Kinbox.old.exe").unlink(missing_ok=True)
    except OSError:
        pass
    with socket.socket() as sock:
        running = sock.connect_ex(("127.0.0.1", port)) == 0
    if running:
        users_load()
        webbrowser.open(f"http://127.0.0.1:{port}/library?token={admin_user()['token']}")
        return
    sys.stdout = sys.stderr = open(BASE_DIR / "kinbox.log", "w", encoding="utf-8", buffering=1)
    if FIRST_RUN:
        return setup_gui()
    try:
        ensure_tools()
    except Exception as e:  # trotzdem starten – sonst ist Kinbox ganz weg, wenn ein Tool nicht ladbar ist
        print(f" [!] Download fehlgeschlagen: {e}")
    main()


if __name__ == "__main__":
    if sys.argv[1:2] == ["--setup"] and len(sys.argv) > 2:
        setup(sys.argv[2])
    elif FROZEN:
        exe_start()
    else:
        main()
