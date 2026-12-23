export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatLabel(str) {
  if (!str) return '';
  return String(str)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function getSafetyTone(gradeOrScore) {
  if (typeof gradeOrScore === 'number') {
    if (gradeOrScore >= 80) return 'safe';
    if (gradeOrScore >= 50) return 'moderate';
    if (gradeOrScore >= 25) return 'caution';
    return 'risk';
  }
  const key = String(gradeOrScore || '').toLowerCase();
  if (key === 'safe') return 'safe';
  if (key === 'moderate' || key === 'caution') return key === 'moderate' ? 'moderate' : 'caution';
  if (key === 'high_risk' || key === 'harmful' || key === 'medical_supervision_required') return 'risk';
  return 'moderate';
}

export const TONE_BADGE_CLASS = {
  safe: 'bg-safe-tint text-safe',
  moderate: 'bg-moderate-tint text-moderate',
  caution: 'bg-caution-tint text-caution',
  risk: 'bg-risk-tint text-risk',
  neutral: 'bg-surface-subtle text-on-surface-muted border border-outline',
};

export const TONE_TEXT_CLASS = {
  safe: 'text-safe',
  moderate: 'text-moderate',
  caution: 'text-caution',
  risk: 'text-risk',
};

export const RISK_LEVEL_LABEL = {
  safe: 'Safe',
  caution: 'Caution',
  harmful: 'Harmful',
  medical_supervision_required: 'Medical Supervision',
};

export const SAFETY_GRADE_LABEL = {
  safe: 'Safe (80–100)',
  moderate: 'Moderate (50–79)',
  caution: 'Caution (25–49)',
  high_risk: 'High Risk (0–24)',
};

export const VERIFICATION_TIER_LABEL = {
  db_verified: 'DB Verified',
  api_fallback: 'API Fallback',
  ai_estimated: 'AI Estimated',
};

export const EVIDENCE_LEVEL_META = {
  verified_news: { label: 'Verified News', tone: 'safe' },
  human_clinical_trial: { label: 'Human Clinical Trial', tone: 'safe' },
  systematic_review: { label: 'Systematic Review', tone: 'safe' },
  animal_or_lab_study: { label: 'Animal / Lab Study', tone: 'caution' },
  official_policy: { label: 'Official Policy', tone: 'moderate' },
};

export function extractArray(payload, candidateKeys = ['items', 'results', 'articles', 'vaidyas', 'scans', 'bookmarks', 'recipes']) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  for (const key of candidateKeys) {
    if (Array.isArray(payload[key])) return payload[key];
  }
  return [];
}

export function extractPagination(payload, fallbackPage = 1) {
  if (!payload || typeof payload !== 'object') {
    return { page: fallbackPage, totalPages: 1, total: 0 };
  }
  const pg = payload.pagination || payload;
  const page = Number(pg.page || fallbackPage);
  const total = Number(pg.total ?? pg.total_count ?? 0);
  const limit = Number(pg.limit ?? pg.page_size ?? 12) || 12;
  const totalPages = Number(pg.total_pages ?? pg.pages ?? (total > 0 ? Math.ceil(total / limit) : 1));
  return { page, totalPages: Math.max(1, totalPages), total };
}

export function getDoshaName(user) {
  const dp = user?.dosha_profile;
  if (!dp?.primary) return null;
  return dp.secondary ? `${dp.primary}-${dp.secondary}` : dp.primary;
}

export function getFileValidationError(file, maxMB = 8) {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
  if (!allowed.includes(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
    return 'Unsupported image format. Upload JPG, PNG, or WebP.';
  }
  if (file.size > maxMB * 1024 * 1024) {
    return `File exceeds ${maxMB} MB limit.`;
  }
  return null;
}
