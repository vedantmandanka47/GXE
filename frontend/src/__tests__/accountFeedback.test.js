import { describe, expect, it } from 'vitest';
import { hasExpiredLink, isNetworkError, isResetSessionError } from '../lib/accountFeedback';

describe('account error messages', () => {
  it.each([
    ['?error_code=otp_expired', ''],
    ['', '#error=access_denied&error_code=otp_expired'],
    ['', '#error=access_denied&error_description=Email+link+is+invalid+or+has+expired'],
  ])('recognizes expired reset callbacks in %s %s', (search, hash) => {
    expect(hasExpiredLink({ search, hash })).toBe(true);
  });

  it.each(['', '#type=recovery', '#error=access_denied', '#error_description=expired'])(
    'does not infer expiration from %s', hash => {
      expect(hasExpiredLink({ search: '', hash })).toBe(false);
    }
  );

  it.each([{ code: 'session_expired' }, { code: 'session_not_found' },
    { name: 'AuthSessionMissingError' }, { message: 'JWT expired' }])(
    'identifies an unavailable reset session %o', error => {
      expect(isResetSessionError(error)).toBe(true);
      expect(isNetworkError(error)).toBe(false);
    }
  );

  it.each([{ status: 0 }, new TypeError('Failed to fetch'), new Error('Network request failed')])(
    'keeps connection problems separate from expired links %o', error => {
      expect(isNetworkError(error)).toBe(true);
      expect(isResetSessionError(error)).toBe(false);
    }
  );

  it('keeps credential errors separate from connectivity and expiration', () => {
    const rejection = { status: 400, code: 'invalid_credentials', message: 'Invalid login credentials' };
    expect(isNetworkError(rejection)).toBe(false);
    expect(isResetSessionError(rejection)).toBe(false);
  });
});
