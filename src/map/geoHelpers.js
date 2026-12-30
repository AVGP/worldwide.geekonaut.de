import { feature } from 'topojson-client';
import countriesAtlas from 'world-atlas/countries-110m.json';

let cachedWorldCountries = null;
export function getWorldCountriesGeoJSON() {
  if (!cachedWorldCountries) {
    const raw = feature(countriesAtlas, countriesAtlas.objects.countries);
    // Filter out Antarctica & antimeridian-crossing polygon rings that streak horizontally in Mercator
    const ringCrossesAntimeridian = (ring) => {
      for (let i = 1; i < ring.length; i++) {
        if (Math.abs(ring[i][0] - ring[i - 1][0]) > 180) return true;
      }
      return false;
    };
    const cleanedFeatures = [];
    for (const f of raw.features) {
      if (f.id === '010') {
        // Keep Antarctica cleanly without antimeridian horizontal streaks by clamping south pole & splitting
        const antPolys = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates];
        const safeAntPolys = [];
        for (const poly of antPolys) {
          const ring = poly[0];
          // Build a clean non-wrapping polygon for Antarctic Peninsula & islands
          if (!ringCrossesAntimeridian(ring)) {
            safeAntPolys.push([ring.map(([lng, lat]) => [lng, Math.max(-79, lat)])]);
          } else {
            // Split the main Antarctic landmass ring into clean sub-segments (excluding the ±180° seam)
            // and close along -79°S so the entire Antarctic coastline & Peninsula renders cleanly!
            const cleaned = ring
              .filter(([, lat]) => lat > -83)
              .map(([lng, lat]) => [lng, Math.max(-79, lat)]);
            if (cleaned.length > 4) {
              // Extract contiguous chunks that don't jump > 180° in lng
              let chunk = [cleaned[0]];
              for (let i = 1; i < cleaned.length; i++) {
                if (Math.abs(cleaned[i][0] - cleaned[i - 1][0]) > 180) {
                  if (chunk.length > 3) {
                    const first = chunk[0];
                    const last = chunk[chunk.length - 1];
                    safeAntPolys.push([[...chunk, [last[0], -79], [first[0], -79], first]]);
                  }
                  chunk = [cleaned[i]];
                } else {
                  chunk.push(cleaned[i]);
                }
              }
              if (chunk.length > 3) {
                const first = chunk[0];
                const last = chunk[chunk.length - 1];
                safeAntPolys.push([[...chunk, [last[0], -79], [first[0], -79], first]]);
              }
            }
          }
        }
        if (safeAntPolys.length > 0) {
          cleanedFeatures.push({
            ...f,
            geometry: { type: 'MultiPolygon', coordinates: safeAntPolys },
          });
        }
        continue;
      }
      if (f.geometry.type === 'Polygon') {
        if (!ringCrossesAntimeridian(f.geometry.coordinates[0])) {
          cleanedFeatures.push(f);
        }
      } else if (f.geometry.type === 'MultiPolygon') {
        const polys = f.geometry.coordinates.filter((poly) => !ringCrossesAntimeridian(poly[0]));
        if (polys.length > 0) {
          cleanedFeatures.push({
            ...f,
            geometry: { type: 'MultiPolygon', coordinates: polys },
          });
        }
      }
    }
    cachedWorldCountries = { type: 'FeatureCollection', features: cleanedFeatures };
  }
  return cachedWorldCountries;
}

let cachedGrid = null;
export function getSimGridGeoJSON() {
  if (cachedGrid) return cachedGrid;
  const features = [];
  // Longitude lines every 15 deg
  for (let lng = -180; lng <= 180; lng += 15) {
    const coords = [];
    for (let lat = -80; lat <= 80; lat += 5) {
      coords.push([lng, lat]);
    }
    features.push({
      type: 'Feature',
      properties: { kind: lng % 45 === 0 ? 'major' : 'minor' },
      geometry: { type: 'LineString', coordinates: coords },
    });
  }
  // Latitude lines every 15 deg
  for (let lat = -75; lat <= 75; lat += 15) {
    const coords = [];
    for (let lng = -180; lng <= 180; lng += 5) {
      coords.push([lng, lat]);
    }
    features.push({
      type: 'Feature',
      properties: { kind: lat === 0 ? 'major' : 'minor' },
      geometry: { type: 'LineString', coordinates: coords },
    });
  }
  cachedGrid = { type: 'FeatureCollection', features };
  return cachedGrid;
}

/**
 * Generates a great-circle interpolated LineString between two [lng, lat] points.
 */
export function buildGreatCircleCoords(from, to, steps = 40) {
  const toRad = (d) => (d * Math.PI) / 180;
  const toDeg = (r) => (r * 180) / Math.PI;

  const lon1 = toRad(from[0]);
  const lat1 = toRad(from[1]);
  const lon2 = toRad(to[0]);
  const lat2 = toRad(to[1]);

  const x1 = Math.cos(lat1) * Math.cos(lon1);
  const y1 = Math.cos(lat1) * Math.sin(lon1);
  const z1 = Math.sin(lat1);

  const x2 = Math.cos(lat2) * Math.cos(lon2);
  const y2 = Math.cos(lat2) * Math.sin(lon2);
  const z2 = Math.sin(lat2);

  const dot = Math.max(-1, Math.min(1, x1 * x2 + y1 * y2 + z1 * z2));
  const omega = Math.acos(dot);

  if (omega < 0.0001) return [from, to];

  const sinOmega = Math.sin(omega);
  const coords = [];

  // Add subtle WarGames parabolic bow on north-south legs where Mercator great-circles look straight
  const dLngAbs = Math.abs(from[0] - to[0]);
  const dLatAbs = Math.abs(from[1] - to[1]);
  const needsParabolicBow = dLatAbs > 6 && dLngAbs < dLatAbs * 0.7;
  const bowSign = from[0] >= 0 ? 1 : -1;
  const bowMag = needsParabolicBow ? Math.min(14, dLatAbs * 0.22) : 0;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = Math.sin((1 - t) * omega) / sinOmega;
    const b = Math.sin(t * omega) / sinOmega;

    const x = a * x1 + b * x2;
    const y = a * y1 + b * y2;
    const z = a * z1 + b * z2;

    const lat = toDeg(Math.atan2(z, Math.sqrt(x * x + y * y)));
    let lng = toDeg(Math.atan2(y, x));
    if (bowMag > 0) {
      lng += Math.sin(t * Math.PI) * bowMag * bowSign;
    }
    coords.push([Math.max(-179.9, Math.min(179.9, lng)), Math.max(-80, Math.min(80, lat))]);
  }

  // Split if crossing antimeridian to avoid horizontal wrap glitch
  const segments = [[]];
  for (let i = 0; i < coords.length; i++) {
    const cur = coords[i];
    const prev = segments[segments.length - 1][segments[segments.length - 1].length - 1];
    if (prev && Math.abs(cur[0] - prev[0]) > 180) {
      segments.push([cur]);
    } else {
      segments[segments.length - 1].push(cur);
    }
  }
  return segments;
}

export function buildArcsGeoJSON(arcs = [], highlightArc = null) {
  const features = [];
  for (const arc of arcs) {
    const segs = buildGreatCircleCoords(arc.from, arc.to, arc.km > 2500 ? 48 : 24);
    const isHighlight =
      highlightArc &&
      arc.fromCity === highlightArc.fromCity &&
      arc.toCity === highlightArc.toCity &&
      arc.km === highlightArc.km;

    for (const coords of segs) {
      if (coords.length < 2) continue;
      features.push({
        type: 'Feature',
        properties: {
          mode: arc.mode,
          km: arc.km,
          count: arc.count || 1,
          fromCity: arc.fromCity,
          toCity: arc.toCity,
          isHighlight: isHighlight ? 1 : 0,
        },
        geometry: { type: 'LineString', coordinates: coords },
      });
    }
  }
  return { type: 'FeatureCollection', features };
}

/**
 * Creates a small square polygon around [lng, lat] for city node markers.
 */
function makeSquarePoly(lng, lat, halfDegLat) {
  const cosLat = Math.max(0.25, Math.cos((lat * Math.PI) / 180));
  const halfDegLng = halfDegLat / cosLat;
  return [[
    [lng - halfDegLng, lat - halfDegLat],
    [lng + halfDegLng, lat - halfDegLat],
    [lng + halfDegLng, lat + halfDegLat],
    [lng - halfDegLng, lat + halfDegLat],
    [lng - halfDegLng, lat - halfDegLat],
  ]];
}

export function buildCityTowersGeoJSON(cities = []) {
  const maxDays = Math.max(1, ...cities.map((c) => c.days || 1));
  const towerFeatures = [];
  const labelFeatures = [];

  for (const city of cities) {
    const ratio = Math.log1p(city.days) / Math.log1p(maxDays);
    const height = Math.round(45000 + ratio * 380000); // meters for globe-scale 3D bars
    const zoneColor = city.isHome
      ? '#fcee0a' // Acid yellow HQ
      : city.isWork
      ? '#ff2a85' // Neon magenta Work/Hub
      : '#00f0ff'; // Electric cyan Explored City

    towerFeatures.push({
      type: 'Feature',
      properties: {
        id: city.id,
        name: city.name,
        country: city.country,
        days: city.days,
        visits: city.visits,
        hours: city.hours,
        isHome: city.isHome ? 1 : 0,
        isWork: city.isWork ? 1 : 0,
        height,
        color: zoneColor,
      },
      geometry: {
        type: 'Polygon',
        coordinates: makeSquarePoly(city.center[0], city.center[1], 0.16 + ratio * 0.16),
      },
    });

    labelFeatures.push({
      type: 'Feature',
      properties: {
        id: city.id,
        name: city.name,
        country: city.country,
        days: city.days,
        visits: city.visits,
        hours: city.hours,
        color: zoneColor,
        rankScore: city.days * 10 + city.visits,
      },
      geometry: {
        type: 'Point',
        coordinates: city.center,
      },
    });
  }

  return {
    towers: { type: 'FeatureCollection', features: towerFeatures },
    labels: { type: 'FeatureCollection', features: labelFeatures },
  };
}

export function buildCityDetailGeoJSON(yearData, activeCityId) {
  const pathFeatures = [];
  const hotspotFeatures = [];

  if (!yearData) {
    return {
      paths: { type: 'FeatureCollection', features: [] },
      hotspots: { type: 'FeatureCollection', features: [] },
    };
  }

  // Include all available cityPaths (or focus city if set)
  const pathEntries = activeCityId && yearData.cityPaths?.[activeCityId]
    ? [[activeCityId, yearData.cityPaths[activeCityId]]]
    : Object.entries(yearData.cityPaths || {});

  for (const [cityId, lines] of pathEntries) {
    for (const coords of lines) {
      if (coords.length < 2) continue;
      pathFeatures.push({
        type: 'Feature',
        properties: { cityId },
        geometry: { type: 'LineString', coordinates: coords },
      });
    }
  }

  // Build city hotspot markers (empty in city-level privacy mode)
  const targetCities = activeCityId
    ? yearData.cities.filter((c) => c.id === activeCityId)
    : yearData.cities.slice(0, 12);

  for (const city of targetCities) {
    for (const hs of city.hotspots || []) {
      const color = hs.zone === 'R' ? '#fcee0a' : hs.zone === 'I' ? '#ff2a85' : '#00f0ff';
      const height = Math.min(260, 28 + Math.round(Math.log1p(hs.hours + hs.visits) * 34));
      hotspotFeatures.push({
        type: 'Feature',
        properties: {
          zone: hs.zone,
          visits: hs.visits,
          hours: hs.hours,
          color,
          height,
        },
        geometry: {
          type: 'Polygon',
          coordinates: makeSquarePoly(hs.lng, hs.lat, 0.0007),
        },
      });
    }
  }

  return {
    paths: { type: 'FeatureCollection', features: pathFeatures },
    hotspots: { type: 'FeatureCollection', features: hotspotFeatures },
  };
}

/**
 * Precomputes flattened route polylines + packet descriptors for smooth 60/30fps packet animation.
 */
export function buildPacketRoutes(arcs = [], highlightArc = null, cityPathsObj = null, activeCityId = null) {
  const routes = [];

  // 1. World / regional fiber routes (from travel arcs)
  const topArcs = arcs.slice(0, 150); // stream packets across all major global routes
  for (let i = 0; i < topArcs.length; i++) {
    const arc = topArcs[i];
    const segs = buildGreatCircleCoords(arc.from, arc.to, arc.km > 2500 ? 48 : 24);
    const isHighlight =
      highlightArc &&
      arc.fromCity === highlightArc.fromCity &&
      arc.toCity === highlightArc.toCity &&
      arc.km === highlightArc.km;

    const color = isHighlight
      ? '#fcee0a'
      : arc.mode === 'FLYING'
      ? '#ff2a85'
      : '#00f0ff';

    for (const coords of segs) {
      if (coords.length < 2) continue;
      // More packets on busier or highlighted routes
      const packetCount = isHighlight ? 3 : (arc.count || 1) >= 4 ? 2 : 1;
      const speed = isHighlight ? 0.24 : arc.mode === 'FLYING' ? 0.16 + (i % 5) * 0.025 : 0.12 + (i % 4) * 0.02;
      routes.push({
        kind: 'world',
        coords,
        color,
        isHighlight: isHighlight ? 1 : 0,
        packetCount,
        speed,
        phaseOffset: (i * 0.193) % 1,
      });
    }
  }

  // 2. City street-level fiber packets (active when zoomed into city)
  if (cityPathsObj) {
    const entries =
      activeCityId && cityPathsObj[activeCityId]
        ? [[activeCityId, cityPathsObj[activeCityId]]]
        : Object.entries(cityPathsObj).slice(0, 4);

    let idx = 0;
    for (const [, lines] of entries) {
      for (const coords of lines.slice(0, 35)) {
        if (coords.length < 2) continue;
        routes.push({
          kind: 'city',
          coords,
          color: idx % 3 === 0 ? '#fcee0a' : idx % 3 === 1 ? '#ff2a85' : '#00f0ff',
          isHighlight: 0,
          packetCount: 1,
          speed: 0.22 + (idx % 5) * 0.04,
          phaseOffset: (idx * 0.271) % 1,
        });
        idx++;
      }
    }
  }

  return routes;
}

function samplePolyline(coords, t) {
  const n = coords.length - 1;
  if (n <= 0) return coords[0];
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * n;
  const idx = Math.min(n - 1, Math.floor(scaled));
  const frac = scaled - idx;
  const a = coords[idx];
  const b = coords[idx + 1];
  return [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
}

function samplePolylineSlice(coords, tStart, tEnd) {
  const pts = [];
  const steps = 6;
  for (let s = 0; s <= steps; s++) {
    const t = tStart + ((tEnd - tStart) * s) / steps;
    pts.push(samplePolyline(coords, t));
  }
  return pts;
}

/**
 * Computes current packet head points & glowing comet trails for timestamp `timeSec`.
 */
export function computePacketFrame(routes, timeSec, currentZoom) {
  const showCity = currentZoom >= 9.5;
  const showWorld = currentZoom < 11.2;

  const headFeatures = [];
  const trailFeatures = [];

  for (const r of routes) {
    if (r.kind === 'city' && !showCity) continue;
    if (r.kind === 'world' && !showWorld) continue;

    const trailLen = r.isHighlight ? 0.14 : r.kind === 'city' ? 0.18 : 0.11;

    for (let p = 0; p < r.packetCount; p++) {
      const t = (timeSec * r.speed + r.phaseOffset + p / r.packetCount) % 1;
      const head = samplePolyline(r.coords, t);
      const tailStart = Math.max(0, t - trailLen);

      headFeatures.push({
        type: 'Feature',
        properties: {
          color: r.color,
          isHighlight: r.isHighlight,
          kind: r.kind,
        },
        geometry: { type: 'Point', coordinates: head },
      });

      if (t > 0.02) {
        trailFeatures.push({
          type: 'Feature',
          properties: {
            color: r.color,
            isHighlight: r.isHighlight,
            kind: r.kind,
          },
          geometry: {
            type: 'LineString',
            coordinates: samplePolylineSlice(r.coords, tailStart, t),
          },
        });
      }
    }
  }

  return {
    heads: { type: 'FeatureCollection', features: headFeatures },
    trails: { type: 'FeatureCollection', features: trailFeatures },
  };
}
