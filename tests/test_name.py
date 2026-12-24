"""Eigener Name vor dem Herunterladen: Datei, Untertitel, Kapitel-Ordner und Titel heißen wie gewünscht, nichts wird
überschrieben, nichts landet außerhalb des Ordners. Ersatzskripte statt yt-dlp/gallery-dl, kein Netz.
Start: python tests/test_name.py"""
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "server"))
import server  # noqa: E402

FAKE = r'''
import json, sys, pathlib
home = next(pathlib.Path(a[5:]) for a in sys.argv if a.startswith("home:"))
plan = json.loads((pathlib.Path(__file__).parent / "plan.json").read_text(encoding="utf-8"))
print("@@I" + json.dumps({"title": "Urlaub", "id": "1", "vcodec": "av01", "webpage_url": "https://example.com/v/1"}))
for n in plan:
    p = home / n; p.parent.mkdir(parents=True, exist_ok=True); p.write_text("neu")
    if "Kapitel" not in n and p.suffix != ".srt": print("@@F" + json.dumps(str(p)))
'''
GALLERY = r'''
import json, sys, pathlib
out = pathlib.Path(sys.argv[sys.argv.index("-D") + 1]); out.mkdir(parents=True)
for n in ("1.jpg", "2.jpg"):
    (out / n).write_bytes(b"x"); (out / (n + ".json")).write_text(json.dumps({"desc": "Original"})); print(out / n)
'''

# ---- Prüfung der Eingabe
base = {"url": "https://example.com/v/1", "mode": "video"}
assert server.custom_name({"name": "  Oma\n\tim  Garten "}) == "Oma im Garten"
assert server.custom_name({"name": "x" * 500}) == "x" * 120
assert server.custom_name({"name": 5}) == server.custom_name({}) == server.custom_name({"name": "a", "playlist": "all"}) == ""
try:
    server.build_args({**base, "name": ["x"]}, Path("."))
    raise AssertionError("Liste als Name angenommen")
except server.OptionError:
    pass
a = server.build_args({**base, "name": r"C:\neu $HOME %(id)s"}, Path("."))
assert a[a.index("-o") + 1] == "%(title)s [%(id)s].%(ext)s"                     # Name nie als Teil der Vorlage
assert a[a.index("--replace-in-metadata") + 3] == r"C:\\neu $HOME %(id)s"
assert "--replace-in-metadata" not in server.build_args(base, Path("."))
assert "%(title)s:%(meta_title)s" in server.build_args({**base, "mode": "audio", "musicTags": True, "name": "Lied"}, Path("."))

# Ausschnitt: eigener Dateiname, sonst überschriebe er das ganze Video
def out(**o): x = server.build_args({**base, **o}, Path(".")); return x[x.index("-o") + 1]
assert out(trim={"start": "0:40", "end": "0:52"}) == "%(title)s [%(id)s] (0.40-0.52).%(ext)s"
assert out(trim={"start": "", "end": "1:02:03"}) == "%(title)s [%(id)s] (0.00-1.02.03).%(ext)s"
assert out(trim={"start": "5", "end": ""}, organize="channel").endswith("[%(id)s] (5-Ende).%(ext)s")
assert out(trim={"start": "", "end": ""}) == out(trim={}) == out() == "%(title)s [%(id)s].%(ext)s"
assert out(trim={"start": "0:40"}, filenameTemplate="%(title)s") == "%(title)s"       # eigene Vorlage ohne Endung: nicht anfassen
for bad in ("../x", "%(id)s", "0:40;", "a"):
    assert server.cut_of({"trim": {"start": bad}}) is None
    try:
        server.build_args({**base, "trim": {"start": bad}}, Path(".")); raise AssertionError(bad)
    except server.OptionError:
        pass
assert server.cut_of({"trim": {"start": "1"}, "edit": {"x": 1}}) is None and server.cut_of({"trim": 5}) is None

with tempfile.TemporaryDirectory() as d:
    d = Path(d); dl = d / "dl"
    server.SETTINGS.update(download_dir=str(dl), ytdlp_command=[sys.executable, str(d / "fake.py")], auto_retry=0,
                           auto_update_ytdlp=False, cookies_file="")
    server.LIBRARY_FILE, server.USERS_FILE, server.THUMB_DIR = d / "library.json", d / "users.json", d / "thumbs"
    server.USERS.clear(); server.LIB.clear()
    server.USERS["u1"] = {**server.new_user("Mama", role="admin", folder=""), "id": "u1"}
    server.thumb_file = lambda e: None
    server.lib_save_soon = lambda: None        # sonst schreibt ein Timer noch in den Ordner, während er gelöscht wird
    server.dims_fill = lambda entries: None
    (d / "fake.py").write_text(FAKE); (d / "gallery.py").write_text(GALLERY)

    def run(files, **opts):
        (d / "plan.json").write_text(json.dumps(files), encoding="utf-8")
        job = server.Job({**base, **opts}, owner="u1")
        job.status = "running"
        server.run_job(job)
        assert job.status == "finished", (job.status, job.error, list(job.log)[-3:])
        return job, [Path(f).relative_to(dl).as_posix() for f in job.files]
    title = lambda job: next(e["title"] for e in server.LIB.values() if e["path"] == job.files[0])
    V = "Urlaub [1].mp4"

    # ohne Namen wie bisher
    job, f = run([V])
    assert f == [V] and job.title == "Urlaub"
    (dl / V).write_text("alt")

    # mit Namen: Datei + Untertitel heißen so, die vorhandene Datei desselben Videos bleibt unberührt
    job, f = run([V, "Urlaub [1].de.srt"], name="Oma im Garten")
    assert f == ["Oma im Garten.mp4"] and (dl / "Oma im Garten.de.srt").exists(), f
    assert job.title == title(job) == "Oma im Garten" and (dl / V).read_text() == "alt"

    # gleicher Name noch einmal: durchnummeriert, nichts überschrieben, Untertitel passend
    (dl / "Oma im Garten.mp4").write_text("alt")
    job, f = run([V, "Urlaub [1].de.srt"], name="Oma im Garten")
    assert f == ["Oma im Garten (2).mp4"] and (dl / "Oma im Garten (2).de.srt").exists(), f
    assert (dl / "Oma im Garten.mp4").read_text() == "alt" and len(server.LIB) == 3

    # Unterordner der Vorlage bleiben, Kapitel-Ordner heißt mit; Punkt im Namen ist keine Endung
    job, f = run(["Kanal/" + V, "Kanal/Urlaub - Kapitel/01 - Start.mp4"], name="Teil 1.5")
    assert f == ["Kanal/Teil 1.5.mp4"] and (dl / "Kanal/Teil 1.5 - Kapitel/01 - Start.mp4").exists(), f

    # Video + Audio: gleicher Name; zwei Videos (klein + Original): unterscheidbar
    assert run([V, "Urlaub [1].mp3"], name="Beides")[1] == ["Beides.mp4", "Beides.mp3"]
    assert run([V, "Urlaub [1] (klein).mp4"], name="Zwei")[1] == ["Zwei.mp4", "Zwei (klein).mp4"]

    # gefährliche Zeichen: bleibt im Ordner, der Titel in der Mediathek bleibt wie eingegeben
    for bad in ("../../weg", r"C:\Windows\x", "~/$HOME/%(id)s", "100% : fertig?", "CON", "..."):
        job, f = run([V], name=bad)
        assert "/" not in f[0] and (dl / f[0]).is_file() and title(job) == bad, (bad, f)

    # Playlist: Name gilt nicht
    assert run([V], name="Nein", playlist="all")[1] == [V]

    # Foto-Beitrag: Ordner und Bilder
    server.ensure_gallerydl = lambda: None
    server.gallerydl_base = lambda: [sys.executable, str(d / "gallery.py")]
    job, f = run([], url="https://www.tiktok.com/@a/photo/5", name="Strand")
    assert f == ["Strand/Strand 01.jpg", "Strand/Strand 02.jpg"] and title(job) == "Strand (1/2)" and job.title == "Strand", f

    assert not any((dl / ".tmp").glob("*")), "Arbeitsordner nicht aufgeräumt"

print("ok")
