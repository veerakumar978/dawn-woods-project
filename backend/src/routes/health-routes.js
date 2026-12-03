const express = require('express');
const { createHealthController } = require('../controllers/health-controller');
const { validateRequest } = require('../middleware/validate-request');
const { healthQuerySchema } = require('../validators/health-validator');

function createHealthRouter(getDatabaseStatus) {
  const router = express.Router();
  router.get(
    '/',
    validateRequest(healthQuerySchema, 'query'),
    createHealthController(getDatabaseStatus),
  );
  return router;
}

module.exports = { createHealthRouter };
