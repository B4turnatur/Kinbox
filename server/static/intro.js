// Startanimation: Das Logo kommt von vorn ins Bild, rutscht nach links und gibt den Namen frei, beides leuchtet kurz auf
// und landet verkleinert genau auf dem Logo der Seite. Antippen oder eine Taste überspringt sie.
// Liegt identisch in extension/lib/intro.js (für die App) und server/static/intro.js – beide gleich halten!
// Muss im <head> aufgerufen werden; bis zum Ende trägt <html> die Klasse kb-intro (App: Leiste unten verborgen).
// sound: Startton mitspielen. Mit Ton kommt das Logo langsamer herein und landet auf dem Schlag; ohne Ton (aus, stumm oder vom
// Browser gesperrt) läuft die kurze Fassung – niemand wartet auf einen Ton, den er nicht hört.
globalThis.kbIntro = ({ sound = false } = {}) => {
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
  let over = false, audio = null, playing = null;
  if (sound) try { audio = new AudioContext(); } catch { /* ohne Ton */ }
  const tone = audio && kbTone.ready(audio);
  const end = (skip) => {
    if (over) return;
    over = true; clearTimeout(safety);
    if (skip) playing?.stop();
    if (audio) setTimeout(() => audio.close().catch(() => {}), skip || !playing ? 400 : 2200);   // sonst ausklingen lassen
    root.classList.remove("kb-intro", "kb-intro-brand");
    box.remove(); css.remove(); removeEventListener("keydown", cut, true);
  };
  const safety = setTimeout(() => end(), 8000);   // egal was passiert: die Seite wird frei
  const cut = () => end(true);
  box.addEventListener("pointerdown", cut);
  addEventListener("keydown", cut, true);

  // das Logo, das am Ende zu sehen ist: Profil-Auswahl oder Kopfzeile
  const brand = () => [...document.querySelectorAll("#picker .brand, .topbar .brand, #side .brand, header .brand")].find((b) => b.getClientRects().length);
  const center = (r) => [r.left + r.width / 2, r.top + r.height / 2];

  async function play() {
    let b = brand();
    if (!b) return end();
    await Promise.race([document.fonts.load('600 30px "Kinbox Name"', "Kinbox"), new Promise((r) => setTimeout(r, 400))]).catch(() => {});
    const buf = await tone;
    if (over) return;
    const slow = buf ? { fly: 1800, name: 40, glow: 1580, shine: 1100 } : { fly: 1000, name: 0, glow: 1680, shine: 750 };   // Millisekunden, passend zum Ton
    const L = b.querySelector(".logo"), N = b.querySelector(".appname");
    const small = L.getBoundingClientRect(), gap = N.getBoundingClientRect().left - small.right;
    const K = Math.min(84, innerWidth * .19) / small.width;   // Vergrößerung gegenüber dem Logo der Seite
    const lock = document.createElement("div"), clip = document.createElement("div"), logo = L.cloneNode(true), name = N.cloneNode(true);
    lock.className = "kbi-lock"; clip.className = "kbi-clip";
    logo.style.cssText = `width:${small.width * K}px;height:${small.height * K}px`;
    name.style.cssText = `font-size:${parseFloat(getComputedStyle(N).fontSize) * K}px;padding-left:${gap * K}px`;
    clip.append(name); lock.append(logo, clip); box.append(lock);
    // Breite nachmessen statt der Schriftgröße zu glauben: Ist am Handy die Schrift größer oder kleiner gestellt, vergrößert
    // Android kleine und große Schrift verschieden stark – am Ende sprang der Name sonst auf eine andere Größe.
    const want = N.getBoundingClientRect().width * K;
    for (let i = 0; i < 4; i++) {
      const have = name.getBoundingClientRect().width - gap * K;
      if (!(have > 0) || Math.abs(have - want) < .4) break;
      name.style.fontSize = parseFloat(name.style.fontSize) * want / have + "px";
    }
    // feste Mitte in Pixeln: blendet die App ihre Leiste ein, springt nichts
    lock.style.left = innerWidth / 2 + "px"; lock.style.top = innerHeight / 2 + "px";
    const half = small.width * K / 2;
    lock.style.transformOrigin = `${half}px 50%`;
    const mid = "translate(-50%, -50%)", zoom = "cubic-bezier(.3, .55, .2, 1)", io = "cubic-bezier(.65, 0, .35, 1)";
    const run = (el, frames, duration, easing, delay = 0) => el.animate(frames, { duration, easing, delay, fill: "both" }).finished;
    lock.style.transform = mid;
    const width = name.getBoundingClientRect().width;
    const glow = (r, l) => ({ filter: `brightness(${l}) drop-shadow(0 0 ${r}px var(--accent))` });
    lock.animate([glow(0, 1), { ...glow(18, 1.3), offset: .45 }, glow(0, 1)], { duration: slow.shine, easing: "ease-in-out", delay: slow.glow });
    try {
      const fly = logo.animate([{ transform: "scale(11)", opacity: 0 }, { transform: "scale(8)", opacity: 1, offset: .15 }, { transform: "scale(1)", opacity: 1 }], { duration: slow.fly, easing: zoom, delay: 80, fill: "both" });
      await fly.ready;                                      // erst wenn das Bild wirklich losläuft, sonst eilt der Ton auf langsamen Geräten voraus
      if (buf && !over) playing = kbTone.start(audio, buf, .08);
      await fly.finished;
      const slide = run(clip, [{ width: 0 }, { width: width + "px" }], 650, io, slow.name);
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
      root.classList.remove("kb-intro-brand");            // das echte Logo liegt schon darunter, das bewegte blendet darüber aus
      await run(lock, [{ opacity: 1 }, { opacity: 0 }], 220, "ease-in-out");
    } catch { /* übersprungen */ }
    end();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", play); else play();
};

// Startton startton.mp3 (liegt neben dieser Datei, erzeugt mit branding/startton.py): leiser Aufbau, der Schlag bei 1,62 s, wenn
// das Logo landet, zweiter Ton bei 2,02 s, wenn der Name herauskommt, klingt bis 5,4 s aus.
globalThis.kbTone = (() => {
  const file = new URL("startton.mp3", document.currentScript?.src || location.href).href;
  const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms, null))]);
  const load = async (ctx) => { const r = await fetch(file); if (!r.ok) throw new Error(r.status); return ctx.decodeAudioData(await r.arrayBuffer()); };
  return {
    load,
    /** Darf und kann der Ton gleich losgehen? → die Tondaten, sonst null (gesperrt: nach 250 ms klar, langsames Netz: nach 700 ms).
     *  Die App sperrt den Ton nie, dort darf er auf langsamen Handys länger brauchen */
    async ready(ctx) {
      const app = !!globalThis.KinboxApp;
      const data = load(ctx).catch(() => null);
      return await within(ctx.resume().then(() => true, () => null), app ? 1200 : 250) ? within(data, app ? 800 : 450) : null;
    },
    start(ctx, buf, wait = 0) {
      const src = ctx.createBufferSource(), vol = ctx.createGain();
      src.buffer = buf; src.connect(vol); vol.connect(ctx.destination); src.start(ctx.currentTime + wait);
      return { stop() { vol.gain.setTargetAtTime(0, ctx.currentTime, .05); }, src };
    },
  };
})();
/** Startton allein anhören (Schalter in den Einstellungen) */
globalThis.kbIntroSound = async (ctx) => {
  const close = () => ctx.close().catch(() => {});
  try { await ctx.resume(); kbTone.start(ctx, await kbTone.load(ctx)).src.onended = close; } catch { close(); }
};

// Seitenwechsel: Elemente von unten hereingleiten lassen (theme.css .kbup). Ein neuer Aufruf beginnt von vorn.
globalThis.kbUp = (...els) => {
  for (const el of els) {
    if (!el) continue;
    clearTimeout(el.kbUpT);
    el.classList.remove("kbup", "kbwait"); void el.offsetWidth; el.classList.add("kbup");
    el.kbUpT = setTimeout(() => el.classList.remove("kbup"), 800);
  }
};

// Wo stand man? Merkt sich je Seite die Stelle (und was dafür offen war), bis die App geschlossen wird.
globalThis.kbMem = {
  busy: false,                                         // gerade beim Wiederherstellen: nichts überschreiben
  get(k) { try { return JSON.parse(sessionStorage.getItem("kb_at_" + k)) || {}; } catch { return {}; } },
  set(k, v) { try { sessionStorage.setItem("kb_at_" + k, JSON.stringify(v)); } catch {} },
  clear() { try { for (const k of Object.keys(sessionStorage)) if (k.startsWith("kb_at_")) sessionStorage.removeItem(k); } catch {} },
  // Inhalt kommt oft erst nach und nach: so lange nachstellen, bis die Stelle erreicht ist – oder jemand selbst scrollt
  restore(el, y) {
    if (!el || !(y > 0)) return;
    const until = performance.now() + 2500;
    let off = false;
    const stop = () => { off = true; this.busy = false; for (const n of ["pointerdown", "wheel", "keydown"]) removeEventListener(n, stop, true); };
    for (const n of ["pointerdown", "wheel", "keydown"]) addEventListener(n, stop, true);
    this.busy = true;
    const step = () => {
      if (off) return;
      el.scrollTop = y;
      if (Math.abs(el.scrollTop - y) > 2 && performance.now() < until) setTimeout(step, 80); else setTimeout(stop, 120);
    };
    step();
  },
  // save() beim Scrollen, höchstens alle 100 ms, und beim Verlassen der Seite
  watch(target, save) {
    let t = 0;
    const now = () => { clearTimeout(t); t = 0; if (!this.busy) save(); };
    target.addEventListener("scroll", () => { t ||= setTimeout(now, 100); }, { passive: true, capture: true });
    addEventListener("pagehide", () => { if (t) now(); });
  },
};
