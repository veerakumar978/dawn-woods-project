const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const Vendor = require('../src/models/vendor');
const { BCRYPT_SALT_ROUNDS } = require('../src/services/auth-service');
const { createApp } = require('../src/app');

const config = {
  JWT_ACCESS_SECRET: 'test-access-secret-that-is-long-enough-123456',
  JWT_REFRESH_SECRET: 'test-refresh-secret-that-is-long-enough-123456',
  JWT_ACCESS_EXPIRES_IN: '15m',
  JWT_REFRESH_EXPIRES_IN: '7d',
  CLOUDINARY_CLOUD_NAME: 'test-cloud',
  CLOUDINARY_API_KEY: 'test-key',
  CLOUDINARY_API_SECRET: 'test-secret',
  CLOUDINARY_PRODUCT_IMAGES_FOLDER: 'test/products',
  PRODUCT_IMAGE_MAX_BYTES: 5 * 1024 * 1024,
};

function createFakeVendorModel() {
  const vendors = [];
  let nextId = 1;

  class FakeVendor {
    constructor(fields) {
      Object.assign(this, fields);
      this._id = String(nextId++);
      this.createdAt = new Date();
      this.updatedAt = this.createdAt;
    }

    async save() {
      this.updatedAt = new Date();
      if (!vendors.includes(this)) vendors.push(this);
      return this;
    }

    toJSON() {
      const {
        passwordHash,
        refreshTokenHash,
        ...publicFields
      } = this;
      return publicFields;
    }

    static create(fields) {
      return Promise.resolve(new FakeVendor(fields)).then((vendor) => {
        vendors.push(vendor);
        return vendor;
      });
    }

    static findOne(filter) {
      return fakeQuery(() => {
        const conditions = filter.$or || [filter];
        return vendors.find((vendor) => conditions.some((condition) =>
          Object.entries(condition).every(([key, value]) => vendor[key] === value),
        )) || null;
      });
    }

    static findById(id) {
      return fakeQuery(() => vendors.find((vendor) => vendor._id === String(id)) || null);
    }

    static findOneAndUpdate(filter, update) {
      return fakeQuery(() => {
        const vendor = vendors.find((item) =>
          item._id === String(filter._id) &&
          item.refreshTokenHash === filter.refreshTokenHash,
        );
        if (!vendor) return null;
        Object.assign(vendor, update.$set || {});
        for (const key of Object.keys(update.$unset || {})) delete vendor[key];
        vendor.updatedAt = new Date();
        return vendor;
      });
    }

    static all() {
      return vendors;
    }
  }

  function fakeQuery(run) {
    return {
      select() {
        return this;
      },
      then(resolve, reject) {
        return Promise.resolve().then(run).then(resolve, reject);
      },
    };
  }

  return FakeVendor;
}

function setup() {
  const vendorModel = createFakeVendorModel();
  const app = createApp({
    authConfig: config,
    vendorModel,
    databaseStatus: () => 'disconnected',
    rateLimitMax: 1000,
  });
  return { app, vendorModel };
}

const registration = {
  ownerName: 'Ada Vendor',
  businessName: 'Oak & Loom',
  email: 'VENDOR@example.com',
  mobileNumber: '(987) 654-3210',
  password: 'StrongPass#123',
  businessType: 'Furniture',
  address: {
    addressLine: '10 Main Road',
    city: 'Hyderabad',
    state: 'Telangana',
    pinCode: '500001',
  },
};

function register(app, fields = registration) {
  return request(app).post('/api/auth/register').send(fields);
}

function login(app, identifier = '9876543210', password = registration.password) {
  return request(app).post('/api/auth/login').send({ identifier, password });
}

test('Vendor model requires unique normalized identities and hides credential fields', () => {
  assert.equal(Vendor.schema.path('email').options.unique, true);
  assert.equal(Vendor.schema.path('mobileNumber').options.unique, true);
  assert.equal(Vendor.schema.path('passwordHash').options.select, false);
  assert.equal(Vendor.schema.path('refreshTokenHash').options.select, false);

  const vendor = new Vendor({
    ownerName: 'Ada Vendor',
    businessName: 'Oak & Loom',
    email: ' VENDOR@EXAMPLE.COM ',
    mobileNumber: '9876543210',
    passwordHash: 'secret-hash',
    businessType: 'Furniture',
  });
  const json = vendor.toJSON();
  assert.equal(json.email, 'vendor@example.com');
  assert.equal('passwordHash' in json, false);
  assert.equal('refreshTokenHash' in json, false);
});

test('vendor registration creates a vendor and returns tokens without credential hashes', async () => {
  const { app, vendorModel } = setup();
  const response = await register(app).expect(201);
  const vendor = vendorModel.all()[0];

  assert.equal(vendor.email, 'vendor@example.com');
  assert.equal(vendor.mobileNumber, '9876543210');
  assert.notEqual(vendor.passwordHash, registration.password);
  assert.equal(await require('bcrypt').compare(registration.password, vendor.passwordHash), true);
  assert.equal(response.body.data.vendor.role, 'vendor');
  assert.equal(response.body.data.tokens.tokenType, 'Bearer');
  assert.equal('passwordHash' in response.body.data.vendor, false);
  assert.equal('refreshTokenHash' in response.body.data.vendor, false);
});

test('registration rejects duplicate email and duplicate mobile', async () => {
  const { app } = setup();
  await register(app).expect(201);

  await register(app, { ...registration, mobileNumber: '9876543211' })
    .expect(409)
    .expect(({ body }) => assert.equal(body.error.code, 'DUPLICATE_VENDOR'));
  await register(app, { ...registration, email: 'other@example.com' })
    .expect(409)
    .expect(({ body }) => assert.equal(body.error.code, 'DUPLICATE_VENDOR'));
});

test('registration rejects invalid input without creating a vendor', async () => {
  const { app, vendorModel } = setup();
  const response = await register(app, { ...registration, email: 'invalid' }).expect(400);
  assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  await register(app, { ...registration, password: 'é'.repeat(40) }).expect(400);
  assert.equal(vendorModel.all().length, 0);
});

test('login succeeds with mobile and rejects wrong passwords and unknown accounts generically', async () => {
  const { app } = setup();
  await register(app).expect(201);

  const response = await login(app).expect(200);
  assert.equal(typeof response.body.data.tokens.accessToken, 'string');
  await login(app, '9876543210', 'IncorrectPass#123')
    .expect(401)
    .expect(({ body }) => {
      assert.equal(body.error.code, 'INVALID_CREDENTIALS');
      assert.equal(body.error.message, 'Invalid email/mobile number or password.');
    });
  await login(app, 'unknown@example.com', 'IncorrectPass#123')
    .expect(401)
    .expect(({ body }) => assert.equal(body.error.code, 'INVALID_CREDENTIALS'));
});

test('invalid and expired access tokens are rejected by GET /me', async () => {
  const { app } = setup();
  await register(app).expect(201);
  await request(app).get('/api/auth/me')
    .set('Authorization', 'Bearer invalid-token')
    .expect(401);

  const expiredToken = jwt.sign(
    { type: 'access', role: 'vendor' },
    config.JWT_ACCESS_SECRET,
    { subject: '1', expiresIn: -1 },
  );
  await request(app).get('/api/auth/me')
    .set('Authorization', `Bearer ${expiredToken}`)
    .expect(401);
});

test('refresh rotates tokens and rejects the previous refresh token', async () => {
  const { app } = setup();
  const registrationResponse = await register(app).expect(201);
  const oldRefreshToken = registrationResponse.body.data.tokens.refreshToken;
  const refreshed = await request(app).post('/api/auth/refresh')
    .send({ refreshToken: oldRefreshToken })
    .expect(200);
  const newRefreshToken = refreshed.body.data.tokens.refreshToken;

  assert.notEqual(newRefreshToken, oldRefreshToken);
  await request(app).post('/api/auth/refresh')
    .send({ refreshToken: oldRefreshToken })
    .expect(401);
});

test('logout revokes the refresh token', async () => {
  const { app } = setup();
  const response = await register(app).expect(201);
  const refreshToken = response.body.data.tokens.refreshToken;

  await request(app).post('/api/auth/logout')
    .send({ refreshToken })
    .expect(204);
  await request(app).post('/api/auth/refresh')
    .send({ refreshToken })
    .expect(401);
});

test('GET /me requires an access token and returns the authenticated vendor', async () => {
  const { app } = setup();
  const response = await register(app).expect(201);
  const accessToken = response.body.data.tokens.accessToken;

  const profile = await request(app).get('/api/auth/me')
    .set('Authorization', `Bearer ${accessToken}`)
    .expect(200);
  assert.equal(profile.body.data.vendor.email, 'vendor@example.com');
  assert.equal('passwordHash' in profile.body.data.vendor, false);
  await request(app).get('/api/auth/me').expect(401);
});

test('bcrypt password hashing uses the configured work factor', () => {
  assert.ok(BCRYPT_SALT_ROUNDS >= 10);
});
