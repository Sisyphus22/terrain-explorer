// ---------- Water & slope analysis ----------
// Worked out in the browser from the same elevation data as the contours (AWS Terrain Tiles, about 30 m apart),
// so it shows how the land itself sheds and holds water, not kerbs, drains, pipes or small dips.
//  · Water flow: arrows running downhill, gully lines where runoff gathers, washes where water pools,
//    ⊕ high points and ⊖ low points (like the MVRDV "Resilient Campus" drawing)
//  · Slope: how steep the ground is, in classes that matter for paths, ramps and building
//  · Sun on slopes: which way the ground faces, so which slopes get the most sun
(() => {
const $ = id => document.getElementById(id);
const boxWater = $("anWater"), boxSlope = $("anSlope"), boxSun = $("anSun"), hint = $("anHint"), keyEl = $("anKey");
const rad = Math.PI / 180;
const TEAL = "#1b86a8", NAVY = "#1f3d52";

// ---- elevation tiles, decoded to metres ----
const tiles = new Map();
function tileH(z, x, y) {
  const key = z + "/" + x + "/" + y;
  if (!tiles.has(key)) {
    tiles.set(key, fetch(TERRARIUM.replace("{z}", z).replace("{x}", x).replace("{y}", y))
      .then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(createImageBitmap).then(img => {
        const c = new OffscreenCanvas(256, 256), g = c.getContext("2d"); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536);
        for (let i = 0; i < 65536; i++) h[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
        return h;
      }).catch(() => null));
    if (tiles.size > 140) tiles.delete(tiles.keys().next().value);
  }
  return tiles.get(key);
}
const lngToX = (lng, n) => (lng + 180) / 360 * n * 256;
const latToY = (lat, n) => { const r = lat * rad; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n * 256; };
const xToLng = (x, n) => x / (n * 256) * 360 - 180;
const yToLat = (y, n) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / (n * 256)))) / rad;

// a height grid covering the view (plus a margin), as fine as the data allows without getting slow
async function loadGrid() {
  const b = map.getBounds(), z = map.getZoom();
  let w0 = b.getWest(), e0 = b.getEast(), s0 = b.getSouth(), n0 = b.getNorth();
  const px = (e0 - w0) * 0.08, py = (n0 - s0) * 0.08;
  w0 = Math.max(-180, w0 - px); e0 = Math.min(180, e0 + px); s0 = Math.max(-84, s0 - py); n0 = Math.min(84, n0 + py);
  let TZ = Math.min(15, Math.max(4, Math.floor(z + 1))), X0, Y0, w, h;
  for (;;) {
    const n = 2 ** TZ;
    X0 = Math.floor(lngToX(w0, n)); Y0 = Math.floor(latToY(n0, n));
    w = Math.ceil(lngToX(e0, n)) - X0; h = Math.ceil(latToY(s0, n)) - Y0;
    if (w * h <= 480000 || TZ <= 4) break;
    TZ--;
  }
  const n = 2 ** TZ, H = new Float32Array(w * h).fill(NaN);
  const tx0 = Math.floor(X0 / 256), tx1 = Math.floor((X0 + w - 1) / 256), ty0 = Math.floor(Y0 / 256), ty1 = Math.floor((Y0 + h - 1) / 256);
  const jobs = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) jobs.push(tileH(TZ, ((tx % n) + n) % n, ty).then(t => [tx, ty, t]));
  let got = 0;
  for (const [tx, ty, t] of await Promise.all(jobs)) {
    if (!t) continue; got++;
    const ox = tx * 256 - X0, oy = ty * 256 - Y0;
    for (let y = Math.max(0, oy); y < Math.min(h, oy + 256); y++)
      for (let x = Math.max(0, ox); x < Math.min(w, ox + 256); x++) H[y * w + x] = t[(y - oy) * 256 + (x - ox)];
  }
  if (!got) throw new Error("no elevation data (check the internet connection)");
  let sum = 0, cnt = 0; for (const v of H) if (Number.isFinite(v)) { sum += v; cnt++; }
  const mean = cnt ? sum / cnt : 0; for (let i = 0; i < H.length; i++) if (!Number.isFinite(H[i])) H[i] = mean;
  const lat = yToLat(Y0 + h / 2, n), mpp = 40075016.686 * Math.cos(lat * rad) / (256 * n);
  return { TZ, n, X0, Y0, w, h, H, mpp, lat, z, bounds: [w0, s0, e0, n0] };
}

// box blur, run twice (close to a gaussian): smooths the 1 m steps in the source data
function blur(src, w, h, r) {
  let a = Float32Array.from(src), b = new Float32Array(src.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) {                       // rows
      const o = y * w; let s = 0;
      for (let k = -r; k <= r; k++) s += a[o + Math.min(w - 1, Math.max(0, k))];
      for (let x = 0; x < w; x++) { b[o + x] = s / (2 * r + 1); s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; }
    }
    for (let x = 0; x < w; x++) {                       // columns
      let s = 0;
      for (let k = -r; k <= r; k++) s += b[Math.min(h - 1, Math.max(0, k)) * w + x];
      for (let y = 0; y < h; y++) { a[y * w + x] = s / (2 * r + 1); s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; }
    }
  }
  return a;
}
// slope parts (rise per metre) toward the east (gx) and toward the south (gy)
function gradients(G) {
  const { w, h, Hs, mpp } = G, gx = new Float32Array(w * h), gy = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, xl = x > 0 ? i - 1 : i, xr = x < w - 1 ? i + 1 : i, yu = y > 0 ? i - w : i, yd = y < h - 1 ? i + w : i;
    gx[i] = (Hs[xr] - Hs[xl]) / (((xr - xl) || 1) * mpp);
    gy[i] = (Hs[yd] - Hs[yu]) / ((((yd - yu) / w) || 1) * mpp);
  }
  G.gx = gx; G.gy = gy;
}

// ---- water: fill the dips (priority flood), let every cell drain to its lowest neighbour, add up the flow ----
const D8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
function waterModel(G) {
  const { w, h, Hs, mpp } = G, N = w * h;
  const F = Float64Array.from(Hs), seen = new Uint8Array(N), order = new Int32Array(N);
  // binary heap of cells keyed by filled height
  const hk = new Float64Array(N), hv = new Int32Array(N); let hs = 0;
  const push = (k, v) => { let i = hs++; while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
  const pop = () => { const v = hv[0], k = hk[--hs], last = hv[hs]; let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= hs) break; if (c + 1 < hs && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; }
    hk[i] = k; hv[i] = last; return v; };
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) { const i = y * w + x; if (!seen[i]) { seen[i] = 1; push(F[i], i); } }
  for (let y = 1; y < h - 1; y++) for (const x of [0, w - 1]) { const i = y * w + x; if (!seen[i]) { seen[i] = 1; push(F[i], i); } }
  let oc = 0;
  while (hs) {
    const c = pop(); order[oc++] = c;
    const cx = c % w, cy = (c - cx) / w;
    for (const [dx, dy] of D8) {
      const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = y * w + x; if (seen[i]) continue; seen[i] = 1;
      if (F[i] <= F[c]) F[i] = F[c] + 1e-4;              // a dip: fill it to just above its spill point
      push(F[i], i);
    }
  }
  // each cell drains to its steepest lower neighbour on the filled surface
  const rec = new Int32Array(N).fill(-1);
  for (let c = 0; c < N; c++) {
    const cx = c % w, cy = (c - cx) / w; let best = 0, bi = -1;
    for (const [dx, dy] of D8) {
      const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = y * w + x, s = (F[c] - F[i]) / (dx && dy ? Math.SQRT2 : 1);
      if (s > best) { best = s; bi = i; }
    }
    rec[c] = bi;
  }
  const A = new Float32Array(N).fill(1);
  for (let k = oc - 1; k >= 0; k--) { const c = order[k], r = rec[c]; if (r >= 0) A[r] += A[c]; }
  const depth = new Float32Array(N); for (let i = 0; i < N; i++) depth[i] = F[i] - Hs[i];
  Object.assign(G, { rec, A, depth, cellArea: mpp * mpp });
}

// ---- helpers for drawing ----
const toLL = (G, x, y) => [xToLng(G.X0 + x, G.n), yToLat(G.Y0 + y, G.n)];
const corners = G => [toLL(G, 0, 0), toLL(G, G.w, 0), toLL(G, G.w, G.h), toLL(G, 0, G.h)];
function chaikin(p, it = 2) {
  for (let k = 0; k < it && p.length > 2; k++) {
    const q = [p[0]];
    for (let i = 0; i < p.length - 1; i++) { const [a, b] = [p[i], p[i + 1]]; q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }
    q.push(p[p.length - 1]); p = q;
  }
  return p;
}
const gridPerCss = G => 2 ** (G.TZ - (G.z + 1));        // grid cells per screen pixel
const inView = (G, x, y) => { const [lng, lat] = toLL(G, x, y), b = map.getBounds(); return lng >= b.getWest() && lng <= b.getEast() && lat >= b.getSouth() && lat <= b.getNorth(); };

function waterFeatures(G) {
  const { w, h, rec, A, depth, gx, gy, Hs, cellArea } = G, N = w * h, feats = [], pts = [];
  // gully lines: where enough ground drains through a cell for runoff to gather
  const thr = Math.max(15000 / cellArea, N / 380, 25);
  const chan = new Uint8Array(N), nUp = new Uint8Array(N);
  // (not across pools: the filled water surface is flat, so lines there would be guesswork; the wash shows it)
  for (let i = 0; i < N; i++) if (A[i] >= thr && depth[i] < 0.12) chan[i] = 1;
  for (let i = 0; i < N; i++) if (chan[i] && rec[i] >= 0 && chan[rec[i]]) nUp[rec[i]]++;
  for (let i = 0; i < N; i++) {
    if (!chan[i] || nUp[i] === 1) continue;            // start at gully heads and junctions
    let c = i; const line = [c];
    for (let guard = 0; guard < N; guard++) { const r = rec[c]; if (r < 0 || !chan[r]) break; line.push(r); c = r; if (nUp[r] !== 1) break; }
    if (line.length < 2) continue;
    const coords = chaikin(line.map(j => [j % w + 0.5, Math.floor(j / w) + 0.5])).map(([x, y]) => toLL(G, x, y));
    const ha = A[line[line.length - 1]] * cellArea / 10000;
    feats.push({ type: "Feature", properties: { kind: "gully", w: Math.min(4.5, 1 + Math.log10(Math.max(1, ha / (thr * cellArea / 10000))) * 2.2) }, geometry: { type: "LineString", coordinates: coords } });
  }
  // flow arrows: short streamlines running straight downhill, seeded on an even screen grid
  const sp = Math.max(3, 44 * gridPerCss(G)), stepL = Math.max(0.35, sp / 14), maxN = Math.round(1.35 * sp / stepL);
  const bil = (arr, x, y) => { x = Math.min(w - 1.001, Math.max(0, x)); y = Math.min(h - 1.001, Math.max(0, y)); const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * w + x0;
    return arr[i] * (1 - fx) * (1 - fy) + arr[i + 1] * fx * (1 - fy) + arr[i + w] * (1 - fx) * fy + arr[i + w + 1] * fx * fy; };
  let row = 0;
  for (let y0 = sp / 2; y0 < h; y0 += sp, row++) for (let x0 = sp / 2 + (row % 2) * sp / 2; x0 < w; x0 += sp) {
    let x = x0, y = y0; const line = [[x, y]];
    for (let k = 0; k < maxN; k++) {
      const ex = bil(gx, x, y), ey = bil(gy, x, y), m = Math.hypot(ex, ey);
      if (m < 0.004) break;                              // flatter than 1 in 250: water barely moves
      x -= ex / m * stepL; y -= ey / m * stepL;
      if (x < 0 || y < 0 || x > w - 1 || y > h - 1) break;
      if (bil(depth, x, y) > 0.25) { line.push([x, y]); break; }   // reached a pool
      line.push([x, y]);
    }
    if (line.length < 4 || Math.hypot(line.at(-1)[0] - x0, line.at(-1)[1] - y0) < sp * 0.4) continue;
    const a = line.at(-2), b = line.at(-1), rot = Math.atan2(b[0] - a[0], -(b[1] - a[1])) / rad;
    feats.push({ type: "Feature", properties: { kind: "flow" }, geometry: { type: "LineString", coordinates: line.map(([px, py]) => toLL(G, px, py)) } });
    pts.push({ type: "Feature", properties: { kind: "arrow", rot }, geometry: { type: "Point", coordinates: toLL(G, b[0], b[1]) } });
  }
  // pools: groups of filled cells; their lowest cell is a low point
  const lab = new Int32Array(N).fill(-1), pools = [];
  for (let i = 0; i < N; i++) {
    if (lab[i] >= 0 || depth[i] < 0.3) continue;
    const id = pools.length, stack = [i]; lab[i] = id; let low = i, deep = 0, size = 0;
    while (stack.length) {
      const c = stack.pop(); size++; if (Hs[c] < Hs[low]) low = c; deep = Math.max(deep, depth[c]);
      const cx = c % w, cy = (c - cx) / w;
      for (const [dx, dy] of D8) { const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue; const j = y * w + x; if (lab[j] < 0 && depth[j] >= 0.3) { lab[j] = id; stack.push(j); } }
    }
    pools.push({ low, deep, size });
  }
  const minPool = Math.max(3, 600 / cellArea);
  // high and low points: the top or bottom of the ground within about 60 screen px, standing out by enough to matter
  const R = Math.max(2, Math.round(60 * gridPerCss(G))), mx = winExtreme(Hs, w, h, R, Math.max), mn = winExtreme(Hs, w, h, R, Math.min);
  let lo = Infinity, hi = -Infinity; for (const v of Hs) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const prom = Math.max(0.8, (hi - lo) * 0.1), marks = [];
  for (let y = R; y < h - R; y++) for (let x = R; x < w - R; x++) {
    const i = y * w + x;
    if (Hs[i] === mx[i] && Hs[i] - mn[i] > prom) marks.push({ i, kind: "high", score: Hs[i] - mn[i] });
    if (Hs[i] === mn[i] && mx[i] - Hs[i] > prom) marks.push({ i, kind: "low", score: mx[i] - Hs[i] });
  }
  for (const p of pools) if (p.size >= minPool && p.deep >= 0.4) marks.push({ i: p.low, kind: "low", score: 100 + p.deep });
  // where the biggest gullies leave the view: the lowest ground along them
  const exits = [];
  for (let i = 0; i < N; i++) if (chan[i] && A[i] >= thr * 4) { const r = rec[i]; const x = i % w, y = (i - x) / w;
    if (inView(G, x, y) && (r < 0 || !inView(G, r % w, Math.floor(r / w)))) exits.push({ i, kind: "low", score: 50 + Math.log10(A[i]) }); }
  exits.sort((a, b) => b.score - a.score);
  const chosen = [];
  for (const m of [...marks, ...exits.slice(0, 4)].sort((a, b) => b.score - a.score)) {
    const x = m.i % w, y = Math.floor(m.i / w);
    if (!inView(G, x, y) || chosen.some(c => Math.hypot(c.x - x, c.y - y) < R * 0.9)) continue;
    if (chosen.filter(c => c.kind === m.kind).length >= 9) continue;
    chosen.push({ x, y, kind: m.kind });
    pts.push({ type: "Feature", properties: { kind: m.kind, ele: Math.round(Hs[m.i] * 10) / 10 }, geometry: { type: "Point", coordinates: toLL(G, x + 0.5, y + 0.5) } });
  }
  // pool washes as a picture laid over the map
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d"), img = g.createImageData(w, h), d = img.data;
  for (let i = 0; i < N; i++) {
    const p = lab[i] >= 0 ? pools[lab[i]] : null; if (!p || p.size < minPool) continue;
    const t = Math.min(1, (depth[i] - 0.2) / 1.5);
    d[i * 4] = 70; d[i * 4 + 1] = 150; d[i * 4 + 2] = 205; d[i * 4 + 3] = Math.round(70 + 120 * t);
  }
  g.putImageData(img, 0, 0);
  return { lines: { type: "FeatureCollection", features: feats }, points: { type: "FeatureCollection", features: pts }, pools: cv,
           nPools: pools.filter(p => p.size >= minPool).length };
}
// the highest (or lowest) value within R cells, for every cell
function winExtreme(src, w, h, R, f) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = src[y * w + x]; for (let k = Math.max(0, x - R); k <= Math.min(w - 1, x + R); k++) v = f(v, src[y * w + k]); tmp[y * w + x] = v; }
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) { let v = tmp[y * w + x]; for (let k = Math.max(0, y - R); k <= Math.min(h - 1, y + R); k++) v = f(v, tmp[k * w + x]); out[y * w + x] = v; }
  return out;
}

// ---- slope classes: what the ground allows ----
const SLOPE = [
  { max: 2,  c: [233, 240, 214], label: "0–2 %: flat (flatter than 1 in 50): water can sit" },
  { max: 5,  c: [180, 214, 132], label: "2–5 %: gentle: easy walking, accessible paths (to 1 in 20)" },
  { max: 7,  c: [236, 224, 110], label: "5–7 %: moderate: ramps with landings (to 1 in 14)" },
  { max: 15, c: [242, 172, 84],  label: "7–15 %: steep for walking: steps, terraces" },
  { max: 25, c: [226, 108, 58],  label: "15–25 %: very steep: retaining walls, erosion risk" },
  { max: Infinity, c: [176, 48, 40], label: "over 25 %: too steep to build on easily" },
];
// which way the ground faces; "eq" = towards the equator (north in the southern hemisphere)
const ASPECT = [
  { k: "eq",   c: [228, 87, 46],   txt: "most sun all year, warmest in winter" },
  { k: "eqE",  c: [240, 140, 58],  txt: "sunny, with gentle morning sun" },
  { k: "E",    c: [242, 196, 78],  txt: "morning sun, cool afternoons" },
  { k: "poE",  c: [158, 197, 214], txt: "little sun, cool" },
  { k: "po",   c: [77, 111, 179],  txt: "shadiest, coldest and dampest" },
  { k: "poW",  c: [127, 150, 205], txt: "little sun, cool" },
  { k: "W",    c: [232, 140, 108], txt: "afternoon sun, hot in summer" },
  { k: "eqW",  c: [200, 70, 47],   txt: "sunny, with hot afternoon sun" },
];
const south = () => map.getCenter().lat < 0;
const aspectName = k => { const s = south(), eq = s ? "N" : "S", po = s ? "S" : "N";
  return { eq, eqE: eq + "E", E: "E", poE: po + "E", po, poW: po + "W", W: "W", eqW: eq + "W" }[k]; };

function paint(G, fn) {
  const cv = document.createElement("canvas"); cv.width = G.w; cv.height = G.h;
  const g = cv.getContext("2d"), img = g.createImageData(G.w, G.h), d = img.data;
  for (let i = 0; i < G.w * G.h; i++) { const r = fn(i); if (!r) continue; d[i * 4] = r[0]; d[i * 4 + 1] = r[1]; d[i * 4 + 2] = r[2]; d[i * 4 + 3] = r[3]; }
  g.putImageData(img, 0, 0); return cv;
}
function slopeCanvas(G) {
  return paint(G, i => { const s = Math.hypot(G.gx[i], G.gy[i]) * 100, k = SLOPE.find(c => s < c.max); return [...k.c, k === SLOPE[0] ? 110 : 150]; });
}
function sunCanvas(G) {
  const s = south();
  return paint(G, i => {
    const ex = G.gx[i], ey = G.gy[i], m = Math.hypot(ex, ey) * 100;
    if (m < 2) return null;                                      // flat ground: open to the sun all day
    let az = Math.atan2(-ex, ey) / rad; if (!s) az += 180;      // compass bearing the slope faces, turned so 0 = towards the equator
    const k = Math.round(((az % 360) + 360) % 360 / 45) % 8, c = ASPECT[k].c;
    return [...c, Math.round(Math.min(160, 55 + m * 8))];
  });
}

// ---- map layers ----
const EMPTY = { type: "FeatureCollection", features: [] };
function icon(name, draw) {
  if (map.hasImage(name)) return;
  const k = 2, S = 40, c = document.createElement("canvas"); c.width = c.height = S * k;
  const g = c.getContext("2d"); g.scale(k, k); draw(g, S);
  map.addImage(name, g.getImageData(0, 0, S * k, S * k), { pixelRatio: k });
}
function sign(g, S, plus) {
  g.translate(S / 2, S / 2); g.lineWidth = 2.2; g.strokeStyle = plus ? TEAL : NAVY; g.fillStyle = plus ? "#e8f7fb" : "#fff";
  g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-5, 0); g.lineTo(5, 0); if (plus) { g.moveTo(0, -5); g.lineTo(0, 5); } g.stroke();
}
let layersAdded = false;
function addLayers() {
  if (layersAdded) return; layersAdded = true;
  icon("an-high", (g, S) => sign(g, S, true));
  icon("an-low", (g, S) => sign(g, S, false));
  icon("an-arrow", (g, S) => { g.translate(S / 2, S / 2); g.fillStyle = TEAL; g.beginPath(); g.moveTo(0, -5); g.lineTo(4.2, 3.5); g.lineTo(0, 1.8); g.lineTo(-4.2, 3.5); g.closePath(); g.fill(); });
  const blank = document.createElement("canvas"); blank.width = blank.height = 1;
  const before = map.getLayer("water") ? "water" : undefined, beforeLab = map.getLayer("contour-labels") ? "contour-labels" : undefined;
  for (const id of ["an-slope", "an-sun", "an-pools"]) {
    map.addSource(id, { type: "image", url: blank.toDataURL(), coordinates: [[0, 1], [1, 1], [1, 0], [0, 0]] });
    map.addLayer({ id, type: "raster", source: id, layout: { visibility: "none" }, paint: { "raster-resampling": "linear", "raster-fade-duration": 0 } }, id === "an-pools" ? beforeLab : before);
  }
  map.addSource("an-lines", { type: "geojson", data: EMPTY });
  map.addSource("an-points", { type: "geojson", data: EMPTY });
  map.addLayer({ id: "an-gully-halo", type: "line", source: "an-lines", filter: ["==", ["get", "kind"], "gully"], layout: { "line-cap": "round", "line-join": "round", visibility: "none" },
    paint: { "line-color": "#ffffff", "line-opacity": 0.7, "line-width": ["+", ["get", "w"], 2.5] } }, beforeLab);
  map.addLayer({ id: "an-gully", type: "line", source: "an-lines", filter: ["==", ["get", "kind"], "gully"], layout: { "line-cap": "round", "line-join": "round", visibility: "none" },
    paint: { "line-color": "#2b6fb0", "line-opacity": 0.85, "line-width": ["get", "w"] } }, beforeLab);
  map.addLayer({ id: "an-flow", type: "line", source: "an-lines", filter: ["==", ["get", "kind"], "flow"], layout: { "line-cap": "round", "line-join": "round", visibility: "none" },
    paint: { "line-color": TEAL, "line-opacity": 0.8, "line-width": 1.2 } }, beforeLab);
  map.addLayer({ id: "an-arrows", type: "symbol", source: "an-points", filter: ["==", ["get", "kind"], "arrow"],
    layout: { visibility: "none", "icon-image": "an-arrow", "icon-rotate": ["get", "rot"], "icon-rotation-alignment": "map", "icon-allow-overlap": true, "icon-ignore-placement": true } });
  map.addLayer({ id: "an-marks", type: "symbol", source: "an-points", filter: ["in", ["get", "kind"], ["literal", ["high", "low"]]],
    layout: { visibility: "none", "icon-image": ["case", ["==", ["get", "kind"], "high"], "an-high", "an-low"], "icon-allow-overlap": true, "icon-ignore-placement": true,
              "text-field": ["concat", ["to-string", ["get", "ele"]], " m"], "text-font": ["Noto Sans Bold"], "text-size": 10, "text-offset": [0, 1.35], "text-anchor": "top", "text-optional": true },
    paint: { "text-color": NAVY, "text-halo-color": "rgba(255,255,255,.9)", "text-halo-width": 1.3 } });
}
const WATER_IDS = ["an-pools", "an-gully-halo", "an-gully", "an-flow", "an-arrows", "an-marks"];
const vis = (ids, on) => ids.forEach(id => map.getLayer(id) && map.setLayoutProperty(id, "visibility", on ? "visible" : "none"));
const setImage = (id, cv, G) => map.getSource(id).updateImage({ url: cv.toDataURL(), coordinates: corners(G) });

// ---- run ----
let grid = null, gridKey = "", busy = 0, timer = null, lastWater = null;
const anyOn = () => boxWater.checked || boxSlope.checked || boxSun.checked;
function covered() {
  if (!grid) return false;
  const b = map.getBounds(), [w0, s0, e0, n0] = grid.bounds;
  return Math.abs(map.getZoom() - grid.z) < 0.6 && b.getWest() >= w0 && b.getEast() <= e0 && b.getSouth() >= s0 && b.getNorth() <= n0;
}
async function run(force = false) {
  renderKey();
  if (!anyOn()) { whenReady(() => vis(["an-slope", "an-sun", ...WATER_IDS], false)); hint.textContent = ""; return; }
  const n = ++busy;
  whenReady(async () => {
    addLayers();
    try {
      if (force || !covered()) {
        hint.textContent = "Reading the ground…";
        const G = await loadGrid(); if (n !== busy) return;
        G.Hs = blur(G.H, G.w, G.h, Math.max(1, Math.min(6, Math.round(14 / G.mpp))));
        gradients(G); grid = G; lastWater = null;
      }
      const G = grid;
      if (boxSlope.checked) setImage("an-slope", slopeCanvas(G), G);
      if (boxSun.checked) setImage("an-sun", sunCanvas(G), G);
      if (boxWater.checked && !lastWater) {
        hint.textContent = "Working out where the rain goes…";
        await new Promise(r => setTimeout(r, 20));
        if (!G.A) waterModel(G);
        if (n !== busy) return;
        lastWater = waterFeatures(G);
        map.getSource("an-lines").setData(lastWater.lines); map.getSource("an-points").setData(lastWater.points);
        setImage("an-pools", lastWater.pools, G);
      }
      vis(["an-slope"], boxSlope.checked); vis(["an-sun"], boxSun.checked); vis(WATER_IDS, boxWater.checked);
      const res = G.mpp * 1 < 30 ? "about 30 m" : `about ${Math.round(G.mpp)} m`;
      hint.textContent = (boxWater.checked && lastWater ? (!lastWater.nPools ? "No dips where water would pool. " : lastWater.nPools <= 20 ? `${lastWater.nPools} place${lastWater.nPools > 1 ? "s" : ""} where water can pool. ` : "") : "")
        + `From elevation data ${res} apart: the shape of the land, not drains or kerbs.` + (map.getPitch() > 5 ? " Tilt the map flat for the clearest view." : "");
    } catch (err) { if (n === busy) hint.textContent = "Couldn't work it out here: " + err.message; }
  });
}
function renderKey() {
  let h = "";
  if (boxWater.checked) h += `<div class="an-key"><b>Water flow</b>
    <div><svg width="26" height="10"><path d="M1 5 H20" stroke="${TEAL}" stroke-width="1.4"/><path d="M25 5 L18 1.5 L19.5 5 L18 8.5Z" fill="${TEAL}"/></svg> rain runs downhill</div>
    <div><svg width="26" height="10"><path d="M1 5 H25" stroke="#2b6fb0" stroke-width="3" stroke-linecap="round"/></svg> runoff gathers (gully line)</div>
    <div><span class="an-sw" style="background:rgba(70,150,205,.6)"></span> water can pool</div>
    <div><svg width="26" height="20"><circle cx="13" cy="10" r="8" fill="#e8f7fb" stroke="${TEAL}" stroke-width="2"/><path d="M8.5 10 H17.5 M13 5.5 V14.5" stroke="${TEAL}" stroke-width="2"/></svg> high point &nbsp;
      <svg width="26" height="20"><circle cx="13" cy="10" r="8" fill="#fff" stroke="${NAVY}" stroke-width="2"/><path d="M8.5 10 H17.5" stroke="${NAVY}" stroke-width="2"/></svg> low point</div></div>`;
  if (boxSlope.checked) h += `<div class="an-key"><b>Slope</b>${SLOPE.map(s => `<div><span class="an-sw" style="background:rgb(${s.c})"></span>${s.label}</div>`).join("")}</div>`;
  if (boxSun.checked) h += `<div class="an-key"><b>Sun on slopes</b> <span class="muted">(which way the ground faces)</span>${ASPECT.map(a => `<div><span class="an-sw" style="background:rgb(${a.c})"></span><b>${aspectName(a.k)}</b>: ${a.txt}</div>`).join("")}
    <div><span class="an-sw" style="background:#fff;border:1px solid #ccc"></span>flat: open to the sun all day</div></div>`;
  keyEl.innerHTML = h;
}
for (const b of [boxWater, boxSlope, boxSun]) b.addEventListener("change", () => {
  if (b === boxSlope && b.checked) boxSun.checked = false;           // one colour map at a time
  if (b === boxSun && b.checked) boxSlope.checked = false;
  run();
});
map.on("moveend", () => { if (!anyOn()) return; clearTimeout(timer); timer = setTimeout(() => { if (!covered()) run(true); }, 450); });

// ---- key on the saved PNG, top-left of the map ----
window.analysisCompose = function (img, mapH, u) {
  if (!anyOn()) return img;
  const g = img.getContext("2d"), font = (wt, px) => `${wt} ${px * u}px "Segoe UI", Arial, sans-serif`;
  const rows = [];
  if (boxWater.checked) rows.push(["head", "Water flow (from elevation data)"], ["flow", "rain runs downhill"], ["gully", "runoff gathers (gully line)"], ["pool", "water can pool"], ["high", "high point"], ["low", "low point"]);
  if (boxSlope.checked) { rows.push(["head", "Slope"]); SLOPE.forEach(s => rows.push(["sw", s.label, s.c])); }
  if (boxSun.checked) { rows.push(["head", "Sun on slopes (way the ground faces)"]); ASPECT.forEach(a => rows.push(["sw", `${aspectName(a.k)}: ${a.txt}`, a.c])); }
  g.font = font(400, 11.5);
  const wd = Math.max(...rows.map(r => g.measureText(r[1]).width)) + 52 * u, ht = (14 + rows.length * 18) * u, x = 14 * u, y = 14 * u;
  g.fillStyle = "rgba(255,255,255,.93)"; g.strokeStyle = "rgba(0,0,0,.15)"; g.lineWidth = u;
  g.beginPath(); g.roundRect(x, y, wd, ht, 8 * u); g.fill(); g.stroke();
  rows.forEach((r, i) => {
    const ry = y + (20 + i * 18) * u, sx = x + 12 * u;
    g.fillStyle = "#1f2328"; g.font = font(r[0] === "head" ? 700 : 400, r[0] === "head" ? 12 : 11.5); g.textBaseline = "middle";
    g.fillText(r[1], r[0] === "head" ? sx : sx + 32 * u, ry);
    g.save();
    if (r[0] === "sw") { g.fillStyle = `rgb(${r[2]})`; g.fillRect(sx, ry - 6 * u, 24 * u, 12 * u); }
    if (r[0] === "pool") { g.fillStyle = "rgba(70,150,205,.6)"; g.fillRect(sx, ry - 6 * u, 24 * u, 12 * u); }
    if (r[0] === "flow") { g.strokeStyle = TEAL; g.lineWidth = 1.4 * u; g.beginPath(); g.moveTo(sx, ry); g.lineTo(sx + 18 * u, ry); g.stroke(); g.fillStyle = TEAL; g.beginPath(); g.moveTo(sx + 24 * u, ry); g.lineTo(sx + 17 * u, ry - 3.5 * u); g.lineTo(sx + 18.5 * u, ry); g.lineTo(sx + 17 * u, ry + 3.5 * u); g.fill(); }
    if (r[0] === "gully") { g.strokeStyle = "#2b6fb0"; g.lineWidth = 3 * u; g.lineCap = "round"; g.beginPath(); g.moveTo(sx, ry); g.lineTo(sx + 24 * u, ry); g.stroke(); }
    if (r[0] === "high" || r[0] === "low") { g.translate(sx + 12 * u, ry); g.scale(u * 0.8, u * 0.8); g.translate(-20, -20); sign(g, 40, r[0] === "high"); }
    g.restore();
  });
  g.textBaseline = "alphabetic";
  return img;
};
window.analysisLayers = { run, on: anyOn };
})();
