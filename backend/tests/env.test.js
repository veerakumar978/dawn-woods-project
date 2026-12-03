const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {
  envFilePath,
  inspectMongoUri,
  loadConfig,
} = require('../src/config/env');

function environment(mongoUri) {
  return {
    NODE_ENV: 'test',
    PORT: '3000',
    MONGODB_URI: mongoUri,
    CORS_ORIGINS: 'http://localhost:3000',
    RATE_LIMIT_WINDOW_MS: '900000',
    RATE_LIMIT_MAX: '100',
    MONGODB_SERVER_SELECTION_TIMEOUT_MS: '5000',
    JWT_ACCESS_SECRET: 'test-access-secret-that-is-long-enough-123456',
    JWT_REFRESH_SECRET: 'test-refresh-secret-that-is-long-enough-123456',
    CLOUDINARY_CLOUD_NAME: 'test-cloud',
    CLOUDINARY_API_KEY: 'test-key',
    CLOUDINARY_API_SECRET: 'test-secret',
    CLOUDINARY_PRODUCT_IMAGES_FOLDER: 'test/products',
    PRODUCT_IMAGE_MAX_BYTES: '5242880',
  };
}

test('dotenv file path is anchored to the backend config directory', () => {
  assert.equal(
    envFilePath,
    path.resolve(__dirname, '../.env'),
  );
});

test('environment validation requires independent strong JWT secrets', () => {
  const missingSecrets = environment('mongodb://localhost:27017/vendor');
  delete missingSecrets.JWT_ACCESS_SECRET;
  assert.throws(() => loadConfig(missingSecrets), /JWT_ACCESS_SECRET/);

  const sameSecrets = environment('mongodb://localhost:27017/vendor');
  sameSecrets.JWT_REFRESH_SECRET = sameSecrets.JWT_ACCESS_SECRET;
  assert.throws(() => loadConfig(sameSecrets), /must be different/);
});

test('environment validation requires Cloudinary credentials and bounds image size', () => {
  const missingCloudName = environment('mongodb://localhost:27017/vendor');
  delete missingCloudName.CLOUDINARY_CLOUD_NAME;
  assert.throws(() => loadConfig(missingCloudName), /CLOUDINARY_CLOUD_NAME/);

  const invalidImageSize = environment('mongodb://localhost:27017/vendor');
  invalidImageSize.PRODUCT_IMAGE_MAX_BYTES = String(10 * 1024 * 1024 + 1);
  assert.throws(() => loadConfig(invalidImageSize), /PRODUCT_IMAGE_MAX_BYTES/);

  const config = loadConfig(environment('mongodb://localhost:27017/vendor'));
  assert.equal(config.CLOUDINARY_PRODUCT_IMAGES_FOLDER, 'test/products');
  assert.equal(config.PRODUCT_IMAGE_MAX_BYTES, 5 * 1024 * 1024);
});

test('environment validation rejects a missing MongoDB URI', () => {
  assert.throws(
    () => loadConfig(environment('')),
    /MONGODB_URI: MONGODB_URI is required/,
  );
});

test('environment validation rejects malformed or unsupported MongoDB URIs', () => {
  for (const uri of [
    'http://localhost:27017/db',
    'mongodb://',
    'mongodb+srv://cluster.example.com/db',
    'mongodb+srv://cluster.mongodb.net:27017/db',
  ]) {
    assert.throws(
      () => loadConfig(environment(uri)),
      /MONGODB_URI: MONGODB_URI must be a valid/,
    );
  }
});

test('environment validation accepts standard MongoDB and Atlas URIs', () => {
  const localUri = 'mongodb://user:password@127.0.0.1:27017/vendor?authSource=admin';
  const multiHostUri =
    'mongodb://db-a.example.com:27017,db-b.example.com:27017/vendor?replicaSet=rs0';
  const atlasUri =
    'mongodb+srv://user:password@cluster0.example.mongodb.net/vendor?retryWrites=true';

  assert.equal(loadConfig(environment(localUri)).MONGODB_URI, localUri);
  assert.equal(loadConfig(environment(multiHostUri)).MONGODB_URI, multiHostUri);
  assert.equal(loadConfig(environment(atlasUri)).MONGODB_URI, atlasUri);
  assert.deepEqual(inspectMongoUri(localUri), {
    scheme: 'mongodb',
    hostType: 'localhost',
  });
  assert.deepEqual(inspectMongoUri(atlasUri), {
    scheme: 'mongodb+srv',
    hostType: 'atlas',
  });
});

test('MongoDB diagnostics classify IPv6 loopback as localhost', () => {
  assert.deepEqual(
    inspectMongoUri('mongodb://[::1]:27017/vendor'),
    { scheme: 'mongodb', hostType: 'localhost' },
  );
});

test('MongoDB diagnostics never expose hostname, username, or password', () => {
  const uri =
    'mongodb+srv://private-user:private-password@secret-cluster.mongodb.net/db';
  const diagnostic = inspectMongoUri(uri);
  const serialized = JSON.stringify(diagnostic);

  assert.deepEqual(diagnostic, { scheme: 'mongodb+srv', hostType: 'atlas' });
  assert.doesNotMatch(serialized, /private-user|private-password|secret-cluster/);
});
