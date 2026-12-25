// ---------- Save the map on paper, to scale ----------
// Choose a paper (A4–A0, landscape or portrait) and a scale (1:100 to 1:25 000, or fit what you see).
// A dashed frame on the map shows what fits. The sheet is drawn by a hidden copy of the map at the exact
// scale, at 300 dpi (less for A1/A0 so the computer can draw it), with a title strip along the bottom.
(() => {
const $ = id => document.getElementById(id);
const PAPERS = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841] };
const SCALES = [100, 200, 250, 500, 1000, 1250, 2000, 2500, 5000, 10000, 25000];
const BAND_MM = 20, MAX_PX = 8000;
const sizeSel = $("saveScale"), box = $("paperOpts"), frame = $("printFrame");

$("paperScale").innerHTML = `<option value="0">Fit what I see</option>` + SCALES.map(s => `<option value="${s}">1:${s.toLocaleString("en-AU")}</option>`).join("");
try { const p = JSON.parse(localStorage.getItem("terrain-explorer-paper") || "{}");
  if (PAPERS[p.paper]) $("paperSize").value = p.paper; if (p.orient) $("paperOrient").value = p.orient; if (p.scale != null) $("paperScale").value = String(p.scale); } catch {}

const mppAt = (lat, z) => 40075016.686 * Math.cos(lat * Math.PI / 180) / (512 * 2 ** z);   // metres per screen px
function sheet() {
  let [w, h] = PAPERS[$("paperSize").value];
  if ($("paperOrient").value === "portrait") [w, h] = [h, w];
  const dpi = Math.min(300, Math.floor(MAX_PX / (Math.max(w, h) / 25.4)));
  return { paper: $("paperSize").value, w, h, mapH: h - BAND_MM, dpi };
}
// metres on the ground across the map part of the sheet
function groundSize(sh, scale) { return [sh.w / 1000 * scale, sh.mapH / 1000 * scale]; }
function fitScale(sh) {          // the scale at which the current view fills the map part of the sheet
  const cv = map.getCanvas(), mpp = mppAt(map.getCenter().lat, map.getZoom());
  return Math.max(cv.clientWidth * mpp / (sh.w / 1000), cv.clientHeight * mpp / (sh.mapH / 1000));
}
const chosenScale = sh => +$("paperScale").value || fitScale(sh);

// ---- the dashed frame showing what goes on the sheet ----
function updateFrame() {
  const on = sizeSel.value === "paper";
  box.hidden = !on;
  if (!on) { frame.hidden = true; $("saveMsg").textContent = "Saves exactly what you see, with scale bar, north arrow & credits."; return; }
  const sh = sheet(), sc = chosenScale(sh), [gw, gh] = groundSize(sh, sc), mpp = mppAt(map.getCenter().lat, map.getZoom());
  const w = gw / mpp, h = gh / mpp, cv = map.getCanvas();
  frame.hidden = map.getPitch() > 5;
  Object.assign(frame.style, { width: w + "px", height: h + "px", left: (cv.clientWidth - w) / 2 + "px", top: (cv.clientHeight - h) / 2 + "px" });
  frame.dataset.label = `${sh.paper} ${$("paperOrient").value} · 1:${Math.round(sc).toLocaleString("en-AU")}${+$("paperScale").value ? "" : " (fits the view)"}`;
  const big = w > cv.clientWidth * 1.02 || h > cv.clientHeight * 1.02;
  $("saveMsg").textContent = map.getPitch() > 5 ? "Flatten the view (right-drag down) to save to scale." :
    `${sh.paper} ${$("paperOrient").value} at 1:${Math.round(sc).toLocaleString("en-AU")}: ${gw >= 1000 ? (gw / 1000).toFixed(2) + " km" : Math.round(gw) + " m"} × ${gh >= 1000 ? (gh / 1000).toFixed(2) + " km" : Math.round(gh) + " m"} of ground, ${sh.dpi} dpi.${big ? " The frame is bigger than the screen: zoom out to see it all." : " Move the map to place the frame."}`;
  try { localStorage.setItem("terrain-explorer-paper", JSON.stringify({ paper: sh.paper, orient: $("paperOrient").value, scale: +$("paperScale").value })); } catch {}
}
["saveScale", "paperSize", "paperOrient", "paperScale"].forEach(id => $(id).addEventListener("change", updateFrame));
map.on("move", () => { if (sizeSel.value === "paper") updateFrame(); });
window.addEventListener("resize", updateFrame);

// ---- PNG with its print size (pHYs) ----
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
async function withDpi(blob, dpi) {
  const src = new Uint8Array(await blob.arrayBuffer()), ppm = Math.round(dpi / 0.0254), chunk = new Uint8Array(21), dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9); chunk.set([112, 72, 89, 115], 4); dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1; dv.setUint32(17, crc32(chunk.subarray(4, 17)));
  const at = 33, out = new Uint8Array(src.length + 21); out.set(src.subarray(0, at)); out.set(chunk, at); out.set(src.subarray(at), at + 21);
  return new Blob([out], { type: "image/png" });
}

// ---- draw the sheet ----
async function render() {
  const sh = sheet(), scale = chosenScale(sh), PR = sh.dpi / 96;              // PR: sheet px per "screen" px, so lettering prints at screen size
  const pxW = Math.round(sh.w / 25.4 * sh.dpi), pxH = Math.round(sh.h / 25.4 * sh.dpi), mapPxH = Math.round(sh.mapH / 25.4 * sh.dpi);
  const cssW = pxW / PR, cssH = mapPxH / PR, c = map.getCenter();
  const mpp = scale * 0.0254 / 96, zoom = Math.log2(40075016.686 * Math.cos(c.lat * Math.PI / 180) / (512 * mpp));
  if (zoom > 24) throw new Error("that scale is too close for the map: pick a smaller scale such as 1:200");
  const el = document.createElement("div");
  el.style.cssText = `position:fixed;left:-40000px;top:0;width:${cssW}px;height:${cssH}px;pointer-events:none`;
  document.body.appendChild(el);
  const st = map.getStyle(); delete st.terrain;
  st.layers = st.layers.filter(l => !l.id.startsWith("dl-temp"));
  const hm = new maplibregl.Map({ container: el, style: st, interactive: false, attributionControl: false, pixelRatio: PR, maxZoom: 24, fadeDuration: 0,
    center: c, zoom, bearing: map.getBearing(), pitch: 0, canvasContextAttributes: { preserveDrawingBuffer: true }, preserveDrawingBuffer: true });
  hm.on("styleimagemissing", e => { const im = map.getImage(e.id); if (im && !hm.hasImage(e.id)) hm.addImage(e.id, { width: im.data.width, height: im.data.height, data: im.data.data }, { pixelRatio: im.pixelRatio, sdf: im.sdf }); });
  try {
    await new Promise(r => { let done = false; const fin = () => { if (!done) { done = true; r(); } }; hm.once("idle", fin); setTimeout(fin, 60000); });
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const mc = hm.getCanvas(), out = document.createElement("canvas"); out.width = pxW; out.height = pxH;
    const g = out.getContext("2d"), u = PR, hand = window.pencilStyle && window.pencilStyle.on();
    g.drawImage(mc, 0, 0, pxW, mapPxH);
    if (hand) window.pencilStyle.pencilize(g, 0, 0, pxW, mapPxH, u);
    // pins and keys: let them place themselves on this sheet's map
    const proj = map.project;
    map.project = ll => hm.project(ll);
    let img = out;
    try {
      if (window.swotCompose && $("swotOnImage").checked) window.swotCompose(img, mapPxH, u, { pinsOnly: true });
      if (window.analysisCompose) img = window.analysisCompose(img, mapPxH, u) || img;
      if (window.layersCompose) img = window.layersCompose(img, mapPxH, u) || img;
    } finally { map.project = proj; }
    // title strip
    const paper = hand ? window.pencilStyle.PAPER : "#fff", ink = "#1f2328", mm = sh.dpi / 25.4;
    g.fillStyle = paper; g.fillRect(0, mapPxH, pxW, pxH - mapPxH);
    g.fillStyle = ink; g.fillRect(0, mapPxH, pxW, Math.max(2, 0.35 * mm));
    const font = (wt, pt) => `${wt} ${pt / 72 * sh.dpi}px "Segoe UI", Arial, sans-serif`;   // sizes in points, so they print the same on any paper
    const L = 8 * mm, base = mapPxH;
    g.textBaseline = "alphabetic"; g.textAlign = "left";
    g.font = font(700, 15); g.fillText((typeof lastPlace === "string" && lastPlace.split(",").slice(0, 2).join(",")) || "Site plan", L, base + 8 * mm);
    g.font = font(600, 11); g.fillText(`Scale 1:${Math.round(scale).toLocaleString("en-AU")} at ${sh.paper}${+$("paperScale").value ? "" : " (not a standard scale)"}`, L, base + 13 * mm);
    g.font = font(400, 7.5); g.fillStyle = "#555";
    const ll = `${Math.abs(c.lat).toFixed(5)}°${c.lat < 0 ? "S" : "N"}, ${Math.abs(c.lng).toFixed(5)}°${c.lng < 0 ? "W" : "E"}`;
    g.fillText(`${ll} · ${new Date().toLocaleDateString("en-AU")} · print at 100% (actual size) for the scale to be true`, L, base + 16.5 * mm);
    const credit = [...document.querySelectorAll(".maplibregl-ctrl-attrib-inner")].map(e => e.textContent).join(" ").replace(/\s+/g, " ").trim();
    g.font = font(400, 6); g.fillStyle = "#777"; g.fillText(credit.length > 230 ? credit.slice(0, 227) + "…" : credit, L, base + 19 * mm);
    // true scale bar: about 60 mm long, in 4 parts
    const nice = [1, 2, 2.5, 5].flatMap(m => [1, 10, 100, 1000, 10000].map(e => m * e)).sort((a, b) => a - b);
    const metres = nice.filter(v => v / scale * 1000 <= 64).pop() || 1, bw = metres / scale * 1000 * mm, bx = pxW - L - 22 * mm - bw, by = base + 8 * mm, bh = 1.6 * mm;
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? paper : ink; g.fillRect(bx + bw * i / 4, by, bw / 4, bh); }
    g.strokeStyle = ink; g.lineWidth = Math.max(1, 0.25 * mm); g.strokeRect(bx, by, bw, bh);
    g.font = font(400, 7.5); g.fillStyle = ink; g.textAlign = "center";
    const lab = v => v >= 1000 ? +(v / 1000).toFixed(2) + " km" : +v.toFixed(1) + " m";
    [0, 0.5, 1].forEach(f => g.fillText(f === 1 ? lab(metres) : f ? lab(metres / 2) : "0", bx + bw * f, by + bh + 4 * mm));
    // north arrow, turned with the map
    g.save(); g.translate(pxW - L - 8 * mm, base + 11 * mm); g.rotate(-map.getBearing() * Math.PI / 180);
    const n = 6 * mm;
    g.beginPath(); g.moveTo(0, -n); g.lineTo(n * 0.4, n * 0.5); g.lineTo(0, n * 0.25); g.closePath(); g.fillStyle = ink; g.fill();
    g.beginPath(); g.moveTo(0, -n); g.lineTo(-n * 0.4, n * 0.5); g.lineTo(0, n * 0.25); g.closePath(); g.fillStyle = paper; g.fill(); g.lineWidth = Math.max(1, 0.25 * mm); g.stroke();
    g.font = font(700, 8); g.fillStyle = ink; g.textAlign = "center"; g.fillText("N", 0, -n - 1.5 * mm); g.restore();
    g.textAlign = "left";
    if (window.pencilStyle && window.pencilStyle.graphic()) window.pencilStyle.tone(g, 0, mapPxH, pxW, pxH - mapPxH);
    return { canvas: img, sh, scale };
  } finally { hm.remove(); el.remove(); }
}

// take over Save PNG when "On paper, to scale" is chosen
$("saveBtn").addEventListener("click", e => {
  if (sizeSel.value !== "paper") return;
  e.stopImmediatePropagation();
  const btn = $("saveBtn"), msg = $("saveMsg");
  if (map.getPitch() > 5) { msg.textContent = "Flatten the view first (right-drag down, or the compass button): a tilted 3D view can't be to scale."; return; }
  whenReady(async () => {
    btn.disabled = true; msg.textContent = "Drawing the sheet… (big papers take a little while)";
    try {
      const { canvas, sh, scale } = await render();
      const blob = await withDpi(await new Promise(r => canvas.toBlob(r, "image/png")), sh.dpi);
      const place = ((typeof lastPlace === "string" && lastPlace.split(",")[0]) || "map").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "map";
      const name = `${place}-${sh.paper}-1-${Math.round(scale)}-${new Date().toISOString().slice(0, 10)}.png`;
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      msg.textContent = `Saved ${name}: ${sh.paper} ${$("paperOrient").value}, 1:${Math.round(scale).toLocaleString("en-AU")}, ${canvas.width} × ${canvas.height} px at ${sh.dpi} dpi. Print at 100% (actual size).`;
    } catch (err) { msg.textContent = "Couldn't save the sheet: " + err.message; }
    finally { btn.disabled = false; }
  });
}, true);

updateFrame();
})();

// ---------- Export everything as one .osm file ----------
// OpenStreetMap data for the area (from the Overpass API) plus your own layers, section cuts, SWOT pins and
// contour lines, in one file for QGIS, JOSM, Blender, Rhino/Grasshopper and anything else that reads .osm.
(() => {
const $ = id => document.getElementById(id);
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
const read = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
const f7 = v => (+v).toFixed(7);

// the area: the print frame when saving on paper, otherwise what you see
function area() {
  if ($("saveScale").value === "paper" && !$("printFrame").hidden) {
    const r = $("printFrame").getBoundingClientRect(), m = map.getCanvas().getBoundingClientRect();
    const pts = [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]].map(([x, y]) => map.unproject([x - m.left, y - m.top]));
    return { w: Math.min(...pts.map(p => p.lng)), e: Math.max(...pts.map(p => p.lng)), s: Math.min(...pts.map(p => p.lat)), n: Math.max(...pts.map(p => p.lat)), from: "the print frame" };
  }
  const b = map.getBounds();
  return { w: b.getWest(), e: b.getEast(), s: b.getSouth(), n: b.getNorth(), from: "the map view" };
}
const km2 = a => (a.e - a.w) * 111.32 * Math.cos((a.n + a.s) / 2 * Math.PI / 180) * (a.n - a.s) * 110.57;

async function overpass(a) {
  const q = `[out:xml][timeout:120];(nwr(${f7(a.s)},${f7(a.w)},${f7(a.n)},${f7(a.e)}););(._;>;);out body;`;
  let last;
  for (const url of OVERPASS) {
    try {
      const r = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(q), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
      if (!r.ok) throw new Error("the map data server said " + r.status);
      const t = await r.text(); if (!t.includes("<osm")) throw new Error("the map data server sent something unexpected"); return t;
    } catch (err) { last = err; }
  }
  throw last || new Error("couldn't reach the map data servers");
}

// contour lines for the area, from the map's own contour tiles (turned on for a moment if they're off)
async function contours(a) {
  const ids = ["contours", "contour-labels"], was = ids.map(id => map.getLayoutProperty(id, "visibility"));
  if (was[0] !== "visible") { ids.forEach(id => map.setLayoutProperty(id, "visibility", "visible")); await new Promise(r => { map.once("idle", r); setTimeout(r, 15000); }); }
  const feats = map.querySourceFeatures("contours", { sourceLayer: "contours" });
  if (was[0] !== "visible") ids.forEach((id, i) => map.setLayoutProperty(id, "visibility", was[i] || "none"));
  const inside = p => p[0] >= a.w && p[0] <= a.e && p[1] >= a.s && p[1] <= a.n, out = [], seen = new Set();
  for (const f of feats) {
    const parts = f.geometry.type === "MultiLineString" ? f.geometry.coordinates : f.geometry.type === "LineString" ? [f.geometry.coordinates] : [];
    for (const line of parts) {
      // keep the runs of each line that fall inside the area
      let run = [];
      const flush = () => { if (run.length > 1) { const k = f.properties.ele + ":" + run[0].map(v => v.toFixed(6)).join(",") + ":" + run.length; if (!seen.has(k)) { seen.add(k); out.push({ ele: f.properties.ele, major: f.properties.level === 1, c: run }); } } run = []; };
      for (const p of line) { if (inside(p)) run.push(p); else flush(); }
      flush();
    }
  }
  return out;
}

// your own work as OSM elements with negative ids (new objects, as JOSM expects)
function mine(withContours, withMine) {
  let id = 0; const nodes = [], ways = [];
  const node = (ll, tags = {}) => { const n = --id; nodes.push(`  <node id="${n}" lat="${f7(ll[1])}" lon="${f7(ll[0])}" visible="true">${tagXml(tags)}</node>`); return n; };
  const tagXml = t => Object.entries(t).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => `<tag k="${esc(k)}" v="${esc(v)}"/>`).join("");
  const way = (coords, tags, closed) => {
    if (coords.length < 2) return;
    const refs = coords.map(c => node(c)); if (closed) refs.push(refs[0]);
    ways.push(`  <way id="${--id}" visible="true">${refs.map(r => `<nd ref="${r}"/>`).join("")}${tagXml(tags)}</way>`);
  };
  let counts = { layers: 0, drawings: 0, cuts: 0, pins: 0, contours: 0 };
  // tracing layers
  const doc = withMine ? read("terrain-explorer-layers") : null;
  for (const l of (doc && doc.layers) || []) {
    if (!l.features.length) continue; counts.layers++;
    for (const f of l.features) {
      const tags = { name: l.name, "terrain_explorer": "layer", "terrain_explorer:layer": l.name, colour: l.color };
      if (f.type === "shape") way(f.c, { ...tags, area: "yes" }, true);
      else if (f.type === "line") way(f.c, { ...tags, "terrain_explorer:arrow": f.arrow ? "yes" : undefined }, false);
      else if (f.type === "text") node(f.c[0], { ...tags, name: f.text, "terrain_explorer:label": "yes" });
      counts.drawings++;
    }
  }
  // section cuts
  for (const s of (withMine && read("terrain-explorer-sections")) || []) {
    way([s.a, s.b], { name: `Section ${s.label}–${s.label}`, "terrain_explorer": "section_cut", "terrain_explorer:look": s.flip ? "right" : "left" }, false);
    counts.cuts++;
  }
  // SWOT pins and the site
  const sw = withMine ? read("terrain-explorer-swot") : null, names = { S: "Strength", W: "Weakness", O: "Opportunity", T: "Threat" }, n = { S: 0, W: 0, O: 0, T: 0 };
  if (sw && sw.site) { node([sw.site.lng, sw.site.lat], { name: "Site", "terrain_explorer": "site" }); counts.pins++; }
  for (const it of (sw && sw.items) || []) {
    const code = it.cat + (++n[it.cat]);
    if (it.lng == null) continue;
    node([it.lng, it.lat], { name: `${code} ${it.text || ""}`.trim(), "terrain_explorer": "swot", "swot:category": names[it.cat], note: it.text, source: it.source });
    counts.pins++;
  }
  // contours
  for (const c of withContours || []) { way(c.c, { contour: "elevation", ele: String(Math.round(c.ele * 10) / 10), "contour_ext": c.major ? "elevation_major" : "elevation_minor", source: "Terrain Explorer (AWS Terrain Tiles, about 30 m)" }, false); counts.contours++; }
  return { nodes: nodes.join("\n"), ways: ways.join("\n"), counts };
}

$("osmBtn").addEventListener("click", () => whenReady(async () => {
  const btn = $("osmBtn"), msg = $("osmMsg"), a = area(), size = km2(a);
  if (map.getPitch() > 5) { msg.textContent = "Flatten the view first (right-drag down): a tilted view has no neat edges."; return; }
  if ($("osmMap").checked && size > 25) { msg.textContent = `That's ${size.toFixed(0)} km², too big for one download of map data. Zoom in (25 km² or less), or untick "OpenStreetMap data".`; return; }
  btn.disabled = true;
  try {
    let base = null;
    if ($("osmMap").checked) { msg.textContent = `Downloading OpenStreetMap data for ${a.from} (${size < 1 ? (size * 100).toFixed(0) + " ha" : size.toFixed(1) + " km²"})…`; base = await overpass(a); }
    msg.textContent = "Adding your layers…";
    const cs = $("osmContours").checked ? await contours(a) : [];
    const { nodes: myNodes, ways: myWays, counts: c } = mine(cs, $("osmMine").checked);
    const bounds = `  <bounds minlat="${f7(a.s)}" minlon="${f7(a.w)}" maxlat="${f7(a.n)}" maxlon="${f7(a.e)}"/>`;
    let out;
    if (base) {
      out = base.replace(/<meta [^>]*\/>\s*/, "").replace(/(<osm[^>]*>)/, `$1\n<!-- From Terrain Explorer: OpenStreetMap data (© OpenStreetMap contributors, ODbL) plus your own layers, tagged terrain_explorer=* -->`);
      if (!/<bounds /.test(out)) out = out.replace(/(<osm[^>]*>[^\n]*\n(?:<!--[^\n]*-->\n)?)/, `$1${bounds}\n`);
      // OSM files list nodes, then ways, then relations: put yours in the same order
      const at = (re) => { const m = out.search(re); return m < 0 ? out.search(/<\/osm>/) : m; };
      if (myNodes) { const i = at(/<(way|relation) /); out = out.slice(0, i) + myNodes + "\n" + out.slice(i); }
      if (myWays) { const i = at(/<relation /); out = out.slice(0, i) + myWays + "\n" + out.slice(i); }
    } else {
      out = `<?xml version="1.0" encoding="UTF-8"?>\n<osm version="0.6" generator="Terrain Explorer">\n${bounds}\n${myNodes}\n${myWays}\n</osm>\n`;
    }
    const place = ((typeof lastPlace === "string" && lastPlace.split(",")[0]) || "site").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "site";
    const name = `${place}-${new Date().toISOString().slice(0, 10)}.osm`;
    const blob = new Blob([out], { type: "application/xml" }), link = document.createElement("a");
    link.href = URL.createObjectURL(blob); link.download = name; document.body.appendChild(link); link.click(); setTimeout(() => { URL.revokeObjectURL(link.href); link.remove(); }, 4000);
    const parts = [];
    if (base) parts.push("OpenStreetMap data");
    { if (c.drawings) parts.push(`${c.drawings} drawing${c.drawings > 1 ? "s" : ""} from ${c.layers} layer${c.layers > 1 ? "s" : ""}`); if (c.cuts) parts.push(`${c.cuts} section cut${c.cuts > 1 ? "s" : ""}`); if (c.pins) parts.push(`${c.pins} SWOT pin${c.pins > 1 ? "s" : ""}`); }
    if (cs.length) parts.push(`${cs.length} contour lines`);
    msg.textContent = `Saved ${name} (${(blob.size / 1048576).toFixed(1)} MB) for ${a.from}: ${parts.join(", ") || "nothing to add"}.`;
  } catch (err) { msg.textContent = "Couldn't export: " + err.message; }
  finally { btn.disabled = false; }
}));
})();
