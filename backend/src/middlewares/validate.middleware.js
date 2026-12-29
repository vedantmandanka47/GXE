const { ZodError } = require('zod');

/**
 * Express middleware to validate request body against a Zod schema
 * @param {import('zod').ZodSchema} schema 
 */
function validate(schema) {
  return (req, res, next) => {
    try {
      const parsed = schema.parse(req.body);
      req.body = parsed;
      next();
    } catch (err) {
      if (err instanceof ZodError || err.name === 'ZodError') {
        const errors = (err.issues || err.errors || []).map((issue) => ({
          field: issue.path.join('.') || 'body',
          message: issue.message
        }));

        console.warn(`[Validation] Request validation failed for ${req.method} ${req.originalUrl || req.url}:`, {
          fields: errors.map((e) => e.field),
          errors: errors.map((e) => ({ field: e.field, message: e.message }))
        });

        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors
        });
      }
      next(err);
    }
  };
}

module.exports = {
  validate
};
