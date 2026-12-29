const path = require('path');
const dotenv = require('dotenv');

// Load environment variables from .env file at backend root if present
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

// Local/test databases must not be overridden by a pulled Vercel environment.
const managedUrl = process.env.NODE_ENV === 'production' && process.env.POSTGRES_PRISMA_URL;
if (managedUrl && process.env.SUPABASE_PROJECT_REF &&
    new URL(process.env.SUPABASE_URL).hostname !== `${process.env.SUPABASE_PROJECT_REF}.supabase.co`) {
  throw new Error('Supabase Auth and the database integration must use the same project.');
}

const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT, 10) || 5000,
  DATABASE_URL: managedUrl || process.env.DATABASE_URL || '',
  DIRECT_URL: process.env.DIRECT_URL || '',
  JWT_SECRET: process.env.JWT_SECRET || '',
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || '',
  SUPABASE_URL: process.env.SUPABASE_URL || '',
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  RESEND_API_KEY: process.env.RESEND_API_KEY || '',
  FROM_EMAIL: process.env.FROM_EMAIL || 'onboarding@resend.dev',
  ALLOWED_EMAIL_DOMAINS: (process.env.ALLOWED_EMAIL_DOMAINS || '')
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean),
  SUPER_ADMIN_EMAILS: (process.env.SUPER_ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
};

const requiredRuntimeVariables = [
  'DATABASE_URL',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY'
];

// Safe validation utility that provides non-fatal warnings during development
function validateEnv() {
  const warnings = [];
  if (!env.DATABASE_URL) {
    warnings.push('DATABASE_URL is not configured.');
  }
  if (!env.DIRECT_URL) {
    warnings.push('DIRECT_URL is not configured. Prisma migrations will fail without a direct (non-pooled) connection.');
  }
  if (!env.SUPABASE_URL) {
    warnings.push('SUPABASE_URL is not configured.');
  }
  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    warnings.push('SUPABASE_SERVICE_ROLE_KEY is not configured.');
  }
  return {
    isValid: warnings.length === 0,
    warnings,
    missingRuntimeVariables: requiredRuntimeVariables.filter((name) => !env[name])
  };
}

module.exports = {
  env,
  validateEnv
};
