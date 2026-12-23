import axios from 'axios';

const RAW_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';
export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, '');

export const TOKEN_STORAGE_KEY = 'seekayurveda_access_token';
export const REFRESH_STORAGE_KEY = 'seekayurveda_refresh_token';

/**
 * Custom normalized error raised whenever an API response returns
 * `{ success: false, error: ... }` or fails over the network.
 */
export class ApiError extends Error {
  constructor(message, { status = 0, code = 'NETWORK_ERROR', details = null, meta = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.meta = meta;
  }
}

export function getAccessToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getRefreshToken() {
  try {
    return localStorage.getItem(REFRESH_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthTokens(accessToken, refreshToken) {
  try {
    if (accessToken) localStorage.setItem(TOKEN_STORAGE_KEY, accessToken);
    if (refreshToken) localStorage.setItem(REFRESH_STORAGE_KEY, refreshToken);
  } catch {
    // ignore storage quota errors
  }
}

export function clearAuthTokens() {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(REFRESH_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function extractErrorMessage(payload, fallback) {
  if (!payload) return fallback;
  if (typeof payload.error === 'string' && payload.error.trim()) return payload.error;
  if (payload.error && typeof payload.error === 'object') {
    if (typeof payload.error.message === 'string' && payload.error.message.trim()) {
      return payload.error.message;
    }
    if (typeof payload.error.detail === 'string' && payload.error.detail.trim()) {
      return payload.error.detail;
    }
  }
  if (typeof payload.detail === 'string' && payload.detail.trim()) return payload.detail;
  if (Array.isArray(payload.detail) && payload.detail.length > 0) {
    return payload.detail.map((item) => item?.msg || JSON.stringify(item)).join('; ');
  }
  if (typeof payload.message === 'string' && payload.message.trim()) return payload.message;
  return fallback;
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 45000, // Generous timeout for Render free-tier wake-up & Vision OCR
  headers: {
    Accept: 'application/json',
  },
});

let isRefreshing = false;
let pendingQueue = [];
let activeRequests = 0;

function emitLoading() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('seekayurveda:loading', {
        detail: { count: activeRequests, active: activeRequests > 0 },
      })
    );
  }
}

function shouldTrackLoading(config) {
  if (!config) return false;
  if (config.skipLoader) return false;
  const url = String(config.url || '');
  // Keep silent health wake-up pings & background landing probes unobtrusive
  if (url.includes('/health')) return false;
  return true;
}

function processQueue(error, newAccessToken = null) {
  pendingQueue.forEach(({ resolve, reject }) => {
    if (error) reject(error);
    else resolve(newAccessToken);
  });
  pendingQueue = [];
}

// Request interceptor: attach JWT if present & notify global loader
apiClient.interceptors.request.use(
  (config) => {
    if (shouldTrackLoading(config)) {
      config._trackedLoading = true;
      activeRequests += 1;
      emitLoading();
    }
    const token = getAccessToken();
    if (token && !config.headers?.Authorization) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: unwrap standard `{ success, data, error, meta }` envelope
apiClient.interceptors.response.use(
  (response) => {
    if (response.config?._trackedLoading) {
      activeRequests = Math.max(0, activeRequests - 1);
      emitLoading();
    }
    const body = response.data;
    if (body && typeof body === 'object' && 'success' in body) {
      if (body.success === false) {
        const msg = extractErrorMessage(body, 'Request failed');
        return Promise.reject(
          new ApiError(msg, {
            status: response.status,
            code: body.error?.code || 'API_ERROR',
            details: body.error || null,
            meta: body.meta || null,
          })
        );
      }
      // Attach meta alongside unwrapped payload
      return {
        data: body.data,
        meta: body.meta || null,
        raw: body,
        status: response.status,
      };
    }
    // Non-enveloped response fallback (e.g., plain /health ping)
    return {
      data: body,
      meta: null,
      raw: body,
      status: response.status,
    };
  },
  async (error) => {
    if (error.config?._trackedLoading) {
      activeRequests = Math.max(0, activeRequests - 1);
      emitLoading();
    }
    const originalRequest = error.config;
    const status = error.response?.status || 0;
    const responseData = error.response?.data;

    // Attempt silent token refresh once on 401 when refresh_token exists
    const refreshToken = getRefreshToken();
    const isAuthRoute =
      originalRequest?.url?.includes('/auth/login') ||
      originalRequest?.url?.includes('/auth/register') ||
      originalRequest?.url?.includes('/auth/refresh');

    if (status === 401 && refreshToken && !originalRequest?._retry && !isAuthRoute) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          pendingQueue.push({ resolve, reject });
        }).then((newToken) => {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return apiClient(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refreshRes = await axios.post(
          `${API_BASE_URL}/api/v1/auth/refresh`,
          { refresh_token: refreshToken },
          { timeout: 15000 }
        );
        const envelope = refreshRes.data;
        const payload = envelope?.success !== undefined ? envelope.data : envelope;
        const nextAccess = payload?.access_token;
        const nextRefresh = payload?.refresh_token || refreshToken;

        if (!nextAccess) {
          throw new Error('Missing refreshed access token');
        }

        setAuthTokens(nextAccess, nextRefresh);
        processQueue(null, nextAccess);
        originalRequest.headers.Authorization = `Bearer ${nextAccess}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        clearAuthTokens();
        processQueue(refreshError, null);
        window.dispatchEvent(new CustomEvent('seekayurveda:auth-expired'));
        return Promise.reject(
          new ApiError('Your session expired. Please sign in again.', {
            status: 401,
            code: 'SESSION_EXPIRED',
          })
        );
      } finally {
        isRefreshing = false;
      }
    }

    if (error.code === 'ECONNABORTED') {
      return Promise.reject(
        new ApiError('Request timed out. The server may be waking up—please try again.', {
          status: 408,
          code: 'TIMEOUT',
        })
      );
    }

    if (!error.response) {
      return Promise.reject(
        new ApiError(
          API_BASE_URL
            ? `Unable to reach API at ${API_BASE_URL}. Check that the backend server is running and CORS is enabled.`
            : 'API base URL is not configured. Set VITE_API_BASE_URL in your .env file.',
          {
            status: 0,
            code: 'NETWORK_ERROR',
          }
        )
      );
    }

    const message = extractErrorMessage(
      responseData,
      error.message || `Request failed with status ${status}`
    );

    return Promise.reject(
      new ApiError(message, {
        status,
        code: responseData?.error?.code || `HTTP_${status}`,
        details: responseData?.error || responseData || null,
        meta: responseData?.meta || null,
      })
    );
  }
);

export default apiClient;
