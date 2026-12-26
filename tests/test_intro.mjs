// Startton: Dateien in beiden Ordnern gleich, Ton nur wenn er sofort losgehen darf, sonst die kurze stille Fassung
import assert from "node:assert";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url));
for (const f of ["intro.js", "startton.mp3"]) assert(read("extension/lib/" + f).equals(read("server/static/" + f)), f + " ist nicht in beiden Ordnern gleich");

globalThis.document = { currentScript: { src: "http://x/static/intro.js" } }; globalThis.location = { href: "http://x/library" };
let ok = true, wait = 0;
globalThis.fetch = async (u) => { assert.equal(u, "http://x/static/startton.mp3"); await new Promise((r) => setTimeout(r, wait)); return { ok, status: 404, arrayBuffer: async () => new ArrayBuffer(4) }; };
(0, eval)(read("extension/lib/intro.js").toString());
let closed = 0, started = 0;
const ctx = (allowed = true) => ({
  currentTime: 5, destination: {}, resume: () => (allowed ? Promise.resolve() : new Promise(() => {})), close: async () => { closed++; },
  decodeAudioData: async () => "daten", createGain: () => ({ connect() {}, gain: { setTargetAtTime() {} } }),
  createBufferSource: () => ({ connect() {}, start(t) { started = t; } }),
});
const timed = async (c) => { const t = performance.now(), r = await kbTone.ready(c); return [r, performance.now() - t]; };
assert.equal((await timed(ctx()))[0], "daten");
let [r, ms] = await timed(ctx(false)); assert.equal(r, null); assert(ms < 400, "gesperrter Ton hält die Animation auf");
ok = false; assert.equal((await timed(ctx()))[0], null, "Datei fehlt: still weiter"); ok = true;
wait = 2000; [r, ms] = await timed(ctx()); assert.equal(r, null); assert(ms < 700, "langsames Netz hält die Animation auf"); wait = 0;
kbTone.start(ctx(), "daten", .08); assert.equal(started, 5.08);
ok = false; await kbIntroSound(ctx()); assert.equal(closed, 1); ok = true;
console.log("intro ok"); process.exit(0);
