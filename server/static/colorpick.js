// Runder Farbwähler: Farbkreis (außen kräftig, innen hell), Regler für die Helligkeit, Hex- und RGB-Angabe.
// Liegt identisch in extension/lib/colorpick.js und server/static/colorpick.js – beide gleich halten!
// kbColor(box, { value, input, change }) – input(hex) beim Ziehen, change(hex) beim Loslassen; gibt { set(hex) } zurück.
globalThis.kbColor = (box, { value, input, change }) => {
  const t = globalThis.t || ((x) => x);
  let h = 0, s = 0, v = 1;                       // Farbton 0–360, Sättigung und Helligkeit 0–1
  const rgb = () => [0, 120, 240].map((o) => {   // HSV → RGB
    const k = Math.abs((((h - o) % 360) + 540) % 360 - 180);
    return Math.round(255 * v * (1 - s * (1 - Math.min(1, Math.max(0, (120 - k) / 60)))));
  });
  const hex = () => "#" + rgb().map((x) => x.toString(16).padStart(2, "0")).join("");
  const parse = (x) => {
    let m = String(x).trim().replace(/^#/, "").toLowerCase();
    if (/^[0-9a-f]{3}$/.test(m)) m = [...m].map((c) => c + c).join("");
    return /^[0-9a-f]{6}$/.test(m) ? "#" + m : null;
  };
  const read = (x) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255), max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    v = max; s = max ? d / max : 0;
    if (d) h = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);   // Grau: Farbton behalten
  };
  box.classList.add("cp");
  box.innerHTML = `<div class="cp-wheel" role="slider" tabindex="0" aria-label="${t("Farbkreis")}" aria-valuemin="0" aria-valuemax="360"><i></i></div>
    <label class="cp-row"><span>${t("Helligkeit")}</span><input type="range" class="cp-v" min="0" max="100"></label>
    <div class="cp-row"><b class="cp-now"></b><input class="cp-hex" maxlength="7" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="${t("Hex-Code")}" placeholder="#e03131"><span class="cp-rgb"></span></div>
    <div class="cp-row cp-dark" hidden>${t("Sehr dunkle Farben sieht man auf dunklem Hintergrund kaum.")}</div>`;
  const $ = (q) => box.querySelector(q), wheel = $(".cp-wheel"), dot = $("i"), field = $(".cp-hex");
  let cur = "#3d6af2";
  const draw = () => {
    const a = h * Math.PI / 180;
    dot.style.left = 50 + 50 * s * Math.cos(a) + "%"; dot.style.top = 50 + 50 * s * Math.sin(a) + "%";
    dot.style.background = $(".cp-now").style.background = cur;
    box.style.setProperty("--cpv", v); box.style.setProperty("--cph", `hsl(${h} 100% 50%)`);
    $(".cp-v").value = Math.round(v * 100); $(".cp-rgb").textContent = "RGB " + [1, 3, 5].map((i) => parseInt(cur.slice(i, i + 2), 16)).join(" · ");
    if (document.activeElement !== field) field.value = cur;
    field.classList.remove("invalid"); $(".cp-dark").hidden = v > .3;
    wheel.setAttribute("aria-valuenow", Math.round(h)); wheel.setAttribute("aria-valuetext", cur);
  };
  const put = (done) => { cur = hex(); draw(); (done ? change : input)?.(cur); };
  const at = (e) => {
    const r = wheel.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1;
    h = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360; s = Math.min(1, Math.hypot(x, y));
    if (v < .15) v = 1;                          // auf Schwarz sähe man beim Drehen nichts
    put(false);
  };
  let drag = false;
  wheel.addEventListener("pointerdown", (e) => { drag = true; wheel.setPointerCapture(e.pointerId); at(e); });
  wheel.addEventListener("pointermove", (e) => { if (drag) at(e); });
  for (const n of ["pointerup", "pointercancel"]) wheel.addEventListener(n, () => { if (drag) { drag = false; put(true); } });
  wheel.addEventListener("keydown", (e) => {
    const k = { ArrowRight: [3, 0], ArrowLeft: [-3, 0], ArrowUp: [0, .04], ArrowDown: [0, -.04] }[e.key]; if (!k) return;
    e.preventDefault(); h = (h + k[0] + 360) % 360; s = Math.min(1, Math.max(0, s + k[1])); put(true);
  });
  $(".cp-v").addEventListener("input", (e) => { v = e.target.value / 100; put(false); });
  $(".cp-v").addEventListener("change", () => put(true));
  field.addEventListener("input", () => { const x = parse(field.value); field.classList.toggle("invalid", !x && field.value.length > 6); if (x && field.value.replace("#", "").length === 6) { cur = x; read(x); draw(); input?.(x); } });
  field.addEventListener("change", () => { const x = parse(field.value); if (!x) return field.classList.add("invalid"); cur = x; read(x); field.value = x; draw(); change?.(x); });
  field.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); field.blur(); } });
  const set = (x) => { const p = parse(x); if (p) { cur = p; read(p); draw(); } };
  set(value || cur);
  return { set };
};

// Ganze Farbauswahl im Bereich „Design“: fertige Farben und eigene Farbe; im Stil „Verlauf“ wahlweise eine zweite Farbe.
// get() → { style, accent, accentB } · preview(look) beim Ziehen · set({ accent } oder { accentB }) speichert. accentB "" = eine Farbe.
globalThis.kbColors = (box, { accents, get, preview, set }) => {
  const t = globalThis.t || ((x) => x), names = { accent: "Farbe", accentB: "Zweite Farbe" };
  const keep = { get: (k) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  box.classList.add("cc");
  box.innerHTML = `<div class="cc-seg" role="group" aria-label="${t("Verlauf")}"><button type="button" data-n="1">${t("Eine Farbe")}</button><button type="button" data-n="2">${t("Zwei Farben")}</button></div>`
    + ["accent", "accentB"].map((k) => `<div class="cc" data-k="${k}"><span class="cc-name"></span><div class="cc-row">`
      + accents.map(([c, n]) => `<button type="button" data-c="${c}" style="background:${c}" title="${t(n)}" aria-label="${t(n)}"></button>`).join("")
      + `<button type="button" class="ownc" title="${t("Eigene Farbe")}" aria-label="${t("Eigene Farbe")}" aria-expanded="false"></button></div><div class="cc-pick" hidden></div></div>`).join("");
  const part = (k) => box.querySelector(`[data-k="${k}"]`), picks = {};
  const open = (k, on) => { part(k).querySelector(".cc-pick").hidden = !on; part(k).querySelector(".ownc").setAttribute("aria-expanded", on); };
  const draw = () => {
    const l = get(), grad = l.style === "gradient", two = grad && !!l.accentB;
    box.querySelector(".cc-seg").hidden = !grad;
    for (const b of box.querySelectorAll(".cc-seg button")) b.setAttribute("aria-pressed", (b.dataset.n === "2") === two);
    part("accentB").hidden = !two;
    part("accent").querySelector(".cc-name").hidden = !two;
    for (const k of ["accent", "accentB"]) {
      const c = l[k], own = !!c && !accents.some(([x]) => x === c), o = part(k).querySelector(".ownc");
      part(k).querySelector(".cc-name").textContent = t(k === "accent" ? "Erste Farbe" : names[k]);
      if (own) keep.set("kinbox_own_" + k, c);
      for (const b of part(k).querySelectorAll("[data-c]")) b.setAttribute("aria-pressed", b.dataset.c === c);
      o.setAttribute("aria-pressed", own); o.style.setProperty("--ownc", own ? c : keep.get("kinbox_own_" + k) || "var(--solid, var(--bg2))");
    }
    if (l.accentB) keep.set("kinbox_b", l.accentB);
  };
  box.addEventListener("click", (e) => {
    const n = e.target.closest(".cc-seg button")?.dataset.n;
    if (n) {
      open("accentB", false);
      const a = get().accent;
      return set({ accentB: n === "1" ? "" : get().accentB || keep.get("kinbox_b") || (a === "#7d5cff" ? "#d6336c" : "#7d5cff") });
    }
    const b = e.target.closest(".cc-row button"); if (!b) return;
    const k = b.closest("[data-k]").dataset.k, el = part(k).querySelector(".cc-pick");
    if (b.dataset.c) { open(k, false); return set({ [k]: b.dataset.c }); }
    if (!el.hidden) return open(k, false);
    open(k === "accent" ? "accentB" : "accent", false); open(k, true);
    picks[k] ||= kbColor(el, { input: (c) => preview({ ...get(), [k]: c }), change: (c) => set({ [k]: c }) });
    picks[k].set(get()[k]);
    el.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });
  draw();
  return { draw };
};
