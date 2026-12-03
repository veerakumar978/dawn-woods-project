const express = require('express');
const { createProductController } = require('../controllers/product-controller');
const { createAuthenticate } = require('../middleware/authenticate');
const { validateRequest } = require('../middleware/validate-request');
const { createAuthService } = require('../services/auth-service');
const { createProductService } = require('../services/product-service');
const { createProductImageUpload } = require('../middleware/product-image-upload');
const {
  createProductSchema,
  productIdSchema,
  productQuerySchema,
  updateProductSchema,
} = require('../validators/product-validator');
const { ApiError } = require('../utils/api-error');

function validateProductId(req, _res, next) {
  const result = productIdSchema.safeParse(req.params.id);
  if (!result.success) {
    return next(new ApiError(400, 'INVALID_ID', 'Product ID must be a valid ID.'));
  }
  return next();
}

function validateProductQuery(req, _res, next) {
  const result = productQuerySchema.safeParse(req.query);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    return next(
      new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed.', details),
    );
  }
  req.validatedProductQuery = result.data;
  return next();
}

function createProductRouter({
  config,
  vendorModel,
  productModel,
  cleanupJobModel,
  imageService,
  transactionRunner,
}) {
  const router = express.Router();
  const authService = createAuthService({ config, vendorModel });
  const authenticate = createAuthenticate(authService);
  const productService = createProductService({
    productModel,
    cleanupJobModel,
    imageService,
    transactionRunner,
  });
  const controller = createProductController(productService);
  const uploadProductImage = createProductImageUpload({
    maxBytes: config.PRODUCT_IMAGE_MAX_BYTES,
  });
  const requireOwnedProduct = async (req, _res, next) => {
    try {
      req.product = await productService.get(req.vendor._id, req.params.id);
      return next();
    } catch (error) {
      return next(error);
    }
  };

  router.use(authenticate);
  router.post('/', validateRequest(createProductSchema), controller.create);
  router.get('/', validateProductQuery, controller.list);
  router.get('/:id', validateProductId, controller.get);
  router.patch('/:id', validateProductId, validateRequest(updateProductSchema), controller.update);
  router.post(
    '/:id/image',
    validateProductId,
    requireOwnedProduct,
    uploadProductImage,
    controller.uploadImage,
  );
  router.delete('/:id/image', validateProductId, controller.removeImage);
  router.delete('/:id', validateProductId, controller.remove);
  return router;
}

module.exports = { createProductRouter };
