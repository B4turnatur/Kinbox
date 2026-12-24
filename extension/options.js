import { folderVersion, newer, icon, syncLook, api, serverBase, getSettings, saveSettings, normalizeUrl, BUILTIN_PRESETS, DEFAULT_OPTIONS, DEFAULT_SETTINGS, escapeHtml, userPic, libraryUrl, fmtBytes, presetOptions, sanitizeImport, presetIcon } from "./lib/common.js";

const $ = (s) => document.querySelector(s);
let settings;
let isAdminUser = true;

init();

async function init() {
  settings = await getSettings();
  $("#serverUrl").value = settings.serverUrl;
  $("#serverUrl2").value = settings.serverUrl2;
  $("#token").value = settings.token;
  $("#showYoutubeButton").checked = settings.showYoutubeButton;
  $("#notify").checked = settings.notify;
  $("#showSocialButtons").checked = settings.showSocialButtons;
  $("#socialPos").value = settings.socialPos;
  $("#socialPos").addEventListener("change", (e) => saveSettings({ socialPos: e.target.value }));
  const sites = [...document.querySelectorAll("#socialSites input")];
  for (const c of sites) c.checked = !(settings.socialOff || []).includes(c.value);
  $("#socialSites").addEventListener("change", () => saveSettings({ socialOff: sites.filter((c) => !c.checked).map((c) => c.value) }));
  // Menü ▾ am Knopf kann Position/Seiten ändern – Anzeige aktuell halten
  chrome.storage.onChanged.addListener((c, area) => {
    if (area !== "sync") return;
    if (c.socialPos) $("#socialPos").value = c.socialPos.newValue;
    if (c.socialOff) for (const x of sites) x.checked = !c.socialOff.newValue.includes(x.value);
  });
  renderPresets();
  await renderLook();
  pages();
  if (!globalThis.KinboxApp) selfPanel();
  if (settings.serverUrl) test(false);

  $("#test").addEventListener("click", () => test(true));
  for (const id of ["showYoutubeButton", "showSocialButtons", "notify"]) {
    $("#" + id).addEventListener("change", (e) => saveSettings({ [id]: e.target.checked }));
  }
  $("#shortcuts").addEventListener("click", (e) => { e.preventDefault(); chrome.tabs.create({ url: "chrome://extensions/shortcuts" }); });
  $("#saveServer").addEventListener("click", saveServer);
  $("#update").addEventListener("click", updateYtdlp);
  $("#openLibrary").addEventListener("click", async () => chrome.tabs.create({ url: await libraryUrl() }));
  $("#famLink").addEventListener("click", async (e) => { e.preventDefault(); chrome.tabs.create({ url: await libraryUrl() }); });
  $("#saveCleanup").addEventListener("click", saveCleanup);
  $("#runCleanup").addEventListener("click", runCleanup);
  $("#resetDefaults").addEventListener("click", async () => {
    await saveSettings({ defaults: structuredClone(DEFAULT_OPTIONS) });
    flash($("#resetDefaults"), "Zurückgesetzt ✓");
  });
  $("#export").addEventListener("click", exportSettings);
  $("#import").addEventListener("click", () => $("#importFile").click());
  $("#importFile").addEventListener("change", importSettings);
}

function result(el, ok, html) {
  el.className = "result " + (ok ? "ok" : "bad");
  el.innerHTML = html;
}

async function test(save) {
  const url = normalizeUrl($("#serverUrl").value);
  const url2 = normalizeUrl($("#serverUrl2").value);
  const token = $("#token").value.trim();
  $("#serverUrl").value = url;
  $("#serverUrl2").value = url2;
  if (save) {
    settings.serverUrl = url; settings.serverUrl2 = url2; settings.token = token;
    await saveSettings({ serverUrl: url, serverUrl2: url2, token });
  }
  if (!url) return result($("#testResult"), false, "Bitte die Adresse des Servers eintragen.");
  $("#testResult").className = "result ok";
  $("#testResult").textContent = "Verbinde …";
  try {
    const via = url2 && (await serverBase({ serverUrl: url, serverUrl2: url2 }, true)) === url2;
    const p = await api("/api/ping", { settings: { serverUrl: url, serverUrl2: url2, token }, timeout: 8000 });
    const y = (v) => (v ? `<span class="yes">✓ ${v === true ? "vorhanden" : escapeHtml(v)}</span>` : `<span class="no">✗ fehlt</span>`);
    const who = p.user ? `<div style="display:flex;align-items:center;gap:10px;margin-top:8px"><span style="position:relative;overflow:hidden;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font-size:19px;background:${escapeHtml(p.user.color)}">${escapeHtml(p.user.avatar)}${userPic(p.user, via ? url2 : url)}</span><span>Angemeldet als <b>${escapeHtml(p.user.name)}</b>${p.is_admin ? " (Admin)" : ""}</span></div>` : "";
    result($("#testResult"), true, `<b>Verbunden!</b>${via ? " (über die Unterwegs-Adresse)" : ""}${who}
<details class="tech" style="margin-top:10px"><summary class="prow"><span class="t">Technische Angaben</span><svg class="i go"><use href="icons.svg#chevron"/></svg></summary><div class="check">
  <b>yt-dlp</b><span>${escapeHtml(p.ytdlp)}</span>
  <b>ffmpeg</b>${y(p.ffmpeg)}
  <b>JavaScript</b>${y(p.js_runtime)}
  <b>Ordner</b><span>${escapeHtml(p.download_dir)}</span>
  <b>Cookies</b><span>${p.cookies ? "eingerichtet" : "keine (optional)"}</span>
</div></details>${!p.ffmpeg ? "<p>ffmpeg fehlt: install.bat erneut ausführen oder <code>winget install Gyan.FFmpeg</code>.</p>" : ""}${!p.js_runtime ? "<p>Ohne deno klappt YouTube oft nicht: <code>winget install DenoLand.Deno</code>, danach Server neu starten.</p>" : ""}`);
    const look = await syncLook(p.user);
    if (look) { Object.assign(settings, look); markLook(); }
    $("#serverPanel").hidden = p.user ? !p.is_admin : false;
    $("#libRow").hidden = false;
    $("#downloadDir").value = p.download_dir;
    $("#maxParallel").value = String(p.max_parallel);
    fillCleanup(p);
  } catch (e) {
    let hint = "";
    if (e.status === 401 && !token && !globalThis.KinboxApp) hint = "Die Adresse stimmt. Klick jetzt oben im Browser auf das Kinbox-Symbol, dann auf „Profil“ und wähle dein Profil aus.";
    else if (e.status === 401) hint = "Der Token stimmt nicht. Kopiere ihn aus dem Server-Fenster oder lass dir einen neuen Einladungslink schicken.";
    else if (e.status === 0) hint = "Prüfe: Läuft start.bat auf dem Server? Stimmt die IP? Ist Port 8765 in der Windows-Firewall freigegeben (install.bat als Admin)?";
    result($("#testResult"), false, `<b>${escapeHtml(e.message)}</b><br>${hint}`);
    $("#serverPanel").hidden = true;
    $("#cleanupPanel").hidden = true;
  }
}

function fillCleanup(p) {
  if (!p.cleanup) return;          // alter Server ohne diese Funktion
  $("#cleanupPanel").hidden = false;
  $("#cAfter").checked = !!p.cleanup.after_pc_download;
  $("#cDays").value = p.cleanup.max_age_days || 0;
  $("#cGb").value = p.cleanup.max_size_gb || 0;
  const admin = p.user ? p.is_admin : true;
  $("#nightBox").hidden = !admin;
  document.querySelectorAll(".nightField").forEach((f) => (f.hidden = !admin));
  isAdminUser = admin;
  $("#nStart").value = (p.night?.start || "01:00").padStart(5, "0");
  $("#nEnd").value = (p.night?.end || "07:00").padStart(5, "0");
  renderLib(p.library, p.cleanup_log);
}

function renderLib(lib, log) {
  if (lib) $("#libStats").innerHTML = `<b>Mediathek:</b> ${lib.count} Dateien · ${fmtBytes(lib.size) || "0 B"}`;
  $("#cleanLog").innerHTML = (log || []).map((l) =>
    `${new Date(l.time * 1000).toLocaleString()} – ${escapeHtml(l.name)} (${fmtBytes(l.size)}) · ${escapeHtml(l.reason)}`).join("<br>");
}

async function saveCleanup() {
  try {
    const body = { cleanup: { after_pc_download: $("#cAfter").checked, max_age_days: +$("#cDays").value || 0, max_size_gb: +$("#cGb").value || 0 } };
    if (isAdminUser) body.night = { start: $("#nStart").value || "01:00", end: $("#nEnd").value || "07:00" };
    const p = await api("/api/settings", { method: "POST", body });
    const c = p.cleanup, parts = [];
    if (c.after_pc_download) parts.push(t("nach dem Laden aufs Gerät"));
    if (+c.max_age_days) parts.push(t(`nach ${c.max_age_days} Tagen`));
    if (+c.max_size_gb) parts.push(t(`ab ${c.max_size_gb} GB`));
    result($("#cleanupResult"), true, parts.length ? `Gespeichert. Automatisch löschen: ${escapeHtml(parts.join(" · "))}` : "Gespeichert. Automatisches Aufräumen ist aus.");
  } catch (e) { result($("#cleanupResult"), false, escapeHtml(e.message)); }
}

async function runCleanup() {
  try {
    const r = await api("/api/cleanup/run", { method: "POST" });
    result($("#cleanupResult"), true, r.removed ? `${r.removed} Dateien gelöscht.` : "Nichts zu löschen – alles innerhalb deiner Regeln.");
    renderLib(r.library, r.cleanup_log);
  } catch (e) { result($("#cleanupResult"), false, escapeHtml(e.message)); }
}

async function saveServer() {
  try {
    const p = await api("/api/settings", { method: "POST", body: { download_dir: $("#downloadDir").value.trim(), max_parallel: Number($("#maxParallel").value) } });
    result($("#serverResult"), true, `Gespeichert. Ordner: ${escapeHtml(p.download_dir)} · parallel: ${p.max_parallel}`);
  } catch (e) {
    result($("#serverResult"), false, escapeHtml(e.message));
  }
}

async function updateYtdlp() {
  const b = $("#update");
  b.disabled = true;
  b.textContent = "Aktualisiere … (kann dauern)";
  try {
    const r = await api("/api/update", { method: "POST", timeout: 320000 });
    result($("#serverResult"), r.ok, `${r.ok ? "Aktuell" : "Update fehlgeschlagen"}: yt-dlp ${escapeHtml(r.ytdlp)}<br><small class="muted">${escapeHtml(r.output)}</small>`);
  } catch (e) {
    result($("#serverResult"), false, escapeHtml(e.message));
  } finally {
    b.disabled = false;
    b.textContent = "yt-dlp aktualisieren";
  }
}

function describe(o) {
  if (o.mode === "audio") return `Audio · ${(o.audioFormat || "mp3").toUpperCase()}${o.audioBitrate && !["flac", "wav", "best"].includes(o.audioFormat) ? " " + o.audioBitrate + " kbps" : ""}`;
  if (o.mode === "thumbnail") return "Vorschaubild";
  if (o.convert?.type === "gif") return "Video → GIF";
  if (o.convert?.type === "small") return `Video → max. ${o.convert.targetMB} MB`;
  return `Video · ${o.quality === "best" || !o.quality ? t("beste Qualität") : o.quality + "p"} · ${(o.container || "mp4").toUpperCase()}`;
}

function renderPresets() {
  const list = $("#presetList");
  const own = settings.presets.map((p) => `
      <div class="pitem">${presetIcon("star")}
        <div class="n" translate="no">${escapeHtml(p.name)}<div class="d">${describe(presetOptions(null, p))}</div></div>
        <div class="row" style="gap:6px"><button class="act" data-default="${p.id}">Als Standard</button>
        <button class="act" data-rename="${p.id}">Umbenennen</button>
        <button class="act danger" data-del="${p.id}">Löschen</button></div>
      </div>`).join("") || `<div class="muted">Noch nichts gemerkt.</div>`;
  // Die eingebauten Vorlagen stehen im Menü der Knöpfe auf Webseiten – die gibt es in der App nicht
  list.innerHTML = own + (globalThis.KinboxApp ? "" : `<h2 style="margin:12px 0 0">Vorlagen für die Knöpfe auf Webseiten</h2>` +
    BUILTIN_PRESETS.map((p) => `
      <div class="pitem">${presetIcon(p.icon)}
        <div class="n">${escapeHtml(p.name)}<div class="d">${t("Eingebaut")} · ${describe(p.options)}</div></div>
        <label class="switch small" title="Anzeigen"><input type="checkbox" data-builtin="${p.id}" ${settings.hiddenBuiltins.includes(p.id) ? "" : "checked"}><span></span></label>
      </div>`).join(""));

  list.onchange = async (e) => {
    const id = e.target.dataset.builtin;
    if (!id) return;
    const set = new Set(settings.hiddenBuiltins);
    e.target.checked ? set.delete(id) : set.add(id);
    settings.hiddenBuiltins = [...set];
    await saveSettings({ hiddenBuiltins: settings.hiddenBuiltins });
  };
  list.onclick = async (e) => {
    const el = e.target;
    if (el.dataset.del) {
      settings.presets = settings.presets.filter((p) => p.id !== el.dataset.del);
      await saveSettings({ presets: settings.presets });
    } else if (el.dataset.rename) {
      const p = settings.presets.find((x) => x.id === el.dataset.rename);
      const name = prompt(t("Neuer Name:"), p.name);
      if (!name) return;
      p.name = name.trim();
      await saveSettings({ presets: settings.presets });
    } else if (el.dataset.default) {
      const p = settings.presets.find((x) => x.id === el.dataset.default);
      await saveSettings({ defaults: presetOptions(null, p) });
      flash(el, "✓ Standard");
      return;
    } else return;
    renderPresets();
  };
}

let design = null;
const markLook = () => design?.draw();
async function renderLook() {
  if (globalThis.KinboxApp) return;                        // in der App steht das Design auf der Profil-Seite der Mediathek
  const { designUi } = await import("./lib/shell.js");
  design = designUi($("#design"), () => settings);
}

// ---- Erweiterung aktualisieren (lib/selfup.js): einmal den Ordner zeigen, danach ein Klick
async function selfPanel() {
  const { savedDir, saveDir, mayWrite, isOwnDir, install } = await import("./lib/selfup.js");
  const have = chrome.runtime.getManifest().version, go = $("#selfGo"), res = $("#selfResult");
  const canPick = typeof showDirectoryPicker === "function";   // Brave schaltet die Ordnerauswahl ab Werk ab
  let dir = await savedDir(), ping = null, disk = "";
  const say = (ok, text) => { result(res, ok, ""); res.textContent = text; };
  async function draw() {
    disk = await folderVersion();
    const there = newer(disk, have) === 1, news = there || newer(ping?.extension, have) === 1;
    $("#selfState").textContent = `${t("Installiert")}: ${have}` + (news ? ` · ${t("Neu")}: ${there ? disk : ping.extension}` : ping ? ` · ${t("Du hast die neueste Version.")}` : "");
    $("#selfOff").hidden = canPick || there;
    $("#selfSetup").hidden = !!dir || there || !canPick;
    $("#selfDir").hidden = !dir || there || !canPick;
    $("#selfTip").hidden = !dir || there || !canPick || await mayWrite(dir);
    go.hidden = !!dir && !news && canPick;
    go.textContent = there ? "Jetzt neu starten" : !canPick ? "Schalter öffnen" : dir ? "Jetzt aktualisieren" : "Ordner auswählen";
  }
  async function choose() {
    const d = await showDirectoryPicker({ id: "kinbox-erweiterung", mode: "readwrite" });
    if (!await isOwnDir(d)) return say(false, "Das ist nicht der Ordner, aus dem diese Erweiterung geladen ist."), false;
    await saveDir(d); dir = d;
    say(true, "Ordner gemerkt.");
    return true;
  }
  async function update() {
    if (!await mayWrite(dir, true)) return say(false, "Ohne die Erlaubnis von Chrome kann sie ihre Dateien nicht austauschen.");
    if (!await isOwnDir(dir)) { dir = null; await draw(); return say(false, "Der gemerkte Ordner passt nicht mehr – bitte noch einmal auswählen."); }
    await install(dir, ping.version, (s) => say(true, s));
    say(true, "Fertig – startet neu …");
    restart();
  }
  async function restart() { await chrome.storage.local.set({ selfShow: true }); chrome.runtime.reload(); }
  const guard = (fn) => async () => {
    go.disabled = $("#selfDir").disabled = true;
    try { await fn(); } catch (e) { if (e.name !== "AbortError") say(false, t(e.message)); } finally { go.disabled = $("#selfDir").disabled = false; draw(); }   // AbortError = Auswahl abgebrochen
  };
  go.onclick = guard(async () => {
    if (newer(disk, have) === 1) return restart();
    if (!canPick) return chrome.tabs.create({ url: "chrome://flags/#file-system-access-api" });
    if (!dir) { if (await choose() && newer(ping?.extension, have) === 1) await update(); return; }
    await update();
  });
  $("#selfDir").onclick = guard(choose);
  try { ping = await api("/api/ping", { timeout: 8000 }); } catch {}
  draw();
}

// Am PC: Menü links (Kino: oben), jeder Bereich eine eigene Seite. In der App macht das app.js.
const PAGES = [["connPanel", "plug", "Verbindung"], ["lookPanel", "palette", "Design"], ["behaviorPanel", "video", "Knöpfe und Hinweise"],
  ["presetPanel", "star", "Gemerkte Auswahl"], ["selfPanel", "update", "Aktualisierung"], ["cleanupPanel", "eraser", "Aufräumen"], ["serverPanel", "server", "Server"]];
function pages() {
  if (globalThis.KinboxApp) return;
  const nav = document.createElement("nav");
  nav.className = "onav";
  nav.innerHTML = PAGES.map(([id, ic, name]) => `<button data-p="${id}">${icon(ic)}<span>${name}</span></button>`).join("");
  document.querySelector("h1").after(nav);
  const show = () => {
    const free = (id) => PAGES.some(([x]) => x === id) && !$("#" + id).hidden, want = location.hash.slice(1), id = free(want) ? want : "connPanel";
    for (const [x] of PAGES) $("#" + x).classList.toggle("off", x !== id);
    for (const b of nav.children) { b.hidden = $("#" + b.dataset.p).hidden; b.setAttribute("aria-current", b.dataset.p === id ? "page" : "false"); }
  };
  nav.onclick = (e) => { const b = e.target.closest("[data-p]"); if (b) { history.replaceState(null, "", "#" + b.dataset.p); show(); scrollTo(0, 0); } };
  addEventListener("hashchange", show);
  const mo = new MutationObserver(show);                   // Aufräumen und Server erscheinen erst, wenn die Verbindung steht
  for (const [x] of PAGES) mo.observe($("#" + x), { attributes: true, attributeFilter: ["hidden"] });
  show();
}

function flash(el, text) {
  const old = el.textContent;
  el.textContent = text;
  setTimeout(() => (el.textContent = old), 1500);
}

async function exportSettings() {
  const s = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  delete s.token;
  const blob = new Blob([JSON.stringify(s, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "kinbox-einstellungen.json";
  a.click();
}

async function importSettings(e) {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const allowed = sanitizeImport(JSON.parse(await f.text()));
    if (!Object.keys(allowed).length) throw new Error();
    await saveSettings(allowed);
    location.reload();
  } catch {
    alert(t("Die Datei konnte nicht gelesen werden."));
  } finally {
    e.target.value = "";
  }
}
