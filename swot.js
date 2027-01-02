// SWOT site analysis for Terrain Explorer
// - pin Strengths / Weaknesses / Opportunities / Threats on the map by hand
// - "Auto SWOT": click a site anywhere on Earth and get a draft SWOT from free open data
//   (terrain, climate, climate change, soil, wildlife and dangerous species, earthquakes, roads, water, protected areas)
// Uses globals from the main script: map, maplibregl, tileData, lastPlace.
(() => {
const CAT = {
  S: { name: "Strengths",     one: "strength",    sub: "Existing positive site attributes",   color: "#25344a" },
  W: { name: "Weaknesses",    one: "weakness",    sub: "Existing site limitations",           color: "#86b4d3" },
  O: { name: "Opportunities", one: "opportunity", sub: "Potential for positive design",       color: "#3d5f86" },
  T: { name: "Threats",       one: "threat",      sub: "External risks and future challenges", color: "#ef6c4d" },
};
const ORDER = ["S", "W", "O", "T"];
const KEY = "terrain-explorer-swot";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const newId = () => Math.random().toString(36).slice(2, 10);
const rad = Math.PI / 180;
const fmtInt = n => Math.round(n).toLocaleString("en");
const dist = m => m < 1000 ? `${Math.round(m / 10) * 10 || 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
const fmtLL = (lat, lng) => `${Math.abs(lat).toFixed(5)}°${lat < 0 ? "S" : "N"}, ${Math.abs(lng).toFixed(5)}°${lng < 0 ? "W" : "E"}`;
const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
const compass = deg => COMPASS[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
const angDiff = (a, b) => { const d = Math.abs(((a - b) % 360 + 360) % 360); return d > 180 ? 360 - d : d; };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- state ----------
let swot = load();
function blank() { return { version: 1, site: null, items: [], report: null }; }
function clean(s) {
  if (!s || !Array.isArray(s.items)) return null;
  const num = v => typeof v === "number" && isFinite(v) ? v : null;
  const items = s.items.filter(i => i && ORDER.includes(i.cat)).map(i => ({
    id: typeof i.id === "string" ? i.id.slice(0, 20) : newId(), cat: i.cat, text: String(i.text ?? "").slice(0, 600),
    lng: num(i.lng), lat: num(i.lat), src: i.src ? String(i.src).slice(0, 60) : undefined, auto: !!i.auto }));
  const site = s.site && num(s.site.lng) != null && num(s.site.lat) != null
    ? { lng: s.site.lng, lat: s.site.lat, name: String(s.site.name ?? "").slice(0, 160), elev: num(s.site.elev) } : null;
  const report = s.report && typeof s.report === "object" && s.report.data && typeof s.report.data === "object" ? { data: s.report.data } : null;
  return { version: 1, site, items, report };
}
function load() { try { return clean(JSON.parse(localStorage.getItem(KEY))) || blank(); } catch { return blank(); } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(swot)); } catch {} }
const find = id => swot.items.find(i => i.id === id);
function codes() { const n = { S: 0, W: 0, O: 0, T: 0 }, c = {}; swot.items.forEach(i => c[i.id] = i.cat + (++n[i.cat])); return c; }
function removeItem(id) { swot.items = swot.items.filter(i => i.id !== id); save(); refresh(); }

// ---------- pins on the map ----------
const markers = new Map(); let siteMarker = null, popup = null;
function pinEl(cls) { const el = document.createElement("div"); el.className = cls; return el; }
function drawPins() {
  const c = codes(), live = new Set();
  for (const it of swot.items) {
    if (it.lng == null || it.lat == null) continue;
    live.add(it.id);
    let m = markers.get(it.id);
    if (!m) {
      const id = it.id;
      m = new maplibregl.Marker({ element: pinEl("swot-pin"), draggable: true }).setLngLat([it.lng, it.lat]).addTo(map);
      m.on("dragend", () => { const p = m.getLngLat(), t = find(id); if (t) { t.lng = p.lng; t.lat = p.lat; save(); } });
      m.getElement().addEventListener("click", e => { e.stopPropagation(); editPin(id); });
      markers.set(id, m);
    } else m.setLngLat([it.lng, it.lat]);
    const el = m.getElement();
    el.textContent = c[it.id]; el.style.background = CAT[it.cat].color; el.title = it.text || "(no note yet: click to write one)";
  }
  for (const [id, m] of markers) if (!live.has(id)) { m.remove(); markers.delete(id); }
  if (swot.site) {
    if (!siteMarker) {
      const el = pinEl("site-pin"); el.textContent = "⌂";
      siteMarker = new maplibregl.Marker({ element: el }).setLngLat([swot.site.lng, swot.site.lat]).addTo(map);
      el.addEventListener("click", e => { e.stopPropagation(); openReport(); });
    }
    siteMarker.setLngLat([swot.site.lng, swot.site.lat]);
    siteMarker.getElement().title = "Analysed site" + (swot.site.name ? ": " + swot.site.name : "") + " (click for the report)";
  } else if (siteMarker) { siteMarker.remove(); siteMarker = null; }
}
function editPin(id) {
  const it = find(id); if (!it) return;
  popup?.remove();
  const box = document.createElement("div"); box.className = "pin-edit";
  box.innerHTML = `<div class="pe-head"><span class="badge" style="background:${CAT[it.cat].color}">${codes()[id]}</span>
    <select title="Category">${ORDER.map(k => `<option value="${k}"${k === it.cat ? " selected" : ""}>${CAT[k].name}</option>`).join("")}</select></div>
    <textarea rows="3" placeholder="What is here? e.g. Great views to the north"></textarea>
    <div class="pe-btns"><button class="btn del">Delete</button><button class="btn ok">Done</button></div>`;
  const ta = box.querySelector("textarea"); ta.value = it.text || "";
  ta.addEventListener("input", () => { it.text = ta.value; save(); refresh(false); });
  box.querySelector("select").addEventListener("change", e => { it.cat = e.target.value; save(); refresh(); editPin(id); });
  box.querySelector(".del").onclick = () => { popup.remove(); removeItem(id); };
  box.querySelector(".ok").onclick = () => popup.remove();
  popup = new maplibregl.Popup({ offset: 16, maxWidth: "270px" }).setLngLat([it.lng, it.lat]).setDOMContent(box).addTo(map);
  setTimeout(() => ta.focus(), 40);
}

// ---------- panel ----------
let mode = null;   // "S" | "W" | "O" | "T" | "auto"
function arm(m) {
  mode = mode === m ? null : m;
  if (mode && window.sectionDisarm) window.sectionDisarm();
  if (mode && window.drawDisarm) window.drawDisarm();
  document.querySelectorAll(".cat").forEach(b => b.classList.toggle("on", b.dataset.cat === mode));
  $("autoBtn").classList.toggle("on", mode === "auto");
  map.getCanvasContainer().classList.toggle("arming", !!mode);
  $("swotHint").textContent = mode === "auto" ? "Now click your building site on the map (Esc to cancel)."
    : mode ? `Now click the map to pin a ${CAT[mode].one} (Esc to cancel).` : "Pick a letter, then click the map to pin a point.";
}
function renderCounts() {
  const n = { S: 0, W: 0, O: 0, T: 0 }; swot.items.forEach(i => n[i.cat]++);
  $("swotCounts").innerHTML = swot.items.length
    ? ORDER.map(k => `<span><b style="color:${CAT[k].color}">${k}</b> ${n[k]}</span>`).join("") + (swot.site ? `<span class="muted">· ${esc(swot.site.name || "site analysed")}</span>` : "")
    : `<span class="muted">No points yet.</span>`;
}
function refresh(full = true) {
  drawPins(); renderCounts();
  if (full && !$("report").hidden) renderReport();
}

map.on("click", e => {
  if (!mode) return;
  if (e.originalEvent.target.closest?.(".swot-pin,.site-pin,.maplibregl-popup")) return;
  const { lng, lat } = e.lngLat, m = mode; arm(null);
  if (m === "auto") analyse(lng, lat);
  else { const it = { id: newId(), cat: m, text: "", lng, lat }; swot.items.push(it); save(); refresh(); editPin(it.id); }
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && mode) arm(null); });
window.swotDisarm = () => { if (mode) arm(null); };
window.swotIsArmed = () => !!mode;
document.querySelectorAll(".cat").forEach(b => b.addEventListener("click", () => arm(b.dataset.cat)));
$("autoBtn").addEventListener("click", () => arm("auto"));
$("swotOpen").addEventListener("click", openReport);
$("repClose").addEventListener("click", () => { $("report").hidden = true; });
$("swotClear").addEventListener("click", () => {
  if (!swot.items.length && !swot.site) return;
  if (!confirm("Remove all SWOT points and the site report?")) return;
  swot = blank(); save(); popup?.remove(); refresh();
});
$("swotExport").addEventListener("click", () => {
  const name = (swot.site?.name || lastPlace || "site").split(",")[0].replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "site";
  const blob = new Blob([JSON.stringify({ format: "terrain-explorer-swot", ...swot }, null, 1)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `swot-${name}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
});
$("swotImport").addEventListener("click", () => $("swotFile").click());
$("swotFile").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    const s = clean(JSON.parse(await f.text()));
    if (!s) throw new Error("not a SWOT file");
    if (swot.items.length && !confirm("Replace your current SWOT with the one in this file?")) return;
    swot = s; save(); popup?.remove(); refresh(); openReport();
    const pts = [...swot.items.filter(i => i.lng != null).map(i => [i.lng, i.lat]), ...(swot.site ? [[swot.site.lng, swot.site.lat]] : [])];
    if (pts.length === 1) map.flyTo({ center: pts[0], zoom: 15 });
    else if (pts.length) {
      const b = pts.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(pts[0], pts[0]));
      map.fitBounds(b, { padding: { top: 80, bottom: 80, left: 320, right: 80 }, maxZoom: 16 });
    }
  } catch (err) { alert("Couldn't read that file: " + err.message); }
});

// ---------- report drawer ----------
let busy = null;
const STEPS = { place: "Place name", terrain: "Terrain & slope", climate: "Climate & fire weather (2020–2024)", future: "Climate change to the 2040s",
  soil: "Soil", life: "Animals, plants, dangerous & invasive species", quakes: "Earthquakes", osm: "Roads, water & protected areas" };
function openReport() { $("report").hidden = false; renderReport(); }
function progressHTML() {
  if (!busy) return "";
  return `<div id="prog"><b>Analysing the site…</b>${Object.entries(STEPS).map(([k, l]) =>
    `<div class="step s-${busy[k] === "✓" ? "ok" : busy[k] === "✗" ? "bad" : "run"}"><span>${busy[k]}</span>${l}</div>`).join("")}</div>`;
}
function renderProgress() { const p = $("prog"); if (p) p.outerHTML = progressHTML(); }
function quad(k, c) {
  const items = swot.items.filter(i => i.cat === k);
  return `<section class="q"><h3><span class="big" style="background:${CAT[k].color}">${k}</span>
    <span><b style="color:${CAT[k].color}">${CAT[k].name.toUpperCase()}</b><small>${CAT[k].sub}</small></span></h3>
    <ul>${items.map(it => `<li data-id="${it.id}"><span class="code${it.lng != null ? " pinned" : ""}" style="color:${CAT[k].color}" title="${it.lng != null ? "Show on the map" : "Applies to the whole site"}">${codes()[it.id]}</span>
      <span class="body"><span class="txt" contenteditable="true" spellcheck="true" data-ph="Write a point…">${esc(it.text)}</span>${it.src ? `<span class="src">${esc(it.src)}</span>` : ""}</span>
      <button class="x" title="Remove this point">×</button></li>`).join("") || `<li class="none">Nothing yet.</li>`}</ul>
    <button class="add" data-cat="${k}">+ add point</button></section>`;
}
function renderReport() {
  const s = swot.site, c = codes();
  $("repTitle").textContent = s ? "Site SWOT" : "SWOT analysis";
  $("repBody").innerHTML =
    (s ? `<div class="site-line"><b>${esc(s.name || "Selected site")}</b><span>${fmtLL(s.lat, s.lng)}${s.elev != null ? ` · ${Math.round(s.elev)} m above sea level` : ""}</span></div>`
       : `<p class="muted">Click <b>🔍 Auto SWOT</b> and then your site to fill this in from open data, or pin points by hand with the S W O T buttons.</p>`) +
    progressHTML() +
    `<div class="quads">${ORDER.map(k => quad(k, c)).join("")}</div>` +
    (swot.report?.data ? renderFacts(swot.report.data) : "") +
    `<p class="disclaimer">Auto SWOT is a desktop first pass from open data (about 30 m terrain, regional climate and climate models, species records within about 10 km).
     Missing records don't mean a danger is absent. Check every point on site and against local planning, flood, fire and ecology maps before you make design decisions.</p>`;
}
$("repBody").addEventListener("click", e => {
  const li = e.target.closest("li[data-id]"), id = li?.dataset.id;
  if (e.target.closest(".x") && id) { removeItem(id); return; }
  if (e.target.closest(".code.pinned") && id) { const it = find(id); map.flyTo({ center: [it.lng, it.lat], zoom: Math.max(map.getZoom(), 16) }); editPin(id); return; }
  const add = e.target.closest(".add");
  if (add) {
    const it = { id: newId(), cat: add.dataset.cat, text: "", lng: null, lat: null };
    swot.items.push(it); save(); refresh();
    $("repBody").querySelector(`li[data-id="${it.id}"] .txt`)?.focus();
  }
});
$("repBody").addEventListener("input", e => {
  const t = e.target.closest(".txt"), id = t?.closest("li")?.dataset.id;
  if (!id) return; const it = find(id); if (!it) return;
  it.text = t.innerText.replace(/\s+/g, " ").trim(); save(); refresh(false);
});
$("repBody").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.closest(".txt")) { e.preventDefault(); e.target.blur(); } });

// ---------- data sources ----------
async function getJSON(url, opts = {}, ms = 30000, retry = true) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  let r;
  try { r = await fetch(url, { ...opts, signal: ac.signal }); } finally { clearTimeout(t); }
  if (r.status === 429 && retry) {   // free services limit requests per minute: wait once and try again
    await new Promise(res => setTimeout(res, 35000));
    return getJSON(url, opts, ms, false);
  }
  if (!r.ok) throw new Error("HTTP " + r.status);
  return await r.json();
}

// place name: Esri reverse geocoder
async function getPlace(lat, lng) {
  const j = await getJSON(`https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode?f=json&langCode=en&location=${lng},${lat}`, {}, 12000);
  const a = j.address; if (!a) return "";
  return [a.Neighborhood || a.District || a.City || a.Subregion, a.Region, a.CntryName].filter((v, i, arr) => v && arr.indexOf(v) === i).join(", ");
}

// terrain: elevation, slope, aspect and position in the landscape, from the same elevation tiles as the map
async function elevAt(lng, lat) {
  const Z = 13, n = 2 ** Z, fx = (lng + 180) / 360 * n, r = lat * rad;
  const fy = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n;
  const tx = Math.floor(fx), ty = Math.floor(fy), d = await tileData(tx, ty);
  if (!d) throw new Error("no elevation data");
  const px = Math.min(255, Math.floor((fx - tx) * 256)), py = Math.min(255, Math.floor((fy - ty) * 256)), i = (py * 256 + px) * 4;
  return d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768;
}
async function getTerrain(lat, lng) {
  const at = (m, deg) => elevAt(lng + m * Math.sin(deg * rad) / (111320 * Math.cos(lat * rad)), lat + m * Math.cos(deg * rad) / 111320);
  const d = 45;
  const [e0, eN, eE, eS, eW] = await Promise.all([elevAt(lng, lat), at(d, 0), at(d, 90), at(d, 180), at(d, 270)]);
  const gx = (eE - eW) / (2 * d), gy = (eN - eS) / (2 * d);
  const ring = await Promise.all([500, 1500].flatMap(m => Array.from({ length: 12 }, (_, i) => at(m, i * 30))));
  const all = [e0, ...ring], lo = Math.min(...all), hi = Math.max(...all);
  return { e0: Math.round(e0), slope: Math.hypot(gx, gy) * 100, aspect: (Math.atan2(-gx, -gy) / rad + 360) % 360,
           lo: Math.round(lo), hi: Math.round(hi), relief: Math.round(hi - lo), rel: hi - lo > 3 ? (e0 - lo) / (hi - lo) : 0.5 };
}

// climate: ERA5 reanalysis, last 5 full years (Open-Meteo archive). Kept short so it stays within the free service's limits.
async function getClimate(lat, lng) {
  const j = await getJSON(`https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&start_date=2020-01-01&end_date=2024-12-31&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,wind_direction_10m_dominant,relative_humidity_2m_min&timezone=auto`, {}, 45000);
  const d = j.daily, Y = d.time.length / 365.25, rain = Array(12).fill(0), tx = Array(12).fill(0), tn = Array(12).fill(0), nx = Array(12).fill(0), nn = Array(12).fill(0);
  let hot = 0, frost = 0, windy = 0, wx = 0, wy = 0;
  d.time.forEach((t, i) => {
    const m = +t.slice(5, 7) - 1, mx = d.temperature_2m_max[i], mn = d.temperature_2m_min[i], w = d.wind_speed_10m_max[i], wd = d.wind_direction_10m_dominant[i];
    rain[m] += d.precipitation_sum[i] || 0;
    if (mx != null) { tx[m] += mx; nx[m]++; if (mx >= 35) hot++; }
    if (mn != null) { tn[m] += mn; nn[m]++; if (mn < 0) frost++; }
    if (w != null) { if (w >= 50) windy++; if (wd != null) { wx += w * Math.sin(wd * rad); wy += w * Math.cos(wd * rad); } }
  });
  const rainM = rain.map(v => v / Y), tmaxM = tx.map((v, i) => v / (nx[i] || 1)), tminM = tn.map((v, i) => v / (nn[i] || 1));
  return { rainM, tmaxM, tminM, annual: rainM.reduce((a, b) => a + b, 0), hotPerYr: hot / Y, frostPerYr: frost / Y, windyPerYr: windy / Y,
           windFrom: (Math.atan2(wx, wy) / rad + 360) % 360, years: "2020–2024",
           daily: { time: d.time, tmax: d.temperature_2m_max, rh: d.relative_humidity_2m_min, wind: d.wind_speed_10m_max, wdir: d.wind_direction_10m_dominant, rain: d.precipitation_sum } };
}

// fire weather: days that are hot, dry and windy after a dry month, now and with the projected warming
function fireWeather(daily, dT = 0) {
  const { time, tmax, rh, wind, wdir, rain } = daily, Y = time.length / 365.25, byMonth = Array(12).fill(0);
  let days = 0, severe = 0, wx = 0, wy = 0, r30 = 0;
  for (let i = 0; i < time.length; i++) {
    r30 += rain[i] || 0; if (i >= 30) r30 -= rain[i - 30] || 0;
    const T = tmax[i] == null ? null : tmax[i] + dT, H = rh?.[i], W = wind[i];
    if (T == null || H == null || W == null) continue;
    // drier air as it warms: about 2 % less relative humidity per °C (rough rule)
    const Hd = Math.max(0, H - 2 * dT);
    if (T >= 30 && Hd <= 25 && W >= 20 && r30 < 30) {
      days++; byMonth[+time[i].slice(5, 7) - 1]++;
      if (wdir[i] != null) { wx += W * Math.sin(wdir[i] * rad); wy += W * Math.cos(wdir[i] * rad); }
      if (T >= 35 && Hd <= 15 && W >= 30) severe++;
    }
  }
  const peak = byMonth.indexOf(Math.max(...byMonth));
  return { perYr: days / Y, severePerYr: severe / Y, peakMonth: days ? peak : null, windFrom: days ? (Math.atan2(wx, wy) / rad + 360) % 360 : null };
}

// climate change: two high-resolution CMIP6 models, 2005–2014 vs 2041–2050 (Open-Meteo climate API)
async function getFuture(lat, lng) {
  const models = ["EC_Earth3P_HR", "MRI_AGCM3_2_S"];
  const url = (a, b) => `https://climate-api.open-meteo.com/v1/climate?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&start_date=${a}&end_date=${b}&models=${models.join(",")}&daily=temperature_2m_max,precipitation_sum`;
  const [base, fut] = await Promise.all([getJSON(url("2005-01-01", "2014-12-31"), {}, 60000), getJSON(url("2041-01-01", "2050-12-31"), {}, 60000)]);
  const mean = (d, key) => { const a = (d[key] || []).filter(v => v != null); return a.length ? a.reduce((s, v) => s + v, 0) / a.length : null; };
  const res = models.map(m => {
    const bT = mean(base.daily, "temperature_2m_max_" + m), fT = mean(fut.daily, "temperature_2m_max_" + m);
    const bP = mean(base.daily, "precipitation_sum_" + m), fP = mean(fut.daily, "precipitation_sum_" + m);
    return bT != null && fT != null ? { m, dT: fT - bT, dP: bP ? fP / bP - 1 : 0 } : null;
  }).filter(Boolean);
  if (!res.length) throw new Error("no model data");
  const avg = k => res.reduce((a, r) => a + r[k], 0) / res.length;
  return { dT: avg("dT"), dP: avg("dP"), models: res.map(r => r.m.replace(/_/g, "-")) };
}

// soil: ISRIC SoilGrids, 15–30 cm. Built-up areas are left blank, so if the site has no value, try points ~900 m around it
// (one at a time: SoilGrids asks for no more than 5 requests a minute)
async function getSoil(lat, lng) {
  const one = async (la, ln) => {
    const j = await getJSON(`https://rest.isric.org/soilgrids/v2.0/properties/query?lon=${ln.toFixed(4)}&lat=${la.toFixed(4)}&property=clay&property=sand&property=silt&property=phh2o&depth=15-30cm&value=mean`, {}, 30000, false);
    const out = {};
    for (const L of j.properties?.layers || []) { const v = L.depths?.[0]?.values?.mean; out[L.name] = v == null ? null : v / (L.unit_measure?.d_factor || 1); }
    return out.clay == null && out.sand == null ? null : out;
  };
  const here = await one(lat, lng); if (here) return { ...here, offset: 0 };
  const dLat = 900 / 111320, dLng = 900 / (111320 * Math.cos(lat * rad));
  for (const [i, [a, b]] of [[dLat, 0], [0, dLng], [-dLat, 0], [0, -dLng]].entries()) {
    const s = await one(lat + a, lng + b); if (s) return { ...s, offset: 900, dir: COMPASS[i * 2] };
  }
  throw new Error("no soil estimate here or 900 m around (water, rock or built-up land)");
}

// earthquakes: USGS catalogue, M4.5+ within 200 km since 1975
async function getQuakes(lat, lng) {
  const b = "https://earthquake.usgs.gov/fdsnws/event/1/", q = `latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&maxradiuskm=200&minmagnitude=4.5&starttime=1975-01-01`;
  const [c, big] = await Promise.all([getJSON(b + "count?format=geojson&" + q), getJSON(b + "query?format=geojson&orderby=magnitude&limit=1&" + q)]);
  const f = big.features?.[0]?.properties;
  return { n: c.count, max: f?.mag ?? null, where: f?.place || "", year: f ? new Date(f.time).getFullYear() : null };
}

// wildlife & plants: GBIF occurrence records within ~10 km
const GROUPS = [
  ["Mammals", ["Mammalia"]], ["Birds", ["Aves"]], ["Reptiles", ["Squamata", "Testudines", "Crocodylia"]],
  ["Frogs & amphibians", ["Caudata", "Hylidae", "Ranidae", "Bufonidae", "Myobatrachidae", "Limnodynastidae", "Pelodryadidae", "Leptodactylidae", "Microhylidae", "Dendrobatidae"]],
  ["Insects", ["Insecta"]], ["Spiders & scorpions", ["Arachnida"]], ["Plants", ["Plantae"]],
];
const DANGER = [
  { label: "Venomous snakes", names: ["Elapidae"], kind: "animal" },
  { label: "Vipers (venomous snakes)", names: ["Viperidae"], kind: "animal" },
  { label: "Burrowing asps (venomous snakes)", names: ["Atractaspididae"], kind: "animal" },
  { label: "Crocodilians", names: ["Crocodylidae", "Alligatoridae"], kind: "animal" },
  { label: "Venomous lizards", names: ["Helodermatidae"], kind: "animal" },
  { label: "Big cats", names: ["Panthera leo", "Panthera tigris", "Panthera pardus", "Panthera onca", "Puma"], kind: "animal" },
  { label: "Hyenas", names: ["Crocuta crocuta"], kind: "animal" },
  { label: "Bears", names: ["Ursidae"], kind: "animal" },
  { label: "Large dangerous mammals", names: ["Elephantidae", "Hippopotamidae", "Rhinocerotidae", "Syncerus"], kind: "animal" },
  { label: "Funnel-web spiders (highly venomous)", names: ["Atracidae"], kind: "animal" },
  { label: "Widow spiders (venomous)", names: ["Latrodectus"], kind: "animal" },
  { label: "Recluse spiders (venomous)", names: ["Loxosceles"], kind: "animal" },
  { label: "Wandering spiders (venomous)", names: ["Phoneutria"], kind: "animal" },
  { label: "Buthid scorpions (some species dangerous)", names: ["Buthidae"], kind: "animal" },
  { label: "Box jellyfish", names: ["Cubozoa"], kind: "marine" },
  { label: "Great white sharks", names: ["Carcharodon carcharias"], kind: "marine" },
  { label: "Stonefish", names: ["Synanceia"], kind: "marine" },
  { label: "Poison dart frogs (toxic to touch)", names: ["Dendrobatidae"], kind: "animal" },
  { label: "Cane toads (toxic to pets, invasive)", names: ["Rhinella marina"], kind: "animal" },
  { label: "Red imported fire ants", names: ["Solenopsis invicta"], kind: "animal" },
  { label: "Ticks (can carry disease)", names: ["Ixodidae"], kind: "disease", advice: "keep grass short near the house and check for ticks after walks" },
  { label: "Anopheles mosquitoes (can carry malaria)", names: ["Anopheles"], kind: "disease", advice: "screen windows and remove standing water" },
  { label: "Aedes mosquitoes (can carry dengue, Zika, chikungunya)", names: ["Aedes"], kind: "disease", advice: "screen windows and remove standing water" },
  { label: "Tsetse flies (can carry sleeping sickness)", names: ["Glossinidae"], kind: "disease", advice: "screen windows and use insect repellent" },
  { label: "Termites (damage timber buildings)", names: ["Termitidae", "Rhinotermitidae", "Kalotermitidae"], kind: "building" },
  { label: "Poison ivy group, Toxicodendron (skin rash)", names: ["Toxicodendron"], kind: "plant" },
  { label: "Stinging trees, Dendrocnide (painful sting)", names: ["Dendrocnide"], kind: "plant" },
  { label: "Manchineel tree (toxic sap and fruit)", names: ["Hippomane"], kind: "plant" },
];
function tally(results) {
  const m = new Map();
  for (const x of results) {
    const s = x.species; if (!s) continue;
    const e = m.get(s) || { sci: s, common: "", n: 0, iucn: x.iucnRedListCategory, family: x.family, genus: x.genus, order: x.order, cls: x.class };
    e.n++; if (!e.common && x.vernacularName) e.common = x.vernacularName;
    m.set(s, e);
  }
  return [...m.values()].sort((a, b) => b.n - a.n);
}
// introduced & invasive species: everything recorded near the site that the country's GRIIS checklist
// (Global Register of Introduced and Invasive Species) lists as introduced there
const KNOWN_INVASIVE = new Set([
  // Australia's Weeds of National Significance and other major weeds
  "Alternanthera philoxeroides", "Lycium ferocissimum", "Asparagus asparagoides", "Asparagus aethiopicus", "Asparagus africanus", "Asparagus scandens",
  "Tamarix aphylla", "Jatropha gossypiifolia", "Chrysanthemoides monilifera", "Rubus anglocandicans", "Rubus ulmifolius", "Rubus fruticosus",
  "Cytisus scoparius", "Genista monspessulana", "Genista linifolia", "Cabomba caroliniana", "Dolichandra unguis-cati", "Nassella neesiana",
  "Nassella trichotoma", "Senecio madagascariensis", "Andropogon gayanus", "Ulex europaeus", "Hymenachne amplexicaulis", "Lantana camara",
  "Lantana montevidensis", "Anredera cordifolia", "Mimosa pigra", "Parkinsonia aculeata", "Parthenium hysterophorus", "Annona glabra",
  "Vachellia nilotica", "Acacia nilotica", "Cryptostegia grandiflora", "Sagittaria platyphylla", "Salvinia molesta", "Solanum elaeagnifolium",
  "Eichhornia crassipes", "Pontederia crassipes", "Eragrostis curvula", "Ligustrum lucidum", "Ligustrum sinense", "Cinnamomum camphora",
  "Hypericum perforatum", "Echium plantagineum", "Ailanthus altissima", "Hyparrhenia hirta", "Opuntia stricta", "Opuntia aurantiaca",
  "Cylindropuntia imbricata", "Xanthium spinosum", "Xanthium strumarium", "Bryophyllum delagoense", "Ageratina adenophora", "Tradescantia fluminensis",
  "Ochna serrulata", "Olea europaea", "Celtis sinensis", "Sporobolus fertilis", "Rosa rubiginosa", "Carthamus lanatus", "Onopordum acanthium",
  "Arundo donax", "Pinus radiata", "Delairea odorata", "Ipomoea cairica", "Ipomoea indica", "Chromolaena odorata", "Mikania micrantha",
  "Miconia calvescens", "Pueraria montana", "Reynoutria japonica", "Fallopia japonica", "Leucaena leucocephala", "Imperata cylindrica",
  // pest animals
  "Vulpes vulpes", "Oryctolagus cuniculus", "Felis catus", "Rhinella marina", "Cyprinus carpio", "Acridotheres tristis", "Sturnus vulgaris",
  "Passer domesticus", "Sus scrofa", "Capra hircus", "Dama dama", "Cervus elaphus", "Rusa unicolor", "Rusa timorensis", "Axis axis", "Mus musculus",
  "Rattus rattus", "Rattus norvegicus", "Gambusia holbrooki", "Gambusia affinis", "Vespula germanica", "Solenopsis invicta", "Anoplolepis gracilipes",
  "Equus caballus", "Equus asinus", "Camelus dromedarius", "Bufo marinus", "Lepus europaeus", "Spilopelia chinensis", "Pycnonotus jocosus",
  "Trichosurus vulpecula", "Mustela erminea", "Herpestes javanicus", "Boiga irregularis", "Lithobates catesbeianus", "Myocastor coypus",
]);
const KNOWN_GENERA = new Set(["Opuntia", "Cylindropuntia", "Austrocylindropuntia", "Prosopis", "Salix", "Tamarix", "Nassella", "Ulex", "Cytisus", "Genista"]);
async function griis(cc) {
  const key = "terrain-explorer-griis2-" + cc;
  try { const c = JSON.parse(localStorage.getItem(key)); if (c && Date.now() - c.t < 30 * 864e5) return c; } catch {}
  let name = cc; try { name = new Intl.DisplayNames(["en"], { type: "region" }).of(cc); } catch {}
  const norm = t => t.toLowerCase().replace(/[^a-z]+/g, " ").trim();
  const ds = await getJSON(`https://api.gbif.org/v1/dataset/search?type=CHECKLIST&limit=20&q=${encodeURIComponent(`"Global Register of Introduced and Invasive Species" ${name}`)}`);
  const hit = (ds.results || []).find(d => norm(d.title).startsWith("global register of introduced and invasive species") && norm(d.title).endsWith(norm(name)));
  const out = { t: Date.now(), title: hit?.title || null, list: [] };
  if (hit) {
    const first = await getJSON(`https://api.gbif.org/v1/species/search?datasetKey=${hit.key}&limit=1000&offset=0`, {}, 40000);
    const pages = [first, ...await Promise.all(Array.from({ length: Math.min(14, Math.ceil(first.count / 1000) - 1) }, (_, i) =>
      getJSON(`https://api.gbif.org/v1/species/search?datasetKey=${hit.key}&limit=1000&offset=${(i + 1) * 1000}`, {}, 40000).catch(() => ({ results: [] }))))];
    for (const p of pages) for (const r of p.results || []) if (r.nubKey && r.canonicalName) out.list.push([r.nubKey, r.canonicalName, r.kingdom === "Plantae" ? "P" : r.kingdom === "Animalia" ? "A" : "O", r.key]);
  }
  try { localStorage.setItem(key, JSON.stringify(out)); } catch {}
  return out;
}
async function getInvasive(q) {
  const cc = (await q("facet=country&facetLimit=3", 0)).facets?.[0]?.counts?.[0]?.name;
  if (!cc) return null;
  const [reg, ...pages] = await Promise.all([griis(cc), ...[0, 1000, 2000].map(o => q(`facet=speciesKey&facetLimit=1000&facetOffset=${o}`, 0).catch(() => null))]);
  if (!reg.title) return { country: cc, none: true };
  const listed = new Map(reg.list.map(([k, n, kg, rk]) => [k, [n, kg, rk]]));
  let cand = [];
  for (const p of pages) for (const f of p?.facets?.[0]?.counts || []) { const m = listed.get(+f.name); if (m) cand.push({ key: +f.name, sci: m[0], kg: m[1], rk: m[2], n: f.count }); }
  cand.sort((a, b) => b.n - a.n);
  const listedNames = cand.map(f => f.sci);
  // The register also lists natives that were moved to islands or other states (some even marked introduced, for
  // island territories), so only well-known invasive weeds and pests are reported, and only where the register marks
  // them introduced for the country (answers kept on this computer)
  cand = cand.filter(f => KNOWN_INVASIVE.has(f.sci) || KNOWN_GENERA.has(f.sci.split(" ")[0]));
  const memo = "terrain-explorer-griis-means-" + cc; let means = {};
  try { means = JSON.parse(localStorage.getItem(memo)) || {}; } catch {}
  const todo = cand.filter(f => !(f.rk in means)), INTRO = ["INTRODUCED", "NATURALISED", "INVASIVE", "MANAGED"];
  for (let i = 0; i < todo.length; i += 15)
    await Promise.all(todo.slice(i, i + 15).map(f => getJSON(`https://api.gbif.org/v1/species/${f.rk}/distributions`, {}, 15000, false)
      .then(j => { means[f.rk] = (j.results || []).some(d => INTRO.includes(d.establishmentMeans)) ? 1 : 0; }).catch(() => {})));
  try { localStorage.setItem(memo, JSON.stringify(means)); } catch {}
  const found = cand.filter(f => means[f.rk] === 1).slice(0, 16);
  // English names: the first one GBIF gives
  await Promise.all(found.map(f => getJSON(`https://api.gbif.org/v1/species/${f.key}`, {}, 15000, false).then(j => { f.common = (j.vernacularName || "").split(",")[0].trim(); }).catch(() => {})));
  const label = f => f.common ? `${f.common} (${f.sci})` : f.sci;
  return { country: reg.title.replace(/^.*Species\s*-\s*/i, ""), total: found.length,
           known: found.map(f => ({ name: label(f), n: f.n, plant: f.kg === "P" })), names: listedNames };
}
async function getLife(lat, lng) {
  const r = 0.09, rl = Math.min(0.09 / Math.max(Math.cos(lat * rad), 0.2), 1);
  const box = `decimalLatitude=${(lat - r).toFixed(3)},${(lat + r).toFixed(3)}&decimalLongitude=${(lng - rl).toFixed(3)},${(lng + rl).toFixed(3)}&occurrenceStatus=PRESENT`;
  const q = (extra, limit) => getJSON(`https://api.gbif.org/v1/occurrence/search?${box}&limit=${limit}&${extra}`, {}, 40000);
  const names = list => list.map(n => "scientificName=" + encodeURIComponent(n)).join("&");
  const chunks = []; for (let i = 0; i < DANGER.length; i += 5) chunks.push(DANGER.slice(i, i + 5));
  const [total, groups, dangerRes, threatRes, fire, invasive] = await Promise.all([
    q("", 0),
    Promise.all(GROUPS.map(([label, n]) => q(names(n), 250).then(j => ({ label, count: j.count, top: tally(j.results).slice(0, 8) })).catch(() => ({ label, count: null, top: [] })))),
    Promise.all(chunks.map(ch => q(names(ch.flatMap(d => d.names)), 300).then(j => j.results).catch(() => []))),
    q("iucnRedListCategory=CR&iucnRedListCategory=EN&iucnRedListCategory=VU", 300).then(j => tally(j.results)).catch(() => []),
    q(names(["Eucalyptus", "Pinaceae"]), 0).then(j => j.count).catch(() => 0),
    getInvasive(q).catch(err => { console.warn("Auto SWOT: invasive species", err); return null; }),
  ]);
  const dangers = DANGER.map(d => {
    const recs = dangerRes.flat().filter(x => d.names.some(n => [x.species, x.genus, x.family, x.order, x.class].includes(n) || (n === "Puma" && x.genus === "Puma")));
    const sp = tally(recs);
    return recs.length ? { label: d.label, kind: d.kind, advice: d.advice, n: recs.length, examples: sp.slice(0, 3).map(s => s.common ? `${s.common} (${s.sci})` : s.sci),
             short: sp.slice(0, 3).map(s => s.common && s.common.includes(" ") ? s.common : s.common ? `${s.common} (${s.sci})` : s.sci) } : null;
  }).filter(Boolean);
  const threatened = threatRes.filter(s => ["CR", "EN", "VU"].includes(s.iucn)).slice(0, 10)
    .map(s => ({ name: s.common ? `${s.common} (${s.sci})` : s.sci, cat: s.iucn, kingdomPlant: false }));
  return { records: total.count, groups: groups.map(g => ({ label: g.label, count: g.count, top: g.top.map(s => s.common ? `${s.common} (${s.sci})` : s.sci) })),
           dangers, threatened, fireVeg: fire, invasive };
}

// surroundings: OpenStreetMap via Overpass
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
async function getOSM(lat, lng) {
  const L = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  const Q = `[out:json][timeout:30];
(way(around:2000,${L})[highway~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|track|road)$"];
 way(around:2000,${L})[waterway~"^(river|stream|canal)$"];
 way(around:2000,${L})[natural~"^(water|wetland|coastline)$"];)->.a;
(node(around:30000,${L})[place~"^(city|town|village)$"];
 nwr(around:30000,${L})[amenity=hospital];
 nwr(around:1000,${L})[landuse=forest]; nwr(around:1000,${L})[natural~"^(wood|scrub|heath|grassland)$"]; nwr(around:1000,${L})[landuse=meadow];
 nwr(around:3000,${L})[boundary~"^(protected_area|national_park)$"]; nwr(around:3000,${L})[leisure=nature_reserve];)->.b;
is_in(${L})->.c;
(area.c[boundary~"^(protected_area|national_park)$"]; area.c[leisure=nature_reserve];)->.d;
.a out tags geom qt; .b out tags center qt; .d out tags;`;
  let j;
  for (const url of OVERPASS) {
    try { j = await getJSON(url, { method: "POST", body: "data=" + encodeURIComponent(Q), headers: { "Content-Type": "application/x-www-form-urlencoded" } }, 35000, false); break; }
    catch (e) { console.warn("Overpass", url, e.message); }
  }
  if (!j) return osmFromTiles(lat, lng);   // every server busy: use the map tiles already loaded in the app
  const R = 6371000, kx = R * Math.cos(lat * rad) * rad, ky = R * rad;
  const xy = p => [(p.lon - lng) * kx, (p.lat - lat) * ky];
  const seg = (x0, y0, x1, y1) => { const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy; const t = l ? Math.max(0, Math.min(1, -(x0 * dx + y0 * dy) / l)) : 0; return Math.hypot(x0 + t * dx, y0 + t * dy); };
  const inside = pts => { let c = false; for (let i = 0, k = pts.length - 1; i < pts.length; k = i++) { const [xi, yi] = pts[i], [xk, yk] = pts[k]; if ((yi > 0) !== (yk > 0) && 0 < (xk - xi) * (0 - yi) / (yk - yi) + xi) c = !c; } return c; };
  const dGeom = (g, closed) => {
    const p = g.map(xy); let best = Math.hypot(...p[0]);
    for (let i = 1; i < p.length; i++) best = Math.min(best, seg(...p[i - 1], ...p[i]));
    return closed && p.length > 3 && inside(p) ? 0 : best;
  };
  const dPt = e => { const c = e.center || e; return c.lat == null ? Infinity : Math.hypot(...xy({ lat: c.lat, lon: c.lon })); };
  const nearest = (list, f) => list.reduce((b, e) => { const d = f(e); return d < (b?.d ?? Infinity) ? { d, name: e.tags?.name || "", tags: e.tags || {} } : b; }, null);
  const els = j.elements || [];
  const ways = els.filter(e => e.type === "way" && e.geometry?.length);
  const closed = e => e.geometry.length > 3 && e.geometry[0].lat === e.geometry.at(-1).lat && e.geometry[0].lon === e.geometry.at(-1).lon;
  const W = (pred) => nearest(ways.filter(e => pred(e.tags || {})), e => dGeom(e.geometry, closed(e)));
  const P = (pred) => nearest(els.filter(e => e.type !== "area" && pred(e.tags || {}) && !(e.type === "way" && e.geometry)), dPt);
  const road = W(t => t.highway), river = W(t => t.waterway), water = W(t => t.natural === "water"),
        wetland = W(t => t.natural === "wetland"), coast = W(t => t.natural === "coastline");
  const town = P(t => ["city", "town"].includes(t.place)), village = P(t => t.place), hospital = P(t => t.amenity === "hospital");
  const forest = els.some(e => e.tags && (e.tags.landuse === "forest" || ["wood", "scrub"].includes(e.tags.natural)));
  const grass = els.some(e => e.tags && (e.tags.landuse === "meadow" || ["heath", "grassland"].includes(e.tags.natural)));
  const protIn = [...new Set(els.filter(e => e.type === "area").map(e => e.tags?.name).filter(Boolean))].slice(0, 3);
  const protNear = [...new Set(els.filter(e => e.type !== "area" && e.tags && (e.tags.leisure === "nature_reserve" || /protected_area|national_park/.test(e.tags.boundary || ""))).map(e => e.tags.name).filter(n => n && !protIn.includes(n)))].slice(0, 3);
  const inBox = els.some(e => e.type === "area");
  const r = o => o && { d: o.d, name: o.name, type: o.tags.highway || o.tags.waterway || o.tags.place || "" };
  return { road: r(road), river: r(river), water: r(water), wetland: r(wetland), coast: r(coast), town: r(town), village: r(village), hospital: r(hospital),
           forest, grass, protIn: inBox && !protIn.length ? ["an unnamed protected area"] : protIn, protNear };
}

// fallback: the same questions answered from the OpenFreeMap vector tiles the map has already loaded (only what's around the view)
function osmFromTiles(lat, lng) {
  const R = 6371000, kx = R * Math.cos(lat * rad) * rad, ky = R * rad, xy = c => [(c[0] - lng) * kx, (c[1] - lat) * ky];
  const seg = (x0, y0, x1, y1) => { const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy; const t = l ? Math.max(0, Math.min(1, -(x0 * dx + y0 * dy) / l)) : 0; return Math.hypot(x0 + t * dx, y0 + t * dy); };
  const inside = p => { let c = false; for (let i = 0, k = p.length - 1; i < p.length; k = i++) { const [xi, yi] = p[i], [xk, yk] = p[k]; if ((yi > 0) !== (yk > 0) && 0 < (xk - xi) * (0 - yi) / (yk - yi) + xi) c = !c; } return c; };
  const dFeat = f => {
    const g = f.geometry; if (!g) return Infinity;
    const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    if (polys.some(rings => inside(rings[0].map(xy)))) return 0;
    const lines = g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : g.type === "Point" ? [[g.coordinates]]
      : g.type === "MultiPoint" ? g.coordinates.map(c => [c]) : polys.flat();
    let best = Infinity;
    for (const ln of lines) { const p = ln.map(xy); best = Math.min(best, Math.hypot(...p[0])); for (let i = 1; i < p.length; i++) best = Math.min(best, seg(...p[i - 1], ...p[i])); }
    return best;
  };
  const q = (layer, pred) => { try { return map.querySourceFeatures("omt", { sourceLayer: layer }).filter(f => pred(f.properties || {})); } catch { return []; } };
  const nearest = (list, max = Infinity) => list.reduce((b, f) => { const d = dFeat(f); return d < max && d < (b?.d ?? Infinity) ? { d, name: f.properties["name:en"] || f.properties.name || "", type: f.properties.class || "" } : b; }, null);
  const roads = ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "service", "track"];
  const road = nearest(q("transportation", p => roads.includes(p.class)), 2000);
  const river = nearest(q("waterway", p => ["river", "stream", "canal"].includes(p.class)), 2000);
  const water = nearest(q("water", p => p.class !== "ocean"), 2000), coast = nearest(q("water", p => p.class === "ocean"), 2000);
  const wetland = nearest(q("landcover", p => p.class === "wetland"), 2000);
  const forest = !!nearest(q("landcover", p => p.class === "wood"), 1000), grass = !!nearest(q("landcover", p => p.class === "grass"), 1000);
  const town = nearest(q("place", p => ["city", "town"].includes(p.class)), 30000), village = nearest(q("place", p => ["city", "town", "village"].includes(p.class)), 30000);
  const hospital = nearest(q("poi", p => p.class === "hospital"), 30000);
  const parks = q("park", p => ["national_park", "nature_reserve", "protected_area"].includes(p.class));
  const protIn = [...new Set(parks.filter(f => dFeat(f) === 0).map(f => f.properties.name).filter(Boolean))].slice(0, 3);
  const protNear = [...new Set(parks.filter(f => dFeat(f) > 0 && dFeat(f) < 3000).map(f => f.properties.name).filter(n => n && !protIn.includes(n)))].slice(0, 3);
  if (!road && !river && !water && !town && !village) throw new Error("map data not loaded around the site");
  return { road, river, water, wetland, coast, town, village, hospital, forest, grass, protIn, protNear, partial: true };
}

// ---------- turning facts into SWOT points ----------
function rules(f) {
  const out = [], add = (cat, text, src) => out.push({ id: newId(), cat, text, src, auto: true, lng: null, lat: null });
  const { terrain: t, climate: c, future: fu, soil: s, life: l, quakes: q, osm: o } = f;
  const south = f.lat < 0, sunSide = south ? "north" : "south", tropics = Math.abs(f.lat) < 15;

  if (t) {
    const sl = Math.round(t.slope);
    if (t.slope < 2) add("S", `Almost flat ground (~${sl}% slope): simple, low-cost foundations and easy access`, "Terrain");
    else if (t.slope < 8) add("S", `Gentle slope (~${sl}%): easy to build on and drains naturally`, "Terrain");
    else if (t.slope < 15) add("O", `Moderate slope (~${sl}%): suits a split-level design that steps with the land`, "Terrain");
    else if (t.slope < 25) add("W", `Steep site (~${sl}% slope): needs cut and fill, retaining walls or a raised pole house, which costs more`, "Terrain");
    else { add("W", `Very steep site (~${sl}% slope): little level building area and difficult access`, "Terrain");
           add("T", `Landslip and erosion risk on very steep ground: get geotechnical advice`, "Terrain"); }
    if (tropics) add("O", `Near the equator the sun is high all year: put roof shade and cross-ventilation before orientation`, "Terrain");
    else if (t.slope >= 3) {
      const diff = angDiff(t.aspect, south ? 0 : 180);
      if (diff <= 50) add("S", `Ground faces the sun (${compass(t.aspect)}-facing): good winter sun for passive solar design`, "Terrain");
      else if (diff >= 130) add("W", `Ground faces away from the sun (${compass(t.aspect)}-facing): cooler and shadier, so more heating`, "Terrain");
      else add("O", `${cap(compass(t.aspect))}-facing slope: turn living areas and windows to the ${sunSide} to catch the sun`, "Terrain");
    } else add("O", `Level site: free to turn living areas to the ${sunSide} for winter sun`, "Terrain");
    if (t.rel > 0.75 && t.relief > 15) {
      add("S", `High ground (near the top of ${t.relief} m of local relief): likely views and breezes, above flood level`, "Terrain");
      add("T", `Exposed high ground: storms and strong winds hit harder, so brace the roof and shelter outdoor areas`, "Terrain");
    } else if (t.rel < 0.25 && t.relief > 10) add("W", `Low point in the landscape: runoff collects here, so plan drainage and raise floor levels`, "Terrain");
    if (t.e0 > 2500) add("W", `High altitude (${t.e0} m): cold nights, frost and possible snow loads`, "Terrain");
    if (t.e0 < 5 && o?.coast && o.coast.d < 3000) add("T", `Only ~${Math.max(0, t.e0)} m above sea level near the coast: sea-level rise and storm surge`, "Terrain");
  }

  let hotNow = null;
  if (c) {
    const r = Math.round(c.annual), hottest = Math.max(...c.tmaxM), coldest = Math.min(...c.tminM);
    hotNow = c.hotPerYr;
    if (r > 2500) add("W", `Very wet: ~${fmtInt(r)} mm of rain a year. Damp and mould risk, so raise floors and use deep eaves and big gutters`, "Climate");
    else if (r > 1500) add("W", `Wet climate (~${fmtInt(r)} mm a year): design for heavy downpours, damp-proofing and roof drainage`, "Climate");
    else if (r < 300) add("W", `Arid (~${r} mm a year): water is scarce, so plan supply, storage and drought-tolerant planting`, "Climate");
    else if (r < 600) add("W", `Dry climate (~${r} mm a year): limited rainwater, so water supply needs planning`, "Climate");
    if (r >= 250) add("O", `Rainwater harvesting: each 100 m² of roof could collect about ${fmtInt(r * 0.085)} kL a year`, "Climate");
    if (c.hotPerYr >= 30) add("W", `Hot: about ${Math.round(c.hotPerYr)} days a year above 35 °C. Needs shading, insulation and ventilation`, "Climate");
    else if (c.hotPerYr >= 3) add("W", `About ${Math.round(c.hotPerYr)} days a year above 35 °C: shade west-facing glass and outdoor areas`, "Climate");
    if (c.frostPerYr >= 15) add("W", `Cold winters: about ${Math.round(c.frostPerYr)} frosty nights a year. Insulate well and plan heating`, "Climate");
    if (coldest > 18 && r > 1200) {
      add("W", `Hot and humid all year (nights stay above ${Math.round(coldest)} °C): heat, humidity, insects and mould`, "Climate");
      add("O", `Tropical design: a raised lightweight house, wide verandas, high ceilings and breezeways for natural cooling`, "Climate");
    } else if (hottest < 30 && coldest > 3) add("S", `Mild climate (summer highs ~${Math.round(hottest)} °C, winter lows ~${Math.round(coldest)} °C): comfortable most of the year`, "Climate");
    if (c.windyPerYr >= 15) add("W", `Windy: about ${Math.round(c.windyPerYr)} days a year with winds of 50 km/h or more`, "Climate");
    add("O", `Prevailing wind from the ${compass(c.windFrom)}: use it for cross-ventilation and shelter outdoor areas from it`, "Climate");
    const wi = c.rainM.indexOf(Math.max(...c.rainM)), di = c.rainM.indexOf(Math.min(...c.rainM));
    if (c.rainM[wi] > 4 * Math.max(c.rainM[di], 8) && c.rainM[wi] > 100)
      add("O", `Strong wet season (peaks in ${MONTHS[wi]}): plan earthworks and building for the dry months around ${MONTHS[di]}`, "Climate");
  }

  const fw = f.fire;
  if (fw) {
    const fuels = fw.fuels, n = Math.round(fw.now.perYr), fuelTxt = fuels.length ? ` and ${fuels.join(", ")} nearby to burn` : "";
    if (fw.now.perYr >= 10 && fuels.length) add("T", `High bushfire risk: ~${n} fire-weather days a year (hot, dry and windy)${fuelTxt}`, "Fire");
    else if (fw.now.perYr >= 2 && fuels.length) add("T", `Bushfire risk: ~${n} fire-weather days a year${fuelTxt}`, "Fire");
    else if (fw.now.perYr >= 2) add("T", `Fire weather on ~${n} days a year: grass and garden fires are possible, so keep a cleared zone around the house`, "Fire");
    else if (fw.now.perYr < 0.5 && fuels.length) add("W", `Fuel nearby (${fuels.join(", ")}) but fire weather is rare here: a low but real fire risk in drought years`, "Fire");
    else if (fw.now.perYr < 0.5) add("S", `Low fire risk: it's rarely hot, dry and windy at the same time here`, "Fire");
    if (fw.future && fw.future.perYr - fw.now.perYr >= 1)
      add("T", `Climate change: fire-weather days rise from ~${n} to ~${Math.round(fw.future.perYr)} a year by the 2040s`, "Fire + climate projection");
    if (fw.now.perYr >= 2 && t && t.slope >= 10 && t.rel >= 0.5)
      add("T", `Fire runs faster uphill: the slope below the site would push a fire towards the house, so clear vegetation downslope`, "Fire + terrain");
    if (fw.now.perYr >= 2 && fw.now.windFrom != null)
      add("O", `Hot, dry fire winds mostly come from the ${compass(fw.now.windFrom)}: put the cleared zone, water tank and fewest windows on that side`, "Fire");
    if (fw.now.perYr >= 2 || (fw.future?.perYr ?? 0) >= 2)
      add("O", `Fire-resilient design: non-combustible cladding, ember screens, a cleared defensible zone and a firefighting water tank (check the local fire rating)`, "Fire");
  }

  if (fu) {
    let extra = "";
    if (c?.hotFuture != null && c.hotFuture - hotNow >= 1) extra = `, with roughly ${Math.round(hotNow)} → ${Math.round(c.hotFuture)} days a year above 35 °C`;
    add("T", `Climate change: about ${fu.dT >= 0 ? "+" : ""}${fu.dT.toFixed(1)} °C hotter on average by the 2040s${extra}`, "Climate projection");
    if (fu.dP < -0.08) add("T", `Climate change: about ${Math.round(-fu.dP * 100)}% less rain by the 2040s, so more drought and fire risk`, "Climate projection");
    else if (fu.dP > 0.08) add("T", `Climate change: about ${Math.round(fu.dP * 100)}% more rain by the 2040s, so heavier downpours and flooding`, "Climate projection");
    add("O", `Design for the future climate: extra insulation and shade, bigger water tanks, solar power`, "Climate projection");
  }

  if (s && s.clay != null) {
    const cl = Math.round(s.clay), sa = Math.round(s.sand ?? 0);
    if (s.clay >= 40) add("W", `Heavy clay soil (~${cl}% clay): shrinks and swells, needs engineered footings and drains poorly`, "Soil");
    else if ((s.sand ?? 0) >= 65) { add("S", `Sandy soil (~${sa}% sand): drains well and is easy to dig`, "Soil");
      add("W", `Loose sandy soil: erodes easily and may need compaction or deeper footings`, "Soil"); }
    else add("S", `Loamy soil (~${cl}% clay, ${sa}% sand): generally stable to build on and good for gardens`, "Soil");
    if (s.phh2o != null && s.phh2o < 5.5) add("W", `Acidic soil (pH ~${s.phh2o.toFixed(1)}): can attack concrete and steel, and limits some plants`, "Soil");
    if (s.phh2o != null && s.phh2o > 8.3) add("W", `Alkaline soil (pH ~${s.phh2o.toFixed(1)}): may be salty, so test for salinity`, "Soil");
  }

  if (q) {
    if (q.n >= 20 || (q.max ?? 0) >= 6.5) add("T", `Earthquake zone: ${q.n} quakes of M4.5+ within 200 km since 1975 (largest M${q.max.toFixed(1)}). Needs seismic design`, "Earthquakes");
    else if (q.n > 0) add("T", `Some earthquake activity: ${q.n} quake${q.n > 1 ? "s" : ""} of M4.5+ within 200 km since 1975 (largest M${q.max.toFixed(1)})`, "Earthquakes");
    else add("S", `Low earthquake activity: no M4.5+ quakes within 200 km since 1975`, "Earthquakes");
  }

  if (l) {
    if (l.records >= 5000) add("S", `Rich, well-recorded nature: ${fmtInt(l.records)} plant and animal sightings within ~10 km`, "Wildlife (GBIF)");
    else if (l.records < 300) add("W", `Wildlife here is poorly surveyed (only ${fmtInt(l.records)} records within ~10 km): commission a local ecology survey`, "Wildlife (GBIF)");
    for (const d of l.dangers) {
      const ex = d.short || d.examples, eg = ex.length ? `, e.g. ${ex.slice(0, 3).join(", ")}` : "";
      if (d.kind === "building") add("T", `Termites recorded nearby${eg}: use termite barriers and resistant materials`, "Wildlife (GBIF)");
      else if (d.kind === "disease") add("T", `${d.label} recorded nearby: ${d.advice || DANGER.find(x => x.label === d.label)?.advice || "take precautions"}`, "Wildlife (GBIF)");
      else if (d.kind === "marine") add("T", `${d.label} recorded in nearby sea waters${eg}: a risk for swimming, not for the house itself`, "Wildlife (GBIF)");
      else if (d.kind === "plant") add("T", `${d.label} recorded nearby${eg}`, "Plants (GBIF)");
      else add("T", `${d.label} recorded nearby${eg}`, "Wildlife (GBIF)");
    }
    if (!l.dangers.some(d => d.kind === "animal") && l.records >= 300)
      add("S", `None of the main dangerous animal groups appear in local records (that doesn't prove they're absent)`, "Wildlife (GBIF)");
    if (l.threatened.length) {
      add("O", `Habitat for threatened species (e.g. ${l.threatened.slice(0, 2).map(x => x.name).join("; ")}): design to protect and restore it`, "Wildlife (GBIF)");
      add("T", `Threatened species recorded nearby: environmental approvals and limits on clearing are likely`, "Wildlife (GBIF)");
    }
    const plants = l.groups.find(g => g.label === "Plants"), inv = l.invasive, introduced = new Set(inv?.names || []);
    const natives = (plants?.top || []).filter(n => !introduced.has((n.match(/\(([^)]+)\)$/) || [, n])[1]));
    if (natives.length) add("O", `Landscape with local plants already thriving here (e.g. ${natives.slice(0, 3).map(n => n.replace(/ \(.*\)/, "")).join(", ")})`, "Plants (GBIF)");
    if (inv && !inv.none && inv.total) {
      const kp = inv.known.filter(k => k.plant), ka = inv.known.filter(k => !k.plant), short = a => a.slice(0, 3).map(k => k.name.replace(/ \(.*\)/, "")).join(", ");
      if (kp.length) add("T", `Invasive weeds recorded nearby (e.g. ${short(kp)}): they crowd out native plants; plan weed control before planting`, "Introduced species (GBIF, GRIIS)");
      if (ka.length) add("T", `Invasive pest animals recorded nearby (e.g. ${short(ka)}): they prey on or compete with native wildlife`, "Introduced species (GBIF, GRIIS)");
      if (kp.length >= 3) add("W", `Weedy area: ${kp.length} well-known invasive weeds recorded within ~10 km, so budget for ongoing weeding`, "Introduced species (GBIF, GRIIS)");
      if (kp.length) add("O", `Replace weeds with local native plants to bring back food and shelter for native wildlife`, "Introduced species (GBIF, GRIIS)");
    }
  }

  if (o) {
    if (o.road) { if (o.road.d < 150) add("S", `Road access: ${o.road.name || "a mapped road"} is ~${dist(o.road.d)} away`, "OpenStreetMap");
                  else add("W", `Nearest road is ~${dist(o.road.d)} away: needs an access track or driveway`, "OpenStreetMap"); }
    else add("W", `No mapped road within 2 km: remote, so materials, services and emergency access are costly`, "OpenStreetMap");
    const near = [o.town, o.village].filter(Boolean).sort((a, b) => a.d - b.d)[0];
    if (o.town && o.town.d < 5000) add("S", `Close to ${o.town.name || "a town"} (~${dist(o.town.d)}): shops, schools and services`, "OpenStreetMap");
    else if (!near || near.d > 15000) {
      add("W", `Remote: ${near ? `nearest settlement is ${near.name || "a village"}, ~${dist(near.d)} away` : "no town or village within 30 km"}`, "OpenStreetMap");
      add("O", `Off-grid potential: solar power, rainwater tanks and on-site wastewater treatment`, "OpenStreetMap");
    } else if (near) add("S", `${near.name || "A settlement"} is ~${dist(near.d)} away for everyday needs`, "OpenStreetMap");
    if (!o.hospital) add("W", `No hospital within 30 km: plan for emergencies`, "OpenStreetMap");
    else if (o.hospital.d > 15000) add("W", `Nearest hospital is ~${dist(o.hospital.d)} away`, "OpenStreetMap");
    const wet = [o.river, o.water].filter(Boolean).sort((a, b) => a.d - b.d)[0];
    if (wet && wet.d < 400) {
      add("O", `${wet.name || (wet === o.river ? "A waterway" : "A lake or pond")} ~${dist(wet.d)} away: views, cooling and a natural feature to design around`, "OpenStreetMap");
      if (wet.d < 150 || (t && t.rel < 0.5)) add("T", `Flood risk from ${wet.name || "the nearby water"} (~${dist(wet.d)} away): check flood maps and keep floors well above flood level`, "OpenStreetMap + terrain");
    }
    if (o.wetland && o.wetland.d < 500) add("W", `Wetland ~${dist(o.wetland.d)} away: mosquitoes, soft ground and probably protected`, "OpenStreetMap");
    if (o.coast && o.coast.d < 2000) {
      add("O", `Coastal (~${dist(o.coast.d)} from the sea): sea views and cooling sea breezes`, "OpenStreetMap");
      add("T", `Coastal hazards: salt corrosion, storm surge, erosion and sea-level rise`, "OpenStreetMap");
    }
    if (o.forest) add("O", `Trees and bushland around the site: shade, privacy and habitat, so keep as many as you can`, "OpenStreetMap");
    if (o.protIn.length) add("T", `Inside ${o.protIn.join(", ")}: building is likely restricted and needs special permits`, "OpenStreetMap");
    else if (o.protNear.length) add("O", `Next to ${o.protNear[0]}: nature, quiet and views on the doorstep`, "OpenStreetMap");
  }
  return out;
}

// ---------- site facts (shown under the SWOT) ----------
function chart(c) {
  const W = 380, H = 120, l = 28, b = 18, top = 8, iw = W - l - 26, ih = H - b - top, maxR = Math.max(50, ...c.rainM);
  const tAll = [...c.tmaxM, ...c.tminM], tLo = Math.min(0, Math.floor(Math.min(...tAll) / 5) * 5), tHi = Math.ceil(Math.max(...tAll) / 5) * 5 + 5;
  const x = i => l + iw * (i + 0.5) / 12, yT = v => top + ih * (1 - (v - tLo) / (tHi - tLo));
  const bars = c.rainM.map((v, i) => { const h = ih * v / maxR; return `<rect x="${x(i) - 9}" y="${top + ih - h}" width="18" height="${h}" fill="#9cc3dc"/>`; }).join("");
  const line = (arr, col) => `<polyline fill="none" stroke="${col}" stroke-width="2" points="${arr.map((v, i) => `${x(i)},${yT(v)}`).join(" ")}"/>`;
  const months = "JFMAMJJASOND".split("").map((m, i) => `<text x="${x(i)}" y="${H - 5}" text-anchor="middle">${m}</text>`).join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly rainfall and temperature">
    ${bars}${line(c.tmaxM, "#ef6c4d")}${line(c.tminM, "#25344a")}${months}
    <text x="${l - 4}" y="${top + 8}" text-anchor="end">${Math.round(maxR)}</text><text x="${l - 4}" y="${top + ih}" text-anchor="end">0</text>
    <text x="${W - 22}" y="${yT(tHi) + 8}">${tHi}°</text><text x="${W - 22}" y="${yT(tLo)}">${tLo}°</text></svg>
    <div class="legend"><span><i style="background:#9cc3dc"></i>rain (mm/month)</span><span><i style="background:#ef6c4d"></i>average high</span><span><i style="background:#25344a"></i>average low</span></div>`;
}
function renderFacts(d) {
  const sec = (title, body, src) => `<details class="fact" open><summary>${title}</summary>${body}<div class="srcline">${src}</div></details>`;
  const row = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
  const fail = what => `<p class="muted">Couldn't load ${what} (the service may be busy). Run Auto SWOT again to retry.</p>`;
  let h = `<h2 class="facts-h">Site facts</h2>`;
  const t = d.terrain;
  h += sec("⛰ Terrain", t ? row("Elevation", `${t.e0} m`) + row("Slope at the site", `~${Math.round(t.slope)}%`) +
    row("Ground faces", t.slope >= 2 ? compass(t.aspect) : "flat") + row("Range within 1.5 km", `${t.lo}–${t.hi} m`) +
    row("Position", t.rel > 0.75 ? "high ground" : t.rel < 0.25 ? "low ground / valley" : "mid-slope") : fail("terrain"),
    "AWS Terrain Tiles (NASA SRTM and others), ~30 m resolution");
  const c = d.climate;
  if (c) {
    const wi = c.rainM.indexOf(Math.max(...c.rainM)), di = c.rainM.indexOf(Math.min(...c.rainM));
    h += sec(`☀ Climate (${c.years || "recent years"})`, chart(c) + row("Rain per year", `${fmtInt(c.annual)} mm`) +
      row("Wettest / driest month", `${MONTHS[wi]} (${Math.round(c.rainM[wi])} mm) / ${MONTHS[di]} (${Math.round(c.rainM[di])} mm)`) +
      row("Hottest month, average high", `${Math.max(...c.tmaxM).toFixed(1)} °C`) + row("Coldest month, average low", `${Math.min(...c.tminM).toFixed(1)} °C`) +
      row("Days above 35 °C", `${Math.round(c.hotPerYr)} a year`) + row("Frosty nights", `${Math.round(c.frostPerYr)} a year`) +
      row("Days with 50 km/h+ wind", `${Math.round(c.windyPerYr)} a year`) + row("Prevailing wind from", compass(c.windFrom)),
      "ERA5 reanalysis via Open-Meteo (about 10–25 km grid)");
  } else h += sec("☀ Climate", fail("climate data"), "Open-Meteo");
  const f = d.future;
  h += sec("🌡 Climate change", f ? row("Average temperature change", `${f.dT >= 0 ? "+" : ""}${f.dT.toFixed(1)} °C`) +
    row("Rainfall change", `${f.dP >= 0 ? "+" : ""}${Math.round(f.dP * 100)}%`) +
    (c?.hotFuture != null ? row("Days above 35 °C", `${Math.round(c.hotPerYr)} now → ~${Math.round(c.hotFuture)} a year`) : "") +
    (d.fire?.future ? row("Fire-weather days", `${Math.round(d.fire.now.perYr)} now → ~${Math.round(d.fire.future.perYr)} a year`) : "") +
    `<p class="muted">2041–2050 compared with 2005–2014, average of ${f.models.length} high-resolution climate model${f.models.length > 1 ? "s" : ""} (${esc(f.models.join(", "))}, high-emissions pathway). Treat as a direction of change, not a forecast.</p>`
    : fail("climate projections"), "CMIP6 HighResMIP via Open-Meteo climate API");
  const fw = d.fire;
  if (fw) {
    const lvl = fw.now.perYr >= 10 && fw.fuels.length ? "high" : fw.now.perYr >= 2 ? "moderate" : fw.fuels.length ? "low but real" : "low";
    h += sec("🔥 Fire", row("Overall", `<span class="tag" style="background:${lvl === "high" ? "#c0392b" : lvl === "moderate" ? "#ef6c4d" : "#86b4d3"}">${lvl}</span>`) +
      row("Fire-weather days", `${fw.now.perYr < 1 && fw.now.perYr > 0 ? "<1" : Math.round(fw.now.perYr)} a year`) +
      row("Severe fire-weather days", `${fw.now.severePerYr < 1 && fw.now.severePerYr > 0 ? "<1" : Math.round(fw.now.severePerYr)} a year`) +
      (fw.now.peakMonth != null ? row("Peak fire month", MONTHS[fw.now.peakMonth]) : "") +
      (fw.now.windFrom != null ? row("Fire winds mostly from", compass(fw.now.windFrom)) : "") +
      (fw.future ? row("By the 2040s", `~${Math.round(fw.future.perYr)} fire-weather days a year`) : "") +
      row("Fuel nearby", fw.fuels.length ? esc(fw.fuels.join(", ")) : "none mapped or recorded") +
      `<p class="muted">A fire-weather day here means 30 °C or hotter, humidity at or below 25%, wind of 20 km/h or more, and under 30 mm of rain in the month before. Severe means 35 °C+, humidity ≤ 15% and wind ≥ 30 km/h.
       It's a simple indicator, not an official fire danger or bushfire attack level (BAL) rating: check your local fire authority's maps.</p>`,
      "ERA5 daily weather via Open-Meteo; fuel from OpenStreetMap and GBIF");
  }
  const s = d.soil;
  h += sec("🟫 Soil (15–30 cm deep)", s ? row("Clay / sand / silt", `${Math.round(s.clay ?? 0)}% / ${Math.round(s.sand ?? 0)}% / ${Math.round(s.silt ?? 0)}%`) +
    (s.phh2o != null ? row("pH", s.phh2o.toFixed(1)) : "") +
    (s.offset ? `<p class="muted">The site itself is mapped as built-up, so this is the nearest estimate, ~${s.offset} m to the ${s.dir}.</p>` : "") + `<p class="muted">Modelled at 250 m. Get a geotechnical report before designing footings.</p>`
    : `<p class="muted">No soil estimate here (open water, rock, built-up land, or the service is busy).</p>`, "ISRIC SoilGrids 2.0");
  const l = d.life;
  if (l) {
    h += sec("🐾 Animals & plants within ~10 km", `<p class="muted">${fmtInt(l.records)} records in total. Lists show the most-recorded species, not every one.</p>` +
      l.groups.map(g => `<div class="grp"><b>${g.label}</b> <span class="muted">${g.count == null ? "n/a" : fmtInt(g.count) + " records"}</span>
        <div>${g.top.length ? g.top.map(esc).join(" · ") : '<span class="muted">none recorded</span>'}</div></div>`).join(""),
      "GBIF.org occurrence records (citizen science, museums, surveys)");
    h += sec("⚠ Dangerous species recorded nearby", l.dangers.length
      ? `<ul class="danger">${l.dangers.map(x => `<li><b>${esc(x.label)}</b>: ${fmtInt(x.n)} record${x.n > 1 ? "s" : ""}${x.examples.length ? `<br><span class="muted">${x.examples.map(esc).join(" · ")}</span>` : ""}</li>`).join("")}</ul>`
      : `<p>None of the listed dangerous groups appear in local records.</p>`,
      "GBIF records matched against a list of dangerous groups (venomous snakes and spiders, crocodiles, big cats, disease-carrying insects, termites, toxic plants and more). Absence of records is not proof of absence.");
    const inv = l.invasive;
    if (inv) h += sec("🌿 Introduced & invasive species", inv.none ? `<p class="muted">No national register of introduced species was found for this country on GBIF.</p>`
      : (inv.known.length ? `<ul class="danger">${inv.known.map(x => `<li><b>${esc(x.name)}</b> <span class="tag">${x.plant ? "invasive weed" : "pest animal"}</span> <span class="muted">${fmtInt(x.n)} record${x.n > 1 ? "s" : ""} within ~10 km</span></li>`).join("")}</ul>`
         : `<p>None of the well-known invasive weeds and pests appear in local records.</p>`) +
        `<p class="muted">Lists well-known invasive weeds and pest animals (Australia's Weeds of National Significance, major pest animals and IUCN's worst invasive species) where the national register marks them as introduced in ${esc(inv.country)}. Other weeds will be there too: check your council's priority weed list.</p>`,
      "GBIF records checked against the Global Register of Introduced and Invasive Species (GRIIS) for the country");
    if (l.threatened.length) h += sec("🛡 Threatened species (IUCN Red List)", `<ul class="danger">${l.threatened.map(x => `<li>${esc(x.name)} <span class="tag">${x.cat}</span></li>`).join("")}</ul>
      <p class="muted">CR = critically endangered, EN = endangered, VU = vulnerable.</p>`, "GBIF with IUCN Red List categories");
  } else h += sec("🐾 Animals & plants", fail("species records"), "GBIF.org");
  const o = d.osm;
  h += sec("🛣 Surroundings & access", o ? row("Nearest road", o.road ? `${esc(o.road.name || o.road.type)}, ${dist(o.road.d)}` : "none within 2 km") +
    row("Nearest town / city", o.town ? `${esc(o.town.name)}, ${dist(o.town.d)}` : "none within 30 km") +
    (o.village && (!o.town || o.village.d < o.town.d) ? row("Nearest village", `${esc(o.village.name)}, ${dist(o.village.d)}`) : "") +
    row("Nearest hospital", o.hospital ? `${esc(o.hospital.name || "hospital")}, ${dist(o.hospital.d)}` : "none within 30 km") +
    row("Nearest river / creek", o.river ? `${esc(o.river.name || o.river.type)}, ${dist(o.river.d)}` : "none within 2 km") +
    row("Nearest lake / pond", o.water ? `${esc(o.water.name || "unnamed")}, ${dist(o.water.d)}` : "none within 2 km") +
    (o.wetland ? row("Wetland", dist(o.wetland.d)) : "") + (o.coast ? row("Coast", dist(o.coast.d)) : "") +
    row("Trees / bushland within 1 km", o.forest ? "yes" : "none mapped") +
    row("Protected areas", o.protIn.length ? "site is inside: " + esc(o.protIn.join(", ")) : o.protNear.length ? "within 3 km: " + esc(o.protNear.join(", ")) : "none mapped within 3 km")
    : fail("map data"), o?.partial ? "© OpenStreetMap contributors, read from the map tiles on screen because the Overpass servers were busy (only nearby features; distant towns and hospitals may be missed)."
      : "© OpenStreetMap contributors via Overpass API. Remote areas are often only partly mapped.");
  const q = d.quakes;
  h += sec("🌐 Earthquakes", q ? row("M4.5+ within 200 km since 1975", fmtInt(q.n)) + (q.max != null ? row("Largest", `M${q.max.toFixed(1)}${q.year ? ` (${q.year})` : ""}<br><span class="muted">${esc(q.where)}</span>`) : "")
    : fail("earthquake data"), "USGS earthquake catalogue");
  return h;
}

// ---------- run the analysis ----------
async function analyse(lng, lat) {
  swot.site = { lng, lat, name: "", elev: null };
  swot.items = swot.items.filter(i => !i.auto);
  swot.report = null; save(); popup?.remove();
  busy = Object.fromEntries(Object.keys(STEPS).map(k => [k, "…"]));
  refresh(); openReport();
  const run = (k, p) => p.then(v => { busy[k] = "✓"; renderProgress(); return v; }, err => { busy[k] = "✗"; renderProgress(); console.warn("Auto SWOT:", k, err); return null; });
  const [place, terrain, climate, future, soil, life, quakes, osm] = await Promise.all([
    run("place", getPlace(lat, lng)), run("terrain", getTerrain(lat, lng)), run("climate", getClimate(lat, lng)), run("future", getFuture(lat, lng)),
    run("soil", getSoil(lat, lng)), run("life", getLife(lat, lng)), run("quakes", getQuakes(lat, lng)), run("osm", getOSM(lat, lng))]);
  if (swot.site?.lng !== lng || swot.site?.lat !== lat) return;   // another site was picked meanwhile
  const near = osm && [osm.town, osm.village].filter(Boolean).sort((a, b) => a.d - b.d)[0];
  swot.site.name = place || (near?.name ? `Near ${near.name}` : "Selected site");
  swot.site.elev = terrain?.e0 ?? null;
  if (!lastPlace) lastPlace = swot.site.name;
  let fire = null;
  if (climate?.daily) {
    const fuels = [];
    if (osm?.forest) fuels.push("forest or bushland");
    if (life?.fireVeg > 20) fuels.push("eucalypts or pines");
    if (osm?.grass) fuels.push("grassland or heath");
    fire = { now: fireWeather(climate.daily), future: future ? fireWeather(climate.daily, future.dT) : null, fuels };
    if (future) climate.hotFuture = climate.daily.tmax.filter(v => v != null && v + future.dT >= 35).length / (climate.daily.time.length / 365.25);
    delete climate.daily;   // the daily series are only needed for these sums; keep the saved data small
  }
  const facts = { lat, lng, terrain, climate, future, fire, soil, life, quakes, osm };
  swot.items.push(...rules(facts));
  swot.report = { data: facts };
  busy = null; save(); refresh();
}

// ---------- saved image: pins on the map plus a SWOT sheet beside it ----------
function wrap(g, text, w) {
  const words = String(text).split(/\s+/), lines = []; let cur = "";
  for (const wd of words) { const t = cur ? cur + " " + wd : wd; if (g.measureText(t).width > w && cur) { lines.push(cur); cur = wd; } else cur = t; }
  if (cur) lines.push(cur); return lines;
}
window.swotCompose = function (img, mapH, u, opts) {
  if (!swot.items.length && !swot.site) return img;
  const g0 = img.getContext("2d"), c = codes(), font = (wt, px) => `${wt} ${px * u}px "Segoe UI", Arial, sans-serif`;
  const inMap = p => p.x >= 0 && p.y >= 0 && p.x * u <= img.width && p.y * u <= mapH;
  // pins
  if (swot.site) { const p = map.project([swot.site.lng, swot.site.lat]); if (inMap(p)) {
    g0.beginPath(); g0.arc(p.x * u, p.y * u, 13 * u, 0, 7); g0.fillStyle = "#1f2328"; g0.fill(); g0.lineWidth = 2.5 * u; g0.strokeStyle = "#fff"; g0.stroke();
    g0.fillStyle = "#fff"; g0.font = font(700, 15); g0.textAlign = "center"; g0.textBaseline = "middle"; g0.fillText("⌂", p.x * u, p.y * u + u); } }
  for (const it of swot.items) {
    if (it.lng == null) continue; const p = map.project([it.lng, it.lat]); if (!inMap(p)) continue;
    g0.beginPath(); g0.arc(p.x * u, p.y * u, 12 * u, 0, 7); g0.fillStyle = CAT[it.cat].color; g0.fill(); g0.lineWidth = 2 * u; g0.strokeStyle = "#fff"; g0.stroke();
    g0.fillStyle = "#fff"; g0.font = font(700, 10.5); g0.textAlign = "center"; g0.textBaseline = "middle"; g0.fillText(c[it.id], p.x * u, p.y * u + 0.5 * u);
  }
  g0.textAlign = "left"; g0.textBaseline = "alphabetic";
  if (opts && opts.pinsOnly) return img;                // a sheet at a fixed paper size: pins only, no side sheet
  const shown = k => swot.items.filter(i => i.cat === k && (i.text.trim() || i.lng != null));
  if (!ORDER.some(k => shown(k).length)) return img;
  // sheet layout: one column, or two (S+W | O+T) when one would be much taller than the map image
  const colW = 440 * u, pad = 26 * u, textW = colW - pad * 2 - 30 * u;
  const meas = document.createElement("canvas").getContext("2d");
  const groupH = k => {
    meas.font = font(400, 12);
    const items = shown(k);
    return 62 * u + (items.length ? items.reduce((h, it) => h + wrap(meas, (it.lng != null ? c[it.id] + "  " : "") + (it.text || "…"), textW).length * 16 * u + 7 * u, 0) : 20 * u) + 14 * u;
  };
  const headH = 78 * u, footH = 40 * u, gh = Object.fromEntries(ORDER.map(k => [k, groupH(k)]));
  const oneH = headH + ORDER.reduce((a, k) => a + gh[k], 0) + footH;
  const two = oneH > img.height * 1.25;
  const cols = two ? [["S", "W"], ["O", "T"]] : [ORDER];
  const sheetW = colW * cols.length + pad * (cols.length - 1) * 0.3;
  const sheetH = Math.max(...cols.map((col, i) => (i === 0 ? headH : headH) + col.reduce((a, k) => a + gh[k], 0))) + footH;
  const out = document.createElement("canvas");
  out.width = Math.round(img.width + sheetW); out.height = Math.round(Math.max(img.height, sheetH));
  const g = out.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, out.width, out.height);
  g.drawImage(img, 0, 0);
  g.fillStyle = "#3d6b7a"; g.fillRect(img.width, 0, 2 * u, out.height);
  const X0 = img.width + 2 * u;
  // heading
  g.fillStyle = "#25344a"; g.font = font(800, 22); g.fillText("SWOT ANALYSIS", X0 + pad, 40 * u);
  g.fillStyle = "#555"; g.font = font(400, 12);
  const sub = swot.site ? `${swot.site.name || "Selected site"} · ${fmtLL(swot.site.lat, swot.site.lng)}` : (lastPlace || "Site analysis");
  g.fillText(sub.length > 70 * cols.length ? sub.slice(0, 70 * cols.length - 1) + "…" : sub, X0 + pad, 60 * u);
  cols.forEach((col, ci) => {
    let y = headH; const x = X0 + ci * (colW + pad * 0.3) + pad;
    for (const k of col) {
      const C = CAT[k];
      g.beginPath(); g.arc(x + 20 * u, y + 20 * u, 20 * u, 0, 7); g.fillStyle = C.color; g.fill();
      g.fillStyle = "#fff"; g.font = font(800, 24); g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(k, x + 20 * u, y + 21 * u);
      g.textAlign = "left"; g.textBaseline = "alphabetic";
      g.fillStyle = C.color; g.font = font(800, 16); g.fillText(C.name.toUpperCase(), x + 52 * u, y + 17 * u);
      g.fillStyle = "#333"; g.font = font(600, 11); g.fillText(C.sub, x + 52 * u, y + 34 * u);
      y += 62 * u;
      const items = shown(k);
      if (!items.length) { g.fillStyle = "#999"; g.font = font(400, 12); g.fillText("(none yet)", x + 30 * u, y + 2 * u); y += 20 * u; }
      for (const it of items) {
        g.font = font(400, 12);
        const lines = wrap(g, (it.lng != null ? c[it.id] + "  " : "") + (it.text || "…"), textW);
        g.fillStyle = C.color; g.font = font(700, 13); g.fillText("+", x + 8 * u, y + 2 * u);
        lines.forEach((ln, i) => {
          g.font = font(400, 12); g.fillStyle = "#1f2328";
          if (i === 0 && it.lng != null) { const code = c[it.id]; g.font = font(700, 12); g.fillStyle = C.color; g.fillText(code, x + 30 * u, y + 2 * u);
            const w = g.measureText(code + "  ").width; g.font = font(400, 12); g.fillStyle = "#1f2328"; g.fillText(ln.slice(code.length).trimStart(), x + 30 * u + w, y + 2 * u); }
          else g.fillText(ln, x + 30 * u, y + 2 * u);
          y += 16 * u;
        });
        y += 7 * u;
      }
      y += 14 * u;
    }
  });
  g.fillStyle = "#888"; g.font = font(400, 9.5);
  g.fillText("Indicative desktop analysis from open data (Terrain Explorer). Verify on site.", X0 + pad, out.height - 16 * u);
  return out;
};

window.teData = { getJSON, getPlace, getClimate };   // shared with the seasons wheel
window.swotAnalyse = analyse;   // handy from the console: swotAnalyse(lng, lat)
refresh();
})();
