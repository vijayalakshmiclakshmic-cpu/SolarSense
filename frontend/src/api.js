// In development "/api" is forwarded to the backend by Vite (see vite.config.js).
// In production set VITE_API_URL to your deployed backend, e.g. https://solarsense-api.onrender.com/api
const BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
const TOKEN_KEY = 'solarsense_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

async function request(path, options = {}) {
  const token = tokenStore.get();
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method: options.method || 'GET',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new Error('Cannot reach the server. Check that the backend is running (npm run dev in the backend folder) and try again.');
  }
  // An expired or invalid token logs the user out, but a wrong password on the login form must not
  if (res.status === 401 && token && !path.startsWith('/auth/login')) {
    tokenStore.clear();
    window.dispatchEvent(new Event('solarsense:logout'));
  }
  if (options.raw) { if (!res.ok) throw new Error('Download failed'); return res; }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data.message || `Request failed (${res.status})`) + (data.errors ? `: ${data.errors.join(', ')}` : ''));
  return data;
}

// Save a CSV response from the API as a file
async function download(path, fallbackName) {
  const res = await request(path, { raw: true });
  const name = /filename="(.+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

const qs = (o = {}) => { const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null && v !== false)).toString(); return s ? `?${s}` : ''; };

export const api = {
  health: () => request('/health'),
  register: (body) => request('/auth/register', { method: 'POST', body }),
  login: (body) => request('/auth/login', { method: 'POST', body }),
  me: () => request('/auth/me'),

  panels: () => request('/panels'),
  createPanel: (body) => request('/panels', { method: 'POST', body }),
  updatePanel: (id, body) => request(`/panels/${id}`, { method: 'PUT', body }),
  deletePanel: (id) => request(`/panels/${id}`, { method: 'DELETE' }),

  readings: (q) => request(`/readings${qs(q)}`),
  createReading: (body) => request('/readings', { method: 'POST', body }),
  importReadings: (csv) => request('/readings/import', { method: 'POST', body: { csv } }),
  deleteReading: (id) => request(`/readings/${id}`, { method: 'DELETE' }),

  summary: () => request('/analytics/summary'),
  panelStatus: () => request('/analytics/panels'),
  trend: (q) => request(`/analytics/trend${qs(q)}`),
  forecast: (q) => request(`/analytics/forecast${qs(q)}`),
  weather: (q) => request(`/analytics/weather${qs(q)}`),
  financial: (q) => request(`/analytics/financial${qs(q)}`),

  maintenance: () => request('/maintenance'),
  createMaintenance: (body) => request('/maintenance', { method: 'POST', body }),
  updateMaintenance: (id, body) => request(`/maintenance/${id}`, { method: 'PUT', body }),
  deleteMaintenance: (id) => request(`/maintenance/${id}`, { method: 'DELETE' }),
  recommendations: () => request('/maintenance/recommendations'),
  reminders: () => request('/maintenance/reminders'),
  verify: (id) => request(`/maintenance/${id}/verification`),

  alerts: (q) => request(`/alerts${qs(q)}`),
  readAlert: (id) => request(`/alerts/${id}/read`, { method: 'PATCH' }),
  readAllAlerts: () => request('/alerts/read-all', { method: 'PATCH' }),

  report: (q) => request(`/reports/performance${qs(q)}`),
  downloadReport: (q) => download(`/reports/performance.csv${qs(q)}`, 'solarsense-report.csv'),
  downloadDaily: (q) => download(`/reports/daily.csv${qs(q)}`, 'solarsense-daily-report.csv'),
  downloadReadings: (q) => download(`/reports/readings.csv${qs(q)}`, 'solarsense-readings.csv'),
  downloadFaults: () => download('/reports/faults.csv', 'solarsense-faults.csv'),
};
