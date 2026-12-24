const OVERPASS_ENDPOINTS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.vk.com/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

const PHOTON_URL = 'https://photon.komoot.io/api/';

const AYURVEDA_NAME_RE =
  /\b(ayurved\w*|vaidya\w*|panchakarma|patanjali|kottakkal|arya\s+vaidya|ayush|chikitsalaya|aushadhalaya|rasashala|bams|jiva\s+ayurved\w*|sri\s+sri\s+tattva|baidyanath|kerala\s+ayurved\w*|himalaya\s+wellness|zandu|hamdard|dhanwantari|dhanvantari)\b/i;

const EXCLUDED_KEYS = new Set([
  'highway',
  'railway',
  'waterway',
  'natural',
  'landuse',
  'boundary',
  'place',
  'public_transport',
  'route',
]);

const EXCLUDED_VALUES = new Set([
  'restaurant',
  'cafe',
  'fast_food',
  'bar',
  'pub',
  'hotel',
  'motel',
  'guest_house',
  'hostel',
  'supermarket',
  'department_store',
  'mall',
  'bus_stop',
  'bus_station',
  'fuel',
  'bank',
  'atm',
  'place_of_worship',
  'park',
  'parking',
]);

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Number((2 * 6371 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

function makeBbox(lat, lng, halfDeg = 0.14) {
  return {
    south: Math.max(6, Number((lat - halfDeg).toFixed(5))),
    west: Math.max(68, Number((lng - halfDeg).toFixed(5))),
    north: Math.min(38, Number((lat + halfDeg).toFixed(5))),
    east: Math.min(98, Number((lng + halfDeg).toFixed(5))),
  };
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function classifyCenter(name, amenity = '', healthcare = '', speciality = '', shop = '') {
  const low = name.toLowerCase();
  let facilityType = 'clinic';
  if (low.includes('panchakarma') || speciality.includes('panchakarma')) {
    facilityType = 'panchakarma_center';
  } else if (
    amenity === 'hospital' ||
    healthcare === 'hospital' ||
    low.includes('hospital') ||
    low.includes('college')
  ) {
    facilityType = 'hospital';
  } else if (
    amenity === 'doctors' ||
    healthcare === 'doctor' ||
    low.startsWith('dr.') ||
    low.startsWith('dr ') ||
    low.startsWith('vaidya ')
  ) {
    facilityType = 'practitioner';
  }

  const specs = ['General Ayurveda'];
  if (facilityType === 'panchakarma_center' || low.includes('panchakarma')) specs.push('Panchakarma');
  if (facilityType === 'hospital') specs.push('Ayurvedic Hospital');
  if (/skin|derma|kushtha/i.test(low)) specs.push('Skin Care');
  if (/joint|ortho|spine|arthritis|pain/i.test(low)) specs.push('Joint Care');
  if (/gastro|digest|stomach|liver/i.test(low)) specs.push('Digestive Disorders');
  if (/women|gynae|maternity|streeroga/i.test(low)) specs.push("Women's Health");
  if (
    amenity === 'pharmacy' ||
    ['herbalist', 'chemist', 'health_food', 'medical_supply'].includes(shop) ||
    /aushadhalaya|pharmacy|medical|store|dispensary|patanjali/i.test(low)
  ) {
    specs.push('Herbal Dispensary');
  }

  return { facilityType, specializations: [...new Set(specs)] };
}

function parseOverpassElement(elem, refLat, refLng, cityHint, stateHint) {
  const tags = elem?.tags || {};
  const name = String(tags.name || tags['name:en'] || '').replace(/\s+/g, ' ').trim();
  if (name.length < 3) return null;

  for (const k of EXCLUDED_KEYS) {
    if (k in tags) return null;
  }
  const amenity = String(tags.amenity || '').toLowerCase();
  const shop = String(tags.shop || '').toLowerCase();
  const tourism = String(tags.tourism || '').toLowerCase();
  if (EXCLUDED_VALUES.has(amenity) || EXCLUDED_VALUES.has(shop) || EXCLUDED_VALUES.has(tourism)) {
    return null;
  }

  const healthcare = String(tags.healthcare || '').toLowerCase();
  const speciality = String(tags['healthcare:speciality'] || '').toLowerCase();
  const explicitAyush = /ayurved|ayush|panchakarma/i.test(speciality);
  if (!explicitAyush && !AYURVEDA_NAME_RE.test(name)) return null;

  const lat = Number(elem.lat ?? elem.center?.lat);
  const lng = Number(elem.lon ?? elem.center?.lon);
  if (Number.isNaN(lat) || Number.isNaN(lng) || lat < 6 || lat > 38 || lng < 68 || lng > 98) {
    return null;
  }

  const { facilityType, specializations } = classifyCenter(
    name,
    amenity,
    healthcare,
    speciality,
    shop
  );

  const city = (tags['addr:city'] || tags['addr:town'] || tags['addr:district'] || cityHint || 'India').trim();
  const state = (tags['addr:state'] || stateHint || 'India').trim();
  const rawPin = String(tags['addr:postcode'] || '').replace(/\D+/g, '');
  const pincode = rawPin.length === 6 ? rawPin : null;

  const addrParts = [
    tags['addr:housename'],
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:block'],
    tags['addr:neighbourhood'] || tags['addr:suburb'] || tags['addr:quarter'],
  ]
    .map((p) => String(p || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const line1 =
    String(tags['addr:full'] || '').trim() ||
    [...new Set(addrParts)].join(', ') ||
    `${city}, ${state}`;

  let website = tags.website || tags['contact:website'] || null;
  if (website && !/^https?:\/\//i.test(website)) website = `https://${website.trim()}`;

  const extId = `osm_${elem.type || 'node'}_${elem.id}`;
  return {
    id: extId,
    external_id: extId,
    name: name.slice(0, 150),
    facility_type: facilityType,
    qualifications: ['OpenStreetMap Live Listing'],
    specializations,
    languages: ['Hindi', 'English'],
    address: { line1: line1.slice(0, 250), city, state, pincode },
    location: { type: 'Point', coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))] },
    contact: {
      phone: (tags.phone || tags['contact:phone'] || tags.mobile || '').trim() || null,
      website,
      timings: (tags.opening_hours || '').trim() || null,
    },
    teleconsultation_available: false,
    consultation_fee_inr: null,
    verified: true,
    distance_km: haversineKm(refLat, refLng, lat, lng),
    source: 'openstreetmap_live',
    attribution: '© OpenStreetMap contributors (ODbL)',
  };
}

function parsePhotonFeature(feature, bbox, refLat, refLng, cityHint, stateHint) {
  const coords = feature?.geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length !== 2) return null;
  const lng = Number(coords[0]);
  const lat = Number(coords[1]);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
  if (lat < bbox.south || lat > bbox.north || lng < bbox.west || lng > bbox.east) return null;

  const props = feature.properties || {};
  const name = String(props.name || '').replace(/\s+/g, ' ').trim();
  if (name.length < 3 || !AYURVEDA_NAME_RE.test(name)) return null;

  const osmKey = String(props.osm_key || '').toLowerCase();
  const osmVal = String(props.osm_value || '').toLowerCase();
  if (EXCLUDED_KEYS.has(osmKey) || EXCLUDED_VALUES.has(osmVal)) return null;

  const { facilityType, specializations } = classifyCenter(
    name,
    osmKey === 'amenity' ? osmVal : '',
    osmKey === 'healthcare' ? osmVal : '',
    '',
    osmKey === 'shop' ? osmVal : ''
  );

  const city = String(props.city || props.county || cityHint || 'India').trim();
  const state = String(props.state || stateHint || 'India').trim();
  const rawPin = String(props.postcode || '').replace(/\D+/g, '');
  const pincode = rawPin.length === 6 ? rawPin : null;
  const addrParts = [props.housenumber, props.street, props.locality || props.district]
    .map((p) => String(p || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const line1 = [...new Set(addrParts)].join(', ') || `${city}, ${state}`;

  const typeMap = { N: 'node', W: 'way', R: 'relation' };
  const elemType = typeMap[String(props.osm_type || '').toUpperCase()] || 'node';
  const extId = `osm_${elemType}_${props.osm_id || `${lat.toFixed(4)}_${lng.toFixed(4)}`}`;

  return {
    id: extId,
    external_id: extId,
    name: name.slice(0, 150),
    facility_type: facilityType,
    qualifications: ['OpenStreetMap Live Listing'],
    specializations,
    languages: ['Hindi', 'English'],
    address: { line1: line1.slice(0, 250), city, state, pincode },
    location: { type: 'Point', coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))] },
    contact: { phone: null, website: null, timings: null },
    teleconsultation_available: false,
    consultation_fee_inr: null,
    verified: true,
    distance_km: haversineKm(refLat, refLng, lat, lng),
    source: 'openstreetmap_live',
    attribution: '© OpenStreetMap contributors (ODbL)',
  };
}

async function queryBrowserOverpass(bbox, refLat, refLng, cityHint, stateHint) {
  const b = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;
  const ql =
    `[out:json][timeout:10];(` +
    `nw["healthcare:speciality"~"ayurved|ayush|panchakarma",i](${b});` +
    `nw["amenity"~"clinic|hospital|doctors|pharmacy"]["name"~"ayurved|vaidya|panchakarma|patanjali|kottakkal|ayush|chikitsalaya|aushadhalaya|jiva|baidyanath",i](${b});` +
    `nw["healthcare"]["name"~"ayurved|vaidya|panchakarma|patanjali|kottakkal|ayush|chikitsalaya|aushadhalaya|jiva|baidyanath",i](${b});` +
    `node["shop"~"herbalist|chemist|health_food|medical_supply"]["name"~"ayurved|patanjali|kottakkal|baidyanath|vaidya|aushadhalaya|jiva",i](${b});` +
    `);out center 100;`;

  const body = `data=${encodeURIComponent(ql)}`;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const resp = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          body,
        },
        9000
      );
      if (!resp.ok) continue;
      const json = await resp.json();
      const elements = Array.isArray(json?.elements) ? json.elements : [];
      if (json?.remark && elements.length === 0) continue;
      return elements
        .map((el) => parseOverpassElement(el, refLat, refLng, cityHint, stateHint))
        .filter(Boolean);
    } catch {
      continue;
    }
  }
  return [];
}

async function queryBrowserPhoton(bbox, refLat, refLng, cityHint, stateHint) {
  const bboxStr = `${bbox.west},${bbox.south},${bbox.east},${bbox.north}`;
  const terms = cityHint
    ? [`ayurveda ${cityHint}`, `panchakarma ${cityHint}`, `patanjali ${cityHint}`]
    : ['ayurveda', 'panchakarma', 'patanjali'];

  const results = await Promise.allSettled(
    terms.map(async (q) => {
      const url = `${PHOTON_URL}?q=${encodeURIComponent(q)}&lat=${refLat}&lon=${refLng}&bbox=${bboxStr}&limit=25&lang=en`;
      const resp = await fetchWithTimeout(url, {}, 6000);
      if (!resp.ok) return [];
      const json = await resp.json();
      return Array.isArray(json?.features) ? json.features : [];
    })
  );

  const cards = [];
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    for (const feat of r.value) {
      const card = parsePhotonFeature(feat, bbox, refLat, refLng, cityHint, stateHint);
      if (card) cards.push(card);
    }
  }
  return cards;
}

function mergeAndDedupe(primary, secondary) {
  const merged = [];
  const seenIds = new Set();
  const seenKeys = new Set();

  for (const card of [...primary, ...secondary]) {
    if (seenIds.has(card.external_id)) continue;
    const [lng, lat] = card.location.coordinates;
    const key = `${card.name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 28)}:${lat.toFixed(3)}:${lng.toFixed(3)}`;
    if (seenKeys.has(key)) continue;
    seenIds.add(card.external_id);
    seenKeys.add(key);
    merged.push(card);
  }

  merged.sort((a, b) => (a.distance_km ?? 9999) - (b.distance_km ?? 9999));
  return merged;
}

export async function fetchLiveAyurvedaFromBrowser({
  lat,
  lng,
  cityHint = '',
  stateHint = 'India',
  specialization = '',
}) {
  const runPass = async (halfDeg) => {
    const bbox = makeBbox(lat, lng, halfDeg);
    const [overpassCards, photonCards] = await Promise.all([
      queryBrowserOverpass(bbox, lat, lng, cityHint, stateHint),
      queryBrowserPhoton(bbox, lat, lng, cityHint, stateHint),
    ]);
    return mergeAndDedupe(overpassCards, photonCards);
  };

  let items = await runPass(0.14);
  let expanded = false;

  // If 0 mapped right inside the city/town, expand outward (~35 km radius)
  if (items.length === 0) {
    items = await runPass(0.32);
    expanded = items.length > 0;
  }

  if (specialization) {
    const target = specialization.toLowerCase();
    items = items.filter((c) => (c.specializations || []).some((s) => s.toLowerCase() === target));
  }

  return {
    items,
    fallbackNotice: expanded
      ? `No Ayurvedic centers were mapped right inside ${cityHint || 'your exact location'}. Showing ${items.length} live centers from nearby surrounding areas.`
      : null,
  };
}