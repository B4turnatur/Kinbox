// Anmeldungen mitgeben (extension/lib/logins.js) ohne Browser: nur eingeschaltete Seiten, richtiges Profil, Abmelden, Nachholen.
// Start: node tests/test_logins.mjs
import assert from "node:assert/strict";

let jar = [], local = {}, calls = [], me = "u1", have = [], down = false, listener, allow = true;
const area = (o) => ({ get: async (d) => typeof d === "string" ? { [d]: o[d] } : { ...d, ...o }, set: async (p) => void Object.assign(o, p) });
globalThis.chrome = {
  storage: { sync: area({ serverUrl: "http://kinbox", token: "x" }), local: area(local) },
  permissions: { request: async () => allow, onAdded: { addListener() {} } },
  cookies: { getAll: async ({ domain }) => jar.filter((c) => c.domain.replace(/^\./, "").endsWith(domain)), onChanged: { addListener: (f) => (listener = f) } },
};
globalThis.fetch = async (url, o) => {
  if (down) throw new TypeError("weg");
  const path = url.replace("http://kinbox", ""), body = o.body && JSON.parse(o.body), res = (status, j) => ({ ok: status < 400, status, json: async () => j });
  if (path === "/api/ping") return res(200, { user: { id: me }, logins: have });
  calls.push([o.method, path, body?.cookies.map((c) => c.name + "=" + c.value).join()]);
  if (body && body.user !== me) return res(409, { error: "anderes Profil" });
  have = o.method === "POST" ? ["instagram"] : [];
  return res(200, { sites: have });
};
const L = await import("../extension/lib/logins.js");
const took = () => calls.splice(0), ig = (v) => [{ name: "sessionid", value: v, domain: ".instagram.com", path: "/" }, { name: "SID", value: "geheim", domain: ".google.com", path: "/" }];

for (const [u, s] of [["https://www.instagram.com/p/x/", "instagram"], ["https://twitter.com/a", "x"], ["https://vm.tiktok.com/x", "tiktok"], ["https://redd.it/x", "reddit"], ["https://youtube.com/", ""], ["https://notinstagram.com/", ""], ["quatsch", ""]])
  assert.equal(L.loginSite(u), s, u);
assert.ok(L.wantsLogin("https://www.instagram.com/p/x/", "Privat oder nur mit Anmeldung sichtbar – … (x)"));
assert.ok(!L.wantsLogin("https://www.youtube.com/watch?v=x", "Privat oder nur mit Anmeldung sichtbar – … (x)") && !L.wantsLogin("https://x.com/a", "Keine Verbindung zur Seite (x)"));

// Nichts eingeschaltet → nichts geht hinaus, auch wenn man angemeldet ist
jar = ig("1"); await L.loginSync(); await L.loginSync({ site: "instagram" }); assert.deepEqual(took(), []);
// Erlaubnis abgelehnt → nichts
allow = false; await assert.rejects(L.loginOn("u1", "instagram"), /Erlaubnis/); assert.deepEqual(took(), []); allow = true;
// Einschalten: nur die Cookies dieser Seite
assert.equal(await L.loginOn("u1", "instagram"), "ok");
assert.deepEqual(took(), [["POST", "/api/logins/instagram", "sessionid=1"]]);
assert.equal((await L.loginStates("u1")).instagram, "ok"); assert.equal((await L.loginStates("u2")).instagram, "");
// Neu angemeldet → von selbst weitergeben (kurz gesammelt); andere Cookies und Seiten lösen nichts aus
L.watchLogins(); jar = ig("2");
listener({ cookie: { name: "csrftoken", domain: ".instagram.com" } }); listener({ cookie: { name: "sessionid", domain: ".tiktok.com" } });
listener({ cookie: { name: "sessionid", domain: ".instagram.com" }, removed: true }); listener({ cookie: { name: "sessionid", domain: ".instagram.com" } });
await new Promise((r) => setTimeout(r, 2800));
assert.deepEqual(took(), [["POST", "/api/logins/instagram", "sessionid=2"]]);
// Anderes Profil verbunden: Server lehnt ab, Zustand des ersten Profils bleibt; abgemeldet löscht nicht beim Falschen
me = "u2"; await L.loginSync(); assert.equal(took().length, 1); assert.equal((await L.loginStates("u1")).instagram, "ok");
jar = []; await L.loginSync(); assert.deepEqual(took(), []); me = "u1";
// Abgemeldet → Server vergisst sie; wieder angemeldet → wieder da
await L.loginSync(); assert.deepEqual(took(), [["DELETE", "/api/logins/instagram", undefined]]); assert.equal((await L.loginStates("u1")).instagram, "out");
// Server weg → merken und später nachholen
jar = ig("3"); down = true; await L.loginSync(); assert.equal((await L.loginStates("u1")).instagram, "wait");
await assert.rejects(L.loginOff("u1", "instagram")); assert.equal((await L.loginStates("u1")).instagram, "wait", "nicht gelöscht: Schalter bleibt an");
down = false; await L.loginSync({ onlyWaiting: true }); assert.deepEqual(took(), [["POST", "/api/logins/instagram", "sessionid=3"]]);
await L.loginSync({ onlyWaiting: true }); assert.deepEqual(took(), []);
// Ausschalten
await L.loginOff("u1", "instagram"); assert.deepEqual(took(), [["DELETE", "/api/logins/instagram", undefined]]);
await L.loginSync(); assert.deepEqual(took(), []);
console.log("logins ok");
