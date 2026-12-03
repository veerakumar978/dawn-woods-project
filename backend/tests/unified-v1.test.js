const { test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const request = require('supertest');
const { createApp } = require('../src/app');

const config = {
  NODE_ENV: 'test',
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

function makeId() {
  return new mongoose.Types.ObjectId().toHexString();
}

function makeFakeCollection(initialDocs = []) {
  const docs = initialDocs.map((d) => ({ ...d, _id: d._id || makeId() }));

  function wrapDoc(raw) {
    const doc = raw;
    Object.defineProperty(doc, 'toJSON', {
      enumerable: false,
      configurable: true,
      value: () => {
        const copy = structuredClone({ ...doc });
        delete copy.passwordHash;
        delete copy.refreshTokenHash;
        delete copy.otpCode;
        delete copy.otpExpiresAt;
        return copy;
      },
    });
    Object.defineProperty(doc, 'save', {
      enumerable: false,
      configurable: true,
      value: async () => {
        doc.updatedAt = new Date();
        if (!docs.includes(doc)) docs.push(doc);
        return doc;
      },
    });
    return doc;
  }

  docs.forEach(wrapDoc);

  function matchCondition(doc, cond) {
    return Object.entries(cond).every(([k, v]) => {
      if (k === '$or') return v.some((sub) => matchCondition(doc, sub));
      if (k === '$and') return v.every((sub) => matchCondition(doc, sub));
      const actual = k.split('.').reduce((acc, part) => acc?.[part], doc);
      if (v && typeof v === 'object' && !(v instanceof RegExp) && !(v instanceof Date)) {
        if ('$in' in v) return v.$in.map(String).includes(String(actual));
        if ('$nin' in v) return !v.$nin.map(String).includes(String(actual));
        if ('$ne' in v) return String(actual) !== String(v.$ne);
        if ('$gte' in v) return actual >= v.$gte;
        if ('$lte' in v) return actual <= v.$lte;
      }
      if (v instanceof RegExp) return v.test(String(actual || ''));
      return String(actual) === String(v);
    });
  }

  function makeQuery(run) {
    return {
      select() { return this; },
      sort() { return this; },
      skip() { return this; },
      limit() { return this; },
      session() { return this; },
      then(resolve, reject) {
        return Promise.resolve().then(run).then(resolve, reject);
      },
    };
  }

  return {
    docs,
    find(filter = {}) {
      return makeQuery(() => docs.filter((d) => matchCondition(d, filter)));
    },
    findOne(filter = {}) {
      return makeQuery(() => docs.find((d) => matchCondition(d, filter)) || null);
    },
    findById(id) {
      return makeQuery(() => docs.find((d) => String(d._id) === String(id)) || null);
    },
    countDocuments(filter = {}) {
      return Promise.resolve(docs.filter((d) => matchCondition(d, filter)).length);
    },
    aggregate() {
      return Promise.resolve([]);
    },
    async create(payload) {
      if (Array.isArray(payload)) {
        return payload.map((item) => {
          const created = wrapDoc({
            version: 0,
            statusHistory: [],
            customerProfile: { addresses: [] },
            vendorProfile: { commissionRate: 15, kycStatus: 'pending_review' },
            deliveryProfile: { isOnline: true, totalDeliveries: 0, todayEarningsPaise: 0, walletBalancePaise: 0 },
            createdAt: new Date(),
            updatedAt: new Date(),
            ...structuredClone(item),
            _id: item._id || makeId(),
          });
          docs.push(created);
          return created;
        });
      }
      const created = wrapDoc({
        version: 0,
        statusHistory: [],
        customerProfile: { addresses: [] },
        vendorProfile: { commissionRate: 15, kycStatus: 'pending_review' },
        deliveryProfile: { isOnline: true, totalDeliveries: 0, todayEarningsPaise: 0, walletBalancePaise: 0 },
        createdAt: new Date(),
        updatedAt: new Date(),
        ...structuredClone(payload),
        _id: payload._id || makeId(),
      });
      docs.push(created);
      return created;
    },
    async findOneAndUpdate(filter, update) {
      const target = docs.find((d) => matchCondition(d, filter));
      if (!target) return null;
      Object.assign(target, structuredClone(update.$set || {}));
      for (const [k, inc] of Object.entries(update.$inc || {})) {
        target[k] = (target[k] || 0) + inc;
      }
      for (const k of Object.keys(update.$unset || {})) delete target[k];
      target.updatedAt = new Date();
      return target;
    },
    async findByIdAndUpdate(id, update) {
      return this.findOneAndUpdate({ _id: id }, update);
    },
    async updateMany(filter, update) {
      for (const d of docs.filter((item) => matchCondition(item, filter))) {
        Object.assign(d, structuredClone(update.$set || {}));
      }
    },
  };
}

test('v1 end-to-end flow: multi-role registration, admin approval, checkout split, vendor prep, dispatch & OTP delivery', async () => {
  const adminPasswordHash = await bcrypt.hash('Admin@123', 4);
  const userModel = makeFakeCollection([
    {
      _id: makeId(),
      name: 'Super Admin',
      email: 'admin@dawnwoods.com',
      mobileNumber: '+919666317749',
      passwordHash: adminPasswordHash,
      role: 'admin',
      accountStatus: 'active',
    },
  ]);
  const categoryModel = makeFakeCollection([
    { name: 'Wooden Furniture', slug: 'wooden-furniture', isActive: true },
  ]);
  const woodMaterialModel = makeFakeCollection([
    { name: 'Burma Teak (Grade A)', multiplier: 1.5, isActive: true },
  ]);
  const productModel = makeFakeCollection([]);
  const orderModel = makeFakeCollection([]);
  const customQuoteModel = makeFakeCollection([]);
  const couponModel = makeFakeCollection([]);
  const bannerModel = makeFakeCollection([]);
  const reviewModel = makeFakeCollection([]);
  const ticketModel = makeFakeCollection([]);
  const notificationModel = makeFakeCollection([]);

  const app = createApp({
    authConfig: config,
    userModel,
    categoryModel,
    woodMaterialModel,
    marketplaceProductModel: productModel,
    marketplaceOrderModel: orderModel,
    customQuoteModel,
    couponModel,
    bannerModel,
    reviewModel,
    ticketModel,
    notificationModel,
    transactionRunner: (work) => work(null),
  });

  // 1. Vendor registers -> pending_approval (cannot login yet)
  const vReg = await request(app).post('/api/v1/auth/register').send({
    role: 'vendor',
    name: 'Ramana Artisan',
    email: 'ramana@test.com',
    mobileNumber: '9848011122',
    password: 'Password@123',
    businessName: 'Ramana Teak Crafts',
  });
  assert.equal(vReg.status, 201);
  assert.equal(vReg.body.data.requiresApproval, true);
  assert.equal(vReg.body.data.user.accountStatus, 'pending_approval');

  const blockedLogin = await request(app).post('/api/v1/auth/login').send({
    identifier: 'ramana@test.com',
    password: 'Password@123',
  });
  assert.equal(blockedLogin.status, 403);
  assert.equal(blockedLogin.body.error.code, 'ACCOUNT_PENDING_APPROVAL');

  // 2. Delivery partner registers -> pending_approval
  const dReg = await request(app).post('/api/v1/auth/register').send({
    role: 'delivery',
    name: 'Karan Driver',
    email: 'karan@test.com',
    mobileNumber: '9876500111',
    password: 'Password@123',
    vehicleType: 'Tata Ace',
  });
  assert.equal(dReg.status, 201);
  assert.equal(dReg.body.data.requiresApproval, true);

  // 3. Customer registers -> active immediately
  const cReg = await request(app).post('/api/v1/auth/register').send({
    role: 'customer',
    name: 'Ananya Customer',
    email: 'ananya@test.com',
    mobileNumber: '9876543210',
    password: 'Password@123',
  });
  assert.equal(cReg.status, 201);
  assert.equal(cReg.body.data.requiresApproval, false);
  const customerToken = cReg.body.data.tokens.accessToken;

  // 4. Admin logs in and approves Vendor + Delivery Partner
  const aLogin = await request(app).post('/api/v1/auth/login').send({
    identifier: 'admin@dawnwoods.com',
    password: 'Admin@123',
  });
  assert.equal(aLogin.status, 200);
  const adminToken = aLogin.body.data.tokens.accessToken;

  const approveV = await request(app)
    .patch(`/api/v1/admin/vendors/${vReg.body.data.user._id}/kyc`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ kycStatus: 'approved', commissionRate: 15 });
  assert.equal(approveV.status, 200);
  assert.equal(approveV.body.data.vendor.accountStatus, 'active');

  const approveD = await request(app)
    .patch(`/api/v1/admin/delivery-staff/${dReg.body.data.user._id}/approval`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ accountStatus: 'active' });
  assert.equal(approveD.status, 200);
  assert.equal(approveD.body.data.driver.accountStatus, 'active');

  // 5. Vendor logs in and creates a product -> pending_review -> Admin approves
  const vLogin = await request(app).post('/api/v1/auth/login').send({
    identifier: 'ramana@test.com',
    password: 'Password@123',
  });
  assert.equal(vLogin.status, 200);
  const vendorToken = vLogin.body.data.tokens.accessToken;

  const prodRes = await request(app)
    .post('/api/v1/vendor/products')
    .set('Authorization', `Bearer ${vendorToken}`)
    .send({
      title: 'Royal Teak Cot',
      category: 'wooden-furniture',
      description: 'Handcrafted solid Burma teak cot.',
      price: 20000,
      stockQuantity: 5,
    });
  assert.equal(prodRes.status, 201);
  assert.equal(prodRes.body.data.product.approvalStatus, 'pending_review');
  const productId = prodRes.body.data.product._id;

  // Not visible to customers until Admin approves
  const beforeApproveCatalog = await request(app).get('/api/v1/products');
  assert.equal(beforeApproveCatalog.body.data.products.length, 0);

  const approveP = await request(app)
    .patch(`/api/v1/admin/products/${productId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ approvalStatus: 'approved' });
  assert.equal(approveP.status, 200);

  const afterApproveCatalog = await request(app).get('/api/v1/products');
  assert.equal(afterApproveCatalog.body.data.products.length, 1);

  // 6. Customer checks out with Burma Teak custom multiplier (1.5x => ₹30,000)
  const chkRes = await request(app)
    .post('/api/v1/customer/checkout')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({
      items: [{
        productId,
        quantity: 1,
        customSpecs: { woodMaterial: 'Burma Teak (Grade A)', dimensions: '84x72' },
      }],
      deliveryAddress: {
        recipientName: 'Ananya Customer',
        phone: '9876543210',
        addressLine: 'Flat 402, KT Road',
        city: 'Tirupati',
        state: 'Andhra Pradesh',
        postalCode: '517501',
      },
      paymentMethod: 'cod',
    });
  assert.equal(chkRes.status, 201);
  const order = chkRes.body.data.orders[0];
  assert.equal(order.totalPaise, 3000000);
  assert.equal(order.status, 'order_placed');
  assert.ok(order.deliveryOtp);

  // 7. Vendor advances order: vendor_accepted -> preparing -> ready_for_pickup
  for (const [idx, nextStatus] of ['vendor_accepted', 'preparing', 'ready_for_pickup'].entries()) {
    const stepRes = await request(app)
      .patch(`/api/v1/vendor/orders/${order._id}/status`)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ status: nextStatus, expectedVersion: idx });
    assert.equal(stepRes.status, 200);
    assert.equal(stepRes.body.data.order.status, nextStatus);
  }

  // 8. Admin verifies & assigns delivery partner
  const assignRes = await request(app)
    .post(`/api/v1/admin/orders/${order._id}/assign-delivery`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ deliveryPartnerId: dReg.body.data.user._id });
  assert.equal(assignRes.status, 200);
  assert.equal(assignRes.body.data.order.status, 'received_by_admin');

  // 9. Delivery partner logs in, starts delivery, verifies OTP -> delivered
  const dLogin = await request(app).post('/api/v1/auth/login').send({
    identifier: 'karan@test.com',
    password: 'Password@123',
  });
  assert.equal(dLogin.status, 200);
  const driverToken = dLogin.body.data.tokens.accessToken;

  const outRes = await request(app)
    .put(`/api/v1/delivery/orders/${order._id}/out-for-delivery`)
    .set('Authorization', `Bearer ${driverToken}`);
  assert.equal(outRes.status, 200);
  assert.equal(outRes.body.data.order.status, 'out_for_delivery');
  assert.ok(outRes.body.data.navigation.androidIntentUrl.startsWith('google.navigation:'));

  const otpRes = await request(app)
    .post(`/api/v1/delivery/orders/${order._id}/verify-otp`)
    .set('Authorization', `Bearer ${driverToken}`)
    .send({ otp: order.deliveryOtp });
  assert.equal(otpRes.status, 200);
  assert.equal(otpRes.body.data.order.status, 'delivered');
  assert.equal(otpRes.body.data.order.payment.status, 'paid');

  // 10. Admin dashboard reflects live revenue & commission
  const dashRes = await request(app)
    .get('/api/v1/admin/dashboard')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(dashRes.status, 200);
  assert.equal(dashRes.body.data.orders.completed, 1);
  assert.equal(dashRes.body.data.financials.totalRevenue, 30000);
  assert.equal(dashRes.body.data.financials.platformCommissions, 4500);
});
