import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Navigation, LocateFixed, Radio } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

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

/**
 * Real-time Google Maps view for Vaidya-Locator.
 *   - With VITE_GOOGLE_MAPS_API_KEY: Interactive multi-pin Google Map with live
 *     GPS user marker, accuracy circle, botanical Light/Dark styles, and InfoWindow.
 *   - Without key: Zero-config real Google Maps embed iframe centered on the
 *     selected clinic or user's live GPS position, plus live Directions link.
 */
export default function VaidyaGoogleMap({
  vaidyas = [],
  selectedId = null,
  onSelect,
  userCoords = null,
  liveTracking = false,
  onToggleLiveTracking,
  loading = false,
}) {
  const { isDark } = useTheme();
  const mapDivRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef([]);
  const userMarkerRef = useRef(null);
  const userCircleRef = useRef(null);
  const infoWindowRef = useRef(null);

  const [sdkState, setSdkState] = useState(MAPS_API_KEY ? 'loading' : 'iframe'); // loading | ready | error | iframe

  const validPins = useMemo(
    () =>
      vaidyas
        .map((v) => ({ vaidya: v, coords: getCoordsFromVaidya(v) }))
        .filter((item) => item.coords !== null),
    [vaidyas]
  );

  const selectedPin = useMemo(() => {
    if (!validPins.length) return null;
    return (
      validPins.find((p) => (p.vaidya.id || p.vaidya._id || p.vaidya.external_id) === selectedId) ||
      validPins[0]
    );
  }, [validPins, selectedId]);

  const directionsUrl = useMemo(() => {
    if (!selectedPin) return null;
    const dest = `${selectedPin.coords.lat},${selectedPin.coords.lng}`;
    const origin = userCoords ? `&origin=${userCoords.lat},${userCoords.lng}` : '';
    return `https://www.google.com/maps/dir/?api=1&destination=${dest}${origin}`;
  }, [selectedPin, userCoords]);

  // Load Google Maps JavaScript SDK when API key is configured
  useEffect(() => {
    if (!MAPS_API_KEY) {
      setSdkState('iframe');
      return undefined;
    }
    let mounted = true;
    loadGoogleMapsScript(MAPS_API_KEY)
      .then(() => {
        if (mounted) setSdkState('ready');
      })
      .catch(() => {
        if (mounted) setSdkState('iframe');
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Initialize interactive map instance
  useEffect(() => {
    if (sdkState !== 'ready' || !mapDivRef.current || !window.google?.maps) return;
    if (!mapRef.current) {
      const initialCenter = selectedPin?.coords || userCoords || { lat: 20.5937, lng: 78.9629 };
      mapRef.current = new window.google.maps.Map(mapDivRef.current, {
        center: initialCenter,
        zoom: selectedPin || userCoords ? 12 : 5,
        styles: isDark ? DARK_MAP_STYLE : LIGHT_MAP_STYLE,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
        zoomControl: true,
      });
      infoWindowRef.current = new window.google.maps.InfoWindow();
    } else {
      mapRef.current.setOptions({ styles: isDark ? DARK_MAP_STYLE : LIGHT_MAP_STYLE });
    }
  }, [sdkState, isDark, selectedPin, userCoords]);

  // Render / update clinic markers
  useEffect(() => {
    if (sdkState !== 'ready' || !mapRef.current || !window.google?.maps) return;
    const map = mapRef.current;

    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];

    const bounds = new window.google.maps.LatLngBounds();

    validPins.forEach(({ vaidya, coords }) => {
      const vid = vaidya.id || vaidya._id || vaidya.external_id;
      const isSelected = vid === (selectedPin?.vaidya?.id || selectedPin?.vaidya?._id || selectedPin?.vaidya?.external_id);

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
        onSelect?.(vid);
        const city = vaidya.address?.city ? `${vaidya.address.city}` : '';
        const fee = typeof vaidya.consultation_fee_inr === 'number' ? ` • ₹${vaidya.consultation_fee_inr}` : '';
        const html = `<div style="font-family:Inter,sans-serif;padding:2px 4px;color:#12201B;">
          <strong style="font-size:13px;display:block;">${vaidya.name}</strong>
          <span style="font-size:11.5px;color:#4D6158;">${city}${fee}</span>
        </div>`;
        infoWindowRef.current?.setContent(html);
        infoWindowRef.current?.open(map, marker);
      });

      markersRef.current.push(marker);
      bounds.extend(coords);
    });

    if (userCoords) {
      bounds.extend(userCoords);
    }

    if (validPins.length > 1 || (validPins.length === 1 && userCoords)) {
      map.fitBounds(bounds, 56);
    } else if (selectedPin) {
      map.panTo(selectedPin.coords);
      map.setZoom(13);
    } else if (userCoords) {
      map.panTo(userCoords);
      map.setZoom(13);
    }
  }, [sdkState, validPins, selectedPin, userCoords, onSelect]);

  // Real-time user location marker & accuracy halo
  useEffect(() => {
    if (sdkState !== 'ready' || !mapRef.current || !window.google?.maps) return;
    const map = mapRef.current;

    if (!userCoords) {
      userMarkerRef.current?.setMap(null);
      userCircleRef.current?.setMap(null);
      userMarkerRef.current = null;
      userCircleRef.current = null;
      return;
    }

    if (!userMarkerRef.current) {
      userMarkerRef.current = new window.google.maps.Marker({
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
      userMarkerRef.current.setPosition(userCoords);
    }

    if (!userCircleRef.current) {
      userCircleRef.current = new window.google.maps.Circle({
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
      userCircleRef.current.setCenter(userCoords);
    }
  }, [sdkState, userCoords]);

  const iframeCenter = selectedPin?.coords || userCoords;
  const iframeSrc = iframeCenter
    ? `https://maps.google.com/maps?q=${iframeCenter.lat},${iframeCenter.lng}&z=${selectedPin ? 14 : 12}&output=embed`
    : `https://maps.google.com/maps?q=India&z=5&output=embed`;

  return (
    <div className="relative flex-1 min-h-[300px] sm:min-h-[340px] rounded-xl overflow-hidden border border-outline bg-surface mt-3">
      {sdkState === 'ready' ? (
        <div ref={mapDivRef} className="w-full h-full min-h-[300px] sm:min-h-[340px]" />
      ) : sdkState === 'loading' ? (
        <div className="w-full h-full min-h-[300px] sm:min-h-[340px] skeleton-shimmer flex items-center justify-center">
          <span className="font-mono text-xs text-on-surface-muted bg-surface-card/90 px-3 py-1.5 rounded-full border border-outline">
            Loading Google Maps...
          </span>
        </div>
      ) : (
        <iframe
          title={selectedPin ? `Google Map showing ${selectedPin.vaidya.name}` : 'Google Maps Vaidya Locator'}
          src={iframeSrc}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="w-full h-full min-h-[300px] sm:min-h-[340px] border-0"
        />
      )}

      {/* Subtle Overlay Controls: Live Tracking Status & Directions */}
      <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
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

        {directionsUrl && (
          <a
            href={directionsUrl}
            target="_blank"
            rel="noreferrer"
            className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-card/95 text-primary border border-outline hover:border-primary text-xs font-label font-semibold shadow-md backdrop-blur-md transition-colors"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>Directions</span>
          </a>
        )}
      </div>

      {loading && (
        <span className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-full bg-surface-card/92 border border-outline font-mono text-[11px] text-on-surface-muted backdrop-blur-sm">
          Updating clinics...
        </span>
      )}
    </div>
  );
}
