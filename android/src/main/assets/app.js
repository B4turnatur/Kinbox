// Kinbox-App: ersetzt die chrome.*-Schnittstellen der Erweiterung, damit Popup und Einstellungen
// unverändert in der Android-App laufen. Gegenstück: MainActivity.Bridge (KinboxApp).
(() => {
  const K = window.KB_KEY, A = window.KinboxApp;
  const P = new URLSearchParams(location.search);
  const lib = () => import("/kbapp/lib/common.js");
  const store = () => JSON.parse(A.load(K) || "{}");
  const listeners = [];

  function get(def, cb) {
    const s = store();
    let r;
    if (def == null) r = s;
    else if (typeof def === "string") r = def in s ? { [def]: s[def] } : {};
    else if (Array.isArray(def)) r = Object.fromEntries(def.filter((k) => k in s).map((k) => [k, s[k]]));
    else r = Object.fromEntries(Object.entries(def).map(([k, v]) => [k, k in s ? s[k] : v]));
    r = structuredClone(r);
    cb?.(r);
    return Promise.resolve(r);
  }
  function set(patch, cb) {
    const s = store(), changes = {};
    for (const [k, v] of Object.entries(patch)) { changes[k] = { oldValue: s[k], newValue: v }; s[k] = v; }
    A.save(K, JSON.stringify(s));
    for (const f of listeners) f(changes, "sync");
    cb?.();
    return Promise.resolve();
  }
  const area = { get, set };

  // Links: Kinbox-Seiten (Heim- und Unterwegs-Adresse) in der App, alles andere im Browser
  function go(url) {
    const u = new URL(url, location.href), s = store();
    const own = [location.href, s.serverUrl, s.serverUrl2].some((x) => {
      try { return x && new URL(/^https?:/.test(x) ? x : "http://" + x).host === u.host; } catch { return false; }
    });
    if (own) location.href = u.href;
    else if (/^https?:$/.test(u.protocol)) A.open(K, u.href);
  }

  window.chrome = {
    storage: { sync: area, local: area, onChanged: { addListener: (f) => listeners.push(f) } },
    tabs: {
      query: async () => [],
      get: async () => ({ id: 1, title: P.get("title") || "", url: P.get("url") || "" }),
      create: ({ url }) => go(url),
      sendMessage: async () => { throw new Error("kein Tab"); },
    },
    runtime: {
      openOptionsPage: () => (location.href = "/kbapp/options.html#conn"),
      onMessage: { addListener() {} },
      async sendMessage(m) {
        try {
          if (m.type === "queue") {
            const { api } = await lib();
            const job = await api("/api/jobs", { method: "POST", body: m.options });
            A.track(K, job.id, !!m.options.saveToPc);
            return { ok: true, job };
          }
          if (m.type === "track") A.track(K, m.id, !!m.saveToPc);
          return { ok: true };
        } catch (e) {
          return { ok: false, error: e.message };
        }
      },
    },
    downloads: { download: async ({ url, filename }) => A.download(K, url, filename) },
  };

  // Was es nur im Browser gibt (YouTube-Knöpfe, Tastenkürzel, Export als Datei), ausblenden
  document.documentElement.classList.add("kb-app");
  const css = document.createElement("style");
  css.textContent = `label:has(#showYoutubeButton), label:has(#showSocialButtons), #socialBox, p:has(#shortcuts), #export { display: none !important; }
    /* steht in der App auf der Profil-Seite der Mediathek */
    .kb-app #serverPanel, .kb-app #cleanupPanel, .kb-app #lookPanel, .kb-app #libRow { display: none !important; }
    .kb-app .view::-webkit-scrollbar { display: none; }
    .kb-app body.popup:not(.kbready) :is(.view, .actionbar) { animation: kbwait 1.5s step-end backwards; }   /* erst zeigen, wenn alles drinsteht */
    .kb-app .apphead { display: flex; align-items: center; justify-content: center; position: relative; height: 54px; margin: 0 0 16px; border-bottom: 1px solid var(--line); }
    .kb-app .apphead h1 { margin: 0; font-size: 16px; font-weight: 600; }
    .kb-app .panel { background: none; border: none; padding: 0; margin: 0; }
    .kb-app .panel.off, .kb-app .panel > h2, .kb-app #shortcuts { display: none; }
    .kb-app .panel .row > .field, .kb-app .panel .row > .btn { flex: 1 1 100%; max-width: none !important; }
    .kb-app .panel .result { margin-top: 16px; }
    .kb-app .apphead button { position: absolute; left: -8px; width: 44px; height: 44px; display: grid; place-items: center; background: none; border: none; font-size: 18px; color: var(--muted); }
    .kb-app body:has(.apphead) { padding: 0 14px 30px; }
    /* Startseite: Logo mittig; Bereiche, Name und Verbindungspunkt stehen in der Leiste unten (NavBar.kt) */
    .kb-app .topbar .tabs, .kb-app .topbar .status { display: none; }
    .kb-app .topbar { display: grid; place-items: center; height: 54px; padding: 0; border-bottom: none; background: var(--bg); position: relative; }
    .kb-app .topbar::after { content: ""; position: absolute; left: 12px; right: 12px; bottom: 0; height: 1px; background: var(--line); }
    .kb-app .topbar .brand { font-size: 17px; gap: 9px; }
    .kb-app .topbar .logo { width: 30px; height: 30px; }`;
  document.head.appendChild(css);
  document.head.append(Object.assign(document.createElement("link"), { rel: "preload", as: "image", href: "/kbapp/logo.svg" }));   // sonst fehlt das Logo im ersten Bild

  // Aus der Mediathek gekommen: Logo und Name gleiten von links in die Mitte, die Pille geht rechts hinaus (theme.css .kbfrom)
  const pill = sessionStorage.getItem("kb_pill");
  sessionStorage.removeItem("kb_pill");
  if (pill !== null && !P.has("intro")) new MutationObserver((_, mo) => {
    const head = document.querySelector(".topbar");
    if (!head) return;
    mo.disconnect();
    head.style.setProperty("--kbpill", JSON.stringify(pill));
    head.classList.add("kbfrom");
    setTimeout(() => head.classList.remove("kbfrom"), 1500);
  }).observe(document, { childList: true, subtree: true });

  // Startanimation: nur beim Öffnen der App (MainActivity hängt &intro=1 an), nicht beim Zurückblättern
  if (P.has("intro")) {
    history.replaceState(null, "", location.href.replace("&intro=1", ""));
    kbIntro({ sound: store().introSound !== false && !A.quiet(K) });
  }

  // Einstellungen der App: kurze Liste, jeder Bereich eine eigene Seite (#conn, #start, #saved, #update)
  if (location.pathname === "/kbapp/options.html") document.addEventListener("DOMContentLoaded", () => {
    const head = document.createElement("div"), $ = (s) => document.querySelector(s);
    head.className = "apphead";
    head.innerHTML = `<button aria-label="Zurück"><svg class="i"><use href="icons.svg#back"/></svg></button><h1></h1>`;
    $("h1").replaceWith(head);
    const intro = document.createElement("label");
    intro.className = "switch";
    intro.innerHTML = `<input type="checkbox"><span></span>Startanimation beim Öffnen zeigen`;
    intro.firstChild.checked = store().intro !== false;
    intro.firstChild.onchange = (e) => set({ intro: e.target.checked });
    const sound = document.createElement("label");
    sound.className = "switch";
    sound.innerHTML = `<input type="checkbox"><span></span><div>Startton<small>Bleibt still, wenn das Handy stumm ist oder schon etwas läuft</small></div>`;
    sound.firstChild.checked = store().introSound !== false;
    sound.firstChild.onchange = (e) => { set({ introSound: e.target.checked }); if (e.target.checked) kbIntroSound(new AudioContext()); };   // gleich anhören
    sound.hidden = !intro.firstChild.checked;             // ohne Animation gibt es auch keinen Ton
    intro.firstChild.addEventListener("change", (e) => (sound.hidden = !e.target.checked));
    $("label:has(#notify)").after(intro, sound);
    const upd = document.createElement("section");
    upd.className = "panel"; upd.id = "updPanel";
    upd.innerHTML = `<p>Updates der App kommen von deinem Kinbox-Server.</p><div class="plist">
      <button class="prow" id="appUpd"><svg class="i"><use href="icons.svg#update"/></svg><span class="t">Nach Update suchen</span></button></div>`;
    upd.querySelector("#appUpd").onclick = () => A.update(K);
    $("#presetPanel").after(upd);
    const pages = [["conn", "plug", "Verbindung", "#connPanel"], ["start", "phone", "Start und Hinweise", "#behaviorPanel"],
      ["saved", "star", "Gemerkte Auswahl", "#presetPanel"], ["update", "update", "App-Update", "#updPanel"]];
    const menu = document.createElement("nav");
    menu.className = "plist appmenu";
    menu.innerHTML = pages.map(([id, ic, name]) => `<button class="prow" data-p="${id}"><svg class="i"><use href="icons.svg#${ic}"/></svg><span class="t">${name}</span><em></em><svg class="i go"><use href="icons.svg#chevron"/></svg></button>`).join("");
    head.after(menu);
    menu.querySelector('[data-p="update"] em').textContent = A.version();
    const was = kbMem.get("prof");
    let first = true;
    kbMem.watch(window, () => kbMem.set("prof", { tab: "app", hash: location.hash, y: scrollY }));
    const show = () => {
      const p = pages.find(([id]) => "#" + id === location.hash);
      head.lastChild.textContent = p ? p[2] : "App & Verbindung";
      menu.hidden = !!p;
      $("body > p.muted").hidden = p?.[0] !== "conn";
      for (const s of document.querySelectorAll("section.panel")) s.classList.toggle("off", "#" + s.id !== p?.[3]);
      if (!first) scrollTo(0, 0);
      kbMem.set("prof", { tab: "app", hash: location.hash, y: first ? was.y : 0 });   // „Profil“ führt wieder hierher
      if (first && was.tab === "app" && (was.hash || "") === location.hash) kbMem.restore(document.scrollingElement, was.y);
      first = false;
      kbUp(p ? $(p[3]) : menu, p?.[0] === "conn" && $("body > p.muted"));
    };
    menu.onclick = (e) => { const b = e.target.closest("[data-p]"); if (b) location.hash = b.dataset.p; };
    addEventListener("hashchange", show);
    head.firstChild.onclick = () => location.hash || /\/library/.test(document.referrer) || !store().serverUrl ? history.back() : (kbMem.set("prof", {}), location.replace("/library#profil"));
    show();
  });
})();
