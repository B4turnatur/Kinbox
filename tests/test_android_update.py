"""App-Update über den Server: Versionsvergleich, Zwischenspeicher, kaputte Downloads, Rechte. Ohne Netz.
Start: python tests/test_android_update.py"""
import io
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "server"))
import server  # noqa: E402

APK = b"PK\x03\x04" + b"x" * 5000
calls, answer = [], {}


class Fake(io.BytesIO):
    def __init__(self, body, length):
        super().__init__(body)
        self.headers = {"Content-Length": str(length)}


def fake(url, timeout=0):
    calls.append(url)
    if answer.get("error"):
        raise OSError("HTTP Error 404: Not Found")
    return Fake(answer["body"], answer.get("length", len(answer["body"])))


server._https = fake
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
    d = Path(d)
    server.DATA_DIR = d
    server.USERS_FILE = d / "users.json"
    server.USERS.clear()
    server.new_user("Mama", role="admin", folder="")
    kid = server.new_user("Kind")
    c = server.app.test_client()
    H = {"X-Token": kid["token"], "Host": "localhost"}
    check = lambda v: c.get("/api/android", query_string={"v": v}, headers=H).get_json()
    load = lambda: c.get("/api/android/Kinbox.apk", headers=H)
    files = lambda: sorted(p.name for p in (d / "apk").iterdir())

    # nur mit Token – aber jedes Profil, nicht nur der Admin
    for p in ("/api/android?v=1.0.0", "/api/android/Kinbox.apk"):
        assert c.get(p, headers={"Host": "localhost"}).status_code == 401, p

    # gleiche, neuere oder unlesbare Version: kein Update, und GitHub wird gar nicht erst gefragt
    major, minor, patch = server._vtuple(server.APP_VERSION)
    for v in (server.APP_VERSION, f"{major}.{minor + 1}.0", f"{major + 1}.0.0", "", "quatsch"):
        r = check(v)
        assert r["available"] is False and r["version"] == server.APP_VERSION, (v, r)
    assert not calls

    # Release ohne App / kein Netz: kein Angebot, und nicht bei jeder Anfrage erneut nachsehen
    answer.update(error=True)
    assert check("1.0.0")["available"] is False and check("1.0.0")["available"] is False
    assert len(calls) == 1
    assert load().status_code == 502

    # nach der Wartezeit wieder fragen; Adresse gehört genau zur Version dieses Servers
    server._apk_seen["at"] = 0
    answer.update(error=False, body=APK)
    assert check("1.0.0")["available"] is True
    assert calls[-1].endswith(f"/v{server.APP_VERSION}/Kinbox.apk"), calls[-1]

    # abgebrochener Download oder Fehlerseite statt APK wird nicht behalten
    answer.update(length=len(APK) + 1)
    assert load().status_code == 502 and files() == []
    answer.update(body=b"<html>Fehler</html>", length=19)
    assert load().status_code == 502 and files() == []

    # erster Abruf holt von GitHub und räumt alte Versionen weg, danach aus dem Zwischenspeicher
    (d / "apk" / "Kinbox-1.0.0.apk").write_bytes(APK)
    answer.update(body=APK, length=len(APK))
    n = len(calls)
    for _ in range(2):
        r = load()
        assert r.status_code == 200 and r.data == APK and r.mimetype == "application/vnd.android.package-archive"
        r.close()
    assert len(calls) == n + 1 and files() == [f"Kinbox-{server.APP_VERSION}.apk"]
    answer.update(error=True)
    assert check("1.0.0")["available"] is True      # liegt schon hier – auch ohne Internet

print("App-Update ok")
