// ---------- Section cuts ----------
// Place a ready-made section sign on the terrain (1 m to 1 km long). Each cut opens its own drawing:
// the plan just beyond the cut on top, projection lines dropping from every contour it crosses,
// and the ground profile below with grass, dotted earth, levels and a scale.
(() => {
const $ = id => document.getElementById(id);
const KEY = "terrain-explorer-sections";
const MIN_L = 1, MAX_L = 500000;            // 1 m to 500 km
const LETTERS = [..."ABCDEFGHJKLMNPQRSTUVWXYZ"];

// ---- local metric frame (good to a few cm over 1 km) ----
const mLat = la => { const p = la * Math.PI / 180; return 111132.92 - 559.82 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p); };
const mLng = la => { const p = la * Math.PI / 180; return 111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p); };
const toXY = (ll, ref) => [(ll[0] - ref[0]) * mLng(ref[1]), (ll[1] - ref[1]) * mLat(ref[1])];
const fromXY = (xy, ref) => [ref[0] + xy[0] / mLng(ref[1]), ref[1] + xy[1] / mLat(ref[1])];

function geom(s) {
  const ref = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
  const A = toXY(s.a, ref), B = toXY(s.b, ref), dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1;
  const u = [dx / L, dy / L], left = [-u[1], u[0]], look = s.flip ? [-left[0], -left[1]] : left;
  return { ref, A, B, L, u, look, az: (Math.atan2(u[0], u[1]) * 180 / Math.PI + 360) % 360 };
}
const fmtLen = m => m >= 1000 ? +(m / 1000).toFixed(m >= 100000 ? 0 : m >= 10000 ? 1 : 2) + " km" : (m < 10 ? +m.toFixed(2) : Math.round(m)) + " m";

// ---- state ----
let sections = [];
try { sections = JSON.parse(localStorage.getItem(KEY) || "[]").filter(s => s && s.a && s.b && s.label); } catch {}
let selected = null, armed = false;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(sections)); } catch {} };
const byId = id => sections.find(s => s.id === id);
const nextLabel = () => LETTERS.find(c => !sections.some(s => s.label === c)) || "Z" + sections.length;

// ---- the sign on the map: a section head (split circle on a black triangle) at the start,
//      a short return tick at the far end, both pointing the way you look ----
// the start end is the one on the left when you face the view direction (it is drawn on the left of the section)
const ends = s => { const g = geom(s), leftIsA = (g.look[0] * -g.u[1] + g.look[1] * g.u[0]) > 0; return leftIsA ? [s.a, s.b] : [s.b, s.a]; };
const lookAz = g => (Math.atan2(g.look[0], g.look[1]) * 180 / Math.PI + 360) % 360;
function signFeatures() {
  const f = [];
  for (const s of sections) {
    const g = geom(s), sel = s.id === selected ? 1 : 0, [P, Q] = ends(s), rot = lookAz(g);
    f.push({ type: "Feature", properties: { id: s.id, sel, kind: "line" }, geometry: { type: "LineString", coordinates: [s.a, s.b] } });
    f.push({ type: "Feature", properties: { id: s.id, sel, kind: "head", rot, icon: headIcon(s.label) }, geometry: { type: "Point", coordinates: P } });
    f.push({ type: "Feature", properties: { id: s.id, sel, kind: "tick", rot }, geometry: { type: "Point", coordinates: Q } });
  }
  return { type: "FeatureCollection", features: f };
}
const RED = "#c8462f", INK = "#1b1d20";
// draws the section head pointing up, centred on the end of the cut (cx, cy), circle radius r
function drawHead(c, cx, cy, r, label, fill = INK) {
  c.save(); c.translate(cx, cy);
  c.fillStyle = fill; c.beginPath(); c.moveTo(-r * 1.62, 0); c.lineTo(0, -r * 1.7); c.lineTo(r * 1.62, 0); c.closePath(); c.fill();
  c.fillStyle = "#fff"; c.strokeStyle = fill; c.lineWidth = Math.max(1.5, r * 0.11);
  c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(-r * 1.62, 0); c.lineTo(r * 1.62, 0); c.stroke();
  if (label) { c.fillStyle = fill; c.font = `700 ${Math.round(r * 0.78)}px "Segoe UI", Arial, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(label, 0, -r * 0.44); }
  c.restore();
}
function drawTick(c, x, y, len, w, fill = INK) { c.fillStyle = fill; c.fillRect(x - w, y - len, w, len + w / 2); }
const icons = new Set();
function headIcon(label) {
  const name = "sec-head-" + label;
  if (!icons.has(name) && styleReady) {
    icons.add(name); if (map.hasImage(name)) return name;
    const k = 2, S = 64, c = document.createElement("canvas"); c.width = c.height = S * k;
    const g = c.getContext("2d"); g.scale(k, k); drawHead(g, S / 2, S / 2, 13, label);
    map.addImage(name, g.getImageData(0, 0, S * k, S * k), { pixelRatio: k });
  }
  return name;
}
function tickIcon() {
  if (icons.has("sec-tick") || map.hasImage("sec-tick")) return;
  icons.add("sec-tick");
  const k = 2, S = 64, c = document.createElement("canvas"); c.width = c.height = S * k;
  const g = c.getContext("2d"); g.scale(k, k); drawTick(g, S / 2 + 1.6, S / 2, 20, 3.2);
  map.addImage("sec-tick", g.getImageData(0, 0, S * k, S * k), { pixelRatio: k });
}
function addLayers() {
  if (map.getSource("sections")) return;
  tickIcon();
  map.addSource("sections", { type: "geojson", data: signFeatures() });
  map.addLayer({ id: "sec-line-halo", type: "line", source: "sections", filter: ["==", ["get", "kind"], "line"],
    layout: { "line-cap": "round" }, paint: { "line-color": "#fff", "line-opacity": 0.85, "line-width": ["case", ["==", ["get", "sel"], 1], 7, 5] } });
  map.addLayer({ id: "sec-line", type: "line", source: "sections", filter: ["==", ["get", "kind"], "line"],
    paint: { "line-color": ["case", ["==", ["get", "sel"], 1], RED, INK], "line-width": ["case", ["==", ["get", "sel"], 1], 2.6, 2] } });
  map.addLayer({ id: "sec-mark", type: "symbol", source: "sections", filter: ["!=", ["get", "kind"], "line"],
    layout: { "icon-image": ["case", ["==", ["get", "kind"], "head"], ["get", "icon"], "sec-tick"], "icon-rotate": ["get", "rot"],
              "icon-rotation-alignment": "map", "icon-allow-overlap": true, "icon-ignore-placement": true,
              "icon-size": ["case", ["==", ["get", "sel"], 1], 1.12, 1] } });
}
function redraw() { whenReady(() => { addLayers(); map.getSource("sections").setData(signFeatures()); }); placeHandles(); renderList(); }
const setData = () => whenReady(() => map.getSource("sections").setData(signFeatures()));

// ---- grips for the selected cut: drag an end to turn / stretch it, drag the middle to move it ----
let handles = [];
function grip(cls, title) { const d = document.createElement("div"); d.className = "sec-grip " + cls; d.title = title; return d; }
function placeHandles() {
  handles.forEach(h => h.remove()); handles = [];
  const s = byId(selected); if (!s) return;
  const mk = (el, ll, onDrag) => {
    const m = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(ll).addTo(map);
    m.on("drag", () => onDrag(m.getLngLat())); m.on("dragend", () => { save(); placeHandles(); renderList(); syncInputs(); refreshWindow(s.id); });
    handles.push(m);
  };
  const end = which => ll => {
    const other = which === "a" ? s.b : s.a, ref = other, P = toXY([ll.lng, ll.lat], ref), L = Math.hypot(P[0], P[1]) || 1;
    const k = Math.min(MAX_L, Math.max(MIN_L, L)) / L;
    s[which] = fromXY([P[0] * k, P[1] * k], ref);
    setData(); syncInputs();
  };
  mk(grip("end", "Drag to turn or stretch the cut"), s.a, end("a"));
  mk(grip("end", "Drag to turn or stretch the cut"), s.b, end("b"));
  const g = geom(s);
  mk(grip("mid", "Drag to move the cut"), g.ref, ll => {
    const g2 = geom(s), c = [ll.lng, ll.lat];
    s.a = fromXY(g2.A, c); s.b = fromXY(g2.B, c);
    handles[0].setLngLat(s.a); handles[1].setLngLat(s.b);
    setData();
  });
}

// ---- panel ----
const lenIn = $("secLen"), unitIn = $("secUnit"), angIn = $("secAng"), hint = $("secHint");
const lenMetres = () => Math.min(MAX_L, Math.max(MIN_L, (+lenIn.value || 0) * (unitIn.value === "km" ? 1000 : 1)));
function syncInputs() {
  const s = byId(selected); if (!s) return;
  const g = geom(s);
  if (g.L >= 1000 - 1e-6) { unitIn.value = "km"; lenIn.value = +(g.L / 1000).toFixed(3); }
  else { unitIn.value = "m"; lenIn.value = g.L < 10 ? +g.L.toFixed(2) : Math.round(g.L); }
  angIn.value = Math.round(g.az % 180);
}
function setGeometry(s, L, az) {          // keep the centre, set length and direction
  const g = geom(s), r = az * Math.PI / 180, u = [Math.sin(r), Math.cos(r)];
  // keep the arrows on the same side of the cut when it turns
  const leftNew = [-u[1], u[0]], keepLook = (g.look[0] * leftNew[0] + g.look[1] * leftNew[1]) >= 0;
  s.a = fromXY([-u[0] * L / 2, -u[1] * L / 2], g.ref); s.b = fromXY([u[0] * L / 2, u[1] * L / 2], g.ref); s.flip = !keepLook;
}
function editSelected() {
  if (armed) { arm(true); return; }                  // while placing, the boxes set up the next cut
  const s = byId(selected); if (!s) return;
  setGeometry(s, lenMetres(), ((angIn.value === "" ? 90 : +angIn.value) % 360 + 360) % 360);
  save(); redraw(); refreshWindow(s.id);
}
lenIn.addEventListener("change", () => { if (lenMetres() !== (+lenIn.value) * (unitIn.value === "km" ? 1000 : 1)) setLenBox(lenMetres()); editSelected(); });
unitIn.addEventListener("change", () => { editSelected(); });
angIn.addEventListener("change", editSelected);
function setLenBox(m) { if (m >= 1000) { unitIn.value = "km"; lenIn.value = m / 1000; } else { unitIn.value = "m"; lenIn.value = m; } }

function arm(on) {
  armed = on;
  if (on && selected) { selected = null; setData(); placeHandles(); renderList(); }
  if (on && typeof window.swotDisarm === "function") window.swotDisarm();
  if (on && typeof window.drawDisarm === "function") window.drawDisarm();
  $("secPlace").classList.toggle("on", armed);
  map.getCanvasContainer().classList.toggle("arming", armed);
  hint.textContent = armed ? `Click the terrain where the middle of the cut goes (${fmtLen(lenMetres())}). Esc to cancel.`
    : sections.length ? "Click a cut to select it. Drag its ends to turn or stretch it, its middle to move it." : "Set the length, then place a cut on the terrain.";
}
$("secPlace").addEventListener("click", () => arm(!armed));
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && armed) arm(false);
  if ((e.key === "Delete") && selected && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.activeElement.isContentEditable) removeSection(selected);
});

function renderList() {
  const box = $("secList");
  box.innerHTML = sections.map(s => `<div class="sec-item${s.id === selected ? " sel" : ""}" data-id="${s.id}">
      <span class="sec-badge">${s.label}</span><span class="sec-name">${s.label}–${s.label} · ${fmtLen(geom(s).L)}</span>
      <button data-a="open" title="Open the section drawing">Open</button><button data-a="flip" title="Look the other way">⇅</button><button data-a="del" title="Delete this cut">×</button></div>`).join("");
}
$("secList").addEventListener("click", e => {
  const it = e.target.closest(".sec-item"); if (!it) return;
  const s = byId(it.dataset.id), a = e.target.dataset.a; if (!s) return;
  if (a === "del") return removeSection(s.id);
  if (a === "flip") { s.flip = !s.flip; save(); select(s.id); refreshWindow(s.id); return; }
  select(s.id);
  if (a === "open") openWindow(s.id);
  else { const g = geom(s); map.fitBounds([s.a, s.b].reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(s.a, s.a)), { padding: 120, maxZoom: 18, bearing: map.getBearing() }); }
});
function select(id) { selected = id; redraw(); syncInputs(); arm(false); }
function removeSection(id) {
  sections = sections.filter(s => s.id !== id); if (selected === id) selected = null;
  closeWindow(id); save(); redraw(); arm(false);
}

// placing and picking on the map
map.on("click", e => {
  if (armed) {
    const L = lenMetres(), c = [e.lngLat.lng, e.lngLat.lat], az = ((angIn.value === "" ? 90 : +angIn.value) % 360 + 360) % 360;
    const s = { id: "s" + Date.now().toString(36), label: nextLabel(), a: c, b: c, flip: false };
    const r = az * Math.PI / 180, u = [Math.sin(r), Math.cos(r)];
    s.a = fromXY([-u[0] * L / 2, -u[1] * L / 2], c); s.b = fromXY([u[0] * L / 2, u[1] * L / 2], c);
    sections.push(s); save(); arm(false); select(s.id); openWindow(s.id);
    return;
  }
  if (window.swotIsArmed && window.swotIsArmed()) return;
  if (window.drawIsArmed && window.drawIsArmed()) return;
  if (e.originalEvent.target.closest?.(".swot-pin,.site-pin,.maplibregl-popup,.sec-grip")) return;
  const p = e.point, hit = map.getLayer("sec-line") ? map.queryRenderedFeatures([[p.x - 7, p.y - 7], [p.x + 7, p.y + 7]], { layers: ["sec-line", "sec-mark"] }) : [];
  if (hit.length) { select(hit[0].properties.id); openWindow(hit[0].properties.id); }
  else if (selected) { selected = null; redraw(); arm(false); }
});

// ---- ground heights: AWS Terrain Tiles (terrarium) at zoom 15, read with bilinear smoothing ----
const tiles = new Map();
function tile(z, x, y) {
  const key = z + "/" + x + "/" + y;
  if (!tiles.has(key)) {
    tiles.set(key, fetch(TERRARIUM.replace("{z}", z).replace("{x}", x).replace("{y}", y))
      .then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(createImageBitmap).then(img => {
        const c = new OffscreenCanvas(256, 256), g = c.getContext("2d"); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536);
        for (let i = 0; i < 65536; i++) h[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
        return h;
      }).catch(() => null));
    if (tiles.size > 160) tiles.delete(tiles.keys().next().value);
  }
  return tiles.get(key);
}
async function heights(pts, TZ = 15) {
  const n = 2 ** TZ, px = pts.map(([lng, lat]) => {
    const r = lat * Math.PI / 180;
    return [(lng + 180) / 360 * n * 256 - 0.5, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n * 256 - 0.5];
  });
  const need = new Set();
  px.forEach(([x, y]) => { for (const dx of [0, 1]) for (const dy of [0, 1]) need.add(Math.floor((Math.floor(x) + dx) / 256) + "/" + Math.floor((Math.floor(y) + dy) / 256)); });
  const got = {};
  await Promise.all([...need].map(async k => { const [x, y] = k.split("/").map(Number); got[k] = await tile(TZ, x, y); }));
  const at = (X, Y) => { const t = got[Math.floor(X / 256) + "/" + Math.floor(Y / 256)]; return t ? t[(((Y % 256) + 256) % 256) * 256 + (((X % 256) + 256) % 256)] : NaN; };
  return px.map(([x, y]) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    return at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy;
  });
}

// ---- plan strip: a hidden second map shows the land beyond the cut, turned so the cut runs left to right ----
const OUT_W = 1800, PR = 1.5, PLAN_CSS_H = 300, PLOT_X0 = 150, PLOT_W = OUT_W - 2 * PLOT_X0;
let shadow = null, shadowBusy = Promise.resolve();
function shadowMap() {
  if (shadow) return shadow;
  const el = document.createElement("div");
  el.style.cssText = `position:fixed;left:-20000px;top:0;width:${OUT_W / PR}px;height:${PLAN_CSS_H}px;pointer-events:none`;
  document.body.appendChild(el);
  shadow = new maplibregl.Map({ container: el, style: { version: 8, sources: {}, layers: [] }, interactive: false, attributionControl: false,
    pixelRatio: PR, maxZoom: 24, fadeDuration: 0, canvasContextAttributes: { preserveDrawingBuffer: true }, preserveDrawingBuffer: true });
  return shadow;
}
function planStrip(s, P, Q) {
  const job = shadowBusy.then(async () => {
    const sm = shadowMap(), st = map.getStyle();
    delete st.terrain;
    st.layers = st.layers.filter(l => !l.id.startsWith("sec-"));      // the drawing adds its own cut line
    st.layers.forEach(l => {
      if (l.id === "contours" || l.id === "contour-labels") (l.layout ||= {}).visibility = "visible";
      if (l.id === "buildings3d") (l.layout ||= {}).visibility = "none";
    });
    sm.setStyle(st, { diff: false });
    const g = geom(s), lat = g.ref[1], cssL = PLOT_W / PR;
    const zoom = Math.min(23, Math.log2(40075016.686 * Math.cos(lat * Math.PI / 180) * cssL / (512 * g.L)));
    const az = (Math.atan2(...(() => { const a = toXY(P, g.ref), b = toXY(Q, g.ref); return [b[0] - a[0], b[1] - a[1]]; })()) * 180 / Math.PI);
    sm.jumpTo({ center: g.ref, zoom, bearing: az - 90, pitch: 0, padding: { top: PLAN_CSS_H * 0.9, bottom: 0, left: 0, right: 0 } });
    await new Promise(r => { let done = false; const fin = () => { if (!done) { done = true; r(); } };
      sm.once("idle", fin); setTimeout(fin, 15000); sm.triggerRepaint(); });
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const p = sm.project(P), q = sm.project(Q), c = document.createElement("canvas");
    c.width = sm.getCanvas().width; c.height = sm.getCanvas().height;
    c.getContext("2d").drawImage(sm.getCanvas(), 0, 0);
    return { canvas: c, p: [p.x * PR, p.y * PR], q: [q.x * PR, q.y * PR] };
  });
  shadowBusy = job.catch(() => {});
  return job;
}

// ---- the drawing ----
const NICE = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000];
// matches the map's contour layer; below zoom 8 the map draws no contours
const MAP_STEP = z => z >= 14 ? 5 : z >= 13 ? 10 : z >= 12 ? 20 : z >= 11 ? 25 : z >= 10 ? 50 : z >= 9 ? 100 : z >= 8 ? 200 : null;
function stipple() {
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
  g.fillStyle = "#f6f4ee"; g.fillRect(0, 0, 64, 64); g.fillStyle = "rgba(60,55,48,.55)";
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 150; i++) { g.beginPath(); g.arc(rnd() * 64, rnd() * 64, 0.55 + rnd() * 0.5, 0, 7); g.fill(); }
  return c;
}
async function drawSection(s, exSetting) {
  const g = geom(s), PS = window.pencilStyle, hand = !!(PS && PS.on()), sty = hand ? PS.name() : "clean", pencil = hand;
  if (hand) await PS.ready();
  const PAPERC = hand ? PS.PAPER : "#fbfaf6", PRGB = hand ? PS.RGB : "251,250,246";
  // left end of the drawing = the end that puts the view direction "up" in the plan
  const [P, Q] = ends(s);
  const N = g.L > 5000 ? 1200 : 600, pts = [];
  // read heights at a zoom whose pixels are about half the sample spacing (zoom 15 for short cuts)
  const pxM = z => 40075016.686 * Math.cos(g.ref[1] * Math.PI / 180) / (256 * 2 ** z);
  let TZ = 15; while (TZ > 5 && pxM(TZ) < g.L / N / 2) TZ--;
  for (let i = 0; i <= N; i++) pts.push([P[0] + (Q[0] - P[0]) * i / N, P[1] + (Q[1] - P[1]) * i / N]);
  const [hs, plan] = await Promise.all([heights(pts, TZ), planStrip(s, P, Q).catch(() => null)]);
  if (!hs.some(Number.isFinite)) throw new Error("no ground heights here (check the internet connection)");
  for (let i = 0; i <= N; i++) if (!Number.isFinite(hs[i])) hs[i] = hs[i - 1] ?? hs.find(Number.isFinite);
  const L = g.L, dist = i => L * i / N;
  let lo = Infinity, hi = -Infinity, loI = 0, hiI = 0;
  hs.forEach((h, i) => { if (h < lo) { lo = h; loI = i; } if (h > hi) { hi = h; hiI = i; } });
  const relief = Math.max(hi - lo, 0.01);

  // layout
  const HEAD = 96, planTop = HEAD, planH = Math.round(PLAN_CSS_H * PR), cutY = planTop + Math.round(planH * 0.95);
  const secTop = planTop + planH, skyH = 210, groundMaxRoom = 260, earth = 150, axisH = 46, FOOT = 120;
  const kh = PLOT_W / L;                                                   // px per metre along the cut
  let ex = exSetting;
  if (!ex) { ex = 1; for (const e of [2, 3, 5, 10, 20]) if (relief * kh * e <= groundMaxRoom * 0.8) ex = e; }   // as tall as fits, up to ×20
  const kv = kh * ex, room = Math.max(groundMaxRoom, Math.min(2400, relief * kv + 10));
  const H = secTop + skyH + room + earth + axisH + FOOT;
  const yHi = secTop + skyH + Math.max(0, (room - relief * kv) / 2) * 0.6;
  const X = d => PLOT_X0 + d * kh, Y = h => yHi + (hi - h) * kv, yDatum = Y(lo) + earth;

  const out = document.createElement("canvas"); out.width = OUT_W; out.height = H;
  const c = out.getContext("2d");
  // with a hand style, lettering is kept aside and written on top after the hand-drawn treatment, so it stays crisp
  const texts = [], fillText = c.fillText.bind(c);
  if (hand) c.fillText = (t, x, y) => texts.push({ t, x, y, font: c.font, fill: c.fillStyle, align: c.textAlign, base: c.textBaseline, m: c.getTransform(), a: c.globalAlpha });
  c.fillStyle = PAPERC; c.fillRect(0, 0, OUT_W, H);
  const font = (w, px, fam = pencil ? PS.HAND : '"Segoe UI", Arial, sans-serif') => `${pencil ? 400 : w} ${pencil ? Math.round(px * 1.08) : px}px ${fam}`;

  // heading
  c.fillStyle = "#1f2328"; c.font = font(700, 34); c.textBaseline = "alphabetic";
  c.fillText(`SECTION ${s.label}–${s.label}`, PLOT_X0, 52);
  c.font = font(400, 17); c.fillStyle = "#5c6168";
  const place = (typeof lastPlace === "string" && lastPlace) ? lastPlace.split(",").slice(0, 2).join(",") + " · " : "";
  const m = g.ref, ll = `${Math.abs(m[1]).toFixed(5)}°${m[1] < 0 ? "S" : "N"}, ${Math.abs(m[0]).toFixed(5)}°${m[0] < 0 ? "W" : "E"}`;
  const look = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(((Math.atan2(g.look[0], g.look[1]) * 180 / Math.PI + 360) % 360) / 45) % 8];
  c.fillText(`${place}${ll} · length ${fmtLen(L)} · looking ${look} · vertical scale ×${ex}`, PLOT_X0, 80);

  // plan strip
  c.save(); c.beginPath(); c.rect(0, planTop, OUT_W, planH); c.clip();
  if (plan) {
    const [px, py] = plan.p, [qx] = plan.q, sc = PLOT_W / ((qx - px) || 1);
    c.translate(PLOT_X0, cutY); c.scale(sc, sc); c.translate(-px, -py);
    c.drawImage(plan.canvas, 0, 0);
  } else { c.fillStyle = "#eeece6"; c.fillRect(0, planTop, OUT_W, planH); }
  c.restore();
  // soften the plan edges into the paper
  const fade = (x0, x1) => { const gr = c.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, `rgba(${PRGB},1)`); gr.addColorStop(1, `rgba(${PRGB},0)`); c.fillStyle = gr; c.fillRect(Math.min(x0, x1), planTop, Math.abs(x1 - x0), planH); };
  fade(0, PLOT_X0 * 0.55); fade(OUT_W, OUT_W - PLOT_X0 * 0.55);
  c.fillStyle = PAPERC; c.fillRect(0, cutY + 2, OUT_W, planTop + planH - cutY);
  c.strokeStyle = "rgba(31,35,40,.25)"; c.lineWidth = 1; c.strokeRect(0.5, planTop + 0.5, OUT_W - 1, planH - 1);
  // cut line with its section head and return tick
  c.fillStyle = `rgba(${PRGB},.75)`; c.fillRect(X(0), cutY - 3, X(L) - X(0), 6);
  c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(X(0), cutY); c.lineTo(X(L), cutY); c.stroke();
  drawHead(c, X(0), cutY, 22, s.label); drawTick(c, X(L) + 2.5, cutY, 34, 5);
  c.textAlign = "left"; c.textBaseline = "alphabetic";

  // contour crossings: same interval as the map's contours when that gives enough lines, else finer
  const zPlan = Math.log2(40075016.686 * Math.cos(m[1] * Math.PI / 180) * (PLOT_W / PR) / (512 * L));
  const crossings = step => { const r = []; for (let i = 1; i <= N; i++) { const a = hs[i - 1], b = hs[i];
      const ka = Math.floor(a / step), kb = Math.floor(b / step); if (ka === kb) continue;
      const lvl = (a < b ? kb : ka) * step, t = (lvl - a) / (b - a); r.push({ d: dist(i - 1 + t), lvl }); } return r; };
  let step = MAP_STEP(Math.floor(zPlan)), cross = step ? crossings(step) : [], fromMap = !!step;
  if (cross.length < 3) { fromMap = false; step = NICE.find(v => relief / v <= 10) || 500; cross = crossings(step); }
  while (cross.length > 70) { fromMap = false; step = NICE.find(v => v > step) || step * 2; cross = crossings(step); }   // keep it readable over mountains

  // projection lines from the cut down to the ground
  c.strokeStyle = pencil ? "rgba(60,58,54,.32)" : "rgba(60,62,66,.42)"; c.lineWidth = pencil ? 0.9 : 1.2;
  for (const k of cross) { const x = X(k.d); c.beginPath(); c.moveTo(x, cutY + 16); c.lineTo(x, Y(k.lvl)); c.stroke();
    c.fillStyle = "rgba(60,62,66,.75)"; c.beginPath(); c.arc(x, cutY, 2.4, 0, 7); c.fill(); }
  c.strokeStyle = "rgba(31,35,40,.35)"; c.setLineDash([4, 4]);
  for (const x of [X(0), X(L)]) { c.beginPath(); c.moveTo(x, cutY + 24); c.lineTo(x, yDatum); c.stroke(); }
  c.setLineDash([]);

  // ground: dotted earth, ground line and grass
  const ground = new Path2D(); ground.moveTo(X(0), Y(hs[0])); for (let i = 1; i <= N; i++) ground.lineTo(X(dist(i)), Y(hs[i]));
  const earthP = new Path2D(ground); earthP.lineTo(X(L), yDatum); earthP.lineTo(X(0), yDatum); earthP.closePath();
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const gY = x => Y(hs[Math.max(0, Math.min(N, Math.round((x - PLOT_X0) / kh / L * N)))]);
  if (sty === "watercolour") {
    // watercolour: washes that follow the ground: earth fading down, a soft blue above, green for grass
    c.save(); c.lineJoin = "round"; c.lineCap = "round";
    for (let d = 46; d > 0; d -= 4) { c.save(); c.translate(0, -d); c.strokeStyle = `rgba(150,190,228,${0.06 * (1 - d / 46)})`; c.lineWidth = 6; c.stroke(ground); c.restore(); }
    c.clip(earthP);
    const deep = earth * 0.95;
    for (let d = deep; d >= 0; d -= 4) { c.save(); c.translate(0, d); c.strokeStyle = `rgba(178,130,86,${0.3 * Math.pow(1 - d / deep, 1.3)})`; c.lineWidth = 7; c.stroke(ground); c.restore(); }
    c.strokeStyle = "rgba(138,94,58,.28)"; c.lineWidth = 14; c.stroke(ground);
    c.strokeStyle = "rgba(120,80,48,.32)"; c.lineWidth = 5; c.stroke(ground);
    c.restore();
    c.save(); c.translate(0, -4); c.strokeStyle = "rgba(110,168,84,.5)"; c.lineWidth = 9; c.lineJoin = "round"; c.lineCap = "round"; c.stroke(ground); c.restore();
    c.strokeStyle = "rgba(92,62,40,.9)"; c.lineWidth = 1.7; c.lineJoin = "round"; c.stroke(ground);
  } else if (sty === "markers") {
    // markers: a flat warm-grey fill with broad strokes, a darker band under the ground, a green marker line, black fineliner
    c.fillStyle = "#ddd6ca"; c.fill(earthP);
    c.save(); c.clip(earthP); c.lineCap = "butt"; c.lineJoin = "round";
    for (const [dy, w, col] of [[9, 16, "rgba(150,138,122,.45)"], [24, 14, "rgba(170,158,142,.35)"], [44, 18, "rgba(185,174,160,.25)"]]) {
      c.save(); c.translate(0, dy); c.strokeStyle = col; c.lineWidth = w; c.stroke(ground); c.restore(); }
    c.restore();
    c.save(); c.translate(0, -3.5); c.strokeStyle = "#6fbf5a"; c.lineWidth = 6; c.lineJoin = "round"; c.lineCap = "round"; c.stroke(ground); c.restore();
    c.strokeStyle = "#151515"; c.lineWidth = 2.6; c.lineJoin = "round"; c.stroke(ground);
  } else if (pencil) {
    // pencil: hatching packed under the ground line, thinning out with depth
    c.save(); c.clip(earthP); c.lineCap = "round";
    for (let x = X(0) - 4; x < X(L) + 30; x += 2.6 + rnd() * 3.4) {
      const y0 = gY(Math.min(X(L), Math.max(X(0), x))) + 1 + rnd() * 2.5;
      const len = 7 + rnd() * 16;                                   // the dense band just under the ground
      c.strokeStyle = `rgba(50,47,43,${0.45 + rnd() * 0.25})`; c.lineWidth = 0.7 + rnd() * 0.5;
      const tilt = 0.45 + rnd() * 0.3;                           // a loose hand: angles and lengths vary
      c.beginPath(); c.moveTo(x + (rnd() - 0.5) * 2, y0 - rnd() * 2); c.lineTo(x - len * tilt, y0 + len); c.stroke();
      if (rnd() < 0.45) {                                          // lighter, longer strokes further down
        const d0 = 8 + rnd() * 16, l2 = 14 + rnd() * 26;
        c.strokeStyle = `rgba(60,57,52,${0.12 + rnd() * 0.14})`; c.lineWidth = 0.6 + rnd() * 0.4;
        c.beginPath(); c.moveTo(x - d0 * 0.6, y0 + d0); c.lineTo(x - (d0 + l2) * 0.6, y0 + d0 + l2); c.stroke();
      }
    }
    const tone = c.createLinearGradient(0, yHi, 0, yDatum); tone.addColorStop(0, "rgba(120,112,100,.10)"); tone.addColorStop(1, "rgba(120,112,100,0)");
    c.fillStyle = tone; c.fill(earthP);
    c.restore();
    // grass: short graphite tufts
    c.strokeStyle = "rgba(60,57,52,.55)"; c.lineWidth = 0.9;
    for (let x = X(0) + 3; x < X(L); x += 4 + rnd() * 9) { const y = gY(x), hgt = 3 + rnd() * 6;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 4, y - hgt); c.moveTo(x + 1.5, y); c.lineTo(x + 1.5 + (rnd() - 0.2) * 4, y - hgt * 0.7); c.stroke(); }
    // sketchy ground line: a few light passes, then a firm one
    c.lineJoin = "round"; c.lineCap = "round";
    for (const [dx, dy, a] of [[1.4, -2.2, 0.35], [-1.2, 1.6, 0.3], [0.6, 3.2, 0.18], [-2.5, -0.8, 0.15]]) { c.save(); c.translate(dx, dy); c.strokeStyle = `rgba(40,38,35,${a})`; c.lineWidth = 1.1; c.stroke(ground); c.restore(); }
    c.strokeStyle = "#2c2a27"; c.lineWidth = 2.4; c.stroke(ground);
  } else {
    c.fillStyle = c.createPattern(stipple(), "repeat"); c.fill(earthP);
    const fadeDown = c.createLinearGradient(0, yDatum - earth * 0.55, 0, yDatum); fadeDown.addColorStop(0, `rgba(${PRGB},0)`); fadeDown.addColorStop(1, `rgba(${PRGB},.9)`);
    c.fillStyle = fadeDown; c.fill(earthP);
    c.save(); c.translate(0, -3.5); c.strokeStyle = "#8db36a"; c.lineWidth = 3; c.lineJoin = "round"; c.stroke(ground);
    // grass tufts
    c.strokeStyle = "rgba(118,160,82,.9)"; c.lineWidth = 1.3;
    for (let x = X(0) + 3; x < X(L); x += 5 + rnd() * 6) { const y = gY(x), hgt = 5 + rnd() * 7; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 5, y - hgt); c.stroke(); }
    c.restore();
    c.strokeStyle = "#26282b"; c.lineWidth = 3.2; c.lineJoin = "round"; c.stroke(ground);
  }

  // levels: ruler on the left with the contour levels
  c.font = font(400, 14); c.fillStyle = "#555"; c.strokeStyle = "rgba(31,35,40,.6)"; c.lineWidth = 1;
  const rx = PLOT_X0 - 34;
  c.beginPath(); c.moveTo(rx, Y(hi) - 8); c.lineTo(rx, yDatum); c.stroke();
  let labStep = step; while ((labStep * kv) < 22) labStep = NICE.find(v => v > labStep) || labStep * 2;
  c.textAlign = "right"; c.textBaseline = "middle";
  for (let v = Math.max(Math.ceil((lo - earth / kv) / labStep), Math.floor(lo / labStep) - 1) * labStep; v <= hi + 1e-9; v += labStep) {
    const y = Y(v); if (y > yDatum || y < Y(hi) - 10) continue;
    c.beginPath(); c.moveTo(rx - 6, y); c.lineTo(rx, y); c.stroke();
    c.fillText((labStep < 1 ? v.toFixed(1) : Math.round(v)) + "", rx - 10, y);
  }
  c.save(); c.translate(rx - 62, (Y(hi) + yDatum) / 2); c.rotate(-Math.PI / 2); c.textAlign = "center"; c.font = font(600, 13); c.fillText("RL (m AHD, approx.)", 0, 0); c.restore();
  // spot levels at both ends, highest and lowest
  const spot = (i, txt, up) => { const x = X(dist(i)), y = Y(hs[i]);
    c.fillStyle = "#1f2328"; c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x - 5, y - 12); c.lineTo(x + 5, y - 12); c.fill();
    c.font = font(600, 14); c.textAlign = i === 0 ? "left" : i === N ? "right" : "center"; c.textBaseline = "alphabetic";
    c.fillText(txt, x + (i === 0 ? -4 : i === N ? 4 : 0), y - (up ? 40 : 18)); };
  const rl = h => (relief < 20 ? h.toFixed(1) : Math.round(h)) + " m";
  spot(0, "RL " + rl(hs[0]), false); spot(N, "RL " + rl(hs[N]), false);
  if (hiI > N * 0.06 && hiI < N * 0.94) spot(hiI, "high " + rl(hi), true);
  if (loI > N * 0.06 && loI < N * 0.94 && relief > 0.3) spot(loI, "low " + rl(lo), true);

  // distance along the cut
  const ay = yDatum + 18;
  c.strokeStyle = "#1f2328"; c.lineWidth = 1; c.beginPath(); c.moveTo(X(0), ay); c.lineTo(X(L), ay); c.stroke();
  let dStep = NICE.find(v => L / v <= 10) || 100000;
  c.font = font(400, 13); c.fillStyle = "#555"; c.textAlign = "center"; c.textBaseline = "top";
  for (let d = 0; d <= L + 1e-9; d += dStep) { const x = X(d); c.beginPath(); c.moveTo(x, ay); c.lineTo(x, ay + 6); c.stroke(); c.fillText(fmtLen(d), x, ay + 9); }
  if ((L / dStep) % 1 > 0.25) { const x = X(L); c.beginPath(); c.moveTo(x, ay); c.lineTo(x, ay + 6); c.stroke(); }

  // footer: scale bar, figures and credits
  const fy = H - FOOT + 18;
  c.fillStyle = "#1f2328"; c.fillRect(0, fy - 18, OUT_W, 1.5);
  const barM = NICE.filter(v => v * kh <= 260).pop() || NICE[0], bw = barM * kh, bx = OUT_W - PLOT_X0 - bw;
  c.fillRect(bx, fy + 10, bw / 2, 8); c.strokeStyle = "#1f2328"; c.strokeRect(bx, fy + 10, bw, 8);
  c.font = font(400, 13); c.textAlign = "center"; c.textBaseline = "top"; c.fillText("0", bx, fy + 24); c.fillText(fmtLen(barM), bx + bw, fy + 24);
  c.textAlign = "right"; c.fillText(ex === 1 ? "Horizontal and vertical at the same scale" : `Horizontal scale as shown · heights ×${ex}`, OUT_W - PLOT_X0, fy + 44);
  // grades: over at least 15 m (the data is about 30 m apart, so steeper bits are smoothed)
  const win = Math.max(1, Math.round(N * Math.min(1, 15 / L)));
  let steep = 0; for (let i = win; i <= N; i += 1) steep = Math.max(steep, Math.abs(hs[i] - hs[i - win]) / (L * win / N));
  const avg = Math.abs(hs[N] - hs[0]) / L, pct = v => v < 0.001 ? "level" : v >= 0.5 ? `${Math.round(v * 100)}% (about ${Math.round(Math.atan(v) * 180 / Math.PI)}°)` : `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}% (1 in ${Math.round(1 / v)})`;
  c.textAlign = "left"; c.font = font(600, 15); c.fillStyle = "#1f2328";
  c.fillText(`Lowest ${rl(lo)} · highest ${rl(hi)} · rise ${(hi - lo).toFixed(relief < 20 ? 1 : 0)} m · end to end ${pct(avg)} · steepest ${pct(steep)}`, PLOT_X0, fy + 6);
  c.font = font(400, 13); c.fillStyle = "#666";
  c.fillText(`Projection lines drop from every ${step} m contour the cut crosses${fromMap ? " (the same contours as the plan)" : ""}. Plan above shows the land beyond the cut, looking ${look}.`, PLOT_X0, fy + 32);
  c.fillText(`Ground from AWS Terrain Tiles (NASA SRTM, USGS, NGA and others), read about every ${fmtLen(Math.max(pxM(TZ), 30))}: indicative, not survey accurate.${L > 50000 ? " Earth's curve is not shown." : ""}`, PLOT_X0, fy + 52);
  const credit = [...document.querySelectorAll(".maplibregl-ctrl-attrib-inner")].map(e => e.textContent).join(" ").replace(/\s+/g, " ").trim();
  c.font = font(400, 11.5); c.fillStyle = "#888"; c.fillText((credit.length > 210 ? credit.slice(0, 207) + "…" : credit), PLOT_X0, fy + 74);
  if (hand) {
    PS.pencilize(c, 0, 0, OUT_W, H, 1);
    c.save();
    for (const q of texts) { c.setTransform(q.m); c.font = q.font; c.textAlign = q.align; c.textBaseline = q.base; c.globalAlpha = q.a;
      c.strokeStyle = `rgba(${PRGB},.85)`; c.lineWidth = 3; c.lineJoin = "round"; c.strokeText(q.t, q.x, q.y); c.fillStyle = q.fill; fillText(q.t, q.x, q.y); }
    c.restore();
  }
  return { canvas: out, ex };
}

// ---- a window for each section drawing ----
const wins = new Map();
let cascade = 0;
function openWindow(id) {
  const s = byId(id); if (!s) return;
  let w = wins.get(id), fresh = !w;
  if (!w) {
    const el = document.createElement("div"); el.className = "secwin";
    // open on the side of the screen away from the cut, so the cut stays in view
    const off = (cascade++ % 6) * 26, mid = map.project(geom(s).ref), right = mid.x < window.innerWidth * 0.55;
    el.style.left = (right ? Math.max(300, window.innerWidth - 790 - off) : Math.min(300 + off, Math.max(0, window.innerWidth - 740))) + "px";
    el.style.top = (70 + off) + "px";
    el.innerHTML = `<header><b></b><label title="How much the heights are stretched">Heights <select class="sw-ex">
        <option value="0">Auto</option><option value="1">×1 true</option><option value="2">×2</option><option value="3">×3</option><option value="5">×5</option><option value="10">×10</option><option value="20">×20</option></select></label>
        <button class="sw-png" title="Save the drawing as a PNG">⬇ PNG</button><button class="sw-new" title="Open the drawing in a new window">⧉</button><button class="sw-x" title="Close">×</button></header>
      <div class="sw-body"><div class="sw-msg">Drawing the section…</div><img alt=""></div>`;
    document.body.appendChild(el);
    w = { el, ex: 0, url: null, busy: 0 }; wins.set(id, w);
    el.querySelector(".sw-x").onclick = () => closeWindow(id);
    el.querySelector(".sw-ex").onchange = e => { w.ex = +e.target.value; refreshWindow(id); };
    el.querySelector(".sw-png").onclick = () => { if (!w.blob) return; const a = document.createElement("a"); a.href = URL.createObjectURL(w.blob);
      a.download = `section-${s.label}-${s.label}-${new Date().toISOString().slice(0, 10)}.png`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); };
    el.querySelector(".sw-new").onclick = () => { if (!w.dataUrl) return; const nw = window.open("", "_blank");
      if (!nw) return; nw.document.write(`<!doctype html><title>Section ${s.label}–${s.label}</title><body style="margin:0;background:#e9e7e1"><img src="${w.dataUrl}" style="display:block;max-width:100%;margin:0 auto;box-shadow:0 2px 14px rgba(0,0,0,.2)">`); nw.document.close(); };
    el.addEventListener("pointerdown", () => { document.querySelectorAll(".secwin").forEach(x => x.style.zIndex = 4); el.style.zIndex = 5; });
    // drag by the title bar
    const hd = el.querySelector("header");
    hd.addEventListener("pointerdown", e => {
      if (e.target.closest("button,select,label")) return;
      const sx = e.clientX - el.offsetLeft, sy = e.clientY - el.offsetTop; hd.setPointerCapture(e.pointerId);
      const mv = ev => { el.style.left = Math.max(-el.offsetWidth + 80, Math.min(window.innerWidth - 80, ev.clientX - sx)) + "px"; el.style.top = Math.max(0, Math.min(window.innerHeight - 40, ev.clientY - sy)) + "px"; };
      const up = () => { hd.removeEventListener("pointermove", mv); hd.removeEventListener("pointerup", up); };
      hd.addEventListener("pointermove", mv); hd.addEventListener("pointerup", up);
    });
  }
  w.el.style.display = ""; w.el.dispatchEvent(new Event("pointerdown"));
  if (fresh || !w.dataUrl) refreshWindow(id);
}
function closeWindow(id) { const w = wins.get(id); if (w) { w.el.remove(); wins.delete(id); } }
async function refreshWindow(id) {
  const s = byId(id), w = wins.get(id); if (!s || !w) return;
  const n = ++w.busy, msg = w.el.querySelector(".sw-msg"), img = w.el.querySelector("img");
  w.el.querySelector("header b").textContent = `Section ${s.label}–${s.label} · ${fmtLen(geom(s).L)}`;
  msg.textContent = "Drawing the section…"; msg.style.display = "";
  try {
    const { canvas, ex } = await drawSection(s, w.ex);
    if (n !== w.busy) return;
    w.dataUrl = canvas.toDataURL("image/png");
    w.blob = await new Promise(r => canvas.toBlob(r, "image/png"));
    img.src = w.dataUrl; msg.style.display = "none";
    const sel = w.el.querySelector(".sw-ex"); if (!w.ex) sel.options[0].textContent = `Auto (×${ex})`;
  } catch (err) { if (n === w.busy) msg.textContent = "Couldn't draw this section: " + err.message; }
}

// start
whenReady(() => { addLayers(); redraw(); });
setLenBox(200); angIn.value = 90; arm(false); renderList();
window.sectionDisarm = () => { if (armed) arm(false); };
window.sectionCuts = { list: () => sections, openWindow, drawSection, refreshAll: () => [...wins.keys()].forEach(id => refreshWindow(id)) };
})();
