# ⛰ Terrain Explorer

Explore the terrain of anywhere on Earth: relief shading, 3D terrain, contour lines, aerial photos, and map layers you can switch on and off. Save any view as a PNG with a scale bar and north arrow.

<a href="https://sisyphus22.github.io/terrain-explorer/"><img src="media/terrax-styles.jpg" width="800" alt="The Three Sisters in the Blue Mountains lifted out of the map and exploded into layers, in five drawing styles"></a>

*The Three Sisters, Blue Mountains, exploded into layers with Terrax. Photo: Esri, Maxar, Earthstar Geographics. Heights: AWS Terrain Tiles. Map: © OpenStreetMap contributors, Overture Maps.*

**Open it:** https://sisyphus22.github.io/terrain-explorer/

*Coded by Valerija Morich*

Works in any modern browser on Windows, macOS and Linux (needs an internet connection; all map data streams live).

## Install it as an app

| System | Browser | How |
|---|---|---|
| **Windows** | Edge or Chrome | Open the link → click **Install app** in the panel (or the install icon at the right of the address bar) → **Install**. It appears in the Start menu and can be pinned to the taskbar. |
| **macOS** | Chrome or Edge | Open the link → **Install app** (or the install icon in the address bar) → **Install**. It appears in Launchpad / Applications. |
| **macOS** | Safari (Sonoma or newer) | Open the link → **File → Add to Dock**. |
| **Linux** | Chrome, Chromium or Edge | Open the link → **Install app** (or the install icon in the address bar) → **Install**. It appears in your applications menu. |
| Any | Firefox | Firefox can't install web apps on desktop: just bookmark the link. |

To uninstall: open the app → the **⋯** menu in its title bar → **Uninstall**. On Safari, remove it from the Dock and Applications.

## What it does

- **Search** any place in the world.
- **Terrax:** press **Explode a piece of land**, put the yellow square over any place on Earth and set its size (400 m to 24 km). The real land lifts out of the map and explodes into layers: ground and rock, trees, water and rain paths, paths and roads, buildings, contours and wind. Seven styles (Realistic, Watercolour, Pencil, Ink, Blue, Dusk, Pink), numbered pins, your own notes, and a board with sections, land cover, sun, wind and small analysis maps, saved at A4 to A1. It also saves 3D models in metres: the exploded stack as .glb (Blender) and the site with real heights as .obj (Revit 2022+, Rhino, CAD). **Real 3D place** shows the place in one piece and, for SketchUp and Rhino, saves the real place with its satellite photo, water, roads, buildings and trees as separate parts, and **3D height map** saves just the land as a solid 3D piece. A grey height map picture is there too. Coded by Valerija Morich.
- **Open a downloaded land file (DEM):** open a DEM (.tif, .asc or .zip, for example 1 m LiDAR from elevation.fsdf.org.au), crop it, see hollows where water could sit, and save a height map (.png) or a terrain for SketchUp (.stl).
- **Terrain:** Esri relief shading (with strength slider), sharp relief computed from elevation data, **grey hillshading** (shadows only, with strength slider, so any base map shows through), **3D terrain** (right-drag or Ctrl+drag to tilt and rotate) with height exaggeration, and **contour lines** labelled in metres, in any colour you like (eight ready-made colours or pick your own).
- **Base maps:** plain paper, Esri satellite, Esri topo, NSW aerial imagery, NSW topographic map, NSW base map. The NSW layers only cover New South Wales, Australia.
- **Layers on/off:** roads, road names, railways, buildings, 3D buildings, rivers & creeks, lakes & sea, water names, place names, peaks, parks & bushland, land use, points of interest, boundaries. **Bare earth** turns every feature off at once.
- **Water & slope analysis** (worked out from the elevation data, about 30 m apart, so it shows the shape of the land, not drains or kerbs):
  - **💧 Water flow:** arrows show where rain runs downhill, blue gully lines where runoff gathers, soft blue washes where water can pool, and ⊕ high points / ⊖ low points with their heights. It answers "if it rained heavily on my site, where would the water go?"
  - **Slope steepness** in classes that matter for design: flat (water sits), accessible paths (to 1 in 20), ramps (to 1 in 14), steps and terraces, retaining walls, too steep to build easily.
  - **☀ Sun on slopes:** which way the ground faces, so which slopes get the most sun (north-facing in the southern hemisphere), morning or hot afternoon sun, and the shady, damp side.
  - Each has a key in the panel and on the saved PNG, and shows in section plan strips.
- **Section cuts:** set a length (1 m to 500 km, from a garden bed to a mountain range), click **✂ Place a section cut**, then click the terrain. A section sign drops there (a split-circle section head at one end, a return tick at the other, both pointing the way you look). Drag its ends to turn or stretch it, its middle to move it, or type a length and direction. Each cut opens its own drawing: the plan beyond the cut on top, projection lines dropping from every contour it crosses, and the ground profile below with grass, dotted earth, levels, spot heights, slopes and a scale. Change the height stretch, save it as a PNG or open it in its own window.
- **Seasons wheel:** click any place on Earth for a round, colourful calendar of its animals and plants (GBIF records by month), rain, temperature and daylight. 151 species from every continent are painted or drawn, the others show credited photos from iNaturalist. You can add local seasons with their source, and save the wheel as a picture.
- **Water in sections:** seas, lakes, rivers and creeks are drawn blue, down to the bed, with no plants over them. Sea depths (and the Great Lakes, Baikal and the Caspian) come from NOAA's world depth map, about every 460 m, not for boating or diving. Where nobody has mapped the depth, type the deepest point in the section window and it is drawn as a simple bowl.
  - **Scale:** pick 1:20 to 1:10 000 and a sheet (A3, A2 or A1 landscape). The drawing is laid out at true size and saved at 300 dpi, so it places in InDesign at 100% and measures right with a ruler. If the cut is too long for the sheet at that scale, it says which scale or length will fit.
  - **Ecology layers:** canopy, shrub / mid layer (0.5–5 m), ground layer and soil layer drawn along the ground, at their real heights when the scale allows.
  - **Seasons:** a strip with each season's noon sun height and hours of daylight for the site, with room for notes on flowering, water and animals.
- **My layers (tracing), like layers in Illustrator:** open **✏ Layers**, add a layer (or a ready-made one: Site, Coast / creek edge, Water, Lawn & parks, Buildings (figure ground), Major roads, Private roads, Walking trails, Sun, Wind, Human activity, Notes) and trace with **Shape**, **Line**, **Freehand**, **Arrow**, **Text** and **Eraser**, then tweak any drawing with **Edit**: drag its corners to fit the site, drag the small dots to add corners, double-click a corner to remove it, or drag ✥ to move it all. Each layer has its own name, colour, fill, line thickness, opacity, dashes and smooth curves, and can be shown/hidden, locked and moved up or down. **Hide the map** to see only your layers, add a **key** to the saved PNG, export an **SVG for Illustrator** (the map plus one named group per layer, with scale bar and north arrow), and save or open a **layers file** to keep or share.
- **Drawing styles:** Clean, **✏ Pencil sketch** (loose graphite on cream paper, hatched earth in sections), **🎨 Watercolour** (soft washes and sepia pen lines) and **🖍 Markers** (bold marker colours, fineliner and marker streaks). The live map takes the style's colours and goes hand-drawn when it is still; Save PNG and section drawings come out fully hand-drawn with paper grain, while lettering stays crisp. Your own layers keep their colours.
- **Graphic colours:** Ink, Blue, Dusk and Pink recolour the map (with dashed contours), section drawings and saved images to match the Terrax boards.
- **Save on paper, to scale:** under Save image choose **On paper, to scale…**, then the paper (A4 to A0, landscape or portrait) and a scale (1:100 to 1:25 000, or fit what you see). A dashed frame on the map shows what fits on the sheet. The PNG is drawn at the true scale at 300 dpi (A1 about 240 dpi, A0 about 170 dpi), with a title strip holding the scale, a true scale bar and a north arrow; print it at 100%.
- **Export .osm:** one OpenStreetMap file for the area (the print frame, or what you see; up to 25 km²) holding the OpenStreetMap data (from the Overpass API) plus your tracing layers, section cuts, SWOT pins and contour lines, tagged `terrain_explorer=*`, `contour=elevation` and `ele=*`. Opens in QGIS, JOSM, Blender (Blosm / BlenderGIS) and other .osm readers.
- **Elevation under the cursor**, in metres.
- **Save PNG** at screen, 2× or 3× resolution, with scale bar, north arrow and credits.
- The address bar keeps the current view, so you can copy the link to share an exact spot.
- **SWOT site analysis** (for architecture and design students):
  - Pin **S**trengths, **W**eaknesses, **O**pportunities and **T**hreats on the map, each with your own note. Drag pins to move them.
  - **🔍 Auto SWOT:** click any site on Earth and get a draft SWOT plus site facts from open data: terrain (slope, which way it faces, high or low ground), climate, **fire weather**, **climate change to the 2040s**, soil, animals and plants recorded nearby, **dangerous species** (venomous snakes and spiders, crocodiles, big cats, disease-carrying insects, termites, toxic plants), threatened species, **invasive weeds and pest animals**, earthquakes, roads, towns, hospitals, water, coast and protected areas.
  - Edit, add or delete any point, **Export / Import** the SWOT as a file, and add the pins plus a SWOT sheet to the saved PNG.
  - Auto SWOT is a desktop first pass, not a site survey: check every point on site and against local planning, flood, fire and ecology maps.

## Data sources and credits

- Relief shading and imagery: **Esri** (World Hillshade, World Imagery, World Topo Map). Sources: Esri, USGS, NGA, NASA, CGIAR, GEBCO, Maxar, Airbus DS and the GIS User Community.
- Elevation for 3D, contours and the cursor readout: **AWS Terrain Tiles** (Mapzen), from NASA SRTM, USGS, NGA and others. The resolution is about 30 m, so contours are indicative, not survey accurate.
- Roads, rivers, buildings and names: © **OpenStreetMap** contributors, via **OpenFreeMap** / OpenMapTiles.
- NSW imagery and maps: © **Spatial Services NSW** (DCS), CC BY 4.0.
- Place search: Esri World Geocoder, with Photon (komoot) as the fallback.
- Water depth in sections: **NOAA NCEI** global DEM mosaic (GEBCO and others).
- Buildings on the map and in Terrax: **Overture Maps Foundation** (OpenStreetMap contributors, Microsoft ML Buildings and others). Wind: ERA5 via **Open-Meteo**. 3D: three.js.
- Map rendering: MapLibre GL JS and maplibre-contour.
- Auto SWOT: climate and fire weather from ERA5 via **Open-Meteo** (archive and CMIP6 climate APIs); soil from **ISRIC SoilGrids**; species records from **GBIF.org** with IUCN Red List categories; introduced species from the **Global Register of Introduced and Invasive Species (GRIIS)** via GBIF; earthquakes from the **USGS** catalogue; roads, water, towns and protected areas from **OpenStreetMap** via the Overpass API; place names from the Esri World Geocoder.

For personal and educational, non-commercial use. Please keep the credits shown on the map and on saved images.
