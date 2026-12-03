const http = require('node:http');
const { createApp } = require('./app');
const {
  connectDatabase,
  disconnectDatabase,
  getDatabaseStatus,
} = require('./config/database');
const { inspectMongoUri, loadConfig } = require('./config/env');
const CloudCleanupJob = require('./models/cloud-cleanup-job');
const { User } = require('./models/user');
const Category = require('./models/category');
const WoodMaterial = require('./models/wood-material');
const { MarketplaceProduct } = require('./models/marketplace-product');
const { MarketplaceOrder } = require('./models/marketplace-order');
const Coupon = require('./models/coupon');
const Banner = require('./models/banner');
const { seedUnifiedDatabase } = require('./services/seed-service');
const { createCloudinaryImageService } = require('./services/cloudinary-image-service');
const { createCloudCleanupWorker } = require('./services/cloud-cleanup-worker');

async function startServer() {
  const config = loadConfig();
  const mongoDiagnostic = inspectMongoUri(config.MONGODB_URI);
  console.log(
    `MongoDB configuration: scheme=${mongoDiagnostic.scheme}, host=${mongoDiagnostic.hostType}, db=${config.MONGODB_DB_NAME}.`,
  );
  const imageService = createCloudinaryImageService(config);
  const cleanupWorker = createCloudCleanupWorker({
    cleanupJobModel: CloudCleanupJob,
    imageService,
  });
  const app = createApp({
    corsOrigins: config.corsOrigins,
    allowLocalhostOrigins: config.NODE_ENV !== 'production',
    rateLimitWindowMs: config.RATE_LIMIT_WINDOW_MS,
    rateLimitMax: config.NODE_ENV === 'development' ? Math.max(config.RATE_LIMIT_MAX, 2000) : config.RATE_LIMIT_MAX,
    authConfig: config,
    imageService,
  });
  const server = http.createServer(app);

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.PORT, '0.0.0.0', resolve);
  });

  console.log(`Dawn Woods Unified API listening on port ${config.PORT} (${config.NODE_ENV}).`);
  let shuttingDown = false;
  let cleanupInterval;
  const readyPromise = connectDatabase({
    uri: config.MONGODB_URI,
    serverSelectionTimeoutMS: config.MONGODB_SERVER_SELECTION_TIMEOUT_MS,
    dbName: config.MONGODB_DB_NAME,
  }).then(async () => {
    if (shuttingDown) return;
    try {
      await seedUnifiedDatabase({
        userModel: User,
        categoryModel: Category,
        woodMaterialModel: WoodMaterial,
        productModel: MarketplaceProduct,
        orderModel: MarketplaceOrder,
        couponModel: Coupon,
        bannerModel: Banner,
      });
      console.info('Dawn Woods seed check completed.');
    } catch (seedErr) {
      console.error('Database seed warning:', seedErr.message);
    }
    cleanupInterval = setInterval(() => {
      if (getDatabaseStatus() !== 'connected') return;
      cleanupWorker.processPending().catch(() => {
        console.error('Cloudinary cleanup worker failed; details redacted.');
      });
    }, 30_000);
    cleanupInterval.unref();
  }).catch((error) => {
    const errorType =
      typeof error.name === 'string' && /^[A-Za-z]+$/.test(error.name)
        ? error.name
        : 'ConnectionError';
    console.error(`MongoDB connection failed (${errorType}); connection details redacted.`);
  });

  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (cleanupInterval) clearInterval(cleanupInterval);
    console.log(`${signal} received; closing HTTP and MongoDB connections.`);
    try {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      await disconnectDatabase();
      process.exitCode = 0;
    } catch (error) {
      const errorType =
        typeof error.name === 'string' && /^[A-Za-z]+$/.test(error.name)
          ? error.name
          : 'ShutdownError';
      console.error(`Graceful shutdown failed (${errorType}); details redacted.`);
      process.exitCode = 1;
    }
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
  return { server, shutdown, getDatabaseStatus, readyPromise };
}

if (require.main === module) {
  startServer().catch((error) => {
    const errorType =
      typeof error.name === 'string' && /^[A-Za-z]+$/.test(error.name)
        ? error.name
        : 'StartupError';
    console.error(`Server startup failed (${errorType}); details redacted.`);
    process.exitCode = 1;
  });
}

module.exports = { startServer };
