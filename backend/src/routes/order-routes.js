const express = require('express');
const { createOrderController } = require('../controllers/order-controller');
const { createAuthenticate } = require('../middleware/authenticate');
const { validateRequest } = require('../middleware/validate-request');
const { createAuthService } = require('../services/auth-service');
const { createOrderService } = require('../services/order-service');
const {
  orderIdSchema,
  orderQuerySchema,
  orderStatusUpdateSchema,
} = require('../validators/order-validator');
const { ApiError } = require('../utils/api-error');

function validateOrderId(req, _res, next) {
  const result = orderIdSchema.safeParse(req.params.id);
  if (!result.success) {
    return next(new ApiError(400, 'INVALID_ID', 'Order ID must be a valid ID.'));
  }
  return next();
}

function validateOrderQuery(req, _res, next) {
  const result = orderQuerySchema.safeParse(req.query);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    return next(
      new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed.', details),
    );
  }
  req.validatedOrderQuery = result.data;
  return next();
}

function createOrderRouter({
  config,
  vendorModel,
  orderModel,
  productModel,
  transactionRunner,
}) {
  const router = express.Router();
  const authService = createAuthService({ config, vendorModel });
  const authenticate = createAuthenticate(authService);
  const orderService = createOrderService({
    orderModel,
    productModel,
    transactionRunner,
  });
  const controller = createOrderController(orderService);

  router.use(authenticate);
  router.get('/summary', controller.summary);
  router.get('/', validateOrderQuery, controller.list);
  router.get('/:id', validateOrderId, controller.get);
  router.patch(
    '/:id/status',
    validateOrderId,
    validateRequest(orderStatusUpdateSchema),
    controller.updateStatus,
  );
  return router;
}

module.exports = { createOrderRouter, validateOrderId, validateOrderQuery };
