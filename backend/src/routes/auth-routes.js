const express = require('express');
const { createAuthController } = require('../controllers/auth-controller');
const { createAuthenticate } = require('../middleware/authenticate');
const { validateRequest } = require('../middleware/validate-request');
const { createAuthService } = require('../services/auth-service');
const {
  loginSchema,
  refreshSchema,
  registrationSchema,
} = require('../validators/auth-validator');

function createAuthRouter({ config, vendorModel }) {
  const router = express.Router();
  const authService = createAuthService({ config, vendorModel });
  const controller = createAuthController(authService);
  const authenticate = createAuthenticate(authService);

  router.post('/register', validateRequest(registrationSchema), controller.register);
  router.post('/login', validateRequest(loginSchema), controller.login);
  router.post('/refresh', validateRequest(refreshSchema), controller.refresh);
  router.post('/logout', validateRequest(refreshSchema), controller.logout);
  router.get('/me', authenticate, controller.me);
  return router;
}

module.exports = { createAuthRouter };
