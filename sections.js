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
function drawHead(c, cx, cy, r, label, fill = INK, bg = "#fff") {
  c.save(); c.translate(cx, cy);
  c.fillStyle = fill; c.beginPath(); c.moveTo(-r * 1.62, 0); c.lineTo(0, -r * 1.7); c.lineTo(r * 1.62, 0); c.closePath(); c.fill();
  c.fillStyle = bg; c.strokeStyle = fill; c.lineWidth = Math.max(1.5, r * 0.11);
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
function planStrip(s, P, Q, plotW = PLOT_W) {
  const job = shadowBusy.then(async () => {
    const sm = shadowMap(), st = map.getStyle();
    delete st.terrain;
    // the drawing adds its own cut line; the water analysis keeps its lines and washes but not its map symbols
    st.layers = st.layers.filter(l => !l.id.startsWith("sec-") && !(l.id.startsWith("an-") && l.type === "symbol"));
    st.layers.forEach(l => {
      if (l.id === "contours" || l.id === "contour-labels") (l.layout ||= {}).visibility = "visible";
      if (l.id === "buildings3d") (l.layout ||= {}).visibility = "none";
    });
    sm.setStyle(st, { diff: false });
    const g = geom(s), lat = g.ref[1], cssL = Math.min(plotW, PLOT_W) / PR;
    const zoom = Math.min(23, Math.log2(40075016.686 * Math.cos(lat * Math.PI / 180) * cssL / (512 * g.L)));
    const az = (Math.atan2(...(() => { const a = toXY(P, g.ref), b = toXY(Q, g.ref); return [b[0] - a[0], b[1] - a[1]]; })()) * 180 / Math.PI);
    sm.jumpTo({ center: g.ref, zoom, bearing: az - 90, pitch: 0, padding: { top: PLAN_CSS_H * 0.9, bottom: 0, left: 0, right: 0 } });
    await new Promise(r => { let done = false; const fin = () => { if (!done) { done = true; r(); } };
      sm.once("idle", fin); setTimeout(fin, 15000); sm.triggerRepaint(); });
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const p = sm.project(P), q = sm.project(Q), c = document.createElement("canvas");
    c.width = sm.getCanvas().width; c.height = sm.getCanvas().height;
    c.getContext("2d").drawImage(sm.getCanvas(), 0, 0);
    let wet = [];
    try { wet = sm.querySourceFeatures("omt", { sourceLayer: "water" }).filter(f => f.properties.class !== "swimming_pool" && f.properties.brunnel !== "tunnel")
      .map(f => ({ cls: f.properties.class || "lake", g: f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [] }));
      // rivers and creeks that the map only knows as a line
      for (const f of sm.querySourceFeatures("omt", { sourceLayer: "waterway" })) if (f.properties.brunnel !== "tunnel" && /river|canal|stream/.test(f.properties.class))
        wet.push({ cls: "line", kind: f.properties.class, name: f.properties["name:en"] || f.properties.name || "", lines: f.geometry.type === "LineString" ? [f.geometry.coordinates] : f.geometry.type === "MultiLineString" ? f.geometry.coordinates : [], g: [] }); } catch {}
    return { canvas: c, p: [p.x * PR, p.y * PR], q: [q.x * PR, q.y * PR], wet };
  });
  shadowBusy = job.catch(() => {});
  return job;
}

// ---- water along the cut: where it is (OpenStreetMap), and how deep (NOAA's world depth map for the sea and some big lakes) ----
function wetAlong(pts, feats) {
  const cls = new Array(pts.length).fill(null), rank = { ocean: 3, lake: 2, river: 1 };
  const inRing = (r, x, y) => { let k = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) k = !k; return k; };
  for (const f of feats) for (const poly of f.g) {
    if (!poly[0]) continue;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of poly[0]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    pts.forEach(([x, y], i) => {
      if (x < x0 || x > x1 || y < y0 || y > y1 || (rank[cls[i]] || 0) >= (rank[f.cls] || 1)) return;
      if (inRing(poly[0], x, y) && !poly.slice(1).some(h => inRing(h, x, y))) cls[i] = f.cls;
    });
  }
  const runs = [];
  for (let i = 0; i < cls.length; i++) { if (!cls[i]) continue; let j = i; while (j + 1 < cls.length && cls[j + 1]) j++;
    if (j > i) { const n = {}; for (let k = i; k <= j; k++) n[cls[k]] = (n[cls[k]] || 0) + 1; runs.push({ i0: i, i1: j, cls: Object.keys(n).sort((a, b) => n[b] - n[a])[0], sea: !!n.ocean }); } i = j; }
  return runs;
}
const depthCache = new Map();
async function seaBed(pts) {                                             // bed heights in metres, below sea level = minus
  const key = pts.length + "|" + pts[0] + "|" + pts[pts.length - 1];
  if (depthCache.has(key)) return depthCache.get(key);
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 14000);
  let out;
  try {
    const r = await fetch("https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_all/ImageServer/getSamples", { method: "POST", signal: ac.signal, body: new URLSearchParams({
      geometry: JSON.stringify({ points: pts.map(p => [+p[0].toFixed(6), +p[1].toFixed(6)]), spatialReference: { wkid: 4326 } }),
      geometryType: "esriGeometryMultipoint", returnFirstValueOnly: "true", interpolation: "RSP_BilinearInterpolation", f: "json" }) });
    const j = await r.json(); if (!j.samples || !j.samples.length) throw 0;
    const v = new Array(pts.length).fill(NaN), res = []; j.samples.forEach(q => { v[q.locationId] = parseFloat(q.value); if (q.resolution > 0 && q.resolution < 0.1) res.push(q.resolution * 111320); });
    res.sort((a, b) => a - b); out = { v, res: res[res.length >> 1] || 460, src: "NOAA's world sea depth map" }; depthCache.set(key, out);
  } catch { out = { v: await heights(pts, 8), res: 600, src: "AWS Terrain Tiles" }; }                 // coarser, but better than nothing
  finally { clearTimeout(t); }
  return out;
}
// works out the water level and the bed for each stretch of water; hs is changed to follow the bed
function lineCrossings(pts, feats, L, runs) {
  const N = pts.length - 1, [ax, ay] = pts[0], [bx, by] = pts[N], dx = bx - ax, dy = by - ay, out = [];
  for (const f of feats) { if (!f.lines || L > (f.kind === "stream" ? 3000 : 15000)) continue;
    for (const ln of f.lines) for (let i = 1; i < ln.length; i++) {
      const [px, py] = ln[i - 1], ex = ln[i][0] - px, ey = ln[i][1] - py, den = dx * ey - dy * ex; if (!den) continue;
      const t = ((px - ax) * ey - (py - ay) * ex) / den, u = ((px - ax) * dy - (py - ay) * dx) / den;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const half = Math.max(2, N * 0.006, (f.kind === "stream" ? 2 : 10) / L * N), i0 = Math.max(0, Math.round(t * N - half)), i1 = Math.min(N, Math.round(t * N + half));
      if (i1 - i0 < 2 || runs.some(r => r.i0 <= i1 + 1 && r.i1 >= i0 - 1) || out.some(r => r.i0 <= i1 + 1 && r.i1 >= i0 - 1)) continue;
      out.push({ i0, i1, cls: "river", sea: false, line: true, kind: f.kind, name: f.name });
    } }
  return out;
}
async function readWater(s, g, pts, hs, feats) {
  const N = pts.length - 1, L = g.L, runs = wetAlong(pts, feats); runs.push(...lineCrossings(pts, feats, L, runs)); runs.sort((a, b) => a.i0 - b.i0);
  const sf = hs.slice(), info = { runs, sf, src: null };
  if (!runs.length) return info;
  const med = a => { a = a.slice().sort((x, y) => x - y); return a[a.length >> 1]; };
  for (const r of runs) {
    const part = hs.slice(r.i0, r.i1 + 1); r.level = r.line ? Math.min(...part) : med(part); r.len = (r.i1 - r.i0) / N * L;
    if (r.sea && !(r.level > -1 && r.level < 3)) r.level = 0;
    const flat = r.cls !== "river" || r.sea || Math.max(...part) - Math.min(...part) < 3;
    for (let i = r.i0; i <= r.i1; i++) sf[i] = flat ? r.level : hs[i];
  }
  const idx = []; const total = runs.reduce((n, r) => n + r.i1 - r.i0 + 1, 0), every = Math.max(1, Math.ceil(total / 300));
  for (const r of runs) if (!r.line) for (let i = r.i0; i <= r.i1; i += every) idx.push(i);
  const bed = idx.length ? await seaBed(idx.map(i => pts[i])) : { v: [] }, at = new Map(idx.map((i, k) => [i, bed.v[k]]));
  for (const r of runs) {
    const mine = idx.filter(i => i >= r.i0 && i <= r.i1), tidal = r.sea || Math.abs(r.level) < 1.5;
    // the Great Lakes surveys give the depth below the lake's surface, everywhere else it is the height above sea level
    const [px, py] = pts[r.i0], great = !tidal && bed.res < 200 && px > -93 && px < -75.5 && py > 41 && py < 49.5 && r.level > 60 && r.level < 190;
    const dep = i => great ? -at.get(i) : sf[i] - at.get(i);
    // on land the depth map only repeats the water surface, so a lake counts as measured only when the bed is clearly below it
    const good = mine.filter(i => dep(i) > (tidal ? 0.5 : 3)), known = r.line ? false : tidal ? good.length > 0 : good.length >= mine.length * 0.5;
    r.d = new Array(r.i1 - r.i0 + 1).fill(0); r.known = false;
    if (!known) continue;
    const m = k => k / N * L, clear = Math.min(150, r.len * 0.2), knots = [];
    if (r.i0 > 0) knots.push([r.i0, 0]);
    for (const i of good) if ((r.i0 === 0 || m(i - r.i0) >= clear) && (r.i1 === N || m(r.i1 - i) >= clear)) knots.push([i, dep(i)]);
    if (r.i1 < N) knots.push([r.i1, 0]);
    if (!knots.some(k => k[1] > 0)) continue;
    let q = 0; const raw = r.d.map((_, k) => { const i = r.i0 + k; while (q < knots.length - 2 && knots[q + 1][0] < i) q++;
      const a = knots[q], b = knots[q + 1] || a; if (i <= a[0] || a === b) return a[1]; if (i >= b[0]) return b[1]; return a[1] + (b[1] - a[1]) * (i - a[0]) / (b[0] - a[0]); });
    const w = Math.min(Math.round(clear / L * N / 2), 12);               // round off the corners between readings, keeping the shores at zero
    r.d = raw.map((v, k) => { const e = Math.min(w, r.i0 > 0 ? k : w, r.i1 < N ? raw.length - 1 - k : w); let t = 0, n = 0; for (let o = -e; o <= e; o++) if (raw[k + o] !== undefined) { t += raw[k + o]; n++; } return t / n; });
    r.known = true; info.src = bed;
  }
  // water nobody has mapped: the depth typed in the window, as a simple bowl; the widest stretch gets the full depth
  const un = runs.filter(r => !r.known); info.ask = un.length > 0;
  const mineD = s.depth > 0 && s.depthAt && Math.hypot(...toXY(s.depthAt, g.ref)) < L / 2 ? s.depth : 0, wide = Math.max(...un.map(r => r.len), 1); info.typed = mineD;
  for (const r of un) { const n = r.d.length - 1, open0 = r.i0 === 0, open1 = r.i1 === N;
    r.bowl = r.d.map((_, k) => { const u = k / n, v = open0 && open1 ? 1 : open0 ? Math.cos(u * Math.PI / 2) : open1 ? Math.sin(u * Math.PI / 2) : Math.sin(u * Math.PI); return Math.pow(Math.max(0, v), 0.6); });
    if (mineD) { r.d = r.bowl.map(v => v * mineD * r.len / wide); r.typed = true; } }
  for (const r of runs) { r.max = 0; r.d.forEach((v, k) => { hs[r.i0 + k] = sf[r.i0 + k] - v; if (v > r.max) { r.max = v; r.maxI = r.i0 + k; } }); }
  return info;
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
// true-scale sheets: the drawing is laid out on the sheet in "logical" px (A3 width = 1800) and printed at 300 dpi
const SHEETS = { A3: [420, 297], A2: [594, 420], A1: [841, 594] }, LPM = 1800 / 420, DPI_K = 300 / 25.4 / LPM;
const SCALES = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
function sheetFor(L, scale, paper) {
  const [pw, ph] = SHEETS[paper] || SHEETS.A3, outW = Math.round(pw * LPM), plotW = L * 1000 / scale * LPM, x0 = (outW - plotW) / 2;
  return { pw, ph, outW, outH: Math.round(ph * LPM), plotW, x0, fits: x0 >= 70 };
}
async function drawSection(s, exSetting, opts = {}) {
  const g = geom(s), PS = window.pencilStyle, hand = !!(PS && PS.on()), sty = hand ? PS.name() : "clean", pencil = hand;
  const scale = +opts.scale || 0, paper = opts.paper || "A3", eco = !!opts.eco, seasons = !!opts.seasons;
  let OUT_W = 1800, PLOT_X0 = 150, PLOT_W = 1500, K = 1, sheet = null;
  if (scale) {
    sheet = sheetFor(g.L, scale, paper);
    if (!sheet.fits) {
      const ok = SCALES.find(sc => sheetFor(g.L, sc, paper).fits), maxL = (sheet.pw * LPM - 140) / LPM / 1000 * scale;
      throw new Error(`at 1:${scale} this ${fmtLen(g.L)} cut is ${Math.round(g.L * 1000 / scale)} mm long, wider than ${paper} (${sheet.pw} mm). ` +
        `Use ${ok ? "1:" + ok : "a smaller scale"}, a bigger sheet, or a cut up to ${fmtLen(maxL)} long.`);
    }
    OUT_W = sheet.outW; PLOT_W = sheet.plotW; PLOT_X0 = sheet.x0; K = DPI_K;
  }
  const FX = sheet ? Math.min(PLOT_X0, 110) : PLOT_X0;                    // left and right margin for the title and footer
  if (hand) await PS.ready();
  const GS = PS && PS.graphic ? PS.graphic() : null;
  const PAPERC = hand ? PS.PAPER : GS ? "#ffffff" : "#fbfaf6", PRGB = hand ? PS.RGB : GS ? "255,255,255" : "251,250,246";
  // left end of the drawing = the end that puts the view direction "up" in the plan
  const [P, Q] = ends(s);
  const N = g.L > 5000 ? 1200 : 600, pts = [];
  // read heights at a zoom whose pixels are about half the sample spacing (zoom 15 for short cuts)
  const pxM = z => 40075016.686 * Math.cos(g.ref[1] * Math.PI / 180) / (256 * 2 ** z);
  let TZ = 15; while (TZ > 5 && pxM(TZ) < g.L / N / 2) TZ--;
  for (let i = 0; i <= N; i++) pts.push([P[0] + (Q[0] - P[0]) * i / N, P[1] + (Q[1] - P[1]) * i / N]);
  const [hs, plan] = await Promise.all([heights(pts, TZ), planStrip(s, P, Q, PLOT_W).catch(() => null)]);
  if (!hs.some(Number.isFinite)) throw new Error("no ground heights here (check the internet connection)");
  for (let i = 0; i <= N; i++) if (!Number.isFinite(hs[i])) hs[i] = hs[i - 1] ?? hs.find(Number.isFinite);
  const L = g.L, dist = i => L * i / N;
  const water = await readWater(s, g, pts, hs, (plan && plan.wet) || []), sf = water.sf, wet = new Uint8Array(N + 1);   // sf = what you'd see from above
  for (const r of water.runs) wet.fill(1, r.i0, r.i1 + 1);
  let lo = Infinity, hi = -Infinity, loI = 0, hiI = 0;
  hs.forEach((h, i) => { if (h < lo) { lo = h; loI = i; } if (sf[i] > hi) { hi = sf[i]; hiI = i; } });
  const relief = Math.max(hi - lo, 0.01);

  // layout
  const HEAD = 96, planTop = HEAD, groundMaxRoom = 260, axisH = 46, FOOT = 120, seasonH = seasons ? 150 : 0;
  let planH = Math.round(PLAN_CSS_H * PR), skyH = 210, earth = 150, room, H;
  const kh = PLOT_W / L;                                                   // px per metre along the cut
  let ex = exSetting;
  if (sheet) ex = ex || 1;                                                 // a scale drawing: true heights unless asked otherwise
  else if (!ex) { ex = 1; for (const e of [2, 3, 5, 10, 20]) if (relief * kh * e <= groundMaxRoom * 0.8) ex = e; }   // as tall as fits, up to ×20
  const kv = kh * ex;
  if (sheet) {
    // share the sheet: the ground at its true size, then sky and as much plan as fits
    earth = 110; room = relief * kv + 24;
    const avail = sheet.outH - HEAD - axisH - FOOT - seasonH - earth;
    planH = Math.round(Math.min(450, Math.max(110, (avail - room) * 0.55)));
    skyH = avail - room - planH;
    if (skyH < 60) { planH = Math.max(80, avail - room - 60); skyH = avail - room - planH; }
    if (skyH < 30) throw new Error(`the ground rises ${(relief).toFixed(relief < 20 ? 1 : 0)} m along this cut${ex > 1 ? ` (×${ex})` : ""}, too tall for ${paper} at 1:${scale}. Try a smaller scale${ex > 1 ? " or heights ×1" : ""}.`);
    H = sheet.outH;
  } else {
    room = Math.max(groundMaxRoom, Math.min(2400, relief * kv + 10));
  }
  const cutY = planTop + Math.round(planH * 0.95), secTop = planTop + planH;
  if (!sheet) H = secTop + skyH + room + earth + axisH + FOOT + seasonH;
  const yHi = secTop + skyH + Math.max(0, (room - relief * kv) / 2) * 0.6;
  const X = d => PLOT_X0 + d * kh, Y = h => yHi + (hi - h) * kv, yDatum = Y(lo) + earth;

  const out = document.createElement("canvas"); out.width = Math.round(OUT_W * K); out.height = Math.round(H * K);
  const c = out.getContext("2d"); if (K !== 1) c.scale(K, K);
  // with a hand style, lettering is kept aside and written on top after the hand-drawn treatment, so it stays crisp
  const texts = [], fillText = c.fillText.bind(c);
  if (hand) c.fillText = (t, x, y) => texts.push({ t, x, y, font: c.font, fill: c.fillStyle, align: c.textAlign, base: c.textBaseline, m: c.getTransform(), a: c.globalAlpha });
  c.fillStyle = PAPERC; c.fillRect(0, 0, OUT_W, H);
  const font = (w, px, fam = pencil ? PS.HAND : '"Segoe UI", Arial, sans-serif') => `${pencil ? 400 : w} ${pencil ? Math.round(px * 1.08) : px}px ${fam}`;

  // heading
  c.fillStyle = "#1f2328"; c.font = font(700, 34); c.textBaseline = "alphabetic";
  c.fillText(`SECTION ${s.label}–${s.label}`, FX, 52);
  c.font = font(400, 17); c.fillStyle = "#5c6168";
  const place = (typeof lastPlace === "string" && lastPlace) ? lastPlace.split(",").slice(0, 2).join(",") + " · " : "";
  const m = g.ref, ll = `${Math.abs(m[1]).toFixed(5)}°${m[1] < 0 ? "S" : "N"}, ${Math.abs(m[0]).toFixed(5)}°${m[0] < 0 ? "W" : "E"}`;
  const look = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(((Math.atan2(g.look[0], g.look[1]) * 180 / Math.PI + 360) % 360) / 45) % 8];
  c.fillText(`${place}${ll} · length ${fmtLen(L)} · looking ${look} · vertical scale ×${ex}`, FX, 80);

  // plan strip (drawn again at the end in the graphic colour sets, which recolour the rest of the sheet)
  let pL = 0, pR = OUT_W;
  if (plan) { const sc0 = PLOT_W / ((plan.q[0] - plan.p[0]) || 1);
    pL = Math.max(0, PLOT_X0 - plan.p[0] * sc0); pR = Math.min(OUT_W, PLOT_X0 + PLOT_W + (plan.canvas.width - plan.q[0]) * sc0); }
  const drawPlan = (PAPERC, PRGB, ink, bg) => {
  c.save(); c.beginPath(); c.rect(pL, planTop, pR - pL, planH); c.clip();
  if (plan) {
    const [px, py] = plan.p, [qx] = plan.q, sc = PLOT_W / ((qx - px) || 1);
    c.translate(PLOT_X0, cutY); c.scale(sc, sc); c.translate(-px, -py);
    c.drawImage(plan.canvas, 0, 0);
  } else { c.fillStyle = "#eeece6"; c.fillRect(0, planTop, OUT_W, planH); }
  c.restore();
  // soften the plan edges into the paper
  const fade = (x0, x1) => { const gr = c.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, `rgba(${PRGB},1)`); gr.addColorStop(1, `rgba(${PRGB},0)`); c.fillStyle = gr; c.fillRect(Math.min(x0, x1), planTop, Math.abs(x1 - x0), planH); };
  fade(pL, pL + Math.max(20, Math.min(82, (PLOT_X0 - pL) * 0.55))); fade(pR, pR - Math.max(20, Math.min(82, (pR - PLOT_X0 - PLOT_W) * 0.55)));
  c.fillStyle = PAPERC; c.fillRect(0, cutY + 2, OUT_W, planTop + planH - cutY);
  c.strokeStyle = "rgba(31,35,40,.25)"; c.lineWidth = 1; c.strokeRect(pL + 0.5, planTop + 0.5, pR - pL - 1, planH - 1);
  // cut line with its section head and return tick
  c.fillStyle = `rgba(${PRGB},.75)`; c.fillRect(X(0), cutY - 3, X(L) - X(0), 6);
  c.strokeStyle = ink; c.lineWidth = 3; c.beginPath(); c.moveTo(X(0), cutY); c.lineTo(X(L), cutY); c.stroke();
  drawHead(c, X(0), cutY, 22, s.label, ink, bg); drawTick(c, X(L) + 2.5, cutY, 34, 5, ink);
  };
  drawPlan(PAPERC, PRGB, INK, "#fff");
  c.textAlign = "left"; c.textBaseline = "alphabetic";

  // contour crossings: same interval as the map's contours when that gives enough lines, else finer
  const zPlan = Math.log2(40075016.686 * Math.cos(m[1] * Math.PI / 180) * (PLOT_W / PR) / (512 * L));
  const crossings = step => { const r = []; for (let i = 1; i <= N; i++) { const a = sf[i - 1], b = sf[i];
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
  const bp = new Float32Array(N + 1);                                       // unmapped water gets a shallow dip, in px, so it still reads as water
  for (const r of water.runs) if (!r.known && !r.typed) r.bowl.forEach((v, k) => bp[r.i0 + k] = v * Math.min(24, (r.i1 - r.i0) / N * PLOT_W * (r.line ? 0.5 : 0.16)));
  const yG = i => Y(hs[i]) + bp[i];
  const ground = new Path2D(), top = new Path2D(), land = new Path2D(); ground.moveTo(X(0), yG(0)); top.moveTo(X(0), Y(sf[0]));
  for (let i = 1; i <= N; i++) { ground.lineTo(X(dist(i)), yG(i)); top.lineTo(X(dist(i)), Y(sf[i])); }
  for (let i = 0; i <= N; i++) if (!wet[i]) land[i && !wet[i - 1] ? "lineTo" : "moveTo"](X(dist(i)), yG(i));
  const earthP = new Path2D(ground); earthP.lineTo(X(L), yDatum); earthP.lineTo(X(0), yDatum); earthP.closePath();
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const iAt = x => Math.max(0, Math.min(N, Math.round((x - PLOT_X0) / kh / L * N))), gY = x => yG(iAt(x));
  if (sty === "watercolour") {
    // watercolour: washes that follow the ground: earth fading down, a soft blue above, green for grass
    c.save(); c.lineJoin = "round"; c.lineCap = "round";
    for (let d = 46; d > 0; d -= 4) { c.save(); c.translate(0, -d); c.strokeStyle = `rgba(150,190,228,${0.06 * (1 - d / 46)})`; c.lineWidth = 6; c.stroke(top); c.restore(); }
    c.clip(earthP);
    const deep = earth * 0.95;
    for (let d = deep; d >= 0; d -= 4) { c.save(); c.translate(0, d); c.strokeStyle = `rgba(178,130,86,${0.3 * Math.pow(1 - d / deep, 1.3)})`; c.lineWidth = 7; c.stroke(ground); c.restore(); }
    c.strokeStyle = "rgba(138,94,58,.28)"; c.lineWidth = 14; c.stroke(ground);
    c.strokeStyle = "rgba(120,80,48,.32)"; c.lineWidth = 5; c.stroke(ground);
    c.restore();
    c.save(); c.translate(0, -4); c.strokeStyle = "rgba(110,168,84,.5)"; c.lineWidth = 9; c.lineJoin = "round"; c.lineCap = "round"; c.stroke(land); c.restore();
    c.strokeStyle = "rgba(92,62,40,.9)"; c.lineWidth = 1.7; c.lineJoin = "round"; c.stroke(ground);
  } else if (sty === "markers") {
    // markers: a flat warm-grey fill with broad strokes, a darker band under the ground, a green marker line, black fineliner
    c.fillStyle = "#ddd6ca"; c.fill(earthP);
    c.save(); c.clip(earthP); c.lineCap = "butt"; c.lineJoin = "round";
    for (const [dy, w, col] of [[9, 16, "rgba(150,138,122,.45)"], [24, 14, "rgba(170,158,142,.35)"], [44, 18, "rgba(185,174,160,.25)"]]) {
      c.save(); c.translate(0, dy); c.strokeStyle = col; c.lineWidth = w; c.stroke(ground); c.restore(); }
    c.restore();
    c.save(); c.translate(0, -3.5); c.strokeStyle = "#6fbf5a"; c.lineWidth = 6; c.lineJoin = "round"; c.lineCap = "round"; c.stroke(land); c.restore();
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
    for (let x = X(0) + 3; x < X(L); x += 4 + rnd() * 9) { const y = gY(x), hgt = 3 + rnd() * 6; if (wet[iAt(x)]) continue;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 4, y - hgt); c.moveTo(x + 1.5, y); c.lineTo(x + 1.5 + (rnd() - 0.2) * 4, y - hgt * 0.7); c.stroke(); }
    // sketchy ground line: a few light passes, then a firm one
    c.lineJoin = "round"; c.lineCap = "round";
    for (const [dx, dy, a] of [[1.4, -2.2, 0.35], [-1.2, 1.6, 0.3], [0.6, 3.2, 0.18], [-2.5, -0.8, 0.15]]) { c.save(); c.translate(dx, dy); c.strokeStyle = `rgba(40,38,35,${a})`; c.lineWidth = 1.1; c.stroke(ground); c.restore(); }
    c.strokeStyle = "#2c2a27"; c.lineWidth = 2.4; c.stroke(ground);
  } else {
    c.fillStyle = c.createPattern(stipple(), "repeat"); c.fill(earthP);
    const fadeDown = c.createLinearGradient(0, yDatum - earth * 0.55, 0, yDatum); fadeDown.addColorStop(0, `rgba(${PRGB},0)`); fadeDown.addColorStop(1, `rgba(${PRGB},.9)`);
    c.fillStyle = fadeDown; c.fill(earthP);
    c.save(); c.translate(0, -3.5); c.strokeStyle = "#8db36a"; c.lineWidth = 3; c.lineJoin = "round"; c.stroke(land);
    // grass tufts
    c.strokeStyle = "rgba(118,160,82,.9)"; c.lineWidth = 1.3;
    for (let x = X(0) + 3; x < X(L); x += 5 + rnd() * 6) { const y = gY(x), hgt = 5 + rnd() * 7; if (wet[iAt(x)]) continue; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 5, y - hgt); c.stroke(); }
    c.restore();
    c.strokeStyle = "#26282b"; c.lineWidth = 3.2; c.lineJoin = "round"; c.stroke(ground);
  }

  // water: blue from the surface down to the bed
  const waterShape = r => { const p = new Path2D(); p.moveTo(X(dist(r.i0)), Y(sf[r.i0])); for (let i = r.i0 + 1; i <= r.i1; i++) p.lineTo(X(dist(i)), Y(sf[i]));
    for (let i = r.i1; i >= r.i0; i--) p.lineTo(X(dist(i)), yG(i)); p.closePath(); return p; };
  const surface = r => { const p = new Path2D(); p.moveTo(X(dist(r.i0)), Y(sf[r.i0])); for (let i = r.i0 + 1; i <= r.i1; i++) p.lineTo(X(dist(i)), Y(sf[i])); return p; };
  const drawWater = (shallow, deep, edge) => { for (const r of water.runs) {
    const a = Y(Math.max(sf[r.i0], sf[r.i1])), b = Math.max(a + 24, Y(sf[r.i0] - r.max)), gr = c.createLinearGradient(0, a, 0, b), p = waterShape(r); gr.addColorStop(0, shallow); gr.addColorStop(1, deep);
    c.fillStyle = gr; c.fill(p);
    if (sty === "pencil" || sty === "markers") { c.save(); c.clip(p); c.strokeStyle = sty === "pencil" ? "rgba(70,100,125,.45)" : "rgba(43,132,200,.35)"; c.lineWidth = sty === "pencil" ? 0.9 : 5;
      for (let y = a + 7; y < b; y += sty === "pencil" ? 7 + (y - a) * 0.03 : 15) { c.beginPath(); for (let x = X(dist(r.i0)) - 10; x < X(dist(r.i1)) + 10; x += 14) c.lineTo(x, y + (rnd() - 0.5) * 1.6); c.stroke(); } c.restore(); }
    c.strokeStyle = edge; c.lineWidth = 2.2; c.stroke(surface(r)); } };
  if (!GS) drawWater(...({ pencil: ["rgba(140,172,198,.40)", "rgba(96,132,162,.55)", "rgba(58,92,120,.9)"], watercolour: ["rgba(142,194,232,.62)", "rgba(58,118,178,.72)", "rgba(70,130,185,.85)"], markers: ["#9ad3f2", "#4a9fd8", "#1f74b5"] }[sty] || ["rgba(150,205,240,.85)", "rgba(44,108,168,.88)", "#2f7fbf"]));

  // ecology layers (canopy, shrub, ground, soil), after the NSW Government Architect's "Biodiversity in place" layers
  let ecoNote = "";
  const dry = []; for (let i = 0; i <= N; i++) if (!wet[i]) { let j = i; while (j < N && !wet[j + 1]) j++; if (j > i) dry.push([i, j]); i = j; }   // stretches of land
  if (eco && dry.length) {
    const trueSize = 5 * kv >= 26;                                  // big enough to draw the layers at their real heights
    const up = m => trueSize ? m * kv : ({ 0.5: 9, 5: 46, 20: 120 })[m];
    const topCanopy = trueSize ? Math.min(20 * kv, Y(hi) - secTop - 12) : Math.min(120, Y(hi) - secTop - 12);
    const rootD = trueSize ? Math.min(1 * kv, earth * 0.7) : 26;
    if (!trueSize) ecoNote = " Ecology layers drawn larger than scale.";
    const band = (a, b) => { const p = new Path2D(); p.moveTo(X(0), Y(hs[0]) - a); for (let i = 1; i <= N; i++) p.lineTo(X(dist(i)), Y(hs[i]) - a);
      for (let i = N; i >= 0; i--) p.lineTo(X(dist(i)), Y(hs[i]) - b); p.closePath(); return p; };
    const line = off => { const p = new Path2D(); p.moveTo(X(0), Y(hs[0]) - off); for (let i = 1; i <= N; i++) p.lineTo(X(dist(i)), Y(hs[i]) - off); return p; };
    c.save(); c.beginPath(); for (const [a, b] of dry) c.rect(X(dist(a)), secTop, X(dist(b)) - X(dist(a)), yDatum - secTop); c.clip();   // plants on land only
    c.fillStyle = "rgba(96,150,86,.07)"; c.fill(band(up(5), topCanopy));
    c.fillStyle = "rgba(150,178,92,.10)"; c.fill(band(up(0.5), up(5)));
    c.fillStyle = "rgba(196,170,96,.13)"; c.fill(band(0, up(0.5)));
    c.fillStyle = "rgba(120,86,52,.10)"; c.fill(band(-rootD, 0));
    c.strokeStyle = "rgba(70,96,64,.55)"; c.lineWidth = 1.1; c.setLineDash([2, 5]);
    for (const off of [up(0.5), up(5), topCanopy, -rootD]) c.stroke(line(off));
    c.setLineDash([]); c.restore();
    // labels, where the ground has no spot level nearby
    const big = dry.slice().sort((p, q) => q[1] - q[0] - p[1] + p[0])[0], roomPx = X(dist(big[1])) - X(dist(big[0]));
    const at = water.runs.length ? [0.3, 0.5, 0.7].map(f => Math.round(big[0] + (big[1] - big[0]) * f)).sort((a, b) => Math.min(Math.abs(b - hiI), Math.abs(b - loI)) - Math.min(Math.abs(a - hiI), Math.abs(a - loI)))[0] : [0.36, 0.5, 0.64].map(f => Math.round(N * f)).sort((a, b) => Math.min(Math.abs(b - hiI), Math.abs(b - loI)) - Math.min(Math.abs(a - hiI), Math.abs(a - loI)))[0];
    const lx = X(dist(at)), gy0 = Y(hs[at]);
    const lab = (t, y, sub) => { if (water.runs.length && roomPx < 210) return; c.font = font(700, 13); c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#3f5a3a"; c.fillText(t, lx, y - (sub ? 7 : 0));
      if (sub) { c.font = font(400, 11.5); c.fillStyle = "#5d6b58"; c.fillText(sub, lx, y + 8); } };
    lab("Canopy layer", gy0 - (up(5) + topCanopy) / 2, trueSize ? "trees over 5 m" : "trees");
    if (up(0.5) >= 14) { lab("Shrub / mid layer", gy0 - (up(0.5) + up(5)) / 2, "0.5–5 m: shelter for small birds"); lab("Ground layer", gy0 - up(0.5) / 2, "0–0.5 m"); }
    else lab("Shrub / mid layer", gy0 - (up(0.5) + up(5)) / 2 - 4, "0.5–5 m · ground layer below 0.5 m");
    lab("Soil layer", gy0 + rootD / 2 + 4, rootD >= 22 ? "roots and fungi" : "");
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
  if (rx - 62 >= 10) { c.save(); c.translate(rx - 62, (Y(hi) + yDatum) / 2); c.rotate(-Math.PI / 2); c.textAlign = "center"; c.font = font(600, 13); c.fillText("RL (m AHD, approx.)", 0, 0); c.restore(); }
  else { c.font = font(600, 12); c.textAlign = "right"; c.textBaseline = "alphabetic"; c.fillText("RL m", rx - 4, Y(hi) - 14); }   // tight sheet margin
  // spot levels at both ends, highest and lowest
  const spot = (i, txt, up) => { const x = X(dist(i)), y = Y(sf[i]);
    c.fillStyle = "#1f2328"; c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x - 5, y - 12); c.lineTo(x + 5, y - 12); c.fill();
    c.font = font(600, 14); c.textAlign = i === 0 ? "left" : i === N ? "right" : "center"; c.textBaseline = "alphabetic";
    c.fillText(txt, x + (i === 0 ? -4 : i === N ? 4 : 0), y - (up ? 40 : 18)); };
  const rl = h => (relief < 20 ? h.toFixed(1) : Math.round(h)) + " m";
  if (!wet[0]) spot(0, "RL " + rl(hs[0]), false); if (!wet[N]) spot(N, "RL " + rl(hs[N]), false);
  if (!wet[hiI] && hiI > N * 0.06 && hiI < N * 0.94) spot(hiI, "high " + rl(hi), true);
  if (!wet[loI] && loI > N * 0.06 && loI < N * 0.94 && relief > 0.3) spot(loI, "low " + rl(lo), true);
  // water: its level, and how deep it gets
  const deepM = v => (v < 10 ? +v.toFixed(1) : Math.round(v)) + " m", nameOf = r => r.name ? r.name : r.kind === "stream" ? "Creek" : r.sea ? "Sea" : ({ river: "River", lake: "Lake", dock: "Harbour" })[r.cls] || "Water";
  let lastEnd = -Infinity;
  for (const r of water.runs) {
    const xa = X(dist(r.i0)), xb = X(dist(r.i1)), widest = r === water.runs.slice().sort((p, q) => q.len - p.len)[0];
    const txt = nameOf(r) + (r.known ? `, up to ${deepM(r.max)} deep` : r.typed ? `, ${deepM(r.max)} deep (your figure)` : ", depth not mapped");
    c.font = font(600, 14); c.textAlign = "center"; c.textBaseline = "alphabetic";
    const tw = c.measureText(txt).width; let tx = Math.max(X(0) + tw / 2 + 4, Math.min(X(L) - tw / 2 - 4, (xa + xb) / 2));
    if ((xb - xa > tw + 10 || widest) && tx - tw / 2 > lastEnd + 12) { const y = Y(sf[(r.i0 + r.i1) >> 1]), mx = (xa + xb) / 2; lastEnd = tx + tw / 2;
      c.fillStyle = "#1f5f96"; c.fillText(txt, tx, y - 20 - (r.line ? 6 : 0));
      c.beginPath(); c.moveTo(mx, y - 2); c.lineTo(mx - 7, y - 13); c.lineTo(mx + 7, y - 13); c.closePath(); c.fill(); }
    if (r.max && (r.known || r.typed)) { const x = Math.max(X(0) + 3, Math.min(X(L) - 3, X(dist(r.maxI)))), y0 = Y(sf[r.maxI]), y1 = Y(hs[r.maxI]);
      if (y1 - y0 > 34) { c.strokeStyle = "rgba(16,40,64,.75)"; c.lineWidth = 1.2; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(x, y0 + 3); c.lineTo(x, y1 - 3); c.stroke(); c.setLineDash([]);
        const right = x + 74 < Math.min(xb, X(L)); c.textAlign = right ? "left" : "right"; c.fillStyle = "#10283f"; c.textBaseline = "middle"; c.fillText(deepM(r.max), x + (right ? 8 : -8), (y0 + y1) / 2); } }
  }

  // distance along the cut
  const ay = yDatum + 18;
  c.strokeStyle = "#1f2328"; c.lineWidth = 1; c.beginPath(); c.moveTo(X(0), ay); c.lineTo(X(L), ay); c.stroke();
  let dStep = NICE.find(v => L / v <= 10) || 100000;
  c.font = font(400, 13); c.fillStyle = "#555"; c.textAlign = "center"; c.textBaseline = "top";
  for (let d = 0; d <= L + 1e-9; d += dStep) { const x = X(d); c.beginPath(); c.moveTo(x, ay); c.lineTo(x, ay + 6); c.stroke(); c.fillText(fmtLen(d), x, ay + 9); }
  if ((L / dStep) % 1 > 0.25) { const x = X(L); c.beginPath(); c.moveTo(x, ay); c.lineTo(x, ay + 6); c.stroke(); }

  // seasons: the sun at noon and the length of the day in each season, worked out from the latitude
  if (seasons) {
    const south = m[1] < 0, lat = m[1], sw = Math.max(Math.min(OUT_W - 2 * Math.max(PLOT_X0, 70), 1500), Math.min(PLOT_W, OUT_W - 140));
    const sx0 = (OUT_W - sw) / 2, sy0 = H - FOOT - seasonH + 8, bh = seasonH - 22, bw = sw / 4;
    const S = south ? [["Summer", "Dec–Feb", -23.44], ["Autumn", "Mar–May", 0], ["Winter", "Jun–Aug", 23.44], ["Spring", "Sep–Nov", 0]]
                    : [["Winter", "Dec–Feb", -23.44], ["Spring", "Mar–May", 0], ["Summer", "Jun–Aug", 23.44], ["Autumn", "Sep–Nov", 0]];
    const tint = { Summer: "rgba(240,190,120,.32)", Autumn: "rgba(214,150,96,.26)", Winter: "rgba(140,176,214,.30)", Spring: "rgba(150,196,120,.30)" };
    S.forEach(([name, months, dec], i) => {
      const bx = sx0 + i * bw, alt = Math.max(0, 90 - Math.abs(lat - dec));
      const ct = -Math.tan(lat * Math.PI / 180) * Math.tan(dec * Math.PI / 180), day = ct <= -1 ? 24 : ct >= 1 ? 0 : 2 * Math.acos(ct) * 180 / Math.PI / 15;
      c.fillStyle = tint[name]; c.fillRect(bx + 3, sy0, bw - 6, bh);
      c.fillStyle = "#1f2328"; c.font = font(700, 15); c.textAlign = "left"; c.textBaseline = "alphabetic"; c.fillText(name, bx + 14, sy0 + 24);
      c.font = font(400, 13); c.fillStyle = "#555"; c.fillText(months, bx + 14 + c.measureText(name).width * 1.25 + 10, sy0 + 24);
      // a little sun diagram: the noon sun's height above the horizon
      const ox = bx + bw - 62, oy = sy0 + bh - 16, r = 44, a = alt * Math.PI / 180, toEq = south ? -1 : 1;  // sun in the north when south of the equator
      c.strokeStyle = "rgba(31,35,40,.55)"; c.lineWidth = 1; c.beginPath(); c.moveTo(ox - r - 6, oy); c.lineTo(ox + r + 6, oy); c.stroke();
      c.setLineDash([3, 3]); c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + toEq * -Math.cos(a) * r, oy - Math.sin(a) * r); c.stroke(); c.setLineDash([]);
      c.fillStyle = "#e9a23b"; c.beginPath(); c.arc(ox + toEq * -Math.cos(a) * r, oy - Math.sin(a) * r, 6, 0, 7); c.fill();
      c.font = font(400, 11); c.fillStyle = "#666"; c.textAlign = "center"; c.fillText(south ? "N" : "S", ox - toEq * (r + 2), oy + 13);
      c.textAlign = "left"; c.font = font(400, 13); c.fillStyle = "#333";
      c.fillText(`Noon sun ${Math.round(alt)}° up`, bx + 14, sy0 + 48); c.fillText(`${day.toFixed(1)} h of daylight`, bx + 14, sy0 + 67);
      c.fillStyle = "#777"; c.font = font(400, 11.5); c.fillText("flowering · water · animals:", bx + 14, sy0 + 92); c.fillText("add your notes", bx + 14, sy0 + 107);
    });
  }

  // footer: scale bar, figures and credits
  const fy = H - FOOT + 18;
  c.fillStyle = "#1f2328"; c.fillRect(0, fy - 18, OUT_W, 1.5);
  const barM = NICE.filter(v => v * kh <= 260).pop() || NICE[0], bw = barM * kh, bx = OUT_W - FX - bw;
  c.fillRect(bx, fy + 10, bw / 2, 8); c.strokeStyle = "#1f2328"; c.strokeRect(bx, fy + 10, bw, 8);
  c.font = font(400, 13); c.textAlign = "center"; c.textBaseline = "top"; c.fillText("0", bx, fy + 24); c.fillText(fmtLen(barM), bx + bw, fy + 24);
  c.textAlign = "right"; c.fillText(ex === 1 ? "Horizontal and vertical at the same scale" : `Horizontal scale as shown · heights ×${ex}`, OUT_W - FX, fy + 44);
  if (sheet) { c.font = font(700, 19); c.textAlign = "right"; c.textBaseline = "top"; c.fillStyle = "#1f2328"; c.fillText(`SCALE 1:${scale} @ ${paper}`, bx - 18, fy + 6); }
  // grades: over at least 15 m (the data is about 30 m apart, so steeper bits are smoothed)
  const win = Math.max(1, Math.round(N * Math.min(1, 15 / L)));
  let steep = 0; for (let i = win; i <= N; i += 1) if (!wet[i] && !wet[i - win]) steep = Math.max(steep, Math.abs(hs[i] - hs[i - win]) / (L * win / N));
  const avg = Math.abs(hs[N] - hs[0]) / L, pct = v => v < 0.001 ? "level" : v >= 0.5 ? `${Math.round(v * 100)}% (about ${Math.round(Math.atan(v) * 180 / Math.PI)}°)` : `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}% (1 in ${Math.round(1 / v)})`;
  c.textAlign = "left"; c.font = font(600, 15); c.fillStyle = "#1f2328";
  const landH = hs.filter((h, i) => !wet[i]), deepest = Math.max(0, ...water.runs.map(r => r.max));
  if (water.runs.length) c.fillText([landH.length ? `Land from ${rl(Math.min(...landH))} to ${rl(Math.max(...landH))}` : "All water", deepest ? `water up to ${deepM(deepest)} deep` : "water depth not mapped",
    landH.length ? `steepest land ${pct(steep)}` : ""].filter(Boolean).join(" · "), FX, fy + 6);
  else c.fillText(`Lowest ${rl(lo)} · highest ${rl(hi)} · rise ${(hi - lo).toFixed(relief < 20 ? 1 : 0)} m · end to end ${pct(avg)} · steepest ${pct(steep)}`, FX, fy + 6);
  c.font = font(400, 13); c.fillStyle = "#666";
  c.fillText(`${cross.length ? `Projection lines drop from every ${step} m contour the cut crosses${fromMap ? " (the same contours as the plan)" : ""}. ` : ""}Plan above shows the land beyond the cut, looking ${look}.`, FX, fy + 32);
  const wNote = (water.src ? ` Water depth from ${water.src.src}, about every ${Math.round(water.src.res / 10) * 10} m, not for boating or diving.` : "") + (water.runs.some(r => r.line) ? " Rivers and creeks marked where the map shows them; their width and depth aren't mapped." : "") + (water.typed && water.ask ? " Your own depth figure, drawn as a simple bowl." : "");
  c.fillText(`Ground from AWS Terrain Tiles (NASA SRTM, USGS, NGA and others), about every ${fmtLen(Math.max(pxM(TZ), 30))}: a guide, not a survey.${L > 50000 ? " Earth's curve is not shown." : ""}`, FX, fy + 49);
  if (wNote || ecoNote) c.fillText((wNote + ecoNote).trim(), FX, fy + 66);
  const credit = [...document.querySelectorAll(".maplibregl-ctrl-attrib-inner")].map(e => e.textContent).join(" ").replace(/\s+/g, " ").trim();
  c.font = font(400, 11.5); c.fillStyle = "#888"; c.fillText((credit.length > 210 ? credit.slice(0, 207) + "…" : credit), FX, fy + (wNote || ecoNote ? 84 : 74));
  if (hand) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    PS.pencilize(c, 0, 0, out.width, out.height, K);
    c.save();
    for (const q of texts) { c.setTransform(q.m); c.font = q.font; c.textAlign = q.align; c.textBaseline = q.base; c.globalAlpha = q.a;
      c.strokeStyle = `rgba(${PRGB},.85)`; c.lineWidth = 3; c.lineJoin = "round"; c.strokeText(q.t, q.x, q.y); c.fillStyle = q.fill; fillText(q.t, q.x, q.y); }
    c.restore();
  }
  if (GS) {
    PS.tone(c, 0, 0, out.width, out.height);
    c.save(); c.beginPath(); c.rect(0, planTop - 1, OUT_W, planH + 24); c.clip(); drawPlan(GS.paper, GS.rgb, GS.ink, GS.paper); c.restore();
    // water stays blue in the colour sets too, laid over like a glaze so the lettering shows through
    const dark = parseInt(GS.paper.slice(1, 3), 16) < 128; c.save(); c.globalCompositeOperation = dark ? "screen" : "multiply";
    drawWater(...(dark ? ["rgba(70,130,150,.55)", "rgba(40,92,120,.75)", "#a9d3d9"] : PS.name() === "blue" ? ["#bcd4f0", "#6d9fce", "#245f87"] : PS.name() === "ink" ? ["#dbe7ef", "#9dbbd0", "#54768e"] : ["#cfe2fb", "#86b0e4", "#4f86cc"])); c.restore();
  }
  return { canvas: out, ex, scale, paper, ask: water.ask, typed: water.typed };
}

// PNGs from a canvas carry no resolution, so InDesign and Photoshop would read them as 72 dpi:
// write a pHYs chunk so a 300 dpi scale drawing is placed at its true size
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
async function withDpi(blob, dpi) {
  const src = new Uint8Array(await blob.arrayBuffer()), ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21), dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9); chunk.set([112, 72, 89, 115], 4);              // length 9, "pHYs"
  dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1;        // pixels per metre, unit = metre
  dv.setUint32(17, crc32(chunk.subarray(4, 17)));
  const at = 8 + 25;                                                 // after the signature and the IHDR chunk
  const out = new Uint8Array(src.length + 21); out.set(src.subarray(0, at)); out.set(chunk, at); out.set(src.subarray(at), at + 21);
  return new Blob([out], { type: "image/png" });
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
      <div class="sw-opts"><label title="Lay the drawing out at a true scale on a sheet, ready for InDesign or printing (saved at 300 dpi)">Scale <select class="sw-scale">
        <option value="0">Fit (no scale)</option>${SCALES.map(v => `<option value="${v}">1:${v}</option>`).join("")}</select></label>
        <select class="sw-paper" title="Sheet size (landscape)">${Object.keys(SHEETS).map(k => `<option>${k}</option>`).join("")}</select>
        <label title="Canopy, shrub, ground and soil layers along the cut"><input type="checkbox" class="sw-eco"> Ecology layers</label>
        <label title="A strip with each season's noon sun and daylight hours, with room for your notes"><input type="checkbox" class="sw-sea"> Seasons</label>
        <label class="sw-dep" hidden title="Nobody has mapped how deep this water is. Type how deep it gets and it is drawn as a simple bowl.">Deepest water <input type="number" min="0" max="11000" step="0.5" placeholder="?" style="width:62px;padding:3px 5px;border:1px solid #d5d2cc;border-radius:6px;font:inherit"> m</label></div>
      <div class="sw-body"><div class="sw-msg">Drawing the section…</div><img alt=""></div>`;
    document.body.appendChild(el);
    let pref = {}; try { pref = JSON.parse(localStorage.getItem(KEY + "-view") || "{}"); } catch {}
    w = { el, ex: 0, url: null, busy: 0, scale: 0, paper: pref.paper || "A3", eco: !!pref.eco, seasons: !!pref.seasons }; wins.set(id, w);
    el.querySelector(".sw-paper").value = w.paper; el.querySelector(".sw-eco").checked = w.eco; el.querySelector(".sw-sea").checked = w.seasons;
    const keep = () => { try { localStorage.setItem(KEY + "-view", JSON.stringify({ paper: w.paper, eco: w.eco, seasons: w.seasons })); } catch {} };
    el.querySelector(".sw-x").onclick = () => closeWindow(id);
    el.querySelector(".sw-ex").onchange = e => { w.ex = +e.target.value; refreshWindow(id); };
    el.querySelector(".sw-scale").onchange = e => { w.scale = +e.target.value; refreshWindow(id); };
    el.querySelector(".sw-paper").onchange = e => { w.paper = e.target.value; keep(); if (w.scale) refreshWindow(id); };
    el.querySelector(".sw-eco").onchange = e => { w.eco = e.target.checked; keep(); refreshWindow(id); };
    el.querySelector(".sw-sea").onchange = e => { w.seasons = e.target.checked; keep(); refreshWindow(id); };
    el.querySelector(".sw-dep input").onchange = e => { const v = +e.target.value; if (v > 0) { s.depth = Math.min(11000, v); s.depthAt = geom(s).ref; } else { delete s.depth; delete s.depthAt; } save(); refreshWindow(id); };
    el.querySelector(".sw-png").onclick = () => { if (!w.blob) return; const a = document.createElement("a"); a.href = URL.createObjectURL(w.blob);
      a.download = `section-${s.label}-${s.label}${w.scale ? `-1-${w.scale}-${w.paper}` : ""}-${new Date().toISOString().slice(0, 10)}.png`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); };
    el.querySelector(".sw-new").onclick = () => { if (!w.dataUrl) return; const nw = window.open("", "_blank");
      if (!nw) return; nw.document.write(`<!doctype html><title>Section ${s.label}–${s.label}</title><body style="margin:0;background:#e9e7e1"><img src="${w.dataUrl}" style="display:block;max-width:100%;margin:0 auto;box-shadow:0 2px 14px rgba(0,0,0,.2)">`); nw.document.close(); };
    el.addEventListener("pointerdown", () => { document.querySelectorAll(".secwin").forEach(x => x.style.zIndex = 4); el.style.zIndex = 5; });
    // drag by the title bar
    const hd = el.querySelector("header");
    hd.addEventListener("pointerdown", e => {
      if (e.target.closest("button,select,label,input")) return;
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
    if (w.scale) msg.textContent = `Laying out the section at 1:${w.scale} on ${w.paper}…`;
    const { canvas, ex, ask, typed } = await drawSection(s, w.ex, { scale: w.scale, paper: w.paper, eco: w.eco, seasons: w.seasons });
    if (n !== w.busy) return;
    w.el.querySelector(".sw-dep").hidden = !ask; if (ask) w.el.querySelector(".sw-dep input").value = typed || "";
    // the window shows a smaller copy; the PNG keeps the full size (300 dpi when drawn to scale)
    let view = canvas;
    if (canvas.width > 2000) { view = document.createElement("canvas"); view.width = 1800; view.height = Math.round(canvas.height * 1800 / canvas.width);
      const vg = view.getContext("2d"); vg.imageSmoothingQuality = "high"; vg.drawImage(canvas, 0, 0, view.width, view.height); }
    w.dataUrl = view.toDataURL("image/png");
    let blob = await new Promise(r => canvas.toBlob(r, "image/png"));
    if (w.scale) blob = await withDpi(blob, 300);
    w.blob = blob;
    img.src = w.dataUrl; msg.style.display = "none";
    const sel = w.el.querySelector(".sw-ex"); sel.options[0].textContent = `Auto (×${ex})`;
    w.el.querySelector(".sw-png").title = w.scale ? `Save at 1:${w.scale} on ${w.paper}, 300 dpi (${canvas.width} × ${canvas.height} px): place it in InDesign at 100%` : "Save the drawing as a PNG";
  } catch (err) { if (n === w.busy) { msg.textContent = "Couldn't draw this section: " + err.message; img.removeAttribute("src"); w.blob = null; } }
}

// start
whenReady(() => { addLayers(); redraw(); });
setLenBox(200); angIn.value = 90; arm(false); renderList();
window.sectionDisarm = () => { if (armed) arm(false); };
window.sectionCuts = { list: () => sections, openWindow, drawSection, refreshAll: () => [...wins.keys()].forEach(id => refreshWindow(id)) };
})();
