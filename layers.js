// ---------- My layers: trace the map on separate sheets, like layers in Illustrator ----------
// Each layer is its own sheet of tracing paper: name it, colour it, show/hide it, lock it, move it up or down.
// Draw shapes, lines, freehand, arrows and text on the selected layer. Hide the map to see only your layers,
// add a key to the saved PNG, or export everything to Illustrator as an SVG with one group per layer.
(() => {
const $ = id => document.getElementById(id);
const KEY = "terrain-explorer-layers";
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ready-made layers (as in the studio's site analysis)
const QUICK = [
  { name: "Site", color: "#e0362c", fill: true, fillOpacity: 0.5, width: 2, tool: "shape" },
  { name: "Coast / creek edge", color: "#1f6fb5", fill: false, width: 2.5, smooth: true, tool: "line" },
  { name: "Water", color: "#5fa8de", fill: true, fillOpacity: 0.55, width: 1, smooth: true, tool: "shape" },
  { name: "Lawn & parks", color: "#6fae4f", fill: true, fillOpacity: 0.45, width: 1, tool: "shape" },
  { name: "Buildings (figure ground)", color: "#1f2328", fill: true, fillOpacity: 1, width: 1, tool: "shape" },
  { name: "Major roads", color: "#3d3d3d", fill: false, width: 5, tool: "line" },
  { name: "Private roads", color: "#8a8a8a", fill: false, width: 3, tool: "line" },
  { name: "Walking trails", color: "#a0522d", fill: false, width: 2, dash: true, smooth: true, tool: "line" },
  { name: "Sun", color: "#f0a020", fill: false, width: 3, smooth: true, tool: "arrow" },
  { name: "Wind", color: "#3b8fd9", fill: false, width: 2.5, smooth: true, tool: "arrow" },
  { name: "Human activity", color: "#8e44ad", fill: false, width: 2.5, dash: true, smooth: true, tool: "arrow" },
  { name: "Notes", color: "#1f2328", fill: false, width: 2, tool: "text" },
];
const PALETTE = ["#e0362c", "#1f6fb5", "#6fae4f", "#f0a020", "#8e44ad", "#1f2328", "#a0522d", "#3b8fd9"];

// ---- state ----
let doc = { layers: [] };
try { const d = JSON.parse(localStorage.getItem(KEY) || "null"); if (d && Array.isArray(d.layers)) doc = d; } catch {}
let active = doc.layers[0]?.id || null, tool = null, pts = [], undo = [];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(doc)); } catch {} };
const L = id => doc.layers.find(l => l.id === id);
const uid = () => Math.random().toString(36).slice(2, 9);
function newLayer(p = {}) {
  const l = Object.assign({ id: "l" + uid(), name: "Layer " + (doc.layers.length + 1), color: PALETTE[doc.layers.length % PALETTE.length],
    fill: true, fillOpacity: 0.5, width: 2, opacity: 1, dash: false, smooth: false, visible: true, locked: false, features: [] }, p);
  delete l.tool;
  doc.layers.unshift(l); active = l.id; save(); sync(); renderPanel();
  if (p.tool) setTool(p.tool);
  return l;
}

// ---- geometry helpers ----
function smoothPts(c, closed) {          // Catmull-Rom through the clicked points, like Illustrator's curvature tool
  if (c.length < 3) return c;
  const P = closed ? [c[c.length - 1], ...c, c[0], c[1]] : [c[0], ...c, c[c.length - 1]], out = [];
  const segs = closed ? c.length : c.length - 1;
  for (let i = 1; i <= segs; i++) {
    const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
    for (let t = 0; t < 1; t += 1 / 10) {
      const t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(k => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(closed ? out[0] : c[c.length - 1]);
  return out;
}
const shapeRing = (f, l) => { const r = l.smooth && f.kind !== "free" ? smoothPts(f.c, true) : [...f.c, f.c[0]]; if (r[0] !== r[r.length - 1]) r.push(r[0]); return r; };
const linePts = (f, l) => l.smooth && f.kind !== "free" ? smoothPts(f.c, false) : f.c;
const bearing = (a, b) => { const y = Math.sin((b[0] - a[0]) * Math.PI / 180) * Math.cos(b[1] * Math.PI / 180),
  x = Math.cos(a[1] * Math.PI / 180) * Math.sin(b[1] * Math.PI / 180) - Math.sin(a[1] * Math.PI / 180) * Math.cos(b[1] * Math.PI / 180) * Math.cos((b[0] - a[0]) * Math.PI / 180);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360; };

function layerGeo(l) {
  const f = [];
  l.features.forEach((ft, i) => {
    const p = { fid: i, lid: l.id };
    if (ft.type === "shape") f.push({ type: "Feature", properties: { ...p, k: "shape" }, geometry: { type: "Polygon", coordinates: [shapeRing(ft, l)] } });
    else if (ft.type === "line") {
      const c = linePts(ft, l);
      f.push({ type: "Feature", properties: { ...p, k: "line" }, geometry: { type: "LineString", coordinates: c } });
      if (ft.arrow && c.length > 1) f.push({ type: "Feature", properties: { ...p, k: "head", rot: bearing(c[c.length - 2], c[c.length - 1]) }, geometry: { type: "Point", coordinates: c[c.length - 1] } });
    } else if (ft.type === "text") f.push({ type: "Feature", properties: { ...p, k: "text", t: ft.text }, geometry: { type: "Point", coordinates: ft.c[0] } });
  });
  return { type: "FeatureCollection", features: f };
}

// ---- map layers ----
const ids = l => ["fill", "line", "head", "text"].map(s => `dl-${l.id}-${s}`);
const below = () => map.getLayer("sec-line-halo") ? "sec-line-halo" : undefined;
function arrowIcon() {
  if (map.hasImage("dl-head")) return;
  const S = 48, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
  g.fillStyle = "#000"; g.beginPath(); g.moveTo(S / 2, 4); g.lineTo(S - 8, S - 8); g.lineTo(S / 2, S - 16); g.lineTo(8, S - 8); g.closePath(); g.fill();
  map.addImage("dl-head", g.getImageData(0, 0, S, S), { sdf: true, pixelRatio: 2 });
}
function paint(l) {
  const o = l.opacity, [fi, li, hi, ti] = ids(l), vis = l.visible ? "visible" : "none";
  map.setPaintProperty(fi, "fill-color", l.color); map.setPaintProperty(fi, "fill-opacity", l.fill ? l.fillOpacity * o : 0);
  map.setPaintProperty(li, "line-color", l.color); map.setPaintProperty(li, "line-width", l.width); map.setPaintProperty(li, "line-opacity", o);
  map.setPaintProperty(li, "line-dasharray", l.dash ? [2.2, 1.6] : [1, 0]);
  map.setPaintProperty(hi, "icon-color", l.color); map.setPaintProperty(hi, "icon-opacity", o); map.setLayoutProperty(hi, "icon-size", 0.45 + l.width * 0.12);
  map.setPaintProperty(ti, "text-color", l.color); map.setPaintProperty(ti, "text-opacity", o);
  ids(l).forEach(id => map.setLayoutProperty(id, "visibility", vis));
}
function sync() {
  whenReady(() => {
    arrowIcon();
    // remove map layers of deleted sheets
    map.getStyle().layers.filter(x => x.id.startsWith("dl-l")).forEach(x => { if (!L(x.id.split("-")[1])) map.removeLayer(x.id); });
    Object.keys(map.getStyle().sources).filter(s => s.startsWith("dl-l") && !L(s.slice(3))).forEach(s => map.removeSource(s));
    // bottom of the list first, so the top of the list draws on top (as in Illustrator)
    [...doc.layers].reverse().forEach(l => {
      const src = "dl-" + l.id, [fi, li, hi, ti] = ids(l);
      if (!map.getSource(src)) {
        map.addSource(src, { type: "geojson", data: layerGeo(l) });
        map.addLayer({ id: fi, type: "fill", source: src, filter: ["==", ["get", "k"], "shape"], paint: {} }, below());
        map.addLayer({ id: li, type: "line", source: src, filter: ["in", ["get", "k"], ["literal", ["shape", "line"]]], layout: { "line-cap": "round", "line-join": "round" }, paint: {} }, below());
        map.addLayer({ id: hi, type: "symbol", source: src, filter: ["==", ["get", "k"], "head"],
          layout: { "icon-image": "dl-head", "icon-rotate": ["get", "rot"], "icon-rotation-alignment": "map", "icon-allow-overlap": true, "icon-ignore-placement": true }, paint: {} }, below());
        map.addLayer({ id: ti, type: "symbol", source: src, filter: ["==", ["get", "k"], "text"],
          layout: { "text-field": ["get", "t"], "text-font": ["Noto Sans Bold"], "text-size": 14, "text-allow-overlap": true, "text-max-width": 14 },
          paint: { "text-halo-color": "rgba(255,255,255,.95)", "text-halo-width": 1.6 } }, below());
      } else map.getSource(src).setData(layerGeo(l));
      ids(l).forEach(id => map.moveLayer(id, below()));
      paint(l);
    });
    temp();
  });
}
function temp(cursor) {
  whenReady(() => {
    if (!map.getSource("dl-temp")) {
      map.addSource("dl-temp", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "dl-temp-line", type: "line", source: "dl-temp", paint: { "line-color": "#f2b705", "line-width": 2, "line-dasharray": [2, 1.5] } });
      map.addLayer({ id: "dl-temp-pt", type: "circle", source: "dl-temp", filter: ["==", ["geometry-type"], "Point"],
        paint: { "circle-radius": 3.5, "circle-color": "#fff", "circle-stroke-color": "#f2b705", "circle-stroke-width": 2 } });
    }
    const c = cursor ? [...pts, cursor] : pts, f = [];
    if (c.length > 1) f.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: tool === "shape" && c.length > 2 ? [...c, c[0]] : c } });
    pts.forEach(p => f.push({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: p } }));
    map.getSource("dl-temp").setData({ type: "FeatureCollection", features: f });
  });
}

// ---- tools ----
const TOOLS = {
  shape: "Click round the area, double-click (or Enter) to close it.",
  line: "Click along the line, double-click (or Enter) to finish.",
  free: "Hold the mouse (or pen) down and draw.",
  arrow: "Click along the path, double-click (or Enter) to finish with an arrowhead.",
  text: "Click where the label goes, then type it.",
  erase: "Click a drawing on the selected layer to delete it.",
  edit: "Click a drawing on the selected layer, then drag its corners to fit the site. Drag a small dot to add a corner, double-click a corner to remove it, drag ✥ to move it all.",
};
function hint(t) { $("lyHint").textContent = t; }
function setTool(t) {
  if (t && window.sectionDisarm) window.sectionDisarm();
  if (t && window.swotDisarm) window.swotDisarm();
  tool = tool === t ? null : t; pts = []; temp(); editOff();
  document.querySelectorAll("#lyTools button").forEach(b => b.classList.toggle("on", b.dataset.t === tool));
  map.getCanvasContainer().classList.toggle("arming", !!tool);
  if (tool) map.doubleClickZoom.disable(); else map.doubleClickZoom.enable();
  toolHint();
}
function toolHint() {
  const l = L(active);
  hint(!tool ? "Pick a layer, then a tool. The map moves as normal when no tool is on." : !l ? "Add a layer first (＋ New layer or a quick layer)." : l.locked ? `“${l.name}” is locked: unlock it 🔓 to draw on it.` : `${TOOLS[tool]} Drawing on “${l.name}”. Esc to stop.`);
}
window.drawDisarm = () => { if (tool) setTool(tool); };
window.drawIsArmed = () => !!tool;
function target() { const l = L(active); if (!l) { hint("Add a layer first (＋ New layer or a quick layer)."); return null; } if (l.locked) { hint(`“${l.name}” is locked: unlock it 🔓 to draw on it.`); return null; } if (!l.visible) { l.visible = true; sync(); renderPanel(); } return l; }
function addFeature(ft) {
  const l = target(); if (!l) return;
  l.features.push(ft); undo.push(l.id); save(); sync(); renderPanel();
}
function finish() {
  if (tool === "shape" && pts.length >= 3) addFeature({ type: "shape", c: pts });
  else if ((tool === "line" || tool === "arrow") && pts.length >= 2) addFeature({ type: "line", c: pts, arrow: tool === "arrow" });
  pts = []; temp();
}
const ll = e => [+e.lngLat.lng.toFixed(7), +e.lngLat.lat.toFixed(7)];
map.on("click", e => {
  if (!tool || e.originalEvent.target.closest?.(".maplibregl-popup,.sec-grip")) return;
  if (tool === "text") { if (!target()) return; const t = prompt("Label text:"); if (t && t.trim()) addFeature({ type: "text", c: [ll(e)], text: t.trim() }); return; }
  if (tool === "edit") {
    if (e.originalEvent.target.closest?.(".ly-h")) return;
    const l = target(); if (!l) return;
    const p = e.point, hit = map.queryRenderedFeatures([[p.x - 6, p.y - 6], [p.x + 6, p.y + 6]], { layers: ids(l).filter(id => map.getLayer(id)) });
    if (hit.length) editOn(l, hit[0].properties.fid); else { editOff(); hint(`Click a drawing of “${l.name}” to tweak it. Only the selected layer can be edited.`); }
    return;
  }
  if (tool === "erase") {
    const l = target(); if (!l) return;
    const p = e.point, hit = map.queryRenderedFeatures([[p.x - 6, p.y - 6], [p.x + 6, p.y + 6]], { layers: ids(l).filter(id => map.getLayer(id)) });
    if (hit.length) { editOff(); l.features.splice(hit[0].properties.fid, 1); save(); sync(); renderPanel(); }
    else hint(`Nothing of “${l.name}” there. Only the selected layer can be erased.`);
    return;
  }
  if (tool === "shape" || tool === "line" || tool === "arrow") {
    if (!pts.length && !target()) return;
    const q = ll(e), last = pts[pts.length - 1];
    if (last && Math.abs(last[0] - q[0]) < 1e-9 && Math.abs(last[1] - q[1]) < 1e-9) return;
    pts.push(q); temp();
  }
});
map.on("dblclick", e => { if (!tool) return; e.preventDefault(); finish(); });   // its clicks already placed the last point (repeats are skipped)
map.on("mousemove", e => { if (pts.length && tool !== "free") temp(ll(e)); });
// freehand: draw while the button is held
let drawing = false;
map.on("mousedown", e => {
  if (tool !== "free" || e.originalEvent.button !== 0) return;
  if (!target()) return;
  e.preventDefault(); map.dragPan.disable(); drawing = true; pts = [ll(e)]; temp();
});
map.on("mousemove", e => {
  if (!drawing) return;
  const last = map.project(pts[pts.length - 1]);
  if (Math.hypot(last.x - e.point.x, last.y - e.point.y) >= 3) { pts.push(ll(e)); temp(); }
});
const endFree = () => {
  if (!drawing) return; drawing = false; map.dragPan.enable();
  if (pts.length >= 2) {
    const a = map.project(pts[0]), b = map.project(pts[pts.length - 1]);
    const L0 = L(active), closed = L0 && L0.fill && pts.length > 4 && Math.hypot(a.x - b.x, a.y - b.y) < 24;
    addFeature(closed ? { type: "shape", kind: "free", c: pts } : { type: "line", kind: "free", c: pts });
  }
  pts = []; temp();
};
map.on("mouseup", endFree); document.addEventListener("mouseup", endFree);
document.addEventListener("keydown", e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
  if (typing) return;
  if (e.key === "Escape" && editing) { editOff(); toolHint(); }
  else if (e.key === "Escape" && tool) { pts.length ? (pts = [], temp()) : setTool(tool); }
  else if (e.key === "Enter" && pts.length) finish();
  else if (e.key === "Backspace" && pts.length) { e.preventDefault(); pts.pop(); temp(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !pts.length && undo.length) {
    e.preventDefault(); editOff(); const l = L(undo.pop()); if (l && l.features.length) { l.features.pop(); save(); sync(); renderPanel(); }
  }
});

// ---- edit points: drag corners, add corners from the midpoints, double-click to remove, move the whole drawing ----
let handles = [], editing = null;
function editOff() { handles.forEach(h => h.remove()); handles = []; editing = null; }
function handle(cls, ll, title) {
  const el = document.createElement("div"); el.className = "ly-h " + cls; el.title = title;
  const m = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(ll).addTo(map); handles.push(m); return m;
}
function editOn(l, fid) {
  editOff(); const f = l.features[fid]; if (!f) return;
  editing = { l, fid };
  const redraw = () => whenReady(() => map.getSource("dl-" + l.id).setData(layerGeo(l)));
  const done = () => { save(); renderPanel(); editOn(l, fid); };
  const closed = f.type === "shape", c = f.c;
  if (f.kind !== "free") {
    c.forEach((p, i) => {
      const m = handle("pt", p, "Drag to move this corner · double-click to remove it");
      m.on("drag", () => { const q = m.getLngLat(); c[i] = [+q.lng.toFixed(7), +q.lat.toFixed(7)]; redraw(); });
      m.on("dragend", done);
      m.getElement().addEventListener("dblclick", ev => { ev.stopPropagation();
        if (c.length > (closed ? 3 : 2) && f.type !== "text") { c.splice(i, 1); redraw(); done(); } else hint("That's the fewest corners it can have."); });
    });
    if (f.type !== "text") {
      const n = closed ? c.length : c.length - 1;
      for (let i = 0; i < n; i++) {
        const a = c[i], b = c[(i + 1) % c.length], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const m = handle("mid", mid, "Drag to add a corner here");
        let added = false;
        m.on("dragstart", () => { c.splice(i + 1, 0, mid); added = true; });
        m.on("drag", () => { if (!added) return; const q = m.getLngLat(); c[i + 1] = [+q.lng.toFixed(7), +q.lat.toFixed(7)]; redraw(); });
        m.on("dragend", done);
      }
    }
  }
  if (f.type !== "text" || f.kind === "free") {
    const cx = c.reduce((s, p) => s + p[0], 0) / c.length, cy = c.reduce((s, p) => s + p[1], 0) / c.length;
    const m = handle("mv", [cx, cy], "Drag to move the whole drawing"); m.getElement().textContent = "✥";
    let start = null, orig = null;
    m.on("dragstart", () => { start = m.getLngLat(); orig = c.map(p => [...p]); });
    m.on("drag", () => { const q = m.getLngLat(), dx = q.lng - start.lng, dy = q.lat - start.lat;
      orig.forEach((p, i) => { c[i] = [+(p[0] + dx).toFixed(7), +(p[1] + dy).toFixed(7)]; }); redraw(); });
    m.on("dragend", done);
  }
  hint(f.kind === "free" ? "Freehand drawings can be moved with ✥ (redraw it to reshape). Esc to stop." : TOOLS.edit);
}

// ---- the Layers panel ----
const panel = $("layersPanel");
function renderPanel() {
  const list = $("lyList");
  if (!doc.layers.length) { list.innerHTML = `<div class="ly-empty">No layers yet. Add a quick layer below, or ＋ New layer.</div>`; return; }
  list.innerHTML = doc.layers.map((l, i) => `
    <div class="ly-row${l.id === active ? " act" : ""}${l.visible ? "" : " off"}" data-id="${l.id}">
      <button class="ly-eye" data-a="eye" title="${l.visible ? "Hide" : "Show"} this layer">${l.visible ? "👁" : "◌"}</button>
      <button class="ly-lock" data-a="lock" title="${l.locked ? "Unlock" : "Lock"} this layer">${l.locked ? "🔒" : "🔓"}</button>
      <label class="ly-col" title="Colour" style="background:${l.color}"><input type="color" data-a="color" value="${l.color}"></label>
      <input class="ly-name" data-a="name" value="${esc(l.name)}" title="Click to rename">
      <span class="ly-n" title="Drawings on this layer">${l.features.length}</span>
      <button data-a="up" title="Move up" ${i === 0 ? "disabled" : ""}>▲</button><button data-a="down" title="Move down" ${i === doc.layers.length - 1 ? "disabled" : ""}>▼</button>
      <button data-a="del" title="Delete this layer">×</button>
    </div>
    ${l.id === active ? `<div class="ly-style" data-id="${l.id}">
      <label><input type="checkbox" data-a="fill" ${l.fill ? "checked" : ""}> Fill</label>
      <label class="ly-sl" title="Fill strength">fill <input type="range" data-a="fillOpacity" min="0.05" max="1" step="0.05" value="${l.fillOpacity}"></label>
      <label class="ly-sl" title="Line thickness">line <input type="range" data-a="width" min="0.5" max="12" step="0.5" value="${l.width}"></label>
      <label class="ly-sl" title="See-through">opacity <input type="range" data-a="opacity" min="0.1" max="1" step="0.05" value="${l.opacity}"></label>
      <label><input type="checkbox" data-a="dash" ${l.dash ? "checked" : ""}> Dashed</label>
      <label title="Turn clicked points into smooth curves (like the Curvature tool)"><input type="checkbox" data-a="smooth" ${l.smooth ? "checked" : ""}> Smooth curves</label>
    </div>` : ""}`).join("");
}
$("lyList").addEventListener("click", e => {
  const row = e.target.closest(".ly-row"); if (!row) return;
  const l = L(row.dataset.id), a = e.target.dataset.a;
  if (a === "eye") { l.visible = !l.visible; }
  else if (a === "lock") { l.locked = !l.locked; }
  else if (a === "up" || a === "down") { const i = doc.layers.indexOf(l), j = a === "up" ? i - 1 : i + 1; doc.layers.splice(i, 1); doc.layers.splice(j, 0, l); }
  else if (a === "del") {
    if (l.features.length && !confirm(`Delete the layer “${l.name}” and its ${l.features.length} drawing${l.features.length > 1 ? "s" : ""}?`)) return;
    doc.layers = doc.layers.filter(x => x !== l); if (active === l.id) active = doc.layers[0]?.id || null;
  }
  else if (a === "color" || a === "name") { active = l.id; return; }
  else { active = l.id; }
  editOff(); save(); sync(); renderPanel(); toolHint();
});
$("lyList").addEventListener("input", e => {
  const el = e.target, id = el.closest("[data-id]")?.dataset.id, l = L(id), a = el.dataset.a; if (!l) return;
  if (a === "color") { l.color = el.value; el.parentElement.style.background = el.value; }
  else if (a === "name") { l.name = el.value; save(); return; }
  else if (a === "fill" || a === "dash" || a === "smooth") l[a] = el.checked;
  else if (a in l) l[a] = +el.value;
  save(); whenReady(() => { if (a === "smooth") map.getSource("dl-" + l.id).setData(layerGeo(l)); paint(l); });
});
$("lyList").addEventListener("change", e => { if (e.target.dataset.a === "name") { if (!e.target.value.trim()) e.target.value = L(e.target.closest("[data-id]").dataset.id).name = "Layer"; save(); } });
document.querySelectorAll("#lyTools button").forEach(b => b.addEventListener("click", () => setTool(b.dataset.t)));
$("lyNew").onclick = () => newLayer();
$("lyQuick").innerHTML = `<option value="">＋ Quick layer…</option>` + QUICK.map((q, i) => `<option value="${i}">${q.name}</option>`).join("");
$("lyQuick").onchange = e => { const q = QUICK[+e.target.value]; e.target.value = ""; if (q) newLayer({ ...q }); };
$("layersBtn").onclick = () => { panel.hidden = !panel.hidden; if (panel.hidden && tool) setTool(tool); };
$("lyClose").onclick = () => { panel.hidden = true; if (tool) setTool(tool); };

// ---- hide the map: only your own layers (and section cuts) on plain paper, like turning off the base layer ----
let hidden = null;
$("lyHideMap").addEventListener("change", e => whenReady(() => {
  const own = id => id.startsWith("dl-") || id.startsWith("sec-") || id === "paper";
  if (e.target.checked) {
    hidden = {};
    map.getStyle().layers.forEach(x => { if (!own(x.id)) { hidden[x.id] = map.getLayoutProperty(x.id, "visibility") || "visible"; map.setLayoutProperty(x.id, "visibility", "none"); } });
    map.setPaintProperty("paper", "background-color", "#fbfaf6");
  } else if (hidden) {
    for (const [id, v] of Object.entries(hidden)) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", v);
    hidden = null; map.setPaintProperty("paper", "background-color", "#f7f6f2");
  }
}));

// ---- key on the saved PNG ----
window.layersCompose = (canvas, H, u) => {
  if (!$("lyKey").checked) return canvas;
  const rows = doc.layers.filter(l => l.visible && l.features.length);
  if (!rows.length) return canvas;
  const g = canvas.getContext("2d"), font = (w, px) => `${w} ${px * u}px "Segoe UI", Arial, sans-serif`;
  g.font = font(400, 12);
  const w = Math.max(...rows.map(l => g.measureText(l.name).width)) + 54 * u, h = (30 + rows.length * 20) * u, x = 14 * u, y = H - h - 14 * u;
  g.fillStyle = "rgba(255,255,255,.93)"; g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = u;
  g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, 8 * u) : g.rect(x, y, w, h); g.fill(); g.stroke();
  g.fillStyle = "#1f2328"; g.font = font(700, 12.5); g.fillText("KEY", x + 12 * u, y + 20 * u);
  rows.forEach((l, i) => {
    const ry = y + (34 + i * 20) * u, sx = x + 12 * u, types = new Set(l.features.map(f => f.type));
    g.globalAlpha = l.opacity;
    if (types.has("shape") && l.fill) { g.fillStyle = l.color; g.globalAlpha = l.fillOpacity * l.opacity; g.fillRect(sx, ry - 6 * u, 26 * u, 12 * u); g.globalAlpha = l.opacity; }
    if (!(types.has("shape") && l.fill) || l.width >= 1) {
      g.strokeStyle = l.color; g.lineWidth = Math.min(l.width, 6) * u; g.setLineDash(l.dash ? [5 * u, 4 * u] : []);
      if (types.has("shape") && l.fill) g.strokeRect(sx, ry - 6 * u, 26 * u, 12 * u);
      else if (types.has("text") && types.size === 1) { g.fillStyle = l.color; g.font = font(700, 12); g.fillText("Aa", sx + 2 * u, ry + 4 * u); }
      else { g.beginPath(); g.moveTo(sx, ry); g.lineTo(sx + 26 * u, ry); g.stroke();
        if (l.features.some(f => f.arrow)) { g.fillStyle = l.color; g.beginPath(); g.moveTo(sx + 30 * u, ry); g.lineTo(sx + 22 * u, ry - 5 * u); g.lineTo(sx + 22 * u, ry + 5 * u); g.fill(); } }
      g.setLineDash([]);
    }
    g.globalAlpha = 1; g.fillStyle = "#1f2328"; g.font = font(400, 12); g.fillText(l.name, sx + 38 * u, ry + 4 * u);
  });
  return canvas;
};

// ---- export to Illustrator: SVG with the map as a locked-style base group and one named group per layer ----
const svgId = s => s.replace(/[^A-Za-z0-9_\-]+/g, "_").replace(/^([^A-Za-z_])/, "_$1") || "Layer";
$("lySvg").onclick = () => whenReady(async () => {
  const btn = $("lySvg"), msg = $("lyMsg"); btn.disabled = true; msg.textContent = "Making the SVG…";
  try {
    const cv = map.getCanvas(), W = cv.clientWidth, H = cv.clientHeight;
    // base map without your drawings (they come as their own groups)
    const mine = map.getStyle().layers.filter(x => x.id.startsWith("dl-l") || x.id.startsWith("dl-temp")), was = mine.map(x => map.getLayoutProperty(x.id, "visibility") || "visible");
    mine.forEach(x => map.setLayoutProperty(x.id, "visibility", "none"));
    if (hidden) for (const [id, v] of Object.entries(hidden)) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", v);   // the base always goes in
    await new Promise(r => { map.once("idle", r); map.triggerRepaint(); setTimeout(r, 8000); });
    const base = cv.toDataURL("image/png");
    mine.forEach((x, i) => map.setLayoutProperty(x.id, "visibility", was[i]));
    if (hidden) for (const id of Object.keys(hidden)) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "none");
    const P = c => { const p = map.project(c); return [+p.x.toFixed(2), +p.y.toFixed(2)]; };
    const path = (c, close) => c.map((q, i) => (i ? "L" : "M") + P(q).join(",")).join("") + (close ? "Z" : "");
    const out = [`<?xml version="1.0" encoding="UTF-8"?>`,
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`,
      `<g id="Base_map"><image width="${W}" height="${H}" xlink:href="${base}" href="${base}"/></g>`];
    [...doc.layers].reverse().forEach(l => {
      const st = `stroke="${l.color}" stroke-width="${l.width}" stroke-linecap="round" stroke-linejoin="round"${l.dash ? ` stroke-dasharray="${l.width * 2.2} ${l.width * 1.6}"` : ""}`;
      const parts = l.features.map(f => {
        if (f.type === "shape") return `<path d="${path(shapeRing(f, l).slice(0, -1), true)}" fill="${l.fill ? l.color : "none"}" fill-opacity="${l.fill ? l.fillOpacity : 0}" ${st}/>`;
        if (f.type === "line") {
          const c = linePts(f, l); let s = `<path d="${path(c)}" fill="none" ${st}/>`;
          if (f.arrow && c.length > 1) {
            const [a, b] = [P(c[c.length - 2]), P(c[c.length - 1])], ang = Math.atan2(b[1] - a[1], b[0] - a[0]), k = 6 + l.width * 2;
            const q = t => [b[0] + Math.cos(ang + t) * k, b[1] + Math.sin(ang + t) * k].map(v => v.toFixed(2)).join(",");
            s += `<path d="M${b.join(",")}L${q(Math.PI * 0.85)}L${q(-Math.PI * 0.85)}Z" fill="${l.color}"/>`;
          }
          return s;
        }
        const [x, y] = P(f.c[0]);
        return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" font-family="Segoe UI, Arial, sans-serif" font-weight="700" font-size="14" fill="${l.color}">${esc(f.text)}</text>`;
      });
      out.push(`<g id="${svgId(l.name)}" opacity="${l.opacity}"${l.visible ? "" : ` display="none"`}>${parts.join("")}</g>`);
    });
    // scale bar and north arrow on their own group
    const c = map.getCenter(), mpp = 40075016.686 * Math.cos(c.lat * Math.PI / 180) / (512 * 2 ** map.getZoom());
    const nice = [1, 2, 5].flatMap(m => [1, 10, 100, 1000, 10000, 100000].map(e => m * e)).sort((a, b) => a - b);
    const m = nice.filter(v => v / mpp <= 160).pop() || 1, bw = m / mpp, sx = W - bw - 70, sy = H - 34;
    out.push(`<g id="Scale_bar_and_north"><rect x="${sx}" y="${sy}" width="${(bw / 2).toFixed(2)}" height="6" fill="#1f2328"/><rect x="${sx}" y="${sy}" width="${bw.toFixed(2)}" height="6" fill="none" stroke="#1f2328"/>` +
      `<text x="${sx}" y="${sy + 20}" font-family="Segoe UI, Arial" font-size="11" text-anchor="middle">0</text><text x="${(sx + bw).toFixed(2)}" y="${sy + 20}" font-family="Segoe UI, Arial" font-size="11" text-anchor="middle">${m >= 1000 ? m / 1000 + " km" : m + " m"}</text>` +
      `<g transform="translate(${W - 30},${H - 44}) rotate(${-map.getBearing()})"><path d="M0,-18L7,9L0,4Z" fill="#1f2328"/><path d="M0,-18L-7,9L0,4Z" fill="#fff" stroke="#1f2328"/><text y="-22" font-family="Segoe UI, Arial" font-size="11" font-weight="700" text-anchor="middle">N</text></g></g>`);
    out.push(`</svg>`);
    const blob = new Blob([out.join("\n")], { type: "image/svg+xml" });
    const place = (typeof lastPlace === "string" && lastPlace.split(",")[0]) || "site";
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `${place.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "site"}-layers-${new Date().toISOString().slice(0, 10)}.svg`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    msg.textContent = `Saved ${a.download} to your Downloads. Open it in Illustrator: the map and each layer come in as their own named group.`;
    if (map.getPitch() > 5) msg.textContent += " (Tip: flat 2D views trace best.)";
  } catch (err) { msg.textContent = "Couldn't make the SVG: " + err.message; }
  finally { btn.disabled = false; }
});

// ---- save / open the layers as a file (to keep, or to share with classmates) ----
$("lySave").onclick = () => {
  const blob = new Blob([JSON.stringify({ app: "Terrain Explorer layers", version: 1, view: { center: map.getCenter().toArray(), zoom: map.getZoom(), bearing: map.getBearing() }, ...doc }, null, 1)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `layers-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  $("lyMsg").textContent = `Saved ${a.download} to your Downloads.`;
};
$("lyOpen").onclick = () => $("lyFile").click();
$("lyFile").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    const d = JSON.parse(await f.text()); if (!Array.isArray(d.layers)) throw new Error("this isn't a layers file");
    if (doc.layers.length && !confirm(`Replace your ${doc.layers.length} layer${doc.layers.length > 1 ? "s" : ""} with the ${d.layers.length} in “${f.name}”?`)) return;
    doc = { layers: d.layers }; active = doc.layers[0]?.id || null; save(); sync(); renderPanel();
    if (d.view) map.jumpTo({ center: d.view.center, zoom: d.view.zoom, bearing: d.view.bearing || 0 });
    $("lyMsg").textContent = `Opened ${f.name}.`;
  } catch (err) { $("lyMsg").textContent = "Couldn't open it: " + err.message; }
};

// start
renderPanel(); setTool(null); sync();
})();
