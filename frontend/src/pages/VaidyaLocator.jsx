import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  MapPin,
  Search,
  LocateFixed,
  Plus,
  X,
  Phone,
  Globe,
  ExternalLink,
  Video,
  CheckCircle2,
  Navigation,
} from 'lucide-react';
import { vaidyaApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import PageHeader from '../components/ui/PageHeader';
import { CardSkeleton } from '../components/ui/Skeleton';
import VaidyaGoogleMap from '../components/vaidyas/VaidyaGoogleMap';
import { fetchLiveAyurvedaFromBrowser } from '../utils/liveOsmFallback';
import { extractArray, formatLabel } from '../utils/format';

const QUICK_CITIES = ['Jaipur', 'Kota', 'New Delhi', 'Mumbai', 'Bengaluru', 'Pune'];

function approxDistanceKm(a, b) {
  if (!a || !b) return Infinity;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * 6371 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export default function VaidyaLocator() {
  const { isAuthenticated } = useAuth();
  const toast = useToast();

  const [query, setQuery] = useState('');
  const [coords, setCoords] = useState(null); // { lat, lng }
  const [locating, setLocating] = useState(false);
  const [liveTracking, setLiveTracking] = useState(false);
  const [specialization, setSpecialization] = useState('');
  const [teleconsultOnly, setTeleconsultOnly] = useState(false);

  const [specOptions, setSpecOptions] = useState([]);
  const [vaidyas, setVaidyas] = useState([]);
  const [searchCenter, setSearchCenter] = useState(null); // [lng, lat]
  const [resolvedLabel, setResolvedLabel] = useState('');
  const [fallbackNotice, setFallbackNotice] = useState(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedId, setSelectedId] = useState(null);

  const cardRefs = useRef(new Map());
  const watchIdRef = useRef(null);
  const lastTrackedFetchRef = useRef(null);

  // Register modal state
  const [showRegister, setShowRegister] = useState(false);
  const [submittingReg, setSubmittingReg] = useState(false);
  const [regForm, setRegForm] = useState({
    name: '',
    facility_type: 'clinic',
    qualifications: '',
    registration_number: '',
    specializations: '',
    languages: 'Hindi, English',
    line1: '',
    city: '',
    state: '',
    pincode: '',
    latitude: '',
    longitude: '',
    phone: '',
    website: '',
    timings: '',
    consultation_fee_inr: '',
    teleconsultation_available: false,
  });

  useEffect(() => {
    vaidyaApi
      .specializations()
      .then((res) => {
        const list = extractArray(res.data, ['specializations', 'items', 'results']);
        setSpecOptions(list);
      })
      .catch(() => setSpecOptions([]));
  }, []);

  const stopLiveTracking = useCallback(() => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    lastTrackedFetchRef.current = null;
    setLiveTracking(false);
  }, []);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  const runLiveSearch = useCallback(
    async ({
      nextQuery = query,
      nextCoords = coords,
      nextSpec = specialization,
      nextTeleconsult = teleconsultOnly,
    } = {}) => {
      const trimmed = (nextQuery || '').trim();
      if (!nextCoords && !trimmed && !nextTeleconsult) {
        setVaidyas([]);
        setSearchCenter(null);
        setResolvedLabel('');
        setFallbackNotice(null);
        setHasSearched(false);
        return;
      }

      setLoading(true);
      setError(null);
      setFallbackNotice(null);
      setHasSearched(true);

      try {
        const params = {
          specialization: nextSpec || undefined,
          teleconsult_only: nextTeleconsult || undefined,
          limit: 100,
        };

        if (nextCoords && !nextTeleconsult) {
          params.lat = nextCoords.lat;
          params.lng = nextCoords.lng;
        } else if (trimmed && !nextTeleconsult) {
          if (/^\d{6}$/.test(trimmed)) {
            params.pincode = trimmed;
          } else {
            params.city = trimmed;
          }
        }

        const res = await vaidyaApi.nearby(params);
        const data = res.data || {};
        let list = extractArray(data, ['items', 'vaidyas', 'results']);
        let notice = data.fallback_notice || null;
        const center = Array.isArray(data.search_center) ? data.search_center : null;

        // If Render's cloud IP was rate-limited by public OSM servers, fetch live from browser IP
        if (!nextTeleconsult && list.length === 0 && center && center.length === 2) {
          const browserRes = await fetchLiveAyurvedaFromBrowser({
            lat: center[1],
            lng: center[0],
            cityHint: data.resolved_city || trimmed,
            stateHint: data.resolved_state || 'India',
            specialization: nextSpec || '',
          });
          if (browserRes.items.length > 0) {
            list = browserRes.items;
            notice = notice || browserRes.fallbackNotice;
          }
        }

        setVaidyas(list);
        setSearchCenter(center);
        setResolvedLabel(
          [data.resolved_city, data.resolved_state].filter(Boolean).join(', ') || trimmed
        );
        setFallbackNotice(notice);
        setSelectedId(list[0]?.id || list[0]?.external_id || null);
      } catch (err) {
        // Rescue live GPS lookup directly from browser if backend is temporarily unreachable
        if (!nextTeleconsult && nextCoords) {
          try {
            const browserRes = await fetchLiveAyurvedaFromBrowser({
              lat: nextCoords.lat,
              lng: nextCoords.lng,
              cityHint: '',
              stateHint: 'India',
              specialization: nextSpec || '',
            });
            if (browserRes.items.length > 0) {
              setVaidyas(browserRes.items);
              setSearchCenter([nextCoords.lng, nextCoords.lat]);
              setResolvedLabel('Your Live GPS Area');
              setFallbackNotice(browserRes.fallbackNotice);
              setSelectedId(browserRes.items[0]?.id || browserRes.items[0]?.external_id || null);
              return;
            }
          } catch {
            // Fall through to standard error state
          }
        }
        setError(err.message || 'Unable to fetch live Ayurvedic centers right now.');
        setVaidyas([]);
        setFallbackNotice(null);
      } finally {
        setLoading(false);
      }
    },
    [coords, query, specialization, teleconsultOnly]
  );

  // Re-run filter when specialization or teleconsult toggle changes after an active search
  useEffect(() => {
    if (hasSearched || teleconsultOnly) {
      runLiveSearch({
        nextQuery: query,
        nextCoords: coords,
        nextSpec: specialization,
        nextTeleconsult: teleconsultOnly,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specialization, teleconsultOnly]);

  const handleSubmitSearch = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      toast.warning('Enter an Indian city or 6-digit pincode, or tap Use My GPS.');
      return;
    }
    stopLiveTracking();
    setCoords(null);
    setTeleconsultOnly(false);
    runLiveSearch({ nextQuery: trimmed, nextCoords: null, nextTeleconsult: false });
  };

  const handleQuickCity = (cityName) => {
    stopLiveTracking();
    setQuery(cityName);
    setCoords(null);
    setTeleconsultOnly(false);
    runLiveSearch({ nextQuery: cityName, nextCoords: null, nextTeleconsult: false });
  };

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      toast.warning('Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        };
        setLocating(false);
        if (next.lat < 6 || next.lat > 38 || next.lng < 68 || next.lng > 98) {
          toast.warning('Detected GPS is outside India. Search an Indian city or pincode instead.');
          return;
        }
        setCoords(next);
        setQuery('');
        setTeleconsultOnly(false);
        toast.success('Fetching live Ayurvedic centers around your GPS location...');
        runLiveSearch({ nextQuery: '', nextCoords: next, nextTeleconsult: false });
      },
      (geoErr) => {
        setLocating(false);
        const msg =
          geoErr?.code === 1
            ? 'Location permission denied. Allow GPS in browser settings or enter your city.'
            : geoErr?.code === 3
            ? 'GPS lookup timed out. Try again or type your city name.'
            : 'Unable to detect GPS location. Type your city name instead.';
        toast.error(msg);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  };

  const handleToggleLiveTracking = useCallback(() => {
    if (liveTracking) {
      stopLiveTracking();
      toast.info('Live GPS tracking stopped.');
      return;
    }
    if (!navigator.geolocation) {
      toast.warning('Geolocation is not supported in this browser.');
      return;
    }

    setLiveTracking(true);
    setQuery('');
    setTeleconsultOnly(false);
    toast.success('Live GPS tracking enabled.');

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        };
        if (next.lat < 6 || next.lat > 38 || next.lng < 68 || next.lng > 98) {
          stopLiveTracking();
          toast.warning('Detected GPS is outside India. Search an Indian city instead.');
          return;
        }
        setCoords(next);
        // Fetch live centers on first lock, then only if moved > 1 km to avoid API spam
        if (approxDistanceKm(lastTrackedFetchRef.current, next) >= 1.0) {
          lastTrackedFetchRef.current = next;
          runLiveSearch({ nextQuery: '', nextCoords: next, nextTeleconsult: false });
        }
      },
      (geoErr) => {
        stopLiveTracking();
        const msg =
          geoErr?.code === 1
            ? 'Location permission denied. Enable GPS to use live tracking.'
            : 'Live GPS signal interrupted.';
        toast.error(msg);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
    );
  }, [liveTracking, stopLiveTracking, toast, runLiveSearch]);

  const handleSelectVaidya = useCallback((vid, source = 'list') => {
    setSelectedId(vid);
    if (source === 'map') {
      const cardEl = cardRefs.current.get(vid);
      if (cardEl) {
        cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }, []);

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.warning('Please sign in first to register a practice.');
      return;
    }
    const latNum = Number(regForm.latitude);
    const lngNum = Number(regForm.longitude);
    if (
      !regForm.latitude ||
      !regForm.longitude ||
      Number.isNaN(latNum) ||
      Number.isNaN(lngNum) ||
      latNum < 6 ||
      latNum > 38 ||
      lngNum < 68 ||
      lngNum > 98
    ) {
      toast.warning('Enter valid Indian coordinates (Lat 6–38, Lng 68–98) or click Fill GPS.');
      return;
    }
    setSubmittingReg(true);
    try {
      await vaidyaApi.register({
        name: regForm.name.trim(),
        facility_type: regForm.facility_type,
        qualifications: regForm.qualifications
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        registration_number: regForm.registration_number.trim(),
        specializations: regForm.specializations
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        languages: regForm.languages
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        address: {
          line1: regForm.line1.trim(),
          city: regForm.city.trim(),
          state: regForm.state.trim(),
          pincode: regForm.pincode.trim() || null,
        },
        latitude: latNum,
        longitude: lngNum,
        contact: {
          phone: regForm.phone.trim() || null,
          website: regForm.website.trim() || null,
          timings: regForm.timings.trim() || null,
        },
        consultation_fee_inr: regForm.consultation_fee_inr
          ? Number(regForm.consultation_fee_inr)
          : null,
        teleconsultation_available: regForm.teleconsultation_available,
      });
      toast.success('Registration submitted! Listing will appear once verified by an admin.');
      setShowRegister(false);
    } catch (err) {
      toast.error(err.message || 'Practice registration failed.');
    } finally {
      setSubmittingReg(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="03 / Vaidya-Locator"
        title="Vaidya-Locator"
        description="Live directory of Ayurvedic doctors, clinics, hospitals, and Panchakarma centers across any Indian city."
        actions={
          <button
            type="button"
            onClick={() => {
              if (!isAuthenticated) {
                toast.info('Sign in on the Auth page to register your practice.');
              }
              setShowRegister(true);
            }}
            className="btn-secondary"
          >
            <Plus className="w-4 h-4" />
            <span>Register Practice</span>
          </button>
        }
      />

      {/* Full-Width Live Search & Filter Bar (Distance filter removed) */}
      <form onSubmit={handleSubmitSearch} className="card-flat p-4 flex flex-col gap-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
          <div className="md:col-span-5 relative flex items-center">
            <Search className="w-4 h-4 text-on-surface-muted absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter Indian city or 6-digit pincode (e.g., Jaipur, Kota, 302006)"
              aria-label="City or Pincode"
              className="input-clinical pl-9 pr-3 py-2 text-body-sm w-full"
            />
          </div>

          <select
            aria-label="Specialization"
            value={specialization}
            onChange={(e) => setSpecialization(e.target.value)}
            className="md:col-span-3 input-clinical px-3 py-2 text-body-sm"
          >
            <option value="">All Specializations</option>
            {specOptions.map((item) => {
              const name =
                typeof item === 'string' ? item : item.name || item.specialization || item._id;
              return (
                <option key={name} value={name}>
                  {name}
                </option>
              );
            })}
          </select>

          <div className="md:col-span-4 flex flex-wrap sm:flex-nowrap items-center gap-2">
            <button
              type="button"
              disabled={locating}
              onClick={handleUseLocation}
              className="btn-secondary flex-1 justify-center py-2 text-label-sm"
            >
              <LocateFixed className={`w-4 h-4 ${locating ? 'animate-pulse' : ''}`} />
              <span>{locating ? 'Locating...' : 'Use My GPS'}</span>
            </button>
            <button
              type="submit"
              disabled={loading}
              className="btn-primary flex-1 justify-center py-2 text-label-sm"
            >
              <span>{loading ? 'Searching...' : 'Find Live'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-outline">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[11px] text-on-surface-muted mr-1">
              Popular cities:
            </span>
            {QUICK_CITIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => handleQuickCity(c)}
                className="px-2.5 py-0.5 rounded-full bg-surface-subtle border border-outline font-label text-[12px] text-on-surface-muted hover:text-primary hover:border-primary transition-colors"
              >
                {c}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            {coords && (
              <button
                type="button"
                onClick={() => {
                  stopLiveTracking();
                  setCoords(null);
                  setVaidyas([]);
                  setSearchCenter(null);
                  setResolvedLabel('');
                  setFallbackNotice(null);
                  setHasSearched(false);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-safe-tint text-safe font-mono text-[11px]"
              >
                <span>
                  GPS: {coords.lat}, {coords.lng}
                </span>
                <X className="w-3 h-3" />
              </button>
            )}
            <label className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={teleconsultOnly}
                onChange={(e) => setTeleconsultOnly(e.target.checked)}
                className="rounded text-primary border-outline focus:ring-primary"
              />
              <span>Teleconsult Only</span>
            </label>
          </div>
        </div>
      </form>

      {/* Nearby-City Fallback Notice Banner */}
      {fallbackNotice && !loading && (
        <div className="p-3.5 rounded-md bg-moderate-tint text-moderate flex items-center gap-2.5 text-body-sm border border-outline">
          <Navigation className="w-4 h-4 shrink-0" />
          <span>{fallbackNotice}</span>
        </div>
      )}

      {/* 2-Column Split: Synced Cards + Live Hybrid Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Live Vaidya & Ayurvedic Centers List */}
        <div className="lg:col-span-5 flex flex-col gap-3.5 lg:max-h-[650px] lg:overflow-y-auto lg:pr-1">
          {loading ? (
            <>
              <CardSkeleton lines={3} />
              <CardSkeleton lines={3} />
              <CardSkeleton lines={3} />
            </>
          ) : error ? (
            <EmptyState
              icon={MapPin}
              tone="risk"
              title="Live search failed"
              description={error}
              action={
                <button type="button" onClick={() => runLiveSearch()} className="btn-secondary">
                  Retry
                </button>
              }
            />
          ) : !hasSearched ? (
            <EmptyState
              icon={Navigation}
              title="Search any city or use live GPS"
              description="Enter your city or pincode above, pick a popular city, or click Use My GPS to fetch live Ayurvedic doctors, clinics, and Panchakarma centers."
              action={
                <button type="button" onClick={handleUseLocation} className="btn-primary">
                  <LocateFixed className="w-4 h-4" />
                  <span>Detect My Location</span>
                </button>
              }
            />
          ) : vaidyas.length === 0 ? (
            <EmptyState
              icon={MapPin}
              title="No mapped Ayurvedic centers found here"
              description={`No live OpenStreetMap Ayurvedic listings matched${
                resolvedLabel ? ` in ${resolvedLabel}` : ''
              }${specialization ? ` for ${specialization}` : ''}. Try clearing the specialization filter or searching a nearby major city.`}
            />
          ) : (
            <>
              <div className="flex items-center justify-between text-mono-sm font-mono text-on-surface-muted px-0.5">
                <span>
                  {vaidyas.length} live {vaidyas.length === 1 ? 'center' : 'centers'}
                  {resolvedLabel ? ` in ${resolvedLabel}` : ''}
                </span>
                <span className="text-[11px]">Live OSM</span>
              </div>

              {vaidyas.map((v, idx) => {
                const vid = v.id || v._id || v.external_id;
                const active = vid === selectedId;
                const fullAddress = [
                  v.address?.line1,
                  v.address?.city,
                  v.address?.state,
                  v.address?.pincode,
                ]
                  .filter(Boolean)
                  .join(', ');

                return (
                  <article
                    key={vid}
                    ref={(el) => {
                      if (el) cardRefs.current.set(vid, el);
                      else cardRefs.current.delete(vid);
                    }}
                    onClick={() => handleSelectVaidya(vid, 'list')}
                    className={`card-flat p-4 sm:p-5 flex flex-col gap-3 cursor-pointer transition-all ${
                      active
                        ? 'border-primary ring-1 ring-primary/30 bg-surface-card'
                        : 'hover:border-primary/60'
                    }`}
                  >
                    <header className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={`mt-0.5 w-6 h-6 rounded-full shrink-0 flex items-center justify-center font-mono text-[11px] font-bold ${
                            active
                              ? 'bg-secondary text-white'
                              : 'bg-primary text-on-primary'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="flex flex-col gap-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="font-title text-title-md text-on-surface leading-snug">
                              {v.name}
                            </h2>
                            {v.source === 'self_registered' && v.verified && (
                              <Badge tone="safe">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Verified</span>
                              </Badge>
                            )}
                          </div>
                          <span className="font-body text-[12.5px] text-on-surface-muted">
                            {formatLabel(v.facility_type)}
                            {v.contact?.timings ? ` • ${v.contact.timings}` : ''}
                          </span>
                        </div>
                      </div>
                      {typeof v.consultation_fee_inr === 'number' && (
                        <span className="font-mono text-title-sm text-on-surface tabular-nums whitespace-nowrap">
                          ₹{v.consultation_fee_inr}
                        </span>
                      )}
                    </header>

                    {/* Full Street Address */}
                    <div className="flex items-start gap-2 text-body-sm text-on-surface-muted bg-surface rounded-md px-3 py-2 border border-outline/70">
                      <MapPin className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                      <span className="leading-snug">{fullAddress}</span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {(v.specializations || []).map((sp) => (
                          <Badge key={sp} tone="neutral">
                            {sp}
                          </Badge>
                        ))}
                        {v.teleconsultation_available && (
                          <Badge tone="safe">
                            <Video className="w-3 h-3" />
                            <span>Teleconsult</span>
                          </Badge>
                        )}
                      </div>
                      {typeof v.distance_km === 'number' && (
                        <span className="font-mono text-[11.5px] text-on-surface-muted tabular-nums whitespace-nowrap">
                          {v.distance_km.toFixed(1)} km
                        </span>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-outline flex flex-wrap items-center gap-4 text-label-sm font-label">
                      {v.contact?.phone && (
                        <a
                          href={`tel:${v.contact.phone}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1.5 text-primary hover:underline font-mono text-mono-sm"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>{v.contact.phone}</span>
                        </a>
                      )}
                      {v.contact?.website && (
                        <a
                          href={v.contact.website}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1.5 text-primary hover:underline"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          <span>Website</span>
                        </a>
                      )}
                      {Array.isArray(v.location?.coordinates) &&
                        v.location.coordinates.length === 2 && (
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${v.location.coordinates[1]},${v.location.coordinates[0]}`}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1.5 text-primary hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Directions</span>
                          </a>
                        )}
                    </div>
                  </article>
                );
              })}
            </>
          )}
        </div>

        {/* Right: Synced Hybrid Map (Google Maps SDK if key set, else Free Multi-Pin Leaflet) */}
        <div className="lg:col-span-7 lg:sticky lg:top-24 card-flat p-3 flex flex-col">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="font-label text-label-sm text-on-surface">
              {resolvedLabel ? `Live Map — ${resolvedLabel}` : 'Interactive City Map'}
            </span>
            <span className="font-mono text-[11px] text-on-surface-muted">
              Click any pin or card to sync
            </span>
          </div>

          <VaidyaGoogleMap
            vaidyas={vaidyas}
            selectedId={selectedId}
            onSelect={handleSelectVaidya}
            searchCenter={searchCenter}
            userCoords={coords}
            liveTracking={liveTracking}
            onToggleLiveTracking={handleToggleLiveTracking}
            loading={loading}
          />
        </div>
      </div>

      {/* Self-Registration Modal */}
      {showRegister && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Register Ayurvedic Practice"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={() => setShowRegister(false)}
        >
          <div
            className="w-full max-w-xl max-h-[90dvh] overflow-y-auto card-flat p-5 sm:p-6 flex flex-col gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-outline pb-4">
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">
                  Register Your Practice
                </h2>
                <p className="font-body text-body-sm text-on-surface-muted">
                  New submissions are saved with{' '}
                  <code className="font-mono text-mono-sm">verified: false</code> pending admin
                  review.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                aria-label="Close modal"
                className="p-1.5 rounded border border-outline text-on-surface-muted hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form className="grid grid-cols-1 sm:grid-cols-2 gap-4" onSubmit={handleRegisterSubmit}>
              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">
                  Practitioner / Clinic Name
                </span>
                <input
                  required
                  value={regForm.name}
                  onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                  placeholder="Enter practitioner or clinic name"
                  className="input-clinical px-3 py-2 text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Facility Type</span>
                <select
                  value={regForm.facility_type}
                  onChange={(e) => setRegForm({ ...regForm, facility_type: e.target.value })}
                  className="input-clinical px-3 py-2 text-body-sm"
                >
                  <option value="practitioner">Practitioner</option>
                  <option value="clinic">Clinic</option>
                  <option value="hospital">Hospital</option>
                  <option value="panchakarma_center">Panchakarma Center</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">
                  NCISM Registration No.
                </span>
                <input
                  required
                  value={regForm.registration_number}
                  onChange={(e) => setRegForm({ ...regForm, registration_number: e.target.value })}
                  placeholder="e.g., NCISM-RJ-XXXXX"
                  className="input-clinical px-3 py-2 text-body-sm font-mono"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">
                  Qualifications (comma-separated)
                </span>
                <input
                  required
                  value={regForm.qualifications}
                  onChange={(e) => setRegForm({ ...regForm, qualifications: e.target.value })}
                  placeholder="e.g., BAMS, MD (Ayurveda)"
                  className="input-clinical px-3 py-2 text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">
                  Specializations (comma-separated)
                </span>
                <input
                  required
                  value={regForm.specializations}
                  onChange={(e) => setRegForm({ ...regForm, specializations: e.target.value })}
                  placeholder="e.g., Panchakarma, Skin Care"
                  className="input-clinical px-3 py-2 text-body-sm"
                />
              </label>

              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Address Line</span>
                <input
                  required
                  value={regForm.line1}
                  onChange={(e) => setRegForm({ ...regForm, line1: e.target.value })}
                  placeholder="Street address"
                  className="input-clinical px-3 py-2 text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">City</span>
                <input
                  required
                  value={regForm.city}
                  onChange={(e) => setRegForm({ ...regForm, city: e.target.value })}
                  placeholder="e.g., Jaipur"
                  className="input-clinical px-3 py-2 text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">State</span>
                <input
                  required
                  value={regForm.state}
                  onChange={(e) => setRegForm({ ...regForm, state: e.target.value })}
                  placeholder="e.g., Rajasthan"
                  className="input-clinical px-3 py-2 text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Pincode</span>
                <input
                  required
                  value={regForm.pincode}
                  onChange={(e) => setRegForm({ ...regForm, pincode: e.target.value })}
                  placeholder="e.g., 302006"
                  className="input-clinical px-3 py-2 text-body-sm font-mono"
                />
              </label>

              <div className="flex items-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!navigator.geolocation) {
                      toast.warning('Geolocation is not supported in this browser.');
                      return;
                    }
                    navigator.geolocation.getCurrentPosition(
                      (pos) => {
                        setRegForm((prev) => ({
                          ...prev,
                          latitude: pos.coords.latitude.toFixed(5),
                          longitude: pos.coords.longitude.toFixed(5),
                        }));
                        toast.success('Coordinates filled from GPS.');
                      },
                      () =>
                        toast.error(
                          'Location permission denied. Enter latitude & longitude manually.'
                        )
                    );
                  }}
                  className="btn-secondary w-full py-2 text-label-sm"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  <span>Fill GPS Coordinates</span>
                </button>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Latitude (6–38)</span>
                <input
                  required
                  type="number"
                  step="any"
                  min={6}
                  max={38}
                  value={regForm.latitude}
                  onChange={(e) => setRegForm({ ...regForm, latitude: e.target.value })}
                  placeholder="e.g., 26.9124"
                  className="input-clinical px-3 py-2 text-body-sm font-mono"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Longitude (68–98)</span>
                <input
                  required
                  type="number"
                  step="any"
                  min={68}
                  max={98}
                  value={regForm.longitude}
                  onChange={(e) => setRegForm({ ...regForm, longitude: e.target.value })}
                  placeholder="e.g., 75.7873"
                  className="input-clinical px-3 py-2 text-body-sm font-mono"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Phone</span>
                <input
                  required
                  value={regForm.phone}
                  onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                  placeholder="e.g., +91-141-XXXXXXX"
                  className="input-clinical px-3 py-2 text-body-sm font-mono"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">
                  Consultation Fee (INR)
                </span>
                <input
                  type="number"
                  min={0}
                  value={regForm.consultation_fee_inr}
                  onChange={(e) => setRegForm({ ...regForm, consultation_fee_inr: e.target.value })}
                  placeholder="e.g., 500"
                  className="input-clinical px-3 py-2 text-body-sm font-mono"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Timings</span>
                <input
                  value={regForm.timings}
                  onChange={(e) => setRegForm({ ...regForm, timings: e.target.value })}
                  placeholder="e.g., Mon-Sat 9:30 AM - 6:30 PM"
                  className="input-clinical px-3 py-2 text-body-sm"
                />
              </label>

              <label className="sm:col-span-2 inline-flex items-center gap-2 font-label text-label-sm text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={regForm.teleconsultation_available}
                  onChange={(e) =>
                    setRegForm({ ...regForm, teleconsultation_available: e.target.checked })
                  }
                  className="rounded text-primary border-outline focus:ring-primary"
                />
                <span>Teleconsultation available</span>
              </label>

              <div className="sm:col-span-2 flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-outline">
                <button
                  type="button"
                  onClick={() => setShowRegister(false)}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReg || !isAuthenticated}
                  className="btn-primary px-5"
                >
                  {submittingReg ? 'Submitting...' : 'Submit Registration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}