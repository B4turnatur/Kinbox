import {
  syncLook, splitError, api, getSettings, saveSettings, presetOptions, DEFAULT_OPTIONS, diffOptions, fileUrl, libraryUrl, isSocial, mediaUrlForTab,
  fmtBytes, fmtTime, parseTime, qualityLabel, youtubeId, playlistId, escapeHtml, userPic, serverBase, cssUrl, icon,
} from "./lib/common.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const params = new URLSearchParams(location.search);
const isWindow = params.get("window") === "1";
if (isWindow) document.body.classList.add("window");
const inApp = !!globalThis.KinboxApp;          // läuft in der Android-App (android/)
const DEVICE = inApp ? "Aufs Handy" : "Auf PC";
const logins = inApp ? null : await import("./lib/logins.js");   // Anmeldung für Instagram & Co. mitgeben
const shell = inApp ? null : await import("./lib/shell.js");   // Rahmen am PC: Reiter, kleine Mediathek, Profil

let settings;
let server = null;           // laufende Anfrage „wer bin ich?“ (checkServer)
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
  shell?.initShell({ settings: () => settings, toast, changed: () => summaries(), reload: async () => { settings = await getSettings(); lastJobsJson = ""; await checkServer(); pollJobs(); } });
  bindControls();
  bindTrim();
  bindChapters();
  bindPlaylist();
  bindQueue();
  render();
  server = checkServer();
  if ($("#url").value) loadInfo();
  else showEmpty();
  if (params.has("cut")) startCut(Number(params.get("cut")));
  if (params.get("url") && !inApp && !params.has("cut")) toggleMore(true);          // „Mit Optionen …“ auf YouTube & Co.
  bindClipboard();
  bindPlace();
  if (["queue", "library", "profile"].includes(params.get("view"))) showView(params.get("view")); else { globalThis.kbUp?.($("#view-download"), $("#actionbar")); pollJobs(); }
  if (params.get("open") === "logins") server.then(() => shell?.openLogins());
  document.body.classList.add("kbready");
  shell?.onView(currentView);
}

// ---- App: jede Ansicht merkt sich ihre Stelle, die Download-Seite auch die aufgeklappten Zeilen (intro.js kbMem)
const place = globalThis.KinboxApp && globalThis.kbMem;
const folds = () => $$("#more details, #playlistCard");
const viewEl = (v) => $("#view-" + v);
function savePlace(v, y = viewEl(v).scrollTop) {
  if (!place) return;
  place.set(v, v === "download" ? { y, url: $("#url").value.trim(), open: folds().map((d) => +d.open) } : { y });
}
function backTo(v) {
  if (!place) return;
  const at = place.get(v);
  if (v === "download" && at.url !== $("#url").value.trim()) return;       // anderer Link: oben anfangen
  if (v === "download") folds().forEach((d, i) => { if (at.open?.[i]) d.open = true; });
  place.restore(viewEl(v), at.y);
}
function bindPlace() {
  if (!place) return;
  for (const v of ["download", "queue"]) place.watch(viewEl(v), () => { if (currentView === v) savePlace(v); });
  $("#more").addEventListener("toggle", () => { if (!place.busy) savePlace("download"); }, true);
  backTo("download");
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

// Was wird geladen? Die Leiste fasst mode + convert.type zusammen.
const kindOf = (o) => o.mode === "audio" ? "music" : o.mode === "thumbnail" ? "image" : { gif: "gif", small: "small" }[o.convert?.type] || "video";
let videoChoice = null;      // Auswahl bei „Video“ – beim Zurückwechseln wieder da
function setKind(kind) {
  const was = kindOf(opts), keys = ["quality", "container", "vcodec", "alsoAudio"];
  if (was === kind) return;
  if (was === "video") videoChoice = Object.fromEntries(keys.map((k) => [k, opts[k]]));
  opts.mode = { music: "audio", image: "thumbnail" }[kind] || "video";
  opts.convert = { ...opts.convert, type: { small: "small", gif: "gif" }[kind] || "none" };
  if (kind === "video" || was === "small") Object.assign(opts, videoChoice || Object.fromEntries(keys.map((k) => [k, settings.defaults[k]])));
  if (kind === "small") Object.assign(opts, { quality: "720", container: "mp4", vcodec: "h264" });
  if (kind === "small" || kind === "gif") opts.alsoAudio = false;
  showRest = ownSize = false;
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
  $("#openLibrary").addEventListener("click", async () => {
    if (!settings.serverUrl) return chrome.runtime.openOptionsPage();
    chrome.tabs.create({ url: await libraryUrl() });
  });
  $("#night").addEventListener("change", () => { opts.when = $("#night").checked ? "night" : "now"; changed(); });
  $("#setupLink").addEventListener("click", (e) => { e.preventDefault(); chrome.runtime.openOptionsPage(); });
  $("#go").addEventListener("click", startDownload);
  bindRename();
  bindChoices();
  $("#resetOpts").addEventListener("click", () => { opts = structuredClone(settings.defaults); activePreset = "default"; videoChoice = null; ownSize = false; render(); });
  $("#sbOn").addEventListener("change", () => {
    const sb = opts.sponsorblock;
    sb.mode = $("#sbOn").checked ? "remove" : "off";
    if ($("#sbOn").checked && !sb.categories.length) sb.categories = [...DEFAULT_OPTIONS.sponsorblock.categories];
    changed();
  });
  for (const tb of $$(".tab")) tb.addEventListener("click", () => showView(tb.dataset.view));
  if (!globalThis.KinboxApp) for (const x of $$(".brand :is(.logo, .appname)")) x.addEventListener("click", () => showView("download"));   // Logo führt zur ersten Seite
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
  for (const el of $$("[data-if]")) el.hidden = !getPath(opts, el.dataset.if);
  $("#bitrateBox").hidden = ["flac", "wav", "best"].includes(opts.audioFormat);
  $("#sbOn").checked = opts.sponsorblock.mode !== "off" && opts.sponsorblock.categories.length > 0;
  $("#sbBox").hidden = !$("#sbOn").checked;
  $("#resetOpts").hidden = !Object.keys(diffOptions(opts, settings.defaults)).length;
  $("#night").checked = opts.when === "night";
  renderChoices(kind);
  summaries();
  remember();
  shell?.offerSub(subTarget(), subPreset(kind));
}

/** Was lässt sich hier abonnieren? Playlist-/Kanal-Link → dieser, sonst der Kanal des Videos (nennt der Server ab 4.3) */
function subTarget() {
  const url = $("#url").value.trim(), list = playlistId(url);
  if (list && !/^RD/.test(list) && (playlistMode !== "single" || info?.type === "playlist")) return { list: true, name: info?.type === "playlist" ? info.title : "", urls: [`https://www.youtube.com/playlist?list=${list}`] };
  if (info?.type === "playlist") return /^https?:\/\/([\w-]+\.)*(youtube\.com|tiktok\.com|soundcloud\.com|vimeo\.com|twitch\.tv)\//i.test(url) ? { name: info.uploader || info.title, urls: [url, info.channel_url].filter(Boolean) } : null;
  return info?.channel_url ? { name: info.uploader || "", urls: [info.channel_url] } : null;
}
const subPreset = (kind) => kind === "music" ? (opts.audioFormat === "flac" ? "flac" : opts.musicTags ? "music" : "mp3")
  : kind === "small" ? "whatsapp" : kind === "video" ? (opts.alsoAudio ? "both" : ["1080", "720"].includes(opts.quality) ? opts.quality : "best") : "best";

function summaries() {
  drawName();
  const on = (id, text, active) => { const e = $(id); e.textContent = text; e.classList.toggle("on", !!active); };
  const tr = trimRange();
  on("#trimSummary", tr ? `${fmtTime(tr.s)} – ${tr.e == null ? t("Ende") : fmtTime(tr.e)}${lenText(tr)}` : "ganzes Video", !!tr);
  on("#chapterSummary", chapterSel && info?.chapters ? `${chapterSel.size} ${t("von")} ${info.chapters.length}` : "alle", !!chapterSel);
  const sbCats = opts.sponsorblock.categories.length;
  on("#folderSummary", opts.subfolder || (opts.organize === "flat" ? "" : t("sortiert")), true);
  on("#playlistSummary", { single: "nur dieses Video", all: "ganze Playlist", items: "Auswahl" }[playlistMode], playlistMode !== "single");

  // „Mehr Optionen“ zeigt, was darin eingestellt ist – sonst wirkt etwas Verstecktes unbemerkt mit
  const more = [tr && inApp && "Zuschneiden", chapterSel && "Kapitel", opts.subs.enabled && "Untertitel",
    opts.sponsorblock.mode !== "off" && sbCats && "ohne Werbung", opts.when === "night" && "nachts"].filter(Boolean);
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
  if (opts.mode === "video" && opts.alsoAudio) parts.push("+ MP3");
  if (tr) parts.push("✂" + lenText(tr).replace(/[()\s]/g, ""));
  if (opts.mode === "video" && opts.convert?.type === "gif") parts.push("GIF");
  if (opts.mode === "video" && opts.convert?.type === "small") parts.push(`max. ${opts.convert.targetMB} MB`);
  if (opts.mode === "audio" && opts.musicTags) parts.push("Musik-Tags");
  if (opts.mode === "audio" && opts.musicOnly) parts.push("nur Musik");
  if (opts.when === "night") parts.push("nachts");
  if (playlistMode !== "single") parts.push("Playlist");
  const coll = shell?.chosenName();                       // steht unten bei den Optionen, wäre sonst leicht zu übersehen
  $("#goSummary").textContent = [...parts.map(t), ...(coll ? [`in „${coll}“`] : [])].join(" · ");
}

function lenText(tr) {
  const end = tr.e ?? info?.duration;
  return end ? ` (${fmtTime(end - tr.s)})` : "";
}

// ------------------------------------------------------------------------
// Auswahl: welche Pillen es zu Video, Musik, Klein, GIF und Bild gibt
// ------------------------------------------------------------------------
// set = was die Pille einstellt · on = ist sie gerade gewählt? · over = Besonderheiten, die beim Wechsel zu einer anderen
// Pille wieder auf den eigenen Standard gehen (sonst bliebe z. B. nach „Podcast“ die Werbung herausgeschnitten)
const HEIGHT_HINT = { 2160: "Ultra HD", 1440: "Quad HD", 1080: "Full HD", 720: "HD, spart Platz", 480: "für unterwegs", 360: "ganz klein" };
const MAIN_HEIGHTS = [2160, 1080, 720];
const SIZES = [[15, "WhatsApp"], [8, "Discord"], [25, "E-Mail"], [50, "", "schärfer"], [100, "", "noch schärfer"]];
let showRest = false, ownSize = false;

function choicesFor(kind) {
  const c = opts.convert || {};
  if (kind === "video") {
    const known = info?.qualities?.length ? info.qualities.slice(0, 8) : null;
    const qs = known || Object.keys(HEIGHT_HINT).map((h) => ({ height: +h })).sort((a, b) => b.height - a.height);
    const main = qs.filter((q) => MAIN_HEIGHTS.includes(q.height));
    const q = (x, rest) => ({ id: "q" + x.height, name: qualityLabel(x.height), tag: x.fps > 30 ? x.fps : "", rest,
      sub: x.size ? "~" + fmtBytes(x.size) : HEIGHT_HINT[x.height] || "", set: { quality: String(x.height), alsoAudio: false }, on: () => String(opts.quality) === String(x.height) });
    return [
      { id: "best", name: "Beste", sub: known?.[0].size ? "~" + fmtBytes(known[0].size) : known ? qualityLabel(known[0].height) : "so gut es geht", set: { quality: "best", alsoAudio: false }, on: () => opts.quality === "best" },
      ...qs.map((x) => q(x, main.length > 0 && !main.includes(x))).sort((a, b) => !!a.rest - !!b.rest),
      { id: "h264", first: true, rest: false, name: "Läuft überall", sub: "auch auf alten Geräten", over: ["vcodec"],
        set: { quality: "1080", container: "mp4", vcodec: "h264", alsoAudio: false }, on: () => opts.vcodec === "h264" && opts.quality === "1080" },
      { id: "both", first: true, rest: false, name: "Video + MP3", sub: "beides auf einmal", over: ["alsoAudio"],
        set: { quality: "best", alsoAudio: true, audioFormat: "mp3", audioBitrate: "320" }, on: () => opts.alsoAudio },
    ];
  }
  if (kind === "music") {
    const f = (id, name, sub, rest) => ({ id, name, sub, rest, set: { audioFormat: id, musicTags: false }, on: () => opts.audioFormat === id });
    return [
      f("mp3", "MP3", "passt immer"),
      { id: "tags", first: true, name: "Mit Cover", sub: "Titel und Interpret sauber", over: ["musicTags"], set: { audioFormat: "mp3", musicTags: true }, on: () => opts.audioFormat === "mp3" && opts.musicTags },
      { id: "podcast", first: true, name: "Podcast", sub: "ohne Werbung", over: ["audioBitrate", "normalize", "sponsorblock"],
        set: { audioFormat: "mp3", audioBitrate: "128", normalize: true, musicTags: false, sponsorblock: { mode: "remove", categories: ["sponsor", "selfpromo", "interaction"] } },
        on: () => opts.audioFormat === "mp3" && opts.audioBitrate === "128" && opts.normalize && opts.sponsorblock.mode === "remove" },
      f("flac", "FLAC", "verlustfrei"),
      f("m4a", "M4A", "für Apple-Geräte", true), f("opus", "Opus", "klein und gut", true), f("wav", "WAV", "unkomprimiert", true), f("best", "Original", "unverändert", true),
    ];
  }
  if (kind === "small") {
    const known = SIZES.some(([mb]) => mb === +c.targetMB) && !ownSize;
    return [
      ...SIZES.map(([mb, name, hint]) => ({ id: "mb" + mb, name: name || mb + " MB", sub: hint || `bis ${mb} MB`, set: { convert: { targetMB: mb } }, on: () => !ownSize && +c.targetMB === mb })),
      { id: "own", name: "Eigene Größe", sub: known ? "MB eingeben" : `bis ${c.targetMB} MB`, set: {}, own: true, on: () => !known },
    ];
  }
  if (kind === "gif") return [[320, "Klein"], [480, "Normal"], [640, "Groß"], [800, "Sehr groß"]].map(([w, name]) =>
    ({ id: "w" + w, name, sub: w + " px breit", set: { convert: { gifWidth: w } }, on: () => +c.gifWidth === w }));
  return [["jpg", "JPG", "passt immer"], ["png", "PNG", "verlustfrei"], ["webp", "WebP", "am kleinsten"]].map(([id, name, sub]) =>
    ({ id, name, sub, set: { thumbnailFormat: id }, on: () => opts.thumbnailFormat === id }));
}

// eigene, gemerkte Auswahl – steht bei der Art, zu der sie gehört
const ownChoices = (kind) => settings.presets.map((p) => ({ p, o: presetOptions(null, p) })).filter(({ o }) => kindOf(o) === kind)
  .map(({ p, o }) => ({ id: "own-" + p.id, preset: p, name: p.name, star: true, on: () => activePreset === p.id,
    sub: o.mode === "audio" ? (o.audioFormat === "best" ? "Original" : o.audioFormat.toUpperCase()) : o.mode === "thumbnail" ? o.thumbnailFormat.toUpperCase()
      : kind === "small" ? `bis ${o.convert.targetMB} MB` : kind === "gif" ? o.convert.gifWidth + " px" : o.quality === "best" ? "Beste" : qualityLabel(+o.quality) }));

const activeChoice = (list) => list.find((c) => c.preset && c.on()) || list.find((c) => c.first && c.on()) || list.find((c) => c.on());
function renderChoices(kind) {
  const box = $("#choices"), focus = box.contains(document.activeElement) ? document.activeElement.dataset.id : "";
  const list = [...choicesFor(kind), ...ownChoices(kind)], cur = activeChoice(list);
  const rest = list.filter((c) => c.rest), shown = list.filter((c) => !c.rest || showRest || c === cur);
  const pill = (c) => `<button type="button" data-id="${escapeHtml(c.id)}" class="${c === cur ? "active" : ""}" aria-pressed="${c === cur}">${c.star ? icon("star") : ""}<span><b${c.star ? ' translate="no"' : ""}>${escapeHtml(c.name)}${c.tag ? `<span class="tag">${c.tag}</span>` : ""}</b>${c.sub ? `<small>${escapeHtml(c.sub)}</small>` : ""}</span></button>`;
  box.innerHTML = shown.map(pill).join("")
    + (rest.length ? `<button type="button" data-id="#rest" class="ghost" aria-expanded="${showRest}"><span><b>${showRest ? "Weniger" : "Weitere"}</b><small>${showRest ? "ausblenden" : escapeHtml(rest.slice(0, 3).map((c) => c.name).join(", "))}</small></span></button>` : "")
    + `<button type="button" data-id="#save" class="ghost"><span><b>＋ Merken</b><small>Auswahl speichern</small></span></button>`;
  $("#ownMbBox").hidden = !cur?.own;
  if (cur?.own && document.activeElement !== $("#ownMb")) $("#ownMb").value = opts.convert.targetMB;
  if (focus) box.querySelector(`[data-id="${CSS.escape(focus)}"]`)?.focus();
}

function mergeInto(o, patch) {
  for (const [k, v] of Object.entries(patch)) v && typeof v === "object" && !Array.isArray(v) ? mergeInto(o[k] ??= {}, v) : (o[k] = structuredClone(v));
}
function bindChoices() {
  $("#choices").addEventListener("click", (e) => {
    const id = e.target.closest("button")?.dataset.id;
    if (!id) return;
    if (id === "#save") return savePresetDialog();
    if (id === "#rest") { showRest = !showRest; return render(); }
    const kind = kindOf(opts), list = [...choicesFor(kind), ...ownChoices(kind)], cur = activeChoice(list), c = list.find((x) => x.id === id);
    if (!c) return;
    ownSize = !!c.own;
    if (c.preset) { opts = presetOptions(settings.defaults, c.preset); activePreset = c.preset.id; return render(); }
    if (cur?.preset) {        // von einer eigenen Auswahl weg: der Rest kommt wieder vom Standard, die Art bleibt
      opts = structuredClone(settings.defaults);
      if (kindOf(opts) !== kind) { activePreset = null; setKind(kind); }
    } else for (const k of cur?.over || []) opts[k] = structuredClone(settings.defaults[k]);
    mergeInto(opts, c.set);
    changed();
    if (c.own) { $("#ownMb").focus(); $("#ownMb").select(); }
  });
  $("#ownMb").addEventListener("input", () => { const v = Math.round(+$("#ownMb").value); if (v >= 1 && v <= 4000) { opts.convert.targetMB = v; changed(); } });
}

function savePresetDialog() {
  const d = document.createElement("dialog");
  d.className = "card";
  d.style.cssText = "padding:18px;width:min(360px,92vw);border:1px solid var(--line);color:var(--text)";
  d.innerHTML = `
    <h2 class="lbl" style="margin-top:0">Auswahl merken</h2>
    <label class="field" style="margin-bottom:10px">Name <input id="pName" maxlength="40" placeholder="z. B. Musikvideos 4K"></label>
    <label class="switch"><input type="checkbox" id="pDefault"><span></span>Auch als Standard verwenden</label>
    <div class="grid2" style="margin-top:14px">
      <button class="act" value="cancel" id="pCancel" style="justify-content:center">Abbrechen</button>
      <button class="primary" id="pSave">Speichern</button>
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
      render();
      toast(name ? `„${name}“ gemerkt` : "Als Standard gespeichert");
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
  $("#uploader").textContent = [sub, !inApp && duration ? fmtTime(duration) : ""].filter(Boolean).join(" · ");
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
  if (!url) { infoSeq++; resetPerVideo(); showAlready([]); showHint(null); updatePlaylistCard(); buildChapters(); updateTrimUi(); render(); return showEmpty(); }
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
  updateTrimUi();
  render();
  try {
    if (logins?.loginSite(url)) await chrome.runtime.sendMessage({ type: "loginSync", url }).catch(() => {});   // eingeschaltet: erst auffrischen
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
    buildChapters();
    buildSubs();
    updateTrimUi();
    updatePlaylistCard();
    render();
  } catch (e) {
    if (seq !== infoSeq) return;
    showMedia({ title: prefill.title || url, sub: new URL(url).hostname, thumb: prefill.thumbnail, error: e.message });
    if (logins?.wantsLogin(url, e.message)) {
      await server;                                        // wer verbunden ist, weiß erst /api/ping
      const site = logins.loginSite(url);
      if (seq === infoSeq && shell.canGiveLogin() && !await shell.loginGiven(site)) {
        $("#infoError").textContent = logins.plainError(url, splitError(e.message).short);
        const b = document.createElement("button");
        b.className = "link";
        b.textContent = `${logins.LOGIN_SITES[site].name}-Anmeldung mitgeben`;
        b.onclick = async () => { if (await shell.giveLogin(site)) loadInfo(); };
        $("#infoError").append(" ", b);
      }
    }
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

/** „Nur ein Stück laden“ auf YouTube: Anfang = Stelle, an der das Video gerade steht; das Ende trägt man hier ein */
function startCut(sec) {
  trim = { start: sec > 0 ? Math.round(sec * 10) / 10 : null, end: null };
  updateTrimUi(); render();
  $("#trimCard").open = true;
  setTimeout(() => $("#tEnd").focus({ preventScroll: true }), 400);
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
  const coll = shell?.chosenColl(); if (coll) p.collection = coll;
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
    place?.set("queue", { y: 0 });                          // der neue Auftrag steht oben
    showView("queue");
    if (inApp) { savePlace("download", 0); $("#url").value = ""; $("#url").dispatchEvent(new Event("change")); }   // bereit für den nächsten Link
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
  if (!settings.serverUrl) { st.className = "status bad"; st.title = "Kein Server eingestellt"; shell?.setUser(null, "Kein Server eingestellt"); return; }
  try {
    const p = await api("/api/ping", { timeout: 6000, settings });
    st.className = "status ok";
    st.title = `Verbunden · yt-dlp ${p.ytdlp} · ffmpeg ${p.ffmpeg ? "✓" : "✗"} · JS ${p.js_runtime || "✗"}`;
    $("#serverInfo").textContent = "";
    const look = await syncLook(p.user);
    if (look) Object.assign(settings, look);
    shell?.setUser(p.user || null);
    shell?.setLogins(p);
    lastJobsJson = "";                                     // Knopf „Anmeldung mitgeben“ hängt davon ab
    shell?.updateHint(p);
    if (p.user && shell) st.title = `${p.user.name} · ` + st.title;
    else if (p.user) {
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
    shell?.setUser(null, e.message);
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
  const other = currentView !== v, before = currentView;
  if (!other && document.body.classList.contains("kbready")) viewEl(v).scrollTo({ top: 0, behavior: "smooth" });   // nochmal angetippt: nach oben
  currentView = v;
  const change = () => {
    for (const tb of $$(".tab")) { tb.classList.toggle("active", tb.dataset.view === v); tb.setAttribute("aria-current", tb.dataset.view === v ? "page" : "false"); }
    for (const x of ["download", "queue", "library", "profile"]) viewEl(x).hidden = v !== x;
    $("#actionbar").hidden = v !== "download";
    $("#libBar").hidden = v !== "library";
    shell?.onView(v);
  };
  if (shell && other && document.body.classList.contains("kbready")) shell.turn(before, v, change); else change();
  if (other && globalThis.kbUp) {                        // App: Inhalt gleitet herein – die Liste erst, wenn sie da ist
    if (v === "queue") $("#view-queue").classList.add("kbwait"); else { kbUp($("#view-download"), $("#actionbar")); backTo("download"); }
  }
  pollJobs();
}

// Jeder Aufruf startet eine neue „Generation“; eine ältere, noch wartende Abfrage plant danach nichts mehr ein –
// sonst liefen nach Tab-Wechsel/Klicks mehrere Timer-Ketten parallel.
const queueUp = () => { if ($("#view-queue").classList.contains("kbwait")) { kbUp($("#view-queue")); backTo("queue"); } };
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
      if (currentView === "queue") { await renderJobs(jobs); queueUp(); }
    } catch (e) {
      if (gen !== pollGen) return;
      if (currentView === "queue") $("#jobs").innerHTML = `<div class="notice warn">${escapeHtml(e.message)}</div>`, lastJobsJson = "", queueUp();
    }
  }
  if (gen === pollGen) pollTimer = setTimeout(pollJobs, currentView === "queue" ? 1000 : 4000);
}

async function renderJobs(jobs) {
  const logs = {};
  for (const id of openLogs) {
    try { logs[id] = (await api("/api/jobs/" + id, { settings })).log; } catch { openLogs.delete(id); }
  }
  const offer = {};                                        // Auftrag → Seite, deren Anmeldung noch fehlt
  if (shell?.canGiveLogin()) for (const j of jobs) {
    if (j.status !== "error" || !shell.canGiveLogin(j.owner) || !logins.wantsLogin(j.url, j.error)) continue;
    const site = logins.loginSite(j.url);
    if (!await shell.loginGiven(site)) offer[j.id] = site;
  }
  const json = JSON.stringify([jobs, logs, offer, [...confirmDelete], [...openMenus]]);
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
    if (shell?.canGiveLogin()) err.short = logins.plainError(j.url, err.short);
    if (j.status === "scheduled") acts.push(`<button class="act" data-act="start">${icon("play")} Jetzt starten</button>`);
    if (["running", "queued", "scheduled"].includes(j.status)) acts.push(`<button class="act" data-act="cancel">Abbrechen</button>`);
    if (j.status === "finished" && j.files.some((f) => f.exists)) acts.push(`<button class="act" data-act="save">${icon("download")} ${DEVICE}${j.files.length > 1 ? ` (${j.files.length})` : ""}</button>`);
    if (offer[j.id]) acts.push(`<button class="act" data-act="login" data-site="${offer[j.id]}">${icon("key")} ${logins.LOGIN_SITES[offer[j.id]].name}-Anmeldung mitgeben</button>`);
    if (j.status === "error" || j.status === "cancelled") acts.push(`<button class="act" data-act="retry">${icon("refresh")} Nochmal</button>`);
    if (!["running", "queued", "scheduled"].includes(j.status)) {
      extra.push(`<button class="act" data-act="remove">Aus der Liste</button>`);
      if (j.files.some((f) => f.exists)) extra.push(`<button class="act danger" data-act="delfile">${confirmDelete.has(j.id) ? "Wirklich löschen?" : "Datei löschen"}</button>`);
    }
    extra.push(`<button class="act" data-act="log">${openLogs.has(j.id) ? "Details ausblenden" : "Details"}</button>`);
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
    `<div class="jgroup"><h2>${name} <span>${list.length}</span></h2>${i === done ? `<button class="act" id="clearDone">Liste leeren</button>` : ""}</div>${list.map(card).join("")}`).join("");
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
      if (act === "retry" || (act === "login" && await shell.giveLogin(b.dataset.site))) {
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
  if (c.presets) render();
  shell?.refresh();
  $("#setupHint").hidden = !!settings.serverUrl;
});

