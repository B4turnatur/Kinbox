// Fünfmal aufs Logo klicken: zählt richtig, Dateien in beiden Ordnern gleich
import assert from "node:assert";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url));
for (const f of ["furz.js", "furz.mp3"]) assert(read("extension/lib/" + f).equals(read("server/static/" + f)), f + " ist nicht in beiden Ordnern gleich");

const on = {}; let now = 0, played = 0, loads = 0, closed = 0, ok = true;
globalThis.document = { addEventListener: (n, f) => (on[n] = f), currentScript: { src: "http://x/static/furz.js" } };
Object.defineProperty(globalThis, "performance", { value: { now: () => now } });
globalThis.fetch = async (u) => { assert.equal(u, "http://x/static/furz.mp3"); loads++; return { ok, arrayBuffer: async () => new ArrayBuffer(8) }; };
globalThis.AudioContext = class { createBufferSource = () => ({ connect() {}, start() { played++; } }); decodeAudioData = async () => ({}); close = async () => { closed++; }; };
(0, eval)(read("extension/lib/furz.js").toString());
const click = async (logo = true, gap = 200) => { now += gap; on.click({ target: { closest: () => (logo ? {} : null) } }); await new Promise((r) => setTimeout(r, 2)); };
const five = async () => { for (let i = 0; i < 5; i++) await click(); };

ok = false; await five();
assert.equal(played, 0); assert.equal(closed, 1, "Datei fehlt: still und ohne Fehler");
ok = true; loads = 0;
for (let i = 0; i < 4; i++) await click();
assert.equal(played, 0); await click(); assert.equal(played, 1);               // der fünfte Klick
assert.equal(loads, 1, "nur einmal laden");
for (let i = 0; i < 4; i++) await click();
assert.equal(played, 1, "zählt nach dem Geräusch von vorn");
await click(false); await click(); assert.equal(played, 1, "ein Klick daneben unterbricht");
now += 9999; for (let i = 0; i < 8; i++) await click(true, 1000);
assert.equal(played, 1, "langsames Klicken zählt nicht");
now += 9999; await five(); assert.equal(played, 2); assert.equal(loads, 1);
console.log("furz ok");
