import {
  syncLook, splitError, api, getSettings, saveSettings, allPresets, presetOptions, diffOptions, fileUrl, libraryUrl, isSocial, mediaUrlForTab,
  fmtBytes, fmtTime, parseTime, qualityLabel, youtubeId, playlistId, escapeHtml, userPic, serverBase, cssUrl, icon, presetIcon,
} from "./lib/common.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const params = new URLSearchParams(location.search);
const isWindow = params.get("window") === "1";
if (isWindow) document.body.classList.add("window");
const inApp = !!globalThis.KinboxApp;          // läuft in der Android-App (android/)
const DEVICE = inApp ? "Aufs Handy" : "Auf PC";

let settings;
let opts;                    // aktuelle Optionen (werden an den Server geschickt)
let info = null;             // Antwort von /api/info
let tabId = null;
let tabUrl = "";
let prefill = { title: "", thumbnail: "" };
let trim = { start: null, end: null };
let chapterSel = null;       // Set mit gewählten Kapiteltiteln, null = alle
let playlistMode = "single";
let activePreset = "default";

// ------------------------------------------------------------------------
// Start
// ------------------------------------------------------------------------

init();

async function init() {
  settings = await getSettings();
  opts = structuredClone(settings.defaults);
  await recall();
  if (inApp) $("[data-bind=saveToPc]").parentElement.lastChild.textContent = DEVICE;
  $("#setupHint").hidden = !!settings.serverUrl;

  if (params.get("url")) {
    tabUrl = params.get("url");
    tabId = Number(params.get("tab")) || null;
    if (tabId) {
      try { prefill.title = (await chrome.tabs.get(tabId)).title; } catch { tabId = null; }
    }
  } else {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) { tabUrl = tab.url || ""; tabId = tab.id; prefill.title = tab.title || ""; }
  }
  prefill.title = prefill.title.replace(/^\(\d+\)\s*/, "").replace(/\s*[-–|]\s*YouTube( Music)?$/i, "");
  if (tabId && isSocial(tabUrl) && !params.get("url")) {
    // Auf TikTok & Co. zeigt die Adressleiste oft nicht das Video – das Seiten-Skript weiß es
    // (war der Tab schon vor der Erweiterung offen, wird es nachgeladen)
    const u = await mediaUrlForTab({ id: tabId, url: tabUrl });
    if (u && u !== tabUrl) { tabUrl = u; prefill.title = ""; }
  }
  const yt = youtubeId(tabUrl);
  if (yt) prefill.thumbnail = `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`;

  $("#url").value = /^https?:/.test(tabUrl) ? tabUrl : "";
  bindControls();
  bindTrim();
  bindChapters();
  bindPlaylist();
  bindQueue();
  await renderPresets();
  buildQualities();
  render();
  checkServer();
  if ($("#url").value) loadInfo();
  else showEmpty();
  if (params.get("url") && !inApp) toggleMore(true);          // „Mit Optionen …“ auf YouTube & Co.
  bindClipboard();
  if (params.get("view") === "queue") showView("queue"); else pollJobs();
}

// ------------------------------------------------------------------------
// Optionen <-> Bedienelemente
// ------------------------------------------------------------------------

const getPath = (o, p) => p.split(".").reduce((a, k) => a?.[k], o);
function setPath(o, p, v) {
  const ks = p.split(".");
  let a = o;
  for (const k of ks.slice(0, -1)) a = a[k] ??= {};
  a[ks.at(-1)] = v;
}

// Was wird geladen? Die Kacheln fassen mode + convert.type zusammen.
const kindOf = (o) => o.mode === "audio" ? "music" : o.mode === "thumbnail" ? "image" : { gif: "gif", small: "small" }[o.convert?.type] || "video";
let videoChoice = null;      // Qualität/Format vor „Klein“ – beim Zurückwechseln wieder da
function setKind(kind) {
  const was = kindOf(opts), keys = ["quality", "container", "vcodec"];
  if (was === kind) return;
  if (was === "video") videoChoice = Object.fromEntries(keys.map((k) => [k, opts[k]]));
  opts.mode = { music: "audio", image: "thumbnail" }[kind] || "video";
  opts.convert = { ...opts.convert, type: { small: "small", gif: "gif" }[kind] || "none" };
  if (kind === "small") Object.assign(opts, { quality: "720", container: "mp4", vcodec: "h264" });
  else if (was === "small") Object.assign(opts, videoChoice || Object.fromEntries(keys.map((k) => [k, settings.defaults[k]])));
  changed();
}

// Auswahl merken, solange App bzw. Browser offen sind (Seitenwechsel baut diese Seite jedes Mal neu auf).
// Gilt nur für den Standard, mit dem sie entstanden ist – ein neuer Standard gewinnt.
const memory = {
  async get() { try { return inApp ? JSON.parse(sessionStorage.kbChoice || "null") : (await chrome.storage.session.get("choice")).choice; } catch { return null; } },
  set(v) { try { if (inApp) sessionStorage.kbChoice = JSON.stringify(v); else chrome.storage.session.set({ choice: v }); } catch {} },
};
async function recall() {
  const m = await memory.get();
  if (!m || m.base !== JSON.stringify(settings.defaults)) return;
  opts = m.opts; activePreset = m.preset; videoChoice = m.video;
  if (m.more) toggleMore(true);
}
function remember() {
  memory.set({ base: JSON.stringify(settings.defaults), opts, preset: activePreset, video: videoChoice, more: !$("#more").hidden });
}
function toggleMore(on) {
  $("#more").hidden = !on;
  $("#moreBtn").setAttribute("aria-expanded", on);
}

function bindControls() {
  for (const b of $$("[data-kind]")) b.addEventListener("click", () => setKind(b.dataset.kind));
  $("#moreBtn").addEventListener("click", () => { toggleMore($("#more").hidden); remember(); });
  for (const el of $$("[data-bind]")) {
    const path = el.dataset.bind;
    if (el.matches("input[type=checkbox]")) {
      el.addEventListener("change", () => { setPath(opts, path, el.checked); changed(); });
    } else if (el.matches("input, select")) {
      el.addEventListener("input", () => { setPath(opts, path, el.dataset.type === "number" ? Number(el.value) : el.value); changed(); });
    } else {
      el.addEventListener("click", (e) => {
        const b = e.target.closest("button[data-value]");
        if (!b) return;
        setPath(opts, path, b.dataset.value);
        changed();
      });
    }
  }
  for (const el of $$("[data-bind-multi]")) {
    el.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-value]");
      if (!b) return;
      const path = el.dataset.bindMulti;
      const set = new Set(getPath(opts, path) || []);
      set.has(b.dataset.value) ? set.delete(b.dataset.value) : set.add(b.dataset.value);
      setPath(opts, path, [...set]);
      if (set.size && opts.sponsorblock.mode === "off") opts.sponsorblock.mode = "remove";
      changed();
    });
  }
  $("#url").addEventListener("change", () => { tabUrl = $("#url").value.trim(); prefill = { title: "", thumbnail: "" }; resetPerVideo(); loadInfo(); });
  $("#reload").addEventListener("click", () => { tabUrl = $("#url").value.trim(); loadInfo(true); });
  $("#openSettings").addEventListener("click", () => chrome.runtime.openOptionsPage());
  $("#openLibrary").addEventListener("click", async () => {
    if (!settings.serverUrl) return chrome.runtime.openOptionsPage();
    chrome.tabs.create({ url: await libraryUrl() });
  });
  $("#night").addEventListener("change", () => { opts.when = $("#night").checked ? "night" : "now"; changed(); });
  $("#setupLink").addEventListener("click", (e) => { e.preventDefault(); chrome.runtime.openOptionsPage(); });
  $("#go").addEventListener("click", startDownload);
  bindRename();
  $("#savePreset").addEventListener("click", savePresetDialog);
  for (const tb of $$(".tab")) tb.addEventListener("click", () => showView(tb.dataset.view));
}

function changed() {
  activePreset = null;
  render();
}

function render() {
  for (const el of $$("[data-bind]")) {
    const v = getPath(opts, el.dataset.bind);
    if (el.matches("input[type=checkbox]")) el.checked = !!v;
    else if (el.matches("input, select")) { if (document.activeElement !== el) el.value = v ?? ""; }
    else for (const b of $$("button[data-value]", el)) b.classList.toggle("active", b.dataset.value === String(v));
  }
  for (const el of $$("[data-bind-multi]")) {
    const arr = getPath(opts, el.dataset.bindMulti) || [];
    for (const b of $$("button[data-value]", el)) b.classList.toggle("active", arr.includes(b.dataset.value));
  }
  const kind = kindOf(opts);
  for (const b of $$("[data-kind]")) { b.classList.toggle("active", b.dataset.kind === kind); b.setAttribute("aria-pressed", b.dataset.kind === kind); }
  for (const el of $$("[data-kinds]")) el.hidden = !el.dataset.kinds.split(" ").includes(kind);
  for (const el of $$("[data-show-mode]")) el.hidden = el.dataset.showMode !== opts.mode;
  for (const el of $$("[data-hide-mode]")) el.hidden = el.dataset.hideMode === opts.mode || (el.id === "chapterCard" && !info?.chapters?.length);
  $("#bitrateBox").hidden = ["flac", "wav", "best"].includes(opts.audioFormat);
  $("#night").checked = opts.when === "night";
  for (const b of $$("#presets button")) b.classList.toggle("active", b.dataset.id === activePreset);
  summaries();
  remember();
}

function summaries() {
  drawName();
  const on = (id, text, active) => { const e = $(id); e.textContent = text; e.classList.toggle("on", !!active); };
  const tr = trimRange();
  on("#trimSummary", tr ? `${fmtTime(tr.s)} – ${tr.e == null ? t("Ende") : fmtTime(tr.e)}${lenText(tr)}` : "ganzes Video", !!tr);
  on("#chapterSummary", chapterSel && info?.chapters ? `${chapterSel.size} ${t("von")} ${info.chapters.length}` : "alle", !!chapterSel);
  on("#subsSummary", opts.subs.enabled ? (opts.subs.langs || t("alle")) + (opts.subs.embed && opts.mode === "video" ? " · " + t("eingebettet") : "") : "aus", opts.subs.enabled);
  const sbCats = opts.sponsorblock.categories.length;
  on("#sbSummary", opts.sponsorblock.mode === "off" || !sbCats ? "aus" : `${t(opts.sponsorblock.mode === "remove" ? "entfernen" : "markieren")} · ${sbCats}`, opts.sponsorblock.mode !== "off" && sbCats);
  on("#playlistSummary", { single: "nur dieses Video", all: "ganze Playlist", items: "Auswahl" }[playlistMode], playlistMode !== "single");

  // „Mehr Optionen“ zeigt, was darin eingestellt ist – sonst wirkt etwas Verstecktes unbemerkt mit
  const more = [tr && "Zuschneiden", chapterSel && "Kapitel", opts.subs.enabled && "Untertitel",
    opts.sponsorblock.mode !== "off" && sbCats && "SponsorBlock"].filter(Boolean);
  on("#moreSummary", more.map(t).join(", "), more.length);

  // Zusammenfassung unter dem Button
  const parts = [];
  if (opts.mode === "video") {
    parts.push(opts.quality === "best" ? "Beste Qualität" : qualityLabel(+opts.quality));
    parts.push(opts.container === "auto" ? "Original" : opts.container.toUpperCase());
    const q = info?.qualities?.find((x) => String(x.height) === opts.quality) || (opts.quality === "best" && info?.qualities?.[0]);
    let size = q?.size;
    if (size && tr && info.duration) size *= ((tr.e ?? info.duration) - tr.s) / info.duration;
    if (size && playlistMode === "single" && (opts.convert?.type || "none") === "none") parts.push("~" + fmtBytes(size));
  } else if (opts.mode === "audio") {
    parts.push(opts.audioFormat === "best" ? "Original-Audio" : opts.audioFormat.toUpperCase());
    if (!["flac", "wav", "best"].includes(opts.audioFormat)) parts.push(opts.audioBitrate === "best" ? "VBR" : opts.audioBitrate + " kbps");
  } else parts.push(t("Vorschaubild") + " " + opts.thumbnailFormat.toUpperCase());
  if (tr) parts.push("✂" + lenText(tr).replace(/[()\s]/g, ""));
  if (opts.mode === "video" && opts.convert?.type === "gif") parts.push("→ GIF");
  if (opts.mode === "video" && opts.convert?.type === "small") parts.push(`→ max. ${opts.convert.targetMB} MB`);
  if (opts.mode === "audio" && opts.musicTags) parts.push("Musik-Tags");
  if (opts.mode === "audio" && opts.musicOnly) parts.push("nur Musik");
  if (opts.when === "night") parts.push("nachts");
  if (playlistMode !== "single") parts.push("Playlist");
  $("#goSummary").textContent = parts.map(t).join(" · ");
}

function lenText(tr) {
  const end = tr.e ?? info?.duration;
  return end ? ` (${fmtTime(end - tr.s)})` : "";
}

// ------------------------------------------------------------------------
// Presets
// ------------------------------------------------------------------------

async function renderPresets() {
  const box = $("#presets");
  const presets = await allPresets();
  box.innerHTML = `<button data-id="default">${icon("reset")} Standard</button>` +
    presets.map((p) => `<button data-id="${escapeHtml(p.id)}">${presetIcon(p.icon)} ${escapeHtml(p.name)}</button>`).join("");
  box.onclick = (e) => {
    const b = e.target.closest("button[data-id]");
    if (!b) return;
    opts = presetOptions(settings.defaults, presets.find((x) => x.id === b.dataset.id));
    activePreset = b.dataset.id;
    render();
  };
}

function savePresetDialog() {
  const d = document.createElement("dialog");
  d.className = "card";
  d.style.cssText = "padding:14px;width:340px;border:1px solid var(--line);color:var(--text)";
  d.innerHTML = `
    <b>Aktuelle Einstellungen speichern</b>
    <label class="field" style="margin-top:10px">Name <input id="pName" placeholder="z. B. Musikvideos 4K"></label>
    <label class="switch"><input type="checkbox" id="pDefault"><span></span>Auch als Standard verwenden</label>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px">
      <button class="link" value="cancel" id="pCancel">Abbrechen</button>
      <button class="primary" style="width:auto;padding:8px 16px" id="pSave">Speichern</button>
    </div>`;
  document.body.appendChild(d);
  d.showModal();
  $("#pName", d).focus();
  $("#pCancel", d).onclick = () => d.remove();
  $("#pSave", d).onclick = async () => {
    const name = $("#pName", d).value.trim();
    const makeDefault = $("#pDefault", d).checked;
    const clean = structuredClone(opts);
    // Erst speichern, dann die lokale Liste ändern – schlägt storage.sync fehl (z. B. Kontingent), bleibt alles wie vorher.
    try {
      if (name) {
        const icon = { video: "▶", audio: "♪", thumbnail: "🖼" }[opts.mode];
        const id = "u" + Date.now().toString(36);
        const presets = [...settings.presets, { id, name, icon, options: diffOptions(clean) }];
        await saveSettings({ presets });
        settings.presets = presets;
        activePreset = id;
      }
      if (makeDefault) {
        await saveSettings({ defaults: clean });
        settings.defaults = clean;
      }
    } catch (e) {
      toast(`${t("Speichern fehlgeschlagen")}: ${e.message}`, true);
      return;
    }
    d.remove();
    if (name || makeDefault) {
      await renderPresets();
      render();
      toast(name ? `Preset „${name}" gespeichert` : "Als Standard gespeichert");
    }
  };
  d.addEventListener("close", () => d.remove());
}

// ------------------------------------------------------------------------
// Video-Infos
// ------------------------------------------------------------------------

function showEmpty() {
  showMedia({ title: inApp ? "Was möchtest du laden?" : "Kein Video auf dieser Seite",
    sub: inApp ? "Füge oben einen Link ein oder teile ein Video aus einer anderen App mit Kinbox." : "Öffne ein Video oder füge oben einen Link ein." });
  $("#media").classList.add("empty");
}

function showMedia({ title, sub = "", thumb = "", duration = null, error = "", loading = false }) {
  realTitle = title;
  nameHint = loading || error ? prefill.title || "" : title;
  $("#uploader").textContent = sub;
  $("#thumb").style.backgroundImage = thumb ? `url("${thumb.replace(/"/g, "%22")}")` : "";
  $("#thumb").classList.toggle("none", !thumb);
  $("#duration").textContent = duration ? fmtTime(duration) : "";
  $("#infoError").textContent = splitError(error).short;
  $("#infoError").title = error;
  $("#infoError").hidden = !error;
  $("#media").classList.toggle("loading", loading);
  $("#media").classList.remove("empty");
  $("#reload").hidden = !$("#url").value; $("#paste").hidden = !inApp || !$("#reload").hidden;
  drawName();
}

// ---- Eigener Name: vor dem Laden umbenennen (Stift neben dem Titel). Nur für einzelne Beiträge, nicht für Playlists.
let customName = "", realTitle = "", nameHint = "";
const nameStore = { get() { try { return JSON.parse(sessionStorage.kbName || "{}"); } catch { return {}; } }, set(v) { try { sessionStorage.kbName = JSON.stringify(v); } catch {} } };
const canRename = () => /^https?:\/\//.test($("#url").value.trim()) && playlistMode === "single" && info?.type !== "playlist";
function drawName() {
  if (!canRename()) $("#renameForm").hidden = true;
  const editing = !$("#renameForm").hidden, own = canRename() ? customName : "";
  $(".titlerow").hidden = editing;
  $("#title").textContent = own || realTitle || "—";
  $("#renameBtn").hidden = !canRename();
  $("#renameBtn").classList.toggle("on", !!own);
}
function editName() {
  $("#customName").value = customName || nameHint;
  $("#renameForm").hidden = false;
  drawName();
  $("#customName").focus(); $("#customName").select();
}
function commitName(keep = true) {     // leer oder unverändert = wieder der Name des Originals
  if ($("#renameForm").hidden) return;
  const v = $("#customName").value.trim().replace(/\s+/g, " ");
  if (keep) { customName = v === nameHint ? "" : v; nameStore.set({ url: $("#url").value.trim(), name: customName }); }
  $("#renameForm").hidden = true;
  drawName();
}
function bindRename() {
  $("#renameBtn").addEventListener("click", editName);
  $("#renameForm").addEventListener("submit", (e) => { e.preventDefault(); commitName(); });
  $("#customName").addEventListener("blur", () => commitName());
  $("#customName").addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); commitName(false); } });
}

// Hinweis je nach Link: TikTok-Sound → kommt als Audio · Profil (Instagram/TikTok) → Knopf fürs Profilbild
function showHint(d) {
  const el = $("#hint");
  el.textContent = "";
  el.hidden = !(d?.sound || d?.profile || d?.type === "photos");
  if (d?.sound) el.textContent = "TikTok-Sound – wird als Audio geladen (nur die Musik).";
  else if (d?.type === "photos") el.textContent = d.audio
    ? "Foto-Beitrag erkannt – Kinbox lädt alle Bilder und die Musik. Im Modus „Audio“ nur die Musik."
    : "Foto-Beitrag erkannt – Kinbox lädt alle Bilder.";
  else if (d?.profile) {
    const b = document.createElement("button");
    b.className = "link";
    b.textContent = "Nur das Profilbild laden";
    b.onclick = downloadAvatar;
    el.append(d.type === "profile" ? "Profil – die Videos sind hier nicht abrufbar." : "Das ist ein Profil.", " ", b);
  }
}

async function downloadAvatar() {
  try {
    const options = { ...structuredClone(opts), url: $("#url").value.trim(), mode: "thumbnail", playlist: "single",
      convert: { type: "none" }, title: customName, name: customName, thumbnail: "" };
    const res = await chrome.runtime.sendMessage({ type: "queue", options });
    if (!res?.ok) throw new Error(res?.error || "Unbekannter Fehler");
    toast("✓ Zur Warteschlange hinzugefügt");
    showView("queue");
  } catch (e) {
    toast(e.message, true);
  }
}

function resetPerVideo() {
  info = null;
  trim = { start: null, end: null };
  chapterSel = null;
  playlistMode = playlistId(tabUrl) && !youtubeId(tabUrl) ? "all" : "single";
}

let infoSeq = 0;
async function loadInfo() {
  const url = $("#url").value.trim(), was = nameStore.get();
  customName = url && was.url === url ? was.name || "" : "";     // bleibt beim Seitenwechsel in der App erhalten
  $("#renameForm").hidden = true;
  if (!url) { infoSeq++; resetPerVideo(); showAlready([]); showHint(null); updatePlaylistCard(); buildQualities(); buildChapters(); updateTrimUi(); render(); return showEmpty(); }
  if (!/^https?:\/\//.test(url)) {
    showMedia({ title: "Ungültiger Link", error: "Der Link muss mit http:// oder https:// beginnen." });
    return;
  }
  resetPerVideo();
  showAlready([]);
  showHint(null);
  const seq = ++infoSeq;
  showMedia({ title: prefill.title || "Lade Infos …", sub: new URL(url).hostname, thumb: prefill.thumbnail, loading: true });
  updatePlaylistCard();
  buildQualities();
  updateTrimUi();
  render();
  try {
    const data = await api("/api/info", { method: "POST", body: { url }, timeout: 90000, settings });
    if (seq !== infoSeq) return;
    // Profil ohne abrufbare Videos: nur das Profilbild anbieten · Foto-Beitrag: keine Video-Infos (Qualität, Kapitel …)
    info = data.type === "profile" || data.type === "photos" ? null : data;
    showHint(data);
    if (data.type === "photos") {
      showMedia({ title: data.title, sub: `Foto-Beitrag · ${data.count} Bilder${data.uploader ? " · " + data.uploader : ""}`, thumb: data.thumbnail || prefill.thumbnail });
    } else if (data.type === "playlist") {
      playlistMode = "all";
      showMedia({ title: data.title, sub: `Playlist · ${data.count} Videos${data.uploader ? " · " + data.uploader : ""}`, thumb: data.thumbnail || prefill.thumbnail });
    } else {
      const bits = [data.uploader, data.extractor].filter(Boolean);
      showMedia({ title: data.title, sub: bits.join(" · "), thumb: data.thumbnail || prefill.thumbnail, duration: data.duration });
      if (data.is_live) {
        $("#infoError").hidden = false;
        $("#infoError").textContent = "Livestream – wird ab jetzt aufgenommen, bis er endet.";
      }
    }
    showAlready(data.already || []);
    buildQualities();
    buildChapters();
    buildSubs();
    updateTrimUi();
    updatePlaylistCard();
    render();
  } catch (e) {
    if (seq !== infoSeq) return;
    showMedia({ title: prefill.title || url, sub: new URL(url).hostname, thumb: prefill.thumbnail, error: e.message });
    if (e.status === 0 || e.status === 401) {   // Server weg oder Token falsch: direkt zu den Einstellungen
      const b = document.createElement("button");
      b.className = "link";
      b.textContent = "Einstellungen öffnen";
      b.onclick = () => chrome.runtime.openOptionsPage();
      $("#infoError").append(" ", b);
    }
  }
}

function showAlready(list) {
  const el = $("#already");
  el.hidden = !list.length;
  if (!list.length) return;
  const e = list[0];
  const days = Math.floor((Date.now() / 1000 - e.added) / 86400);
  const when = days < 1 ? "heute" : days === 1 ? "gestern" : `vor ${days} Tagen`;
  el.innerHTML = `<span>${icon("check")} Schon in der Kinbox (${escapeHtml(when)}): <b>${escapeHtml(e.name)}</b>${list.length > 1 ? ` + ${list.length - 1} weitere` : ""}</span>
    <button class="link" id="openLib">In Mediathek ansehen</button>`;
  $("#openLib").onclick = async () => chrome.tabs.create({ url: await libraryUrl() });
}

function buildQualities() {
  const box = $("#qualities");
  const qs = info?.qualities?.length ? info.qualities : [2160, 1440, 1080, 720, 480, 360].map((h) => ({ height: h }));
  const best = qs[0];
  const btn = (val, label, sub, tag) =>
    `<button data-value="${val}"><b>${label}${tag ? `<span class="tag">${tag}</span>` : ""}</b>${sub ? `<small>${sub}</small>` : ""}</button>`;
  let html = btn("best", "Beste", best?.size ? "~" + fmtBytes(best.size) : info?.qualities?.length ? qualityLabel(best.height) : "automatisch");
  for (const q of qs.slice(0, 8)) {
    html += btn(q.height, qualityLabel(q.height), q.size ? "~" + fmtBytes(q.size) : "", q.fps > 30 ? q.fps : "");
  }
  box.innerHTML = html;
}

function buildSubs() {
  const list = $("#subLangs");
  const subs = info?.subtitles || [];
  const auto = info?.auto_subtitles || [];
  list.innerHTML = [...new Set([...subs, ...auto])].map((l) => `<option value="${escapeHtml(l)}">`).join("");
  $("#subsAvail").textContent = info?.type === "video"
    ? (subs.length ? `Verfügbar: ${subs.slice(0, 12).join(", ")}${subs.length > 12 ? " …" : ""}` : "Keine manuellen Untertitel") +
      (auto.length ? ` · ${auto.length} automatische Sprachen` : "")
    : "";
}

// ------------------------------------------------------------------------
// Zuschneiden
// ------------------------------------------------------------------------

function trimRange() {
  const dur = info?.duration || null;
  let s = trim.start ?? 0, e = trim.end;
  if (dur && e != null && e >= dur - 0.05) e = null;
  if (s <= 0.05 && e == null) return null;
  return { s: Math.max(0, s), e };
}

function bindTrim() {
  const rs = $("#rStart"), re = $("#rEnd");
  rs.addEventListener("input", () => {
    if (+rs.value > +re.value - 1) rs.value = +re.value - 1;
    trim.start = +rs.value; syncTrimInputs(); seekPreview(+rs.value);
  });
  re.addEventListener("input", () => {
    if (+re.value < +rs.value + 1) re.value = +rs.value + 1;
    trim.end = +re.value; syncTrimInputs(); seekPreview(+re.value);
  });
  for (const [id, key] of [["#tStart", "start"], ["#tEnd", "end"]]) {
    $(id).addEventListener("change", () => {
      const v = parseTime($(id).value);
      const bad = Number.isNaN(v) || (v != null && info?.duration && v > info.duration);
      $(id).classList.toggle("invalid", bad);
      if (bad) return;
      trim[key] = v;
      updateTrimUi();
      render();
      if (v != null) seekPreview(v);
    });
  }
  $$("[data-now]").forEach((b) => b.addEventListener("click", async () => {
    const sec = await videoTime();
    if (sec == null) return toast("Kein laufendes Video im Tab gefunden.", true);
    trim[b.dataset.now] = Math.round(sec * 10) / 10;
    updateTrimUi();
    render();
  }));
  $("#trimReset").addEventListener("click", () => { trim = { start: null, end: null }; updateTrimUi(); render(); });
  $("#trimPrecise").addEventListener("change", render);
}

function syncTrimInputs() {
  $("#tStart").value = trim.start ? fmtTime(trim.start) : "";
  $("#tEnd").value = trim.end != null && !(info?.duration && trim.end >= info.duration) ? fmtTime(trim.end) : "";
  $("#tStart").classList.remove("invalid"); $("#tEnd").classList.remove("invalid");
  const d = info?.duration;
  if (d) {
    const a = (trim.start || 0) / d * 100, b = (trim.end ?? d) / d * 100;
    $("#rangeFill").style.left = a + "%";
    $("#rangeFill").style.width = Math.max(0, b - a) + "%";
  }
  summaries();
}

function updateTrimUi() {
  if (inApp) player.show(youtubeId($("#url").value));
  const d = info?.duration;
  $("#range").hidden = !d;
  if (d) {
    for (const r of [$("#rStart"), $("#rEnd")]) { r.max = d; }
    $("#rStart").value = trim.start || 0;
    $("#rEnd").value = trim.end ?? d;
    $("#tEnd").placeholder = fmtTime(d);
  }
  syncTrimInputs();
}

function sameVideoInTab() {
  return tabId && (!youtubeId(tabUrl) || youtubeId(tabUrl) === youtubeId($("#url").value));
}

// In der Android-App gibt es keinen Tab mit dem Video – dort spielt ein YouTube-Player im Zuschneiden-Bereich
// (Steuerung über die postMessage-Schnittstelle des Players, ohne zusätzliches Skript).
const player = {
  id: null, frame: null, now: null,
  send(func, args = []) { this.frame?.contentWindow.postMessage(JSON.stringify({ event: "command", func, args, id: 1, channel: "widget" }), "*"); },
  show(id) {
    $("#appPlayer").hidden = !id;
    for (const el of [...$$("[data-now]"), $("#trimPreview").parentElement]) el.hidden = !id;
    if (!id || id === this.id) return;
    this.id = id; this.now = null;
    $("#appPlayer").innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?enablejsapi=1&playsinline=1&origin=${encodeURIComponent(location.origin)}" allow="autoplay; encrypted-media; fullscreen"></iframe>`;
    this.frame = $("#appPlayer iframe");
    this.frame.onload = () => this.frame.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*");
  },
  seek(sec) { this.send("seekTo", [sec, true]); this.send("pauseVideo"); this.now = sec; },
};
if (inApp) addEventListener("message", (e) => {
  if (!/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin)) return;
  try { const sec = JSON.parse(e.data).info?.currentTime; if (sec != null) player.now = sec; } catch { /* andere Nachricht */ }
});

async function videoTime() {
  if (inApp) return player.id ? player.now : null;
  if (!sameVideoInTab()) return null;
  try {
    const [r] = await chrome.scripting.executeScript({
      target: { tabId, allFrames: false },
      func: () => {
        const vids = [...document.querySelectorAll("video")].filter((v) => v.duration);
        vids.sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight);
        return vids[0] ? vids[0].currentTime : null;
      },
    });
    return r?.result ?? null;
  } catch { return null; }
}

let seekTimer = null;
function seekPreview(sec) {
  if (inApp) return $("#trimPreview").checked && player.id && player.seek(sec);
  if (!$("#trimPreview").checked || !sameVideoInTab()) return;
  clearTimeout(seekTimer);
  seekTimer = setTimeout(() => {
    chrome.scripting.executeScript({
      target: { tabId },
      args: [sec],
      func: (sec) => {
        const vids = [...document.querySelectorAll("video")].filter((v) => v.duration);
        vids.sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight);
        if (vids[0]) { vids[0].pause(); vids[0].currentTime = sec; }
      },
    }).catch(() => {});
  }, 120);
}

// ------------------------------------------------------------------------
// Kapitel
// ------------------------------------------------------------------------

function bindChapters() {
  $("#chapters").addEventListener("change", (e) => {
    const all = info.chapters.map((c) => c.title);
    const set = new Set($$("#chapters input:checked").map((i) => i.value));
    chapterSel = set.size === all.length ? null : set;
    if (e.target.checked === false && set.size === 0) chapterSel = new Set();
    render();
  });
  $("#chAll").addEventListener("click", () => { chapterSel = null; buildChapters(); render(); });
  $("#chNone").addEventListener("click", () => { chapterSel = new Set(); buildChapters(); render(); });
  $("#splitChapters").addEventListener("change", render);
}

function buildChapters() {
  const ch = info?.chapters || [];
  $("#chapterCard").hidden = !ch.length;
  $("#chapters").innerHTML = ch.map((c) => `
    <label><input type="checkbox" value="${escapeHtml(c.title)}" ${!chapterSel || chapterSel.has(c.title) ? "checked" : ""}>
    <span>${escapeHtml(c.title)}</span><span class="t">${fmtTime(c.start)}</span></label>`).join("");
}

// ------------------------------------------------------------------------
// Playlist
// ------------------------------------------------------------------------

function bindPlaylist() {
  $("#playlistMode").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-value]");
    if (!b) return;
    playlistMode = b.dataset.value;
    updatePlaylistCard();
    render();
    if (playlistMode !== "single") loadPlaylistInfo();
  });
}

function updatePlaylistCard() {
  const has = !!playlistId($("#url").value) || info?.type === "playlist";
  $("#playlistCard").hidden = !has;
  if (has && playlistMode !== "single") $("#playlistCard").open = true;
  for (const b of $$("#playlistMode button")) b.classList.toggle("active", b.dataset.value === playlistMode);
  $("#playlistItems").hidden = playlistMode !== "items";
  $("#playlistMode button[data-value=single]").hidden = info?.type === "playlist";
}

let plInfoFor = "";
async function loadPlaylistInfo() {
  const url = $("#url").value.trim();
  if (plInfoFor === url) return;
  plInfoFor = url;
  if (info?.type === "playlist") { $("#playlistInfo").textContent = `${info.count} Videos in „${info.title}"`; return; }
  $("#playlistInfo").textContent = "Lade Playlist …";
  try {
    const p = await api("/api/info", { method: "POST", body: { url, playlist: true }, timeout: 90000, settings });
    $("#playlistInfo").textContent = p.type === "playlist" ? `${p.count} Videos in „${p.title}"` : "";
  } catch (e) { $("#playlistInfo").textContent = e.message; plInfoFor = ""; }
}

// ------------------------------------------------------------------------
// Download starten
// ------------------------------------------------------------------------

function buildPayload() {
  commitName();
  const url = $("#url").value.trim();
  const p = structuredClone(opts);
  p.url = url;
  if (info?.type === "video" && playlistMode === "single") { p.title = info.title; p.thumbnail = info.thumbnail; }
  else if (info?.type === "playlist") { p.title = info.title; p.thumbnail = info.thumbnail; }
  else { p.title = prefill.title || ""; p.thumbnail = prefill.thumbnail || ""; }
  p.playlist = playlistMode;
  if (customName && canRename()) p.title = p.name = customName;
  if (playlistMode === "items") p.playlistItems = $("#playlistItems").value.trim();
  if (opts.mode !== "thumbnail") {
    const tr = trimRange();
    if (tr) p.trim = { start: tr.s ? fmtTime(tr.s) : "", end: tr.e != null ? fmtTime(tr.e) : "", precise: $("#trimPrecise").checked };
    if (chapterSel) p.chapters = [...chapterSel];
    p.splitChapters = $("#splitChapters").checked && !!info?.chapters?.length;
  }
  return p;
}

async function startDownload() {
  if (!settings.serverUrl) return chrome.runtime.openOptionsPage();
  const url = $("#url").value.trim();
  if (!/^https?:\/\//.test(url)) return toast("Bitte zuerst einen Link eingeben.", true);
  if (chapterSel && chapterSel.size === 0) return toast("Mindestens ein Kapitel auswählen.", true);
  if (playlistMode === "items" && !$("#playlistItems").value.trim()) return toast("Welche Playlist-Einträge? z. B. 1-5,8", true);
  const btn = $("#go");
  btn.disabled = true;
  $("#go span").textContent = "Wird gesendet …";
  try {
    const res = await chrome.runtime.sendMessage({ type: "queue", options: buildPayload() });
    if (!res?.ok) throw new Error(res?.error || "Unbekannter Fehler");
    toast("✓ Zur Warteschlange hinzugefügt");
    showView("queue");
    if (inApp) { $("#url").value = ""; $("#url").dispatchEvent(new Event("change")); }   // bereit für den nächsten Link
  } catch (e) {
    toast(e.message, true);
  } finally {
    btn.disabled = false;
    $("#go span").textContent = "Herunterladen";
  }
}

// ------------------------------------------------------------------------
// Kopierter Link (nur App): Android verrät ohne Hinweis, DASS ein Link kopiert ist – gelesen wird er erst beim Antippen
// ------------------------------------------------------------------------

function bindClipboard() {
  if (!inApp || !KinboxApp.clip) return;
  const check = globalThis.kbClip = () => {      // auch von der App gerufen, sobald sie wieder vorn ist
    $("#clipHint").hidden = !!$("#url").value.trim() || !KinboxApp.hasLink(KB_KEY);
  };
  const paste = () => {
    const link = /https?:\/\/\S+/.exec(KinboxApp.clip(KB_KEY))?.[0];
    $("#clipHint").hidden = true;
    if (!link) return toast("Kein Link in der Zwischenablage.", true);
    $("#url").value = link;
    $("#url").dispatchEvent(new Event("change"));
  };
  $("#clipUse").addEventListener("click", paste);
  $("#paste").addEventListener("click", paste);
  $("#clipNo").addEventListener("click", () => { $("#clipHint").hidden = true; KinboxApp.clipSeen(KB_KEY); });
  $("#url").addEventListener("change", check);
  $("#url").addEventListener("input", () => { if ($("#url").value) $("#clipHint").hidden = true; });
  check();
}

// ------------------------------------------------------------------------
// Server-Status
// ------------------------------------------------------------------------

async function checkServer() {
  const st = $("#status");
  if (!settings.serverUrl) { st.className = "status bad"; st.title = "Kein Server eingestellt"; return; }
  try {
    const p = await api("/api/ping", { timeout: 6000, settings });
    st.className = "status ok";
    st.title = `Verbunden · yt-dlp ${p.ytdlp} · ffmpeg ${p.ffmpeg ? "✓" : "✗"} · JS ${p.js_runtime || "✗"}`;
    $("#serverInfo").textContent = "";
    syncLook(p.user);
    if (p.user) {
      const w = $("#whoami");
      w.style.display = "inline-flex";
      w.innerHTML = `<span style="position:relative;overflow:hidden;width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-size:12px;background:${escapeHtml(p.user.color)}">${escapeHtml(p.user.avatar)}${userPic(p.user, await serverBase(settings))}</span>${escapeHtml(p.user.name)}`;
      st.title = `${p.user.name} · ` + st.title;
    }
    if (!p.ffmpeg) toast("Auf dem Server fehlt ffmpeg – MP3, Zuschneiden und Zusammenführen funktionieren nicht.", true);
    else if (!p.js_runtime) toast("Auf dem Server fehlt deno – YouTube funktioniert evtl. nicht zuverlässig.", true);
  } catch (e) {
    st.className = "status bad";
    st.title = e.message;
    $("#serverInfo").textContent = e.message;
  }
}

// ------------------------------------------------------------------------
// Warteschlange
// ------------------------------------------------------------------------

let currentView = "download";
let lastJobsJson = "";
let pollTimer = null;
const openLogs = new Set();
const openMenus = new Set();
const confirmDelete = new Set();

function showView(v) {
  currentView = v;
  for (const tb of $$(".tab")) tb.classList.toggle("active", tb.dataset.view === v);
  $("#view-download").hidden = v !== "download";
  $("#actionbar").hidden = v !== "download";
  $("#view-queue").hidden = v !== "queue";
  pollJobs();
}

// Jeder Aufruf startet eine neue „Generation“; eine ältere, noch wartende Abfrage plant danach nichts mehr ein –
// sonst liefen nach Tab-Wechsel/Klicks mehrere Timer-Ketten parallel.
let pollGen = 0;
async function pollJobs() {
  const gen = ++pollGen;
  clearTimeout(pollTimer);
  if (settings?.serverUrl) {
    try {
      const jobs = await api("/api/jobs", { timeout: 8000, settings });
      if (gen !== pollGen) return;
      const active = jobs.filter((j) => ["running", "queued", "scheduled"].includes(j.status)).length;
      $("#queueCount").hidden = !active;
      $("#queueCount").textContent = active;
      if (currentView === "queue") renderJobs(jobs);
    } catch (e) {
      if (gen !== pollGen) return;
      if (currentView === "queue") $("#jobs").innerHTML = `<div class="notice warn">${escapeHtml(e.message)}</div>`, lastJobsJson = "";
    }
  }
  if (gen === pollGen) pollTimer = setTimeout(pollJobs, currentView === "queue" ? 1000 : 4000);
}

async function renderJobs(jobs) {
  const logs = {};
  for (const id of openLogs) {
    try { logs[id] = (await api("/api/jobs/" + id, { settings })).log; } catch { openLogs.delete(id); }
  }
  const json = JSON.stringify([jobs, logs, [...confirmDelete], [...openMenus]]);
  if (json === lastJobsJson) return;
  lastJobsJson = json;
  $("#noJobs").hidden = jobs.length > 0;
  const statusText = { queued: "Wartet", scheduled: "Geplant für die Nacht", running: "", finished: "", error: "", cancelled: "Abgebrochen" };
  const card = (j) => {
    const running = j.status === "running";
    const indet = running && (!j.stage.startsWith("Lädt herunter") || !j.percent);
    const meta = [];
    const st = running ? j.stage : statusText[j.status];          // Fertig/Fehler steht schon über der Gruppe
    if (st) meta.push(`<span class="st-${j.status}">${escapeHtml(st)}</span>`);
    if (running && j.percent && j.stage.startsWith("Lädt")) meta.push(`${j.percent.toFixed(0)} %`);
    if (running && j.speed) meta.push(fmtBytes(j.speed) + "/s");
    if (running && j.eta != null) meta.push("noch " + fmtTime(j.eta));
    if (j.status === "finished") {
      const size = j.files.reduce((a, f) => a + (f.size || 0), 0);
      if (size) meta.push(fmtBytes(size));
      if (j.files.length > 1) meta.push(`${j.files.length} Dateien`);
      if (j.files.length && j.files.every((f) => !f.exists)) meta.push("Datei gelöscht");
    }
    const o = j.options || {};
    meta.push(escapeHtml(o.mode === "audio" ? (o.audioFormat || "").toUpperCase() : o.mode === "thumbnail" ? "Bild"
      : o.convert?.type === "gif" ? "GIF" : o.convert?.type === "small" ? `≤ ${o.convert.targetMB} MB` : (!o.quality || o.quality === "best" ? "Beste" : qualityLabel(+o.quality))));
    const acts = [], extra = [], err = splitError(j.error);
    if (j.status === "scheduled") acts.push(`<button class="link" data-act="start">${icon("play")} Jetzt starten</button>`);
    if (["running", "queued", "scheduled"].includes(j.status)) acts.push(`<button class="link" data-act="cancel">Abbrechen</button>`);
    if (j.status === "finished" && j.files.some((f) => f.exists)) acts.push(`<button class="link" data-act="save">${icon("download")} ${DEVICE}${j.files.length > 1 ? ` (${j.files.length})` : ""}</button>`);
    if (j.status === "error" || j.status === "cancelled") acts.push(`<button class="link" data-act="retry">${icon("refresh")} Nochmal</button>`);
    if (!["running", "queued", "scheduled"].includes(j.status)) {
      extra.push(`<button class="link" data-act="remove">Aus der Liste entfernen</button>`);
      if (j.files.some((f) => f.exists)) extra.push(`<button class="link" data-act="delfile" style="color:var(--err)">${confirmDelete.has(j.id) ? "Wirklich löschen?" : "Datei löschen"}</button>`);
    }
    extra.push(`<button class="link" data-act="log">${openLogs.has(j.id) ? "Details ausblenden" : "Details"}</button>`);
    const open = openMenus.has(j.id);
    return `
    <div class="job ${j.status}" data-id="${j.id}">
      <div class="jt" ${j.thumbnail ? ` style="background-image:url('${escapeHtml(cssUrl(j.thumbnail))}')"` : ""}>${j.thumbnail ? "" : icon({ audio: "music", thumbnail: "image" }[j.options?.mode] || "video")}</div>
      <div class="jb">
        <div class="jh"><div class="jn" title="${escapeHtml(j.title)}">${escapeHtml(j.title)}</div><button class="icon-btn" data-act="menu" aria-label="Weitere Aktionen" aria-expanded="${open}">${icon("more")}</button></div>
        ${running || j.status === "queued" ? `<div class="bar ${indet ? "indet" : ""}"><i style="width:${j.percent || 0}%"></i></div>` : ""}
        <div class="js">${meta.join("<span>·</span>")}</div>
        ${err.short ? `<div class="err">${escapeHtml(err.short)}</div>` : ""}
        ${acts.length ? `<div class="ja">${acts.join("")}</div>` : ""}
        ${open ? `<div class="ja extra">${extra.join("")}</div>` : ""}
        ${logs[j.id] ? `<pre>${escapeHtml([err.raw, ...logs[j.id].slice(-40)].filter(Boolean).join("\n"))}</pre>` : ""}
      </div>
    </div>`;
  };
  const groups = [
    ["Läuft gerade", ["running", "queued", "scheduled"]],
    ["Hat nicht geklappt", ["error", "cancelled"]],
    ["Fertig", ["finished"]],
  ].map(([name, st]) => [name, jobs.filter((j) => st.includes(j.status))]).filter(([, list]) => list.length);
  const done = groups.findIndex(([, list]) => !["running", "queued", "scheduled"].includes(list[0].status));
  $("#jobs").innerHTML = groups.map(([name, list], i) =>
    `<div class="jgroup"><h2>${name} <span>${list.length}</span></h2>${i === done ? `<button class="link" id="clearDone">Liste leeren</button>` : ""}</div>${list.map(card).join("")}`).join("");
}

function bindQueue() {
  $("#jobs").addEventListener("click", async (e) => {
    if (e.target.closest("#clearDone")) {
      try { await api("/api/jobs/clear", { method: "POST", settings }); } catch (err) { toast(err.message, true); }
      lastJobsJson = "";
      return pollJobs();
    }
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    const id = b.closest(".job").dataset.id;
    const act = b.dataset.act;
    try {
      if (act === "cancel") await api(`/api/jobs/${id}/cancel`, { method: "POST", settings });
      if (act === "start") await api(`/api/jobs/${id}/start`, { method: "POST", settings });
      if (act === "retry") {
        const j = await api(`/api/jobs/${id}/retry`, { method: "POST", settings });
        chrome.runtime.sendMessage({ type: "track", id: j.id, saveToPc: !!j.options?.saveToPc, title: j.title });
      }
      if (act === "remove") await api(`/api/jobs/${id}`, { method: "DELETE", settings });
      if (act === "delfile") {
        if (!confirmDelete.has(id)) { confirmDelete.add(id); setTimeout(() => { confirmDelete.delete(id); lastJobsJson = ""; }, 4000); }
        else { confirmDelete.delete(id); await api(`/api/jobs/${id}?files=1`, { method: "DELETE", settings }); toast("Datei auf dem Server gelöscht"); }
      }
      if (act === "menu") openMenus.has(id) ? (openMenus.delete(id), openLogs.delete(id)) : openMenus.add(id);
      if (act === "log") openLogs.has(id) ? openLogs.delete(id) : openLogs.add(id);
      if (act === "save") {
        const j = await api(`/api/jobs/${id}`, { settings });
        for (let i = 0; i < j.files.length; i++) {
          if (!j.files[i].exists) continue;
          await chrome.downloads.download({ url: await fileUrl(id, i), filename: j.files[i].name.replace(/[\\/:*?"<>|]/g, "_"), conflictAction: "uniquify" });
        }
      }
    } catch (err) {
      toast(err.message, true);
    }
    lastJobsJson = "";
    pollJobs();
  });
}

// ------------------------------------------------------------------------

let toastTimer;
function toast(text, err = false) {
  const el = $("#toast");
  el.textContent = text;
  el.className = "toast" + (err ? " err" : "");
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), err ? 5000 : 2500);
}

// Damit Einstellungen aus dem Options-Tab sofort greifen
chrome.storage.onChanged.addListener(async (c, area) => {
  if (area !== "sync") return;
  settings = await getSettings();
  if (c.presets || c.hiddenBuiltins) renderPresets().then(render);
  $("#setupHint").hidden = !!settings.serverUrl;
});

