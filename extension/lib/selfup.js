// Die Erweiterung erneuert sich selbst, auch wenn Kinbox auf einem anderen Gerät läuft (NAS): Man zeigt ihr einmal ihren Ordner,
// danach holt sie neue Versionen von GitHub und tauscht die Dateien dort aus. Genutzt von background.js und options.js.
// Die Dateien kommen immer vom offiziellen Release (https), nie vom Kinbox-Server – der nennt nur die Versionsnummer.
import { newer } from "./common.js";

const RELEASE = "https://github.com/B4turnatur/Kinbox/releases/download/v";
const RIGHTS = { mode: "readwrite" };

// ---- Ordner merken (nur IndexedDB kann Ordner-Verweise speichern)
function store(mode, fn) {
  return new Promise((ok, no) => {
    const open = indexedDB.open("kinbox", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("kv");
    open.onerror = () => no(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("kv", mode), req = fn(tx.objectStore("kv"));
      tx.oncomplete = () => { open.result.close(); ok(req.result); };
      tx.onerror = tx.onabort = () => { open.result.close(); no(tx.error); };
    };
  });
}
export const savedDir = () => store("readonly", (s) => s.get("dir")).catch(() => null);
export const saveDir = (dir) => store("readwrite", (s) => s.put(dir, "dir"));

/** Darf geschrieben werden? ask = bei Bedarf nachfragen (nur nach einem Klick erlaubt) */
export async function mayWrite(dir, ask = false) {
  if (!dir) return false;
  if ((await dir.queryPermission(RIGHTS)) === "granted") return true;
  return ask && (await dir.requestPermission(RIGHTS)) === "granted";
}

/** Ist das wirklich der Ordner, aus dem diese Erweiterung läuft? Probe: hineinschreiben und als eigene Datei wieder lesen */
export async function isOwnDir(dir) {
  const name = "kinbox-probe.txt", code = crypto.randomUUID();
  try {
    if (JSON.parse(await (await (await dir.getFileHandle("manifest.json")).getFile()).text()).name !== chrome.runtime.getManifest().name) return false;
    await write(dir, name, new TextEncoder().encode(code));
    return (await (await fetch(chrome.runtime.getURL(name), { cache: "no-store" })).text()) === code;
  } catch { return false; } finally { await dir.removeEntry(name).catch(() => {}); }
}

async function write(dir, path, data) {
  const parts = path.split("/"), file = parts.pop();
  for (const p of parts) dir = await dir.getDirectoryHandle(p, { create: true });
  const w = await (await dir.getFileHandle(file, { create: true })).createWritable();   // erst in eine Zwischendatei, dann getauscht
  await w.write(data);
  await w.close();
}

async function same(dir, path, data) {
  try {
    const parts = path.split("/"), file = parts.pop();
    for (const p of parts) dir = await dir.getDirectoryHandle(p);
    const old = new Uint8Array(await (await (await dir.getFileHandle(file)).getFile()).arrayBuffer());
    return old.length === data.length && old.every((b, i) => b === data[i]);
  } catch { return false; }                                // gibt es noch nicht
}

/** Zip entpacken: { "lib/common.js": Uint8Array, … } – nur normale relative Pfade */
export async function unzip(buffer) {
  const v = new DataView(buffer), u8 = new Uint8Array(buffer), text = new TextDecoder(), out = {};
  let end = buffer.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("Die Datei ist beschädigt");
  for (let i = 0, at = v.getUint32(end + 16, true), n = v.getUint16(end + 10, true); i < n; i++) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error("Die Datei ist beschädigt");
    const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), full = v.getUint32(at + 24, true), len = v.getUint16(at + 28, true), local = v.getUint32(at + 42, true);
    const name = text.decode(u8.subarray(at + 46, at + 46 + len)).replaceAll("\\", "/");
    at += 46 + len + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    if (name.endsWith("/")) continue;
    if (/^\/|:|(^|\/)\.\.?(\/|$)/.test(name)) throw new Error("Die Datei ist beschädigt");
    const from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), raw = u8.subarray(from, from + size);
    const data = method === 0 ? raw : method === 8 ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()) : null;
    if (!data || data.length !== full) throw new Error("Die Datei ist beschädigt");
    out[name] = data;
  }
  return out;
}

/** Version holen, die zum Server gehört, und in den Ordner legen. Danach genügt chrome.runtime.reload(). → neue Version */
export async function install(dir, serverVersion, step = () => {}) {
  if (!/^\d+\.\d+\.\d+$/.test(serverVersion)) throw new Error("Unbekannte Version");
  step("Lädt herunter …");
  const res = await fetch(`${RELEASE}${serverVersion}/Kinbox-Extension.zip`, { cache: "no-store" });
  if (!res.ok) throw new Error("Die neue Version lässt sich gerade nicht herunterladen");
  const files = await unzip(await res.arrayBuffer());
  const info = files["manifest.json"] && JSON.parse(new TextDecoder().decode(files["manifest.json"]));
  if (info?.name !== chrome.runtime.getManifest().name) throw new Error("Die Datei ist beschädigt");
  if (newer(info.version, chrome.runtime.getManifest().version) !== 1) throw new Error("Du hast schon die neueste Version");
  step("Tauscht die Dateien aus – das kann eine halbe Minute dauern …");
  // Nur Geändertes und alles gleichzeitig: Chrome prüft jede Programmdatei beim Speichern einzeln (gemessen 0,7 bis 11 s pro Datei).
  await Promise.all(Object.keys(files).filter((n) => n !== "manifest.json").map(async (n) => { if (!await same(dir, n, files[n])) await write(dir, n, files[n]); }));
  await write(dir, "manifest.json", files["manifest.json"]);   // zuletzt: erst dann gilt die neue Version, nie eine halbe
  return info.version;
}
