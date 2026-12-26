// ---------- Drawing styles: Clean, Pencil sketch, Watercolour, Markers, and the graphic colour sets ----------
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
      park: { "fill-color": "#e2e0d3", "fill-outline-color": "#8f8b82" }, water: { "fill-color": "#cdd8df" },
      rivers: { "line-color": "#6b6a66" }, bounds: { "line-color": "#9b978f" }, tracks: { "line-color": "#7b776f" },
      "road-casing": { "line-color": "#5a5752" }, "road-fill": { "line-color": "#f2eee4" }, runways: { "line-color": "#bdb9b0" },
      rail: { "line-color": "#5f5c57" }, "rail-dash": { "line-color": "#f2eee4" },
      buildings: { "fill-color": "#ebe7dd", "fill-outline-color": "#3f3c38" }, buildings3d: { "fill-extrusion-color": "#e6e2d8" },
      "relief-live": { "hillshade-shadow-color": "#3d3a35", "hillshade-accent-color": "#2c2a27" },
    },
    label: "#3f3d39", raster: { "raster-saturation": -1, "raster-contrast": 0.08 },
    fx: { amp: 2.3, cell: 34, ghost: [1.7, -1.3], ghostA: 0.26, grain: 0.32, crisp: 1 },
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
// graphic colour sets: crisp (no hand-drawn wobble), dashed contours, one family of colours.
// tone = what black, mid grey and white become when a white drawing is recoloured. Terrax uses the same colours.
const G = (paper, contour, ink, line, tone, m) => ({ graphic: true, paper, contour, label: ink, ink, line, tone,
  rgb: [1, 3, 5].map(i => parseInt(paper.slice(i, i + 2), 16)).join(","),
  map: {
    landcover: { "fill-color": m.green }, landuse: { "fill-color": m.use }, park: { "fill-color": m.park, "fill-outline-color": m.parkL }, water: { "fill-color": m.water },
    rivers: { "line-color": m.river }, bounds: { "line-color": m.river }, tracks: { "line-color": m.track },
    "road-casing": { "line-color": m.roadL }, "road-fill": { "line-color": m.road }, runways: { "line-color": m.roadL }, rail: { "line-color": line }, "rail-dash": { "line-color": paper },
    buildings: { "fill-color": m.bld, "fill-outline-color": line }, buildings3d: { "fill-extrusion-color": m.bld },
    contours: { "line-dasharray": [4, 2.4] }, "relief-live": { "hillshade-shadow-color": m.shade, "hillshade-accent-color": m.shade },
  },
  raster: { "raster-saturation": -1, "raster-contrast": 0.05 } });
Object.assign(STYLES, {
  ink: G("#fcfcfc", "#212121", "#141414", "#0d0d0d", ["#141414", "#838384", "#fcfcfc"],
    { green: "#f3f3f3", use: "#f7f7f7", park: "#ececed", parkL: "#aaaaaa", water: "#dfe3e5", river: "#4a4b4c", track: "#575858", roadL: "#575858", road: "#ffffff", bld: "#d9d9da", shade: "#575858" }),
  blue: G("#e1e9f8", "#7fa4cd", "#0f3049", "#245f87", ["#0f3049", "#4c86b5", "#e1e9f8"],
    { green: "#d5e1f4", use: "#dce6f7", park: "#c9d9f0", parkL: "#8fb0d4", water: "#b5c9e5", river: "#4c86b5", track: "#4c86b5", roadL: "#4c86b5", road: "#ffffff", bld: "#4c86b5", shade: "#245f87" }),
  dusk: G("#54454a", "#e6dfdc", "#fbf6f3", "#ffffff", ["#fbf6f3", "#a9cf74", "#54454a"],
    { green: "#4b4a42", use: "#5a4a4e", park: "#3b5743", parkL: "#889a73", water: "#486672", river: "#a9d3d9", track: "#c5de8e", roadL: "#efe6e0", road: "#6b585e", bld: "#93b26c", shade: "#2b2024" }),
  pink: G("#e6ece6", "#a9bd2c", "#47233f", "#e0328c", ["#47233f", "#cf5b9b", "#e6ece6"],
    { green: "#d2e4d0", use: "#e2ecf4", park: "#c0dcbc", parkL: "#64b878", water: "#d0e0fa", river: "#7ea4dd", track: "#e0328c", roadL: "#d879ac", road: "#ffffff", bld: "#e6c1d6", shade: "#844b70" }),
});
STYLES.dusk.map["relief-esri"] = { "raster-brightness-max": 0.36 };   // the shading picture is white, which would wash out the dark paper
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
      // read between pixels, so wobbly lines stay smooth instead of stepping
      const X = Math.min(w - 1.001, Math.max(0, px + dx)), Y = Math.min(h - 1.001, Math.max(0, py + dy)), sx = X | 0, sy = Y | 0, tx = X - sx, ty = Y - sy;
      const a = (sy * w + sx) * 4, r = sx < w - 1 ? 4 : 0, d = sy < h - 1 ? w * 4 : 0, b = (py * w + px) * 4, A = (1 - tx) * (1 - ty), B = tx * (1 - ty), C = (1 - tx) * ty, D = tx * ty;
      for (let c = 0; c < 3; c++) o[b + c] = s[a + c] * A + s[a + r + c] * B + s[a + d + c] * C + s[a + d + r + c] * D;
      o[b + 3] = 255;
    }
  }
  ctx.putImageData(out, x, y);
}
// firm, sharp pencil lines: whatever is darker than what's around it is pushed towards graphite
function sharpen(ctx, x, y, w, h, paperHex, u) {
  const B = 640, R = Math.max(2, Math.round(2.2 * u));
  for (let y0 = 0; y0 < h; y0 += B) {
    const a = Math.max(0, y0 - R), b = Math.min(h, y0 + B + R), hh = b - a, im = ctx.getImageData(x, y + a, w, hh), p = im.data, l = new Float32Array(w * hh), row = new Float32Array(w * hh), avg = new Float32Array(w * hh);
    for (let i = 0; i < l.length; i++) l[i] = 0.3 * p[i * 4] + 0.59 * p[i * 4 + 1] + 0.11 * p[i * 4 + 2];
    for (let j = 0; j < hh; j++) { let s = 0; const o = j * w; for (let k = -R; k <= R; k++) s += l[o + Math.min(w - 1, Math.max(0, k))]; for (let i = 0; i < w; i++) { row[o + i] = s; s += l[o + Math.min(w - 1, i + R + 1)] - l[o + Math.max(0, i - R)]; } }
    for (let i = 0; i < w; i++) { let s = 0; for (let k = -R; k <= R; k++) s += row[Math.min(hh - 1, Math.max(0, k)) * w + i]; for (let j = 0; j < hh; j++) { avg[j * w + i] = s; s += row[Math.min(hh - 1, j + R + 1) * w + i] - row[Math.max(0, j - R) * w + i]; } }
    const n = (2 * R + 1) ** 2, from = y0 - a, to = Math.min(hh, from + B), out = ctx.createImageData(w, to - from), q = out.data;
    for (let j = from; j < to; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i, d = avg[k] / n - l[k], t = Math.min(1, Math.max(0, (d - 5) / 26)), e = t * t * (3 - 2 * t) * 0.8, o = ((j - from) * w + i) * 4;
      q[o] = p[k * 4] * (1 - e) + 40 * e; q[o + 1] = p[k * 4 + 1] * (1 - e) + 39 * e; q[o + 2] = p[k * 4 + 2] * (1 - e) + 37 * e; q[o + 3] = 255;
    }
    keep.push([out, y0]);
  }
  for (const [im, y0] of keep.splice(0)) ctx.putImageData(im, x, y + y0);
}
const keep = [];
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
// recolour a drawing made in black on white into the current colour set
function toneCanvas(ctx, x, y, w, h) {
  const S = STYLES[style]; if (!S || !S.graphic) return;
  const st = S.tone.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))), lut = new Uint8ClampedArray(768);
  for (let i = 0; i < 256; i++) { const t = i / 127.5, k = t < 1 ? 0 : 1, f = t - k; for (let j = 0; j < 3; j++) lut[i * 3 + j] = st[k][j] + (st[k + 1][j] - st[k][j]) * f; }
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  for (let y0 = y; y0 < y + h; y0 += 512) {                       // in bands, so big sheets don't run out of memory
    const hh = Math.min(512, y + h - y0), im = ctx.getImageData(x, y0, w, hh), p = im.data;
    for (let i = 0; i < p.length; i += 4) { const l = Math.min(255, Math.round(0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2])) * 3; p[i] = lut[l]; p[i + 1] = lut[l + 1]; p[i + 2] = lut[l + 2]; }
    ctx.putImageData(im, x, y0);
  }
}
function handDraw(ctx, x, y, w, h, u = 1, name = style) {
  const S = STYLES[name]; if (!S || S.graphic) return;
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h); if (w < 2 || h < 2) return;
  const f = S.fx;
  wobble(ctx, x, y, w, h, f.amp * u, Math.max(8, Math.round(f.cell * u)));
  if (f.crisp) sharpen(ctx, x, y, w, h, S.paper, u);
  const copy = document.createElement("canvas"); copy.width = w; copy.height = h; copy.getContext("2d").drawImage(ctx.canvas, x, y, w, h, 0, 0, w, h);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (f.bleed) {            // watercolour: colours run a little, then the pen lines come back
    ctx.filter = `blur(${f.bleed * u}px)`; ctx.globalAlpha = 0.6; ctx.drawImage(copy, x, y); ctx.filter = "none";
    ctx.globalAlpha = 0.6; ctx.globalCompositeOperation = "multiply"; ctx.drawImage(copy, x, y);
  }
  if (f.ghost) {            // a second, slightly offset pass, as when you go over a line twice
    ctx.globalAlpha = f.ghostA || (name === "markers" ? 0.55 : 0.8); ctx.globalCompositeOperation = "darken";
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
  if (S && !S.graphic) document.body.classList.add("st-" + style);
  document.querySelectorAll("#styleChoice button, #styleChoice2 button").forEach(b => b.classList.toggle("on", b.dataset.s === style));
  document.getElementById("paperGrain").style.backgroundImage = S && !S.graphic ? `url(${tile("paper").toDataURL()})` : "";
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
document.querySelectorAll("#styleChoice button, #styleChoice2 button").forEach(b => b.addEventListener("click", () => {
  style = b.dataset.s; try { localStorage.setItem(KEY, style); } catch {} apply();
}));
const fontReady = () => document.fonts ? document.fonts.load(`20px 'Architects Daughter'`).catch(() => {}) : Promise.resolve();
fontReady();
apply();

window.pencilStyle = {
  on: () => !!STYLES[style] && !STYLES[style].graphic, graphic: () => STYLES[style] && STYLES[style].graphic ? STYLES[style] : null, tone: toneCanvas, name: () => style, ready: fontReady, HAND,
  get PAPER() { return (STYLES[style] || {}).paper || "#fff"; },
  get RGB() { return (STYLES[style] || {}).rgb || "255,255,255"; },
  pencilize: (ctx, x, y, w, h, u) => handDraw(ctx, x, y, w, h, u),
};
})();
