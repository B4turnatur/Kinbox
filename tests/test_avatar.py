"""Eigene Profilbilder: umwandeln, ausliefern, Rechte, Ablehnen, Aufräumen (braucht ffmpeg).
Start: python tests/test_avatar.py"""
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "server"))
import server  # noqa: E402


def picture(f: Path, size: str) -> bytes:
    subprocess.run([server.ffmpeg_bin("ffmpeg"), "-v", "error", "-y", "-f", "lavfi", "-i", f"testsrc=s={size}",
                    "-frames:v", "1", str(f)], check=True)
    return f.read_bytes()


with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
    d = Path(d)
    server.SETTINGS.update(download_dir=str(d / "dl"))
    server.LIBRARY_FILE, server.USERS_FILE, server.JOBS_FILE = d / "library.json", d / "users.json", d / "jobs.json"
    server.THUMB_DIR, server.AVATAR_DIR = d / "thumbs", d / "avatars"
    server.USERS.clear(); server.LIB.clear()
    admin = server.new_user("Mama", role="admin", folder="")
    kid, other = server.new_user("Kind"), server.new_user("Oma")

    c = server.app.test_client()
    H = lambda u: {"X-Token": u["token"], "Host": "localhost"}
    up = lambda u, data, path="/api/me/avatar": c.post(path, data=data, headers={**H(u), "Content-Type": "image/jpeg"})
    show = lambda uid, host="localhost": c.get(f"/api/avatar/{uid}", headers={"Host": host})
    files = lambda: sorted(p.name for p in server.AVATAR_DIR.iterdir())

    # jedes Format und Seitenverhältnis wird ein quadratisches JPEG
    for name, size in (("quer.png", "1600x900"), ("hoch.jpg", "300x900"), ("klein.webp", "40x30")):
        r = up(kid, picture(d / name, size))
        assert r.status_code == 200 and r.get_json()["user"]["pic"], (name, r.get_json())
        img = show(kid["id"])                     # ohne Token: die Profil-Auswahl braucht das Bild vor der Anmeldung
        assert img.status_code == 200 and img.mimetype == "image/jpeg" and img.data[:3] == b"\xff\xd8\xff"
        (d / "out.jpg").write_bytes(img.data)
        assert server.media_dims(str(d / "out.jpg")) == (512, 512), name
        img.close()
    assert files() == [kid["id"] + ".jpg"]        # keine Zwischendateien
    first = kid["pic"]
    up(kid, picture(d / "neu.png", "64x64"))
    assert kid["pic"] != first                    # neue Marke, sonst zeigt der Browser das alte Bild

    # Marke kommt überall an, wo das Emoji ankommt
    assert next(u for u in c.get("/api/profiles", headers={"Host": "localhost"}).get_json() if u["id"] == kid["id"])["pic"] == kid["pic"]
    assert server.lib_public({"id": "x", "owner": kid["id"], "path": str(d / "dl" / "x.mp4")})["owner_pic"] == kid["pic"]
    assert not server.user_public(other)["pic"]

    # abgelehnt: kein Bild, Playlist-Trick (ffmpeg würde fremde Dateien lesen), kaputt, leer, zu groß
    for bad in (b"hallo", b"#EXTM3U\nfile:///etc/passwd\n", b"<svg xmlns='http://www.w3.org/2000/svg'/>",
                b"\x89PNG\r\n\x1a\nkaputt", b""):
        r = up(other, bad)
        assert r.status_code == 400 and r.get_json()["error"], bad
    assert up(other, b"\xff\xd8\xff" + b"0" * server.AVATAR_MAX).status_code == 413
    assert not other.get("pic") and files() == [kid["id"] + ".jpg"]

    # Rechte: fremdes Bild ändert nur der Admin, ohne Token niemand
    png = (d / "neu.png").read_bytes()
    assert up(kid, png, f"/api/users/{other['id']}/avatar").status_code == 403
    assert c.post("/api/me/avatar", data=png, headers={"Host": "localhost"}).status_code == 401
    assert up(admin, png, f"/api/users/{other['id']}/avatar").status_code == 200 and other["pic"]
    assert up(admin, png, "/api/users/gibtsnicht/avatar").status_code == 404
    # fremde Webadresse (DNS-Rebinding), unbekannte Person, Pfad-Tricks
    assert show(kid["id"], "evil.example.com").status_code == 403
    for uid in ("gibtsnicht", admin["id"], "..%2Fusers.json"):
        assert show(uid).status_code == 404, uid

    # Emoji wählen entfernt das Bild; andere Änderungen lassen es in Ruhe
    c.post("/api/me", json={"name": "Kind 2", "avatar": "🦊"}, headers=H(kid))
    assert kid["pic"]
    r = c.post("/api/me", json={"avatar": "🐼", "pic": ""}, headers=H(kid))
    assert not r.get_json()["user"]["pic"] and kid["avatar"] == "🐼" and show(kid["id"]).status_code == 404
    # von außen lässt sich keine Marke setzen
    c.post("/api/me", json={"pic": "abc"}, headers=H(kid))
    assert not kid.get("pic")

    # Person gelöscht → Bild weg
    assert files() == [other["id"] + ".jpg"]
    assert c.delete(f"/api/users/{other['id']}", headers=H(admin)).status_code == 200
    assert files() == []
    server.flush_all()
print("avatar ok")
