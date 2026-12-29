const { env, validateEnv } = require('../src/config/env');

const validation = validateEnv();
if (env.NODE_ENV === 'production' && validation.missingRuntimeVariables.length > 0) {
  throw new Error(
    `Production startup failed. Missing required environment variables: ${validation.missingRuntimeVariables.join(', ')}`
  );
}

const app = require('../src/app');

module.exports = app;
