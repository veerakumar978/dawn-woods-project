const express = require('express');
const { z } = require('zod');
const { ApiError } = require('../../utils/api-error');
const { validateRequest } = require('../../middleware/validate-request');
const { createRequireUser, requireRole } = require('../../middleware/require-role');
const { createUnifiedAuthService } = require('../../services/unified-auth-service');
const { createProductImageUpload } = require('../../middleware/product-image-upload');
const { runMongoTransaction, inSession } = require('../../utils/mongo-transaction');

const VENDOR_TRANSITIONS = Object.freeze({
  order_placed: ['vendor_accepted', 'rejected'],
  vendor_accepted: ['preparing', 'cancelled'],
  preparing: ['ready_for_pickup'],
});

const vendorProductCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(100),
  categoryName: z.string().trim().max(100).optional(),
  description: z.string().trim().min(1).max(5000),
  price: z.number().finite().min(0),
  discountPrice: z.number().finite().min(0).nullable().optional(),
  stockQuantity: z.number().int().min(0),
  lowStockThreshold: z.number().int().min(0).default(3),
  isAvailable: z.boolean().default(true),
  material: z.string().trim().max(160).optional(),
  finish: z.string().trim().max(120).optional(),
  dimensions: z.string().trim().max(200).optional(),
  weightKg: z.number().min(0).optional(),
  customizable: z.boolean().optional(),
  imageUrl: z.string().trim().max(2048).optional(),
});

const vendorProductUpdateSchema = vendorProductCreateSchema.partial().refine(
  (obj) => Object.keys(obj).length > 0,
  { message: 'At least one product field must be provided.' },
);

const vendorOrderStatusSchema = z.object({
  status: z.enum(['vendor_accepted', 'preparing', 'ready_for_pickup', 'rejected', 'cancelled']),
  expectedVersion: z.number().int().min(0),
  reason: z.string().trim().max(500).optional(),
  expectedCompletionDate: z.string().datetime().optional(),
});

const quoteReplySchema = z.object({
  status: z.enum(['quoted', 'accepted', 'rejected']),
  quotedPricePaise: z.number().int().min(100).optional(),
  vendorNotes: z.string().trim().max(1000).optional(),
});

function createVendorRouter({
  config,
  userModel,
  productModel,
  orderModel,
  customQuoteModel,
  notificationModel,
  imageService,
  transactionRunner = runMongoTransaction,
}) {
  const router = express.Router();
  const authService = createUnifiedAuthService({ config, userModel });
  router.use(createRequireUser(authService), requireRole('vendor'));

  const uploadProductImage = createProductImageUpload({
    maxBytes: config.PRODUCT_IMAGE_MAX_BYTES,
  });

  // Dashboard metrics + earnings summary
  router.get('/dashboard', async (req, res, next) => {
    try {
      const vendorId = req.user._id;
      const [orders, products] = await Promise.all([
        orderModel.find({ vendorId }).sort({ createdAt: -1 }),
        productModel.find({ vendorId }),
      ]);

      const counts = {
        total: orders.length,
        order_placed: 0,
        vendor_accepted: 0,
        preparing: 0,
        ready_for_pickup: 0,
        received_by_admin: 0,
        out_for_delivery: 0,
        delivered: 0,
        rejected: 0,
        cancelled: 0,
      };
      let grossSalesPaise = 0;
      let netEarningsPaise = 0;
      let pendingSettlementPaise = 0;

      for (const o of orders) {
        if (counts[o.status] !== undefined) counts[o.status] += 1;
        if (!['rejected', 'cancelled'].includes(o.status)) {
          grossSalesPaise += o.totalPaise || 0;
          netEarningsPaise += o.vendorPayoutPaise || 0;
          if (o.status !== 'delivered') {
            pendingSettlementPaise += o.vendorPayoutPaise || 0;
          }
        }
      }

      return res.status(200).json({
        data: {
          vendor: req.user.toJSON(),
          orderCounts: counts,
          productCount: products.length,
          lowStockCount: products.filter((p) => p.stockQuantity <= p.lowStockThreshold).length,
          financials: {
            grossSalesPaise,
            netEarningsPaise,
            pendingSettlementPaise,
            commissionRate: req.user.vendorProfile?.commissionRate ?? 15,
          },
          recentOrders: orders.slice(0, 5),
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  // Products (new products require Admin QC approval per strict PDF flow)
  router.get('/products', async (req, res, next) => {
    try {
      const products = await productModel.find({ vendorId: req.user._id }).sort({ createdAt: -1 });
      return res.status(200).json({ data: { products } });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/products', validateRequest(vendorProductCreateSchema), async (req, res, next) => {
    try {
      if (req.body.discountPrice != null && req.body.discountPrice >= req.body.price) {
        return next(new ApiError(400, 'VALIDATION_ERROR', 'Discount price must be less than price.'));
      }
      const product = await productModel.create({
        ...req.body,
        vendorId: req.user._id,
        vendorName: req.user.vendorProfile?.businessName || req.user.name,
        categoryName: req.body.categoryName || req.body.category,
        approvalStatus: 'pending_review',
      });
      return res.status(201).json({ data: { product } });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/products/:id', validateRequest(vendorProductUpdateSchema), async (req, res, next) => {
    try {
      const existing = await productModel.findOne({ _id: req.params.id, vendorId: req.user._id });
      if (!existing) return next(new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found.'));
      const product = await productModel.findOneAndUpdate(
        { _id: req.params.id, vendorId: req.user._id },
        { $set: req.body },
        { new: true, runValidators: true },
      );
      return res.status(200).json({ data: { product } });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/products/:id/image', uploadProductImage, async (req, res, next) => {
    try {
      const existing = await productModel.findOne({ _id: req.params.id, vendorId: req.user._id });
      if (!existing) return next(new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found.'));
      const uploaded = await imageService.uploadImage(req.file.buffer);
      existing.imageUrl = uploaded.secureUrl;
      existing.imagePublicId = uploaded.publicId;
      await existing.save();
      return res.status(200).json({ data: { product: existing } });
    } catch (error) {
      return next(error);
    }
  });

  router.delete('/products/:id', async (req, res, next) => {
    try {
      const deleted = await productModel.findOneAndDelete({ _id: req.params.id, vendorId: req.user._id });
      if (!deleted) return next(new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found.'));
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  });

  // Vendor Orders & status progression
  router.get('/orders', async (req, res, next) => {
    try {
      const filter = { vendorId: req.user._id };
      if (req.query.status) filter.status = req.query.status;
      const orders = await orderModel.find(filter).sort({ createdAt: -1 });
      return res.status(200).json({ data: { orders } });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/orders/:id', async (req, res, next) => {
    try {
      const order = await orderModel.findOne({ _id: req.params.id, vendorId: req.user._id });
      if (!order) return next(new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found.'));
      return res.status(200).json({ data: { order } });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/orders/:id/status', validateRequest(vendorOrderStatusSchema), async (req, res, next) => {
    try {
      const updated = await transactionRunner(async (session) => {
        const existing = await inSession(
          orderModel.findOne({ _id: req.params.id, vendorId: req.user._id }),
          session,
        );
        if (!existing) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found.');
        if (existing.version !== req.body.expectedVersion) {
          throw new ApiError(409, 'VERSION_CONFLICT', 'Order changed. Refresh and retry.');
        }
        const allowed = VENDOR_TRANSITIONS[existing.status] || [];
        if (!allowed.includes(req.body.status)) {
          throw new ApiError(
            409,
            'INVALID_STATUS_TRANSITION',
            `Cannot move from ${existing.status} to ${req.body.status}.`,
          );
        }

        if (req.body.status === 'rejected' || req.body.status === 'cancelled') {
          for (const item of existing.items) {
            if (item.inventoryState === 'reserved') {
              await productModel.findByIdAndUpdate(
                item.productId,
                { $inc: { stockQuantity: item.quantity } },
                session ? { session } : undefined,
              );
              item.inventoryState = 'restocked';
            }
          }
        }

        const prevStatus = existing.status;
        existing.status = req.body.status;
        existing.version += 1;
        if (req.body.expectedCompletionDate) {
          existing.expectedCompletionDate = new Date(req.body.expectedCompletionDate);
        }
        existing.statusHistory.push({
          fromStatus: prevStatus,
          toStatus: req.body.status,
          actorType: 'vendor',
          actorId: req.user._id,
          actorName: req.user.vendorProfile?.businessName || req.user.name,
          note: req.body.reason || `Updated by vendor to ${req.body.status}`,
        });
        await existing.save(session ? { session } : undefined);

        await notificationModel.create([{
          userId: existing.customerId,
          role: 'customer',
          title: `Order ${existing.orderNumber} Updated`,
          body: `Your order status is now ${req.body.status.replace(/_/g, ' ')}.`,
          type: 'order',
          referenceId: String(existing._id),
        }], session ? { session } : undefined);

        return existing;
      });
      return res.status(200).json({ data: { order: updated } });
    } catch (error) {
      return next(error);
    }
  });

  // Custom quote requests visible to vendors
  router.get('/custom-quotes', async (req, res, next) => {
    try {
      const quotes = await customQuoteModel.find({
        $or: [{ vendorId: req.user._id }, { vendorId: null }],
      }).sort({ createdAt: -1 });
      return res.status(200).json({ data: { quotes } });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/custom-quotes/:id', validateRequest(quoteReplySchema), async (req, res, next) => {
    try {
      const quote = await customQuoteModel.findById(req.params.id);
      if (!quote) return next(new ApiError(404, 'QUOTE_NOT_FOUND', 'Custom quote request not found.'));
      if (quote.vendorId && String(quote.vendorId) !== String(req.user._id)) {
        return next(new ApiError(403, 'FORBIDDEN', 'This quote belongs to another vendor.'));
      }
      quote.vendorId = req.user._id;
      quote.vendorName = req.user.vendorProfile?.businessName || req.user.name;
      quote.status = req.body.status;
      if (req.body.quotedPricePaise !== undefined) quote.quotedPricePaise = req.body.quotedPricePaise;
      if (req.body.vendorNotes !== undefined) quote.vendorNotes = req.body.vendorNotes;
      await quote.save();
      return res.status(200).json({ data: { quote } });
    } catch (error) {
      return next(error);
    }
  });

  // Earnings & settlements calculated live
  router.get('/earnings', async (req, res, next) => {
    try {
      const orders = await orderModel.find({
        vendorId: req.user._id,
        status: { $nin: ['rejected', 'cancelled'] },
      }).sort({ createdAt: -1 });

      const transactions = orders.map((o) => ({
        orderId: o._id,
        orderNumber: o.orderNumber,
        date: o.createdAt,
        grossPaise: o.totalPaise,
        commissionPaise: o.platformCommissionPaise,
        netPaise: o.vendorPayoutPaise,
        settlementStatus: o.status === 'delivered' ? 'settled' : 'pending',
        orderStatus: o.status,
      }));

      const totalSalesPaise = transactions.reduce((s, t) => s + t.grossPaise, 0);
      const totalCommissionPaise = transactions.reduce((s, t) => s + t.commissionPaise, 0);
      const totalEarningsPaise = transactions.reduce((s, t) => s + t.netPaise, 0);
      const paidPaise = transactions
        .filter((t) => t.settlementStatus === 'settled')
        .reduce((s, t) => s + t.netPaise, 0);

      return res.status(200).json({
        data: {
          summary: {
            totalSalesPaise,
            totalCommissionPaise,
            totalEarningsPaise,
            paidPaise,
            pendingPaise: totalEarningsPaise - paidPaise,
          },
          transactions,
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/notifications', async (req, res, next) => {
    try {
      const notifications = await notificationModel.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50);
      return res.status(200).json({ data: { notifications } });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = { createVendorRouter };
