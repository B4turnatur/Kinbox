// Fünfmal aufs Logo klicken: zählt richtig, Geräusch ist sauber, beide Dateien gleich
import assert from "node:assert";
import { readFileSync } from "node:fs";
const a = readFileSync(new URL("../extension/lib/furz.js", import.meta.url), "utf8");
assert.equal(a, readFileSync(new URL("../server/static/furz.js", import.meta.url), "utf8"), "furz.js ist nicht in beiden Ordnern gleich");

const on = {}; let now = 0, played = 0;
globalThis.document = { addEventListener: (n, f) => (on[n] = f) };
Object.defineProperty(globalThis, "performance", { value: { now: () => now } });
const node = () => ({ connect() {}, frequency: {}, start() { played++; } });
globalThis.AudioContext = class { sampleRate = 48000; createBufferSource = node; createBiquadFilter = node; createBuffer() { return { copyToChannel() {} }; } };
(0, eval)(a);
const click = (logo = true, gap = 200) => { now += gap; on.click({ target: { closest: () => (logo ? {} : null) } }); };

for (let i = 0; i < 4; i++) click();
assert.equal(played, 0); click(); assert.equal(played, 1);                     // der fünfte Klick
for (let i = 0; i < 4; i++) click();
assert.equal(played, 1, "zählt nach dem Geräusch von vorn");
click(false); click(); assert.equal(played, 1, "ein Klick daneben unterbricht");
now += 9999; for (let i = 0; i < 8; i++) click(true, 1000);
assert.equal(played, 1, "langsames Klicken zählt nicht");

for (let n = 0; n < 20; n++) {
  const s = kbFurz(48000), peak = s.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  assert(s.length > 48000 * .69 && s.length < 48000 * 1.31 && s.every(Number.isFinite));
  assert(Math.abs(peak - .85) < .001 && Math.abs(s[0]) < .01 && Math.abs(s.at(-1)) < .01, "übersteuert oder knackt");
}
console.log("furz ok");
