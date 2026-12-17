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
