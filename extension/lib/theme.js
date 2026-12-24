// Aussehen (Stil + Akzentfarbe) sofort anwenden. localStorage dient als schneller
// Zwischenspeicher, damit das Popup nicht kurz im Standard-Design aufblitzt.
(() => {
  const d = document.documentElement;
  const apply = window.kbLook = (s) => {
    d.dataset.style = s.style || "classic";
    const accent = s.accent || "#3d6af2";
    d.style.setProperty("--accent", accent);
    try { localStorage.kbLook = JSON.stringify({ style: s.style, accent: s.accent }); } catch {}
  };
  try { apply(JSON.parse(localStorage.kbLook || "{}")); } catch {}
  chrome.storage.sync.get({ style: "classic", accent: "#3d6af2" }, apply);
})();
