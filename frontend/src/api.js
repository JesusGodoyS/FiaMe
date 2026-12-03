/** Cliente HTTP de la API de FiaMe. */
export class ApiError extends Error {
  constructor(message, status, campo) {
    super(message);
    this.status = status;
    this.campo = campo;
  }
}

export function getToken() {
  try { return sessionStorage.getItem('fiame_token'); } catch { return null; }
}

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('No se pudo conectar con el servidor. Verifica tu conexión e intenta nuevamente.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/auth/login') {
    try { sessionStorage.clear(); } catch { /* sin almacenamiento */ }
    if (!location.pathname.startsWith('/login')) location.href = '/login?expirada=1';
  }
  if (!res.ok) throw new ApiError(data.error || 'Error inesperado', res.status, data.campo);
  return data;
}

export const get = (p) => api(p);
export const post = (p, body) => api(p, { method: 'POST', body });
export const put = (p, body) => api(p, { method: 'PUT', body });
