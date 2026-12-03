const { loadConfig } = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/database');
const { User } = require('../models/user');
const Category = require('../models/category');
const WoodMaterial = require('../models/wood-material');
const { MarketplaceProduct } = require('../models/marketplace-product');
const { MarketplaceOrder } = require('../models/marketplace-order');
const CustomQuote = require('../models/custom-quote');
const Coupon = require('../models/coupon');
const Banner = require('../models/banner');
const Review = require('../models/review');
const SupportTicket = require('../models/support-ticket');
const Notification = require('../models/notification');
const { seedUnifiedDatabase } = require('../services/seed-service');

async function resetClean() {
  const config = loadConfig();
  await connectDatabase({
    uri: config.MONGODB_URI,
    serverSelectionTimeoutMS: config.MONGODB_SERVER_SELECTION_TIMEOUT_MS,
    dbName: config.MONGODB_DB_NAME,
  });

  // Wipe all transactional/purchase/dummy user data while preserving clean catalog structure
  await Promise.all([
    MarketplaceOrder.deleteMany({}),
    CustomQuote.deleteMany({}),
    Review.deleteMany({}),
    SupportTicket.deleteMany({}),
    Notification.deleteMany({}),
    User.deleteMany({}),
    MarketplaceProduct.deleteMany({}),
    Coupon.deleteMany({}),
    Banner.deleteMany({}),
  ]);

  await seedUnifiedDatabase({
    userModel: User,
    categoryModel: Category,
    woodMaterialModel: WoodMaterial,
    productModel: MarketplaceProduct,
    couponModel: Coupon,
    bannerModel: Banner,
  });

  const [users, products, orders] = await Promise.all([
    User.find({}).select('email role accountStatus'),
    MarketplaceProduct.countDocuments(),
    MarketplaceOrder.countDocuments(),
  ]);
  console.log('CLEAN_RESET_OK:', {
    users: users.map((u) => `${u.role}:${u.email}(${u.accountStatus})`),
    products,
    orders,
  });
  await disconnectDatabase();
}

resetClean().catch((err) => {
  console.error('CLEAN_RESET_FAILED:', err.message);
  process.exit(1);
});
