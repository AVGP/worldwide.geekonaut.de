import { getWorldCountriesGeoJSON, getSimGridGeoJSON } from './geoHelpers';

/**
 * WarGames (WOPR / NORAD) × Cyberpunk Tactical Vector Map Style:
 * - Dead-flat top-down (pitch: 0, bearing: 0) — zero skew!
 * - Pitch-black CRT command screen with glowing cyan vector wireframe coastlines & borders
 * - Subtle phosphor coordinate graticule
 * - Parabolic glowing neon magenta/cyan/yellow network arcs + streaming data packets
 * - Crisp flat glowing vector streets & wireframe building footprints at city zoom
 */
export function createCyberpunkMapStyle() {
  return {
    version: 8,
    name: 'WarGames Cyberpunk Vector Map',
    projection: {
      type: 'mercator',
    },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      'world-offline': {
        type: 'geojson',
        data: getWorldCountriesGeoJSON(),
      },
      'sim-grid': {
        type: 'geojson',
        data: getSimGridGeoJSON(),
      },
      openmaptiles: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
      },
      'sc-arcs': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      'sc-towers': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      'sc-labels': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      'sc-city-paths': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      'sc-hotspots': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      'sc-packet-trails': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
      'sc-packets': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
    },
    layers: [
      // 1. Pitch-Black NORAD / WOPR Vector Screen Background
      {
        id: 'background-ocean',
        type: 'background',
        paint: {
          'background-color': '#02050b',
        },
      },

      // 2. WOPR Coordinate Graticule Grid (underneath landmasses)
      {
        id: 'sim-grid-lines',
        type: 'line',
        source: 'sim-grid',
        maxzoom: 8,
        paint: {
          'line-color': [
            'case',
            ['==', ['get', 'kind'], 'major'],
            'rgba(0, 240, 255, 0.22)',
            'rgba(0, 210, 255, 0.08)',
          ],
          'line-width': ['case', ['==', ['get', 'kind'], 'major'], 1.0, 0.5],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 1, 0.9, 6, 0.25, 8, 0],
        },
      },

      // 3. WarGames Vector Wireframe Continents (ultra-dark interior + bright glowing cyan outline)
      {
        id: 'offline-land',
        type: 'fill',
        source: 'world-offline',
        paint: {
          'fill-color': '#071221',
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 1, 0.92, 7, 0.55, 9, 0.2],
        },
      },
      {
        id: 'offline-borders-glow',
        type: 'line',
        source: 'world-offline',
        paint: {
          'line-color': '#00f0ff',
          'line-width': ['interpolate', ['linear'], ['zoom'], 1, 3.5, 6, 4.5],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 1, 0.3, 8, 0.08],
          'line-blur': 3,
        },
      },
      {
        id: 'offline-borders',
        type: 'line',
        source: 'world-offline',
        paint: {
          'line-color': '#2cf5ff',
          'line-width': ['interpolate', ['linear'], ['zoom'], 1, 1.0, 6, 1.4],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 1, 0.85, 8, 0.22],
        },
      },

      // 4. OpenFreeMap Vector Layers (Flat WarGames × Cyberpunk Wireframe City Grid!)
      {
        id: 'om-water',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        minzoom: 5,
        paint: {
          'fill-color': '#02060f',
          'fill-outline-color': '#00c8ff',
        },
      },
      {
        id: 'om-waterway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'waterway',
        minzoom: 8,
        paint: {
          'line-color': '#0099cc',
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.0, 14, 3.5],
          'line-opacity': 0.7,
        },
      },
      {
        id: 'om-boundary',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'boundary',
        minzoom: 4,
        filter: ['==', 'admin_level', 2],
        paint: {
          'line-color': '#00f0ff',
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1.2, 8, 2.0],
          'line-dasharray': [6, 3],
          'line-opacity': 0.8,
        },
      },
      // Vector Wireframe Buildings (crisp flat glowing footprints — zero 3D skew!)
      {
        id: 'om-buildings-fill',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 12,
        paint: {
          'fill-color': '#0c1c33',
          'fill-opacity': 0.75,
        },
      },
      {
        id: 'om-buildings-outline',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 12,
        paint: {
          'line-color': '#1b5a7a',
          'line-width': 0.7,
          'line-opacity': 0.7,
        },
      },
      // Glowing Circuit-Trace Street Grid
      {
        id: 'om-roads-minor',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 11,
        filter: ['in', 'class', 'minor', 'service', 'tertiary'],
        paint: {
          'line-color': '#144466',
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.7, 15, 2.4],
          'line-opacity': 0.85,
        },
      },
      {
        id: 'om-roads-major-glow',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 8,
        filter: ['in', 'class', 'motorway', 'trunk', 'primary', 'secondary'],
        paint: {
          'line-color': [
            'match',
            ['get', 'class'],
            'motorway',
            '#ff2a85',
            'trunk',
            '#ff2a85',
            '#00c8ff',
          ],
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 2.2, 14, 7.5],
          'line-opacity': 0.22,
          'line-blur': 3,
        },
      },
      {
        id: 'om-roads-major',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 8,
        filter: ['in', 'class', 'motorway', 'trunk', 'primary', 'secondary'],
        paint: {
          'line-color': [
            'match',
            ['get', 'class'],
            'motorway',
            '#ff3d94',
            'trunk',
            '#e62e80',
            '#1eb8e8',
          ],
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.9, 14, 2.8],
          'line-opacity': 0.9,
        },
      },
      {
        id: 'om-rail',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 10,
        filter: ['==', 'class', 'rail'],
        paint: {
          'line-color': '#fcee0a',
          'line-width': 1.2,
          'line-dasharray': [4, 3],
          'line-opacity': 0.65,
        },
      },

      // 5. User's Real Street-Level Timeline Paths (Neon Fiber Traces!)
      {
        id: 'sc-city-paths-glow',
        type: 'line',
        source: 'sc-city-paths',
        minzoom: 9.5,
        paint: {
          'line-color': '#00f0ff',
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 4.5, 14, 8],
          'line-opacity': 0.4,
          'line-blur': 3,
        },
      },
      {
        id: 'sc-city-paths-core',
        type: 'line',
        source: 'sc-city-paths',
        minzoom: 9.5,
        paint: {
          'line-color': '#7efaff',
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.3, 14, 2.4],
          'line-opacity': 0.9,
        },
      },

      // 6. City-Level Flat Target Hotspot Rings
      {
        id: 'sc-hotspots-ring',
        type: 'fill',
        source: 'sc-hotspots',
        minzoom: 10.5,
        paint: {
          'fill-color': ['get', 'color'],
          'fill-opacity': 0.45,
          'fill-outline-color': '#ffffff',
        },
      },

      // 7. WarGames Parabolic Ballistic / Fiber-Optic Network Links
      {
        id: 'sc-arcs-glow',
        type: 'line',
        source: 'sc-arcs',
        maxzoom: 11,
        paint: {
          'line-color': [
            'case',
            ['==', ['get', 'isHighlight'], 1],
            '#fcee0a',
            ['==', ['get', 'mode'], 'FLYING'],
            '#ff2a85',
            '#00f0ff',
          ],
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            1,
            ['case', ['==', ['get', 'isHighlight'], 1], 7, 3.0],
            7,
            ['case', ['==', ['get', 'isHighlight'], 1], 9, 4.5],
          ],
          'line-opacity': ['case', ['==', ['get', 'isHighlight'], 1], 0.5, 0.22],
          'line-blur': 3,
        },
      },
      {
        id: 'sc-arcs-line',
        type: 'line',
        source: 'sc-arcs',
        maxzoom: 11,
        paint: {
          'line-color': [
            'case',
            ['==', ['get', 'isHighlight'], 1],
            '#fcee0a',
            ['==', ['get', 'mode'], 'FLYING'],
            '#ff3b93',
            '#18c8e8',
          ],
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            1,
            ['case', ['==', ['get', 'isHighlight'], 1], 2.2, 1.0],
            7,
            ['case', ['==', ['get', 'isHighlight'], 1], 3.0, 1.6],
          ],
          'line-dasharray': [2.5, 2],
          'line-opacity': ['case', ['==', ['get', 'isHighlight'], 1], 0.92, 0.62],
        },
      },

      // 8. Animated Data Packet Comet Trails & Blazing Packet Heads
      {
        id: 'sc-packet-trails-glow',
        type: 'line',
        source: 'sc-packet-trails',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['case', ['==', ['get', 'isHighlight'], 1], 8, 5.5],
          'line-opacity': 0.55,
          'line-blur': 3,
        },
      },
      {
        id: 'sc-packet-trails-core',
        type: 'line',
        source: 'sc-packet-trails',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['case', ['==', ['get', 'isHighlight'], 1], 3.2, 2.0],
          'line-opacity': 0.98,
        },
      },
      {
        id: 'sc-packets-halo',
        type: 'circle',
        source: 'sc-packets',
        paint: {
          'circle-radius': ['case', ['==', ['get', 'isHighlight'], 1], 13, 8.5],
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.68,
          'circle-blur': 0.9,
        },
      },
      {
        id: 'sc-packets-core',
        type: 'circle',
        source: 'sc-packets',
        paint: {
          'circle-radius': ['case', ['==', ['get', 'isHighlight'], 1], 4.0, 2.8],
          'circle-color': '#ffffff',
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': 1.5,
        },
      },

      // 9. Pulsing WarGames Radar / Server Node Rings & Target Cores
      {
        id: 'sc-server-pulse',
        type: 'circle',
        source: 'sc-labels',
        maxzoom: 11,
        paint: {
          'circle-radius': 10,
          'circle-color': 'rgba(0, 0, 0, 0)',
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': 1.4,
          'circle-stroke-opacity': 0.5,
        },
      },
      {
        id: 'sc-server-outer',
        type: 'circle',
        source: 'sc-labels',
        maxzoom: 11,
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['get', 'days'],
            1,
            5,
            30,
            8,
            200,
            12,
          ],
          'circle-color': 'rgba(2, 5, 11, 0.75)',
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': 1.6,
        },
      },
      {
        id: 'sc-city-dots',
        type: 'circle',
        source: 'sc-labels',
        maxzoom: 11,
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 2.6, 6, 4.2],
          'circle-color': ['get', 'color'],
        },
      },
      {
        id: 'sc-city-labels',
        type: 'symbol',
        source: 'sc-labels',
        minzoom: 2.0,
        maxzoom: 11.5,
        layout: {
          'text-field': ['upcase', ['get', 'name']],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 2.2, 9.5, 8, 12.5],
          'text-letter-spacing': 0.1,
          'text-offset': [0, 1.3],
          'text-anchor': 'top',
          'symbol-sort-key': ['-', 0, ['get', 'rankScore']],
        },
        paint: {
          'text-color': '#dffaff',
          'text-halo-color': '#02050b',
          'text-halo-width': 2.0,
        },
      },
    ],
  };
}
