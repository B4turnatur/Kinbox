import "./lib/i18n.js";
import { savedDir, mayWrite, install } from "./lib/selfup.js";
import { LOGIN_SITES, loginSite, loginStates, loginSync, wantsLogin, watchLogins } from "./lib/logins.js";
import { api, getSettings, allPresets, presetOptions, shortSummary, fileUrl, libraryUrl, youtubeId, isSocial, mediaUrlForTab, injectContent, newer, folderVersion, normalizeUrl, saveSettings } from "./lib/common.js";

// ------------------------------------------------------------------------
// Kontextmenü
// ------------------------------------------------------------------------

// Nacheinander: zwei gleichzeitige Durchläufe (Installation + Preset-Änderung) gäben „duplicate id“-Fehler.
let menuQueue = Promise.resolve();
const buildMenus = () => (menuQueue = menuQueue.then(rebuildMenus).catch((e) => console.warn("Kontextmenü:", e)));

async function rebuildMenus() {
  await chrome.contextMenus.removeAll();
  const contexts = ["link", "page", "video", "audio", "image"];
  chrome.contextMenus.create({ id: "root", title: t("Mit Kinbox herunterladen"), contexts });
  chrome.contextMenus.create({ id: "default", parentId: "root", title: t("Standard-Einstellungen"), contexts });
  chrome.contextMenus.create({ id: "sep1", parentId: "root", type: "separator", contexts });
  for (const p of await allPresets()) {
    chrome.contextMenus.create({ id: "preset:" + p.id, parentId: "root", title: `${p.icon || "•"}  ${t(p.name)}`, contexts });
  }
  chrome.contextMenus.create({ id: "sep2", parentId: "root", type: "separator", contexts });
  chrome.contextMenus.create({ id: "custom", parentId: "root", title: t("Mit Optionen…"), contexts });
}

chrome.runtime.onInstalled.addListener(async (d) => {
  await buildMenus();
  const s = await getSettings();
  if (!s.serverUrl && await knownServer()) openWindow({ view: "profile" });   // aus dem Kinbox-Ordner geladen: nur noch Profil antippen
  else if (d.reason === "install" || !s.serverUrl) chrome.runtime.openOptionsPage();
  // Schon offene Tabs bekommen die Content-Skripte sonst erst nach dem Neuladen (nach Updates: tote Knöpfe)
  if (d.reason === "install" || d.reason === "update") {
    for (const cs of chrome.runtime.getManifest().content_scripts) {
      for (const tab of await chrome.tabs.query({ url: cs.matches })) injectContent(tab.id, cs.js.at(-1)).catch(() => {});
    }
  }
});
chrome.runtime.onStartup.addListener(() => { buildMenus(); poll(); selfUpdate(); loginSync(); });
watchLogins();

/** Kinbox legt seine Adresse in den Ordner der Erweiterung (kinbox-server.json, ext_sync() in server.py) */
async function knownServer() {
  try {
    const url = normalizeUrl((await (await fetch(chrome.runtime.getURL("kinbox-server.json"))).json()).server);
    if (!/^https?:\/\//.test(url)) return false;
    await saveSettings({ serverUrl: url });
    return true;
  } catch { return false; }                                // von Hand geladene Erweiterung: Datei gibt es nicht
}

/** Kinbox läuft woanders (NAS), der Ordner ist bekannt und Chrome erlaubt das Schreiben dauerhaft: neue Version selbst holen.
    Höchstens alle 30 Minuten nachsehen. Ohne dauerhafte Erlaubnis zeigt das Fenster einen Hinweis (updateHint in shell.js). */
let fetching = false;
async function fetchUpdate(have) {
  const { updAt = 0 } = await chrome.storage.local.get("updAt");
  if (fetching || Date.now() - updAt < 1800000) return false;
  fetching = true;
  const awake = setInterval(() => chrome.runtime.getPlatformInfo(), 20000);   // sonst beendet Chrome das Hintergrundskript mittendrin
  try {
    const dir = await savedDir();
    if (!await mayWrite(dir)) return false;
    await chrome.storage.local.set({ updAt: Date.now() });
    const ping = await api("/api/ping", { timeout: 8000 });
    if (newer(ping.extension, have) !== 1) return false;
    await install(dir, ping.version);
    return true;
  } catch (e) { console.warn("Erweiterung nicht aktualisiert:", e.message); return false; } finally { clearInterval(awake); fetching = false; }
}
// Nach „Jetzt aktualisieren“ in den Einstellungen: der Neustart schließt die Seite, also wieder zeigen
chrome.storage.local.get("selfShow").then(async ({ selfShow }) => {
  if (!selfShow) return;
  await chrome.storage.local.remove("selfShow");
  chrome.tabs.create({ url: chrome.runtime.getURL("options.html#selfPanel") });
});

/** Liegt im Ordner eine neuere Version, neu starten – aber nicht, während ein Kinbox-Fenster offen ist.
    Klappt der Neustart nicht, erst nach einer Stunde wieder versuchen (sonst Endlosschleife). */
async function selfUpdate(now = false) {
  const have = chrome.runtime.getManifest().version;
  let disk = await folderVersion();
  if (newer(disk, have) !== 1 && await fetchUpdate(have)) disk = await folderVersion();
  if (newer(disk, have) !== 1) return false;
  const { selfUpd } = await chrome.storage.local.get("selfUpd");
  if (!now) {
    if (selfUpd?.v === disk && Date.now() - selfUpd.at < 3600000) return false;
    if ((await chrome.runtime.getContexts({ contextTypes: ["POPUP", "TAB"] })).length) return false;
  }
  await chrome.storage.local.set({ selfUpd: { v: disk, at: Date.now() } });
  chrome.runtime.reload();
  return true;
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && (changes.presets || changes.hiddenBuiltins)) buildMenus();
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  let url = info.linkUrl || info.pageUrl;
  if ((info.mediaType === "video" || info.mediaType === "audio") && info.srcUrl && !info.srcUrl.startsWith("blob:")) {
    url = youtubeId(info.pageUrl) ? info.pageUrl : info.srcUrl;
  }
  if (info.menuItemId === "custom") {
    if (!info.linkUrl && isSocial(info.pageUrl)) url = (await mediaUrlForTab(tab, "contextMediaUrl")) || (await mediaUrlForTab(tab)) || url;
    return openOptionsWindow(url, tab?.id);
  }
  let preset = null;
  if (String(info.menuItemId).startsWith("preset:")) {
    preset = (await allPresets()).find((x) => "preset:" + x.id === info.menuItemId) || null;
  }
  if (!info.linkUrl && isSocial(info.pageUrl)) {
    url = (await mediaUrlForTab(tab, "contextMediaUrl")) || url;
    if (url === info.pageUrl) url = (await mediaUrlForTab(tab)) || url;
  }
  const sameAsPage = url === info.pageUrl;
  // Fehler meldet quickQueue schon selbst (Toast + Benachrichtigung)
  await quickQueue(url, preset, sameAsPage ? { title: tab?.title } : {}, tab?.id).catch(() => {});
});

chrome.commands.onCommand.addListener(async (cmd, tab) => {
  tab = tab || (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  if (!tab?.url) return;
  const url = await mediaUrlForTab(tab);
  const meta = { title: url === tab.url ? tab.title : "" };
  if (cmd === "quick-download") await quickQueue(url, null, meta, tab.id).catch(() => {});
  if (cmd === "quick-mp3") await quickQueue(url, MP3_PRESET, meta, tab.id).catch(() => {});
});

const openOptionsWindow = (url, tabId, cut) => openWindow({ url: url || "", tab: tabId ?? "", ...(cut === undefined ? {} : { cut: Number(cut) || 0 }) });
function openWindow(params) {
  const q = new URLSearchParams({ ...params, window: "1" });
  return chrome.windows.create({ url: chrome.runtime.getURL("popup.html?" + q), type: "popup", width: 460, height: 780 });
}

// ------------------------------------------------------------------------
// Aufträge anlegen
// ------------------------------------------------------------------------

function cleanTitle(title) {
  return (title || "").replace(/^\(\d+\)\s*/, "").replace(/\s*[-–|]\s*YouTube( Music)?$/i, "").trim();
}

export async function queueJob(options) {
  // Anmeldung vor dem Laden auffrischen; hängt der Server, trotzdem nach 5 s weiter
  if (loginSite(options.url)) await Promise.race([loginSync({ site: loginSite(options.url) }).catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);
  const job = await api("/api/jobs", { method: "POST", body: options });
  await track(job.id, { saveToPc: !!options.saveToPc, title: job.title });
  poll();
  return job;
}

// Tastenkürzel „MP3“ verhält sich wie das eingebaute MP3-Preset (auch wenn es ausgeblendet ist).
const MP3_PRESET = { id: "mp3", options: { mode: "audio", audioFormat: "mp3", audioBitrate: "320" } };

// preset: null = eigene Standards · eingebautes/eigenes Preset (siehe presetOptions) · extra: z. B. { playlist: "all" }
async function quickQueue(url, preset, meta = {}, tabId, extra = {}) {
  const s = await getSettings();
  const opts = Object.assign(presetOptions(s.defaults, preset), extra);
  opts.url = url;
  if (meta.title) opts.title = cleanTitle(meta.title);
  const coll = await getColl();
  if (coll) opts.collection = coll.id;
  const yt = youtubeId(url);
  if (yt) opts.thumbnail = `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`;
  try {
    const job = await queueJob(opts).catch(async (e) => {
      if (!coll || e.message !== "Diese Sammlung gibt es nicht mehr") throw e;
      await setColl(null); delete opts.collection;         // inzwischen gelöscht: ohne Sammlung laden statt gar nicht
      return queueJob(opts);
    });
    const into = opts.collection && (coll.id === "favs" ? t("Favoriten") : coll.name);
    toast(tabId, `✓ ${t("Zur Warteschlange hinzugefügt")}: ${job.title}${into ? ` · in „${into}“` : ""}`);
    return job;
  } catch (e) {
    toast(tabId, `✗ ${t(e.message)}`, true);
    notify("err-" + Date.now(), t("Download fehlgeschlagen"), t(e.message));
    throw e;
  }
}

// Gewählte Sammlung: gilt für Fenster, Knöpfe, Rechtsklick und Tasten, bis der Browser geschlossen wird (auch lib/shell.js)
const getColl = async () => { try { return (await chrome.storage.session.get("coll")).coll || null; } catch { return null; } };
const setColl = (coll) => chrome.storage.session.set({ coll });

async function toast(tabId, text, error = false) {
  if (!tabId) return;
  try {
    const { accent } = await getSettings();
    await chrome.scripting.executeScript({
      target: { tabId },
      args: [text, error, accent],
      func: (text, error, accent) => {
        const el = document.createElement("div");
        el.textContent = text;
        Object.assign(el.style, {
          position: "fixed", bottom: "24px", left: "50%", transform: "translateX(-50%) translateY(20px)",
          background: error ? "#b3261e" : "#1b1b21", color: "#fff", padding: "13px 22px", borderRadius: "24px",
          font: "600 14px system-ui, sans-serif", zIndex: 2147483647, boxShadow: "0 8px 30px rgba(0,0,0,.35)",
          opacity: "0", transition: "all .25s ease", maxWidth: "80vw", border: `1px solid ${error ? "#ffb4ab" : accent}`,
        });
        document.documentElement.appendChild(el);
        requestAnimationFrame(() => { el.style.opacity = "1"; el.style.transform = "translateX(-50%)"; });
        setTimeout(() => { el.style.opacity = "0"; setTimeout(() => el.remove(), 300); }, 3500);
      },
    });
  } catch { /* Seite erlaubt kein Skript (z. B. chrome://) */ }
}

// ------------------------------------------------------------------------
// Fortschritt verfolgen: Badge, Benachrichtigungen, auf PC speichern
// ------------------------------------------------------------------------

// Lesen-Ändern-Schreiben nacheinander, sonst überschreibt pollOnce() einen gerade neu verfolgten Auftrag
// (dann fehlten Benachrichtigung und „Auf PC speichern“).
let trackQueue = Promise.resolve();
function editTracked(fn) {
  return (trackQueue = trackQueue.catch(() => {}).then(async () => {
    const { tracked = {} } = await chrome.storage.local.get("tracked");
    fn(tracked);
    await chrome.storage.local.set({ tracked });
  }));
}

function track(id, data) {
  return editTracked((tracked) => { tracked[id] = { ...data, added: Date.now() }; });
}

let polling = false;

async function poll() {
  if (polling) return;
  polling = true;
  try {
    for (let i = 0; i < 400; i++) {             // max. ~20 Min am Stück, danach übernimmt der Alarm
      const active = await pollOnce();
      await pollAlarm(active);
      if (!active) break;
      await new Promise((r) => setTimeout(r, 3000));
    }
  } catch (e) {
    console.warn("Abfrage fehlgeschlagen:", e);
  } finally {
    polling = false;
  }
}

// Alarm alle 30 s nur, solange Aufträge laufen/warten (oder verfolgte bei nicht erreichbarem Server) – sonst alle 5 Min
// (z. B. für Nacht-Aufträge, die später starten). Neu angelegt wird er nur, wenn sich der Takt ändert.
async function pollAlarm(busy) {
  const period = busy ? 0.5 : 5;
  const a = await chrome.alarms.get("poll");
  if (a?.periodInMinutes !== period) await chrome.alarms.create("poll", { periodInMinutes: period });
}

async function pollOnce() {
  let jobs;
  try {
    jobs = await api("/api/jobs", { timeout: 8000 });
  } catch {
    showBadge([]);
    const { tracked = {} } = await chrome.storage.local.get("tracked");
    await pollAlarm(Object.keys(tracked).length > 0);
    return false;
  }
  const active = jobs.filter((j) => j.status === "running" || j.status === "queued");
  showBadge(active);

  const { tracked = {} } = await chrome.storage.local.get("tracked");
  const s = await getSettings();
  const gone = [];
  for (const [id, tk] of Object.entries(tracked)) {
    const j = jobs.find((x) => x.id === id);
    if (!j) {
      if (Date.now() - tk.added > 86400000) gone.push(id);
      continue;
    }
    if (j.status === "finished") {
      if (s.notify) notify("done-" + id, t("Download fertig ✓"), j.title, j.files.length && !tk.saveToPc && t("Auf diesen PC speichern"));
      if (tk.saveToPc) await saveToPc(j);
      gone.push(id);
    } else if (j.status === "error") {
      if (s.notify) {
        const offer = wantsLogin(j.url, j.error) && !(await loginStates(j.owner))[loginSite(j.url)];
        notify((offer ? "login-" : "err-") + id, t("Download fehlgeschlagen"), `${j.title}\n${t(j.error)}`,
          offer && t(`${LOGIN_SITES[loginSite(j.url)].name}-Anmeldung mitgeben`));
      }
      gone.push(id);
    } else if (j.status === "cancelled") {
      gone.push(id);
    }
  }
  if (gone.length) await editTracked((tr) => { for (const id of gone) delete tr[id]; });
  return active.length > 0;
}

// Badge: Anzahl laufender Downloads, bei genau einem der Fortschritt in %; Tooltip listet die Aufträge.
function showBadge(active) {
  const pct = active.length === 1 && active[0].status === "running" && active[0].percent;
  chrome.action.setBadgeBackgroundColor({ color: "#3d6af2" });
  chrome.action.setBadgeText({ text: pct ? Math.floor(pct) + "%" : active.length ? String(active.length) : "" });
  const lines = active.slice(0, 5).map((j) => `${j.status === "running" ? Math.floor(j.percent || 0) + " %" : t("Wartet")} · ${j.title}`);
  if (active.length > 5) lines.push(t(`+ ${active.length - 5} weitere`));
  chrome.action.setTitle({ title: [chrome.i18n.getMessage("actionTitle"), ...lines].join("\n") });
}

async function saveToPc(job) {
  for (let i = 0; i < job.files.length; i++) {
    if (!job.files[i].exists) continue;
    try {
      await chrome.downloads.download({ url: await fileUrl(job.id, i), filename: job.files[i].name.replace(/[\\/:*?"<>|]/g, "_"), conflictAction: "uniquify" });
    } catch (e) {
      notify("err-" + Date.now(), t("Speichern fehlgeschlagen"), `${job.files[i].name}\n${t(e.message)}`);
    }
  }
}

function notify(id, title, message, button = "") {
  chrome.notifications.create(id, {
    type: "basic", iconUrl: "icons/icon128.png", title, message: message || "",
    buttons: button ? [{ title: button }] : [],
    priority: 0,
  });
}

chrome.notifications.onButtonClicked.addListener(async (nid) => {
  if (nid.startsWith("login-")) { chrome.notifications.clear(nid); return openWindow({ view: "profile", open: "logins" }); }
  if (!nid.startsWith("done-")) return;
  try {
    const job = await api("/api/jobs/" + nid.slice(5));
    await saveToPc(job);
  } catch (e) { notify("err-" + Date.now(), t("Speichern fehlgeschlagen"), t(e.message)); }
  chrome.notifications.clear(nid);
});

// Klick auf „Download fertig“ öffnet die Mediathek
chrome.notifications.onClicked.addListener(async (nid) => {
  chrome.notifications.clear(nid);
  if (nid.startsWith("done-")) chrome.tabs.create({ url: await libraryUrl() });
  if (nid.startsWith("login-")) openWindow({ view: "profile", open: "logins" });
});

chrome.alarms.get("poll").then((a) => a || chrome.alarms.create("poll", { periodInMinutes: 5 })).catch(() => {});
chrome.alarms.onAlarm.addListener((a) => { if (a.name === "poll") { poll(); selfUpdate(); loginSync({ onlyWaiting: true }); } });

// ------------------------------------------------------------------------
// Nachrichten von Popup und YouTube-Skript
// ------------------------------------------------------------------------

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    try {
      switch (msg.type) {
        case "presets":
          return reply({ ok: true, presets: await allPresets(), summary: shortSummary(presetOptions((await getSettings()).defaults, null)) });
        case "colls": {                                   // für das Menü der Knöpfe; ältere Server kennen das nicht
          const r = await api("/api/collections", { timeout: 6000 }).catch(() => null);
          return reply({ ok: true, colls: r && [{ id: "favs", name: "Favoriten", count: r.favs }, ...r.collections], coll: await getColl() });
        }
        case "setColl":
          await setColl(msg.coll ? { id: String(msg.coll.id), name: String(msg.coll.name) } : null);
          return reply({ ok: true });
        case "quick": {
          const preset = msg.presetId ? (await allPresets()).find((p) => p.id === msg.presetId) || null : null;
          const job = await quickQueue(msg.url, preset, { title: msg.title }, sender.tab?.id, msg.options || {});
          return reply({ ok: true, job });
        }
        case "queue":
          return reply({ ok: true, job: await queueJob(msg.options) });
        case "openCustom":
          await openOptionsWindow(msg.url, sender.tab?.id, msg.cut);
          return reply({ ok: true });
        case "track":
          await track(msg.id, { saveToPc: !!msg.saveToPc, title: msg.title });
          poll();
          return reply({ ok: true });
        case "loginSync":
          await loginSync({ site: loginSite(msg.url) || "-" });
          return reply({ ok: true });
        case "selfUpdate":
          return reply({ ok: await selfUpdate(true) });
        case "poll":
          poll();
          return reply({ ok: true });
        default:
          return reply({ ok: false, error: "Unbekannte Nachricht" });
      }
    } catch (e) {
      reply({ ok: false, error: e.message });
    }
  })();
  return true;
});
