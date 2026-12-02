"""Player: Kapitel, Untertitel (eingebettet + Datei daneben), Weiterschauen pro Person. Start: python tests/test_player.py
Braucht ffmpeg/ffprobe im PATH."""
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "server"))
import server  # noqa: E402

SRT = "1\n00:00:00,500 --> 00:00:01,500\n{}\n"

with tempfile.TemporaryDirectory() as d:
    d = Path(d)
    server.SETTINGS["download_dir"] = str(d)
    server.LIBRARY_FILE, server.USERS_FILE, server.THUMB_DIR = d / "library.json", d / "users.json", d / "thumbs"
    server.USERS.clear(); server.LIB.clear()
    a = server.new_user("Mama", role="admin", folder="")
    k = server.new_user("Kind")
    o = server.new_user("Opa")

    # Testvideo: 6 s, 2 Kapitel, 1 eingebettete Untertitel-Spur (eng) + „film.de.srt“ daneben
    (d / "in.srt").write_text(SRT.format("Hello inside"), "utf-8")
    (d / "meta.txt").write_text(";FFMETADATA1\n[CHAPTER]\nTIMEBASE=1/1\nSTART=0\nEND=3\ntitle=Anfang\n"
                                "[CHAPTER]\nTIMEBASE=1/1\nSTART=3\nEND=6\ntitle=Schluss\n", "utf-8")
    film = d / "film.mkv"
    r = subprocess.run([server.ffmpeg_bin("ffmpeg"), "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=d=6:s=160x120:r=10",
                        "-i", str(d / "in.srt"), "-i", str(d / "meta.txt"), "-map", "0:v", "-map", "1:s", "-map_metadata", "2",
                        "-map_chapters", "2", "-c:v", "libx264", "-preset", "ultrafast", "-c:s", "srt",
                        "-metadata:s:s:0", "language=eng", str(film)], capture_output=True)
    assert film.exists(), r.stderr.decode("utf-8", "replace")
    (d / "film.de.srt").write_text(SRT.format("Hallo daneben"), "utf-8")
    (d / "filmriss.srt").write_text(SRT.format("gehört zu einer anderen Datei"), "utf-8")
    plain = d / "plain.mp4"
    subprocess.run([server.ffmpeg_bin("ffmpeg"), "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=d=1:s=160x120:r=10",
                    "-c:v", "libx264", "-preset", "ultrafast", str(plain)], capture_output=True)

    def entry(eid, path, owner, shared=False):
        server.LIB[eid] = {"id": eid, "path": str(path), "name": path.name, "title": eid, "owner": owner, "shared": shared,
                           "added": 1, "size": 1, "kind": "video"}
    entry("film", film, k["id"]); entry("plain", plain, k["id"]); entry("fam", plain, a["id"], shared=True)
    entry("priv", plain, o["id"])
    c = server.app.test_client()
    kid, opa = {"X-Token": k["token"]}, {"X-Token": o["token"]}

    # Kapitel + Untertitel
    x = c.get("/api/library/film/extras", headers=kid).get_json()
    assert [(ch["title"], ch["start"]) for ch in x["chapters"]] == [("Anfang", 0), ("Schluss", 3)], x
    assert [s["lang"] for s in x["subs"]] == ["eng", "de"], x
    assert all("src" not in s for s in x["subs"]), x                     # keine Dateinamen nach außen
    assert len({s["v"] for s in x["subs"]}) == 2 and x["online"] is False, x   # „v“ = Zwischenspeicher-Marke je Spur
    x = c.get("/api/library/plain/extras", headers=kid).get_json()
    assert x == {"chapters": [], "subs": [], "online": False}, x

    r = c.get("/api/library/film/subs/0", headers=kid)
    assert r.status_code == 200 and r.mimetype == "text/vtt" and r.data.startswith(b"WEBVTT") and b"Hello inside" in r.data, r.data
    r = c.get("/api/library/film/subs/1", headers=kid)
    assert r.status_code == 200 and "Hallo daneben" in r.data.decode("utf-8"), r.data
    assert c.get("/api/library/film/subs/2", headers=kid).status_code == 404
    assert c.get("/api/library/plain/subs/0", headers=kid).status_code == 404

    # Fremde private Datei: nichts sichtbar
    assert c.get("/api/library/film/extras", headers=opa).status_code == 404
    assert c.get("/api/library/film/subs/0", headers=opa).status_code == 404

    # Weiterschauen: pro Person, auch für geteilte Dateien, nicht für fremde private
    assert c.post("/api/library/pos", json={"id": "film", "pos": 42.7}, headers=kid).status_code == 200
    assert c.post("/api/library/pos", json={"id": "fam", "pos": 7}, headers=kid).status_code == 200
    assert c.post("/api/library/pos", json={"id": "priv", "pos": 7}, headers=kid).status_code == 404
    assert c.post("/api/library/pos", json={"id": "nix", "pos": 7}, headers=kid).status_code == 404
    for bad in ({"id": "film", "pos": "9"}, {"id": "film", "pos": -1}, {"id": "film", "pos": True}, {"id": 5, "pos": 1},
                {"id": "film"}, {"id": "film", "pos": 1e9}, [1]):
        assert c.post("/api/library/pos", json=bad, headers=kid).status_code == 400, bad
    assert c.post("/api/library/pos", data='{"id": "film", "pos": NaN}', content_type="application/json",
                  headers=kid).status_code == 400
    assert c.get("/api/library", headers=kid).get_json()["pos"] == {"film": 42, "fam": 7}
    assert c.get("/api/library", headers=opa).get_json()["pos"] == {}          # andere Person: eigener Stand
    assert c.post("/api/library/pos", json={"id": "film", "pos": 0}, headers=kid).status_code == 200
    assert c.get("/api/library", headers=kid).get_json()["pos"] == {"fam": 7}
    assert "pos" not in c.get("/api/me", headers=kid).get_json()

    # Obergrenze: älteste fallen raus, zuletzt Gesehenes bleibt
    with server.USERS_LOCK:
        server.USERS[k["id"]]["pos"] = {f"alt{i}": 1 for i in range(server.POS_MAX)}
    c.post("/api/library/pos", json={"id": "fam", "pos": 9}, headers=kid)
    p = server.USERS[k["id"]]["pos"]
    assert len(p) == server.POS_MAX and "alt0" not in p and p["fam"] == 9 and list(p)[-1] == "fam", len(p)

    # ---- Untertitel nachträglich vom Original holen ------------------------------------------------
    import shutil
    yt = d / "yt.mp4"; shutil.copy(plain, yt)
    entry("yt", yt, k["id"]); server.LIB["yt"]["url"] = "https://www.youtube.com/watch?v=abc"
    entry("ytfam", plain, a["id"], shared=True); server.LIB["ytfam"]["url"] = "https://www.youtube.com/watch?v=fam"
    calls = []

    def fake_run(cmd, timeout, **kw):
        calls.append(cmd)
        if "--print" in cmd:
            info = {"language": "en",
                    "subtitles": {"de": [{"ext": "vtt", "name": "Deutsch"}], "live_chat": [{"ext": "json"}], "../x": []},
                    "automatic_captions": {"en-orig": [{"name": "English (Original)"}], "de": [{"name": "German"}],
                                           "de-en": [{"name": "German from English"}]}}
            return subprocess.CompletedProcess(cmd, 0, stdout=(json.dumps(info) + "\n").encode(), stderr=b"")
        if "--sub-langs" in cmd:
            lang, out = cmd[cmd.index("--sub-langs") + 1], Path(cmd[cmd.index("-P") + 1])
            if lang == "fail":
                return subprocess.CompletedProcess(cmd, 1, stdout=b"", stderr=b"ERROR: kaputt")
            (out / f"sub.{lang}.vtt").write_text(f"WEBVTT\n\n00:00.000 --> 00:01.000\nonline {lang}\n", "utf-8")
            return subprocess.CompletedProcess(cmd, 0, stdout=b"", stderr=b"")
        raise AssertionError(cmd)
    import json
    real_run, server.run_tool = server.run_tool, fake_run

    x = c.get("/api/library/yt/extras", headers=kid).get_json()
    assert x == {"chapters": [], "subs": [], "online": True}, x
    o = c.get("/api/library/yt/subs/online", headers=kid).get_json()
    assert [s["lang"] for s in o["manual"]] == ["de"] and o["manual"][0]["name"] == "Deutsch", o
    assert [s["lang"] for s in o["auto"]] == ["en-orig", "de"] and o["orig"] == "en", o      # „de-en“, live_chat, „../x“ raus
    c.get("/api/library/yt/subs/online", headers=kid)
    assert sum("--print" in cmd for cmd in calls) == 1, calls                                  # 10 Minuten gemerkt
    assert c.get("/api/library/plain/subs/online", headers=kid).status_code == 400            # kein Original-Link
    assert c.get("/api/library/yt/subs/online", headers=opa).status_code == 404               # fremd + privat

    for bad in ({"lang": "fr"}, {"lang": "de-en", "auto": True}, {"lang": "../../x"}, {"lang": "live_chat"}, {"lang": 5}, {}):
        assert c.post("/api/library/yt/subs/online", json=bad, headers=kid).status_code == 400, bad
    assert c.post("/api/library/yt/subs/online", json={"lang": "de"}, headers=opa).status_code == 404
    r = c.post("/api/library/yt/subs/online", json={"lang": "de"}, headers=kid)
    assert r.status_code == 200, r.get_json()
    x = r.get_json()
    assert [s["lang"] for s in x["subs"]] == ["de"] and x["added"] == 0, x
    assert (d / "yt.de.vtt").exists()
    v_de = x["subs"][0]["v"]
    x = c.post("/api/library/yt/subs/online", json={"lang": "de", "auto": True}, headers=kid).get_json()
    langs = [s["lang"] for s in x["subs"]]
    assert sorted(langs) == ["de", "de.auto"] and langs[x["added"]] == "de.auto", x           # überschreibt nicht „de“
    assert x["subs"][langs.index("de")]["v"] == v_de and len({s["v"] for s in x["subs"]}) == 2, x   # Spur „verrutscht“ → neue Marke
    cmd = calls[-1]
    assert "--write-auto-subs" in cmd and cmd[-2:] == ["--", "https://www.youtube.com/watch?v=abc"], cmd
    r = c.get("/api/library/yt/subs/1", headers=kid)
    assert r.status_code == 200 and b"online de" in r.data, r.data
    # fehlgeschlagen → verständlicher Fehler, nichts angelegt
    server.ONLINE_SUBS[server.LIB["yt"]["url"]][1]["manual"].append({"lang": "fail", "name": ""})
    r = c.post("/api/library/yt/subs/online", json={"lang": "fail"}, headers=kid)
    assert r.status_code == 502 and "kaputt" in r.get_json()["error"], r.get_json()
    # geteiltes Video der Familie: Zuschauer darf Untertitel dazuholen
    assert c.post("/api/library/ytfam/subs/online", json={"lang": "de"}, headers=kid).status_code == 200
    server.run_tool = real_run

    # Löschen nimmt die Untertitel daneben mit – aber nur, wenn keine andere Datei gleichen Namens sie noch braucht
    twin = d / "yt.mp3"; twin.write_bytes(b"x")
    server.LIB["twin"] = {"id": "twin", "path": str(twin), "name": twin.name, "title": "t", "owner": k["id"], "added": 1,
                          "size": 1, "kind": "audio"}
    assert server.lib_delete("yt") and not yt.exists() and (d / "yt.de.vtt").exists()
    shutil.copy(plain, yt); entry("yt", yt, k["id"])
    assert server.lib_delete("twin")
    assert server.lib_delete("yt") and not (d / "yt.de.vtt").exists() and not (d / "yt.de.auto.vtt").exists()
    assert (d / "film.de.srt").exists() and (d / "filmriss.srt").exists()

print("test_player ok")
