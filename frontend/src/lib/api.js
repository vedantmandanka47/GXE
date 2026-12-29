import { supabase } from './supabase';

/**
 * Central API base URL resolution.
 *
 * The backend mounts its router at `/api/v1` (see backend/src/app.js), and the
 * Vercel rewrite maps `/api/v1/*` to the serverless function. A base URL that is
 * missing that prefix makes every endpoint request 404 with
 * `Route not found: <METHOD> <path>`.
 *
 * VITE_API_BASE_URL may be configured as either the bare origin
 * (`https://host.vercel.app`) or with the prefix (`https://host.vercel.app/api/v1`).
 * Both are normalized to the full prefix here so a misconfigured env var cannot
 * silently break every request.
 */

const API_PREFIX = '/api/v1';

const DEFAULT_API_BASE_URL = 'https://gcet-x-exxat-hackathon-4t6n.vercel.app/api/v1';

function normalizeBaseUrl(rawBaseUrl) {
  const trimmed = String(rawBaseUrl || '').trim().replace(/\/+$/, '');

  if (!trimmed) return DEFAULT_API_BASE_URL;
  if (/\/api\/v\d+$/i.test(trimmed)) return trimmed;
  return `${trimmed}${API_PREFIX}`;
}

let cachedBaseUrl = null;

/**
 * Returns the fully-qualified API base URL, e.g. https://host.vercel.app/api/v1
 * Always ends with `/api/v1` and never has a trailing slash.
 */
export function getApiBaseUrl() {
  if (cachedBaseUrl) return cachedBaseUrl;
  cachedBaseUrl = normalizeBaseUrl(
    import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
  );
  return cachedBaseUrl;
}

/**
 * Safely retrieve the current access token, refreshing if necessary.
 */
export async function getAccessToken() {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) {
      return session.access_token;
    }
    const { data: refreshData } = await supabase.auth.refreshSession();
    return refreshData?.session?.access_token || null;
  } catch (err) {
    console.warn('[getAccessToken] Error retrieving auth token:', err);
    return null;
  }
}

/**
 * Returns an authorization header object if authenticated, or empty object if not.
 */
export async function getAuthHeaders(customHeaders = {}) {
  const token = await getAccessToken();
  const headers = { ...customHeaders };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

/**
 * Central authenticated API fetch utility.
 * - Automatically resolves endpoints against getApiBaseUrl()
 * - Automatically injects Authorization header with active session token
 * - Handles transparent token refresh and single retry on 401
 */
export async function apiFetch(endpoint, options = {}) {
  let url;
  if (/^https?:\/\//i.test(endpoint)) {
    url = endpoint;
  } else {
    const base = getApiBaseUrl();
    const cleanPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    url = `${base}${cleanPath}`;
  }

  const headers = new Headers(options.headers || {});

  let tokenAdded = false;
  if (!headers.has('Authorization')) {
    const token = await getAccessToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
      tokenAdded = true;
    }
  }

  let res = await fetch(url, {
    ...options,
    headers,
  });

  if (res.status === 401 && tokenAdded) {
    try {
      const { data: refreshData } = await supabase.auth.refreshSession();
      const newToken = refreshData?.session?.access_token;
      if (newToken) {
        headers.set('Authorization', `Bearer ${newToken}`);
        res = await fetch(url, {
          ...options,
          headers,
        });
      }
    } catch (refreshErr) {
      console.warn('[apiFetch] Refresh on 401 failed:', refreshErr);
    }
  }

  return res;
}

export { DEFAULT_API_BASE_URL };
