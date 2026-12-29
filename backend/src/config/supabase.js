const { createClient } = require('@supabase/supabase-js');
const { env } = require('./env');

const supabaseUrl = env.SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseServiceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY || 'placeholder-service-role-key';

if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
  if (env.NODE_ENV !== 'test') {
    console.warn(
      '[Supabase Admin] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing. Backend Supabase operations will fail until configured.'
    );
  }
}

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

module.exports = {
  supabaseAdmin
};
