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
  const num = (css) => {
    ctx.fillStyle = "#000"; ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return (255 << 24) | (r << 16) | (g << 8) | b;
  };
  const color = (name) => { probe.style.color = `var(${name})`; return num(getComputedStyle(probe).color); };
  const page = () => num([document.body, root].map((e) => getComputedStyle(e).backgroundColor).find((c) => !/, 0\)$|^transparent$/.test(c)) || "#000");

  let opening = false, last = "", typed = null;
  const isOpen = (id) => !!$(id)?.open;
  function report() {
    const count = $("queueCount");
    const s = JSON.stringify({
      tab: path === "/library" ? (opening || isOpen("setDlg") ? "PROFILE" : "LIBRARY")
        : path.endsWith("/options.html") ? "SETTINGS"
        : path.endsWith("/popup.html") ? ($("view-queue").hidden ? "DOWNLOAD" : "QUEUE") : "",
      full: isOpen("feedDlg") || (isOpen("playerDlg") && !$("playerDlg").classList.contains("mini")),
      queue: count ? (count.hidden ? 0 : +count.textContent || 0) : null,
      url: typed,
      look: [page(), ...["--bg2", "--line", "--accent", "--accent2", "--muted", "--ok", "--err"].map(color)].join(","),
    });
    if (s !== last) { last = s; KinboxApp.nav(K, s); }
  }
  async function profile() {
    if (opening || isOpen("setDlg")) return;
    opening = true;
    report();
    // warten, bis die Mediathek angemeldet ist, dann ihren eigenen Knopf benutzen
    for (let i = 0, clicked = false; i < 80 && !isOpen("setDlg"); i++) {
      if (!clicked && $("whoName")?.textContent.trim()) { home(); $("whoBtn").click(); clicked = true; }
      await new Promise((r) => setTimeout(r, 100));
    }
    opening = false;
    report();
  }
  function home() {
    document.querySelectorAll("dialog[open]:not(.mini)").forEach((d) => d.close());
    scrollTo({ top: 0, behavior: "smooth" });
  }
  window.kbNav = { report, profile, home };

  const soon = () => setTimeout(report, 0);
  const mo = new MutationObserver(soon);
  mo.observe(root, { attributes: true });
  for (const id of ["setDlg", "playerDlg", "feedDlg", "view-queue"]) if ($(id)) mo.observe($(id), { attributes: true, attributeFilter: ["open", "class", "hidden"] });
  if ($("queueCount")) mo.observe($("queueCount"), { attributes: true, childList: true, characterData: true, subtree: true });
  $("url")?.addEventListener("change", (e) => { typed = e.target.value.trim(); soon(); });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => setTimeout(report, 100));
  if (wantProfile) profile(); else report();
}
