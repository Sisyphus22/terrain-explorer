// Seasons wheel for Terrain Explorer
// Click anywhere on Earth and get a round, painted calendar of the place: which animals and plants are
// recorded in which months (GBIF), its rain, temperatures (Open-Meteo) and day length (worked out here).
// Species in wheel/index.json have a painting of their own; all others show a credited open-licence photo.
// Uses globals from the other scripts: map, lastPlace, teData (swot.js).
(() => {
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MON = MONTHS.map(m => m.slice(0, 3));
const DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rad = Math.PI / 180, fmtInt = n => Math.round(n).toLocaleString("en");
const fmtLL = (lat, lng) => `${Math.abs(lat).toFixed(3)}°${lat < 0 ? "S" : "N"}, ${Math.abs(lng).toFixed(3)}°${lng < 0 ? "W" : "E"}`;
const SLOTS = 14, GBIF = "https://api.gbif.org/v1/", INAT = "https://api.inaturalist.org/v1/";
// keys: GBIF's numbers for the group; top: how many of the most recorded to look at; want: places on the wheel
const GROUPS = [
  { id: "bird",    label: "Bird",              keys: [212],                          top: 20, want: 4 },
  { id: "mammal",  label: "Mammal",            keys: [359],                          top: 12, want: 3 },
  { id: "reptile", label: "Reptile",           keys: [11592253, 11418114, 11493978], top: 8,  want: 2 },
  { id: "frog",    label: "Frog or salamander", keys: [131],                         top: 5,  want: 1 },
  { id: "insect",  label: "Insect",            keys: [216],                          top: 12, want: 2 },
  { id: "plant",   label: "Plant",             keys: [6],                            top: 14, want: 2 },
];
const SKIP = new Set(["Homo sapiens", "Canis familiaris", "Felis catus", "Bos taurus", "Ovis aries", "Equus caballus", "Equus asinus", "Gallus gallus", "Canis lupus familiaris", "Capra hircus", "Mus musculus", "Rattus rattus", "Rattus norvegicus"]);

// ---------- window ----------
const box = document.createElement("div");
box.id = "wheelBox"; box.hidden = true; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Seasons wheel");
box.innerHTML = `
  <div class="wh-bar">
    <button class="btn" id="whSeasons" title="Type in the seasons local people use">✎ Local seasons</button>
    <button class="btn" id="whSave" title="Download the wheel as a picture">⬇ Save picture</button>
    <button id="whClose" title="Close (Esc)" aria-label="Close">×</button>
  </div>
  <div id="whStage"></div>
  <aside id="whCard" hidden></aside>
  <form id="whForm" hidden>
    <b>Local seasons</b>
    <p>Many First Nations peoples have their own seasons, and they belong to their own Country. Look up the calendar for this place, type it in, and say where it came from.</p>
    <p class="wh-eg">One season on each line: name, first month - last month</p>
    <textarea id="whLines" rows="7" placeholder="Name of season, Dec - Jan&#10;Name of season, Feb - Mar"></textarea>
    <input id="whSource" placeholder="Whose seasons, and where you found them">
    <p id="whErr" role="alert"></p>
    <div><button type="submit" class="btn">Use these</button><button type="button" class="btn" id="whReset">Back to usual seasons</button><button type="button" class="btn" id="whCancel">Cancel</button></div>
  </form>`;
document.body.appendChild(box);
let armed = false, state = null, run = 0;

function arm(on) {
  armed = on;
  $("wheelBtn").classList.toggle("on", on);
  map.getCanvasContainer().classList.toggle("arming", on);
  $("wheelHint").textContent = on ? "Now click any place on the map (Esc to cancel)." : "A round, painted calendar of any place's animals, plants and weather.";
}
$("wheelBtn").addEventListener("click", () => {
  const on = !armed;
  if (on) ["swotDisarm", "drawDisarm", "sectionDisarm"].forEach(f => window[f]?.());   // one map tool at a time
  arm(on);
});
// picking any other tool puts this one away first
document.addEventListener("click", e => {
  const b = e.target.closest?.("button"); if (armed && b && b.id !== "wheelBtn" && !b.closest(".maplibregl-ctrl")) arm(false);
}, true);
map.on("click", e => {
  if (!armed || e.originalEvent.target.closest?.(".swot-pin,.site-pin,.maplibregl-popup")) return;
  arm(false); open(e.lngLat.wrap().lat, e.lngLat.wrap().lng);
});
function close() { box.hidden = true; run++; $("whForm").hidden = true; $("wheelBtn").focus(); }
$("whClose").addEventListener("click", close);
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if (armed) arm(false);
  else if (!$("whForm").hidden) $("whForm").hidden = true;
  else if (!box.hidden) close();
});

// ---------- finding out about the place ----------
async function pool(list, n, fn) {
  const out = Array(list.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k], k).catch(() => null); } }));
  return out;
}
const facet = (j, name) => j.facets.find(f => f.field === name)?.counts.map(c => [+c.name, c.count]) || [];
// living things out in the wild only: no fossils (London has lions!) and no zoo animals
const ALIVE = ["HUMAN_OBSERVATION", "MACHINE_OBSERVATION", "OBSERVATION", "OCCURRENCE", "PRESERVED_SPECIMEN", "MATERIAL_SAMPLE"].map(b => "&basisOfRecord=" + b).join("");
// a painted species may jump the queue only where it is really seen, not after a few odd records
const regular = (n, list) => n >= 200 || (n >= 8 && n >= 0.01 * list[0][1]);
function boxAround(lat, lng, r) {
  const rl = Math.min(r / Math.max(Math.cos(lat * rad), 0.15), 8), lo = v => Math.max(-180, Math.min(180, v)).toFixed(3);
  return `decimalLatitude=${Math.max(-90, lat - r).toFixed(3)},${Math.min(90, lat + r).toFixed(3)}&decimalLongitude=${lo(lng - rl)},${lo(lng + rl)}&occurrenceStatus=PRESENT&hasGeospatialIssue=false${ALIVE}`;
}
const byMonth = pairs => { const a = Array(12).fill(0); pairs.forEach(([m, n]) => { a[m - 1] = n; }); return a; };

// People record more in some months than others, so a species is compared with everything recorded in its group
// that month. A little of the yearly average is mixed in, so that a handful of records can't make a peak.
function pattern(own, all) {
  const N = own.reduce((a, b) => a + b, 0), T = all.reduce((a, b) => a + b, 0) || 1;
  const share = own.map((n, i) => (n + 0.5 * N / 12 + 0.5) / (all[i] + 0.5 * T / 12 + 0.5 * T / (N || 1)));
  const soft = share.map((v, i) => 0.2 * share[(i + 11) % 12] + 0.6 * v + 0.2 * share[(i + 1) % 12]), mx = Math.max(...soft);
  return soft.map(v => v / mx);
}

// GBIF is free and asks people to go slowly: when it says so, wait a little and ask again
async function ask(path) {
  for (const wait of [0, 2, 5, 12]) {
    if (wait) await new Promise(r => setTimeout(r, wait * 1000));
    try { return await window.teData.getJSON(GBIF + path, {}, 40000, false); } catch (err) { if (!/429|50\d/.test(err.message) || wait === 12) throw err; }
  }
}
async function getSpecies(lat, lng, tell) {
  // trees are planted far from home, in parks and gardens: a painting only goes first where its tree grows wild
  const wild = ([w, s, e, n]) => lng >= w && lng <= e && lat >= s && lat <= n;
  const art = Object.fromEntries(Object.entries(await artIndex()).filter(([, a]) => !a.home || wild(a.home)));
  let where, groups, reach;
  for (reach of [0.25, 1, 2.5]) {         // empty places need a wider look
    where = boxAround(lat, lng, reach);
    groups = await pool(GROUPS, 3, async g => {
      const j = await ask(`occurrence/search?${where}&${g.keys.map(k => "taxonKey=" + k).join("&")}&limit=0&facet=month&facet=speciesKey&facetLimit=80`);
      return { ...g, all: byMonth(facet(j, "MONTH")), list: facet(j, "SPECIES_KEY") };
    });
    if (groups.every(g => !g)) throw new Error("no answer from GBIF");
    if (groups.reduce((n, g) => n + (g ? g.list.filter(s => s[1] >= 8).length : 0), 0) >= 24) break;
  }
  tell("Working out who is here in which month…");
  // one question for each month gives every species' year at once
  const keys = GROUPS.flatMap(g => g.keys).map(k => "taxonKey=" + k).join("&");
  const year = await pool(MONTHS, 3, async (_, m) => new Map(facet(await ask(`occurrence/search?${where}&${keys}&month=${m + 1}&limit=0&facet=speciesKey&facetLimit=1000`), "SPECIES_KEY")));
  if (year.some(y => !y)) throw new Error("GBIF left out a month");
  const list = groups.filter(Boolean).flatMap(g => g.list.filter(([k, n], i) => n >= 3 && (i < g.top || (art[k] && regular(n, g.list)))).map(([key, n]) => {
    const own = year.map(y => y.get(key) || 0), N = own.reduce((a, b) => a + b, 0); if (N < 3) return null;
    const share = pattern(own, g.all), peak = share.indexOf(1);
    return { key, n, g, own, share, peak, calm: Math.min(...share) > 0.55, burst: Math.max(...own) / N > 0.6 };
  })).filter(Boolean);
  // nearly everything in one month is either a short season or a single survey: it counts only if it came back in several years
  let chosen = choose(list, art);
  for (let k = 0; k < 4; k++) {
    const doubt = chosen.filter(s => s.burst); if (!doubt.length) break;
    await pool(doubt, 3, async s => {
      const y = facet(await ask(`occurrence/search?${where}&speciesKey=${s.key}&month=${s.own.indexOf(Math.max(...s.own)) + 1}&limit=0&facet=year&facetLimit=20`), "YEAR");
      s.burst = false; s.drop = y.length < 4;
    });
    doubt.forEach(s => { if (s.burst) s.drop = true; });
    chosen = choose(list.filter(s => !s.drop), art);
  }
  // choose again without the ones that turned out to have no picture
  return { chosen: chosen.filter(s => !s.burst), reach, without: bad => choose(list.filter(s => !s.drop && !s.burst && !bad.has(s.key)), art) };
}

// a mix of groups, spread over the year, and painted ones first (a star, such as the wedge-tailed eagle, before commoner ones)
function choose(list, art) {
  const left = new Set(list), months = Array(12).fill(0), out = [];
  const worth = s => Math.log10(s.n + 1) + (art[s.key] ? 3 : 0) + (art[s.key]?.star ? 2 : 0) + (s.calm ? 0 : 0.7) - 1.6 * months[s.peak] - 0.3 * (months[(s.peak + 1) % 12] + months[(s.peak + 11) % 12]);
  const take = from => {
    const best = from.sort((a, b) => worth(b) - worth(a))[0];
    if (!best) return false;
    left.delete(best); months[best.peak]++; out.push(best); return true;
  };
  for (let round = 0; round < 5; round++) for (const g of GROUPS) if (round <= g.want && out.length < SLOTS) take([...left].filter(s => art[s.key] && s.g.id === g.id));
  const has = g => out.filter(s => s.g.id === g.id).length;
  for (let round = 0; round < 4; round++) for (const g of GROUPS) if (has(g) < Math.min(round + 1, g.want) && out.length < SLOTS) take([...left].filter(s => s.g.id === g.id));
  while (out.length < SLOTS && take([...left]));
  return out;
}

let artList = null;
function artIndex() {
  return artList ||= fetch("wheel/index.json?v=3").then(r => r.ok ? r.json() : {}).catch(() => ({}));
}
const FREE = ["cc0", "cc-by", "cc-by-sa", "cc-by-nc", "cc-by-nc-sa"];
// name and picture of one species
async function dress(s) {
  const art = (await artIndex())[s.key], get = window.teData.getJSON;
  if (art) return { ...s, sci: art.sci, name: art.name, img: "wheel/" + art.file, painted: true, by: art.by, credit: art.credit, page: art.page, ratio: art.ratio };
  const sp = await ask(`species/${s.key}`), sci = sp.canonicalName || sp.species;
  if (!sci || SKIP.has(sci)) return null;
  const found = (await get(`${INAT}taxa?q=${encodeURIComponent(sci)}&rank=species&per_page=3`, {}, 20000).catch(() => null))?.results || [];
  const t = found.find(x => x.name === sci) || found.find(x => x.matched_term === sci);
  let photo = t?.default_photo;
  if (t && !FREE.includes(photo?.license_code)) {
    const more = await get(`${INAT}taxa/${t.id}`, {}, 20000).catch(() => null);
    photo = more?.results?.[0]?.taxon_photos?.map(p => p.photo).filter(p => FREE.includes(p.license_code)).sort((a, b) => FREE.indexOf(a.license_code) - FREE.indexOf(b.license_code))[0];
  }
  const name = t?.preferred_common_name || (sp.vernacularName || "").split(",")[0] || sci;
  return { ...s, sci, name: name[0].toUpperCase() + name.slice(1), img: photo?.medium_url || photo?.url?.replace("square", "medium") || null, credit: photo?.attribution || "", page: t ? `https://www.inaturalist.org/taxa/${t.id}` : `https://www.gbif.org/species/${s.key}` };
}
// pictures go into the drawing itself, so that it can be saved as one file
async function inline(url) {
  const b = await (await fetch(url)).blob();
  return await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
}

// hours of daylight in the middle of each month
function dayLength(lat) {
  return MONTHS.map((_, m) => {
    const n = Math.round(30.44 * m + 15), d = 23.44 * rad * Math.sin(2 * Math.PI * (284 + n) / 365);
    const c = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(d)) / (Math.cos(lat * rad) * Math.cos(d));
    return c <= -1 ? 24 : c >= 1 ? 0 : 2 * Math.acos(c) / rad / 15;
  });
}

// ---------- seasons ----------
// { name, from, len } with months 0–11
function usualSeasons(lat, climate) {
  if (Math.abs(lat) < 23.44 && climate) {
    const r = climate.rainM, mean = climate.annual / 12, wet = r.map(v => v > mean);
    if (Math.max(...r) > 2.5 * Math.max(Math.min(...r), 1) && climate.annual > 150) {
      const out = []; let start = wet.findIndex((w, i) => w !== wet[(i + 11) % 12]);
      for (let i = 0; i < 12;) { let k = 1; while (i + k < 12 && wet[(start + i + k) % 12] === wet[(start + i) % 12]) k++; out.push({ name: wet[(start + i) % 12] ? "Wetter months" : "Drier months", from: (start + i) % 12, len: k }); i += k; }
      if (out.length <= 4) return out;
    }
    if (Math.max(...climate.tmaxM) - Math.min(...climate.tmaxM) < 6) return [{ name: "Warm all year, little change between months", from: 0, len: 12 }];
  }
  const names = lat < 0 ? ["Summer", "Autumn", "Winter", "Spring"] : ["Winter", "Spring", "Summer", "Autumn"];
  return names.map((name, i) => ({ name, from: (11 + 3 * i) % 12, len: 3 }));
}
const seasonKey = s => `terrain-explorer-seasons:${s.lat.toFixed(1)},${s.lng.toFixed(1)}`;
function ownSeasons(s) { try { const v = JSON.parse(localStorage.getItem(seasonKey(s))); return v && Array.isArray(v.list) && v.list.length ? v : null; } catch { return null; } }
function readSeasons(text) {
  const month = t => MON.findIndex(m => t.trim().toLowerCase().startsWith(m.toLowerCase()));
  return text.split("\n").map(l => l.trim()).filter(Boolean).map(l => {
    const m = l.match(/^(.+?)[,:]\s*([A-Za-z]+)\s*(?:(?:-|–|—|to)\s*([A-Za-z]+))?\s*$/), a = m ? month(m[2]) : -1, b = m ? month(m[3] || m[2]) : -1;
    if (a < 0 || b < 0) throw new Error(`I couldn't read this line: “${l}”. Write it like: Name, Dec - Jan`);
    return { name: m[1].trim().slice(0, 60), from: a, len: (b - a + 12) % 12 + 1 };
  });
}
$("whSeasons").addEventListener("click", () => {
  if (!state) return;
  const own = ownSeasons(state);
  $("whLines").value = own ? own.list.map(s => `${s.name}, ${MON[s.from]} - ${MON[(s.from + s.len - 1) % 12]}`).join("\n") : "";
  $("whSource").value = own?.source || ""; $("whErr").textContent = ""; $("whCard").hidden = true; $("whForm").hidden = false; $("whLines").focus();
});
$("whCancel").addEventListener("click", () => { $("whForm").hidden = true; });
$("whReset").addEventListener("click", () => { try { localStorage.removeItem(seasonKey(state)); } catch {} $("whForm").hidden = true; draw(); });
$("whForm").addEventListener("submit", e => {
  e.preventDefault();
  try {
    const list = readSeasons($("whLines").value); if (!list.length) throw new Error("Type at least one season first.");
    const source = $("whSource").value.trim(); if (!source) throw new Error("Please say whose seasons these are and where you found them.");
    localStorage.setItem(seasonKey(state), JSON.stringify({ list, source })); $("whForm").hidden = true; draw();
  } catch (err) { $("whErr").textContent = err.message; }
});

// ---------- drawing ----------
// Everything is measured from the middle of the wheel. January starts at the top and the year runs clockwise.
const V = 800, R = { mid: 232, ring0: 262, ring1: 318, sea0: 322, sea1: 352, art: 574 };
const ang = m => (m * 30 - 90) * rad;                            // m: months since 1 January, 0–12
const pt = (r, m) => [r * Math.cos(ang(m)), r * Math.sin(ang(m))];
const P = (r, m) => pt(r, m).map(v => v.toFixed(1)).join(" ");
const band = (r0, r1, a, b) => `M${P(r0, a)}L${P(r1, a)}A${r1} ${r1} 0 ${b - a > 6 ? 1 : 0} 1 ${P(r1, b)}L${P(r0, b)}A${r0} ${r0} 0 ${b - a > 6 ? 1 : 0} 0 ${P(r0, a)}Z`;
// colours of the southern year, January first; the north gets them half a year later
const YEAR = ["#f4583f", "#f7893b", "#eda52f", "#cf7a35", "#a9487a", "#6c4fa6", "#3f63b8", "#2f8fc0", "#2fae9b", "#63b85a", "#b4c83c", "#f5b93a"];
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function colourAt(m, south, light = 0) {
  const x = ((m - 0.5 + (south ? 0 : 6)) % 12 + 12) % 12, i = Math.floor(x), f = x - i, a = hex(YEAR[i]), b = hex(YEAR[(i + 1) % 12]);
  return `rgb(${a.map((v, k) => Math.round((v + (b[k] - v) * f) * (1 - light) + 255 * light)).join(",")})`;
}
// a smooth closed line through twelve points
function loop(radii) {
  const p = radii.map((r, i) => pt(r, i + 0.5)), n = p.length, f = v => v.toFixed(1);
  return `M${p[0].map(f).join(" ")}` + p.map((a, i) => {
    const z = p[(i + n - 1) % n], b = p[(i + 1) % n], c = p[(i + 2) % n];
    return `C${f(a[0] + (b[0] - z[0]) / 6)} ${f(a[1] + (b[1] - z[1]) / 6)} ${f(b[0] - (c[0] - a[0]) / 6)} ${f(b[1] - (c[1] - a[1]) / 6)} ${f(b[0])} ${f(b[1])}`;
  }).join("") + "Z";
}
function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// words that follow a circle, turned over in the lower half so that they're never upside down
function onCircle(id, text, r, a, b, cls, size) {
  const mid = ((a + b) / 2 % 12 + 12) % 12, under = mid > 3 && mid < 9, rr = under ? r + size * 0.36 : r - size * 0.36;
  const room = (b - a) * 30 * rad * r - 10, fits = Math.max(0.55, Math.min(1, room / (text.length * size * 0.56)));
  const d = b - a >= 11.9 ? 11.9 : b - a, s0 = b - a >= 11.9 ? a + 0.05 : a;
  const path = under ? `M${P(rr, s0 + d)}A${rr} ${rr} 0 ${d > 6 ? 1 : 0} 0 ${P(rr, s0)}` : `M${P(rr, s0)}A${rr} ${rr} 0 ${d > 6 ? 1 : 0} 1 ${P(rr, s0 + d)}`;
  return `<path id="${id}" d="${path}" fill="none"/><text class="${cls}" font-size="${(size * fits).toFixed(1)}"><textPath href="#${id}" startOffset="50%" text-anchor="middle">${esc(text)}</textPath></text>`;
}

// stems, leaves and dots growing out of the ring, in the colours of the month
function garden(rnd, south) {
  let s = "";
  for (let i = 0; i < 210; i++) {
    const m = (i + rnd()) / 210 * 12, h = 22 + rnd() * rnd() * 92, r0 = R.sea1 + 3, lean = (rnd() - 0.5) * 0.34, c = colourAt(m + (rnd() - 0.5) * 1.2, south, rnd() * 0.25);
    s += `<path d="M${P(r0, m)}Q${P(r0 + h * 0.6, m + lean * 0.2)} ${P(r0 + h, m + lean)}" stroke="${c}" stroke-width="${(0.8 + rnd() * 1.3).toFixed(1)}" fill="none" opacity=".75"/>`;
    const kind = rnd();
    if (kind < 0.4) { const [x, y] = pt(r0 + h, m + lean); s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(1.6 + rnd() * 3.4).toFixed(1)}" fill="${c}" opacity=".85"/>`; }
    else if (kind < 0.8) for (let k = 0; k < 3; k++) {
      const q = 0.4 + k * 0.22, u = 1 - q, [x, y] = pt(r0 + 2 * u * q * h * 0.6 + q * q * h, m + 2 * u * q * lean * 0.2 + q * q * lean), turn = (m + lean) * 30 - 90 + (k % 2 ? 42 : -42), L = 4.5 + h * 0.07, lx = x + Math.cos(turn * rad) * L, ly = y + Math.sin(turn * rad) * L;
      s += `<ellipse cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" rx="${L.toFixed(1)}" ry="${(L * 0.38).toFixed(1)}" transform="rotate(${turn.toFixed(0)} ${lx.toFixed(1)} ${ly.toFixed(1)})" fill="${c}" opacity=".72"/>`;
    }
  }
  return s;
}

// from the middle out: sun rays as long as the day, a band from the coldest night to the hottest day, and rain falling in from the ring
function middle(c, lat) {
  const day = dayLength(lat), ray = h => 32 + h * 2.2, RT0 = 98, RT1 = 182, sky = 254;
  let s = `<circle r="${R.ring0 - 4}" fill="url(#whSky)"/>`;
  s += day.map((h, m) => {
    const tip = (w, r) => P(r, m + 0.5 + w);
    return `<path d="M${tip(-0.34, 30)}Q${tip(-0.36, ray(h) * 0.9)} ${tip(0, ray(h))}Q${tip(0.36, ray(h) * 0.9)} ${tip(0.34, 30)}Z" fill="url(#whRay)"><title>${MONTHS[m]}: ${h.toFixed(1)} hours of daylight</title></path>`;
  }).join("") + `<circle r="31" fill="#ffc93c"/><circle r="31" fill="url(#whSunny)"/>`;
  if (!c) return s + `<text class="wh-note" y="134">The weather service didn't answer.</text><text class="wh-note" y="152">Close the wheel and try again later.</text>`;
  const top = Math.max(60, ...c.rainM), rRain = v => sky - Math.sqrt(v / top) * 56;
  s += c.rainM.map((v, m) => {
    const r = rRain(v), k = Math.min(12, (sky - r) * 0.45);
    return `<path d="M${P(sky, m + 0.07)}L${P(r + k, m + 0.09)}Q${P(r, m + 0.1)} ${P(r, m + 0.22)}A${r} ${r} 0 0 1 ${P(r, m + 0.78)}Q${P(r, m + 0.9)} ${P(r + k, m + 0.91)}L${P(sky, m + 0.93)}A${sky} ${sky} 0 0 0 ${P(sky, m + 0.07)}Z" fill="url(#whRain)"><title>${MONTHS[m]}: ${Math.round(v)} mm of rain</title></path>`
      + (sky - r > 22 ? onCircle("whr" + m, String(Math.round(v)), sky - 11, m, m + 1, "wh-mm", 12) : "");
  }).join("");
  const all = [...c.tmaxM, ...c.tminM], lo = Math.floor(Math.min(0, ...all) / 10) * 10, hi = Math.ceil(Math.max(30, ...all) / 10) * 10, rT = v => RT0 + (v - lo) / (hi - lo) * (RT1 - RT0);
  const stop = (t, col) => `<stop offset="${(rT(Math.max(lo, Math.min(hi, t))) / RT1).toFixed(3)}" stop-color="${col}"/>`;
  s += `<defs><radialGradient id="whHeat" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${RT1}">${stop(-25, "#7b6fd0")}${stop(0, "#5aa9e6")}${stop(10, "#7fd0b0")}${stop(18, "#ffe08a")}${stop(26, "#ff9f4a")}${stop(36, "#ef4f3c")}</radialGradient></defs>`;
  s += `<path d="${loop(c.tmaxM.map(rT))} ${loop(c.tminM.map(rT))}" fill="url(#whHeat)" fill-rule="evenodd"/><path d="${loop(c.tmaxM.map(rT))}" class="wh-hi"/><path d="${loop(c.tminM.map(rT))}" class="wh-lo"/>`;
  const words = (list, d, col) => list.map((v, m) => { const [x, y] = pt(rT(v) + d, m + 0.5); return `<text class="wh-t" x="${x.toFixed(1)}" y="${(y + 3.8).toFixed(1)}" fill="${col}">${Math.round(v)}°</text>`; }).join("");
  return s + words(c.tmaxM, 11, "#a9331f") + words(c.tminM, -11, "#23477f");
}

// angles for the pictures: as near to their month as they can be without touching each other
function spread(list) {
  const n = list.length, gap = Math.min(12 / n, 1.05), o = list.map((s, i) => ({ s, want: s.peak + 0.5 + (i % 3 - 1) * 0.01 })).sort((a, b) => a.want - b.want);
  o.forEach(x => { x.at = x.want; });
  for (let k = 0; k < 600 && n > 1; k++) {
    o.forEach((x, i) => {
      const y = o[(i + 1) % n], d = y.at + (i === n - 1 ? 12 : 0) - x.at;
      if (d < gap) { const p = (gap - d) / 2; x.at -= p; y.at += p; }
    });
    if (k < 400) o.forEach(x => { x.at += (x.want - x.at) * 0.03; });
  }
  return o;
}

function wrapName(t, n = 19) {
  const out = [""]; for (const w of t.split(" ")) { if ((out.at(-1) + " " + w).trim().length > n && out.at(-1)) out.push(""); out[out.length - 1] = (out.at(-1) + " " + w).trim(); }
  return out.slice(0, 3);
}
function creature({ s, at }, i, rnd, south) {
  const [x, y] = pt(R.art, at), c = colourAt(s.peak + 0.5, south), lines = wrapName(s.name), W = 232, big = s.g.id === "insect" ? 0.82 : 1;
  const w = s.painted ? Math.min(W, 196 * s.ratio) * big : 156, h = s.painted ? w / s.ratio : 156, top = 86 - h;
  let blot = ""; for (let k = 0; k < 7; k++) { const a = rnd() * 6.28, d = rnd() * 46; blot += `<ellipse cx="${(Math.cos(a) * d).toFixed(0)}" cy="${(Math.sin(a) * d * 0.8 + 6).toFixed(0)}" rx="${(42 + rnd() * 38).toFixed(0)}" ry="${(32 + rnd() * 30).toFixed(0)}" fill="${colourAt(s.peak + 0.5 + (rnd() - 0.5) * 2.4, south)}" opacity=".27"/>`; }
  const pic = !s.data ? `<circle cy="10" r="74" fill="${colourAt(s.peak + 0.5, south, 0.7)}"/><text class="wh-note" y="26">no open photo</text>`
    : s.painted ? `<image href="${s.data}" x="${-w / 2}" y="${top}" width="${w}" height="${h}"/>`
    : `<clipPath id="whc${i}"><circle cy="10" r="76"/></clipPath><image href="${s.data}" x="-78" y="-68" width="156" height="156" preserveAspectRatio="xMidYMid slice" clip-path="url(#whc${i})"/><circle cy="10" r="76" fill="none" stroke="#fff" stroke-width="5"/><circle cy="10" r="80" fill="none" stroke="${c}" stroke-width="3"/>`;
  const q = s.peak + 0.5;
  return `<g class="wh-c" data-i="${i}" tabindex="0" role="button" aria-label="${esc(s.name)}, recorded most in ${MONTHS[s.peak]}">
    <path class="wh-stem" d="M${P(R.sea1 + 6, q)}Q${P(R.sea1 + 62, q)} ${P(R.art - 112, at)}" stroke="${c}"/><circle cx="${pt(R.sea1 + 6, q)[0].toFixed(1)}" cy="${pt(R.sea1 + 6, q)[1].toFixed(1)}" r="5" fill="${c}"/>
    <g transform="translate(${x.toFixed(1)} ${(y - 20).toFixed(1)})"><g filter="url(#whWet)">${blot}</g>${pic}
      <text class="wh-name" y="104">${lines.map((l, k) => `<tspan x="0" dy="${k ? 17 : 0}">${esc(l)}</tspan>`).join("")}<tspan class="wh-sci" x="0" dy="15">${esc(s.sci)}</tspan></text></g></g>`;
}

const CSS = `text{font-family:"Segoe UI",system-ui,Arial,sans-serif}.wh-name{font-size:15.5px;font-weight:650;fill:#26303a;text-anchor:middle;paint-order:stroke;stroke:#fdfaf3;stroke-width:4px;stroke-linejoin:round}
.wh-sci{font-size:11.5px;font-weight:400;font-style:italic;fill:#59636c}.wh-month{font-weight:700;letter-spacing:2px;fill:#fff}.wh-sea{font-weight:650;letter-spacing:.8px;fill:#26303a}
.wh-t{font-size:10.5px;font-weight:700;text-anchor:middle;paint-order:stroke;stroke:#fffdf8;stroke-width:3px}.wh-hi,.wh-lo{fill:none;stroke-width:2.6}.wh-mm{font-weight:700;fill:#fff}.wh-hi{stroke:#e2502f}.wh-lo{stroke:#2f5fae}
.wh-note{font-size:12.5px;fill:#59636c;text-anchor:middle}
.wh-stem{fill:none;stroke-width:2.2;stroke-linecap:round}.wh-big{font-size:33px;font-weight:700;fill:#26303a;letter-spacing:-.4px}.wh-sub{font-size:14px;fill:#59636c}.wh-key{font-size:13px;fill:#3c4650}.wh-fine{font-size:9.5px;fill:#79828a}`;

function wheelSVG() {
  const { lat, lng, place, climate, species, reach } = state, south = lat < 0, rnd = dice(Math.round((lat + 90) * 1000) * 7919 + Math.round((lng + 180) * 1000));
  const own = ownSeasons(state), seasons = own ? own.list : usualSeasons(lat, climate);
  let ring = ""; for (let i = 0; i < 180; i++) ring += `<path d="${band(R.ring0, R.ring1, i / 15, (i + 1.25) / 15)}" fill="${colourAt((i + 0.5) / 15, south)}"/>`;
  const wash = Array.from({ length: 24 }, (_, i) => { const m = i / 2 + rnd() * 0.5, [x, y] = pt(430 + rnd() * 170, m); return `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(85 + rnd() * 75).toFixed(0)}" fill="${colourAt(m, south)}" opacity=".27"/>`; }).join("");
  const words = place.split(","), head = wrapName(words[0], 20), names = paint => [...new Set(species.filter(s => s.img && !!s.painted === paint).map(s => s.credit.replace(/\(c\)\s*/i, "© ").replace(/,? ?(some|no|all) rights reserved/i, "").replace(/, uploaded by .*$/i, "").trim()))].filter(Boolean).join("; "), credits = names(false);
  const painted = names(true), drawn = [...new Set(species.map(s => s.by).filter(Boolean))].join(", "), fine = [];
  let line = (painted ? "Paintings: made with AI (Purple Chicken, FLUX.2 klein) after photos by " + painted + ". " : "") + (drawn ? `Some drawn with AI (${drawn}). ` : "") + "Records: GBIF.org. Weather 2020–2024: ERA5, Open-Meteo. " + (credits ? "Photos via iNaturalist: " + credits + "." : "");
  for (const w of line.split(" ")) { if (!fine.length || (fine.at(-1) + " " + w).length > 70) fine.push(w); else fine[fine.length - 1] += " " + w; }
  const notes = fine.length > 15 ? [...fine.slice(0, 14), "More credits: click the pictures in the app."] : fine;
  const key = [["url(#whRain)", `Rain in mm${climate ? `, ${fmtInt(climate.annual)} a year` : ""}`, "r"], ["#e2502f", "Average hottest of the day", "l"], ["#2f5fae", "Average coldest of the night", "l"], ["#ffc629", "Sun rays: longer days, longer rays", "d"]];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-V} ${-V} ${2 * V} ${2 * V}" role="group" aria-label="Seasons wheel of ${esc(place)}"><style>${CSS}</style><defs>
    <radialGradient id="whRain" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="254"><stop offset=".74" stop-color="#9adcf5"/><stop offset="1" stop-color="#2b86cf"/></radialGradient>
    <radialGradient id="whRay" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="94"><stop offset=".3" stop-color="#ffb52b"/><stop offset="1" stop-color="#ffe27a"/></radialGradient>
    <radialGradient id="whSky" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="258"><stop offset=".1" stop-color="#fff6d6"/><stop offset=".6" stop-color="#fffdf6"/><stop offset="1" stop-color="#eaf6fc"/></radialGradient>
    <radialGradient id="whSunny"><stop offset="0" stop-color="#fff6c2"/><stop offset="1" stop-color="#ffb52b" stop-opacity=".5"/></radialGradient>
    <filter id="whSoft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="34"/></filter>
    <filter id="whWet" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="3" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="34" result="d"/><feGaussianBlur in="d" stdDeviation="1.6"/></filter>
    <filter id="whPaint" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="3" seed="9" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="9"/></filter></defs>
    <rect x="${-V}" y="${-V}" width="${2 * V}" height="${2 * V}" fill="#fdfaf3"/><g filter="url(#whSoft)">${wash}</g>
    <g>${garden(rnd, south)}</g><g filter="url(#whPaint)">${ring}</g>
    <circle r="${(R.sea0 + R.sea1) / 2}" fill="none" stroke="#fffdf8" stroke-width="${R.sea1 - R.sea0}"/>
    ${seasons.map((s, i) => `<path d="${s.len >= 12 ? `M${P(R.sea1, 0)}A${R.sea1} ${R.sea1} 0 1 1 ${P(R.sea1, 6)}A${R.sea1} ${R.sea1} 0 1 1 ${P(R.sea1, 0)}ZM${P(R.sea0, 0)}A${R.sea0} ${R.sea0} 0 1 0 ${P(R.sea0, 6)}A${R.sea0} ${R.sea0} 0 1 0 ${P(R.sea0, 0)}Z` : band(R.sea0, R.sea1, s.from + 0.03, s.from + s.len - 0.03)}" fill="${colourAt(s.from + s.len / 2, south, 0.62)}"/>` + onCircle("whs" + i, s.name, (R.sea0 + R.sea1) / 2, s.from, s.from + s.len, "wh-sea", 18)).join("")}
    ${MON.map((m, i) => `<path class="wh-m" data-m="${i}" d="${band(R.ring0, R.ring1, i, i + 1)}" fill="#1d2530" opacity="0"/>` + onCircle("whm" + i, m.toUpperCase(), (R.ring0 + R.ring1) / 2, i, i + 1, "wh-month", 23)).join("")}
    ${middle(climate, lat)}
    ${spread(species).map((o, i) => creature(o, species.indexOf(o.s), rnd, south)).join("")}
    ${species.length ? "" : `<text class="wh-name" y="-470">No animals or plants have been recorded near here yet</text>`}
    ${head.map((l, i) => `<text class="wh-big" x="${-V + 26}" y="${-V + 48 + i * 36}">${esc(l)}</text>`).join("")}
    <text class="wh-sub" x="${-V + 27}" y="${-V + 72 + (head.length - 1) * 36}">${esc(words.slice(1).join(",").trim().slice(0, 40))}</text><text class="wh-sub" x="${-V + 27}" y="${-V + 92 + (head.length - 1) * 36}">${fmtLL(lat, lng)}</text>
    ${own ? `<text class="wh-fine" x="${-V + 27}" y="${-V + 110 + (head.length - 1) * 36}">Seasons: ${esc(own.source.slice(0, 60))}</text>` : ""}
    ${key.map(([c, t, k], i) => { const y = V - 92 + i * 22, x = -V + 28; return (k === "r" ? `<rect x="${x}" y="${y - 10}" width="22" height="12" rx="3" fill="#5db1e3"/>` : k === "l" ? `<path d="M${x} ${y - 4}h22" stroke="${c}" stroke-width="3"/>` : `<circle cx="${x + 11}" cy="${y - 4}" r="5" fill="${c}"/>`) + `<text class="wh-key" x="${x + 31}" y="${y}">${t}</text>`; }).join("")}
    ${notes.map((l, i) => `<text class="wh-fine" text-anchor="end" x="${V - 22}" y="${V - 22 - (notes.length - 1 - i) * 12}">${esc(l)}</text>`).join("")}</svg>`;
}

function draw() {
  $("whStage").innerHTML = wheelSVG(); $("whCard").hidden = true;
  const svg = $("whStage").firstElementChild;
  let fixed = null;
  const light = i => {
    const s = i == null ? null : state.species[i];
    svg.classList.toggle("wh-dim", !!s);
    svg.querySelectorAll(".wh-c").forEach(g => g.classList.toggle("wh-on", !!s && +g.dataset.i === i));
    svg.querySelectorAll(".wh-m").forEach(p => { p.setAttribute("opacity", s ? (0.72 * (1 - s.share[+p.dataset.m])).toFixed(2) : "0"); });
  };
  const pick = i => { fixed = fixed === i ? null : i; light(fixed); card(fixed); };
  svg.querySelectorAll(".wh-c").forEach(g => {
    const i = +g.dataset.i;
    g.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") light(i); });
    g.addEventListener("pointerleave", () => light(fixed));
    g.addEventListener("focus", () => light(i)); g.addEventListener("blur", () => light(fixed));
    g.addEventListener("click", e => { e.stopPropagation(); pick(i); });
    g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(i); } });
  });
  svg.addEventListener("click", () => { if (fixed != null) pick(fixed); });
}
function card(i) {
  const c = $("whCard"); c.hidden = i == null; if (i == null) return;
  const s = state.species[i], south = state.lat < 0, km = Math.round(state.reach * 111);
  c.innerHTML = `<b>${esc(s.name)}</b><i>${esc(s.sci)}</i><p>${s.g.label}. ${fmtInt(s.n)} records within about ${km} km. ${s.calm ? `Seen all through the year, a little more in ${MONTHS[s.peak]}.` : `Recorded most in ${MONTHS[s.peak]}.`}</p>
    <div class="wh-bars" role="img" aria-label="Records by month">${s.share.map((v, m) => `<span title="${MONTHS[m]}: ${fmtInt(s.own[m])} records"><i style="height:${Math.max(4, v * 46).toFixed(0)}px;background:${colourAt(m + 0.5, south)}"></i>${MON[m][0]}</span>`).join("")}</div>
    <p class="wh-small">Bars compare it with everything else recorded in its group that month, because people go looking more in some months than others.</p>
    <p class="wh-small">${s.by ? `Drawn with AI (${esc(s.by)})` : (s.painted ? "Painted after a photo: " : "Photo: ") + esc(s.credit || "none with an open licence")}</p>${/^https:\/\//.test(s.page || "") ? `<a href="${esc(s.page)}" target="_blank" rel="noopener">More about it ↗</a>` : ""}`;
}

// ---------- open, and save ----------
async function open(lat, lng) {
  const me = ++run; state = null; box.hidden = false; $("whCard").hidden = true; $("whForm").hidden = true; $("whClose").focus();
  $("whSave").disabled = $("whSeasons").disabled = true;
  const tell = t => { if (me === run) $("whStage").innerHTML = `<div class="wh-wait"><div class="wh-spin" aria-hidden="true"></div><p role="status">${esc(t)}</p></div>`; };
  tell("Looking for animals and plants around here…");
  const [place, climate, life] = await Promise.all([
    window.teData.getPlace(lat, lng).catch(() => ""), window.teData.getClimate(lat, lng).catch(() => null),
    getSpecies(lat, lng, tell).then(async r => {
      tell("Collecting their pictures…");
      const done = new Map(), bad = new Set(); let want = r.chosen;
      for (let k = 0; k < 5 && me === run; k++) {
        await pool(want.filter(s => !done.has(s.key)), 4, async s => {
          const d = await dress(s).catch(() => null);
          if (d?.img) d.data = await inline(d.img).catch(() => null);
          if (d?.data) done.set(s.key, d); else bad.add(s.key);
        });
        if (want.every(s => done.has(s.key))) break;
        want = r.without(bad);
      }
      const list = want.map(s => done.get(s.key)).filter(Boolean);
      return { ...r, list };
    }).catch(err => { console.warn("Seasons wheel:", err); return null; })]);
  if (me !== run) return;
  if (!life) {
    $("whStage").innerHTML = `<div class="wh-wait"><p role="alert">The nature records (GBIF) didn't answer. They may be busy.</p><button class="btn" id="whAgain">Try again</button></div>`;
    $("whAgain").addEventListener("click", () => open(lat, lng)); return;
  }
  state = { lat, lng, place: place || "Selected place", climate, species: life.list, reach: life.reach };
  $("whSave").disabled = $("whSeasons").disabled = false; draw();
}
$("whSave").addEventListener("click", async () => {
  const b = $("whSave"), old = b.textContent; b.disabled = true; b.textContent = "Saving…";
  try {
    const url = URL.createObjectURL(new Blob([wheelSVG().replace("<svg ", `<svg width="3200" height="3200" `)], { type: "image/svg+xml" })), im = new Image();
    await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error("the picture couldn't be drawn")); im.src = url; });
    const c = document.createElement("canvas"); c.width = c.height = 3200; c.getContext("2d").drawImage(im, 0, 0, 3200, 3200); URL.revokeObjectURL(url);
    const blob = await new Promise(r => c.toBlob(r, "image/png")); if (!blob) throw new Error("the picture was too big");
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `seasons-${state.place.split(",")[0].replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "wheel"}.png`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); b.textContent = "Saved ✓";
  } catch (err) { b.textContent = "Couldn't save"; console.warn("Seasons wheel:", err); }
  setTimeout(() => { b.textContent = old; b.disabled = false; }, 2200);
});
arm(false);
window.seasonsWheel = { open };
})();
