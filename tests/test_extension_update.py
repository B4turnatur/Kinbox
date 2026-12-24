"""Erweiterung aktuell halten: Ordner neben Kinbox.exe, Update aus dem Quelltext-Archiv, Rechte der Schnittstelle.
Kein Netz, kein Explorer. Start: python tests/test_extension_update.py"""
import io
import json
import re
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "server"))
import server  # noqa: E402

manifest = json.loads((ROOT / "extension/manifest.json").read_text(encoding="utf-8"))
assert manifest["version"] == server.EXT_VERSION, "EXT_VERSION in server.py und version in manifest.json müssen gleich sein"
assert '--add-data "extension;extension"' in (ROOT / ".github/workflows/release.yml").read_text(encoding="utf-8")

with tempfile.TemporaryDirectory() as t:
    t = Path(t); src, base = t / "src", t / "Programm"
    (src / "lib").mkdir(parents=True); base.mkdir()
    (src / "manifest.json").write_text('{"version": "1.0.0"}'); (src / "lib/a.js").write_text("eins")
    old = server.FROZEN, server.BASE_DIR
    server.FROZEN, server.BASE_DIR = True, base
    dst = server.ext_dir()
    assert dst == base / "Erweiterung"
    # ---- erster Start: alles da, dazu die Adresse dieses Servers – aber nie ein Token
    assert server.ext_sync(src) is True
    assert (dst / "lib/a.js").read_text() == "eins"
    info = json.loads((dst / "kinbox-server.json").read_text())
    assert info == {"server": f"http://127.0.0.1:{server.SETTINGS['port']}"}, info
    assert server.ext_sync(src) is False                        # nichts Neues → nichts anfassen
    # ---- Update: manifest.json kommt zuletzt, sonst startet die Erweiterung mit halben Dateien neu
    (src / "manifest.json").write_text('{"version": "2.0.0"}'); (src / "lib/a.js").write_text("zwei"); (src / "aaa.js").write_text("neu"); (src / "zzz.js").write_text("neu")
    order, real = [], server.os.replace
    server.os.replace = lambda a, b: (order.append(Path(b).name), real(a, b))[1]
    assert server.ext_sync(src) is True and order[-1] == "manifest.json" and len(order) == 4, order
    # Datei gesperrt → Version bleibt alt, nächster Start holt es nach
    (src / "manifest.json").write_text('{"version": "3.0.0"}'); (src / "lib/a.js").write_text("drei")
    def locked(a, b):
        if Path(b).name == "a.js": raise PermissionError("gesperrt")
        real(a, b)
    server.os.replace = locked
    assert server.ext_sync(src) is False and '"2.0.0"' in (dst / "manifest.json").read_text()
    server.os.replace = real
    assert server.ext_sync(src) is True and '"3.0.0"' in (dst / "manifest.json").read_text() and (dst / "lib/a.js").read_text() == "drei"
    assert not list(dst.rglob("*.neu"))
    assert server.ext_sync(t / "fehlt") is False

    # ---- Quelltext-Installation: Selbst-Update bringt die Erweiterung mit, nichts landet außerhalb
    inst = t / "inst"; (inst / "server/static").mkdir(parents=True); (inst / "extension").mkdir()
    (inst / "extension/manifest.json").write_text('{"version": "1.0.0"}')
    server.FROZEN, server.BASE_DIR = False, inst / "server"
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for n, d in {"Kinbox-9/server/server.py": "neu", "Kinbox-9/server/static/x.css": "neu", "Kinbox-9/extension/manifest.json": '{"version": "9.0.0"}',
                     "Kinbox-9/extension/lib/n.js": "neu", "Kinbox-9/extension/../../boese.txt": "x", "Kinbox-9/README.md": "x"}.items():
            z.writestr(n, d)
    class R(io.BytesIO):
        pass
    server._https = lambda url, timeout: R(buf.getvalue())
    server._fetch_update({"tag_name": "v9.0.0", "assets": []})
    assert (inst / "server/server.py").read_text() == "neu" and "9.0.0" in (inst / "extension/manifest.json").read_text()
    assert (inst / "extension/lib/n.js").is_file() and not list(t.rglob("boese.txt")) and not (inst / "README.md").exists()
    # ohne extension/ daneben (z. B. nur server/ kopiert) kommt auch keine dazu
    (inst / "extension/manifest.json").unlink()
    assert server.ext_dir() is None

    # ---- Schnittstelle: Ordner nur für Admins an diesem PC, öffnen nie von woanders
    server.FROZEN, server.BASE_DIR = True, base
    server.USERS_FILE = t / "users.json"; server.USERS.clear()
    a = server.new_user("Mama", role="admin", folder=""); k = server.new_user("Kind")
    opened = []; server.os.startfile = lambda p: opened.append(p); server.IS_WINDOWS = True; server.lan_ip = lambda: "192.168.1.5"
    c = server.app.test_client()
    def call(method, path, u, ip): return getattr(c, method)(path, headers={"X-Token": u["token"]} if u else {}, environ_overrides={"REMOTE_ADDR": ip})
    r = call("get", "/api/extension", a, "127.0.0.1").get_json()
    assert r["folder"] == str(dst) and r["can_open"] and re.search(r"/v[\d.]+/Kinbox-Extension\.zip$", r["zip"])
    assert call("get", "/api/extension", a, "192.168.1.5").get_json()["folder"]
    for u, ip in ((a, "192.168.1.77"), (k, "127.0.0.1")):
        r = call("get", "/api/extension", u, ip).get_json(); assert r["folder"] == "" and not r["can_open"], (ip, r)
    assert call("get", "/api/extension", None, "127.0.0.1").status_code == 401
    assert call("post", "/api/extension/open", k, "127.0.0.1").status_code == 403
    assert call("post", "/api/extension/open", a, "192.168.1.77").status_code == 400 and not opened
    assert call("post", "/api/extension/open", a, "127.0.0.1").status_code == 200 and opened == [dst]
    assert call("get", "/api/ping", k, "192.168.1.77").get_json()["extension"] == server.EXT_VERSION
    server.FROZEN, server.BASE_DIR = old

print("extension update ok")
