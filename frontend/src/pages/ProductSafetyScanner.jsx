import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Upload,
  X,
  Plus,
  AlertTriangle,
  Sparkles,
  ScanLine,
  History,
  FileSearch,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { scannerApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import SafetyScoreGauge from '../components/ui/SafetyScoreGauge';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import PageHeader from '../components/ui/PageHeader';
import { CardSkeleton, TableRowSkeleton } from '../components/ui/Skeleton';
import {
  RISK_LEVEL_LABEL,
  SAFETY_GRADE_LABEL,
  VERIFICATION_TIER_LABEL,
  extractArray,
  extractPagination,
  formatDate,
  getFileValidationError,
  getSafetyTone,
} from '../utils/format';

export default function ProductSafetyScanner() {
  const { isAuthenticated } = useAuth();
  const toast = useToast();
  const fileInputRef = useRef(null);

  const [view, setView] = useState('scan'); // scan | history
  const [files, setFiles] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [isDragging, setIsDragging] = useState(false);

  const [extracting, setExtracting] = useState(false);
  const [ocrConfidence, setOcrConfidence] = useState(null);
  const [blurWarning, setBlurWarning] = useState(false);
  const [blurMessage, setBlurMessage] = useState('');
  const [extractMeta, setExtractMeta] = useState({
    is_ayurvedic: true,
    product_category: 'ayurvedic',
    non_ayurvedic_reason: null,
    unreadable_text_detected: false,
    image_urls: [],
  });

  const [productName, setProductName] = useState('');
  const [brandName, setBrandName] = useState('');
  const [ingredients, setIngredients] = useState([]);
  const [newIngredient, setNewIngredient] = useState('');

  const [analyzing, setAnalyzing] = useState(false);
  const [report, setReport] = useState(null);
  const [reportMeta, setReportMeta] = useState(null);

  // History state
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);

  // Clean up object URLs on unmount/change
  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [files]);

  const loadHistory = useCallback(
    async (page = 1) => {
      if (!isAuthenticated) return;
      setHistoryLoading(true);
      setHistoryError(null);
      try {
        const res = await scannerApi.history({ page, limit: 8 });
        setHistory(extractArray(res.data));
        const pg = extractPagination(res.data, page);
        setHistoryPage(pg.page);
        setHistoryTotalPages(pg.totalPages);
      } catch (err) {
        setHistoryError(err.message || 'Unable to load scan history.');
      } finally {
        setHistoryLoading(false);
      }
    },
    [isAuthenticated]
  );

  useEffect(() => {
    if (view === 'history' && isAuthenticated) {
      loadHistory(historyPage);
    }
  }, [view, isAuthenticated, historyPage, loadHistory]);

  const addFiles = (incomingList) => {
    const incoming = Array.from(incomingList || []);
    if (incoming.length === 0) return;

    const valid = [];
    for (const file of incoming) {
      const err = getFileValidationError(file);
      if (err) {
        toast.warning(`${file.name}: ${err}`);
      } else {
        valid.push(file);
      }
    }

    setFiles((prev) => {
      const combined = [...prev, ...valid].slice(0, 3);
      if (prev.length + valid.length > 3) {
        toast.info('Maximum 3 label photos per scan.');
      }
      return combined;
    });
  };

  const removeFile = (idx) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleExtract = async () => {
    if (files.length === 0) {
      toast.warning('Upload 1 to 3 product label photos first.');
      return;
    }
    setExtracting(true);
    setBlurWarning(false);
    setBlurMessage('');
    try {
      const res = await scannerApi.extract(files);
      const data = res.data || {};
      const extracted =
        data.raw_ingredients || data.ingredients || data.raw_extracted_ingredients || data.extracted_ingredients || [];
      setIngredients(Array.from(new Set(extracted.map((s) => String(s).trim()).filter(Boolean))));
      if (typeof data.ocr_confidence === 'number') setOcrConfidence(data.ocr_confidence);
      setExtractMeta({
        is_ayurvedic: data.is_ayurvedic !== false,
        product_category: data.product_category || 'ayurvedic',
        non_ayurvedic_reason: data.non_ayurvedic_reason || null,
        unreadable_text_detected: Boolean(data.unreadable_text_detected),
        image_urls: Array.isArray(data.image_urls) ? data.image_urls : [],
      });
      if (data.blur_warning || data.unreadable_text_detected) {
        setBlurWarning(true);
        setBlurMessage(
          typeof data.blur_warning === 'string'
            ? data.blur_warning
            : data.unreadable_text_detected
              ? 'Some label text was difficult to read. Please verify the extracted ingredient chips below.'
              : 'Low sharpness or glare detected on one or more label photos. Please verify the extracted ingredient chips below.'
        );
      }
      if (data.product_name && !productName) setProductName(data.product_name);
      if (data.brand_name && !brandName) setBrandName(data.brand_name);
      toast.success(`Extracted ${extracted.length} ingredients.`);
    } catch (err) {
      toast.error(err.message || 'OCR extraction failed. Please try again.');
    } finally {
      setExtracting(false);
    }
  };

  const handleAddIngredient = (e) => {
    e?.preventDefault();
    const clean = newIngredient.trim();
    if (!clean) return;
    if (!ingredients.some((i) => i.toLowerCase() === clean.toLowerCase())) {
      setIngredients((prev) => [...prev, clean]);
    }
    setNewIngredient('');
  };

  const handleAnalyze = async () => {
    if (ingredients.length === 0) {
      toast.warning('Add or extract at least one ingredient to analyze.');
      return;
    }
    setAnalyzing(true);
    try {
      const res = await scannerApi.analyze({
        ingredients,
        product_name: productName.trim() || undefined,
        brand_name: brandName.trim() || undefined,
        is_ayurvedic: extractMeta.is_ayurvedic,
        product_category: extractMeta.product_category,
        non_ayurvedic_reason: extractMeta.non_ayurvedic_reason || undefined,
        image_urls: extractMeta.image_urls,
        ocr_confidence: typeof ocrConfidence === 'number' ? ocrConfidence : 1.0,
        blur_warning: blurWarning,
      });
      setReport(res.data);
      setReportMeta(res.meta);
      toast.success('Safety analysis complete.');
    } catch (err) {
      toast.error(err.message || 'Safety analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const openHistoryScan = (scan) => {
    setReport(scan);
    setProductName(scan.product_name || '');
    setBrandName(scan.brand_name || '');
    setIngredients(scan.raw_extracted_ingredients || []);
    setOcrConfidence(typeof scan.ocr_confidence === 'number' ? scan.ocr_confidence : null);
    setView('scan');
  };

  const analyzedList = report?.analyzed_ingredients || [];
  const personalAlerts = report?.personal_alerts || [];
  const doshaInsights = report?.dosha_insights || [];
  const isBlocked = Boolean(report?.analysis_blocked);
  const reportTone =
    report && !isBlocked ? getSafetyTone(report.safety_score ?? report.safety_grade) : null;

  return (
    <div className="flex flex-col gap-8">
      {/* Unified Editorial Header */}
      <PageHeader
        eyebrow="01 / Safety Scanner"
        title="Product Safety Scanner"
        description="Multi-label OCR extraction, Schedule E(1) auditing, and personal contraindication analysis."
        actions={
          <>
            {ocrConfidence !== null && (
              <Badge tone={ocrConfidence >= 0.8 ? 'safe' : 'moderate'} mono>
                OCR {Math.round(ocrConfidence <= 1 ? ocrConfidence * 100 : ocrConfidence)}%
              </Badge>
            )}
            <div className="inline-flex p-1 rounded-full bg-surface-subtle border border-outline">
              <button
                type="button"
                onClick={() => setView('scan')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-label-sm transition-all ${
                  view === 'scan'
                    ? 'bg-surface-card text-on-surface shadow-sm'
                    : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                <ScanLine className="w-3.5 h-3.5" />
                <span>Scanner</span>
              </button>
              <button
                type="button"
                onClick={() => setView('history')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-label-sm transition-all ${
                  view === 'history'
                    ? 'bg-surface-card text-on-surface shadow-sm'
                    : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Scan History</span>
              </button>
            </div>
          </>
        }
      />

      {view === 'history' ? (
        !isAuthenticated ? (
          <EmptyState
            icon={History}
            title="Sign in to view past scans"
            description="Your completed safety reports are stored privately in your account so you can revisit them without re-running OCR."
            action={
              <Link to="/login" className="btn-primary">
                Sign In / Register
              </Link>
            }
          />
        ) : historyLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <CardSkeleton lines={2} />
            <CardSkeleton lines={2} />
            <CardSkeleton lines={2} />
            <CardSkeleton lines={2} />
          </div>
        ) : historyError ? (
          <EmptyState
            icon={AlertTriangle}
            tone="risk"
            title="Unable to load scan history"
            description={historyError}
            action={
              <button type="button" onClick={() => loadHistory(historyPage)} className="btn-secondary">
                Retry
              </button>
            }
          />
        ) : history.length === 0 ? (
          <EmptyState
            icon={FileSearch}
            title="No scans recorded yet"
            description="Upload a product label photo on the Scanner tab to generate your first safety audit."
            action={
              <button type="button" onClick={() => setView('scan')} className="btn-primary">
                Scan a Product
              </button>
            }
          />
        ) : (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {history.map((item) => {
                const tone = getSafetyTone(item.safety_score ?? item.safety_grade);
                return (
                  <button
                    key={item.scan_id || item._id || item.id}
                    type="button"
                    onClick={() => openHistoryScan(item)}
                    className="card-flat p-5 text-left flex items-center justify-between gap-4 hover:border-primary transition-colors"
                  >
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-title text-title-md text-on-surface truncate">
                          {item.product_name || 'Untitled Product Scan'}
                        </span>
                        <Badge tone={tone}>
                          {SAFETY_GRADE_LABEL[item.safety_grade]?.split(' ')[0] || 'Rated'}
                        </Badge>
                      </div>
                      <span className="font-body text-body-sm text-on-surface-muted truncate">
                        {item.brand_name || 'Brand unspecified'} •{' '}
                        {(item.raw_extracted_ingredients || []).length} ingredients
                      </span>
                      <span className="font-mono text-mono-sm text-on-surface-muted">
                        {formatDate(item.created_at)}
                      </span>
                    </div>
                    <SafetyScoreGauge score={item.safety_score} size={52} strokeWidth={4} label="" />
                  </button>
                );
              })}
            </div>

            {historyTotalPages > 1 && (
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={historyPage <= 1}
                  onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                  className="btn-secondary py-1.5 px-3"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Prev</span>
                </button>
                <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                  Page {historyPage} of {historyTotalPages}
                </span>
                <button
                  type="button"
                  disabled={historyPage >= historyTotalPages}
                  onClick={() => setHistoryPage((p) => Math.min(historyTotalPages, p + 1))}
                  className="btn-secondary py-1.5 px-3"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )
      ) : (
        <>
          {/* Top 2-Col Upload + Ingredient Tray */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Multi-photo Upload */}
            <div className="lg:col-span-5 card-flat p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-mono-sm text-primary">
                  01 / LABEL UPLOAD (1–3 PHOTOS)
                </span>
                <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                  {files.length}/3 Ready
                </span>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  addFiles(e.dataTransfer.files);
                }}
                className={`border border-dashed rounded-md p-5 flex flex-col items-center justify-center gap-3 text-center transition-colors ${
                  isDragging
                    ? 'border-primary bg-surface-subtle'
                    : 'border-outline bg-surface'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    addFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <div className="w-10 h-10 rounded-lg bg-surface-subtle text-primary flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-title text-title-md text-on-surface">
                    Drop label photos here
                  </span>
                  <span className="font-body text-body-sm text-on-surface-muted">
                    JPG, PNG, or WebP up to 8 MB each
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={files.length >= 3}
                  className="btn-secondary py-1.5 px-3 text-label-sm"
                >
                  Select Photos
                </button>
              </div>

              {previews.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {previews.map((src, idx) => (
                    <div
                      key={src}
                      className="relative rounded-md overflow-hidden border border-outline aspect-square bg-surface"
                    >
                      <img
                        src={src}
                        alt={`Label photo ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removeFile(idx)}
                        aria-label={`Remove photo ${idx + 1}`}
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-surface-card/90 border border-outline flex items-center justify-center text-on-surface hover:text-risk"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {blurWarning && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded bg-moderate-tint text-moderate flex items-start gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span className="font-body text-body-sm">{blurMessage}</span>
                </div>
              )}

              {!extractMeta.is_ayurvedic && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded bg-caution-tint text-caution flex items-start gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span className="font-body text-body-sm">
                    Detected as non-Ayurvedic ({extractMeta.product_category.replace(/_/g, ' ')}).
                    {extractMeta.non_ayurvedic_reason ? ` ${extractMeta.non_ayurvedic_reason}` : ''}
                  </span>
                </div>
              )}

              <button
                type="button"
                disabled={extracting || files.length === 0}
                onClick={handleExtract}
                className="btn-primary w-full"
              >
                <Sparkles className="w-4 h-4" />
                <span>{extracting ? 'Extracting Ingredients...' : 'Extract Ingredients (OCR)'}</span>
              </button>
            </div>

            {/* Editable Ingredient Chip Tray */}
            <div className="lg:col-span-7 card-flat p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-mono-sm text-primary">
                  02 / EXTRACTED INGREDIENTS
                </span>
                <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                  {ingredients.length} {ingredients.length === 1 ? 'Ingredient' : 'Ingredients'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-muted">
                    Product Name (optional)
                  </span>
                  <input
                    type="text"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="e.g., Herbal Joint Oil"
                    className="input-clinical px-3 py-1.5 text-body-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-muted">
                    Brand Name (optional)
                  </span>
                  <input
                    type="text"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder="e.g., Manufacturer name"
                    className="input-clinical px-3 py-1.5 text-body-sm"
                  />
                </label>
              </div>

              <div className="min-h-[116px] flex flex-wrap content-start items-center gap-2 p-3.5 rounded-md bg-surface border border-outline">
                {ingredients.length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-muted">
                    Upload label photos and run OCR extraction, or type ingredients manually below
                    (e.g., <span className="font-mono text-mono-sm">Til Taila</span>,{' '}
                    <span className="font-mono text-mono-sm">Methylparaben</span>).
                  </p>
                ) : (
                  ingredients.map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded bg-surface-card border border-outline font-label text-label-md text-on-surface"
                    >
                      <span>{item}</span>
                      <button
                        type="button"
                        onClick={() => setIngredients((prev) => prev.filter((x) => x !== item))}
                        aria-label={`Remove ${item}`}
                        className="text-on-surface-muted hover:text-risk"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <form onSubmit={handleAddIngredient} className="flex items-center gap-2 flex-1 min-w-0">
                  <input
                    type="text"
                    value={newIngredient}
                    onChange={(e) => setNewIngredient(e.target.value)}
                    placeholder="Add ingredient manually..."
                    className="input-clinical px-3 py-1.5 text-body-sm flex-1 min-w-0"
                  />
                  <button type="submit" className="btn-secondary py-1.5 px-3 shrink-0">
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </form>
                <button
                  type="button"
                  disabled={analyzing || ingredients.length === 0}
                  onClick={handleAnalyze}
                  className="btn-primary px-5 w-full sm:w-auto shrink-0"
                >
                  {analyzing ? 'Analyzing...' : 'Analyze Safety'}
                </button>
              </div>
            </div>
          </section>

          {/* Safety Report Section */}
          {analyzing ? (
            <section className="flex flex-col gap-5">
              <CardSkeleton lines={3} />
              <div className="card-flat overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[600px]">
                    <tbody className="divide-y divide-outline">
                      <TableRowSkeleton cols={6} />
                      <TableRowSkeleton cols={6} />
                      <TableRowSkeleton cols={6} />
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          ) : report ? (
            <section className="flex flex-col gap-5">
              {isBlocked ? (
                <div className="card-flat p-5 sm:p-6 flex flex-col gap-4 border-caution/40">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-caution-tint text-caution flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-headline text-headline-md text-on-surface">
                          {report.product_name || 'Non-Ayurvedic Product'}
                        </h2>
                        <Badge tone="caution">Analysis Blocked</Badge>
                        {report.product_category && (
                          <Badge tone="neutral" mono>
                            {report.product_category.replace(/_/g, ' ')}
                          </Badge>
                        )}
                      </div>
                      <p className="font-body text-body-sm text-on-surface-muted leading-relaxed">
                        {report.block_message ||
                          'SeekAyurveda only assigns deterministic safety scores to Ayurvedic formulations.'}
                      </p>
                    </div>
                  </div>

                  {Array.isArray(report.raw_extracted_ingredients) &&
                    report.raw_extracted_ingredients.length > 0 && (
                      <div className="pt-3 border-t border-outline flex flex-col gap-2">
                        <span className="font-mono text-mono-sm text-on-surface-muted">
                          EXTRACTED INGREDIENTS ({report.raw_extracted_ingredients.length})
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {report.raw_extracted_ingredients.map((item) => (
                            <span
                              key={item}
                              className="px-2.5 py-1 rounded bg-surface border border-outline font-label text-label-sm text-on-surface"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              ) : (
                <>
                  <div className="card-flat p-5 sm:p-6 flex flex-col gap-5">
                    <div className="flex flex-wrap items-center justify-between gap-4 sm:gap-6">
                      <div className="flex flex-col gap-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h2 className="font-headline text-headline-md text-on-surface">
                            {report.product_name || 'Product Safety Report'}
                          </h2>
                          <Badge tone={reportTone}>
                            {SAFETY_GRADE_LABEL[report.safety_grade] || report.safety_grade || 'Analyzed'}
                          </Badge>
                          {report.dosha_used && (
                            <Badge tone="neutral">Dosha: {report.dosha_used}</Badge>
                          )}
                          {reportMeta?.source_tier && (
                            <Badge tone="neutral" mono>
                              {reportMeta.source_tier}
                            </Badge>
                          )}
                        </div>
                        <span className="font-body text-body-sm text-on-surface-muted">
                          {[
                            report.brand_name,
                            report.created_at ? formatDate(report.created_at) : null,
                            `${analyzedList.length} analyzed ingredients`,
                          ]
                            .filter(Boolean)
                            .join(' • ')}
                        </span>
                      </div>

                      <SafetyScoreGauge
                        score={report.safety_score}
                        size={96}
                        strokeWidth={7}
                        label="Safety Score"
                      />
                    </div>

                    {doshaInsights.length > 0 && (
                      <div className="p-4 rounded-md bg-safe-tint text-safe flex items-start gap-3">
                        <Sparkles className="w-5 h-5 mt-0.5 shrink-0" />
                        <div className="flex flex-col gap-1">
                          <span className="font-title text-title-md">
                            Dosha Insights{report.dosha_used ? ` (${report.dosha_used})` : ''}
                          </span>
                          <ul className="font-body text-body-sm list-disc list-inside space-y-0.5">
                            {doshaInsights.map((insight, idx) => (
                              <li key={idx}>{insight}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}

                    {personalAlerts.length > 0 && (
                      <div
                        role="alert"
                        className="p-4 rounded-md bg-risk-tint text-risk flex items-start gap-3"
                      >
                        <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0" />
                        <div className="flex flex-col gap-1">
                          <span className="font-title text-title-md">Personal Safety Alerts</span>
                          <ul className="font-body text-body-sm list-disc list-inside space-y-0.5">
                            {personalAlerts.map((alert, idx) => (
                              <li key={idx}>{alert}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Ingredient Breakdown Table */}
                  <div className="card-flat overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[760px]">
                        <thead>
                          <tr className="bg-surface-subtle border-b border-outline">
                            <th className="px-5 py-3 font-label text-label-sm text-on-surface-muted whitespace-nowrap">
                              Raw Name
                            </th>
                            <th className="px-5 py-3 font-label text-label-sm text-on-surface-muted whitespace-nowrap">
                              Canonical Name
                            </th>
                            <th className="px-5 py-3 font-label text-label-sm text-on-surface-muted whitespace-nowrap">
                              Risk Level
                            </th>
                            <th className="px-5 py-3 font-label text-label-sm text-on-surface-muted whitespace-nowrap">
                              Penalty
                            </th>
                            <th className="px-5 py-3 font-label text-label-sm text-on-surface-muted">
                              Clinical Reason
                            </th>
                            <th className="px-5 py-3 font-label text-label-sm text-on-surface-muted whitespace-nowrap">
                              Verification
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline">
                          {analyzedList.map((row, idx) => {
                            const rowTone = getSafetyTone(row.risk_level);
                            const penalty = Number(row.score_penalty ?? 0);
                            return (
                              <tr key={`${row.raw_name}-${idx}`} className="hover:bg-surface/60 transition-colors">
                                <td className="px-5 py-3.5 font-label text-label-md text-on-surface whitespace-nowrap">
                                  {row.raw_name}
                                </td>
                                <td className="px-5 py-3.5 font-body text-body-sm text-on-surface">
                                  {row.matched_canonical || '—'}
                                  {typeof row.match_score === 'number' && (
                                    <span className="block font-mono text-[11px] text-on-surface-muted tabular-nums">
                                      match {Math.round(row.match_score)}%
                                    </span>
                                  )}
                                </td>
                                <td className="px-5 py-3.5">
                                  <Badge tone={rowTone}>
                                    {RISK_LEVEL_LABEL[row.risk_level] || row.risk_level || 'Unknown'}
                                  </Badge>
                                </td>
                                <td
                                  className={`px-5 py-3.5 font-mono text-mono-sm tabular-nums whitespace-nowrap ${
                                    penalty > 0 ? 'text-risk' : 'text-safe'
                                  }`}
                                >
                                  {penalty > 0 ? `-${penalty}` : '0'}
                                </td>
                                <td className="px-5 py-3.5 font-body text-body-sm text-on-surface-muted max-w-xs">
                                  {row.reason || '—'}
                                </td>
                                <td className="px-5 py-3.5">
                                  <Badge tone="neutral" mono>
                                    {VERIFICATION_TIER_LABEL[row.verification_tier] ||
                                      row.verification_tier ||
                                      'Verified'}
                                  </Badge>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}

              <p className="font-body text-body-sm text-on-surface-muted">
                {report.disclaimer ||
                  'Educational ingredient analysis only; not a medical or regulatory certification.'}
              </p>
            </section>
          ) : (
            <EmptyState
              icon={ScanLine}
              title="Ready to audit a formulation"
              description="Upload 1–3 clear photos of the ingredient panel or add ingredients manually above, then run Analyze Safety to compute the deterministic 0–100 score."
            />
          )}
        </>
      )}
    </div>
  );
}
