"""Anmeldungen aus der Erweiterung: je Profil getrennt, nur erlaubte Seiten, Vorrang vor der gemeinsamen cookies.txt,
verständliche Meldung, wenn die Seite die Anmeldung ablehnt. Kein Netz.
Start: python tests/test_logins.py"""
import json
import os
import re
import sys
import tempfile
import types
from pathlib import Path

os.environ["KINBOX_DATA"] = tempfile.mkdtemp()
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "server"))
import server  # noqa: E402

ck = lambda name, value, domain=".instagram.com", **k: {"name": name, "value": value, "domain": domain, "path": "/", "secure": True, **k}
with tempfile.TemporaryDirectory() as d:
    d = Path(d)
    server.SETTINGS.update(download_dir=str(d / "ziel"), cookies_file="", cookies_all_profiles=True)
    server.USERS.clear()
    a, k = server.new_user("Admin", "admin"), server.new_user("Kind")
    c = server.app.test_client()
    H = lambda u: {"X-Token": u["token"]}
    post = lambda u, site, cookies, **b: c.post(f"/api/logins/{site}", json={"cookies": cookies, **b}, headers=H(u))
    sent = lambda u, n: Path(server.cookie_args(d / n, "https://www.instagram.com/p/x/", u)[1]).read_text()

    # Speichern: nur Cookies dieser Seite, keine Zeilenumbrüche/Tabs, ohne Anmelde-Cookie gar nicht
    r = post(k, "instagram", [ck("sessionid", "KIND", expirationDate=1900000000.5, hostOnly=False), ck("csrftoken", "c", "www.instagram.com", hostOnly=True),
                              ck("fremd", "x", ".youtube.com"), ck("trick", "x", ".notinstagram.com"), ck("boese", "x\n.youtube.com\tTRUE\t/\tTRUE\t0\tSID\tz"), 5, {"name": 1}])
    assert r.status_code == 200 and r.get_json() == {"sites": ["instagram"]}, r.data
    assert server.login_file(k["id"]).read_text().splitlines()[1:] == [
        ".instagram.com\tTRUE\t/\tTRUE\t1900000000\tsessionid\tKIND", "www.instagram.com\tFALSE\t/\tTRUE\t0\tcsrftoken\tc"]
    assert post(k, "instagram", [ck("csrftoken", "c")]).status_code == 400
    assert post(k, "youtube", [ck("SID", "x", ".youtube.com")]).status_code == 400 and post(k, "instagram", "x").status_code == 400
    assert c.post("/api/logins/instagram", json={"cookies": []}).status_code == 401
    assert post(k, "instagram", [ck("sessionid", "FALSCH")], user=a["id"]).status_code == 409, "Profil gewechselt"
    assert "KIND" in sent(k, "1") and "FALSCH" not in sent(k, "1")

    # Nur das eigene Profil nutzt sie; der Inhalt geht nie wieder hinaus
    assert server.cookie_args(d / "2", "https://www.instagram.com/p/x/", a) == [] and server.cookie_args(d / "2", "", None) == []
    assert c.get("/api/logins", headers=H(a)).get_json() == {"sites": []}
    p = c.get("/api/ping", headers=H(k)); assert p.get_json()["logins"] == ["instagram"] and b"KIND" not in p.data

    # Vorrang vor der gemeinsamen Datei: Seite ganz ersetzen (zwei Konten nie mischen), andere Seiten behalten
    shared = d / "cookies.txt"
    shared.write_text("# Netscape HTTP Cookie File\n#HttpOnly_.instagram.com\tTRUE\t/\tTRUE\t0\tsessionid\tALT\n.instagram.com\tTRUE\t/\tTRUE\t0\tds_user_id\tALTID\n.youtube.com\tTRUE\t/\tTRUE\t0\tSID\tYT\n")
    server.SETTINGS["cookies_file"] = str(shared)
    x = sent(k, "3"); assert "KIND" in x and "ALT" not in x and "YT" in x, x
    assert "ALT" in sent(a, "4") and "KIND" not in sent(a, "4")
    server.SETTINGS["cookies_all_profiles"] = False
    x = sent(k, "5"); assert "KIND" in x and "YT" not in x, "gemeinsame Datei gesperrt, eigene bleibt"
    server.SETTINGS.update(cookies_all_profiles=True, cookies_file="")

    # Mehrere Seiten, neue Anmeldung ändert den Info-Cache-Schlüssel, Löschen
    was = server.cookie_state(k)
    assert post(k, "x", [ck("auth_token", "T", ".x.com"), ck("auth_token", "T2", ".twitter.com")]).get_json()["sites"] == ["instagram", "x"]
    assert server.cookie_state(k) != was and server.cookie_state(k) != server.cookie_state(a)
    assert c.delete("/api/logins/instagram", headers=H(k)).get_json() == {"sites": ["x"]} and "sessionid" not in server.login_file(k["id"]).read_text()
    assert c.delete("/api/logins/x", headers=H(k)).get_json() == {"sites": []} and not server.login_file(k["id"]).exists()
    assert post(k, "x", [ck("auth_token", "T", ".x.com")]).status_code == 200
    assert c.delete(f"/api/users/{k['id']}", headers=H(a)).status_code == 200 and not server.login_file(k["id"]).exists(), "Profil weg, Anmeldung weg"

    # Alte Datei mit „#HttpOnly_“ und ohne: die neue Anmeldung gewinnt immer
    L = lambda dom, v: f"{dom}\tTRUE\t/\tTRUE\t0\tsessionid\t{v}\n"
    for old in (L(".instagram.com", "ALT") + L("#HttpOnly_.instagram.com", "ALT"), L("#HttpOnly_.instagram.com", "ALT") + L(".instagram.com", "ALT")):
        for new in (L(".instagram.com", "NEU"), L("#HttpOnly_.instagram.com", "NEU")):
            m = server.merge_cookies(old, new); assert "ALT" not in m and m.count("NEU") == 1, m

    # Meldungen
    K = server.error_kind
    assert K("HTTP redirect to home page (https://www.instagram.com/)") == "expired" and K("HTTP redirect to challenge page (…)") == "expired"
    assert K("'401 Unauthorized' for 'https://www.instagram.com/api/v1/media/1/info/'") == "login" and K("HTTP redirect to login page (…)") == "login"
    assert K("NSFW tweet requires authentication. Use --cookies") == "login" and K("[Instagram] x: There is no video in this post") == "novideo"

    # Vorschau eines Fotos: Grund nennen statt „nichts gefunden“ (neue gallery-dl: im JSON, alte: stderr)
    server.ensure_gallerydl = lambda: None
    def nope(*_a, **_k): raise server.OptionError(server.explain("[Instagram] x: There is no video in this post"))
    server.fetch_info = nope
    for out, errs, want in ((json.dumps([[-1, {"error": "AbortExtraction", "message": "HTTP redirect to home page (https://www.instagram.com/)"}]]), "", "gilt nicht mehr"),
                            ("[]", "[instagram][error] HttpError: '401 Unauthorized' for 'x'", "nur mit Anmeldung"), ("[]", "", "nichts zum Herunterladen")):
        server.run_tool = lambda *_a, **_k: types.SimpleNamespace(returncode=1, stdout=out.encode(), stderr=errs.encode())
        r = c.post("/api/info", json={"url": "https://www.instagram.com/p/x/"}, headers=H(a))
        assert r.status_code == 422 and want in r.get_json()["error"], r.get_json()

# Seiten und Erkennungs-Cookie müssen in Server und Erweiterung gleich sein
js = (Path(__file__).resolve().parent.parent / "extension" / "lib" / "logins.js").read_text(encoding="utf-8")
ext = {m[1]: (tuple(json.loads(m[2])), m[3]) for m in re.finditer(r'^  (\w+): \{ name: "[^"]+", domains: (\[.*?\]), key: "(\w+)" \}', js, re.M)}
assert ext == server.LOGIN_SITES, ext
print("logins ok")
