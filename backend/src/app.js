const cors = require('cors');
const express = require('express');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const { getDatabaseStatus } = require('./config/database');
const { errorHandler } = require('./middleware/error-handler');
const { notFound } = require('./middleware/not-found');
const { createHealthRouter } = require('./routes/health-routes');
const { createAuthRouter } = require('./routes/auth-routes');
const { createProductRouter } = require('./routes/product-routes');
const { createOrderRouter } = require('./routes/order-routes');
const Vendor = require('./models/vendor');
const Product = require('./models/product');
const Order = require('./models/order');
const CloudCleanupJob = require('./models/cloud-cleanup-job');
const { User } = require('./models/user');
const Category = require('./models/category');
const WoodMaterial = require('./models/wood-material');
const { MarketplaceProduct } = require('./models/marketplace-product');
const { MarketplaceOrder } = require('./models/marketplace-order');
const CustomQuote = require('./models/custom-quote');
const Coupon = require('./models/coupon');
const Banner = require('./models/banner');
const Review = require('./models/review');
const SupportTicket = require('./models/support-ticket');
const Notification = require('./models/notification');
const { createV1AuthRouter } = require('./routes/v1/auth-routes');
const { createCatalogRouter } = require('./routes/v1/catalog-routes');
const { createCustomerRouter } = require('./routes/v1/customer-routes');
const { createVendorRouter } = require('./routes/v1/vendor-routes');
const { createDeliveryRouter } = require('./routes/v1/delivery-routes');
const { createAdminRouter } = require('./routes/v1/admin-routes');
const { createCloudinaryImageService } = require('./services/cloudinary-image-service');

function createApp({
  corsOrigins = [],
  allowLocalhostOrigins = false,
  rateLimitWindowMs = 15 * 60 * 1000,
  rateLimitMax = 100,
  databaseStatus = getDatabaseStatus,
  authConfig,
  vendorModel = Vendor,
  productModel = Product,
  orderModel = Order,
  cleanupJobModel = CloudCleanupJob,
  userModel = User,
  categoryModel = Category,
  woodMaterialModel = WoodMaterial,
  marketplaceProductModel = MarketplaceProduct,
  marketplaceOrderModel = MarketplaceOrder,
  customQuoteModel = CustomQuote,
  couponModel = Coupon,
  bannerModel = Banner,
  reviewModel = Review,
  ticketModel = SupportTicket,
  notificationModel = Notification,
  imageService,
  transactionRunner,
} = {}) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({
    origin(origin, callback) {
      if (!origin || corsOrigins.includes(origin)) return callback(null, true);
      if (allowLocalhostOrigins && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
        return callback(null, true);
      }
      const error = new Error('Origin is not allowed by CORS.');
      error.code = 'CORS_ORIGIN_DENIED';
      return callback(error);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: false,
  }));
  app.use(express.json({ limit: '1mb', strict: true }));
  app.use(rateLimit({
    windowMs: rateLimitWindowMs,
    limit: rateLimitMax,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler(_req, res) {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests. Try again later.',
        },
      });
    },
  }));
  app.use('/api/health', createHealthRouter(databaseStatus));
  app.use('/api/v1/health', createHealthRouter(databaseStatus));
  if (authConfig) {
    app.use('/api/auth', createAuthRouter({ config: authConfig, vendorModel }));
    app.use('/api/products', createProductRouter({
      config: authConfig,
      vendorModel,
      productModel,
      cleanupJobModel,
      imageService: imageService || createCloudinaryImageService(authConfig),
      transactionRunner,
    }));
    app.use('/api/orders', createOrderRouter({
      config: authConfig,
      vendorModel,
      orderModel,
      productModel,
      transactionRunner,
    }));

    const resolvedImageService = imageService || createCloudinaryImageService(authConfig);
    app.use('/api/v1/auth', createV1AuthRouter({ config: authConfig, userModel }));
    app.use('/api/v1', createCatalogRouter({
      categoryModel,
      woodMaterialModel,
      productModel: marketplaceProductModel,
      bannerModel,
      couponModel,
      reviewModel,
      userModel,
    }));
    app.use('/api/v1/customer', createCustomerRouter({
      config: authConfig,
      userModel,
      productModel: marketplaceProductModel,
      orderModel: marketplaceOrderModel,
      woodMaterialModel,
      couponModel,
      customQuoteModel,
      reviewModel,
      ticketModel,
      notificationModel,
      transactionRunner,
    }));
    app.use('/api/v1/vendor', createVendorRouter({
      config: authConfig,
      userModel,
      productModel: marketplaceProductModel,
      orderModel: marketplaceOrderModel,
      customQuoteModel,
      notificationModel,
      imageService: resolvedImageService,
      transactionRunner,
    }));
    app.use('/api/v1/delivery', createDeliveryRouter({
      config: authConfig,
      userModel,
      orderModel: marketplaceOrderModel,
      notificationModel,
    }));
    app.use('/api/v1/admin', createAdminRouter({
      config: authConfig,
      userModel,
      categoryModel,
      woodMaterialModel,
      productModel: marketplaceProductModel,
      orderModel: marketplaceOrderModel,
      couponModel,
      bannerModel,
      reviewModel,
      ticketModel,
      notificationModel,
    }));
  }
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
