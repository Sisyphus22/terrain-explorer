// ---------- Drawing styles: Clean, Pencil sketch, Watercolour, Markers ----------
// Each hand style recolours the live map and, when the map is still, gives it a loose hand-drawn wobble.
// Saved PNGs and section drawings get the full treatment: wobble, doubled strokes, washes or marker streaks,
// paper grain and handwritten lettering. Your own layers keep their colours.
(() => {
const KEY = "terrain-explorer-style";
const HAND = "'Architects Daughter', 'Segoe Print', 'Comic Sans MS', cursive";
const RASTERS = ["esri-imagery", "esri-topo", "nsw-imagery", "nsw-topo", "nsw-base"];

const STYLES = {
  pencil: {
    paper: "#f2eee4", contour: "#6f6b64", rgb: "242,238,228",
    map: {
      landcover: { "fill-color": "#e8e4d9" }, landuse: { "fill-color": "#ebe7dc" },
      park: { "fill-color": "#e2e0d3", "fill-outline-color": "#8f8b82" }, water: { "fill-color": "#dcdcd5" },
      rivers: { "line-color": "#6b6a66" }, bounds: { "line-color": "#9b978f" }, tracks: { "line-color": "#7b776f" },
      "road-casing": { "line-color": "#5a5752" }, "road-fill": { "line-color": "#f2eee4" }, runways: { "line-color": "#bdb9b0" },
      rail: { "line-color": "#5f5c57" }, "rail-dash": { "line-color": "#f2eee4" },
      buildings: { "fill-color": "#ebe7dd", "fill-outline-color": "#3f3c38" }, buildings3d: { "fill-extrusion-color": "#e6e2d8" },
      "relief-live": { "hillshade-shadow-color": "#3d3a35", "hillshade-accent-color": "#2c2a27" },
    },
    label: "#3f3d39", raster: { "raster-saturation": -1, "raster-contrast": 0.08 },
    fx: { amp: 1.8, cell: 40, ghost: [1.1, -0.8], grain: 0.8 },
  },
  watercolour: {
    paper: "#f8f4ea", contour: "#9b7b5c", rgb: "248,244,234",
    map: {
      landcover: { "fill-color": "#d6e4bf" }, landuse: { "fill-color": "#f0e3cf" },
      park: { "fill-color": "#b9d89c", "fill-outline-color": "#93b978" }, water: { "fill-color": "#a6cbe8" },
      rivers: { "line-color": "#5f97c8" }, bounds: { "line-color": "#b49cc4" }, tracks: { "line-color": "#a88f72" },
      "road-casing": { "line-color": "#b39c80" }, "road-fill": { "line-color": "#f8f4ea" }, runways: { "line-color": "#d8cbb8" },
      rail: { "line-color": "#7f6a58" }, "rail-dash": { "line-color": "#f8f4ea" },
      buildings: { "fill-color": "#eccfae", "fill-outline-color": "#8e6a4c" }, buildings3d: { "fill-extrusion-color": "#ecc9a3" },
      "relief-live": { "hillshade-shadow-color": "#6b5847", "hillshade-accent-color": "#4f4034" },
    },
    label: "#5a4632", raster: { "raster-saturation": -0.25, "raster-contrast": -0.1, "raster-brightness-min": 0.08 },
    fx: { amp: 2.4, cell: 56, bleed: 2.2, ghost: [0.7, 0.5], grain: 0.9, blotch: 0.3 },
  },
  markers: {
    paper: "#fbfaf6", contour: "#5a5a5a", rgb: "251,250,246",
    map: {
      landcover: { "fill-color": "#d2e6b6" }, landuse: { "fill-color": "#ece8e1" },
      park: { "fill-color": "#9fd18b", "fill-outline-color": "#4b8a3d" }, water: { "fill-color": "#80c4ec" },
      rivers: { "line-color": "#2b84c8" }, bounds: { "line-color": "#8f6bb6" }, tracks: { "line-color": "#6d5a46" },
      "road-casing": { "line-color": "#262626" }, "road-fill": { "line-color": "#ffffff" }, runways: { "line-color": "#c9c6c0" },
      rail: { "line-color": "#2e2e2e" }, "rail-dash": { "line-color": "#fbfaf6" },
      buildings: { "fill-color": "#bab7b1", "fill-outline-color": "#1f1f1f" }, buildings3d: { "fill-extrusion-color": "#c4c1bb" },
      "relief-live": { "hillshade-shadow-color": "#3a3a3a", "hillshade-accent-color": "#222" },
    },
    label: "#1f1f1f", raster: { "raster-saturation": 0.25, "raster-contrast": 0.15 },
    fx: { amp: 1.4, cell: 28, ghost: [1.1, 1.1], grain: 0.55, streaks: 0.2 },
  },
};
const LABELS = ["river-names", "water-names", "road-names", "poi", "peaks", "places"];

let style = "clean";
try { const v = localStorage.getItem(KEY); if (STYLES[v]) style = v; } catch {}
const orig = {};
let contourBefore = null;

// ---- paper and pigment textures (seamless tiles, made once) ----
function rnd(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const tiles = {};
function tile(kind) {
  if (tiles[kind]) return tiles[kind];
  const S = 384, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d"), r = rnd(kind === "paper" ? 12345 : 999);
  const wrap = (x, y, f) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) f(x + ox, y + oy); };
  g.fillStyle = "#fff"; g.fillRect(0, 0, S, S);
  if (kind === "paper") {
    for (let i = 0; i < 26; i++) {
      const x0 = r() * S, y0 = r() * S, rad = 25 + r() * 60, al = 0.025 + r() * 0.025;
      wrap(x0, y0, (x, y) => { const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(170,150,120,${al})`); gr.addColorStop(1, "rgba(170,150,120,0)"); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); });
    }
    g.lineCap = "round";
    for (let i = 0; i < 900; i++) {
      const x0 = r() * S, y0 = r() * S, a = r() * Math.PI, l = 3 + r() * 10, bx = (r() - 0.5) * 2, by = (r() - 0.5) * 2;
      g.strokeStyle = `rgba(120,110,95,${0.05 + r() * 0.07})`; g.lineWidth = 0.4 + r() * 0.4;
      wrap(x0, y0, (x, y) => { if (x < -12 || y < -12 || x > S + 12 || y > S + 12) return; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + bx, y + Math.sin(a) * l * 0.5 + by, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); });
    }
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(80,74,64,${0.04 + r() * 0.08})`; g.fillRect(r() * S, r() * S, 0.8, 0.8); }
  } else if (kind === "blotch") {          // uneven pigment for watercolour washes (soft clouds + granulation)
    for (let i = 0; i < 90; i++) {
      const x0 = r() * S, y0 = r() * S, rad = 18 + r() * 60, al = 0.18 + r() * 0.3;
      wrap(x0, y0, (x, y) => { const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(0,0,0,${al})`); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); });
    }
    for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.3})`; g.fillRect(r() * S, r() * S, 1.3, 1.3); }
  } else if (kind === "streaks") {         // marker strokes at 45°, seamless
    for (let i = 0; i < 40; i++) {
      const y0 = r() * S, w = 7 + r() * 9, al = 0.25 + r() * 0.45;
      wrap(0, y0, (x, y) => { g.strokeStyle = `rgba(0,0,0,${al})`; g.lineWidth = w; g.beginPath(); g.moveTo(-10, y + 10); g.lineTo(S + 10, y - S - 10); g.stroke(); });
    }
  }
  return (tiles[kind] = c);
}

// ---- the hand-drawn treatment for a region of a 2D canvas ----
function wobble(ctx, x, y, w, h, amp, cell) {
  const src = ctx.getImageData(x, y, w, h), out = ctx.createImageData(w, h), s = src.data, o = out.data;
  const gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2, r = rnd(777), nx = new Float32Array(gw * gh), ny = new Float32Array(gw * gh);
  for (let i = 0; i < nx.length; i++) { nx[i] = (r() * 2 - 1) * amp; ny[i] = (r() * 2 - 1) * amp; }
  for (let py = 0; py < h; py++) {
    const gy = py / cell, j = Math.floor(gy), fy = gy - j;
    for (let px = 0; px < w; px++) {
      const gx = px / cell, i = Math.floor(gx), fx = gx - i, k = j * gw + i;
      const dx = (nx[k] * (1 - fx) + nx[k + 1] * fx) * (1 - fy) + (nx[k + gw] * (1 - fx) + nx[k + gw + 1] * fx) * fy;
      const dy = (ny[k] * (1 - fx) + ny[k + 1] * fx) * (1 - fy) + (ny[k + gw] * (1 - fx) + ny[k + gw + 1] * fx) * fy;
      const sx = Math.min(w - 1, Math.max(0, Math.round(px + dx))), sy = Math.min(h - 1, Math.max(0, Math.round(py + dy)));
      const a = (sy * w + sx) * 4, b = (py * w + px) * 4;
      o[b] = s[a]; o[b + 1] = s[a + 1]; o[b + 2] = s[a + 2]; o[b + 3] = 255;
    }
  }
  ctx.putImageData(out, x, y);
}
// darken only where there is ink or paint (not the bare paper), by the tile's darkness
const tileData = {};
function inkTexture(ctx, kind, x, y, w, h, strength, u, paperHex) {
  const S = 384;
  if (!tileData[kind]) { const d = tile(kind).getContext("2d").getImageData(0, 0, S, S).data, t = new Float32Array(S * S); for (let i = 0; i < S * S; i++) t[i] = 1 - d[i * 4] / 255; tileData[kind] = t; }
  const t = tileData[kind], img = ctx.getImageData(x, y, w, h), p = img.data;
  const pr = parseInt(paperHex.slice(1, 3), 16), pg = parseInt(paperHex.slice(3, 5), 16), pb = parseInt(paperHex.slice(5, 7), 16), pl = 0.3 * pr + 0.59 * pg + 0.11 * pb;
  const pc = Math.abs(pr - pg) + Math.abs(pg - pb);                // the paper's own tint is not paint
  for (let py = 0; py < h; py++) {
    const ty = (Math.floor(py / u) % S) * S;
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4, r = p[i], g = p[i + 1], b = p[i + 2];
      const ink = Math.min(1, Math.max(0, (pl - (0.3 * r + 0.59 * g + 0.11 * b)) / pl * 3 - 0.12 + Math.max(0, Math.abs(r - g) + Math.abs(g - b) - pc - 8) / 60));
      if (ink <= 0) continue;
      const f = 1 - strength * t[ty + Math.floor(px / u) % S] * ink;
      p[i] = r * f; p[i + 1] = g * f; p[i + 2] = b * f;
    }
  }
  ctx.putImageData(img, x, y);
}
function texture(ctx, kind, x, y, w, h, alpha, u, mode = "multiply") {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.globalCompositeOperation = mode; ctx.globalAlpha = alpha;
  const pat = ctx.createPattern(tile(kind), "repeat"); if (pat.setTransform && u !== 1) pat.setTransform(new DOMMatrix().scale(u));
  ctx.fillStyle = pat; ctx.fillRect(x, y, w, h); ctx.restore();
}
function handDraw(ctx, x, y, w, h, u = 1, name = style) {
  const S = STYLES[name]; if (!S) return;
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h); if (w < 2 || h < 2) return;
  const f = S.fx;
  wobble(ctx, x, y, w, h, f.amp * u, Math.max(8, Math.round(f.cell * u)));
  const copy = document.createElement("canvas"); copy.width = w; copy.height = h; copy.getContext("2d").drawImage(ctx.canvas, x, y, w, h, 0, 0, w, h);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (f.bleed) {            // watercolour: colours run a little, then the pen lines come back
    ctx.filter = `blur(${f.bleed * u}px)`; ctx.globalAlpha = 0.6; ctx.drawImage(copy, x, y); ctx.filter = "none";
    ctx.globalAlpha = 0.6; ctx.globalCompositeOperation = "multiply"; ctx.drawImage(copy, x, y);
  }
  if (f.ghost) {            // a second, slightly offset pass, as when you go over a line twice
    ctx.globalAlpha = name === "markers" ? 0.55 : 0.8; ctx.globalCompositeOperation = "darken";
    ctx.drawImage(copy, x + f.ghost[0] * u, y + f.ghost[1] * u);
  }
  ctx.restore();
  if (f.blotch) inkTexture(ctx, "blotch", x, y, w, h, f.blotch, u, S.paper);
  if (f.streaks) inkTexture(ctx, "streaks", x, y, w, h, f.streaks, u, S.paper);
  texture(ctx, "paper", x, y, w, h, f.grain, u);
}

// ---- live map ----
const mapEl = document.getElementById("map");
map.on("movestart", () => mapEl.classList.remove("still"));
map.on("idle", () => mapEl.classList.add("still"));
function apply() {
  const S = STYLES[style];
  document.body.classList.remove("st-pencil", "st-watercolour", "st-markers");
  if (S) document.body.classList.add("st-" + style);
  document.querySelectorAll("#styleChoice button").forEach(b => b.classList.toggle("on", b.dataset.s === style));
  document.getElementById("paperGrain").style.backgroundImage = S ? `url(${tile("paper").toDataURL()})` : "";
  whenReady(() => {
    const want = {};
    for (const n of Object.keys(STYLES)) {          // every property any style touches, so switching styles restores cleanly
      const st = STYLES[n];
      for (const [id, props] of Object.entries(st.map)) for (const p of Object.keys(props)) (want[id] ||= {})[p] = S ? S.map[id]?.[p] : undefined;
      for (const id of RASTERS) for (const p of Object.keys(st.raster)) (want[id] ||= {})[p] = S ? S.raster[p] : undefined;
      for (const id of LABELS) { (want[id] ||= {})["text-color"] = S ? S.label : undefined; want[id]["text-halo-color"] = S ? S.paper : undefined; }
    }
    (want.paper ||= {})["background-color"] = S ? S.paper : undefined;
    (want["contour-labels"] ||= {})["text-halo-color"] = S ? S.paper : undefined;
    for (const [id, props] of Object.entries(want)) {
      if (!map.getLayer(id)) continue;
      for (const [p, v] of Object.entries(props)) {
        const key = id + "|" + p;
        if (!(key in orig)) orig[key] = map.getPaintProperty(id, p);
        map.setPaintProperty(id, p, v !== undefined ? v : (orig[key] ?? null));
      }
    }
    const pick = document.getElementById("contourPick"), dflt = ["#9a7350", ...Object.values(STYLES).map(s => s.contour)].map(c => c.toLowerCase());
    if (pick && typeof setContourColour === "function" && dflt.includes(pick.value.toLowerCase())) setContourColour(S ? S.contour : "#9a7350", false);
  });
  if (window.sectionCuts && window.sectionCuts.refreshAll) window.sectionCuts.refreshAll();
}
document.querySelectorAll("#styleChoice button").forEach(b => b.addEventListener("click", () => {
  style = b.dataset.s; try { localStorage.setItem(KEY, style); } catch {} apply();
}));
const fontReady = () => document.fonts ? document.fonts.load(`20px 'Architects Daughter'`).catch(() => {}) : Promise.resolve();
fontReady();
apply();

window.pencilStyle = {
  on: () => !!STYLES[style], name: () => style, ready: fontReady, HAND,
  get PAPER() { return (STYLES[style] || {}).paper || "#fff"; },
  get RGB() { return (STYLES[style] || {}).rgb || "255,255,255"; },
  pencilize: (ctx, x, y, w, h, u) => handDraw(ctx, x, y, w, h, u),
};
})();
