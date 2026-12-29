// Match the project's Supabase Auth email OTP setting.
export const EMAIL_CODE_LENGTH = 8;

export function emailCodeDigits(input) {
  return input.replace(/\D/g, '').slice(0, EMAIL_CODE_LENGTH);
}

export async function requestRegistrationCode(auth, { email, password, metadata, resend }) {
  const sendAgain = () => auth.resend({ type: 'signup', email });
  if (resend || !password) return sendAgain();

  const { data, error } = await auth.signUp({ email, password, options: { data: metadata } });
  if (!error) {
    // When confirmations are disabled, Supabase returns a session instead of sending a code.
    const user = data?.session?.user;
    return { verified: Boolean(user?.email_confirmed_at && user.email?.toLowerCase() === email) };
  }

  // Only attempt account recovery for a duplicate signup, never for delivery or validation errors.
  if (!['user_already_exists', 'email_exists'].includes(error.code) &&
      !/already (registered|exists)/i.test(error.message || '')) return { error };

  const login = await auth.signInWithPassword({ email, password });
  if (!login.error && login.data?.session) return { verified: true };
  if (login.error?.code === 'email_not_confirmed' || /email not confirmed/i.test(login.error?.message || '')) {
    return sendAgain();
  }
  return { error: { message: 'We couldn’t verify these details. Check your email and password in step 1 and try again.' } };
}
