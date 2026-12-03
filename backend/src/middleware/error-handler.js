const { ApiError } = require('../utils/api-error');
const multer = require('multer');

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  if (error instanceof ApiError) {
    return res.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
    });
  }

  if (error instanceof multer.MulterError) {
    const tooLarge = error.code === 'LIMIT_FILE_SIZE';
    return res.status(tooLarge ? 413 : 400).json({
      error: {
        code: tooLarge ? 'FILE_TOO_LARGE' : 'INVALID_UPLOAD',
        message: tooLarge
          ? 'The image exceeds the maximum allowed size.'
          : 'The image upload must contain exactly one image file.',
      },
    });
  }

  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body contains invalid JSON.',
      },
    });
  }

  if (error && error.code === 'CORS_ORIGIN_DENIED') {
    return res.status(403).json({
      error: { code: 'CORS_ORIGIN_DENIED', message: 'Origin is not allowed by CORS.' },
    });
  }

  if (
    error &&
    ['MongoServerSelectionError', 'MongoNetworkError', 'MongoNotConnectedError'].includes(error.name)
  ) {
    return res.status(503).json({
      error: {
        code: 'DATABASE_RECONNECTING',
        message: 'Database connection is momentarily busy. Please try again in a second.',
      },
    });
  }

  const statusCode = Number.isInteger(error.status) ? error.status : 500;
  const message = statusCode >= 500
    ? 'An unexpected server error occurred.'
    : error.message;
  if (statusCode >= 500) {
    const errorType =
      typeof error.name === 'string' && /^[A-Za-z]+$/.test(error.name)
        ? error.name
        : 'RequestError';
    console.error(`Unhandled request error (${errorType}); details redacted.`);
  }

  return res.status(statusCode).json({
    error: {
      code: statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR',
      message,
    },
  });
}

module.exports = { errorHandler };
