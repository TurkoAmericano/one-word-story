import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // A 401 from the login form means wrong credentials, which the form shows.
    // Anywhere else the token has expired or is invalid.
    if (error.response?.status === 401 && error.config?.url !== '/auth/login') {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth endpoints
export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  verifyEmail: (token) => api.get(`/auth/verify/${token}`),
  getCurrentUser: () => api.get('/auth/me'),
};

// Story endpoints
export const storyAPI = {
  getStories: () => api.get('/stories'),
  getStory: (id) => api.get(`/stories/${id}`),
  createStory: (data) => api.post('/stories', data),
  addWord: (storyId, word) => api.post(`/stories/${storyId}/words`, { word }),
  endStory: (storyId) => api.post(`/stories/${storyId}/end`),
  deleteStory: (storyId) => api.delete(`/stories/${storyId}`),
  createInviteLink: (storyId) => api.post(`/stories/${storyId}/invite-link`),
  disableInviteLink: (storyId) => api.delete(`/stories/${storyId}/invite-link`),
};

// Invite link endpoints
export const inviteAPI = {
  getInvite: (token) => api.get(`/invites/${token}`),
  joinStory: (token) => api.post(`/invites/${token}/join`),
};

// Admin endpoints
export const adminAPI = {
  getUsers: () => api.get('/admin/users'),
  deleteUser: (userId) => api.delete(`/admin/users/${userId}`),
  resendVerification: (userId) => api.post(`/admin/users/${userId}/resend-verification`),
};

export default api;
