# ⛰ Terrain Explorer

Explore the terrain of anywhere on Earth: relief shading, 3D terrain, contour lines, aerial photos, and map layers you can switch on and off. Save any view as a PNG with a scale bar and north arrow.

**Open it:** https://sisyphus22.github.io/terrain-explorer/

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
- **Terrain:** Esri relief shading (with strength slider), sharp relief computed from elevation data, **3D terrain** (right-drag or Ctrl+drag to tilt and rotate) with height exaggeration, and **contour lines** labelled in metres.
- **Base maps:** plain paper, Esri satellite, Esri topo, NSW aerial imagery, NSW topographic map, NSW base map. The NSW layers only cover New South Wales, Australia.
- **Layers on/off:** roads, road names, railways, buildings, 3D buildings, rivers & creeks, lakes & sea, water names, place names, peaks, parks & bushland, land use, points of interest, boundaries. **Bare earth** turns every feature off at once.
- **Elevation under the cursor**, in metres.
- **Save PNG** at screen, 2× or 3× resolution, with scale bar, north arrow and credits.
- The address bar keeps the current view, so you can copy the link to share an exact spot.

## Data sources and credits

- Relief shading and imagery: **Esri** (World Hillshade, World Imagery, World Topo Map). Sources: Esri, USGS, NGA, NASA, CGIAR, GEBCO, Maxar, Airbus DS and the GIS User Community.
- Elevation for 3D, contours and the cursor readout: **AWS Terrain Tiles** (Mapzen), from NASA SRTM, USGS, NGA and others. The resolution is about 30 m, so contours are indicative, not survey accurate.
- Roads, rivers, buildings and names: © **OpenStreetMap** contributors, via **OpenFreeMap** / OpenMapTiles.
- NSW imagery and maps: © **Spatial Services NSW** (DCS), CC BY 4.0.
- Place search: Esri World Geocoder, with Photon (komoot) as the fallback.
- Map rendering: MapLibre GL JS and maplibre-contour.

For personal and educational, non-commercial use. Please keep the credits shown on the map and on saved images.
