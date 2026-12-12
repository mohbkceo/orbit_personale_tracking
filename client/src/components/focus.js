import { api } from '../api/client.js';

export const loadFocus = () => api.get('/daily-focus/today').then((response) => response.data);
