// Linien-Icons für die Kinbox-Knöpfe auf fremden Seiten (Kopie aus icons.svg – dort kein Zugriff auf die Datei).
(() => {
  const P = {
    "download": "<path d=\"M12 15V3\"/><path d=\"m7 10 5 5 5-5\"/><path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/>",
    "sliders": "<path d=\"M4 21v-7\"/><path d=\"M4 10V3\"/><path d=\"M12 21v-9\"/><path d=\"M12 8V3\"/><path d=\"M20 21v-5\"/><path d=\"M20 12V3\"/><path d=\"M2 14h4\"/><path d=\"M10 8h4\"/><path d=\"M18 16h4\"/>",
    "chevron": "<path d=\"m6 9 6 6 6-6\"/>",
    "star": "<path d=\"m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z\"/>",
    "play": "<path d=\"M6 3v18l14-9z\"/>",
    "music": "<path d=\"M9 18V5l12-2v13\"/><circle cx=\"6\" cy=\"18\" r=\"3\"/><circle cx=\"18\" cy=\"16\" r=\"3\"/>",
    "chat": "<path d=\"M7.9 20A9 9 0 1 0 4 16.1L2 22Z\"/>",
    "image": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><circle cx=\"9\" cy=\"9\" r=\"2\"/><path d=\"m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21\"/>",
    "mic": "<path d=\"M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z\"/><path d=\"M19 10v2a7 7 0 0 1-14 0v-2\"/><path d=\"M12 19v3\"/>",
    "playlist": "<path d=\"M21 15V6\"/><path d=\"M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z\"/><path d=\"M12 12H3\"/><path d=\"M16 6H3\"/><path d=\"M12 18H3\"/>",
    "check": "<path d=\"M20 6 9 17l-5-5\"/>",
    "swap": "<path d=\"M8 3 4 7l4 4\"/><path d=\"M4 7h16\"/><path d=\"m16 21 4-4-4-4\"/><path d=\"M20 17H4\"/>",
    "scissors": "<circle cx=\"6\" cy=\"6\" r=\"3\"/><path d=\"M8.12 8.12 12 12\"/><path d=\"M20 4 8.12 15.88\"/><circle cx=\"6\" cy=\"18\" r=\"3\"/><path d=\"M14.8 14.8 20 20\"/>",
    "folder": "<path d=\"M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z\"/>",
    "back": "<path d=\"m12 19-7-7 7-7\"/><path d=\"M19 12H5\"/>",
    "ban": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m4.9 4.9 14.2 14.2\"/>"
  };
  const LOGO = "<path d=\"M126.3 107.6A13.3 13.3 0 0 1 139.6 94.3L198.6 94.3A13.3 13.3 0 0 1 211.9 107.6L211.9 296.7A1.7 1.7 0 0 0 213.6 298.4L250.4 298.4A9.5 9.5 0 0 1 257.9 313.7L178.7 415.6A11.6 11.6 0 0 1 160.3 415.6L81.0 313.7A9.5 9.5 0 0 1 88.5 298.4L124.7 298.4A1.7 1.7 0 0 0 126.3 296.7Z\"/><path d=\"M316.5 100.0A15.0 15.0 0 0 1 328.3 94.3L407.4 94.3A8.3 8.3 0 0 1 414.0 107.7L282.3 277.1A2.5 2.5 0 0 1 280.3 278.1L231.2 278.1A1.3 1.3 0 0 1 229.9 276.8L229.9 212.1A1.7 1.7 0 0 1 230.3 211.1Z\"/><path d=\"M317.3 266.2A1.3 1.3 0 0 1 319.4 266.2L426.5 404.0A10.0 10.0 0 0 1 418.6 420.1L342.1 420.1A13.3 13.3 0 0 1 331.6 414.9L267.3 332.1A1.3 1.3 0 0 1 267.3 330.5Z\"/>";   // K aus dem Logo, einfarbig
  const MAP = { "★": "star", "▶": "play", "♪": "music", "♫": "music", "💬": "chat", "🖼": "image", "🎙": "mic" };
  globalThis.kbIcon = (name) => {
    if (name === "logo") return `<svg class="kb-i" viewBox="79 82 350 350" fill="currentColor" aria-hidden="true">${LOGO}</svg>`;
    const d = P[MAP[name] || name];
    return d ? `<svg class="kb-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>` : "";
  };
})();
