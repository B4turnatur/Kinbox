// Startanimation: Das Logo kommt von vorn ins Bild, rutscht nach links und gibt den Namen frei, beides leuchtet kurz auf
// und landet verkleinert genau auf dem Logo der Seite. Antippen oder eine Taste überspringt sie.
// Liegt identisch in extension/lib/intro.js (für die App) und server/static/intro.js – beide gleich halten!
// Muss im <head> aufgerufen werden; bis zum Ende trägt <html> die Klasse kb-intro (App: Leiste unten verborgen).
// sound: Startton mitspielen (Browser lassen Ton ohne Antippen oft nicht zu – dann bleibt es still).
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
  const end = (skip) => {
    if (over) return;
    over = true; clearTimeout(safety);
    if (skip) playing?.stop();
    if (audio) setTimeout(() => audio.close().catch(() => {}), skip || !playing ? 400 : 1500);   // sonst ausklingen lassen
    root.classList.remove("kb-intro", "kb-intro-brand");
    box.remove(); css.remove(); removeEventListener("keydown", cut, true);
  };
  const safety = setTimeout(() => end(), 7000);   // egal was passiert: die Seite wird frei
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
    if (over) return;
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
    const began = performance.now();
    audio?.resume().then(() => {                          // nur, wenn der Ton noch zum Bild passt
      const late = (performance.now() - began) / 1000;
      if (!over && late < .3) playing = kbIntroSound(audio, audio.currentTime + Math.max(.01, .06 - late));
    }).catch(() => {});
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
      root.classList.remove("kb-intro-brand");            // das echte Logo liegt schon darunter, das bewegte blendet darüber aus
      await run(lock, [{ opacity: 1 }, { opacity: 0 }], 220, "ease-in-out");
    } catch { /* übersprungen */ }
    end();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", play); else play();
};

// Startton, im Browser erzeugt (keine Datei, keine fremden Rechte): leiser Luftzug, weicher Schlag, wenn das Logo landet,
// zweiter Ton, wenn der Name herauskommt, Klang läuft aus (gut 3 s). ctx darf auch ein OfflineAudioContext sein.
globalThis.kbIntroSound = (ctx, at = ctx.currentTime + .03) => {
  const LAND = .78, NAME = 1.14;                       // Sekunden nach dem Start der Animation
  const out = ctx.createGain(), room = ctx.createGain(), limit = ctx.createDynamicsCompressor();
  out.gain.value = .62; out.connect(limit); limit.connect(ctx.destination);
  for (const [time, pan] of [[.093, -.6], [.137, .6]]) {   // zwei kurze Echos links und rechts als kleiner Raum
    const d = ctx.createDelay(1), back = ctx.createGain(), soft = ctx.createBiquadFilter(), side = ctx.createStereoPanner();
    d.delayTime.value = time; back.gain.value = .46; soft.type = "lowpass"; soft.frequency.value = 2400; side.pan.value = pan;
    room.connect(d); d.connect(soft); soft.connect(back); back.connect(d); soft.connect(side); side.connect(out);
  }
  room.gain.value = .3;
  const env = (vol, t, attack, len) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(.0001, at + t); g.gain.exponentialRampToValueAtTime(vol, at + t + attack);
    g.gain.exponentialRampToValueAtTime(.0001, at + t + len);
    g.connect(out); g.connect(room);
    return g;
  };
  const tone = (type, from, vol, t, attack, len, to) => {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(from, at + t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, at + t + Math.min(len, .22));
    o.connect(env(vol, t, attack, len)); o.start(at + t); o.stop(at + t + len + .05);
  };
  // Luftzug, während das Logo heranfliegt
  const n = ctx.createBufferSource(), buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const air = ctx.createBiquadFilter(), g = ctx.createGain();
  n.buffer = buf; air.type = "bandpass"; air.Q.value = .9;
  air.frequency.setValueAtTime(260, at); air.frequency.exponentialRampToValueAtTime(3200, at + LAND);
  g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(.2, at + LAND - .06); g.gain.exponentialRampToValueAtTime(.0001, at + LAND + .14);
  n.connect(air); air.connect(g); g.connect(out); g.connect(room); n.start(at); n.stop(at + LAND + .2);
  tone("sine", 128, .62, LAND, .008, .5, 49);                                      // weicher Schlag
  for (const [f, v] of [[146.83, .13], [220, .1], [369.99, .06]]) tone("triangle", f, v, LAND, .09, 3.3);   // Klangteppich D-Dur
  for (const [f, t] of [[440, LAND], [659.26, NAME]])                              // zwei Glockentöne
    for (const [m, v] of [[1, .24], [2, .06], [3.01, .022]]) tone("sine", f * m, v, t, .006, 3 / Math.sqrt(m));
  return { stop() { out.gain.setTargetAtTime(0, ctx.currentTime, .05); } };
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
