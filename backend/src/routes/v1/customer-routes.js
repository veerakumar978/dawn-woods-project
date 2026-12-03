const crypto = require('node:crypto');
const express = require('express');
const { z } = require('zod');
const { ApiError } = require('../../utils/api-error');
const { validateRequest } = require('../../middleware/validate-request');
const { createRequireUser, requireRole } = require('../../middleware/require-role');
const { createUnifiedAuthService } = require('../../services/unified-auth-service');
const { runMongoTransaction, inSession } = require('../../utils/mongo-transaction');

const addressSchema = z.object({
  label: z.string().trim().max(40).default('Home'),
  recipientName: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(8).max(32),
  addressLine: z.string().trim().min(1).max(200),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  postalCode: z.string().trim().min(3).max(16),
  landmark: z.string().trim().max(150).optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  isDefault: z.boolean().optional(),
});

const checkoutItemSchema = z.object({
  productId: z.string().regex(/^[a-f\d]{24}$/i),
  quantity: z.number().int().min(1).max(50),
  selectedColor: z.string().trim().max(60).optional(),
  customSpecs: z.object({
    woodMaterial: z.string().trim().max(120).optional(),
    dimensions: z.string().trim().max(120).optional(),
    polishFinish: z.string().trim().max(120).optional(),
    fabric: z.string().trim().max(120).optional(),
    designNotes: z.string().trim().max(1000).optional(),
    referenceImageUrl: z.string().trim().max(2048).optional(),
  }).optional(),
});

const checkoutSchema = z.object({
  items: z.array(checkoutItemSchema).min(1).max(50),
  deliveryAddress: addressSchema,
  paymentMethod: z.enum(['cod', 'upi', 'card', 'netbanking', 'partial']).default('cod'),
  partialAdvancePercent: z.number().min(10).max(90).optional(),
  couponCode: z.string().trim().max(40).optional(),
  deliverySlot: z.string().trim().max(120).optional(),
  deliveryNotes: z.string().trim().max(500).optional(),
});

const customQuoteRequestSchema = z.object({
  title: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(100),
  woodMaterial: z.string().trim().min(1).max(120),
  dimensions: z.string().trim().min(1).max(160),
  finish: z.string().trim().max(120).optional(),
  fabric: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(2000).optional(),
  referenceImageUrl: z.string().trim().max(2048).optional(),
  vendorId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
});

const reviewSchema = z.object({
  productId: z.string().regex(/^[a-f\d]{24}$/i),
  orderId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  rating: z.number().min(1).max(5),
  vendorRating: z.number().min(1).max(5).optional(),
  deliveryRating: z.number().min(1).max(5).optional(),
  comment: z.string().trim().max(2000).optional(),
});

const ticketSchema = z.object({
  orderId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  orderNumber: z.string().trim().max(40).optional(),
  category: z.string().trim().max(80).default('Order Support'),
  subject: z.string().trim().min(1).max(200),
  message: z.string().trim().min(1).max(3000),
});

function generateOrderNumber() {
  const num = Math.floor(10000 + Math.random() * 89999);
  return `DW-${num}`;
}

function generateDeliveryOtp() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function createCustomerRouter({
  config,
  userModel,
  productModel,
  orderModel,
  woodMaterialModel,
  couponModel,
  customQuoteModel,
  reviewModel,
  ticketModel,
  notificationModel,
  transactionRunner = runMongoTransaction,
}) {
  const router = express.Router();
  const authService = createUnifiedAuthService({ config, userModel });
  router.use(createRequireUser(authService), requireRole('customer'));

  // Saved addresses
  router.get('/addresses', (req, res) => {
    return res.status(200).json({ data: { addresses: req.user.customerProfile?.addresses || [] } });
  });

  router.post('/addresses', validateRequest(addressSchema), async (req, res, next) => {
    try {
      const addresses = req.user.customerProfile?.addresses || [];
      if (req.body.isDefault || addresses.length === 0) {
        addresses.forEach((a) => { a.isDefault = false; });
        req.body.isDefault = true;
      }
      addresses.push(req.body);
      req.user.customerProfile.addresses = addresses;
      await req.user.save();
      return res.status(201).json({ data: { addresses: req.user.customerProfile.addresses } });
    } catch (error) {
      return next(error);
    }
  });

  router.delete('/addresses/:addressId', async (req, res, next) => {
    try {
      const addresses = (req.user.customerProfile?.addresses || []).filter(
        (a) => String(a._id) !== req.params.addressId,
      );
      req.user.customerProfile.addresses = addresses;
      await req.user.save();
      return res.status(200).json({ data: { addresses } });
    } catch (error) {
      return next(error);
    }
  });

  // Multi-vendor checkout: creates 1 sub-order per vendor under shared checkoutId
  router.post('/checkout', validateRequest(checkoutSchema), async (req, res, next) => {
    try {
      const result = await transactionRunner(async (session) => {
        const { items, deliveryAddress, paymentMethod, partialAdvancePercent, couponCode, deliverySlot, deliveryNotes } = req.body;
        const woodMaterials = await inSession(woodMaterialModel.find({ isActive: true }), session);
        const woodMap = new Map(woodMaterials.map((w) => [w.name.toLowerCase(), w]));

        // Group items by vendorId from authoritative DB records
        const vendorGroups = new Map();
        let grandSubtotalPaise = 0;

        for (const reqItem of items) {
          const product = await inSession(productModel.findById(reqItem.productId), session);
          if (!product || product.approvalStatus !== 'approved' || !product.isAvailable) {
            throw new ApiError(400, 'PRODUCT_UNAVAILABLE', 'One or more products are unavailable.');
          }
          if (product.stockQuantity < reqItem.quantity) {
            throw new ApiError(
              409,
              'INSUFFICIENT_STOCK',
              `Only ${product.stockQuantity} unit(s) left for ${product.title}.`,
            );
          }

          // Reserve stock atomically
          const updatedProduct = await productModel.findOneAndUpdate(
            { _id: product._id, stockQuantity: { $gte: reqItem.quantity } },
            { $inc: { stockQuantity: -reqItem.quantity } },
            { new: true, ...(session ? { session } : {}) },
          );
          if (!updatedProduct) {
            throw new ApiError(409, 'INSUFFICIENT_STOCK', `Stock changed for ${product.title}.`);
          }

          const baseRupees = product.discountPrice != null ? product.discountPrice : product.price;
          let multiplier = 1.0;
          let customWood = reqItem.customSpecs?.woodMaterial;
          if (customWood) {
            const matchedWood = woodMap.get(customWood.toLowerCase());
            if (matchedWood) multiplier = matchedWood.multiplier;
          }
          const unitPricePaise = Math.round(baseRupees * multiplier * 100);
          const lineTotalPaise = unitPricePaise * reqItem.quantity;
          grandSubtotalPaise += lineTotalPaise;

          const vendorKey = String(product.vendorId);
          if (!vendorGroups.has(vendorKey)) {
            const vendor = await inSession(userModel.findById(product.vendorId), session);
            vendorGroups.set(vendorKey, {
              vendorId: product.vendorId,
              vendorName: vendor?.vendorProfile?.businessName || product.vendorName,
              commissionRate: vendor?.vendorProfile?.commissionRate ?? 15,
              lines: [],
              subtotalPaise: 0,
              hasCustom: false,
            });
          }
          const group = vendorGroups.get(vendorKey);
          if (reqItem.customSpecs && Object.keys(reqItem.customSpecs).length > 0) {
            group.hasCustom = true;
          }
          group.subtotalPaise += lineTotalPaise;
          group.lines.push({
            productId: product._id,
            productName: product.title,
            imageUrl: product.imageUrl,
            quantity: reqItem.quantity,
            unitPricePaise,
            lineTotalPaise,
            selectedColor: reqItem.selectedColor,
            dimensions: reqItem.customSpecs?.dimensions || product.dimensions,
            weightKg: product.weightKg || 25,
            isFragile: true,
            handlingNotes: product.finish ? `Finish: ${product.finish}. Handle with care.` : undefined,
            customSpecs: reqItem.customSpecs ? { ...reqItem.customSpecs, woodMultiplier: multiplier } : undefined,
            inventoryState: 'reserved',
          });
        }

        // Validate and apply coupon proportionally
        let totalDiscountPaise = 0;
        let appliedCode = null;
        if (couponCode) {
          const coupon = await inSession(
            couponModel.findOne({ code: couponCode.trim().toUpperCase(), isActive: true }),
            session,
          );
          if (coupon && coupon.expiresAt >= new Date() && coupon.usageCount < coupon.usageLimit && grandSubtotalPaise >= coupon.minOrderPaise) {
            totalDiscountPaise = coupon.discountType === 'percentage'
              ? Math.round((grandSubtotalPaise * coupon.discountValue) / 100)
              : coupon.discountValue * 100;
            totalDiscountPaise = Math.min(totalDiscountPaise, coupon.maxDiscountPaise, grandSubtotalPaise);
            appliedCode = coupon.code;
            await couponModel.findByIdAndUpdate(
              coupon._id,
              { $inc: { usageCount: 1 } },
              session ? { session } : undefined,
            );
          }
        }

        const checkoutId = `CHK-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
        const createdOrders = [];

        for (const group of vendorGroups.values()) {
          const shareRatio = grandSubtotalPaise > 0 ? group.subtotalPaise / grandSubtotalPaise : 0;
          const discountPaise = Math.round(totalDiscountPaise * shareRatio);
          const totalPaise = Math.max(0, group.subtotalPaise - discountPaise);

          let paidPaise = 0;
          let paymentStatus = 'pending';
          if (['upi', 'card', 'netbanking'].includes(paymentMethod)) {
            paidPaise = totalPaise;
            paymentStatus = 'paid';
          } else if (paymentMethod === 'partial') {
            const pct = partialAdvancePercent || 30;
            paidPaise = Math.round((totalPaise * pct) / 100);
            paymentStatus = 'partial';
          }
          const balanceDuePaise = totalPaise - paidPaise;
          const platformCommissionPaise = Math.round((totalPaise * group.commissionRate) / 100);
          const vendorPayoutPaise = totalPaise - platformCommissionPaise;

          const [order] = await orderModel.create([{
            vendorId: group.vendorId,
            vendorName: group.vendorName,
            customerId: req.user._id,
            orderNumber: generateOrderNumber(),
            checkoutId,
            orderType: group.hasCustom ? 'custom_studio' : 'standard',
            customerSnapshot: {
              name: req.user.name,
              phone: req.user.mobileNumber,
              email: req.user.email,
            },
            deliveryAddressSnapshot: {
              ...deliveryAddress,
              lat: deliveryAddress.lat ?? 13.6288,
              lng: deliveryAddress.lng ?? 79.4192,
            },
            items: group.lines,
            subtotalPaise: group.subtotalPaise,
            discountPaise,
            couponCode: appliedCode || undefined,
            deliveryFeePaise: 0,
            taxPaise: 0,
            totalPaise,
            paidPaise,
            balanceDuePaise,
            payment: {
              method: paymentMethod,
              status: paymentStatus,
              transactionId: paidPaise > 0 ? `SIM-${Date.now()}` : undefined,
            },
            commissionRate: group.commissionRate,
            platformCommissionPaise,
            vendorPayoutPaise,
            deliveryOtp: generateDeliveryOtp(),
            deliverySlot: deliverySlot || 'Standard White-Glove (3-5 Days)',
            deliveryNotes,
            status: 'order_placed',
            statusHistory: [{
              fromStatus: null,
              toStatus: 'order_placed',
              actorType: 'customer',
              actorId: req.user._id,
              actorName: req.user.name,
              note: `Order placed via ${paymentMethod.toUpperCase()}`,
            }],
          }], session ? { session } : undefined);

          createdOrders.push(order);

          await notificationModel.create([{
            userId: group.vendorId,
            role: 'vendor',
            title: `New Order ${order.orderNumber}`,
            body: `${req.user.name} ordered ${group.lines.length} item(s) worth ₹${Math.round(totalPaise / 100)}.`,
            type: 'order',
            referenceId: String(order._id),
          }], session ? { session } : undefined);
        }

        await notificationModel.create([{
          userId: req.user._id,
          role: 'customer',
          title: 'Order Confirmed',
          body: `Checkout ${checkoutId} created ${createdOrders.length} order(s).`,
          type: 'order',
          referenceId: checkoutId,
        }], session ? { session } : undefined);

        return { checkoutId, orders: createdOrders };
      });

      return res.status(201).json({ data: result });
    } catch (error) {
      return next(error);
    }
  });

  // Customer orders list & detail
  router.get('/orders', async (req, res, next) => {
    try {
      const orders = await orderModel.find({ customerId: req.user._id }).sort({ createdAt: -1 });
      return res.status(200).json({ data: { orders } });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/orders/:id', async (req, res, next) => {
    try {
      const order = await orderModel.findOne({ _id: req.params.id, customerId: req.user._id });
      if (!order) return next(new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found.'));
      return res.status(200).json({ data: { order } });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/orders/:id/cancel', async (req, res, next) => {
    try {
      const order = await transactionRunner(async (session) => {
        const existing = await inSession(
          orderModel.findOne({ _id: req.params.id, customerId: req.user._id }),
          session,
        );
        if (!existing) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found.');
        if (!['order_placed', 'vendor_accepted'].includes(existing.status)) {
          throw new ApiError(409, 'CANNOT_CANCEL', 'Order cannot be cancelled after preparation starts.');
        }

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
        const prev = existing.status;
        existing.status = 'cancelled';
        existing.version += 1;
        existing.statusHistory.push({
          fromStatus: prev,
          toStatus: 'cancelled',
          actorType: 'customer',
          actorId: req.user._id,
          actorName: req.user.name,
          note: req.body?.reason || 'Cancelled by customer',
        });
        await existing.save(session ? { session } : undefined);
        return existing;
      });
      return res.status(200).json({ data: { order } });
    } catch (error) {
      return next(error);
    }
  });

  // Custom quotes
  router.get('/custom-quotes', async (req, res, next) => {
    try {
      const quotes = await customQuoteModel.find({ customerId: req.user._id }).sort({ createdAt: -1 });
      return res.status(200).json({ data: { quotes } });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/custom-quotes', validateRequest(customQuoteRequestSchema), async (req, res, next) => {
    try {
      let vendorId = req.body.vendorId || null;
      let vendorName = 'Any Approved Dawn Woods Artisan';
      if (vendorId) {
        const vendor = await userModel.findOne({ _id: vendorId, role: 'vendor', accountStatus: 'active' });
        if (!vendor) return next(new ApiError(404, 'VENDOR_NOT_FOUND', 'Selected vendor not found.'));
        vendorName = vendor.vendorProfile?.businessName || vendor.name;
      }
      const quote = await customQuoteModel.create({
        ...req.body,
        customerId: req.user._id,
        customerName: req.user.name,
        vendorId,
        vendorName,
      });
      return res.status(201).json({ data: { quote } });
    } catch (error) {
      return next(error);
    }
  });

  // Reviews
  router.get('/reviews', async (req, res, next) => {
    try {
      const reviews = await reviewModel.find({ customerId: req.user._id }).sort({ createdAt: -1 });
      return res.status(200).json({ data: { reviews } });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/reviews', validateRequest(reviewSchema), async (req, res, next) => {
    try {
      const product = await productModel.findById(req.body.productId);
      if (!product) return next(new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found.'));
      const review = await reviewModel.create({
        ...req.body,
        customerId: req.user._id,
        customerName: req.user.name,
        status: 'approved',
      });
      const stats = await reviewModel.aggregate([
        { $match: { productId: product._id, status: 'approved' } },
        { $group: { _id: '$productId', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
      ]);
      if (stats[0]) {
        product.rating = Number(stats[0].avg.toFixed(1));
        product.reviewCount = stats[0].count;
        await product.save();
      }
      return res.status(201).json({ data: { review } });
    } catch (error) {
      return next(error);
    }
  });

  // Support tickets
  router.get('/tickets', async (req, res, next) => {
    try {
      const tickets = await ticketModel.find({ userId: req.user._id }).sort({ createdAt: -1 });
      return res.status(200).json({ data: { tickets } });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/tickets', validateRequest(ticketSchema), async (req, res, next) => {
    try {
      const ticket = await ticketModel.create({
        ...req.body,
        userId: req.user._id,
        userName: req.user.name,
        userRole: 'customer',
      });
      return res.status(201).json({ data: { ticket } });
    } catch (error) {
      return next(error);
    }
  });

  // Notifications
  router.get('/notifications', async (req, res, next) => {
    try {
      const notifications = await notificationModel.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50);
      return res.status(200).json({ data: { notifications } });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/notifications/:id/read', async (req, res, next) => {
    try {
      const notification = await notificationModel.findOneAndUpdate(
        { _id: req.params.id, userId: req.user._id },
        { $set: { isRead: true } },
        { new: true },
      );
      return res.status(200).json({ data: { notification } });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = { createCustomerRouter };
