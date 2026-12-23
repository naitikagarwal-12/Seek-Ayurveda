import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MapPin,
  Search,
  LocateFixed,
  Plus,
  X,
  Phone,
  Globe,
  ChevronLeft,
  ChevronRight,
  Video,
  CheckCircle2,
} from 'lucide-react';
import { vaidyaApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import PageHeader from '../components/ui/PageHeader';
import { CardSkeleton } from '../components/ui/Skeleton';
import { extractArray, extractPagination, formatLabel } from '../utils/format';

export default function VaidyaLocator() {
  const { isAuthenticated } = useAuth();
  const toast = useToast();

  const [query, setQuery] = useState('');
  const [coords, setCoords] = useState(null); // { lat, lng }
  const [specialization, setSpecialization] = useState('');
  const [radiusKm, setRadiusKm] = useState(15);
  const [teleconsultOnly, setTeleconsultOnly] = useState(false);

  const [specOptions, setSpecOptions] = useState([]);
  const [vaidyas, setVaidyas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [radiusUsed, setRadiusUsed] = useState(null);
  const [isFallbackTeleconsult, setIsFallbackTeleconsult] = useState(false);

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

  // Load distinct specializations from live DB
  useEffect(() => {
    vaidyaApi
      .specializations()
      .then((res) => {
        const list = extractArray(res.data, ['specializations', 'items', 'results']);
        setSpecOptions(list);
      })
      .catch(() => setSpecOptions([]));
  }, []);

  const searchVaidyas = useCallback(
    async (targetPage = 1, overrideCoords = coords) => {
      setLoading(true);
      setError(null);
      try {
        const params = {
          radius_km: radiusKm,
          teleconsult_only: teleconsultOnly || undefined,
          specialization: specialization || undefined,
          page: targetPage,
        };
        if (overrideCoords) {
          params.lat = overrideCoords.lat;
          params.lng = overrideCoords.lng;
        } else if (query.trim()) {
          if (/^\d{6}$/.test(query.trim())) {
            params.pincode = query.trim();
          } else {
            params.city = query.trim();
          }
        }
        const res = await vaidyaApi.nearby(params);
        const list = extractArray(res.data, ['vaidyas', 'items', 'results']);
        setVaidyas(list);
        setSelectedId(list[0]?.id || list[0]?._id || list[0]?.external_id || null);
        setRadiusUsed(res.data?.applied_radius_km ?? res.data?.radius_used_km ?? res.meta?.radius_km ?? null);
        setIsFallbackTeleconsult(
          res.data?.fallback_mode === 'teleconsultation' || Boolean(res.data?.teleconsultation_fallback)
        );
        const pg = extractPagination(res.data, targetPage);
        setPage(pg.page);
        setTotalPages(pg.totalPages);
      } catch (err) {
        setError(err.message || 'Unable to fetch nearby Vaidyas.');
        setVaidyas([]);
      } finally {
        setLoading(false);
      }
    },
    [coords, query, radiusKm, specialization, teleconsultOnly]
  );

  useEffect(() => {
    searchVaidyas(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specialization, radiusKm, teleconsultOnly]);

  const handleSubmitSearch = (e) => {
    e.preventDefault();
    setCoords(null);
    searchVaidyas(1, null);
  };

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      toast.warning('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        };
        setCoords(next);
        setQuery('');
        searchVaidyas(1, next);
      },
      () => toast.error('Location access denied. Search by city or pincode instead.'),
      { timeout: 10000 }
    );
  };

  // Normalize GeoJSON [lng, lat] points onto our architectural SVG map grid
  const mapPins = useMemo(() => {
    const valid = vaidyas.filter(
      (v) =>
        Array.isArray(v.location?.coordinates) &&
        v.location.coordinates.length === 2 &&
        typeof v.location.coordinates[0] === 'number' &&
        typeof v.location.coordinates[1] === 'number'
    );
    if (valid.length === 0) return [];
    const lngs = valid.map((v) => v.location.coordinates[0]);
    const lats = valid.map((v) => v.location.coordinates[1]);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const spanLng = maxLng - minLng || 0.1;
    const spanLat = maxLat - minLat || 0.1;

    return valid.map((v) => {
      const [vLng, vLat] = v.location.coordinates;
      const xPct = valid.length === 1 ? 50 : 14 + ((vLng - minLng) / spanLng) * 72;
      const yPct = valid.length === 1 ? 55 : 28 + (1 - (vLat - minLat) / spanLat) * 56;
      return { vaidya: v, xPct, yPct };
    });
  }, [vaidyas]);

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
      toast.warning('Enter valid Indian coordinates (Lat 6–38, Lng 68–98) or click Use GPS.');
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
      {/* Unified Editorial Header */}
      <PageHeader
        eyebrow="03 / Vaidya-Locator"
        title="Vaidya-Locator"
        description="NCISM-registered Ayurvedic practitioners, clinics, and Panchakarma centers."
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

      {isFallbackTeleconsult && (
        <div className="p-3.5 rounded-md bg-moderate-tint text-moderate flex items-center gap-2.5 text-body-sm">
          <Video className="w-4 h-4 shrink-0" />
          <span>
            No physical clinics found within 200 km. Showing verified teleconsultation practitioners
            instead.
          </span>
        </div>
      )}

      {/* 2-Column Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Structured Vaidya Cards */}
        <div className="lg:col-span-6 flex flex-col gap-4">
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
              title="Search failed"
              description={error}
              action={
                <button type="button" onClick={() => searchVaidyas(page)} className="btn-secondary">
                  Retry
                </button>
              }
            />
          ) : vaidyas.length === 0 ? (
            <EmptyState
              icon={MapPin}
              title="No practitioners found"
              description="Try entering a city or pincode (e.g., 302006 or Jaipur), expanding the search radius, or enabling Teleconsult Only."
            />
          ) : (
            <>
              <div className="flex items-center justify-between text-mono-sm font-mono text-on-surface-muted px-0.5">
                <span>
                  {vaidyas.length} {vaidyas.length === 1 ? 'listing' : 'listings'} shown
                </span>
                {radiusUsed && <span>Radius: {radiusUsed} km</span>}
              </div>

              {vaidyas.map((v) => {
                const vid = v.id || v._id || v.external_id;
                const active = vid === selectedId;
                return (
                  <article
                    key={vid}
                    onClick={() => setSelectedId(vid)}
                    className={`card-flat p-5 flex flex-col gap-4 cursor-pointer transition-colors ${
                      active ? 'border-primary' : 'hover:border-primary/60'
                    }`}
                  >
                    <header className="flex items-start justify-between gap-3">
                      <div className="flex flex-col gap-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="font-title text-title-lg text-on-surface">{v.name}</h2>
                          {v.verified && (
                            <Badge tone="safe">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Verified</span>
                            </Badge>
                          )}
                        </div>
                        <span className="font-body text-body-sm text-on-surface-muted">
                          {(v.qualifications || []).join(', ') || formatLabel(v.facility_type)}
                          {v.registration_number && (
                            <>
                              {' '}
                              • <span className="font-mono text-mono-sm">{v.registration_number}</span>
                            </>
                          )}
                        </span>
                      </div>
                      {typeof v.consultation_fee_inr === 'number' && (
                        <span className="font-mono text-title-md text-on-surface tabular-nums whitespace-nowrap">
                          ₹{v.consultation_fee_inr}
                        </span>
                      )}
                    </header>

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

                    <div className="pt-3 border-t border-outline flex flex-wrap items-center justify-between gap-2 text-body-sm text-on-surface-muted">
                      <span>
                        {[v.address?.city, v.address?.state, v.contact?.timings]
                          .filter(Boolean)
                          .join(' • ')}
                      </span>
                      {typeof v.distance_km === 'number' && (
                        <span className="font-mono text-mono-sm tabular-nums whitespace-nowrap">
                          {v.distance_km.toFixed(1)} km
                        </span>
                      )}
                    </div>

                    {(v.contact?.phone || v.contact?.website) && (
                      <div className="flex flex-wrap items-center gap-4 text-label-sm font-label">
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
                      </div>
                    )}
                  </article>
                );
              })}

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => searchVaidyas(page - 1)}
                    className="btn-secondary py-1.5 px-3"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Prev</span>
                  </button>
                  <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => searchVaidyas(page + 1)}
                    className="btn-secondary py-1.5 px-3"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Right: Architectural Coordinate Map with Glassmorphic Floating Filter Bar */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 relative rounded-2xl border border-outline bg-surface-subtle min-h-[380px] sm:min-h-[440px] lg:min-h-[480px] overflow-hidden flex flex-col justify-between p-3.5 sm:p-4 shadow-[0_6px_26px_-16px_rgba(16,42,33,0.16)]">
          {/* Glassmorphic Floating Filter Bar */}
          <form
            onSubmit={handleSubmitSearch}
            className="relative z-20 glass-chrome border border-outline rounded-md p-2.5 grid grid-cols-2 sm:grid-cols-12 gap-2 items-center"
          >
            <div className="col-span-2 sm:col-span-5 relative flex items-center">
              <Search className="w-3.5 h-3.5 text-on-surface-muted absolute left-2.5 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g., 302006 or Jaipur"
                aria-label="City or Pincode"
                className="input-clinical pl-8 pr-2 py-1.5 text-body-sm"
              />
            </div>

            <select
              aria-label="Specialization"
              value={specialization}
              onChange={(e) => setSpecialization(e.target.value)}
              className="col-span-1 sm:col-span-4 input-clinical px-2 py-1.5 text-body-sm"
            >
              <option value="">All Specializations</option>
              {specOptions.map((item) => {
                const name = typeof item === 'string' ? item : item.name || item.specialization || item._id;
                const count = typeof item === 'object' ? item.count : null;
                return (
                  <option key={name} value={name}>
                    {count !== null && count !== undefined ? `${name} (${count})` : name}
                  </option>
                );
              })}
            </select>

            <select
              aria-label="Radius"
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              className="col-span-1 sm:col-span-3 input-clinical px-2 py-1.5 font-mono text-mono-sm"
            >
              <option value={15}>15 km</option>
              <option value={50}>50 km</option>
              <option value={200}>200 km</option>
            </select>

            <div className="col-span-2 sm:col-span-12 flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface cursor-pointer">
                  <input
                    type="checkbox"
                    checked={teleconsultOnly}
                    onChange={(e) => setTeleconsultOnly(e.target.checked)}
                    className="rounded text-primary border-outline focus:ring-primary"
                  />
                  <span>Teleconsult Only</span>
                </label>
                <button
                  type="button"
                  onClick={handleUseLocation}
                  className="inline-flex items-center gap-1 font-label text-label-sm text-primary hover:underline"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  <span>Use GPS</span>
                </button>
              </div>
              <button type="submit" className="btn-primary py-1 px-3 text-label-sm">
                Search
              </button>
            </div>
          </form>

          {/* Architectural Grid */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            viewBox="0 0 500 460"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M0 100 H500 M0 200 H500 M0 300 H500 M0 400 H500 M100 0 V460 M200 0 V460 M300 0 V460 M400 0 V460"
              stroke="currentColor"
              className="text-outline"
              strokeWidth="1"
            />
            <circle
              cx="250"
              cy="255"
              r="115"
              stroke="currentColor"
              className="text-primary"
              strokeOpacity="0.22"
              strokeWidth="1"
            />
            <circle
              cx="250"
              cy="255"
              r="175"
              stroke="currentColor"
              className="text-primary"
              strokeOpacity="0.12"
              strokeWidth="1"
            />
          </svg>

          {/* Dynamic GeoJSON Pins */}
          <div className="relative z-10 flex-1 min-h-[300px]">
            {mapPins.length === 0 ? (
              <div className="h-full flex items-center justify-center pt-10">
                <span className="px-3 py-1.5 rounded bg-surface-card/90 border border-outline font-mono text-mono-sm text-on-surface-muted">
                  {loading ? 'Mapping coordinates...' : 'No geolocated pins for this search'}
                </span>
              </div>
            ) : (
              mapPins.map(({ vaidya, xPct, yPct }) => {
                const vid = vaidya.id || vaidya._id || vaidya.external_id;
                const isSelected = vid === selectedId;
                return (
                  <button
                    key={vid}
                    type="button"
                    onClick={() => setSelectedId(vid)}
                    style={{ left: `${xPct}%`, top: `${yPct}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 transition-transform ${
                      isSelected ? 'z-20 scale-105' : 'z-10 hover:scale-105'
                    }`}
                  >
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[11px] max-w-[140px] sm:max-w-none truncate whitespace-nowrap border ${
                        isSelected
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface-card text-on-surface border-outline'
                      }`}
                    >
                      {vaidya.name?.split(' ').slice(0, 3).join(' ')}
                      {typeof vaidya.consultation_fee_inr === 'number'
                        ? ` • ₹${vaidya.consultation_fee_inr}`
                        : ''}
                    </span>
                    <span
                      className={`w-3 h-3 rounded-full border-2 border-surface-card ${
                        isSelected ? 'bg-secondary' : 'bg-primary'
                      }`}
                    />
                  </button>
                );
              })
            )}
          </div>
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
                  New submissions are saved with <code className="font-mono text-mono-sm">verified: false</code> pending admin review.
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
                <span className="font-label text-label-sm text-on-surface">Practitioner / Clinic Name</span>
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
                <span className="font-label text-label-sm text-on-surface">NCISM Registration No.</span>
                <input
                  required
                  value={regForm.registration_number}
                  onChange={(e) => setRegForm({ ...regForm, registration_number: e.target.value })}
                  placeholder="e.g., NCISM-RJ-XXXXX"
                  className="input-clinical px-3 py-2 text-body-sm font-mono"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Qualifications (comma-separated)</span>
                <input
                  required
                  value={regForm.qualifications}
                  onChange={(e) => setRegForm({ ...regForm, qualifications: e.target.value })}
                  placeholder="e.g., BAMS, MD (Ayurveda)"
                  className="input-clinical px-3 py-2 text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Specializations (comma-separated)</span>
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
                      () => toast.error('Location permission denied. Enter latitude & longitude manually.')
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
                <span className="font-label text-label-sm text-on-surface">Consultation Fee (INR)</span>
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
