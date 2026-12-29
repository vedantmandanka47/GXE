export function isNetworkError(error) {
  return error?.status === 0 || /failed to fetch|network(error| request failed)|load failed/i.test(error?.message);
}

// Read only the error fields. Supabase continues to own tokens and session handling.
export function hasExpiredLink({ search, hash }) {
  return [search, hash.slice(1)].some(part => {
    const params = new URLSearchParams(part);
    return params.get('error_code') === 'otp_expired' ||
      (params.has('error') && /expired/i.test(params.get('error_description')));
  });
}

export function isResetSessionError(error) {
  return error?.name === 'AuthSessionMissingError' ||
    ['otp_expired', 'session_expired', 'session_not_found'].includes(error?.code) ||
    /session (missing|expired)|link .*expired|jwt expired/i.test(error?.message);
}
