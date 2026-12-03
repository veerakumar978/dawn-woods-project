function createProductController(productService) {
  return {
    async create(req, res, next) {
      try {
        const product = await productService.create(req.vendor._id, req.body);
        return res.status(201).json({ data: { product: publicProduct(product) } });
      } catch (error) {
        return next(error);
      }
    },

    async list(req, res, next) {
      try {
        const result = await productService.list(
          req.vendor._id,
          req.validatedProductQuery,
        );
        return res.status(200).json({
          data: { ...result, products: result.products.map(publicProduct) },
        });
      } catch (error) {
        return next(error);
      }
    },

    async get(req, res, next) {
      try {
        const product = await productService.get(req.vendor._id, req.params.id);
        return res.status(200).json({ data: { product: publicProduct(product) } });
      } catch (error) {
        return next(error);
      }
    },

    async update(req, res, next) {
      try {
        const product = await productService.update(
          req.vendor._id,
          req.params.id,
          req.body,
        );
        return res.status(200).json({ data: { product: publicProduct(product) } });
      } catch (error) {
        return next(error);
      }
    },

    async uploadImage(req, res, next) {
      try {
        const product = await productService.uploadImage(
          req.vendor._id,
          req.params.id,
          req.file.buffer,
        );
        return res.status(200).json({ data: { product: publicProduct(product) } });
      } catch (error) {
        return next(error);
      }
    },

    async removeImage(req, res, next) {
      try {
        const product = await productService.removeImage(
          req.vendor._id,
          req.params.id,
        );
        return res.status(200).json({ data: { product: publicProduct(product) } });
      } catch (error) {
        return next(error);
      }
    },

    async remove(req, res, next) {
      try {
        await productService.remove(req.vendor._id, req.params.id);
        return res.status(204).end();
      } catch (error) {
        return next(error);
      }
    },
  };
}

function publicProduct(product) {
  if (product && typeof product.toJSON === 'function') return product.toJSON();
  if (!product || typeof product !== 'object') return product;
  const { imagePublicId, ...safeProduct } = product;
  return safeProduct;
}

module.exports = { createProductController };
