/**
 * Shared API helper for the Leave Management System frontend.
 * Handles the base URL, attaching the JWT, and basic error handling.
 */
const API_BASE = '/api';

function getToken() { return localStorage.getItem('lms_token'); }
function getUser() {
  const raw = localStorage.getItem('lms_user');
  return raw ? JSON.parse(raw) : null;
}
function saveSession(token, user) {
  localStorage.setItem('lms_token', token);
  localStorage.setItem('lms_user', JSON.stringify(user));
}
function clearSession() {
  localStorage.removeItem('lms_token');
  localStorage.removeItem('lms_user');
}
function logout() {
  clearSession();
  window.location.href = '/index.html';
}

/**
 * Redirects to login if not authenticated, or to the correct dashboard
 * if the logged-in user's role doesn't match the page they're on.
 */
function requireRole(expectedRole) {
  const user = getUser();
  if (!getToken() || !user) {
    window.location.href = '/index.html';
    return null;
  }
  if (expectedRole && user.role !== expectedRole) {
    window.location.href = `/${user.role}/dashboard.html`;
    return null;
  }
  return user;
}

async function apiRequest(endpoint, { method = 'GET', body = null, isBlob = false } = {}) {
  const isFormData = body instanceof FormData;
  const headers = {};
  // For FormData, let the browser set Content-Type itself (it needs to
  // add the multipart boundary) - only set it manually for JSON bodies.
  if (!isFormData) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(API_BASE + endpoint, {
    method,
    headers,
    body: isFormData ? body : (body ? JSON.stringify(body) : undefined)
  });

  if (res.status === 401 || res.status === 403) {
    if (endpoint !== '/auth/login') {
      // token invalid/expired - force re-login only for real auth failures
    }
  }

  if (isBlob) {
    if (!res.ok) throw new Error('Download failed.');
    return res.blob();
  }

  const data = await res.json().catch(() => ({ success: false, message: 'Invalid server response.' }));
  if (!res.ok || data.success === false) {
    throw new Error(data.message || 'Request failed.');
  }
  return data;
}

/**
 * Opens the supporting document attached to a leave request (e.g. doctor's
 * report, admission letter) in a new tab. Goes through apiRequest so the
 * Authorization header is attached, then opens the resulting blob.
 */
async function viewDocument(requestId) {
  try {
    const blob = await apiRequest(`/leave/${requestId}/document`, { isBlob: true });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (err) {
    showToast(err.message || 'Could not open document.', 'error');
  }
}

function showToast(message, type = 'success') {
  let toast = document.getElementById('global-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'global-toast';
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.className = 'toast show' + (type === 'error' ? ' error' : '');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.remove('show'), 3500);
}

function formatDate(d) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function statusLabel(status) {
  return status.replace('pending_', 'Pending ').replace('_', ' ').toUpperCase();
}
