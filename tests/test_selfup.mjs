// Selbst-Aktualisierung der Erweiterung (extension/lib/selfup.js) ohne Browser: Zip, Reihenfolge, Schutz vor falschen Dateien.
// Start: node tests/test_selfup.mjs
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";

globalThis.chrome = { runtime: { getManifest: () => ({ name: "Kinbox", version: "4.4.2" }), getURL: (x) => "ext://" + x }, storage: {} };
const { unzip, install } = await import("../extension/lib/selfup.js");

function zip(files, { store = false, lie = false } = {}) {
  const parts = [], dir = []; let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), raw = Buffer.from(text), data = store ? raw : deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(store ? 0 : 8, 8); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(store ? 0 : 8, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length + (lie ? 1 : 0), 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, data); dir.push(c, n); at += 30 + n.length + data.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  const b = Buffer.concat([...parts, d, e]); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}
const txt = (u) => Buffer.from(u).toString();
let u = await unzip(zip({ "manifest.json": "{}", "lib\\a.js": "Größe 😀", "leer.txt": "", "ordner/": "" }));   // Windows-Zips haben manchmal umgekehrte Striche
assert.deepEqual(Object.fromEntries(Object.entries(u).map(([k, v]) => [k, txt(v)])), { "manifest.json": "{}", "lib/a.js": "Größe 😀", "leer.txt": "" });
assert.equal(txt((await unzip(zip({ a: "x" }, { store: true }))).a), "x");
for (const bad of ["../x", "a/../../x", "/x", "C:/x", "..\\x", "./x"]) await assert.rejects(unzip(zip({ [bad]: "x" })), /beschädigt/, bad);
await assert.rejects(unzip(zip({ a: "xyz" }, { lie: true })), /beschädigt/);
await assert.rejects(unzip(new Uint8Array(50).buffer), /beschädigt/);

// Ordner im Speicher, merkt sich die Reihenfolge
function folder(log, base = "", old = {}) {
  return { getDirectoryHandle: async (n) => folder(log, base + n + "/", old), getFileHandle: async (n, o) => (!o?.create && !((base + n) in old) ? Promise.reject(new Error("NotFound")) : { getFile: async () => new Blob([old[base + n]]), createWritable: async () => { let d; return { write: async (x) => (d = x), close: async () => log.push([base + n, txt(d)]) }; } }) };
}
const serve = (files, ok = true) => (globalThis.fetch = async (url) => { serve.url = url; return { ok, arrayBuffer: async () => zip(files) }; });
const mf = (version, name = "Kinbox") => JSON.stringify({ name, version });
let log = []; serve({ "manifest.json": mf("4.5.0"), "lib/z.js": "z", "a.js": "a" });
assert.equal(await install(folder(log), "4.6.1"), "4.5.0");
assert.equal(serve.url, "https://github.com/B4turnatur/Kinbox/releases/download/v4.6.1/Kinbox-Extension.zip");
assert.equal(log.at(-1)[0], "manifest.json"); assert.equal(log.length, 3); assert.ok(log.some(([n, t]) => n === "lib/z.js" && t === "z"));
// Unverändertes bleibt liegen (Chrome prüft jede geschriebene Programmdatei, das dauert)
log = []; await install(folder(log, "", { "a.js": "a", "lib/z.js": "alt" }), "4.6.1");
assert.deepEqual(log.map(([n]) => n), ["lib/z.js", "manifest.json"]);
// nichts davon darf den Ordner anfassen
for (const [files, version, ok, want] of [
  [{ "manifest.json": mf("4.4.2") }, "4.4.2", true, /neueste Version/], [{ "manifest.json": mf("4.0.0") }, "4.0.0", true, /neueste Version/],
  [{ "manifest.json": mf("9.0.0", "Anderes") }, "9.0.0", true, /beschädigt/], [{ "a.js": "x" }, "9.0.0", true, /beschädigt/],
  [{ "manifest.json": mf("9.0.0") }, "9.0.0", false, /nicht herunterladen/], [{ "manifest.json": mf("9.0.0") }, "9.0.0/../../boese", true, /Unbekannte Version/],
  [{ "manifest.json": mf("9.0.0"), "../x": "x" }, "9.0.0", true, /beschädigt/]]) {
  log = []; serve(files, ok); await assert.rejects(install(folder(log), version), want, version); assert.equal(log.length, 0);
}
console.log("selfup ok");
