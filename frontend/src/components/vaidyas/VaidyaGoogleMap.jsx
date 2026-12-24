import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Navigation, LocateFixed, Radio } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const INDIA_CENTER = [22.9734, 78.6569];

const LIGHT_MAP_STYLE = [
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#CFE0D8' }] },
  { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#F3F6F3' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#D7E7DC' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#D4DFD7' }] },
  { featureType: 'all', elementType: 'labels.text.fill', stylers: [{ color: '#2E463D' }] },
];

const DARK_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#13211C' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#B7CEC3' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0B1612' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#091511' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#193128' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#1F362D' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#10201A' }] },
];

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function loadGoogleMapsScript(apiKey) {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (window.__saGoogleMapsPromise) return window.__saGoogleMapsPromise;

  window.__saGoogleMapsPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.maps) resolve(window.google.maps);
      else reject(new Error('Google Maps failed to initialize.'));
    };
    script.onerror = () => {
      window.__saGoogleMapsPromise = null;
      reject(new Error('Unable to load Google Maps script.'));
    };
    document.head.appendChild(script);
  });

  return window.__saGoogleMapsPromise;
}

function getCoordsFromVaidya(v) {
  const c = v?.location?.coordinates;
  if (!Array.isArray(c) || c.length !== 2) return null;
  const lng = Number(c[0]);
  const lat = Number(c[1]);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
  return { lat, lng };
}

function getVaidyaId(v) {
  return v?.id || v?._id || v?.external_id;
}

function createLeafletPinIcon(isSelected, index) {
  const bg = isSelected ? '#C67D1A' : '#14533B';
  const size = isSelected ? 30 : 25;
  const shadow = isSelected
    ? 'box-shadow:0 0 0 4px rgba(198,125,26,0.28),0 4px 10px rgba(0,0,0,0.3);'
    : 'box-shadow:0 2px 6px rgba(0,0,0,0.28);';
  return L.divIcon({
    className: 'vaidya-leaflet-pin',
    html: `<div style="
      width:${size}px;height:${size}px;border-radius:9999px;
      background:${bg};color:#FCFBF7;border:2px solid #FCFBF7;
      display:flex;align-items:center;justify-content:center;
      font-family:ui-monospace,SFMono-Regular,Menlo,monospace;
      font-size:${isSelected ? 12 : 10.5}px;font-weight:700;
      ${shadow}
    ">${index + 1}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2 - 4],
  });
}

function createLeafletUserIcon() {
  return L.divIcon({
    className: 'vaidya-leaflet-user',
    html: `<div style="
      width:16px;height:16px;border-radius:9999px;
      background:#10B981;border:2.5px solid #FFFFFF;
      box-shadow:0 0 0 6px rgba(16,185,129,0.24);
    "></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

/**
 * Hybrid real-time map for Vaidya-Locator:
 * - With VITE_GOOGLE_MAPS_API_KEY: Interactive multi-pin Google Map (botanical Light/Dark).
 * - Without key (default free mode): Interactive multi-pin OpenStreetMap (Leaflet) with
 *   two-way card <-> pin sync, live GPS marker, full addresses, and Google Maps Directions.
 */
export default function VaidyaGoogleMap({
  vaidyas = [],
  selectedId = null,
  onSelect,
  searchCenter = null, // optional [lng, lat]
  userCoords = null,   // optional { lat, lng }
  liveTracking = false,
  onToggleLiveTracking,
  loading = false,
}) {
  const { isDark } = useTheme();

  // Google Maps refs
  const googleDivRef = useRef(null);
  const googleMapRef = useRef(null);
  const googleMarkersRef = useRef([]);
  const googleUserMarkerRef = useRef(null);
  const googleUserCircleRef = useRef(null);
  const googleInfoWindowRef = useRef(null);

  // Leaflet refs
  const leafletDivRef = useRef(null);
  const leafletMapRef = useRef(null);
  const leafletLayerRef = useRef(null);
  const leafletMarkerByIdRef = useRef(new Map());
  const lastDatasetKeyRef = useRef('');

  const [sdkState, setSdkState] = useState(MAPS_API_KEY ? 'loading' : 'leaflet'); // loading | google | leaflet

  const validPins = useMemo(
    () =>
      vaidyas
        .map((v) => ({ vaidya: v, coords: getCoordsFromVaidya(v) }))
        .filter((item) => item.coords !== null),
    [vaidyas]
  );

  const selectedPin = useMemo(() => {
    if (!validPins.length) return null;
    return validPins.find((p) => getVaidyaId(p.vaidya) === selectedId) || validPins[0];
  }, [validPins, selectedId]);

  const directionsUrl = useMemo(() => {
    if (!selectedPin) return null;
    const dest = `${selectedPin.coords.lat},${selectedPin.coords.lng}`;
    const origin = userCoords ? `&origin=${userCoords.lat},${userCoords.lng}` : '';
    return `https://www.google.com/maps/dir/?api=1&destination=${dest}${origin}`;
  }, [selectedPin, userCoords]);

  // 1. Load Google Maps JS SDK only when API key is configured; otherwise use Leaflet
  useEffect(() => {
    if (!MAPS_API_KEY) {
      setSdkState('leaflet');
      return undefined;
    }
    let mounted = true;
    loadGoogleMapsScript(MAPS_API_KEY)
      .then(() => {
        if (mounted) setSdkState('google');
      })
      .catch(() => {
        if (mounted) setSdkState('leaflet');
      });
    return () => {
      mounted = false;
    };
  }, []);

  // =========================================================================
  // MODE A: GOOGLE MAPS SDK (when VITE_GOOGLE_MAPS_API_KEY is present)
  // =========================================================================
  useEffect(() => {
    if (sdkState !== 'google' || !googleDivRef.current || !window.google?.maps) return;
    if (!googleMapRef.current) {
      const initialCenter = selectedPin?.coords || userCoords || { lat: 20.5937, lng: 78.9629 };
      googleMapRef.current = new window.google.maps.Map(googleDivRef.current, {
        center: initialCenter,
        zoom: selectedPin || userCoords ? 12 : 5,
        styles: isDark ? DARK_MAP_STYLE : LIGHT_MAP_STYLE,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
        zoomControl: true,
      });
      googleInfoWindowRef.current = new window.google.maps.InfoWindow();
    } else {
      googleMapRef.current.setOptions({ styles: isDark ? DARK_MAP_STYLE : LIGHT_MAP_STYLE });
    }
  }, [sdkState, isDark, selectedPin, userCoords]);

  useEffect(() => {
    if (sdkState !== 'google' || !googleMapRef.current || !window.google?.maps) return;
    const map = googleMapRef.current;

    googleMarkersRef.current.forEach((m) => m.setMap(null));
    googleMarkersRef.current = [];

    const bounds = new window.google.maps.LatLngBounds();

    validPins.forEach(({ vaidya, coords }) => {
      const vid = getVaidyaId(vaidya);
      const isSelected = vid === getVaidyaId(selectedPin?.vaidya);

      const marker = new window.google.maps.Marker({
        position: coords,
        map,
        title: vaidya.name,
        zIndex: isSelected ? 20 : 10,
        icon: {
          path: window.google.maps.SymbolPath.CIRCLE,
          scale: isSelected ? 10 : 7.5,
          fillColor: isSelected ? '#C67D1A' : '#14533B',
          fillOpacity: 1,
          strokeColor: '#FCFBF7',
          strokeWeight: 2,
        },
      });

      marker.addListener('click', () => {
        onSelect?.(vid, 'map');
        const address = [vaidya.address?.line1, vaidya.address?.city].filter(Boolean).join(', ');
        const fee =
          typeof vaidya.consultation_fee_inr === 'number'
            ? ` • ₹${vaidya.consultation_fee_inr}`
            : '';
        const html = `<div style="font-family:Inter,sans-serif;padding:2px 4px;color:#12201B;max-width:240px;">
          <strong style="font-size:13px;display:block;">${escapeHtml(vaidya.name)}</strong>
          <span style="font-size:11.5px;color:#4D6158;">${escapeHtml(address)}${escapeHtml(fee)}</span>
        </div>`;
        googleInfoWindowRef.current?.setContent(html);
        googleInfoWindowRef.current?.open(map, marker);
      });

      googleMarkersRef.current.push(marker);
      bounds.extend(coords);
    });

    if (userCoords) bounds.extend(userCoords);

    if (validPins.length > 1 || (validPins.length === 1 && userCoords)) {
      map.fitBounds(bounds, 56);
    } else if (selectedPin) {
      map.panTo(selectedPin.coords);
      map.setZoom(13);
    } else if (Array.isArray(searchCenter) && searchCenter.length === 2) {
      map.panTo({ lat: searchCenter[1], lng: searchCenter[0] });
      map.setZoom(12);
    } else if (userCoords) {
      map.panTo(userCoords);
      map.setZoom(13);
    }
  }, [sdkState, validPins, selectedPin, searchCenter, userCoords, onSelect]);

  useEffect(() => {
    if (sdkState !== 'google' || !googleMapRef.current || !window.google?.maps) return;
    const map = googleMapRef.current;

    if (!userCoords) {
      googleUserMarkerRef.current?.setMap(null);
      googleUserCircleRef.current?.setMap(null);
      googleUserMarkerRef.current = null;
      googleUserCircleRef.current = null;
      return;
    }

    if (!googleUserMarkerRef.current) {
      googleUserMarkerRef.current = new window.google.maps.Marker({
        position: userCoords,
        map,
        title: 'Your live location',
        zIndex: 30,
        icon: {
          path: window.google.maps.SymbolPath.CIRCLE,
          scale: 7,
          fillColor: '#10B981',
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 2.5,
        },
      });
    } else {
      googleUserMarkerRef.current.setPosition(userCoords);
    }

    if (!googleUserCircleRef.current) {
      googleUserCircleRef.current = new window.google.maps.Circle({
        map,
        center: userCoords,
        radius: 180,
        fillColor: '#10B981',
        fillOpacity: 0.14,
        strokeColor: '#10B981',
        strokeOpacity: 0.45,
        strokeWeight: 1,
      });
    } else {
      googleUserCircleRef.current.setCenter(userCoords);
    }
  }, [sdkState, userCoords]);

  // =========================================================================
  // MODE B: FREE MULTI-PIN OPENSTREETMAP (LEAFLET) — ZERO API KEY REQUIRED
  // =========================================================================
  useEffect(() => {
    if (sdkState !== 'leaflet' || !leafletDivRef.current || leafletMapRef.current) return undefined;

    const map = L.map(leafletDivRef.current, {
      center: INDIA_CENTER,
      zoom: 5,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
    }).addTo(map);

    leafletLayerRef.current = L.layerGroup().addTo(map);
    leafletMapRef.current = map;

    return () => {
      map.remove();
      leafletMapRef.current = null;
      leafletLayerRef.current = null;
      leafletMarkerByIdRef.current.clear();
      lastDatasetKeyRef.current = '';
    };
  }, [sdkState]);

  useEffect(() => {
    if (sdkState !== 'leaflet' || !leafletMapRef.current || !leafletLayerRef.current) return;
    const map = leafletMapRef.current;
    const layer = leafletLayerRef.current;

    layer.clearLayers();
    leafletMarkerByIdRef.current.clear();

    const boundsPoints = [];

    if (userCoords && typeof userCoords.lat === 'number' && typeof userCoords.lng === 'number') {
      L.marker([userCoords.lat, userCoords.lng], {
        icon: createLeafletUserIcon(),
        zIndexOffset: 900,
      })
        .bindPopup('<strong>Your Live Location</strong>')
        .addTo(layer);

      L.circle([userCoords.lat, userCoords.lng], {
        radius: 180,
        color: '#10B981',
        fillColor: '#10B981',
        fillOpacity: 0.14,
        weight: 1,
      }).addTo(layer);

      boundsPoints.push([userCoords.lat, userCoords.lng]);
    }

    const activeId = getVaidyaId(selectedPin?.vaidya);

    validPins.forEach(({ vaidya, coords }, idx) => {
      const vid = getVaidyaId(vaidya);
      const isSelected = vid === activeId;
      const addressText = [
        vaidya.address?.line1,
        vaidya.address?.city,
        vaidya.address?.state,
        vaidya.address?.pincode,
      ]
        .filter(Boolean)
        .join(', ');
      const pinDirUrl = `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}${
        userCoords ? `&origin=${userCoords.lat},${userCoords.lng}` : ''
      }`;

      const popupHtml = `
        <div style="min-width:190px;max-width:250px;font-family:Inter,system-ui,sans-serif;color:#12201B;">
          <div style="font-weight:700;font-size:13px;margin-bottom:3px;">${escapeHtml(vaidya.name)}</div>
          <div style="font-size:11.5px;color:#4D6158;line-height:1.4;margin-bottom:5px;">${escapeHtml(addressText)}</div>
          ${
            vaidya.contact?.phone
              ? `<div style="font-size:11.5px;margin-bottom:5px;">Tel: <a href="tel:${escapeHtml(vaidya.contact.phone)}" style="color:#14533B;text-decoration:underline;">${escapeHtml(vaidya.contact.phone)}</a></div>`
              : ''
          }
          <a href="${pinDirUrl}" target="_blank" rel="noreferrer" style="font-size:11.5px;font-weight:600;color:#14533B;text-decoration:underline;">
            Get Directions &rarr;
          </a>
        </div>
      `;

      const marker = L.marker([coords.lat, coords.lng], {
        icon: createLeafletPinIcon(isSelected, idx),
        zIndexOffset: isSelected ? 800 : 100,
      })
        .bindPopup(popupHtml)
        .addTo(layer);

      marker.on('click', () => {
        onSelect?.(vid, 'map');
      });

      leafletMarkerByIdRef.current.set(vid, marker);
      boundsPoints.push([coords.lat, coords.lng]);
    });

    const datasetKey = `${searchCenter ? searchCenter.join(',') : ''}|${validPins
      .map((p) => getVaidyaId(p.vaidya))
      .join(',')}`;

    if (datasetKey !== lastDatasetKeyRef.current) {
      lastDatasetKeyRef.current = datasetKey;
      if (boundsPoints.length > 1) {
        map.fitBounds(L.latLngBounds(boundsPoints), { padding: [40, 40], maxZoom: 14 });
      } else if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0], 13);
      } else if (Array.isArray(searchCenter) && searchCenter.length === 2) {
        map.setView([searchCenter[1], searchCenter[0]], 12);
      } else {
        map.setView(INDIA_CENTER, 5);
      }
    }
  }, [sdkState, validPins, selectedPin, searchCenter, userCoords, onSelect]);

  // Smoothly pan & open popup when a clinic card is clicked
  useEffect(() => {
    if (sdkState !== 'leaflet' || !leafletMapRef.current || !selectedId) return;
    const marker = leafletMarkerByIdRef.current.get(selectedId);
    if (!marker) return;
    leafletMapRef.current.panTo(marker.getLatLng(), { animate: true, duration: 0.45 });
    marker.openPopup();
  }, [sdkState, selectedId]);

  return (
    <div className="relative flex-1 min-h-[380px] sm:min-h-[460px] lg:min-h-[580px] rounded-xl overflow-hidden border border-outline bg-surface mt-3 isolate">
      {sdkState === 'google' ? (
        <div ref={googleDivRef} className="w-full h-full min-h-[380px] sm:min-h-[460px] lg:min-h-[580px]" />
      ) : sdkState === 'loading' ? (
        <div className="w-full h-full min-h-[380px] sm:min-h-[460px] lg:min-h-[580px] skeleton-shimmer flex items-center justify-center">
          <span className="font-mono text-xs text-on-surface-muted bg-surface-card/90 px-3 py-1.5 rounded-full border border-outline">
            Loading Map...
          </span>
        </div>
      ) : (
        <div
          ref={leafletDivRef}
          className="w-full h-full min-h-[380px] sm:min-h-[460px] lg:min-h-[580px] z-0"
          aria-label="Interactive Ayurvedic centers map"
        />
      )}

      {/* Subtle Overlay Controls: Live Tracking Status & Directions */}
      <div className="absolute bottom-7 left-3 right-3 z-[400] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        {onToggleLiveTracking && (
          <button
            type="button"
            onClick={onToggleLiveTracking}
            className={`pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-label font-medium shadow-md border backdrop-blur-md transition-colors ${
              liveTracking
                ? 'bg-[#14533B] text-[#FBF6D8] border-white/20'
                : 'bg-surface-card/92 text-on-surface border-outline hover:border-primary hover:text-primary'
            }`}
          >
            {liveTracking ? (
              <Radio className="w-3.5 h-3.5 text-[#6EE7B7] animate-pulse" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5" />
            )}
            <span>{liveTracking ? 'Live Tracking On' : 'Start Live Tracking'}</span>
          </button>
        )}

        {directionsUrl && (
          <a
            href={directionsUrl}
            target="_blank"
            rel="noreferrer"
            className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-card/95 text-primary border border-outline hover:border-primary text-xs font-label font-semibold shadow-md backdrop-blur-md transition-colors ml-auto"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>Directions</span>
          </a>
        )}
      </div>

      {loading && (
        <span className="absolute top-3 right-3 z-[400] px-2.5 py-1 rounded-full bg-surface-card/92 border border-outline font-mono text-[11px] text-on-surface-muted backdrop-blur-sm">
          Updating clinics...
        </span>
      )}
    </div>
  );
}