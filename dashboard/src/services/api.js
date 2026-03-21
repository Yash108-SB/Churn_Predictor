const LOCAL_API = 'http://localhost:3001';
const PROD_FALLBACK_API = 'https://e-commerce-churn-1.onrender.com';
const isLocalDev = window.location.port === '5173';
const isVercelHost = window.location.hostname.includes('vercel.app');

const API_ROOT =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE ||
  (isLocalDev ? LOCAL_API : (isVercelHost ? PROD_FALLBACK_API : window.location.origin));

const API_ROOT_NORMALIZED = API_ROOT
  .replace(/\/+$/, '')
  .replace(/\/api$/i, '');

const API_BASE = `${API_ROOT_NORMALIZED}/api`;

async function fetchJSON(endpoint) {
  const res = await fetch(`${API_BASE}${endpoint}`);
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

async function postJSON(endpoint, body) {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(errData.error || `API error: ${res.status}`);
  }
  return res.json();
}

export const api = {
  getKPIs: () => fetchJSON('/kpis'),
  getChurnByCategory: () => fetchJSON('/churn-by-category'),
  getChurnByCity: () => fetchJSON('/churn-by-city'),
  getChurnByPayment: () => fetchJSON('/churn-by-payment'),
  getChurnByGender: () => fetchJSON('/churn-by-gender'),
  getChurnByMarital: () => fetchJSON('/churn-by-marital'),
  getSatisfactionDistribution: () => fetchJSON('/satisfaction-distribution'),
  getTenureDistribution: () => fetchJSON('/tenure-distribution'),
  getProbabilityDistribution: () => fetchJSON('/probability-distribution'),
  getPersonas: () => fetchJSON('/personas'),
  getLoginDevices: () => fetchJSON('/login-devices'),
  getAtRiskCustomers: (page = 1, limit = 20) =>
    fetchJSON(`/at-risk-customers?page=${page}&limit=${limit}`),
  getCustomers: (page = 1, limit = 20, search = '', churn = '') =>
    fetchJSON(`/customers?page=${page}&limit=${limit}&search=${search}&churn=${churn}`),
  getCustomerDetail: (id) => fetchJSON(`/customers/${id}`),
  getComplaintImpact: () => fetchJSON('/complaint-impact'),
  getCashbackChurn: () => fetchJSON('/cashback-churn'),
  getOrderHikeChurn: () => fetchJSON('/order-hike-churn'),
  sendChatMessage: (message, history = []) => postJSON('/chat', { message, history }),
};

