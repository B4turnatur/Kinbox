// Aussehen (Stil + Akzentfarbe) sofort anwenden. localStorage dient als schneller
// Zwischenspeicher, damit das Popup nicht kurz im Standard-Design aufblitzt.
(() => {
  const d = document.documentElement;
  /** Schriftfarbe für einen Verlauf aus zwei Farben: weiß; ist eine davon zu hell dafür, die auf beiden besser lesbare */
  const onBoth = (a, b) => {
    const L = [a, b].map((x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255).map((v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4))
      .map(([r, g, b]) => .2126 * r + .7152 * g + .0722 * b);
    const white = 1.05 / (Math.max(...L) + .05), black = (Math.min(...L) + .05) / .05;
    return white >= 2.6 || white >= black ? "#fff" : "#000";
  };
  const apply = window.kbLook = (s) => {
    d.dataset.style = s.style || "classic";
    const accent = s.accent || "#3d6af2";
    d.style.setProperty("--accent", accent);
    for (const [k, v] of [["--accent-b", s.accentB], ["--on-b", s.accentB && onBoth(accent, s.accentB)]])   // nur im Stil „Verlauf“
      v ? d.style.setProperty(k, v) : d.style.removeProperty(k);
    if (!window.KinboxApp) d.dataset.layout = ["side", "kino", "legacy"].includes(s.layout) ? s.layout : "side";   // Aufbau (shell.css), nur im Browser
    try { localStorage.kbLook = JSON.stringify({ style: s.style, accent: s.accent, accentB: s.accentB, layout: s.layout }); } catch {}
  };
  try { apply(JSON.parse(localStorage.kbLook || "{}")); } catch {}
  chrome.storage.sync.get({ style: "classic", accent: "#3d6af2", accentB: "", layout: "side" }, apply);
})();
