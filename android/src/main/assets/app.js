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
      openOptionsPage: () => (location.href = "/kbapp/options.html"),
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
  css.textContent = `label:has(#showYoutubeButton), label:has(#showSocialButtons), p:has(#shortcuts), #export { display: none !important; }
    /* Startseite: Logo mittig; Bereiche, Name und Verbindungspunkt stehen in der Leiste unten (NavBar.kt) */
    .kb-app .topbar .tabs, .kb-app .topbar .status { display: none; }
    .kb-app .topbar { padding: 12px; border-bottom: none; background: var(--bg); position: relative; }
    .kb-app .topbar::after { content: ""; position: absolute; left: 12px; right: 12px; bottom: 0; height: 1px; background: var(--line); }
    .kb-app .topbar .brand { justify-content: center; font-size: 17px; gap: 9px; }
    .kb-app .topbar .logo { width: 28px; height: 28px; }`;
  document.head.appendChild(css);

  // Einstellungen: App-Version und „Nach Update suchen“ (Update.kt)
  if (location.pathname === "/kbapp/options.html") document.addEventListener("DOMContentLoaded", () => {
    const s = document.createElement("section");
    s.className = "panel";
    s.innerHTML = `<h2>Android-App</h2><p>Updates der App kommen von deinem Kinbox-Server.</p>
      <div class="row"><span style="flex:1"><span>App-Version</span> <b id="appVer"></b></span><button class="btn" id="appUpd">Nach Update suchen</button></div>`;
    s.querySelector("#appVer").textContent = A.version();
    s.querySelector("#appUpd").onclick = () => A.update(K);
    [...document.querySelectorAll("section.panel")].pop().after(s);
  });
})();
