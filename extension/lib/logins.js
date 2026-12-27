// Anmeldungen mitgeben: Instagram & Co. zeigen vieles nur, wenn man angemeldet ist. Auf Wunsch (je Seite ein Schalter) bekommt
// dein Kinbox-Server die Anmeldung aus diesem Browser und wird bei jeder Änderung wieder auf den neuen Stand gebracht.
// Regeln: nie ungefragt, nur die Cookies der eingeschalteten Seite, nur an den eigenen Server, nur für das Profil, in dem
// eingeschaltet wurde. Abmelden im Browser oder Ausschalten löscht sie auch auf dem Server.
import { api, getSettings } from "./common.js";

// Cookie, an dem man die Anmeldung erkennt – gleich halten mit LOGIN_SITES in server.py
export const LOGIN_SITES = {
  instagram: { name: "Instagram", domains: ["instagram.com"], key: "sessionid" },
  tiktok: { name: "TikTok", domains: ["tiktok.com"], key: "sessionid" },
  x: { name: "X", domains: ["x.com", "twitter.com"], key: "auth_token" },
  reddit: { name: "Reddit", domains: ["reddit.com"], key: "reddit_session" },
  facebook: { name: "Facebook", domains: ["facebook.com"], key: "xs" },
};
const SHORT = { "redd.it": "reddit", "fb.watch": "facebook", "t.co": "x", "instagr.am": "instagram" };
const PERM = { permissions: ["cookies"] };
const under = (host, d) => host === d || host.endsWith("." + d);

export function loginSite(url) {
  let h; try { h = new URL(url).hostname.toLowerCase(); } catch { return ""; }
  return Object.keys(LOGIN_SITES).find((k) => LOGIN_SITES[k].domains.some((d) => under(h, d))) || SHORT[h] || "";
}

/** Fehlermeldung, bei der eine Anmeldung helfen dürfte? (Texte aus ERR_TEXT in server.py) */
export const wantsLogin = (url, error) => !!loginSite(url)
  && /^(Die Anmeldung für diese Seite gilt nicht mehr|Privat oder nur mit Anmeldung)/.test(error || "");

/** Bei diesen Seiten gibt es den Schalter – der Rat, Cookies hochzuladen, verwirrt dann nur */
export const plainError = (url, text) => loginSite(url) ? text.replace(/ – Cookies hochladen hilft meistens$/, "") : text;

// Gemerkt nur auf diesem PC (storage.local): „<Profil>/<Seite>“ → { state: ok | out | wait, at }
let queue = Promise.resolve();
const read = async () => (await chrome.storage.local.get("logins")).logins || {};
const write = (id, v) => (queue = queue.catch(() => {}).then(async () => {
  const all = await read();
  if (v) all[id] = { ...v, at: Date.now() }; else delete all[id];
  await chrome.storage.local.set({ logins: all });
}));
export async function loginStates(user) {
  const all = await read();
  return Object.fromEntries(Object.keys(LOGIN_SITES).map((k) => [k, all[`${user}/${k}`]?.state || ""]));
}

async function cookiesOf(site) {
  const { domains, key } = LOGIN_SITES[site];
  const list = (await Promise.all(domains.map((domain) => chrome.cookies.getAll({ domain })))).flat();
  return list.some((c) => c.name === key && c.value) ? list : null;
}

/** Aktuelle Anmeldung an den Server geben → "ok" | "out" (im Browser nicht angemeldet) | "wait" (Server gerade nicht da) | "other" (anderes Profil) */
async function send(user, site, settings) {
  const id = `${user}/${site}`, cookies = await cookiesOf(site);
  if (!settings) settings = await getSettings();
  try {
    if (cookies) await api("/api/logins/" + site, { method: "POST", settings, timeout: 8000, body: { user, cookies: cookies.map(({ domain, hostOnly, path, secure, expirationDate, name, value }) => ({ domain, hostOnly, path, secure, expirationDate, name, value })) } });
    else {
      // Erst prüfen, wessen Profil gerade verbunden ist – sonst löschte ein Profilwechsel die Anmeldung des Falschen
      const p = await api("/api/ping", { settings, timeout: 8000 });
      if (p.user?.id !== user) return "other";
      if (p.logins?.includes(site)) await api("/api/logins/" + site, { method: "DELETE", settings, timeout: 8000 });
    }
  } catch (e) {
    if (e.status === 409) return "other";
    await write(id, { state: "wait" });
    return "wait";
  }
  const state = cookies ? "ok" : "out";
  await write(id, { state });
  return state;
}

/** Schalter an. Muss direkt aus einem Klick kommen: der Browser fragt evtl. nach der Erlaubnis. */
export async function loginOn(user, site, settings) {
  if (!await chrome.permissions.request(PERM)) throw new Error("Ohne diese Erlaubnis kann Kinbox die Anmeldung nicht lesen");
  return send(user, site, settings);
}
export async function loginOff(user, site, settings) {
  await api("/api/logins/" + site, { method: "DELETE", settings, timeout: 8000 });   // erst dort: klappt es nicht, bleibt der Schalter an
  await write(`${user}/${site}`, null);
}

/** Eingeschaltete Seiten auf den neuen Stand bringen. site: nur diese; onlyWaiting: nur, was der Server noch nicht hat */
export async function loginSync({ site = "", onlyWaiting = false } = {}) {
  if (!globalThis.chrome?.cookies) return;
  for (const [id, v] of Object.entries(await read())) {
    const [user, k] = id.split("/");
    if (LOGIN_SITES[k] && (!site || k === site) && (!onlyWaiting || v.state === "wait")) await send(user, k).catch(() => {});
  }
}

/** Hintergrund: im Browser neu angemeldet oder abgemeldet → gleich weitergeben */
const timers = {};
function changed({ cookie }) {
  const h = cookie.domain.replace(/^\./, "");
  const site = Object.keys(LOGIN_SITES).find((k) => LOGIN_SITES[k].key === cookie.name && LOGIN_SITES[k].domains.some((d) => under(h, d)));
  if (!site) return;
  clearTimeout(timers[site]);                             // beim Anmelden ändern sich viele Cookies kurz hintereinander
  timers[site] = setTimeout(() => loginSync({ site }), 2500);
}
export function watchLogins() {
  const on = () => chrome.cookies?.onChanged.addListener(changed);
  on();
  chrome.permissions?.onAdded?.addListener(on);           // Erlaubnis kam erst, als das Hintergrundskript schon lief
}
