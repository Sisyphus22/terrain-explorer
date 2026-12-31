// ---------- Terrax: lift a square of land out of the map and explode it into layers (opens over the map) ----------
(() => {
const $ = id => document.getElementById(id), box = $("terraxFrame"), pop = $("terraxPop");
let on = false, km = 1.2, frame = null, see = "", hm = null;
const kmOf = v => +(0.4 * Math.pow(60, v / 100)).toPrecision(2), vOf = k => Math.log(k / 0.4) / Math.log(60) * 100;
const label = () => km < 1 ? Math.round(km * 1000) + " m" : km + " km";
function draw() {
  box.hidden = !on; if (!on) return;
  const c = map.getCenter(), px = km * 1000 / (40075016.686 * Math.cos(c.lat * Math.PI / 180) / (512 * 2 ** map.getZoom())), p = map.project(c);
  box.style.width = box.style.height = px + "px"; box.style.left = p.x - px / 2 + "px"; box.style.top = p.y - px / 2 + "px";
  $("terraxKmTxt").textContent = label();
}
function arm(v) {
  on = v; $("terraxOpts").hidden = !v; $("terraxBtn").hidden = $("cadBtn").hidden = $("hgtBtn").hidden = $("hmBtn").hidden = v;
  $("terraxGo").textContent = see === "cad" ? "Show this place in 3D" : see ? "Make its height map" : "Explode this square";
  if (v) {
    if (map.getPitch() > 1 || Math.abs(map.getBearing()) > 0.5) map.easeTo({ pitch: 0, bearing: 0, duration: 400 });   // the square is always north up
    const c = map.getCenter(), side = Math.min(map.getCanvas().clientWidth, map.getCanvas().clientHeight) * 0.55;
    km = kmOf(Math.max(0, Math.min(100, vOf(side * 40075016.686 * Math.cos(c.lat * Math.PI / 180) / (512 * 2 ** map.getZoom()) / 1000))));
    $("terraxKm").value = vOf(km);
  }
  draw();
}
$("terraxBtn").onclick = () => { see = ""; arm(true); };
$("cadBtn").onclick = () => { see = "cad"; arm(true); };
$("hgtBtn").onclick = () => { see = "height"; arm(true); };
// your own land file (DEM) opens in the height map maker, over the map
$("hmBtn").onclick = () => {
  if (!hm) { hm = document.createElement("iframe"); hm.title = "Height map maker"; hm.src = "heightmap/"; pop.append(hm); }
  if (frame) frame.hidden = true; hm.hidden = false; pop.hidden = false; hm.focus();
};
$("terraxNo").onclick = () => arm(false);
$("terraxKm").oninput = e => { km = kmOf(+e.target.value); draw(); };
map.on("move", draw); map.on("resize", draw);
$("terraxGo").onclick = () => {
  const c = map.getCenter(), lon = ((c.lng + 540) % 360) - 180;
  const name = "";                                               // Terrax looks up the name of the spot itself
  pop.hidden = false; if (hm) hm.hidden = true; if (frame) frame.hidden = false;
  if (!frame) { frame = document.createElement("iframe"); frame.title = "Terrax"; frame.src = `terrax/#${c.lat.toFixed(5)},${lon.toFixed(5)},${km}${see ? ",," + see : ""}`; pop.append(frame); }
  else frame.contentWindow.postMessage({ terrax: [+c.lat.toFixed(5), +lon.toFixed(5), km, name], see }, location.origin);
  arm(false); frame.focus();
};
const close = () => { pop.hidden = true; $(hm && !hm.hidden ? "hmBtn" : see === "cad" ? "cadBtn" : see ? "hgtBtn" : "terraxBtn").focus(); };
addEventListener("message", e => { if (e.origin === location.origin && e.data === "terrax-close") close(); });
pop.addEventListener("click", e => { if (e.target === pop) close(); });
})();
