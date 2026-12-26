// Gemeinsames für die Kinbox-Knöpfe auf fremden Seiten (youtube.js, social.js): Farben und Menü. Aussehen: kb.css
(() => {
  /** Schrift auf einer oder zwei Farben: weiß, bei hellen Farben schwarz (wie onBoth in lib/theme.js) */
  const on = (...hex) => {
    const L = hex.map((x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255).map((v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)))
      .map(([r, g, b]) => .2126 * r + .7152 * g + .0722 * b);
    const white = 1.05 / (Math.max(...L) + .05), black = (Math.min(...L) + .05) / .05;
    return white >= 2.6 || white >= black ? "#fff" : "#000";
  };
  /** Stil und Farbe aus dem Profil übernehmen und aktuell halten */
  globalThis.kbLook = () => {
    const DEF = { style: "classic", accent: "#3d6af2", accentB: "" };
    const apply = (s) => {
      const d = document.documentElement, two = s.style === "gradient" && s.accentB;
      d.dataset.kbStyle = s.style;
      d.style.setProperty("--kb-accent", s.accent);
      d.style.setProperty("--kb-on", on(s.accent, ...(two ? [s.accentB] : [])));
      two ? d.style.setProperty("--kb-b", s.accentB) : d.style.removeProperty("--kb-b");
    };
    chrome.storage.sync.get(DEF, apply);
    chrome.storage.onChanged.addListener((c, area) => { if (area === "sync" && (c.style || c.accent || c.accentB)) chrome.storage.sync.get(DEF, apply); });
  };

  // Kacheln im Menü: eingebaute Vorlagen mit kurzem Namen und Erklärung, sortiert wie im Fenster der Erweiterung
  const TILES = {
    best: ["video", "Beste", "so gut es geht"], 1080: ["video", "1080p", "läuft überall"], 720: ["video", "720p", "spart Platz"], both: ["video", "Video + MP3", "beides auf einmal"],
    mp3: ["music", "MP3", "320 kbps"], music: ["music", "Mit Cover", "Titel und Bild"], flac: ["music", "FLAC", "verlustfrei"], podcast: ["music", "Podcast", "ohne Werbung"],
    whatsapp: ["small", "WhatsApp (15 MB)", "zum Verschicken"], gif: ["small", "GIF", "kurz und stumm"],
  };
  const TABS = [["video", "Video"], ["music", "Musik"], ["small", "Klein"]];
  const tabOf = (o = {}) => o.mode === "audio" ? "music" : o.mode === "thumbnail" || ["gif", "small"].includes(o.convert?.type) ? "small" : "video";
  const el = (tag, cls = "", text = "") => { const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; };

  /**
   * Menü füllen: Vorlagen als Kacheln, Sammlung und weitere Knöpfe. run(presetId) startet den Download, close() schließt das Menü,
   * extra = [[Symbol, kurzer Text, Funktion, ausführlicher Text]], moved() = Größe hat sich geändert (neu ausrichten).
   */
  globalThis.kbMenu = async (box, { run, close, extra = [], moved = () => {} }) => {
    box.classList.add("kb-menu");
    const ask = (msg) => chrome.runtime.sendMessage(msg).catch(() => null);
    const [got, saved] = await Promise.all([ask({ type: "presets" }), chrome.storage.local.get({ kbTab: "video" }).catch(() => ({}))]);
    const tiles = (got?.presets || []).map((p) => {
      const [tab, name, sub] = TILES[p.id] || [tabOf(p.options), "", "eigene Auswahl"];
      return { id: p.id, tab, name: name ? t(name) : p.name, sub: t(sub), own: !name };
    });
    const tabs = TABS.filter(([id]) => tiles.some((x) => x.tab === id));
    let tab = tabs.some(([id]) => id === saved.kbTab) ? saved.kbTab : tabs[0]?.[0];
    let c = null;                                          // { colls: [{ id, name, count }], coll: { id, name } | null }
    const button = (fn, cls = "") => { const b = el("button", cls); b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); fn(b); }); return b; };
    const two = (name, sub) => { const s = el("span"); s.append(el("b", "", name), el("small", "", sub)); return s; };
    const item = (ic, label, fn, { cls = "", raw = false, value = "" } = {}) => {   // Zeile in der Liste der Sammlungen
      const b = button(fn, cls);
      b.innerHTML = kbIcon(ic); b.append(el("span", "", raw ? label : t(label)));
      if (value !== "") b.append(el("em", "", String(value)));
      box.append(b);
    };
    const then = (fn) => () => { close(); fn(); };
    const home = () => {
      box.replaceChildren();
      const main = button(then(() => run(null)), "kb-first");
      main.innerHTML = kbIcon("download"); main.append(two(t("Herunterladen"), (got?.summary || ["Standard-Einstellungen"]).map((x) => t(x)).join(" · ")));
      box.append(main);
      // Reiter und Kacheln; alle Seiten liegen übereinander, damit das Menü beim Umschalten nicht seine Höhe ändert
      const seg = el("div", "kb-seg"), pages = el("div", "kb-pages");
      const show = () => {
        for (const x of seg.children) x.setAttribute("aria-pressed", x.dataset.tab === tab);
        for (const x of pages.children) x.classList.toggle("on", x.dataset.tab === tab);
      };
      for (const [id, name] of tabs) {
        const b = button(() => { tab = id; chrome.storage.local.set({ kbTab: id }); show(); }); b.dataset.tab = id; b.textContent = t(name); seg.append(b);
        const p = el("div", "kb-tiles"); p.dataset.tab = id; pages.append(p);
        for (const x of tiles.filter((x) => x.tab === id)) {
          const k = button(then(() => run(x.id)), "kb-tile" + (x.name.length > 14 ? " wide" : ""));   // lange Namen über die ganze Breite
          if (x.own) k.innerHTML = kbIcon("star");
          k.append(two(x.name, x.sub)); k.title = x.name; p.append(k);
        }
      }
      if (tabs.length > 1) box.append(seg);
      if (tabs.length) box.append(pages);
      show();
      const foot = el("div", "kb-foot"), add = (ic, label, fn, title, cls = "") => { const b = button(fn, cls); b.innerHTML = kbIcon(ic); b.append(el("span", "", label)); b.title = title; foot.append(b); };
      if (c?.colls) add("folder", c.coll ? (c.coll.id === "favs" ? t("Favoriten") : c.coll.name) : t("Sammlung"), list, t("In Sammlung"), c.coll ? "kb-on" : "");
      for (const [ic, label, fn, title] of extra) add(ic, t(label), then(fn), t(title || label));
      box.append(foot);
      moved();
    };
    const pick = async (x) => { await ask({ type: "setColl", coll: x }); c.coll = x; home(); };
    const list = () => {
      box.replaceChildren();
      item("back", "In Sammlung", home, { cls: "kb-back" });
      item(c.coll ? "ban" : "check", "Keine", () => pick(null), { cls: c.coll ? "" : "kb-on" });
      for (const x of c.colls) {
        const me = c.coll?.id === x.id;
        item(me ? "check" : x.id === "favs" ? "star" : "folder", x.name, () => pick({ id: x.id, name: x.name }), { raw: x.id !== "favs", value: x.count, cls: me ? "kb-on" : "" });
      }
      moved();
    };
    home();
    ask({ type: "colls" }).then((r) => { if (!r?.colls || !box.isConnected || box.hidden) return; c = r; if (box.querySelector(".kb-first")) home(); });
  };
})();
