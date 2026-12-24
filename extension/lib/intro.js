// Startanimation: Das Logo kommt von vorn ins Bild, rutscht nach links und gibt den Namen frei, beides leuchtet kurz auf
// und landet verkleinert genau auf dem Logo der Seite. Antippen oder eine Taste überspringt sie.
// Liegt identisch in extension/lib/intro.js (für die App) und server/static/intro.js – beide gleich halten!
// Muss im <head> aufgerufen werden; bis zum Ende trägt <html> die Klasse kb-intro (App: Leiste unten verborgen).
globalThis.kbIntro = () => {
  const root = document.documentElement;
  if (document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const css = document.createElement("style");
  css.textContent = `
    .kbi { position: fixed; inset: 0; z-index: 2147483000; overflow: hidden; color: var(--text); }
    .kbi-bg { position: absolute; inset: 0; background: var(--bg); }
    .kbi-lock { position: absolute; display: flex; align-items: center; font-weight: 700; }
    .kbi-lock .logo { flex: none; margin: 0; }
    .kbi-clip { overflow: hidden; width: 0; }
    .kbi-clip .appname { display: block; width: max-content; line-height: 1.6; }
    .kb-intro-brand .brand > *, .kb-intro-brand .names > .appname { visibility: hidden; }`;
  const box = document.createElement("div");
  box.className = "kbi"; box.setAttribute("aria-hidden", "true");
  box.innerHTML = `<div class="kbi-bg"></div>`;
  root.append(css, box);
  root.classList.add("kb-intro", "kb-intro-brand");
  let over = false;
  const end = () => {
    if (over) return;
    over = true; clearTimeout(safety);
    root.classList.remove("kb-intro", "kb-intro-brand");
    box.remove(); css.remove(); removeEventListener("keydown", end, true);
  };
  const safety = setTimeout(end, 7000);   // egal was passiert: die Seite wird frei
  box.addEventListener("pointerdown", end);
  addEventListener("keydown", end, true);

  // das Logo, das am Ende zu sehen ist: Profil-Auswahl oder Kopfzeile
  const brand = () => [...document.querySelectorAll("#picker .brand, .topbar .brand, header .brand")].find((b) => b.getClientRects().length);
  const center = (r) => [r.left + r.width / 2, r.top + r.height / 2];

  async function play() {
    let b = brand();
    if (!b) return end();
    await Promise.race([document.fonts.load('600 30px "Kinbox Name"', "Kinbox"), new Promise((r) => setTimeout(r, 400))]).catch(() => {});
    if (over) return;
    const L = b.querySelector(".logo"), N = b.querySelector(".appname");
    const small = L.getBoundingClientRect(), gap = N.getBoundingClientRect().left - small.right;
    const K = Math.min(84, innerWidth * .19) / small.width;   // Vergrößerung gegenüber dem Logo der Seite
    const lock = document.createElement("div"), clip = document.createElement("div"), logo = L.cloneNode(true), name = N.cloneNode(true);
    lock.className = "kbi-lock"; clip.className = "kbi-clip";
    logo.style.cssText = `width:${small.width * K}px;height:${small.height * K}px`;
    name.style.cssText = `font-size:${parseFloat(getComputedStyle(N).fontSize) * K}px;padding-left:${gap * K}px`;
    clip.append(name); lock.append(logo, clip); box.append(lock);
    // feste Mitte in Pixeln: blendet die App ihre Leiste ein, springt nichts
    lock.style.left = innerWidth / 2 + "px"; lock.style.top = innerHeight / 2 + "px";
    const half = small.width * K / 2;
    lock.style.transformOrigin = `${half}px 50%`;
    const mid = "translate(-50%, -50%)", zoom = "cubic-bezier(.3, .55, .2, 1)", io = "cubic-bezier(.65, 0, .35, 1)";
    const run = (el, frames, duration, easing, delay = 0) => el.animate(frames, { duration, easing, delay, fill: "both" }).finished;
    lock.style.transform = mid;
    const width = name.getBoundingClientRect().width;
    try {
      await run(logo, [{ transform: "scale(11)", opacity: 0 }, { transform: "scale(8)", opacity: 1, offset: .15 }, { transform: "scale(1)", opacity: 1 }], 1000, zoom, 80);
      const slide = run(clip, [{ width: 0 }, { width: width + "px" }], 650, io);
      const glow = (r, l) => ({ filter: `brightness(${l}) drop-shadow(0 0 ${r}px var(--accent))` });
      run(lock, [glow(0, 1), { ...glow(18, 1.3), offset: .45 }, glow(0, 1)], 750, "ease-in-out", 600).catch(() => {});
      await slide;
      await new Promise((r) => setTimeout(r, 620));
      if (over) return;
      b = brand() || b;                                     // inzwischen kann die Profil-Auswahl erschienen sein
      const to = b.querySelector(".logo").getBoundingClientRect(), toName = b.querySelector(".appname").getBoundingClientRect();
      const [x0, y0] = center(logo.getBoundingClientRect()), [x1, y1] = center(to), s = to.width / (small.width * K);
      const lift = (center(toName)[1] - y1) / s;            // Name neben dem Logo oder (Mediathek am Handy) höher
      run(clip, [{ transform: "none" }, { transform: `translateY(${lift}px)` }], 700, io).catch(() => {});
      const move = run(lock, [{ transform: mid }, { transform: `translate(calc(-50% + ${x1 - x0}px), calc(-50% + ${y1 - y0}px)) scale(${s})` }], 700, io);
      setTimeout(() => root.classList.remove("kb-intro"), 380);
      run(box.firstChild, [{ opacity: 1 }, { opacity: 0 }], 420, "ease-out", 380).catch(() => {});
      await move;
      await new Promise((r) => setTimeout(r, 120));
    } catch { /* übersprungen */ }
    end();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", play); else play();
};
