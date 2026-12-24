import axios from 'axios';
import apiClient from './client';

const CONTACT_ENDPOINT = import.meta.env.VITE_CONTACT_API_URL || '/api/contact';

/**
 * System
 */
export const healthApi = {
  check: () => apiClient.get('/health', { timeout: 15000 }),
};

/**
 * Auth & Prakriti/Dosha Profile
 */
export const authApi = {
  register: (payload) => apiClient.post('/api/v1/auth/register', payload),
  login: (payload) => apiClient.post('/api/v1/auth/login', payload),
  googleLogin: (credential) => apiClient.post('/api/v1/auth/google', { credential }),
  forgotPassword: (email) => apiClient.post('/api/v1/auth/forgot-password', { email }),
  refresh: (refresh_token) => apiClient.post('/api/v1/auth/refresh', { refresh_token }),
  me: () => apiClient.get('/api/v1/auth/me'),
  updateProfile: (payload) => apiClient.patch('/api/v1/auth/profile', payload),
  submitDoshaQuiz: (payload) => apiClient.post('/api/v1/auth/dosha-quiz', payload),
};

/**
 * Product Safety Scanner
 */
export const scannerApi = {
  extract: (files) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    return apiClient.post('/api/v1/scanner/extract', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });
  },
  analyze: (payload) => apiClient.post('/api/v1/scanner/analyze', payload, { timeout: 60000 }),
  history: (params = {}) => apiClient.get('/api/v1/scanner/history', { params }),
};

/**
 * Ayush Pantry
 */
export const pantryApi = {
  detect: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post('/api/v1/pantry/detect', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });
  },
  recipes: (payload) => apiClient.post('/api/v1/pantry/recipes', payload, { timeout: 60000 }),
  bookmarks: (params = {}) => apiClient.get('/api/v1/pantry/bookmarks', { params }),
  toggleBookmark: (logId, isBookmarked) =>
    apiClient.patch(
      `/api/v1/pantry/bookmarks/${logId}`,
      typeof isBookmarked === 'boolean' ? { is_bookmarked: isBookmarked } : {}
    ),
  savedRecipes: (params = {}) => apiClient.get('/api/v1/pantry/saved-recipes', { params }),
  saveRecipe: (payload) => apiClient.post('/api/v1/pantry/saved-recipes', payload),
  deleteSavedRecipe: (bookmarkId) => apiClient.delete(`/api/v1/pantry/saved-recipes/${bookmarkId}`),
};

/**
 * Vaidya-Locator
 */
export const vaidyaApi = {
  nearby: (params = {}) => apiClient.get('/api/v1/vaidyas/nearby', { params, timeout: 35000 }),
  specializations: () => apiClient.get('/api/v1/vaidyas/specializations'),
  register: (payload) => apiClient.post('/api/v1/vaidyas/register', payload),
};

/**
 * Information Hub
 */
export const infoHubApi = {
  articles: (params = {}) => apiClient.get('/api/v1/info-hub/articles', { params }),
};

/**
 * AyurSaathi (Botpress Context Bridge)
 */
export const ayursaathiApi = {
  context: () => apiClient.get('/api/v1/ayursaathi/context'),
  listBookmarks: (params = {}) => apiClient.get('/api/v1/ayursaathi/bookmarks', { params }),
  saveBookmark: (payload) => apiClient.post('/api/v1/ayursaathi/bookmarks', payload),
};

/**
 * Contact / Support (Nodemailer serverless endpoint or mail-service)
 */
export const contactApi = {
  submit: async (payload) => {
    const res = await axios.post(CONTACT_ENDPOINT, payload, {
      timeout: 25000,
      headers: { 'Content-Type': 'application/json' },
    });
    const body = res.data;
    if (body && body.success === false) {
      throw new Error(body.error?.message || body.error || 'Failed to send support message.');
    }
    return body;
  },
};

/**
 * Admin Panel (RBAC-protected: requires user.role === 'admin')
 */
export const adminApi = {
  overview: () => apiClient.get('/api/v1/admin/overview'),
  vaidyas: (params = {}) => apiClient.get('/api/v1/admin/vaidyas', { params }),
  verifyVaidya: (id, payload) => apiClient.patch(`/api/v1/admin/vaidyas/${id}/verify`, payload),
  deleteVaidya: (id) => apiClient.delete(`/api/v1/admin/vaidyas/${id}`),
  ingredients: (params = {}) => apiClient.get('/api/v1/admin/ingredients', { params }),
  moderateIngredient: (id, payload) => apiClient.patch(`/api/v1/admin/ingredients/${id}`, payload),
  users: (params = {}) => apiClient.get('/api/v1/admin/users', { params }),
  updateUserRole: (id, role) => apiClient.patch(`/api/v1/admin/users/${id}/role`, { role }),
  infoHubStatus: () => apiClient.get('/api/v1/admin/info-hub/status'),
  triggerInfoHubSync: (params = {}) =>
    apiClient.post('/api/v1/admin/info-hub/sync', null, { params, timeout: 90000 }),
  recentScans: (params = {}) => apiClient.get('/api/v1/admin/scans/recent', { params }),
};