/**
 * Minimal logger seam for the backend.
 *
 * Uses the same console-based approach already used across the codebase
 * (config/env.js, config/supabase.js, middlewares/auth.middleware.js,
 * services/storage.service.js) so no additional dependency is introduced.
 *
 * On serverless platforms such as Vercel, stdout and stderr are captured into
 * function logs, so these calls surface server-side diagnostics.
 */

function info(...args) {
  console.log(...args);
}

function warn(...args) {
  console.warn(...args);
}

function error(...args) {
  console.error(...args);
}

module.exports = {
  info,
  warn,
  error
};
