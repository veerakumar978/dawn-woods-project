const { ApiError } = require('../utils/api-error');

function createRequireUser(unifiedAuthService) {
  return async (req, _res, next) => {
    const authorization = req.get('authorization') || '';
    const match = /^Bearer ([^\s]+)$/i.exec(authorization);
    if (!match) {
      return next(new ApiError(401, 'UNAUTHORIZED', 'A bearer access token is required.'));
    }
    try {
      req.user = await unifiedAuthService.authenticate(match[1]);
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return next(
        new ApiError(
          403,
          'FORBIDDEN',
          `Access restricted to: ${allowedRoles.join(', ')}.`,
        ),
      );
    }
    return next();
  };
}

module.exports = { createRequireUser, requireRole };
