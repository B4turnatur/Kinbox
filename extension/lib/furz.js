// Kleiner Spaß: fünfmal schnell aufs Kinbox-Logo klicken. Das Geräusch entsteht im Browser (keine Datei) und klingt jedes Mal etwas anders.
// Liegt identisch in extension/lib/furz.js (Erweiterung und App) und server/static/furz.js – beide gleich halten!
(() => {
  const CLICKS = 5, WITHIN = 3000;                       // so viele Klicks in so vielen Millisekunden
  let times = [];
  const hit = (e) => e.target.closest?.(".logo, .appname");
  document.addEventListener("mousedown", (e) => { if (e.detail > 1 && hit(e)) e.preventDefault(); });   // sonst markiert schnelles Klicken den Namen
  document.addEventListener("click", (e) => {
    if (!hit(e)) return void (times = []);
    const now = performance.now();
    times = [...times.filter((x) => now - x < WITHIN), now];
    if (times.length >= CLICKS) { times = []; play(); }
  });

  function play() {
    try {
      const ctx = new AudioContext(), src = ctx.createBufferSource(), soft = ctx.createBiquadFilter();
      const data = kbFurz(ctx.sampleRate), buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
      buf.copyToChannel(data, 0);
      src.buffer = buf; soft.type = "lowpass"; soft.frequency.value = 1500;
      src.connect(soft); soft.connect(ctx.destination);
      src.onended = () => ctx.close().catch(() => {});
      src.start();
    } catch { /* ohne Ton */ }
  }

  /** Lauter kurze „Flatterer“ hintereinander, die tiefer werden und am Ende stottern */
  globalThis.kbFurz = (rate, rnd = Math.random) => {
    const len = .7 + rnd() * .6, base = 85 + rnd() * 40, out = new Float32Array(Math.round(len * rate));
    let phase = 1, since = 0, power = 1, wobble = 1, peak = 0;
    for (let i = 0; i < out.length; i++) {
      const p = i / out.length;
      phase += base * wobble * (1 + .18 * Math.sin(p * 9)) * (1 - .45 * p) / rate;
      if (phase >= 1) {                                  // nächster Flatterer: jeder etwas anders laut und lang
        phase -= 1; since = 0; wobble = .85 + rnd() * .3;
        power = p > .72 && rnd() < .4 ? .08 : .65 + rnd() * .35;
      }
      const s = since++ / rate;
      const flap = Math.exp(-s * 95) * (Math.sin(2 * Math.PI * 175 * s) + .55 * Math.sin(2 * Math.PI * 430 * s) + (rnd() - .5) * .7);
      out[i] = flap * power * Math.min(1, p * len / .02) * Math.min(1, (1 - p) * 4);
      peak = Math.max(peak, Math.abs(out[i]));
    }
    for (let i = 0; i < out.length; i++) out[i] *= .85 / peak;
    return out;
  };
})();
