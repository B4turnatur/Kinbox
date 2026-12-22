"""Startseite: scope=home (eigene + geteilte), Reihenfolge „Weiterschauen“, Bildgröße der Videos (braucht ffmpeg).
Start: python tests/test_home.py"""
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "server"))
import server  # noqa: E402


def ff(*args):
    subprocess.run([server.ffmpeg_bin("ffmpeg"), "-v", "error", "-y", *args], check=True)


with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
    d = Path(d)
    server.SETTINGS.update(download_dir=str(d / "dl"))
    server.LIBRARY_FILE, server.USERS_FILE, server.THUMB_DIR = d / "library.json", d / "users.json", d / "thumbs"
    server.USERS.clear(); server.LIB.clear()
    admin = server.new_user("Mama", role="admin", folder="")
    kid = server.new_user("Kind")
    (d / "dl").mkdir()

    def add(name, owner, size, *extra):
        f = d / "dl" / name
        ff("-f", "lavfi", "-i", f"testsrc=s={size}:d=1", "-pix_fmt", "yuv420p", str(f))
        if extra:       # gleiche Datei mit Dreh-Vermerk (wie Handy-Aufnahmen)
            g = f.with_name("g-" + name); ff(*extra, "-i", str(f), "-c", "copy", str(g)); f = g
        return server.lib_add(str(f), {"title": name, "duration": 1}, server.Job({"url": "https://example.com/" + name}, owner=owner["id"]))

    wide, tall = add("quer.mp4", admin, "320x180"), add("hoch.mp4", admin, "180x320")
    turned = add("gedreht.mp4", admin, "320x180", "-display_rotation", "90")
    secret, shared = add("geheim.mp4", kid, "320x180"), add("geteilt.mp4", kid, "320x180")
    shared["shared"] = True
    server.dims_fill(list(server.LIB.values()))
    assert (wide["w"], wide["h"]) == (320, 180) and (tall["w"], tall["h"]) == (180, 320)
    assert (turned["w"], turned["h"]) == (180, 320), (turned["w"], turned["h"])     # so, wie es angezeigt wird
    kaputt = d / "dl" / "kaputt.mp4"; kaputt.write_bytes(b"kein Video")
    assert server.media_dims(str(kaputt)) == (0, 0)

    c = server.app.test_client()
    H = lambda u: {"X-Token": u["token"], "Host": "localhost"}
    get = lambda u, q="home": c.get(f"/api/library?scope={q}", headers=H(u)).get_json()
    # auch der Admin sieht auf der Startseite nichts Ungeteiltes von anderen
    assert {e["name"] for e in get(admin)["items"]} == {"quer.mp4", "hoch.mp4", "g-gedreht.mp4", "geteilt.mp4"}
    assert {e["name"] for e in get(kid)["items"]} == {"geheim.mp4", "geteilt.mp4"}
    assert next(e for e in get(admin)["items"] if e["name"] == "hoch.mp4")["h"] == 320
    assert len(get(admin, "mine")["items"]) == 3

    # zuletzt Angefangenes steht vorn, Beendetes fällt raus
    for e, sec in ((wide, 5), (tall, 6), (shared, 7), (wide, 8), (tall, 0)):
        assert c.post("/api/library/pos", json={"id": e["id"], "pos": sec}, headers=H(admin)).status_code == 200
    assert get(admin)["pos_recent"] == [wide["id"], shared["id"]]
    assert get(kid)["pos_recent"] == []
    server.flush_all()
print("home ok")
