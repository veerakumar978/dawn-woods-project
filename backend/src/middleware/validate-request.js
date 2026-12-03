const { ApiError } = require('../utils/api-error');

function validateRequest(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(
        new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed.', details),
      );
    }

    req[source] = result.data;
    return next();
  };
}

module.exports = { validateRequest };
