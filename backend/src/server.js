const { env, validateEnv } = require('./config/env');

const validation = validateEnv();
if (env.NODE_ENV === 'production' && validation.missingRuntimeVariables.length > 0) {
  throw new Error(
    `Production startup failed. Missing required environment variables: ${validation.missingRuntimeVariables.join(', ')}`
  );
}

if (!validation.isValid) {
  validation.warnings.forEach((warning) => {
    console.warn(`[Startup Warning] ${warning}`);
  });
}

const app = require('./app');
const server = app.listen(env.PORT, () => {
  console.log(`Server listening on port ${env.PORT} in ${env.NODE_ENV} mode`);
});

// Graceful shutdown handling
function handleShutdown(signal) {
  console.log(`Received ${signal}. Gracefully shutting down...`);
  server.close(() => {
    console.log('HTTP server closed.');
    process.exit(0);
  });
}

process.on('SIGTERM', () => handleShutdown('SIGTERM'));
process.on('SIGINT', () => handleShutdown('SIGINT'));

module.exports = server;
