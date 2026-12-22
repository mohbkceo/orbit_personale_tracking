import axios from 'axios';
import { meta } from '../analytics/meta.js';
import i18n from '../i18n/index.js';

export const api = axios.create({ baseURL: '/api', timeout: 15000, withCredentials: true, headers: { 'Content-Type': 'application/json' } });
api.interceptors.request.use((config) => {
  Object.assign(config.headers, meta.headers());
  if (String(config.url || '').startsWith('/admin/') && !['get', 'head'].includes(String(config.method || 'get').toLowerCase())) config.headers['X-Orbit-Admin-Action'] = '1';
  return config;
});
api.interceptors.response.use((response) => {
  const { url, method } = response.config;
  if (method !== 'get' && /^\/(tasks|weekly-planner|reminders|daily-focus)(\/|$)/.test(url)) {
    try { localStorage.setItem('orbit-task-change', String(Date.now())); } catch { /* Storage is optional. */ }
  }
  return response.data;
}, (error) => {
  const failure = new Error(error.response?.data?.message || error.message || 'Something went wrong');
  failure.code = error.response?.data?.code;
  failure.status = error.response?.status;
  failure.errors = error.response?.data?.errors;
  failure.responseData = error.response?.data;
  const path = String(error.config?.url || '');
  if (!path.startsWith('/admin/') && i18n.resolvedLanguage === 'ar') {
    const codeKeys = { INVALID_CREDENTIALS: 'invalidCredentials', ACCOUNT_EXISTS: 'accountExists', ACCESS_EXPIRED: 'accessExpired', ACCESS_REQUIRED: 'accessRequired', USER_SUSPENDED: 'suspended', FEATURE_NOT_INCLUDED: 'featureUpgrade', FEATURE_DISABLED: 'featureDisabled', FEATURE_LIMIT_EXCEEDED: 'limit', INTERNAL_ERROR: 'internal' };
    const key = codeKeys[failure.code] || (failure.status === 404 ? 'notFound' : failure.status === 400 || failure.status === 422 ? 'validation' : 'internal');
    failure.message = i18n.t(`errors:${key}`);
  }
  if (failure.code === 'ACCESS_EXPIRED' || failure.code === 'ACCESS_REQUIRED' || failure.code === 'USER_SUSPENDED') window.dispatchEvent(new Event('orbit:access-changed'));
  if (failure.status === 401 && !path.startsWith('/auth/') && !path.startsWith('/admin/auth/')) window.dispatchEvent(new Event('orbit:auth-changed'));
  return Promise.reject(failure);
});

export const endpoints = {
  list: (resource, params) => api.get(`/${resource}`, { params }),
  create: (resource, data) => api.post(`/${resource}`, data),
  update: (resource, id, data) => api.patch(`/${resource}/${id}`, data),
  remove: (resource, id) => api.delete(`/${resource}/${id}`),
};
