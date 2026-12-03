const { ApiError } = require('../utils/api-error');

function createAuthenticate(authService) {
  return async (req, _res, next) => {
    const authorization = req.get('authorization') || '';
    const match = /^Bearer ([^\s]+)$/i.exec(authorization);
    if (!match) {
      return next(new ApiError(401, 'UNAUTHORIZED', 'A bearer access token is required.'));
    }

    try {
      req.vendor = await authService.authenticate(match[1]);
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = { createAuthenticate };
