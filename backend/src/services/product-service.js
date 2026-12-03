const { ApiError } = require('../utils/api-error');
const { inSession, runMongoTransaction } = require('../utils/mongo-transaction');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function createProductService({
  productModel,
  cleanupJobModel,
  imageService,
  transactionRunner = runMongoTransaction,
}) {
  async function enqueueCleanup(publicId, session) {
    if (!publicId) return;
    await cleanupJobModel.create(
      [{ publicId, attempts: 0, nextAttemptAt: new Date() }],
      session ? { session } : undefined,
    );
  }

  async function cleanupUncommittedUpload(publicId) {
    try {
      await imageService.deleteImage(publicId);
      return;
    } catch {
      try {
        await enqueueCleanup(publicId);
      } catch {
        console.error('Uploaded image compensation failed; cleanup details redacted.');
      }
    }
  }

  async function create(vendorId, input) {
    const { discountPrice } = input;
    if (discountPrice != null && discountPrice >= input.price) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'Discount price must be less than the regular price.',
      );
    }
    return productModel.create({ ...input, vendorId });
  }

  async function list(vendorId, query) {
    const filter = { vendorId };
    if (query.category) filter.category = query.category;
    if (query.search) {
      const search = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [
        { title: search },
        { description: search },
        { material: search },
      ];
    }
    if (query.availability === 'inStock') {
      filter.isAvailable = true;
      filter.$expr = { $gt: ['$stockQuantity', '$lowStockThreshold'] };
    } else if (query.availability === 'lowStock') {
      filter.isAvailable = true;
      filter.stockQuantity = { $gt: 0 };
      filter.$expr = { $lte: ['$stockQuantity', '$lowStockThreshold'] };
    } else if (query.availability === 'outOfStock') {
      filter.stockQuantity = { $lte: 0 };
    } else if (query.availability === 'discontinued') {
      filter.isAvailable = false;
    }

    const skip = (query.page - 1) * query.limit;
    const [products, total] = await Promise.all([
      productModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit),
      productModel.countDocuments(filter),
    ]);

    return {
      products,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async function get(vendorId, productId) {
    const product = await productModel.findOne({ _id: productId, vendorId });
    if (!product) throw notFound();
    return product;
  }

  async function update(vendorId, productId, input) {
    const existing = await productModel.findOne({ _id: productId, vendorId });
    if (!existing) throw notFound();
    const price = input.price ?? existing.price;
    const discountPrice = Object.hasOwn(input, 'discountPrice')
      ? input.discountPrice
      : existing.discountPrice;
    if (discountPrice != null && discountPrice >= price) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'Discount price must be less than the regular price.',
      );
    }

    const product = await productModel.findOneAndUpdate(
      { _id: productId, vendorId },
      { $set: input },
      { new: true, runValidators: true },
    );
    if (!product) throw notFound();
    return product;
  }

  async function uploadImage(vendorId, productId, buffer) {
    let uploaded;
    try {
      uploaded = await imageService.uploadImage(buffer);
      if (!uploaded?.secureUrl || !uploaded?.publicId) {
        throw new Error('Cloudinary returned incomplete image metadata.');
      }
    } catch {
      if (uploaded?.publicId) await cleanupUncommittedUpload(uploaded.publicId);
      throw new ApiError(
        502,
        'IMAGE_UPLOAD_FAILED',
        'The product image could not be uploaded.',
      );
    }

    try {
      return await transactionRunner(async (session) => {
        const filter = { _id: productId, vendorId };
        const existing = await inSession(productModel.findOne(filter), session);
        if (!existing) throw notFound();

        const updated = await productModel.findOneAndUpdate(
          filter,
          { $set: { imageUrl: uploaded.secureUrl, imagePublicId: uploaded.publicId } },
          {
            new: true,
            runValidators: true,
            ...(session ? { session } : {}),
          },
        );
        if (!updated) throw notFound();
        if (existing.imagePublicId && existing.imagePublicId !== uploaded.publicId) {
          await enqueueCleanup(existing.imagePublicId, session);
        }
        return updated;
      });
    } catch (error) {
      if (!(error instanceof ApiError)) {
        try {
          const persisted = await productModel.findOne({
            _id: productId,
            vendorId,
            imagePublicId: uploaded.publicId,
          });
          if (persisted) return persisted;
        } catch {
          console.error('Image save outcome is uncertain; uploaded asset retained.');
          throw new ApiError(
            503,
            'IMAGE_SAVE_UNCONFIRMED',
            'The image save could not be confirmed. Please refresh the product before retrying.',
          );
        }
      }

      await cleanupUncommittedUpload(uploaded.publicId);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        500,
        'IMAGE_SAVE_FAILED',
        'The uploaded image could not be saved.',
      );
    }
  }

  async function removeImage(vendorId, productId) {
    return transactionRunner(async (session) => {
      const filter = { _id: productId, vendorId };
      const existing = await inSession(productModel.findOne(filter), session);
      if (!existing) throw notFound();
      if (!existing.imageUrl && !existing.imagePublicId) return existing;

      const product = await productModel.findOneAndUpdate(
        filter,
        { $unset: { imageUrl: 1, imagePublicId: 1 } },
        {
          new: true,
          runValidators: true,
          ...(session ? { session } : {}),
        },
      );
      if (!product) throw notFound();
      await enqueueCleanup(existing.imagePublicId, session);
      return product;
    });
  }

  async function remove(vendorId, productId) {
    return transactionRunner(async (session) => {
      const product = await productModel.findOneAndDelete(
        { _id: productId, vendorId },
        session ? { session } : undefined,
      );
      if (!product) throw notFound();
      await enqueueCleanup(product.imagePublicId, session);
    });
  }

  return { create, get, list, remove, removeImage, update, uploadImage };
}

function notFound() {
  return new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product was not found.');
}

module.exports = { createProductService };
