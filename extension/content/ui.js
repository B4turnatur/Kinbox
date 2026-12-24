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

  /**
   * Menü füllen: Vorlagen, Sammlung und weitere Zeilen. run(presetId) startet den Download, close() schließt das Menü,
   * extra = [[Symbol, Text, Funktion]], moved() = Größe hat sich geändert (neu ausrichten).
   */
  globalThis.kbMenu = async (box, { run, close, extra = [], moved = () => {} }) => {
    box.classList.add("kb-menu");
    const ask = (msg) => chrome.runtime.sendMessage(msg).catch(() => null);
    const presets = (await ask({ type: "presets" }))?.presets || [];
    let c = null;                                          // { colls: [{ id, name, count }], coll: { id, name } | null }
    const item = (ic, label, fn, { cls = "", raw = false, value = "" } = {}) => {
      const b = document.createElement("button"), s = document.createElement("span");
      b.className = cls; b.innerHTML = kbIcon(ic);
      s.textContent = raw ? label : t(label); b.append(s);
      if (value !== "") { const v = document.createElement("em"); v.textContent = value; b.append(v); }
      b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
      box.append(b);
    };
    const then = (fn) => () => { close(); fn(); };
    const home = () => {
      box.replaceChildren();
      item("download", "Standard-Einstellungen", then(() => run(null)), { cls: "kb-first" });
      const line = () => box.append(document.createElement("hr"));
      if (c?.colls) item("folder", "In Sammlung", list, { value: c.coll ? (c.coll.id === "favs" ? t("Favoriten") : c.coll.name) : t("keine"), cls: c.coll ? "kb-on" : "" });
      line();
      for (const p of presets) item(p.icon, p.name, then(() => run(p.id)));
      line();
      for (const [ic, label, fn] of extra) item(ic, label, then(fn));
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
