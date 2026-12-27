// Rahmen des Erweiterungs-Fensters am PC: Reiter mit gleitender Markierung, kleine Mediathek, Profilseite, Design-Auswahl.
// Nur im Browser geladen – in der Android-App übernehmen Leiste (NavBar.kt) und Mediathek diese Aufgaben.
// Aussehen: shell.css unter [data-layout] (side = Leiste, kino = Kino, legacy = Legacy; kommt aus dem Profil auf dem Server).
import {
  api, getSettings, saveSettings, serverBase, libraryUrl, escapeHtml, userPic, icon, fmtTime, fmtBytes, ACCENTS, newer, folderVersion,
} from "./common.js";
import { LOGIN_SITES, loginStates, loginOn, loginOff } from "./logins.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const EASE = "cubic-bezier(.45, .05, .25, 1)";           // wie das Schieben im Kino der Webseite (dieselbe Kurve in shell.css)
const TAGS_END = /(?:\s*#[\p{N}_]*\p{L}[\p{L}\p{N}_]*)+\s*$/u;
const shortTitle = (e) => { const x = String(e.title || e.name || ""); return x.replace(TAGS_END, "").trim() || x; };

export const avatarHtml = (u, base, cls = "") =>
  `<span class="av ${cls}" style="--c:${escapeHtml(u.color || "#3d6af2")}">${escapeHtml(u.avatar || "🙂")}${userPic(u, base)}</span>`;

// ---- Reiter -------------------------------------------------------------

let ghost = null, turning = null;
/** Markierung vom alten zum neuen Reiter gleiten lassen; change() schaltet dazwischen die Ansicht um */
export function turn(from, to, change) {
  const nav = $("#tabs"), tab = (v) => $(`[data-view="${v}"]`, nav), old = (ghost || tab(from))?.getBoundingClientRect();
  const kino = document.documentElement.dataset.layout === "kino", order = $$(".tab", nav).map((b) => b.dataset.view);
  const dir = order.indexOf(to) > order.indexOf(from) ? 1 : -1;
  ghost?.remove(); ghost = null; nav.classList.remove("gliding");
  if (calm.matches) return change();
  if (kino && document.startViewTransition) {
    const root = document.documentElement;
    root.style.setProperty("--turn", dir); root.classList.add("kb-turn");
    const tr = turning = document.startViewTransition(() => { change(); glide(nav, old, tab(to), 520); });
    tr.ready.catch(() => {});
    tr.finished.catch(() => {}).then(() => { if (turning === tr) { turning = null; root.classList.remove("kb-turn"); } });
    return;
  }
  change();
  glide(nav, old, tab(to), 380);
  for (const el of $$("body > .view:not([hidden]), body > .actionbar:not([hidden])"))
    el.animate([{ opacity: 0, transform: "translateY(22px)" }, { opacity: 1, transform: "none" }], { duration: 340, easing: "cubic-bezier(.2, .8, .2, 1)" });
}
function glide(nav, old, el, duration) {
  const now = el?.getBoundingClientRect(), o = nav.getBoundingClientRect();
  if (!old?.width || !now?.width) return;
  const at = (b) => ({ left: b.left - o.left + "px", top: b.top - o.top + "px", width: b.width + "px", height: b.height + "px" });
  const g = ghost = Object.assign(document.createElement("i"), { className: "navglide" });
  nav.append(g); nav.classList.add("gliding");
  const end = () => { g.remove(); if (ghost === g) { ghost = null; nav.classList.remove("gliding"); } };
  g.animate([at(old), at(now)], { duration, easing: EASE, fill: "both" }).finished.then(end, end);
}

// ---- Start --------------------------------------------------------------

let ctx;   // { settings(), toast(text, err), reload() } aus popup.js
export function initShell(c) {
  ctx = c;
  // „Anderer Link“: im Kino liegt das Feld über dem Bild und erscheint erst auf Wunsch
  const link = document.createElement("button");
  link.className = "icon-btn"; link.id = "linkBtn"; link.title = "Anderen Link einfügen"; link.setAttribute("aria-label", link.title);
  link.innerHTML = icon("clipboard");
  link.onclick = () => { if (document.body.classList.toggle("linkopen")) { $("#url").focus(); $("#url").select(); } };
  $(".topbar .status").before(link);
  $("#url").addEventListener("change", () => document.body.classList.remove("linkopen"));
  $("#url").addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("linkopen")) { e.preventDefault(); document.body.classList.remove("linkopen"); } });
  $("#status").addEventListener("click", () => $('.tab[data-view="profile"]').click());
  // „Auf diesen PC“ als normale Zeile bei den Optionen statt über dem großen Knopf
  const pc = $("[data-bind=saveToPc]").parentElement;
  pc.classList.remove("small"); pc.classList.add("more");
  $("span", pc).insertAdjacentHTML("afterend", icon("download"));
  $("#moreBtn").before(pc);
  bindColl(pc);
  $("#trimCard").classList.add("more"); pc.before($("#trimCard"));   // Zuschneiden direkt sichtbar statt unter „Mehr Optionen“
  $("#trimCard").addEventListener("toggle", () => { if ($("#trimCard").open) $("#trimCard").scrollIntoView({ block: "start", behavior: calm.matches ? "auto" : "smooth" }); });
  pc.insertAdjacentHTML("beforebegin", `<label class="switch more" id="subRow" hidden><input type="checkbox"><span></span>${icon("refresh")}<div><b></b><small></small></div></label>`);
  $("#subRow input").addEventListener("change", (e) => toggleSub(e.target));
  for (const v of $$(".view")) v.addEventListener("scroll", () => { if (!v.hidden) document.body.classList.toggle("scrolled", v.scrollTop > 6); }, { passive: true });
  let t; $("#libQ").addEventListener("input", () => { clearTimeout(t); t = setTimeout(drawLib, 120); });
  $("#libGrid").addEventListener("click", (e) => { const b = e.target.closest("[data-id]"); if (b) play(b.dataset.id); });
  $("#player").addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closePlayer(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#player").hidden) { e.preventDefault(); closePlayer(); } });
  bindProfile();
}

/** Nach /api/ping: Bild oben und Profilseite füllen (user = null: nicht verbunden, text = Grund) */
let who = null;
export async function setUser(user, text = "") {
  if (who?.user && user && who.user.id !== user.id) pick(null);   // andere Person, andere Sammlungen
  who = { user, text };
  if (user) { loadColls(); loadSubs(); }
  const base = await serverBase(ctx.settings());
  $("#whoami").innerHTML = user ? avatarHtml(user, base) : `<span class="av none">${icon("user")}</span>`;
  drawProfile(base);
}
/** Kennt der Server die Anmeldungen (ab 4.5)? Sonst bleibt die Zeile im Profil weg. */
let canLogin = false;
export function setLogins(ping) { canLogin = Array.isArray(ping?.logins); drawLogins(); }
/** Neue Version der Erweiterung? Liegt sie schon im Ordner, genügt ein Neustart; sonst (anderer PC) Download anbieten */
export async function updateHint(ping) {
  const have = chrome.runtime.getManifest().version, disk = await folderVersion(), box = $("#updHint");
  const ready = newer(disk, have) === 1, away = !ready && newer(ping.extension, have) === 1;
  box.hidden = !ready && !away;
  if (box.hidden) return;
  box.innerHTML = `<b></b><span></span><button class="act"></button>`;
  $("b", box).textContent = "Neue Version der Erweiterung";
  $("span", box).textContent = ready ? "Sie liegt schon bereit." : "Kinbox holt sie für dich, ganz ohne Zip-Datei.";
  $("button", box).textContent = ready ? "Jetzt neu starten" : "Aktualisieren";
  // eigener Tab: dieses Fenster schließt sich, sobald Chrome nach dem Ordner fragt
  $("button", box).onclick = () => ready ? chrome.runtime.sendMessage({ type: "selfUpdate" }) : chrome.tabs.create({ url: chrome.runtime.getURL("options.html#selfPanel") });
}
/** Einstellungen anderswo geändert (Einstellungs-Tab, Webseite): Aussehen und Profilseite nachziehen */
export function refresh() { globalThis.kbLook(ctx.settings()); drawProfile(); }
export function onView(v) {
  document.body.dataset.view = v;
  document.body.classList.toggle("scrolled", $("#view-" + v).scrollTop > 6);
  if (v !== "library") closePlayer(); else loadLib();
}

// ---- In Sammlung: gleich beim Herunterladen einsortieren ------------------
// Bleibt gewählt, bis der Browser geschlossen wird – so landen mehrere Videos nacheinander in derselben Sammlung.

let colls = null, chosen = null;                          // chosen: { id, name } oder null; „favs“ = Favoriten
export const chosenColl = () => chosen?.id || "";
export const chosenName = () => !chosen ? "" : chosen.id === "favs" ? globalThis.t("Favoriten") : chosen.name;
const session = () => chrome.storage.session;
function pick(c) { chosen = c; session()?.set({ coll: c }); drawColls(); }
async function bindColl(before) {
  before.insertAdjacentHTML("beforebegin", fold("collCard", "folder", "In Sammlung", `<div id="cList"></div>
    <form class="pinrow" id="cNew"><input maxlength="60" placeholder="Neue Sammlung" aria-label="Neue Sammlung" autocomplete="off"><button class="act">Anlegen</button></form>`));
  $("#collCard").classList.add("more"); $("#collCard").hidden = true;
  $("#cList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-c]"); if (!b) return;
    const c = colls.find((x) => x.id === b.dataset.c);
    pick(c ? { id: c.id, name: c.name } : null); $("#collCard").open = false;
  });
  $("#collCard").addEventListener("toggle", () => { if ($("#collCard").open) $("#collCard").scrollIntoView({ block: "start", behavior: calm.matches ? "auto" : "smooth" }); });
  $("#cNew").addEventListener("submit", async (e) => {
    e.preventDefault();
    const i = $("#cNew input"), name = i.value.trim(); if (!name) return i.focus();
    try {
      const c = await api("/api/collections", { method: "POST", body: { name }, settings: ctx.settings() });
      i.value = ""; pick({ id: c.id, name: c.name }); $("#collCard").open = false; loadColls();
    } catch (x) { ctx.toast(x.message, true); }
  });
  try { chosen = (await session()?.get("coll"))?.coll || null; } catch {}
  drawColls();
}
async function loadColls() {
  try {
    const r = await api("/api/collections", { settings: ctx.settings(), timeout: 8000 });
    colls = [{ id: "favs", name: "Favoriten", count: r.favs, ic: "star" }, ...r.collections];
    if (chosen && !colls.some((c) => c.id === chosen.id)) pick(null);   // inzwischen gelöscht
  } catch { colls = null; chosen = null; }                // Server bis 4.2 kennt das nicht: Zeile bleibt weg
  drawColls();
}
function drawColls() {
  const card = $("#collCard"); if (!card) return;
  card.hidden = !colls;
  ctx.changed();
  const em = $("summary em", card);
  em.textContent = chosen ? chosen.name : "keine"; em.classList.toggle("on", !!chosen); em.translate = !chosen || chosen.id === "favs";
  if (!colls) return;
  const line = (id, name, ic, n, own) => `<button type="button" class="prow pick${(chosen?.id || "") === id ? " me" : ""}" data-c="${escapeHtml(id)}">${icon(ic)}<span class="t"${own ? ' translate="no"' : ""}>${escapeHtml(name)}</span><em>${n ?? ""}</em>${(chosen?.id || "") === id ? icon("check").replace('class="i"', 'class="i go"') : ""}</button>`;
  $("#cList").innerHTML = line("", "Keine", "x") + colls.map((c) => line(c.id, c.name, c.ic || "folder", c.count, !c.ic)).join("");
}

// ---- Kanal oder Playlist abonnieren: ein Schalter, neue Videos lädt der Server dann von selbst -----------

let subs = null, offer = null;                            // offer: { urls, name, list, preset }
const subKey = (u) => { try { const x = new URL(u); return (x.hostname.replace(/^(www|m)\./, "") + x.pathname.replace(/\/(videos|featured)?\/?$/, "") + (x.searchParams.get("list") || "")).toLowerCase(); } catch { return ""; } };
const subNow = () => offer && subs?.find((s) => offer.urls.some((u) => subKey(u) === subKey(s.url)));
const PRESET_TEXT = { best: "beste Qualität", 1080: "1080p", 720: "720p", both: "Video + MP3", mp3: "MP3", music: "MP3", flac: "FLAC", whatsapp: "klein" };
export function offerSub(target, preset) { offer = target && { ...target, preset }; drawSub(); }
async function loadSubs() {
  try { subs = (await api("/api/subs", { settings: ctx.settings(), timeout: 8000 })).filter((s) => !s.owner || s.owner === who?.user?.id); } catch { subs = null; }
  drawSub();
}
function drawSub() {
  const row = $("#subRow"); if (!row) return;
  row.hidden = !offer || !subs;
  if (row.hidden) return;
  const on = subNow();
  $("input", row).checked = !!on;
  $("b", row).textContent = offer.list ? "Playlist abonnieren" : "Kanal abonnieren";
  const what = globalThis.t(PRESET_TEXT[on?.preset || offer.preset] || "beste Qualität");
  $("small", row).textContent = [offer.name || on?.name, globalThis.t("neue Videos kommen von selbst"), what].filter(Boolean).join(" · ");
}
async function toggleSub(box) {
  const settings = ctx.settings(), old = subNow();
  box.disabled = true;
  try {
    if (box.checked && !old) {
      await api("/api/subs", { method: "POST", body: { url: offer.urls[0], name: offer.name, preset: offer.preset, from_now: true }, settings });
      ctx.toast("Abonniert – Kinbox schaut jetzt regelmäßig nach");
    } else if (!box.checked && old) {
      await api(`/api/subs/${encodeURIComponent(old.id)}`, { method: "DELETE", settings });
      ctx.toast("Abo beendet – geladene Videos bleiben");
    }
  } catch (e) { ctx.toast(e.message, true); }
  box.disabled = false;
  loadSubs();
}

// ---- Kleine Mediathek ---------------------------------------------------

let lib = null, base = "";
const src = (id, what) => `${base}/api/library/${encodeURIComponent(id)}/${what}?token=${encodeURIComponent(ctx.settings().token)}`;
async function loadLib() {
  if (!ctx.settings().serverUrl) return libNote("Noch kein Server eingerichtet.");
  if (!lib) $("#libGrid").innerHTML = `<div class="ltile wait"></div>`.repeat(6);
  try {
    base = await serverBase(ctx.settings());
    lib = await api("/api/library?scope=home", { timeout: 15000, settings: ctx.settings() });
    drawLib();
  } catch (e) { lib = null; libNote(e.message); }
}
function libNote(text) { $("#libGrid").innerHTML = ""; $("#libHead").hidden = true; $("#libEmpty").hidden = false; $("#libEmpty").textContent = text; }
function drawLib() {
  if (!lib) return;
  const q = $("#libQ").value.trim().toLowerCase();
  const hit = (e) => [e.title, e.name, e.uploader, e.owner_name, ...(e.tags || [])].filter(Boolean).join(" ").toLowerCase().includes(q);
  const list = lib.items.filter((e) => ["video", "audio", "gif", "image"].includes(e.kind) && (!q || hit(e))).slice(0, q ? 40 : 12);
  if (!list.length) return libNote(q ? "Nichts gefunden." : "Noch nichts heruntergeladen.");
  $("#libHead").hidden = !!q; $("#libEmpty").hidden = true;
  $("#libGrid").innerHTML = list.map((e) => {
    const p = lib.pos?.[e.id] && e.duration ? Math.min(100, lib.pos[e.id] / e.duration * 100) : 0;
    const pic = e.kind !== "audio" || e.thumbnail ? `<img src="${escapeHtml(src(e.id, "thumb"))}" loading="lazy" alt="">` : icon("music");
    return `<button class="ltile" data-id="${escapeHtml(e.id)}"><span class="lpic">${pic}${p ? `<u style="--p:${p}%"></u>` : ""}${e.duration ? `<em>${fmtTime(e.duration)}</em>` : ""}</span>
      <b translate="no">${escapeHtml(shortTitle(e))}</b></button>`;
  }).join("");
  for (const im of $$("#libGrid img")) im.addEventListener("error", () => im.remove(), { once: true });
}

let saveT = 0;
function play(id) {
  const e = lib.items.find((x) => x.id === id); if (!e) return;
  const box = $("#player"), url = escapeHtml(src(id, "stream")), poster = escapeHtml(src(id, "thumb"));
  const media = e.kind === "image" || e.kind === "gif" ? `<img src="${url}" alt="">`
    : e.kind === "audio" ? `${e.thumbnail ? `<img src="${poster}" alt="">` : icon("music")}<audio src="${url}" controls autoplay></audio>`
    : `<video src="${url}" poster="${poster}" controls autoplay playsinline></video>`;
  box.innerHTML = `<button class="icon-btn" data-close aria-label="Zurück" title="Zurück">${icon("back")}</button>
    <div class="pstage ${e.kind}">${media}</div>
    <div class="pinfo"><b translate="no">${escapeHtml(shortTitle(e))}</b><small>${escapeHtml([e.uploader, fmtBytes(e.size)].filter(Boolean).join(" · "))}</small></div>
    <button class="prow" data-pc>${icon("download")}<span class="t">Auf diesen PC laden</span>${icon("chevron").replace('class="i"', 'class="i go"')}</button>
    <button class="prow" data-open>${icon("external")}<span class="t">In der Mediathek ansehen</span>${icon("chevron").replace('class="i"', 'class="i go"')}</button>`;
  box.hidden = false;
  $("[data-pc]", box).onclick = () => chrome.downloads.download({ url: src(id, "download"), filename: e.name.replace(/[\\/:*?"<>|]/g, "_"), conflictAction: "uniquify" }).then(() => ctx.toast("Wird auf diesen PC geladen"), (x) => ctx.toast(x.message, true));
  $("[data-open]", box).onclick = async () => chrome.tabs.create({ url: await libraryUrl() });
  const m = $("video, audio", box); if (!m) return;
  // Stelle merken wie der große Player – für alle Geräte dieser Person
  const save = () => { if (!m.duration) return; const s = m.currentTime > m.duration - 5 ? 0 : Math.floor(m.currentTime); lib.pos = { ...lib.pos, [id]: s }; api("/api/library/pos", { method: "POST", body: { id, pos: s }, settings: ctx.settings() }).catch(() => {}); };
  m.addEventListener("loadedmetadata", () => { const at = lib.pos?.[id]; if (at && at < m.duration - 5) m.currentTime = at; }, { once: true });
  m.addEventListener("timeupdate", () => { if (Date.now() - saveT > 5000) { saveT = Date.now(); save(); } });
  m.addEventListener("pause", save);
  m.addEventListener("error", () => ctx.toast("Lässt sich hier nicht abspielen – öffne es in der Mediathek.", true));
}
function closePlayer() {
  const box = $("#player"); if (box.hidden) return;
  $("video, audio", box)?.pause();
  box.hidden = true; box.innerHTML = "";
  drawLib();                                              // Fortschritt auf der Kachel
}

// ---- Profil -------------------------------------------------------------

const row = (id, ic, text, val = "") => `<button class="prow" id="${id}">${icon(ic)}<span class="t">${text}</span><em>${escapeHtml(val)}</em>${icon("chevron").replace('class="i"', 'class="i go"')}</button>`;
const fold = (id, ic, text, inner) => `<details id="${id}"><summary class="prow">${icon(ic)}<span class="t">${text}</span><em></em>${icon("chevron").replace('class="i"', 'class="i go"')}</summary><div class="pbox">${inner}</div></details>`;
const sw = (key, text, ic = "") => `<label class="switch"><input type="checkbox" data-set="${key}"><span></span>${ic && icon(ic)}${text}</label>`;

let look = null;
function bindProfile() {
  $("#profRows").innerHTML = fold("pSwitch", "swap", "Profil wechseln", `<div id="pList"></div>`)
    + fold("pLook", "palette", "Design", `<div id="pDesign"></div>`)
    + fold("pSites", "video", "Knöpfe auf Webseiten", sw("showYoutubeButton", "Unter YouTube-Videos") + sw("showSocialButtons", "Auf TikTok, Instagram, X und Reddit"))
    + fold("pLogins", "key", "Anmeldungen", `<div class="sub">Manche Seiten zeigen Bilder und Videos nur, wenn man angemeldet ist. Hier gibst du Kinbox deine Anmeldung aus diesem Browser mit. Sie bleibt von selbst aktuell.</div>
      ${Object.entries(LOGIN_SITES).map(([k, s]) => `<label class="switch"><input type="checkbox" data-login="${k}"><span></span><div><b translate="no">${s.name}</b><small></small></div></label>`).join("")}
      <div class="sub">Die Anmeldung liegt nur auf deinem Kinbox-Server und gilt nur für dein Profil. Ausschalten oder im Browser abmelden löscht sie dort wieder.</div>`)
    + sw("notify", "Benachrichtigen, wenn fertig", "chat")
    + row("pKeys", "bolt", "Tastenkürzel") + row("pAll", "settings", "Server und alle Einstellungen");
  $("#pAll").onclick = () => chrome.runtime.openOptionsPage();
  $("#pKeys").onclick = () => chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
  look = designUi($("#pDesign"), ctx.settings);
  $("#pSwitch").addEventListener("toggle", () => { if ($("#pSwitch").open) listProfiles(); });
  chrome.storage.onChanged.addListener((c, area) => { if (area === "local" && c.logins) drawLogins(); });
  $("#profRows").addEventListener("change", (e) => {
    if (e.target.dataset.login) return toggleLogin(e.target);
    const k = e.target.dataset.set; if (!k) return;
    ctx.settings()[k] = e.target.checked; saveSettings({ [k]: e.target.checked }); drawProfile();
  });
}
/** Anmeldung einer Seite einschalten – aus einem Klick heraus aufrufen. true = Kinbox hat sie jetzt */
export async function giveLogin(site) {
  const user = who?.user?.id, name = LOGIN_SITES[site].name;
  if (!user || !canLogin) { ctx.toast(user ? "Dafür braucht dein Kinbox-Server erst ein Update" : "Nicht mit Kinbox verbunden", true); return false; }
  try {
    const r = await loginOn(user, site, ctx.settings());
    if (r === "ok") ctx.toast(globalThis.t(`${name}-Anmeldung übernommen`));
    else if (r === "out") { ctx.toast(globalThis.t(`Melde dich im Browser bei ${name} an – Kinbox übernimmt es dann von selbst`)); chrome.tabs.create({ url: `https://www.${LOGIN_SITES[site].domains[0]}/`, active: false }); }
    else ctx.toast("Server nicht erreichbar. Läuft er und stimmt die Adresse?", true);
    return r === "ok";
  } catch (e) { ctx.toast(e.message, true); return false; } finally { drawLogins(); }
}
export const loginGiven = async (site) => !!who?.user && !!(await loginStates(who.user.id))[site];
/** owner: Besitzer eines Auftrags – der Admin sieht auch die der anderen, mitgeben kann er nur seine eigene Anmeldung */
export const canGiveLogin = (owner) => canLogin && !!who?.user && (!owner || owner === who.user.id);
async function toggleLogin(box) {
  const site = box.dataset.login;
  box.disabled = true;
  try {
    if (box.checked) await giveLogin(site);
    else { await loginOff(who.user.id, site, ctx.settings()); ctx.toast("Anmeldung gelöscht"); }
  } catch (e) { ctx.toast(e.message, true); }
  box.disabled = false;
  drawLogins();
}
const LOGIN_TEXT = { ok: "Aktuell", out: "Im Browser nicht angemeldet", wait: "Wird übergeben, sobald der Server erreichbar ist" };
async function drawLogins() {
  const card = $("#pLogins"); if (!card) return;
  card.hidden = !canGiveLogin();
  if (card.hidden) return;
  const st = await loginStates(who.user.id), on = Object.keys(st).filter((k) => st[k]);
  for (const box of $$("[data-login]", card)) {
    const s = st[box.dataset.login], small = $("small", box.parentElement);
    box.checked = !!s; small.textContent = LOGIN_TEXT[s] || ""; small.hidden = !s;
  }
  $("summary em", card).textContent = on.length ? on.map((k) => LOGIN_SITES[k].name).join(", ") : "keine";
}
/** Fenster mit ?open=logins (aus einer Benachrichtigung): die Zeile gleich aufklappen */
export function openLogins() { $("#pLogins").open = true; $("#pLogins").scrollIntoView({ block: "start" }); }
async function drawProfile(b) {
  const s = ctx.settings(), u = who?.user, at = b ?? await serverBase(s);
  $("#profHead").innerHTML = `<span class="avdot ${u ? "on" : "off"}">${u ? avatarHtml(u, at, "xl") : `<span class="av xl none">${icon("user")}</span>`}</span>
    <b translate="no">${escapeHtml(u?.name || "Kinbox")}</b><small>${escapeHtml(u ? "Verbunden" : s.serverUrl && !s.token && who ? "Noch nicht angemeldet – wähle dein Profil" : who?.text || (s.serverUrl ? "Verbinde …" : "Kein Server eingestellt"))}</small>`;
  for (const c of $$("#profRows [data-set]")) c.checked = !!s[c.dataset.set];
  $("#pSwitch").hidden = !s.serverUrl;
  $("#pSwitch .t").textContent = u || s.token ? "Profil wechseln" : "Anmelden";
  if (who && !u && s.serverUrl && !s.token) $("#pSwitch").open = true;      // frisch eingerichtet: Profil antippen statt Token eintippen
  $("#pSites summary em").textContent = s.showYoutubeButton || s.showSocialButtons ? "an" : "aus";
  $("#pLook summary em").textContent = `${LAYOUTS.find(([k]) => k === s.layout)?.[1] || "Seitenleiste"}`;
  look.draw();
  drawLogins();
}
async function listProfiles() {
  const box = $("#pList");
  box.innerHTML = `<div class="sub">Lade …</div>`;
  try {
    const at = await serverBase(ctx.settings()), list = await api("/api/profiles", { settings: ctx.settings(), timeout: 8000 });
    box.innerHTML = list.map((u) => `<button class="prow pick${u.id === who?.user?.id ? " me" : ""}" data-u="${escapeHtml(u.id)}">${avatarHtml(u, at)}<span class="t" translate="no">${escapeHtml(u.name)}</span>${u.id === who?.user?.id ? icon("check") : u.has_pin ? icon("lock") : ""}</button>`).join("");
    box.onclick = (e) => {
      const b = e.target.closest("[data-u]"); if (!b || b.classList.contains("me")) return;
      const u = list.find((x) => x.id === b.dataset.u);
      $("form", box)?.remove();
      if (!u.has_pin) return login(u, "");
      const f = document.createElement("form");
      f.className = "pinrow";
      f.innerHTML = `<input type="password" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="PIN eingeben" aria-label="PIN eingeben"><button class="act">Anmelden</button>`;
      f.onsubmit = (ev) => { ev.preventDefault(); login(u, $("input", f).value); };
      b.after(f); $("input", f).focus();
    };
  } catch (e) { box.innerHTML = `<div class="sub err">${escapeHtml(e.message)}</div>`; }
}
async function login(u, pin) {
  try {
    const r = await api("/api/login", { method: "POST", body: { id: u.id, pin }, settings: ctx.settings() });
    await saveSettings({ token: r.token });
    lib = null; $("#pSwitch").open = false;
    await ctx.reload();
    ctx.toast(globalThis.t(`Angemeldet als ${u.name}`));
  } catch (e) { ctx.toast(e.message, true); const i = $("#pList input"); if (i) { i.value = ""; i.focus(); } }
}

// ---- Design: Aufbau, Stil, Farbe (Profilseite und Einstellungen) ---------

export const LAYOUTS = [
  ["side", "Seitenleiste", `<rect class="a" x="6" y="7" width="8" height="8" rx="2"/><rect class="a" x="6" y="20" width="18" height="5" rx="2.5"/><path d="M6 29h18v4H6zM6 37h18v4H6zM6 49h18v5H6z"/><rect x="30" y="7" width="60" height="26" rx="5"/><path d="M30 38h18v14H30zM51 38h18v14H51zM72 38h18v14H72z"/>`],
  ["kino", "Kino", `<path d="M0 0h96v40H0z"/><rect class="a" x="6" y="5" width="8" height="8" rx="2"/><rect class="a" x="36" y="6" width="24" height="6" rx="3"/><rect class="a" x="6" y="29" width="16" height="6" rx="3"/><path d="M6 44h19v12H6zM28 44h19v12H28zM50 44h19v12H50zM72 44h19v12H72z"/>`],
  ["legacy", "Legacy", `<rect class="a" x="10" y="4" width="5" height="5" rx="1.5"/><path d="M70 4h16v5H70z"/><rect class="a" x="10" y="12" width="12" height="5" rx="2.5"/><path d="M26 12h60v5H26zM0 21h96v17H0zM10 43h17v12H10zM30 43h17v12H30zM50 43h17v12H50zM70 43h16v12H70z"/>`],
];
const STYLES = [["classic", "Klassisch"], ["clean", "Schlicht"], ["paper", "Papier"], ["mono", "Terminal"], ["gradient", "Verlauf"]];
/** get() liefert das Einstellungs-Objekt (wird direkt geändert). Gilt sofort und wandert ins Profil auf dem Server. */
export function designUi(box, get) {
  box.classList.add("design");
  box.innerHTML = `<h3>Aufbau</h3><div class="lays">${LAYOUTS.map(([k, n, svg]) => `<button type="button" class="lay" data-l="${k}"><svg viewBox="0 0 96 60" aria-hidden="true">${svg}</svg><b>${n}</b></button>`).join("")}</div>
    <h3>Stil</h3><div class="looks">${STYLES.map(([k, n]) => `<button type="button" class="look" data-style="${k}"><i></i><i></i><i class="b"></i><b>${n}</b></button>`).join("")}</div>
    <h3>Farbe</h3><div class="accs"></div>
    <div class="sub">Gilt für dein Profil: in der Mediathek, in der App und hier.</div>`;
  const set = (patch) => {
    const s = get();
    Object.assign(s, patch); globalThis.kbLook(s); saveSettings(patch); draw();
    if (s.serverUrl) api("/api/me", { method: "POST", body: { look: { style: s.style, accent: s.accent, accentB: s.accentB, layout: s.layout } }, settings: s }).catch(() => {});
  };
  const colors = globalThis.kbColors($(".accs", box), { accents: ACCENTS, get, preview: (l) => globalThis.kbLook(l), set });
  box.addEventListener("click", (e) => {
    const l = e.target.closest("[data-l]"), st = e.target.closest(".look");
    if (l) set({ layout: l.dataset.l }); else if (st) set({ style: st.dataset.style });
  });
  function draw() {
    const s = get();
    for (const b of $$(".lay", box)) b.setAttribute("aria-pressed", b.dataset.l === s.layout);
    for (const b of $$(".look", box)) { b.classList.toggle("active", b.dataset.style === s.style); b.setAttribute("aria-pressed", b.dataset.style === s.style); }
    colors.draw();
  }
  draw();
  return { draw };
}
