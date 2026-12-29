import { describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { requestRegistrationCode, EMAIL_CODE_LENGTH, emailCodeDigits } from '../lib/registrationCode';

const email = 'demo@example.test';
const options = { email, password: 'ExampleOnly7', metadata: { full_name: 'Demo' } };

describe('registration email delivery', () => {
  it('sends the public key on signup, resend and eight-digit verification', async () => {
    const calls = [];
    const { auth } = createClient('https://mock.example.test', 'test-public-key', {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: {
        fetch: async (url, init) => {
          calls.push([new URL(url).pathname, new Headers(init.headers).get('apikey'), JSON.parse(init.body).token]);
          return Response.json({});
        }
      }
    });
    await requestRegistrationCode(auth, options);
    await requestRegistrationCode(auth, { ...options, resend: true });
    const token = emailCodeDigits('01234567');
    expect(token).toHaveLength(EMAIL_CODE_LENGTH);
    await auth.verifyOtp({ type: 'email', email, token });
    expect(calls).toEqual([
      ['/auth/v1/signup', 'test-public-key', undefined],
      ['/auth/v1/resend', 'test-public-key', undefined],
      ['/auth/v1/verify', 'test-public-key', '01234567']
    ]);
  });

  it('signs up once and resends through the signup verification endpoint', async () => {
    const auth = {
      signUp: vi.fn().mockResolvedValue({ data: { session: null } }),
      resend: vi.fn().mockResolvedValue({ error: null })
    };
    expect((await requestRegistrationCode(auth, options)).verified).toBe(false);
    await requestRegistrationCode(auth, { ...options, resend: true });
    expect(auth.signUp).toHaveBeenCalledTimes(1);
    expect(auth.resend).toHaveBeenCalledWith({ type: 'signup', email });
  });

  it('keeps provider validation failures instead of trying to sign in', async () => {
    const error = { status: 400, code: 'email_address_invalid' };
    expect(await requestRegistrationCode({ signUp: async () => ({ error }) }, options)).toEqual({ error });
  });

  it('resends for an existing unverified account', async () => {
    const auth = {
      signUp: async () => ({ error: { code: 'user_already_exists' } }),
      signInWithPassword: async () => ({ error: { code: 'email_not_confirmed' } }),
      resend: vi.fn().mockResolvedValue({ error: null })
    };
    await requestRegistrationCode(auth, options);
    expect(auth.resend).toHaveBeenCalledWith({ type: 'signup', email });
  });

  it('recognizes a confirmed session without promising an email', async () => {
    const session = { user: { email, email_confirmed_at: '2027-01-01' } };
    const auth = { signUp: async () => ({ data: { session } }) };
    expect((await requestRegistrationCode(auth, options)).verified).toBe(true);
  });
});
