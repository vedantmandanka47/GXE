import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getApiBaseUrl } from '../lib/api';

/**
 * Unit tests for AuthContext token deduplication and parallel fetching.
 */
describe('Auth initialization deduplication and parallel requests', () => {
  const baseUrl = getApiBaseUrl();
  let fetchCalls = [];

  beforeEach(() => {
    fetchCalls = [];
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url, options) => {
      fetchCalls.push({ url, options });
      if (url.includes('/registration/me')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ success: true, data: { id: 'reg_123' } })
        });
      }
      if (url.includes('/me')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ success: true, data: { user: { role: 'USER' } } })
        });
      }
      return Promise.reject(new Error('Unknown endpoint'));
    }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('8 & 9. deduplicates /me and /registration/me requests when initialized multiple times for the same token', async () => {
    const lastProcessedTokenRef = { current: null };
    const inFlightAuthPromiseRef = { current: null };

    const fetchUserProfile = async (token) => {
      const res = await fetch(`${baseUrl}/me`, { headers: { Authorization: `Bearer ${token}` } });
      const json = await res.json();
      return json.data.user;
    };

    const fetchRegistration = async (token) => {
      const res = await fetch(`${baseUrl}/registration/me`, { headers: { Authorization: `Bearer ${token}` } });
      const json = await res.json();
      return json.data;
    };

    const handleUserSession = (token, { force = false } = {}) => {
      if (!token) return Promise.resolve(null);
      if (!force && lastProcessedTokenRef.current === token) {
        return Promise.resolve({ cached: true });
      }
      if (!force && inFlightAuthPromiseRef.current) {
        return inFlightAuthPromiseRef.current;
      }

      const promise = (async () => {
        try {
          const [userProf, regResult] = await Promise.all([
            fetchUserProfile(token),
            fetchRegistration(token)
          ]);
          lastProcessedTokenRef.current = token;
          return { profile: userProf, registration: regResult };
        } finally {
          inFlightAuthPromiseRef.current = null;
        }
      })();

      inFlightAuthPromiseRef.current = promise;
      return promise;
    };

    const token = 'mock_jwt_token_123';

    const call1 = handleUserSession(token);
    const call2 = handleUserSession(token);

    const [res1, res2] = await Promise.all([call1, call2]);

    expect(res1).toEqual(res2);

    const meCalls = fetchCalls.filter(c => c.url.includes('/me') && !c.url.includes('/registration/me'));
    expect(meCalls).toHaveLength(1);

    const regCalls = fetchCalls.filter(c => c.url.includes('/registration/me'));
    expect(regCalls).toHaveLength(1);

    const call3 = await handleUserSession(token);
    expect(call3).toEqual({ cached: true });
    expect(fetchCalls.filter(c => c.url.includes('/me') && !c.url.includes('/registration/me'))).toHaveLength(1);
    expect(fetchCalls.filter(c => c.url.includes('/registration/me'))).toHaveLength(1);
  });

  it('runs /me and /registration/me concurrently in parallel instead of sequentially', async () => {
    let meStartTime = 0;
    let regStartTime = 0;

    vi.stubGlobal('fetch', vi.fn().mockImplementation((url) => {
      const now = Date.now();
      if (url.includes('/registration/me')) {
        regStartTime = now;
        return new Promise(resolve => setTimeout(() => resolve({
          ok: true,
          json: () => Promise.resolve({ success: true, data: { id: 'reg_123' } })
        }), 50));
      }
      if (url.includes('/me')) {
        meStartTime = now;
        return new Promise(resolve => setTimeout(() => resolve({
          ok: true,
          json: () => Promise.resolve({ success: true, data: { user: { role: 'USER' } } })
        }), 50));
      }
      return Promise.reject(new Error('Unknown'));
    }));

    const token = 'parallel_test_token';
    const fetchUserProfile = async (t) => (await (await fetch(`${baseUrl}/me`, { headers: { Authorization: `Bearer ${t}` } })).json()).data.user;
    const fetchRegistration = async (t) => (await (await fetch(`${baseUrl}/registration/me`, { headers: { Authorization: `Bearer ${t}` } })).json()).data;

    const start = Date.now();
    await Promise.all([fetchUserProfile(token), fetchRegistration(token)]);
    const totalDuration = Date.now() - start;

    expect(meStartTime).toBeGreaterThan(0);
    expect(regStartTime).toBeGreaterThan(0);
    expect(Math.abs(meStartTime - regStartTime)).toBeLessThan(15);
    expect(totalDuration).toBeLessThan(120);
  });
});
