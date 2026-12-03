const bcrypt = require('bcrypt');
const express = require('express');
const { z } = require('zod');
const { ApiError } = require('../../utils/api-error');
const { validateRequest } = require('../../middleware/validate-request');
const { createRequireUser, requireRole } = require('../../middleware/require-role');
const { createUnifiedAuthService } = require('../../services/unified-auth-service');
const { UNIFIED_ORDER_STATUSES } = require('../../models/marketplace-order');
const { PRODUCT_APPROVAL_STATUSES } = require('../../models/marketplace-product');

const vendorKycSchema = z.object({
  kycStatus: z.enum(['approved', 'rejected', 'pending_review']).optional(),
  commissionRate: z.number().min(0).max(100).optional(),
});

const vendorBlockSchema = z.object({
  reason: z.string().trim().min(1).max(500),
  autoDelist: z.boolean().default(true),
  freezePayout: z.boolean().default(true),
});

const productModerationSchema = z.object({
  approvalStatus: z.enum(PRODUCT_APPROVAL_STATUSES).optional(),
  isFeatured: z.boolean().optional(),
  isAvailable: z.boolean().optional(),
  rejectionReason: z.string().trim().max(500).optional(),
});

const orderStatusSchema = z.object({
  status: z.enum(UNIFIED_ORDER_STATUSES),
  note: z.string().trim().max(500).optional(),
});

const assignDeliverySchema = z.object({
  deliveryPartnerId: z.string().regex(/^[a-f\d]{24}$/i),
});

const categorySchema = z.object({
  name: z.string().trim().min(1).max(100),
  slug: z.string().trim().min(1).max(100).optional(),
  icon: z.string().trim().max(32).default('🪵'),
  description: z.string().trim().max(500).default(''),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

const woodMaterialSchema = z.object({
  name: z.string().trim().min(1).max(120),
  multiplier: z.number().min(0.1).max(20),
  durability: z.string().trim().max(80).default('25+ Years'),
  termiteResistant: z.boolean().default(true),
  stockStatus: z.string().trim().max(80).default('In Stock'),
  isActive: z.boolean().default(true),
});

const couponCreateSchema = z.object({
  code: z.string().trim().min(2).max(40),
  discountType: z.enum(['percentage', 'fixed']),
  discountValue: z.number().min(1),
  minOrderPaise: z.number().int().min(0).default(0),
  maxDiscountPaise: z.number().int().min(0).default(500000),
  expiresAt: z.string().datetime(),
  usageLimit: z.number().int().min(1).default(1000),
  isActive: z.boolean().default(true),
});

const bannerCreateSchema = z.object({
  title: z.string().trim().min(1).max(140),
  subtitle: z.string().trim().max(300).default(''),
  badge: z.string().trim().max(40).default('FEATURED'),
  couponCode: z.string().trim().max(40).optional(),
  gradientStart: z.string().trim().default('#173D2E'),
  gradientEnd: z.string().trim().default('#2B5B46'),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

const onboardDriverSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().transform((v) => v.toLowerCase()),
  mobileNumber: z.string().trim().min(8).max(20),
  password: z.string().min(8).max(72).default('Password@123'),
  vehicleType: z.string().trim().min(1).max(120),
  vehicleNumber: z.string().trim().max(32).optional(),
  capacity: z.string().trim().max(80).default('500 kg'),
});

function createAdminRouter({
  config,
  userModel,
  categoryModel,
  woodMaterialModel,
  productModel,
  orderModel,
  couponModel,
  bannerModel,
  reviewModel,
  ticketModel,
  notificationModel,
}) {
  const router = express.Router();
  const authService = createUnifiedAuthService({ config, userModel });
  router.use(createRequireUser(authService), requireRole('admin'));

  // 1. Executive Dashboard
  router.get('/dashboard', async (_req, res, next) => {
    try {
      const [users, products, orders] = await Promise.all([
        userModel.find({}),
        productModel.find({}),
        orderModel.find({}),
      ]);

      const customers = users.filter((u) => u.role === 'customer');
      const vendors = users.filter((u) => u.role === 'vendor');
      const drivers = users.filter((u) => u.role === 'delivery');

      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const nonCancelled = orders.filter((o) => !['rejected', 'cancelled'].includes(o.status));
      const totalRevenuePaise = nonCancelled.reduce((s, o) => s + (o.totalPaise || 0), 0);
      const commissionPaise = nonCancelled.reduce((s, o) => s + (o.platformCommissionPaise || 0), 0);
      const pendingSettlementPaise = nonCancelled
        .filter((o) => o.status !== 'delivered')
        .reduce((s, o) => s + (o.vendorPayoutPaise || 0), 0);

      return res.status(200).json({
        data: {
          totalCustomers: customers.length,
          totalVendors: vendors.length,
          activeVendors: vendors.filter((v) => v.accountStatus === 'active').length,
          pendingVendors: vendors.filter((v) => v.accountStatus === 'pending_approval').length,
          blockedVendors: vendors.filter((v) => v.accountStatus === 'blocked').length,
          totalDeliveryStaff: drivers.length,
          activeDeliveryStaff: drivers.filter((d) => d.accountStatus === 'active' && d.deliveryProfile?.isOnline).length,
          totalProducts: products.length,
          pendingProducts: products.filter((p) => p.approvalStatus === 'pending_review').length,
          orders: {
            total: orders.length,
            today: orders.filter((o) => o.createdAt >= todayStart).length,
            pending: orders.filter((o) => !['delivered', 'rejected', 'cancelled'].includes(o.status)).length,
            completed: orders.filter((o) => o.status === 'delivered').length,
            cancelled: orders.filter((o) => ['rejected', 'cancelled'].includes(o.status)).length,
          },
          financials: {
            totalRevenue: Math.round(totalRevenuePaise / 100),
            platformCommissions: Math.round(commissionPaise / 100),
            vendorSettlementsPending: Math.round(pendingSettlementPaise / 100),
          },
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  // 2. Orders Pipeline & Delivery Dispatch
  router.get('/orders', async (_req, res, next) => {
    try {
      const orders = await orderModel.find({}).sort({ createdAt: -1 });
      return res.status(200).json({ data: { orders } });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/orders/:id/status', validateRequest(orderStatusSchema), async (req, res, next) => {
    try {
      const order = await orderModel.findById(req.params.id);
      if (!order) return next(new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found.'));
      const prev = order.status;
      order.status = req.body.status;
      order.version += 1;
      order.statusHistory.push({
        fromStatus: prev,
        toStatus: req.body.status,
        actorType: 'admin',
        actorId: req.user._id,
        actorName: req.user.name,
        note: req.body.note || `Updated by Admin to ${req.body.status}`,
      });
      await order.save();
      return res.status(200).json({ data: { order } });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/orders/:id/assign-delivery', validateRequest(assignDeliverySchema), async (req, res, next) => {
    try {
      const [order, driver] = await Promise.all([
        orderModel.findById(req.params.id),
        userModel.findOne({ _id: req.body.deliveryPartnerId, role: 'delivery', accountStatus: 'active' }),
      ]);
      if (!order) return next(new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found.'));
      if (!driver) return next(new ApiError(404, 'DRIVER_NOT_FOUND', 'Active delivery partner not found.'));

      const prev = order.status;
      order.deliveryPartnerId = driver._id;
      order.deliveryPartnerName = `${driver.name} (${driver.deliveryProfile?.vehicleType || 'Fleet'})`;
      if (['ready_for_pickup', 'preparing', 'vendor_accepted', 'order_placed'].includes(order.status)) {
        order.status = 'received_by_admin';
      }
      order.version += 1;
      order.statusHistory.push({
        fromStatus: prev,
        toStatus: order.status,
        actorType: 'admin',
        actorId: req.user._id,
        actorName: req.user.name,
        note: `Hub QC verified & assigned to ${driver.name}`,
      });
      await order.save();

      await notificationModel.create({
        userId: driver._id,
        role: 'delivery',
        title: `New Delivery Assigned: ${order.orderNumber}`,
        body: `Deliver to ${order.deliveryAddressSnapshot?.city || 'Customer'}`,
        type: 'delivery',
        referenceId: String(order._id),
      });

      return res.status(200).json({ data: { order } });
    } catch (error) {
      return next(error);
    }
  });

  // 3. Vendor Management & KYC
  router.get('/vendors', async (_req, res, next) => {
    try {
      const [vendors, orders] = await Promise.all([
        userModel.find({ role: 'vendor' }).sort({ createdAt: -1 }),
        orderModel.find({ status: { $nin: ['rejected', 'cancelled'] } }),
      ]);
      const enriched = vendors.map((v) => {
        const vOrders = orders.filter((o) => String(o.vendorId) === String(v._id));
        const grossSales = Math.round(vOrders.reduce((s, o) => s + (o.totalPaise || 0), 0) / 100);
        const netEarnings = Math.round(vOrders.reduce((s, o) => s + (o.vendorPayoutPaise || 0), 0) / 100);
        const pendingSettlement = Math.round(
          vOrders.filter((o) => o.status !== 'delivered').reduce((s, o) => s + (o.vendorPayoutPaise || 0), 0) / 100,
        );
        return {
          ...v.toJSON(),
          totalOrders: vOrders.length,
          grossSales,
          netEarnings,
          pendingSettlement,
        };
      });
      return res.status(200).json({ data: { vendors: enriched } });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/vendors/:id/kyc', validateRequest(vendorKycSchema), async (req, res, next) => {
    try {
      const vendor = await userModel.findOne({ _id: req.params.id, role: 'vendor' });
      if (!vendor) return next(new ApiError(404, 'VENDOR_NOT_FOUND', 'Vendor not found.'));
      if (req.body.kycStatus) {
        vendor.vendorProfile.kycStatus = req.body.kycStatus;
        if (req.body.kycStatus === 'approved') vendor.accountStatus = 'active';
        else if (req.body.kycStatus === 'rejected') vendor.accountStatus = 'rejected';
        else vendor.accountStatus = 'pending_approval';
      }
      if (req.body.commissionRate !== undefined) {
        vendor.vendorProfile.commissionRate = req.body.commissionRate;
      }
      await vendor.save();
      return res.status(200).json({ data: { vendor: vendor.toJSON() } });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/vendors/:id/block', validateRequest(vendorBlockSchema), async (req, res, next) => {
    try {
      const vendor = await userModel.findOne({ _id: req.params.id, role: 'vendor' });
      if (!vendor) return next(new ApiError(404, 'VENDOR_NOT_FOUND', 'Vendor not found.'));
      vendor.accountStatus = 'blocked';
      vendor.statusReason = req.body.reason;
      vendor.vendorProfile.payoutFrozen = req.body.freezePayout;
      await vendor.save();
      if (req.body.autoDelist) {
        await productModel.updateMany(
          { vendorId: vendor._id, approvalStatus: 'approved' },
          { $set: { approvalStatus: 'suspended' } },
        );
      }
      return res.status(200).json({ data: { vendor: vendor.toJSON() } });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/vendors/:id/unblock', async (req, res, next) => {
    try {
      const vendor = await userModel.findOne({ _id: req.params.id, role: 'vendor' });
      if (!vendor) return next(new ApiError(404, 'VENDOR_NOT_FOUND', 'Vendor not found.'));
      vendor.accountStatus = 'active';
      vendor.statusReason = req.body?.auditNote || 'Approved by Admin';
      vendor.vendorProfile.kycStatus = 'approved';
      vendor.vendorProfile.payoutFrozen = false;
      await vendor.save();
      await productModel.updateMany(
        { vendorId: vendor._id, approvalStatus: 'suspended' },
        { $set: { approvalStatus: 'approved' } },
      );
      return res.status(200).json({ data: { vendor: vendor.toJSON() } });
    } catch (error) {
      return next(error);
    }
  });

  // 4. Customer Management
  router.get('/customers', async (_req, res, next) => {
    try {
      const [customers, orders] = await Promise.all([
        userModel.find({ role: 'customer' }).sort({ createdAt: -1 }),
        orderModel.find({ status: { $nin: ['rejected', 'cancelled'] } }),
      ]);
      const enriched = customers.map((c) => {
        const cOrders = orders.filter((o) => String(o.customerId) === String(c._id));
        const totalSpent = Math.round(cOrders.reduce((s, o) => s + (o.totalPaise || 0), 0) / 100);
        return {
          ...c.toJSON(),
          totalOrders: cOrders.length,
          totalSpent,
          hasCustomStudioOrder: cOrders.some((o) => o.orderType === 'custom_studio'),
          isVip: totalSpent >= 50000,
        };
      });
      return res.status(200).json({ data: { customers: enriched } });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/customers/:id/status', async (req, res, next) => {
    try {
      const customer = await userModel.findOne({ _id: req.params.id, role: 'customer' });
      if (!customer) return next(new ApiError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found.'));
      const status = req.body?.accountStatus || req.body?.status;
      if (!['active', 'blocked'].includes(status)) {
        return next(new ApiError(400, 'INVALID_STATUS', 'Status must be active or blocked.'));
      }
      customer.accountStatus = status;
      await customer.save();
      return res.status(200).json({ data: { customer: customer.toJSON() } });
    } catch (error) {
      return next(error);
    }
  });

  // 5. Delivery Staff Management
  router.get('/delivery-staff', async (_req, res, next) => {
    try {
      const [drivers, orders] = await Promise.all([
        userModel.find({ role: 'delivery' }).sort({ createdAt: -1 }),
        orderModel.find({ deliveryPartnerId: { $ne: null } }),
      ]);
      const enriched = drivers.map((d) => {
        const dOrders = orders.filter((o) => String(o.deliveryPartnerId) === String(d._id));
        return {
          ...d.toJSON(),
          activeOrders: dOrders.filter((o) => ['received_by_admin', 'out_for_delivery'].includes(o.status)).length,
          completedDeliveries: dOrders.filter((o) => o.status === 'delivered').length,
        };
      });
      return res.status(200).json({ data: { deliveryStaff: enriched } });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/delivery-staff', validateRequest(onboardDriverSchema), async (req, res, next) => {
    try {
      const passwordHash = await bcrypt.hash(req.body.password, 10);
      const driver = await userModel.create({
        name: req.body.name,
        email: req.body.email,
        mobileNumber: req.body.mobileNumber.replace(/[\s().-]/g, ''),
        passwordHash,
        role: 'delivery',
        accountStatus: 'active',
        deliveryProfile: {
          vehicleType: req.body.vehicleType,
          vehicleNumber: req.body.vehicleNumber || '',
          capacity: req.body.capacity,
          isOnline: true,
        },
      });
      return res.status(201).json({ data: { driver: driver.toJSON() } });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/delivery-staff/:id/approval', async (req, res, next) => {
    try {
      const driver = await userModel.findOne({ _id: req.params.id, role: 'delivery' });
      if (!driver) return next(new ApiError(404, 'DRIVER_NOT_FOUND', 'Delivery staff not found.'));
      const accountStatus = req.body?.accountStatus;
      if (!['active', 'pending_approval', 'blocked', 'rejected'].includes(accountStatus)) {
        return next(new ApiError(400, 'INVALID_STATUS', 'Invalid account status.'));
      }
      driver.accountStatus = accountStatus;
      await driver.save();
      return res.status(200).json({ data: { driver: driver.toJSON() } });
    } catch (error) {
      return next(error);
    }
  });

  // 6. Product Moderation
  router.get('/products', async (_req, res, next) => {
    try {
      const products = await productModel.find({}).sort({ createdAt: -1 });
      return res.status(200).json({ data: { products } });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/products/:id/status', validateRequest(productModerationSchema), async (req, res, next) => {
    try {
      const product = await productModel.findByIdAndUpdate(
        req.params.id,
        { $set: req.body },
        { new: true, runValidators: true },
      );
      if (!product) return next(new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found.'));
      return res.status(200).json({ data: { product } });
    } catch (error) {
      return next(error);
    }
  });

  // 7. Categories & Wood Materials
  router.get('/categories', async (_req, res, next) => {
    try {
      const categories = await categoryModel.find({}).sort({ sortOrder: 1, name: 1 });
      return res.status(200).json({ data: { categories } });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/categories', validateRequest(categorySchema), async (req, res, next) => {
    try {
      const slug = (req.body.slug || req.body.name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const category = await categoryModel.create({ ...req.body, slug });
      return res.status(201).json({ data: { category } });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/categories/:id', async (req, res, next) => {
    try {
      const category = await categoryModel.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
      if (!category) return next(new ApiError(404, 'CATEGORY_NOT_FOUND', 'Category not found.'));
      return res.status(200).json({ data: { category } });
    } catch (error) {
      return next(error);
    }
  });

  router.delete('/categories/:id', async (req, res, next) => {
    try {
      await categoryModel.findByIdAndDelete(req.params.id);
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  });

  router.get('/wood-materials', async (_req, res, next) => {
    try {
      const woodMaterials = await woodMaterialModel.find({}).sort({ multiplier: 1 });
      return res.status(200).json({ data: { woodMaterials } });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/wood-materials', validateRequest(woodMaterialSchema), async (req, res, next) => {
    try {
      const wood = await woodMaterialModel.create(req.body);
      return res.status(201).json({ data: { woodMaterial: wood } });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/wood-materials/:id', async (req, res, next) => {
    try {
      const wood = await woodMaterialModel.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
      if (!wood) return next(new ApiError(404, 'WOOD_NOT_FOUND', 'Wood material not found.'));
      return res.status(200).json({ data: { woodMaterial: wood } });
    } catch (error) {
      return next(error);
    }
  });

  // 8. Coupons & Banners
  router.get('/coupons', async (_req, res, next) => {
    try {
      const coupons = await couponModel.find({}).sort({ createdAt: -1 });
      return res.status(200).json({ data: { coupons } });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/coupons', validateRequest(couponCreateSchema), async (req, res, next) => {
    try {
      const coupon = await couponModel.create({
        ...req.body,
        code: req.body.code.toUpperCase(),
        expiresAt: new Date(req.body.expiresAt),
      });
      return res.status(201).json({ data: { coupon } });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/coupons/:id', async (req, res, next) => {
    try {
      const coupon = await couponModel.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
      return res.status(200).json({ data: { coupon } });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/banners', async (_req, res, next) => {
    try {
      const banners = await bannerModel.find({}).sort({ sortOrder: 1 });
      return res.status(200).json({ data: { banners } });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/banners', validateRequest(bannerCreateSchema), async (req, res, next) => {
    try {
      const banner = await bannerModel.create(req.body);
      return res.status(201).json({ data: { banner } });
    } catch (error) {
      return next(error);
    }
  });

  router.delete('/banners/:id', async (req, res, next) => {
    try {
      await bannerModel.findByIdAndDelete(req.params.id);
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  });

  // 9. Reviews & Support Tickets
  router.get('/reviews', async (_req, res, next) => {
    try {
      const reviews = await reviewModel.find({}).sort({ createdAt: -1 });
      return res.status(200).json({ data: { reviews } });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/reviews/:id', async (req, res, next) => {
    try {
      const review = await reviewModel.findByIdAndUpdate(
        req.params.id,
        { $set: { status: req.body.status } },
        { new: true },
      );
      return res.status(200).json({ data: { review } });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/tickets', async (_req, res, next) => {
    try {
      const tickets = await ticketModel.find({}).sort({ createdAt: -1 });
      return res.status(200).json({ data: { tickets } });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/tickets/:id', async (req, res, next) => {
    try {
      const ticket = await ticketModel.findByIdAndUpdate(
        req.params.id,
        { $set: { status: req.body.status, adminReply: req.body.adminReply } },
        { new: true },
      );
      return res.status(200).json({ data: { ticket } });
    } catch (error) {
      return next(error);
    }
  });

  // 10. Live Reports
  router.get('/reports', async (_req, res, next) => {
    try {
      const [orders, products] = await Promise.all([
        orderModel.find({ status: { $nin: ['rejected', 'cancelled'] } }),
        productModel.find({}),
      ]);
      const productCatMap = new Map(products.map((p) => [String(p._id), p.categoryName || p.category]));

      const monthMap = new Map();
      const catMap = new Map();
      let gmvPaise = 0;
      let commissionPaise = 0;
      let vendorPayoutPaise = 0;

      for (const o of orders) {
        gmvPaise += o.totalPaise || 0;
        commissionPaise += o.platformCommissionPaise || 0;
        vendorPayoutPaise += o.vendorPayoutPaise || 0;

        const dt = new Date(o.createdAt);
        const label = dt.toLocaleString('en-US', { month: 'short', year: 'numeric' });
        const m = monthMap.get(label) || { month: label, gmv: 0, orders: 0, commission: 0 };
        m.orders += 1;
        m.gmv += Math.round((o.totalPaise || 0) / 100);
        m.commission += Math.round((o.platformCommissionPaise || 0) / 100);
        monthMap.set(label, m);

        for (const item of o.items || []) {
          const cat = productCatMap.get(String(item.productId)) || 'Wooden Furniture';
          catMap.set(cat, (catMap.get(cat) || 0) + Math.round((item.lineTotalPaise || 0) / 100));
        }
      }

      const totalCatSales = Array.from(catMap.values()).reduce((a, b) => a + b, 0) || 1;
      const topCategories = Array.from(catMap.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([name, sales]) => ({
          name,
          sales,
          share: `${Math.round((sales / totalCatSales) * 100)}%`,
        }));

      return res.status(200).json({
        data: {
          totals: {
            gmv: Math.round(gmvPaise / 100),
            commission: Math.round(commissionPaise / 100),
            vendorPayouts: Math.round(vendorPayoutPaise / 100),
            orderCount: orders.length,
          },
          salesByMonth: Array.from(monthMap.values()),
          topCategories,
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = { createAdminRouter };
