const { env } = require('../config/env');
const logger = require('../config/logger');

/**
 * Asynchronously send registration confirmation email via Resend API
 * @param {Object} params
 * @param {string} params.email
 * @param {string} params.name
 * @param {string} params.registrationId
 * @returns {Promise<void>}
 */
async function sendRegistrationConfirmationEmail({ email, name, registrationId }) {
  if (!env.RESEND_API_KEY) {
    if (env.NODE_ENV !== 'test') {
      logger.warn('[Email Service] RESEND_API_KEY is not configured. Skipping confirmation email dispatch.');
    }
    return;
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${env.RESEND_API_KEY}`
      },
      body: JSON.stringify({
        from: env.FROM_EMAIL,
        to: [email],
        subject: 'GCET × Exxat Hackathon - Registration Confirmation',
        html: `
          <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; border-radius: 8px;">
            <h2 style="color: #7c3aed; margin-top: 0;">Registration Confirmed!</h2>
            <p>Dear <strong>${name}</strong>,</p>
            <p>Thank you for registering for the <strong>GCET × Exxat Hackathon 2027</strong>.</p>
            <p>Your official Registration ID is:</p>
            <div style="background-color: #f3f4f6; padding: 12px 18px; border-radius: 6px; font-family: monospace; font-size: 16px; font-weight: bold; color: #111827; display: inline-block; margin: 10px 0;">
              ${registrationId}
            </div>
            <p style="color: #4b5563; font-size: 14px; margin-top: 20px;">
              Please retain this ID for team formation and virtual prototype submissions.
            </p>
            <hr style="border: none; border-top: 1px solid #eaeaea; margin: 20px 0;" />
            <p style="font-size: 12px; color: #9ca3af;">GCET × Exxat Hackathon Organizing Committee</p>
          </div>
        `
      })
    });

    if (!response.ok) {
      const errorData = await response.text().catch(() => '');
      logger.error(`[Email Service] Resend API error (${response.status}): ${errorData}`);
    } else {
      logger.info(`[Email Service] Confirmation email sent successfully to ${email}`);
    }
  } catch (err) {
    logger.error(`[Email Service] Failed to send confirmation email: ${err.message}`);
  }
}

module.exports = {
  sendRegistrationConfirmationEmail
};
