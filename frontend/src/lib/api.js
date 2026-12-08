const API_BASE = import.meta.env.VITE_API_BASE || "";

export function getAdminToken() {
  return sessionStorage.getItem("dcx-admin-token") || "";
}

export function setAdminToken(value) {
  if (value) sessionStorage.setItem("dcx-admin-token", value.trim());
  else sessionStorage.removeItem("dcx-admin-token");
}

export async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const token = getAdminToken();
  if (token) headers.set("x-dashboard-token", token);

  const response = await fetch(`${API_BASE}/api${path}`, {
    ...options,
    headers,
    cache: "no-store"
  });
  const text = await response.text();
  let payload = null;
  try { payload = text ? JSON.parse(text) : null; }
  catch { payload = { message: text.slice(0, 500) }; }
  if (!response.ok) {
    const message = payload?.error?.message || payload?.message || `HTTP ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

export function apiUrl(path) {
  return `${API_BASE}/api${path}`;
}
