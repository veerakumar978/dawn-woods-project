const { ApiError } = require('../utils/api-error');

function notFound(req, res, next) {
  next(
    new ApiError(
      404,
      'NOT_FOUND',
      `Route ${req.method} ${req.originalUrl} was not found.`,
    ),
  );
}

module.exports = { notFound };
