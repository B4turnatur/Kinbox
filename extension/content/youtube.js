// Fügt auf YouTube einen „Kinbox"-Button unter dem Video ein (mit Schnellmenü).
(() => {
  // Nach einem Update ist das alte Skript verwaist (chrome.runtime.id fehlt) – dann übernimmt das neu nachgeladene.
  const alive = () => !!chrome.runtime?.id;
  if (window.__kinboxYt?.()) return;
  window.__kinboxYt = alive;
  const INST = Math.random().toString(36).slice(2);   // eigener Knopf vs. Knopf eines verwaisten Vorgängers
  const BTN_ID = "kinbox-btn";
  const MENU_ID = "kinbox-menu";
  let enabled = true;

  kbLook();                                                // Farben und Stil aus dem Profil (ui.js)
  chrome.storage.sync.get({ showYoutubeButton: true }, (s) => {
    enabled = s.showYoutubeButton;
    if (enabled) start();
  });
  chrome.storage.onChanged.addListener((c, area) => {
    if (area === "sync" && c.showYoutubeButton) {
      enabled = c.showYoutubeButton.newValue;
      enabled ? start() : document.getElementById(BTN_ID)?.remove();
    }
  });

  let observer = null;
  function start() {
    if (observer) { inject(); return; }
    document.addEventListener("yt-navigate-finish", () => { closeMenu(); setTimeout(inject, 300); });
    let pending = null;
    observer = new MutationObserver(() => {
      if (pending || (isVideoPage() ? current() : !document.getElementById(BTN_ID))) return;
      pending = setTimeout(() => { pending = null; inject(); }, 400);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    inject();
  }

  // Shorts: schwebender Knopf; Video: Knopf in der Leiste unter dem Video
  const kind = () => (/^\/shorts\//.test(location.pathname) ? "shorts" : "watch");
  // YouTube wechselt Seiten ohne Neuladen: der Knopf der vorigen Seite bliebe sonst versteckt (Leiste der Watch-Seite
  // auf Shorts) oder falsch (schwebend auf der Watch-Seite) stehen – dann neu einsetzen.
  function current() {
    const el = document.getElementById(BTN_ID);
    return el?.isConnected && el.dataset.inst === INST && el.dataset.kind === kind() ? el : null;
  }

  function isVideoPage() {
    return /^\/(watch|shorts\/|live\/)/.test(location.pathname) || location.hostname === "music.youtube.com" && location.pathname === "/watch";
  }

  const ANCHORS = [
    "ytd-watch-metadata #actions #top-level-buttons-computed",
    "ytd-watch-metadata #actions-inner #menu",
    "#info #menu-container #top-level-buttons-computed",
    "ytmusic-player-bar .middle-controls-buttons",
  ];

  let injecting = false;
  function inject() {
    if (!alive()) { observer?.disconnect(); return; }
    if (!enabled || injecting) return;
    const existing = document.getElementById(BTN_ID);
    if (!isVideoPage()) { existing?.remove(); return; }
    if (current()) return;
    injecting = true;
    try {
      const anchor = ANCHORS.map((s) => document.querySelector(s)).find((el) => el && el.offsetParent !== null);
      if (!anchor && kind() !== "shorts") return; // Seite noch nicht fertig – der Observer versucht es erneut
      existing?.remove();
      const wrap = document.createElement("div");
      wrap.id = BTN_ID;
      wrap.dataset.inst = INST;
      wrap.dataset.kind = kind();
      wrap.innerHTML = `
        <button class="kinbox-main" title="Mit Kinbox herunterladen">
          ${kbIcon("logo")}
          <span>Kinbox</span>
        </button>
        <button class="kinbox-more" title="Mehr Optionen">${kbIcon("chevron")}</button>`;
      translateEl(wrap);
      if (anchor) {
        anchor.prepend(wrap);
      } else {
        wrap.classList.add("kinbox-floating");
        document.body.appendChild(wrap);
      }
      wrap.querySelector(".kinbox-main").addEventListener("click", (e) => { e.stopPropagation(); quick(null); });
      wrap.querySelector(".kinbox-more").addEventListener("click", (e) => { e.stopPropagation(); toggleMenu(wrap); });
    } finally {
      injecting = false;
    }
  }

  async function toggleMenu(wrap) {
    if (document.getElementById(MENU_ID)) return closeMenu();
    if (!alive()) return reloadHint();
    const menu = document.createElement("div");
    menu.id = MENU_ID;
    // direkt an <body>: YouTubes Knopfleiste schneidet überstehende Elemente ab
    document.body.appendChild(menu);
    const place = () => {
      const r = wrap.getBoundingClientRect(), h = menu.offsetHeight, w = menu.offsetWidth;
      const down = r.bottom + 8 + h <= innerHeight, up = !down && r.top - 8 - h > 0, side = !down && !up && r.left - w - 8 > 8;   // sonst neben den Knopf
      menu.style.left = Math.max(8, Math.min(side ? r.left - w - 8 : r.left, innerWidth - w - 8)) + "px";
      menu.style.top = Math.max(8, down ? r.bottom + 8 : up ? r.top - 8 - h : innerHeight - h - 8) + "px";
    };
    const extra = [];
    // Video aus einer Playlist: sonst lädt Kinbox nur dieses eine Video (Mixe „RD…“ sind endlos – ausgelassen)
    const list = new URL(location.href).searchParams.get("list");
    if (list && !/^RD/.test(list)) extra.push(["playlist", "Playlist", () => quick(null, { playlist: "all" }), "Ganze Playlist laden"]);
    extra.push(["scissors", "Ausschnitt", () => {
      const v = document.querySelector("#movie_player video, video");
      v?.pause();                                          // die Stelle, an der es gerade steht, wird der Anfang
      chrome.runtime.sendMessage({ type: "openCustom", url: currentUrl(), cut: v?.currentTime || 0 });
    }, "Nur ein Stück laden …"]);
    extra.push(["sliders", "Optionen", () => chrome.runtime.sendMessage({ type: "openCustom", url: currentUrl() }), "Mit Optionen …"]);
    menu._close = (e) => { if (e.type === "scroll" && !menu.contains(e.target) || e.type !== "scroll" && !menu.contains(e.target) && !wrap.contains(e.target)) closeMenu(); };
    document.addEventListener("pointerdown", menu._close, true);  // „click“ kommt nicht immer an (YouTube baut beim Drücken um)
    addEventListener("scroll", menu._close, true);
    await kbMenu(menu, { run: quick, close: closeMenu, extra, moved: place });
  }

  function closeMenu() {
    const menu = document.getElementById(MENU_ID);
    if (!menu) return;
    document.removeEventListener("pointerdown", menu._close, true);
    removeEventListener("scroll", menu._close, true);
    menu.remove();
  }

  function currentUrl() {
    const u = new URL(location.href);
    // Zeitstempel & Tracking entfernen, Playlist-Parameter behalten
    for (const k of ["t", "pp", "si", "feature", "index", "start_radio"]) u.searchParams.delete(k);
    return u.toString();
  }

  async function quick(presetId, options) {
    const btn = document.querySelector(`#${BTN_ID} .kinbox-main`);
    btn?.classList.add("busy");
    try {
      // Playlist: Titel kommt vom Server (document.title wäre der des aktuellen Videos)
      const r = await chrome.runtime.sendMessage({ type: "quick", url: currentUrl(), presetId, options, title: options?.playlist ? "" : document.title });
      if (r?.ok) {
        btn?.classList.add("done");
        setTimeout(() => btn?.classList.remove("done"), 2000);
      }
    } catch {
      reloadHint();
    } finally {
      btn?.classList.remove("busy");
    }
  }

  function reloadHint() {
    alert(t("Kinbox: Erweiterung wurde neu geladen – bitte Seite aktualisieren."));
  }
})();
