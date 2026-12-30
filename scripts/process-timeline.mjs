import fs from 'node:fs';
import path from 'node:path';
import cities from 'all-the-cities';
import countries from 'i18n-iso-countries';
import enLocale from 'i18n-iso-countries/langs/en.json' with { type: 'json' };

countries.registerLocale(enLocale);

const INPUT_PATH =
  process.platform === 'linux'
    ? '/mnt/c/Users/mravg/Downloads/Zeitachse.json'
    : 'C:\\Users\\mravg\\Downloads\\Zeitachse.json';
const OUT_DIR = path.resolve(process.cwd(), 'public', 'data');
const YEARS_DIR = path.join(OUT_DIR, 'years');
fs.mkdirSync(YEARS_DIR, { recursive: true });

// 1. Build a fast spatial grid index over all-the-cities (prefer population >= 5000, fallback all)
console.log(`Indexing ${cities.length} world cities...`);
const CELL_SIZE = 1.0; // 1 degree grid
const gridMajor = new Map();
const gridAll = new Map();

function cellKey(lat, lng) {
  return `${Math.floor(lat / CELL_SIZE)},${Math.floor(lng / CELL_SIZE)}`;
}

for (const c of cities) {
  const lng = c.loc.coordinates[0];
  const lat = c.loc.coordinates[1];
  const entry = {
    name: c.name,
    cc: c.country,
    lat,
    lng,
    pop: c.population || 0,
  };
  const key = cellKey(lat, lng);
  if (!gridAll.has(key)) gridAll.set(key, []);
  gridAll.get(key).push(entry);

  if (entry.pop >= 15000) {
    if (!gridMajor.has(key)) gridMajor.set(key, []);
    gridMajor.get(key).push(entry);
  }
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const geoCache = new Map();

function reverseGeocode(lat, lng) {
  const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  if (geoCache.has(cacheKey)) return geoCache.get(cacheKey);

  // Special handling for Antarctica & Drake Passage (not in world-cities DB)
  if (lat <= -57.0 && lng >= -75 && lng <= -50) {
    let antRes;
    if (lat <= -66.0) {
      antRes = {
        city: 'Antarctic Circle (66°33′S)',
        countryCode: 'AQ',
        country: 'Antarctica',
        cityLat: -66.87,
        cityLng: -66.79,
      };
    } else if (lat <= -64.2) {
      antRes = {
        city: 'Lemaire Channel',
        countryCode: 'AQ',
        country: 'Antarctica',
        cityLat: -65.08,
        cityLng: -64.04,
      };
    } else if (lat <= -60.5) {
      antRes = {
        city: 'South Shetland Islands',
        countryCode: 'AQ',
        country: 'Antarctica',
        cityLat: -63.0,
        cityLng: -60.5,
      };
    } else {
      antRes = {
        city: 'Drake Passage',
        countryCode: 'AQ',
        country: 'Antarctica',
        cityLat: -58.65,
        cityLng: -64.6,
      };
    }
    geoCache.set(cacheKey, antRes);
    return antRes;
  }

  const baseLat = Math.floor(lat / CELL_SIZE);
  const baseLng = Math.floor(lng / CELL_SIZE);

  // First check major cities within ~30km (weighted slightly by population so suburbs resolve to Zurich/London/etc. when appropriate,
  // while distinct towns > 20km away stay distinct)
  let bestMajor = null;
  let bestMajorScore = Infinity;

  for (let dLat = -1; dLat <= 1; dLat++) {
    for (let dLng = -1; dLng <= 1; dLng++) {
      const list = gridMajor.get(`${baseLat + dLat},${baseLng + dLng}`);
      if (!list) continue;
      for (const c of list) {
        const d = haversineKm(lat, lng, c.lat, c.lng);
        // Metro radius scales gently with population (e.g., 100k -> 14km, 1M -> 24km, 10M -> 35km)
        const metroRadius = Math.min(35, Math.max(8, Math.log10(Math.max(c.pop, 1000)) * 6 - 14));
        const score = d - Math.min(metroRadius * 0.45, 12);
        if (d <= Math.max(metroRadius, 22) && score < bestMajorScore) {
          bestMajorScore = score;
          bestMajor = { ...c, distKm: d };
        }
      }
    }
  }

  let chosen = bestMajor;
  if (!chosen) {
    // Fallback to nearest city in gridAll
    let bestAny = null;
    let bestDist = Infinity;
    for (let radius = 1; radius <= 2 && !bestAny; radius++) {
      for (let dLat = -radius; dLat <= radius; dLat++) {
        for (let dLng = -radius; dLng <= radius; dLng++) {
          const list = gridAll.get(`${baseLat + dLat},${baseLng + dLng}`);
          if (!list) continue;
          for (const c of list) {
            const d = haversineKm(lat, lng, c.lat, c.lng);
            if (d < bestDist) {
              bestDist = d;
              bestAny = { ...c, distKm: d };
            }
          }
        }
      }
    }
    chosen = bestAny;
  }

  const cleanCityName = chosen
    ? chosen.name
        .replace(/\s*\(Kreis\s+\d+\).*$/i, '')
        .replace(/\s*\(Stadtkreis\s+\d+\).*$/i, '')
        .replace(/\s*\/\s*.*$/, '')
        .trim()
    : null;

  // Snap to public city center rounded to 2 decimal places (~1.1 km city-level precision)
  const res = chosen
    ? {
        city: cleanCityName || chosen.name,
        countryCode: chosen.cc,
        country: countries.getName(chosen.cc, 'en') || chosen.cc,
        cityLat: Number(chosen.lat.toFixed(2)),
        cityLng: Number(chosen.lng.toFixed(2)),
      }
    : {
        city: 'Uncharted Sector',
        countryCode: 'XX',
        country: 'International Waters',
        cityLat: Number(lat.toFixed(1)),
        cityLng: Number(lng.toFixed(1)),
      };

  geoCache.set(cacheKey, res);
  return res;
}

function parseLatLng(str) {
  if (!str || typeof str !== 'string') return null;
  const parts = str.replace(/°/g, '').split(',');
  if (parts.length !== 2) return null;
  const lat = parseFloat(parts[0].trim());
  const lng = parseFloat(parts[1].trim());
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return [lat, lng];
}

function normalizeMode(raw) {
  if (!raw) return 'OTHER';
  if (raw === 'FLYING') return 'FLYING';
  if (raw === 'IN_PASSENGER_VEHICLE' || raw === 'IN_VEHICLE' || raw === 'IN_TAXI' || raw === 'MOTORCYCLING') return 'DRIVING';
  if (raw === 'IN_TRAIN' || raw === 'IN_TRAM' || raw === 'IN_SUBWAY') return 'RAIL';
  if (raw === 'IN_BUS') return 'BUS';
  if (raw === 'CYCLING') return 'CYCLING';
  if (raw === 'WALKING' || raw === 'RUNNING') return 'WALKING';
  if (raw === 'IN_FERRY' || raw === 'BOATING' || raw === 'SAILING') return 'WATER';
  return 'OTHER';
}

console.log('Reading Zeitachse.json...');
const raw = JSON.parse(fs.readFileSync(INPUT_PATH, 'utf8'));
const segments = raw.semanticSegments || [];
console.log(`Loaded ${segments.length} semanticSegments.`);

function createYearBucket(yearKey) {
  return {
    year: yearKey,
    totalKm: 0,
    visitsCount: 0,
    tripsCount: 0,
    flightsCount: 0,
    activeDays: new Set(),
    monthKm: Array(12).fill(0),
    modeKm: {},
    modeCounts: {},
    cities: new Map(), // key: "City|CC"
    countries: new Map(), // key: CC
    arcs: [], // long-distance journeys (>= 80km or flying)
    longestTrip: null,
    cityPaths: new Map(), // key: "City|CC" -> array of [ [lng, lat], ... ]
    cityHotspots: new Map(), // key: "City|CC" -> Map of rounded coord -> {lat, lng, visits, hours, type}
  };
}

const buckets = new Map();
function getBucket(yr) {
  if (!buckets.has(yr)) buckets.set(yr, createYearBucket(yr));
  return buckets.get(yr);
}
const allBucket = createYearBucket('all');

function recordVisit(bucket, lat, lng, startIso, endIso, semanticType) {
  const geo = reverseGeocode(lat, lng);
  if (geo.countryCode === 'XX') return;

  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  const hours = Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs
    ? Math.min((endMs - startMs) / 3600000, 168) // cap single segment at 7d
    : 1;
  const dayStr = startIso.slice(0, 10);

  bucket.visitsCount++;
  bucket.activeDays.add(dayStr);

  const cityKey = `${geo.city}|${geo.countryCode}`;
  if (!bucket.cities.has(cityKey)) {
    bucket.cities.set(cityKey, {
      id: cityKey,
      name: geo.city,
      country: geo.country,
      countryCode: geo.countryCode,
      lat: geo.cityLat,
      lng: geo.cityLng,
      visits: 0,
      hours: 0,
      days: new Set(),
      firstVisit: dayStr,
      lastVisit: dayStr,
    });
  }
  const c = bucket.cities.get(cityKey);
  c.visits++;
  c.hours += hours;
  c.days.add(dayStr);
  if (dayStr && (!c.firstVisit || dayStr < c.firstVisit)) c.firstVisit = dayStr;
  if (dayStr && (!c.lastVisit || dayStr > c.lastVisit)) c.lastVisit = dayStr;

  // Country stats (computed strictly from snapped city centers, never exact user coordinates)
  if (!bucket.countries.has(geo.countryCode)) {
    bucket.countries.set(geo.countryCode, {
      code: geo.countryCode,
      name: geo.country,
      visits: 0,
      hours: 0,
      days: new Set(),
      cities: new Set(),
      minLat: geo.cityLat,
      maxLat: geo.cityLat,
      minLng: geo.cityLng,
      maxLng: geo.cityLng,
      latSum: 0,
      lngSum: 0,
      pts: 0,
    });
  }
  const co = bucket.countries.get(geo.countryCode);
  co.visits++;
  co.hours += hours;
  co.days.add(dayStr);
  co.cities.add(geo.city);
  co.minLat = Math.min(co.minLat, geo.cityLat);
  co.maxLat = Math.max(co.maxLat, geo.cityLat);
  co.minLng = Math.min(co.minLng, geo.cityLng);
  co.maxLng = Math.max(co.maxLng, geo.cityLng);
  co.latSum += geo.cityLat;
  co.lngSum += geo.cityLng;
  co.pts++;
}

function recordActivity(bucket, startLL, endLL, distMeters, rawMode, startIso) {
  const mode = normalizeMode(rawMode);
  const directKm = haversineKm(startLL[0], startLL[1], endLL[0], endLL[1]);
  let km = (Number(distMeters) || 0) / 1000;
  if (km <= 0 && directKm > 0.05) km = directKm;
  // Filter obvious GPS glitch spikes (> 18,000 km single segment)
  if (km > 18000 || directKm > 18000) return;

  bucket.tripsCount++;
  bucket.totalKm += km;
  bucket.modeKm[mode] = (bucket.modeKm[mode] || 0) + km;
  bucket.modeCounts[mode] = (bucket.modeCounts[mode] || 0) + 1;

  const monthIdx = parseInt(startIso.slice(5, 7), 10) - 1;
  if (monthIdx >= 0 && monthIdx < 12) bucket.monthKm[monthIdx] += km;
  bucket.activeDays.add(startIso.slice(0, 10));

  const isRealFlight = mode === 'FLYING' && directKm >= 80;
  if (isRealFlight) bucket.flightsCount++;

  // Record arcs snapped strictly to public city centers (no exact start/end addresses)
  if (isRealFlight || directKm >= 80) {
    const fromGeo = reverseGeocode(startLL[0], startLL[1]);
    const toGeo = reverseGeocode(endLL[0], endLL[1]);
    if (fromGeo.city === toGeo.city && fromGeo.countryCode === toGeo.countryCode) return;
    const arc = {
      from: [fromGeo.cityLng, fromGeo.cityLat],
      to: [toGeo.cityLng, toGeo.cityLat],
      fromCity: fromGeo.city,
      fromCountry: fromGeo.country,
      fromCC: fromGeo.countryCode,
      toCity: toGeo.city,
      toCountry: toGeo.country,
      toCC: toGeo.countryCode,
      mode: isRealFlight ? 'FLYING' : mode,
      km: Math.round(Math.max(km, directKm)),
      date: startIso.slice(0, 10),
    };
    bucket.arcs.push(arc);

    if (!bucket.longestTrip || arc.km > bucket.longestTrip.km) {
      bucket.longestTrip = arc;
    }
  }
}

function recordPath(bucket, points) {
  if (!points || points.length < 2) return;
  const parsed = [];
  for (const p of points) {
    const ll = parseLatLng(p.point);
    if (!ll) continue;
    if (parsed.length > 0) {
      const prev = parsed[parsed.length - 1];
      const d = haversineKm(prev[1], prev[0], ll[0], ll[1]);
      if (d < 0.04) continue; // skip <40m jitter
      if (d > 50) continue; // skip teleportation jumps
    }
    parsed.push([Number(ll[1].toFixed(5)), Number(ll[0].toFixed(5))]);
  }
  if (parsed.length < 2) return;

  const mid = parsed[Math.floor(parsed.length / 2)];
  const geo = reverseGeocode(mid[1], mid[0]);
  if (geo.countryCode === 'XX') return;
  const cityKey = `${geo.city}|${geo.countryCode}`;

  if (!bucket.cityPaths.has(cityKey)) bucket.cityPaths.set(cityKey, []);
  const arr = bucket.cityPaths.get(cityKey);
  if (arr.length < 180) {
    arr.push(parsed.slice(0, 40)); // cap per polyline
  }
}

console.log('Processing segments...');
for (let i = 0; i < segments.length; i++) {
  const seg = segments[i];
  const st = seg.startTime || '';
  const yr = st.slice(0, 4);
  if (!/^\d{4}$/.test(yr)) continue;
  const yb = getBucket(yr);

  if (seg.visit) {
    const tc = seg.visit.topCandidate;
    const ll = parseLatLng(tc?.placeLocation?.latLng);
    if (ll) {
      recordVisit(yb, ll[0], ll[1], st, seg.endTime || st, tc.semanticType);
      recordVisit(allBucket, ll[0], ll[1], st, seg.endTime || st, tc.semanticType);
    }
  } else if (seg.activity) {
    const a = seg.activity;
    const startLL = parseLatLng(a.start?.latLng);
    const endLL = parseLatLng(a.end?.latLng);
    if (startLL && endLL) {
      const mode = a.topCandidate?.type;
      recordActivity(yb, startLL, endLL, a.distanceMeters, mode, st);
      recordActivity(allBucket, startLL, endLL, a.distanceMeters, mode, st);
    }
  } else if (seg.timelinePath) {
    // Intentionally omitted to preserve city-level privacy (no street-level tracks)
  }
}

// Inject manual trip supplements (for gaps in Google Timeline Takeout)
const SUPPLEMENTS_PATH = path.resolve(process.cwd(), 'scripts', 'manual-supplements.json');
if (fs.existsSync(SUPPLEMENTS_PATH)) {
  const supp = JSON.parse(fs.readFileSync(SUPPLEMENTS_PATH, 'utf8'));
  const places = supp.places || {};
  console.log(`Applying ${(supp.trips || []).length} manual trip supplements...`);
  for (const trip of supp.trips || []) {
    for (const leg of trip.legs || []) {
      const fromP = places[leg.from];
      const toP = places[leg.to];
      if (!fromP || !toP) continue;
      const yr = leg.date.slice(0, 4);
      const yb = getBucket(yr);
      const distMeters = haversineKm(fromP.lat, fromP.lng, toP.lat, toP.lng) * 1000;
      const iso = `${leg.date}T12:00:00Z`;
      recordActivity(yb, [fromP.lat, fromP.lng], [toP.lat, toP.lng], distMeters, leg.mode, iso);
      recordActivity(allBucket, [fromP.lat, fromP.lng], [toP.lat, toP.lng], distMeters, leg.mode, iso);
    }
    for (const stay of trip.stays || []) {
      const p = places[stay.place];
      if (!p) continue;
      const yr = stay.start.slice(0, 4);
      const yb = getBucket(yr);
      const startMs = Date.parse(stay.start);
      const endMs = Date.parse(stay.end);
      const numVisits = Math.max(1, stay.visits || 1);
      const stepMs = Math.max(3600000, (endMs - startMs) / numVisits);
      for (let v = 0; v < numVisits; v++) {
        const vStart = new Date(startMs + v * stepMs).toISOString();
        const vEnd = new Date(Math.min(endMs, startMs + (v + 1) * stepMs)).toISOString();
        recordVisit(yb, p.lat, p.lng, vStart, vEnd, 'UNKNOWN');
        recordVisit(allBucket, p.lat, p.lng, vStart, vEnd, 'UNKNOWN');
      }
    }
  }
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const CLUSTER_RADIUS_KM = 30;

function clusterCities30km(rawCitiesMap) {
  // Sort by activity (days, then visits) so major hubs become cluster anchors
  const ordered = [...rawCitiesMap.values()].sort(
    (a, b) => b.days.size - a.days.size || b.visits - a.visits
  );

  const anchors = [];
  const cityRemap = new Map(); // oldId -> anchor

  for (const c of ordered) {
    let matched = null;
    let bestDist = Infinity;
    for (const a of anchors) {
      const d = haversineKm(c.lat, c.lng, a.lat, a.lng);
      if (d <= CLUSTER_RADIUS_KM && d < bestDist) {
        bestDist = d;
        matched = a;
      }
    }

    if (matched) {
      matched.visits += c.visits;
      matched.hours += c.hours;
      for (const day of c.days) matched.days.add(day);
      if (c.firstVisit && (!matched.firstVisit || c.firstVisit < matched.firstVisit)) {
        matched.firstVisit = c.firstVisit;
      }
      if (c.lastVisit && (!matched.lastVisit || c.lastVisit > matched.lastVisit)) {
        matched.lastVisit = c.lastVisit;
      }
      cityRemap.set(c.id, matched);
    } else {
      const anchor = {
        id: c.id,
        name: c.name,
        country: c.country,
        countryCode: c.countryCode,
        lat: c.lat,
        lng: c.lng,
        visits: c.visits,
        hours: c.hours,
        days: new Set(c.days),
        firstVisit: c.firstVisit || null,
        lastVisit: c.lastVisit || null,
      };
      anchors.push(anchor);
      cityRemap.set(c.id, anchor);
    }
  }

  // Helper to snap any [lat, lng] to nearest anchor within 30km
  function snapToAnchor(lat, lng, fallbackKey) {
    if (fallbackKey && cityRemap.has(fallbackKey)) return cityRemap.get(fallbackKey);
    let best = null;
    let bestD = Infinity;
    for (const a of anchors) {
      const d = haversineKm(lat, lng, a.lat, a.lng);
      if (d <= CLUSTER_RADIUS_KM && d < bestD) {
        bestD = d;
        best = a;
      }
    }
    return best;
  }

  return { anchors, cityRemap, snapToAnchor };
}

function finalizeBucket(bucket) {
  // 1. Cluster all cities within 30km radius (eliminates commuter suburbs & local destinations)
  const { anchors, snapToAnchor } = clusterCities30km(bucket.cities);

  const sortedCities = anchors
    .map((c) => ({
      id: c.id,
      name: c.name,
      country: c.country,
      countryCode: c.countryCode,
      center: [c.lng, c.lat],
      visits: c.visits,
      hours: Math.round(c.hours),
      days: c.days.size,
      firstVisit: c.firstVisit || null,
      lastVisit: c.lastVisit || null,
    }))
    .sort((a, b) => b.days - a.days || b.visits - a.visits);

  // Count clustered cities per country so country stats match the map nodes
  const clusteredCitiesByCountry = new Map();
  for (const c of sortedCities) {
    clusteredCitiesByCountry.set(
      c.countryCode,
      (clusteredCitiesByCountry.get(c.countryCode) || 0) + 1
    );
  }

  const sortedCountries = [...bucket.countries.values()]
    .map((c) => ({
      code: c.code,
      name: c.name,
      visits: c.visits,
      hours: Math.round(c.hours),
      days: c.days.size,
      citiesCount: clusteredCitiesByCountry.get(c.code) || 1,
      center: [
        Number((c.lngSum / Math.max(c.pts, 1)).toFixed(2)),
        Number((c.latSum / Math.max(c.pts, 1)).toFixed(2)),
      ],
      bbox: [
        Number(c.minLng.toFixed(2)),
        Number(c.minLat.toFixed(2)),
        Number(c.maxLng.toFixed(2)),
        Number(c.maxLat.toFixed(2)),
      ],
    }))
    .sort((a, b) => b.days - a.days || b.visits - a.visits);

  // 2. Remap & deduplicate arcs through the 30km city clusters (drops any intra-cluster commutes)
  const arcGroups = new Map();
  for (const rawArc of bucket.arcs) {
    const fromAnchor = snapToAnchor(rawArc.from[1], rawArc.from[0], `${rawArc.fromCity}|${rawArc.fromCC}`);
    const toAnchor = snapToAnchor(rawArc.to[1], rawArc.to[0], `${rawArc.toCity}|${rawArc.toCC}`);

    const fromCity = fromAnchor ? fromAnchor.name : rawArc.fromCity;
    const fromCC = fromAnchor ? fromAnchor.countryCode : rawArc.fromCC;
    const fromCountry = fromAnchor ? fromAnchor.country : rawArc.fromCountry;
    const fromCoord = fromAnchor ? [fromAnchor.lng, fromAnchor.lat] : rawArc.from;

    const toCity = toAnchor ? toAnchor.name : rawArc.toCity;
    const toCC = toAnchor ? toAnchor.countryCode : rawArc.toCC;
    const toCountry = toAnchor ? toAnchor.country : rawArc.toCountry;
    const toCoord = toAnchor ? [toAnchor.lng, toAnchor.lat] : rawArc.to;

    if (fromCity === toCity && fromCC === toCC) continue;
    if (haversineKm(fromCoord[1], fromCoord[0], toCoord[1], toCoord[0]) < CLUSTER_RADIUS_KM) continue;

    const k = `${fromCity}|${fromCC}|${toCity}|${toCC}|${rawArc.mode}`;
    if (!arcGroups.has(k)) {
      arcGroups.set(k, {
        ...rawArc,
        from: fromCoord,
        to: toCoord,
        fromCity,
        fromCountry,
        fromCC,
        toCity,
        toCountry,
        toCC,
        count: 1,
      });
    } else {
      const g = arcGroups.get(k);
      g.count++;
      if (rawArc.km > g.km) g.km = rawArc.km;
    }
  }
  const arcs = [...arcGroups.values()]
    .sort((a, b) => b.km - a.km)
    .slice(0, 600);

  // City-level privacy: omit street-level timeline paths
  const cityPathsOut = {};

  // Mode breakdown sorted
  const modes = Object.entries(bucket.modeKm)
    .map(([mode, km]) => ({
      mode,
      km: Math.round(km),
      trips: bucket.modeCounts[mode] || 0,
    }))
    .sort((a, b) => b.km - a.km);

  let busiestMonthIdx = 0;
  for (let m = 1; m < 12; m++) {
    if (bucket.monthKm[m] > bucket.monthKm[busiestMonthIdx]) busiestMonthIdx = m;
  }

  // Build curated Wrapped Chapters!
  const chapters = [];
  const labelYear = bucket.year === 'all' ? '2011–2026' : bucket.year;
  const earthLaps = Number((bucket.totalKm / 40075).toFixed(2));

  // Chapter 1: Global Overview
  const homeCity = sortedCities[0];
  chapters.push({
    id: 'overview',
    type: 'globe',
    badge: 'GLOBAL OVERVIEW',
    advisor: 'Global Router',
    title: bucket.year === 'all' ? '16 Years Across the Grid' : `${labelYear}: Your Global Footprint`,
    subtitle: `You logged ${Math.round(bucket.totalKm).toLocaleString()} km across ${sortedCountries.length} ${sortedCountries.length === 1 ? 'country' : 'countries'} and ${sortedCities.length} cities — ${earthLaps}× around the Earth.`,
    camera: {
      center: homeCity ? homeCity.center : [8.5, 47.4],
      zoom: 1.65,
      pitch: 12,
      bearing: 0,
    },
    stats: [
      { label: 'DISTANCE', value: `${Math.round(bucket.totalKm).toLocaleString()} km` },
      { label: 'COUNTRIES', value: `${sortedCountries.length}` },
      { label: 'CITIES', value: `${sortedCities.length}` },
      { label: 'FLIGHTS', value: `${bucket.flightsCount}` },
    ],
  });

  // Chapter 2: Primary City Hub (city-level zoom only)
  if (homeCity) {
    chapters.push({
      id: `city-home-${homeCity.id}`,
      type: 'city',
      cityId: homeCity.id,
      badge: 'PRIMARY HUB',
      advisor: 'Urban Network Node',
      title: `${homeCity.name}, ${homeCity.country}`,
      subtitle: `Your #1 hub in ${labelYear} with ${homeCity.days} active days and ${homeCity.visits.toLocaleString()} logged stops.`,
      camera: {
        center: homeCity.center,
        zoom: 10.2,
        pitch: 0,
        bearing: 0,
      },
      stats: [
        { label: 'DAYS', value: `${homeCity.days}` },
        { label: 'VISITS', value: `${homeCity.visits.toLocaleString()}` },
        { label: 'HOURS', value: `${homeCity.hours}h` },
      ],
    });
  }

  // Chapter 3..4: Top Foreign / Notable Countries (up to 3)
  const homeCountryCode = homeCity?.countryCode;
  const notableCountries = sortedCountries
    .filter((c) => c.code !== homeCountryCode && c.visits >= 2)
    .slice(0, 3);

  for (let i = 0; i < notableCountries.length; i++) {
    const co = notableCountries[i];
    const topCityInCountry = sortedCities.find((c) => c.countryCode === co.code);
    const span = Math.max(co.bbox[2] - co.bbox[0], co.bbox[3] - co.bbox[1]);
    const zoom = span > 15 ? 4.2 : span > 6 ? 5.2 : span > 2 ? 6.5 : 8.2;

    chapters.push({
      id: `country-${co.code}`,
      type: 'country',
      countryCode: co.code,
      cityId: topCityInCountry?.id,
      badge: `EXPEDITION #${i + 1}`,
      advisor: 'Regional Uplink',
      title: `${co.name}`,
      subtitle: `Spent ${co.days} ${co.days === 1 ? 'day' : 'days'} exploring ${co.citiesCount} ${co.citiesCount === 1 ? 'city' : 'cities'} in ${co.name}${topCityInCountry ? `, anchored around ${topCityInCountry.name}` : ''}.`,
      camera: {
        center: topCityInCountry ? topCityInCountry.center : co.center,
        zoom,
        pitch: 42,
        bearing: -25,
      },
      stats: [
        { label: 'DAYS', value: `${co.days}` },
        { label: 'CITIES', value: `${co.citiesCount}` },
        { label: 'VISITS', value: `${co.visits}` },
      ],
    });

    // If that country's top city has solid visits, add an isometric city zoom right after!
    if (topCityInCountry && topCityInCountry.visits >= 5 && i < 2) {
      chapters.push({
        id: `city-${topCityInCountry.id}`,
        type: 'city',
        cityId: topCityInCountry.id,
        badge: 'CITY SECTOR ZOOM',
        advisor: 'Sector Scanner',
        title: `${topCityInCountry.name}`,
        subtitle: `Touchdown in ${topCityInCountry.name}, ${topCityInCountry.country} — ${topCityInCountry.visits} places visited across ${topCityInCountry.days} ${topCityInCountry.days === 1 ? 'day' : 'days'}.`,
        camera: {
          center: topCityInCountry.center,
          zoom: 10.2,
          pitch: 0,
          bearing: 0,
        },
        stats: [
          { label: 'DAYS', value: `${topCityInCountry.days}` },
          { label: 'VISITS', value: `${topCityInCountry.visits}` },
          { label: 'HOURS', value: `${topCityInCountry.hours}h` },
        ],
      });
    }
  }

  // Also add a second domestic/regional city if user didn't leave home country much
  if (notableCountries.length < 2) {
    const secondCity = sortedCities.find((c) => c.id !== homeCity?.id && c.visits >= 3);
    if (secondCity) {
      chapters.push({
        id: `city-${secondCity.id}`,
        type: 'city',
        cityId: secondCity.id,
        badge: 'SECOND HUB',
        advisor: 'Regional Scanner',
        title: `${secondCity.name}, ${secondCity.country}`,
        subtitle: `Your #2 most visited city in ${labelYear}, with ${secondCity.visits} visits across ${secondCity.days} days.`,
        camera: {
          center: secondCity.center,
          zoom: 10.2,
          pitch: 0,
          bearing: 0,
        },
        stats: [
          { label: 'DAYS', value: `${secondCity.days}` },
          { label: 'VISITS', value: `${secondCity.visits}` },
          { label: 'HOURS', value: `${secondCity.hours}h` },
        ],
      });
    }
  }

  // Longest Journey Chapter
  if (bucket.longestTrip) {
    const lt = bucket.longestTrip;
    const midLng = (lt.from[0] + lt.to[0]) / 2;
    const midLat = (lt.from[1] + lt.to[1]) / 2;
    chapters.push({
      id: 'longest-trip',
      type: 'journey',
      badge: 'LONGEST HAUL',
      advisor: 'Long-Haul Trace',
      title: `${lt.fromCity} → ${lt.toCity}`,
      subtitle: `Your single longest recorded leg of ${labelYear}: ${lt.km.toLocaleString()} km (${lt.mode.toLowerCase()}) on ${lt.date}.`,
      camera: {
        center: [midLng, midLat],
        zoom: lt.km > 5000 ? 2.1 : lt.km > 1500 ? 3.2 : 5.0,
        pitch: 24,
        bearing: 0,
      },
      highlightArc: lt,
      stats: [
        { label: 'DISTANCE', value: `${lt.km.toLocaleString()} km` },
        { label: 'MODE', value: lt.mode },
        { label: 'DATE', value: lt.date },
      ],
    });
  }

  // Final System Report
  const topMode = modes[0];
  chapters.push({
    id: 'summary',
    type: 'summary',
    badge: 'ANNUAL SYSTEM REPORT',
    advisor: 'System Summary',
    title: `${labelYear} Wrapped Complete`,
    subtitle: `Busiest month: ${MONTH_NAMES[busiestMonthIdx]} (${Math.round(bucket.monthKm[busiestMonthIdx]).toLocaleString()} km). Top transit mode: ${topMode ? `${topMode.mode} (${topMode.km.toLocaleString()} km)` : 'Mixed'}.`,
    camera: {
      center: homeCity ? homeCity.center : [8.5, 47.4],
      zoom: 1.8,
      pitch: 0,
      bearing: 0,
    },
    stats: [
      { label: 'TOTAL KM', value: `${Math.round(bucket.totalKm).toLocaleString()}` },
      { label: 'ACTIVE DAYS', value: `${bucket.activeDays.size}` },
      { label: 'TOP MONTH', value: MONTH_NAMES[busiestMonthIdx] },
      { label: 'FLIGHTS', value: `${bucket.flightsCount}` },
    ],
  });

  // Cyberpunk Netfeed Ticker Headlines
  const ticker = [
    `NETFEED // LOGGED ${Math.round(bucket.totalKm).toLocaleString()} KM IN ${labelYear} (${earthLaps}x EARTH CIRCUMFERENCE)`,
    `TRANSIT LOG // ${bucket.flightsCount} FLIGHTS AND ${bucket.tripsCount.toLocaleString()} TRIPS RECORDED`,
    homeCity ? `PRIMARY NODE // ${homeCity.name.toUpperCase()} ACTIVE FOR ${homeCity.days} DAYS` : `PRIMARY NODE // GRID ONLINE`,
    notableCountries.length > 0
      ? `GLOBAL PING // ACTIVE UPLINKS IN ${notableCountries.map((c) => c.name.toUpperCase()).join(', ')}`
      : `LOCAL TRACE // HIGH DOMESTIC NETWORK ACTIVITY`,
    `NODE SYNC // ${sortedCities.length} CITIES CONNECTED ACROSS THE NETWORK`,
    `PEAK TRAFFIC // ${MONTH_NAMES[busiestMonthIdx].toUpperCase()} PEAKED AT ${Math.round(bucket.monthKm[busiestMonthIdx]).toLocaleString()} KM`,
  ];

  return {
    year: bucket.year,
    summary: {
      year: bucket.year,
      totalKm: Math.round(bucket.totalKm),
      earthLaps,
      visitsCount: bucket.visitsCount,
      tripsCount: bucket.tripsCount,
      flightsCount: bucket.flightsCount,
      countriesCount: sortedCountries.length,
      citiesCount: sortedCities.length,
      activeDays: bucket.activeDays.size,
      busiestMonth: MONTH_NAMES[busiestMonthIdx],
      topCountry: sortedCountries[0]?.name || 'Unknown',
      topCity: sortedCities[0]?.name || 'Unknown',
      topMode: topMode?.mode || 'MIXED',
      monthKm: bucket.monthKm.map((v) => Math.round(v)),
    },
    modes,
    countries: sortedCountries,
    cities: sortedCities,
    arcs,
    cityPaths: cityPathsOut,
    chapters,
    ticker,
  };
}

const yearKeys = [...buckets.keys()].sort();
const indexList = [];

for (const yr of yearKeys) {
  const out = finalizeBucket(buckets.get(yr));
  fs.writeFileSync(path.join(YEARS_DIR, `${yr}.json`), JSON.stringify(out));
  indexList.push(out.summary);
  console.log(
    `  ${yr}: ${out.summary.totalKm.toLocaleString().padStart(8)} km | ${String(out.summary.countriesCount).padStart(2)} countries | ${String(out.summary.citiesCount).padStart(3)} cities | ${String(out.summary.flightsCount).padStart(3)} flights | ${out.chapters.length} chapters`
  );
}

const allOut = finalizeBucket(allBucket);
fs.writeFileSync(path.join(YEARS_DIR, 'all.json'), JSON.stringify(allOut));

fs.writeFileSync(
  path.join(OUT_DIR, 'index.json'),
  JSON.stringify({
    generatedAt: new Date().toISOString(),
    allTime: allOut.summary,
    years: indexList.reverse(), // newest first for year picker
  }, null, 2)
);

console.log('Done! Generated public/data/index.json and per-year JSON files.');
