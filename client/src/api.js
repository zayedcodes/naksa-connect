let token = sessionStorage.getItem('token');
export const hasToken = () => !!token;
export function setToken(t) {
  token = t;
  if (t) sessionStorage.setItem('token', t); else sessionStorage.removeItem('token');
}

// One place for every call to the backend; throws Error(message) on failure.
export async function api(path, method = 'GET', body) {
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}
