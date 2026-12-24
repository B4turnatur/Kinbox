// Läuft in der App auf jeder eigenen Seite (MainActivity.inject) und meldet der Leiste unten, was zu sehen ist:
// Bereich, Vollbild-Fenster (Player, Clips), Zahl der Aufträge, eingetippter Link und die Farben der Seite.
(K, wantProfile) => {
  if (window.kbNav) { if (wantProfile) window.kbNav.profile(); else window.kbNav.report(); return; }
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement, path = location.pathname;
  const probe = document.createElement("i");
  probe.hidden = true;
  document.body.append(probe);
  const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  // Über den Canvas, weil der Browser color-mix() & Co. nicht als rgb() zurückgibt; Ergebnis als Android-Farbzahl
  // base: worauf eine durchscheinende Farbe liegt (Stil „Verlauf“)
  const num = (css, base) => {
    for (const c of [base || "#000", css]) { ctx.fillStyle = "#000"; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); }
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return (255 << 24) | (r << 16) | (g << 8) | b;
  };
  const read = (name) => { probe.style.color = `var(${name})`; return getComputedStyle(probe).color; };
  const color = (name) => { const bar = read("--bar, var(--bg2)"); return num(read(name), bar); };
  const page = () => num([document.body, root].map((e) => getComputedStyle(e).backgroundColor).find((c) => !/, 0\)$|^transparent$/.test(c)) || "#000");

  // Zurück aus „App & Verbindung“: die Mediathek öffnet das Profil selbst (bis dahin schon als „Profil“ anzeigen)
  const selfOpen = !!history.state?.set;
  let opening = false, last = "", typed = null;
  const isOpen = (id) => !!$(id)?.open;
  function report() {
    const css = getComputedStyle(root);
    const count = $("queueCount");
    const s = JSON.stringify({
      tab: path === "/library" ? (opening || isOpen("setDlg") ? "PROFILE" : "LIBRARY")
        : path.endsWith("/options.html") ? "PROFILE"
        : path.endsWith("/popup.html") ? ($("view-queue").hidden ? "DOWNLOAD" : "QUEUE") : "",
      profile: window.kbProfile || null,   // angemeldetes Profil samt Aussehen: gilt auch für die Seiten der App
      online: window.kbOnline ?? null,
      full: root.classList.contains("kb-intro") || $("picker")?.hidden === false || isOpen("feedDlg") || (isOpen("playerDlg") && !$("playerDlg").classList.contains("mini")),
      queue: count ? (count.hidden ? 0 : +count.textContent || 0) : null,
      url: typed,
      look: [page(), ...["--bar, var(--bg2)", "--line", "--accent", "--accent2", "--muted", "--ok", "--err"].map(color), css.getPropertyValue("--end").trim() ? color("--end") : page()].join(","),
    });
    if (s !== last) { last = s; KinboxApp.nav(K, s); }
  }
  async function profile(self = false) {   // self: die Mediathek öffnet es von allein
    if (isOpen("setDlg")) {                                // schon da: eine Ebene zurück, in der Übersicht nach oben
      if ($("setBack")?.hidden === false) $("setBack").click();
      else document.querySelector('#setDlg > [data-p="home"]')?.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (opening) return;
    opening = true;
    report();
    // warten, bis die Mediathek angemeldet ist, dann ihren eigenen Knopf benutzen
    for (let i = 0, clicked = self; i < 80 && !isOpen("setDlg"); i++) {
      if (!clicked && $("whoName")?.textContent.trim()) { shut(); $("whoBtn").click(); clicked = true; }
      await new Promise((r) => setTimeout(r, 100));
    }
    opening = false;
    report();
  }
  const shut = () => { const open = document.querySelectorAll("dialog[open]:not(.mini)"); open.forEach((d) => d.close()); return open.length; };
  // „Mediathek“ angetippt: aus dem Profil an die alte Stelle, sonst (schon da) nach oben
  function home() { if (!shut()) scrollTo({ top: 0, behavior: "smooth" }); }
  function back() {                                      // Zurück-Taste: true = hier erledigt
    if (!isOpen("setDlg") || $("setBack")?.hidden !== false) return false;
    $("setBack").click();
    return true;
  }
  window.kbNav = { report, profile, home, back };

  const soon = () => setTimeout(report, 0);
  const mo = new MutationObserver(soon);
  mo.observe(root, { attributes: true });
  for (const id of ["setDlg", "playerDlg", "feedDlg", "view-queue", "picker"]) if ($(id)) mo.observe($(id), { attributes: true, attributeFilter: ["open", "class", "hidden"] });
  if ($("queueCount")) mo.observe($("queueCount"), { attributes: true, childList: true, characterData: true, subtree: true });
  document.addEventListener("kbprofile", soon);
  // Mediathek vor 3.28: dort fehlt der Weg zu den Einstellungen der App
  if ($("setTabs")) {
    const b = document.createElement("button");
    b.textContent = "App & Verbindung";
    b.onclick = () => (location.href = "/kbapp/options.html");
    $("setTabs").append(b);
  }
  $("url")?.addEventListener("change", (e) => { typed = e.target.value.trim(); soon(); });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => setTimeout(report, 100));
  if ((wantProfile || selfOpen) && !isOpen("setDlg")) profile(selfOpen); else report();
}
