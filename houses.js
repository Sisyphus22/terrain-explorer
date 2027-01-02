// ---------- Every house: swaps the map's buildings for Overture Maps (OpenStreetMap plus houses traced from satellite photos) ----------
// if anything goes wrong the ordinary OpenStreetMap buildings simply stay
(async () => {
  try {
    const { PMTiles, Protocol } = await import("https://cdn.jsdelivr.net/npm/pmtiles@3.2.1/+esm");
    const { latest } = await fetch("https://stac.overturemaps.org/catalog.json").then(r => r.json());
    const url = `https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/${latest}/buildings.pmtiles`, file = new PMTiles(url), protocol = new Protocol();
    await file.getHeader(); protocol.add(file); maplibregl.addProtocol("pmtiles", protocol.tile);
    whenReady(() => {
      if (map.getSource("houses")) return;
      map.addSource("houses", { type: "vector", url: "pmtiles://" + url, attribution: "Buildings © Overture Maps" });
      const all = map.getStyle().layers;
      for (const id of ["buildings", "buildings3d"]) {
        const i = all.findIndex(l => l.id === id); if (i < 0) continue;
        const l = JSON.parse(JSON.stringify(all[i])), next = all.slice(i + 1).find(n => map.getLayer(n.id) && n.id !== "buildings3d");
        const above = id === "buildings" && map.getLayer("buildings3d") ? "buildings3d" : next && next.id;
        l.source = "houses"; l["source-layer"] = "building"; l.filter = ["!=", ["get", "is_underground"], true];
        if (id === "buildings3d") {
          l.paint["fill-extrusion-height"] = ["case", [">", ["coalesce", ["get", "height"], 0], 1.5], ["get", "height"], [">", ["coalesce", ["get", "num_floors"], 0], 0], ["+", 1, ["*", 3, ["get", "num_floors"]]], 5];
          l.paint["fill-extrusion-base"] = ["coalesce", ["get", "min_height"], 0];
        }
        map.removeLayer(id); map.addLayer(l, above);
      }
    });
  } catch (e) { console.warn("Extra houses not available, using OpenStreetMap buildings", e); }
})();
