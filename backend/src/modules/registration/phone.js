/**
 * Utility to normalize phone numbers to standard E.164 format
 * E.g., '9876543210' -> '+919876543210', '+919876543210' -> '+919876543210'
 */
function normalizePhone(phoneStr) {
  if (!phoneStr) return '';
  const digits = String(phoneStr).replace(/\D/g, '');
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (String(phoneStr).trim().startsWith('+')) {
    return `+${digits}`;
  }
  return digits ? `+${digits}` : '';
}

module.exports = { normalizePhone };
