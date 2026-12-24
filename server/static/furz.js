// Kleiner Spaß: fünfmal schnell aufs Kinbox-Logo klicken. Dazu gehört furz.mp3 daneben:
// Ausschnitt (1:46, gekürzt, lauter gestellt) aus „farts, pieruja“ von Yle Arkisto / Zache, CC BY 3.0
// https://freesound.org/people/YleArkisto/sounds/425594/ · https://creativecommons.org/licenses/by/3.0/
// Beide Dateien liegen identisch in extension/lib/ (Erweiterung und App) und server/static/ – gleich halten!
(() => {
  const CLICKS = 5, WITHIN = 3000;                       // so viele Klicks in so vielen Millisekunden
  let times = [];
  const hit = (e) => e.target.closest?.(".logo, .appname");
  document.addEventListener("mousedown", (e) => { if (e.detail > 1 && hit(e)) e.preventDefault(); });   // sonst markiert schnelles Klicken den Namen
  document.addEventListener("click", (e) => {
    if (!hit(e)) return void (times = []);
    const now = performance.now();
    times = [...times.filter((x) => now - x < WITHIN), now];
    if (times.length === 2) load().catch(() => {});
    if (times.length >= CLICKS) { times = []; play(); }
  });

  // vor dem fünften Klick schon laden, damit es sofort losgeht
  const file = new URL("furz.mp3", document.currentScript.src).href;
  let sound;
  const load = () => sound ??= fetch(file).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch((e) => { sound = null; throw e; });

  async function play() {
    let ctx;
    try {
      ctx = new AudioContext();
      const src = ctx.createBufferSource();
      src.buffer = await ctx.decodeAudioData((await load()).slice(0));   // slice: decodeAudioData verbraucht die Daten
      src.connect(ctx.destination);
      src.onended = () => ctx.close().catch(() => {});
      src.start();
    } catch { ctx?.close().catch(() => {}); /* ohne Ton */ }
  }
})();
