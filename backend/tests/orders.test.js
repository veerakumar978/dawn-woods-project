const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const request = require('supertest');
const Order = require('../src/models/order');
const { createApp } = require('../src/app');
const { createOrderService } = require('../src/services/order-service');
const {
  checkoutRequestSchema,
  orderStatusUpdateSchema,
} = require('../src/validators/order-validator');

const config = {
  JWT_ACCESS_SECRET: 'test-access-secret-that-is-long-enough-123456',
  JWT_REFRESH_SECRET: 'test-refresh-secret-that-is-long-enough-123456',
  JWT_ACCESS_EXPIRES_IN: '15m',
  JWT_REFRESH_EXPIRES_IN: '7d',
  PRODUCT_IMAGE_MAX_BYTES: 1024,
};
const vendorOneId = '64b000000000000000000001';
const vendorTwoId = '64b000000000000000000002';
const customerId = '64b000000000000000000003';
const productId = '64b000000000000000000004';
const orderOneId = '64b000000000000000000005';
const orderTwoId = '64b000000000000000000006';

function clone(value) {
  return structuredClone(value);
}

function matches(document, filter) {
  return Object.entries(filter).every(([key, value]) => {
    if (key === '$or') {
      return value.some((condition) => matches(document, condition));
    }
    const actual = key.split('.').reduce((result, part) => result?.[part], document);
    if (value instanceof RegExp) return value.test(String(actual || ''));
    return String(actual) === String(value);
  });
}

function fakeQuery(run) {
  let skip = 0;
  let limit = Infinity;
  let sortFields = null;
  return {
    sort(fields) {
      sortFields = fields;
      return this;
    },
    select() {
      return this;
    },
    skip(value) {
      skip = value;
      return this;
    },
    limit(value) {
      limit = value;
      return this;
    },
    session() {
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve().then(run).then((value) => {
        if (!Array.isArray(value)) return value;
        const result = [...value];
        if (sortFields) {
          const [field, direction] = Object.entries(sortFields)[0];
          result.sort((left, right) =>
            direction * (new Date(left[field]) - new Date(right[field])),
          );
        }
        return result.slice(skip, skip + limit);
      }).then(resolve, reject);
    },
  };
}

function createFakeOrderModel(initialOrders = []) {
  const orders = initialOrders.map(clone);
  return {
    find(filter) {
      return fakeQuery(() => orders.filter((order) => matches(order, filter)).map(clone));
    },
    findOne(filter) {
      return fakeQuery(() => clone(orders.find((order) => matches(order, filter)) || null));
    },
    countDocuments(filter) {
      return Promise.resolve(orders.filter((order) => matches(order, filter)).length);
    },
    async findOneAndUpdate(filter, update) {
      const order = orders.find((item) => matches(item, filter));
      if (!order) return null;
      Object.assign(order, clone(update.$set || {}));
      for (const [field, amount] of Object.entries(update.$inc || {})) {
        order[field] = (order[field] || 0) + amount;
      }
      order.updatedAt = new Date();
      return clone(order);
    },
    snapshot() {
      return clone(orders);
    },
    restore(snapshot) {
      orders.splice(0, orders.length, ...clone(snapshot));
    },
    all() {
      return orders;
    },
  };
}

function createFakeProductModel(initialProducts = []) {
  const products = initialProducts.map(clone);
  let failUpdate = false;
  return {
    set failUpdate(value) {
      failUpdate = value;
    },
    async findOneAndUpdate(filter, update) {
      if (failUpdate) throw new Error('redacted database failure');
      const product = products.find((item) => matches(item, filter));
      if (!product) return null;
      for (const [field, amount] of Object.entries(update.$inc || {})) {
        product[field] = (product[field] || 0) + amount;
      }
      return clone(product);
    },
    snapshot() {
      return clone(products);
    },
    restore(snapshot) {
      products.splice(0, products.length, ...clone(snapshot));
    },
    all() {
      return products;
    },
  };
}

function createFakeVendorModel() {
  const vendors = new Map([
    [vendorOneId, { _id: vendorOneId, accountStatus: 'active' }],
    [vendorTwoId, { _id: vendorTwoId, accountStatus: 'active' }],
  ]);
  return {
    findById(id) {
      return fakeQuery(() => vendors.get(String(id)) || null);
    },
  };
}

function makeOrder({
  _id = orderOneId,
  vendorId = vendorOneId,
  status = 'pending',
  version = 0,
  inventoryState = 'reserved',
} = {}) {
  return {
    _id,
    vendorId,
    customerId,
    orderNumber: `ORD-${_id.slice(-4)}`,
    checkoutId: `checkout-${_id.slice(-4)}`,
    customerSnapshot: {
      name: 'Customer Example',
      phone: '+911234567890',
      email: 'customer@example.com',
    },
    deliveryAddressSnapshot: {
      recipientName: 'Customer Example',
      phone: '+911234567890',
      addressLine: '1 Market Road',
      city: 'Hyderabad',
      state: 'Telangana',
      postalCode: '500001',
      country: 'India',
    },
    items: [{
      productId,
      productName: 'Teak table',
      imageUrl: 'https://images.example/table.jpg',
      quantity: 2,
      unitPricePaise: 2500000,
      lineTotalPaise: 5000000,
      inventoryState,
    }],
    currency: 'INR',
    subtotalPaise: 5000000,
    deliveryFeePaise: 0,
    taxPaise: 0,
    totalPaise: 5000000,
    status,
    statusHistory: [],
    version,
    createdAt: new Date('2026-11-15T10:00:00.000Z'),
    updatedAt: new Date('2026-11-15T10:00:00.000Z'),
  };
}

function makeProduct({ id = productId, vendorId = vendorOneId, stockQuantity = 5 } = {}) {
  return { _id: id, vendorId, stockQuantity, isAvailable: true };
}

function transactionRunner(orderModel, productModel) {
  return async (work) => {
    const orders = orderModel.snapshot();
    const products = productModel.snapshot();
    try {
      return await work({ transaction: true });
    } catch (error) {
      orderModel.restore(orders);
      productModel.restore(products);
      throw error;
    }
  };
}

function setup({
  orders = [],
  products = [makeProduct()],
  runTransaction = true,
} = {}) {
  const orderModel = createFakeOrderModel(orders);
  const productModel = createFakeProductModel(products);
  const runner = runTransaction
    ? transactionRunner(orderModel, productModel)
    : (work) => work(null);
  const app = createApp({
    authConfig: config,
    vendorModel: createFakeVendorModel(),
    productModel,
    orderModel,
    cleanupJobModel: { create: async () => [] },
    imageService: {
      uploadImage: async () => ({ secureUrl: '', publicId: '' }),
      deleteImage: async () => {},
    },
    transactionRunner: runner,
    rateLimitMax: 1000,
  });
  return { app, orderModel, productModel };
}

function tokenFor(vendorId = vendorOneId) {
  return jwt.sign(
    { type: 'access', role: 'vendor' },
    config.JWT_ACCESS_SECRET,
    { subject: vendorId, expiresIn: '15m' },
  );
}

function vendorRequest(app, vendorId = vendorOneId) {
  const authorization = `Bearer ${tokenFor(vendorId)}`;
  return {
    get(path) {
      return request(app).get(path).set('Authorization', authorization);
    },
    patch(path) {
      return request(app).patch(path).set('Authorization', authorization);
    },
  };
}

test('Order schema stores integer-paise amounts and vendor/idempotency indexes', () => {
  assert.equal(Order.schema.path('vendorId').options.required, true);
  assert.equal(Order.schema.path('customerId').options.required, true);
  assert.equal(Order.schema.path('currency').options.default, 'INR');
  assert.equal(Order.schema.path('version').options.default, 0);
  assert.ok(Order.schema.indexes().some(([fields]) =>
    fields.vendorId === 1 && fields.status === 1 && fields.createdAt === -1,
  ));
  assert.ok(Order.schema.indexes().some(([fields, options]) =>
    fields.customerId === 1 &&
    fields.idempotencyKey === 1 &&
    fields.vendorId === 1 &&
    options.unique === true,
  ));
});

test('checkout validator accepts only product IDs, quantities, and delivery address', () => {
  const valid = checkoutRequestSchema.safeParse({
    items: [{ productId, quantity: 2 }],
    deliveryAddress: {
      recipientName: 'Customer Example',
      phone: '+911234567890',
      addressLine: '1 Market Road',
      city: 'Hyderabad',
      state: 'Telangana',
      postalCode: '500001',
    },
  });
  assert.equal(valid.success, true);

  for (const extra of [
    { vendorId: vendorOneId },
    { customerId },
    { totalPaise: 1 },
    { items: [{ productId, quantity: 1, unitPricePaise: 1 }] },
  ]) {
    assert.equal(checkoutRequestSchema.safeParse({
      items: [{ productId, quantity: 2 }],
      deliveryAddress: {
        recipientName: 'Customer Example',
        phone: '+911234567890',
        addressLine: '1 Market Road',
        city: 'Hyderabad',
        state: 'Telangana',
        postalCode: '500001',
      },
      ...extra,
    }).success, false);
  }
});

test('status validator requires a supported status and expected version', () => {
  assert.equal(
    orderStatusUpdateSchema.safeParse({
      status: 'accepted',
      expectedVersion: 0,
    }).success,
    true,
  );
  assert.equal(
    orderStatusUpdateSchema.safeParse({
      status: 'pending',
      expectedVersion: 0,
    }).success,
    false,
  );
  assert.equal(
    orderStatusUpdateSchema.safeParse({
      status: 'accepted',
      expectedVersion: 0,
      customerId,
    }).success,
    false,
  );
});

test('vendor order APIs require authentication and expose no customer checkout route', async () => {
  const { app } = setup();
  const unauthenticated = await request(app).get('/api/orders');
  assert.equal(unauthenticated.status, 401);

  const checkout = await request(app)
    .post('/api/customer/orders')
    .send({ items: [{ productId, quantity: 1 }] });
  assert.equal(checkout.status, 404);
});

test('vendor list, summary, and detail are scoped to the authenticated vendor', async () => {
  const { app } = setup({
    orders: [
      makeOrder({ _id: orderOneId, vendorId: vendorOneId, status: 'pending' }),
      makeOrder({ _id: orderTwoId, vendorId: vendorTwoId, status: 'accepted' }),
    ],
  });

  const list = await vendorRequest(app).get('/api/orders');
  assert.equal(list.status, 200);
  assert.equal(list.body.data.orders.length, 1);
  assert.equal(list.body.data.orders[0]._id, orderOneId);
  assert.equal(list.body.data.orders[0].customerId, undefined);
  assert.equal(list.body.data.pagination.total, 1);

  const summary = await vendorRequest(app).get('/api/orders/summary');
  assert.equal(summary.status, 200);
  assert.equal(summary.body.data.pendingCount, 1);
  assert.equal(summary.body.data.activeCount, 0);
  assert.equal(summary.body.data.recentOrders.length, 1);

  const otherVendorOrder = await vendorRequest(app).get(`/api/orders/${orderTwoId}`);
  assert.equal(otherVendorOrder.status, 404);
  assert.equal(otherVendorOrder.body.error.code, 'ORDER_NOT_FOUND');
});

test('order IDs and status update bodies are validated before service access', async () => {
  const { app } = setup({ orders: [makeOrder()] });
  const invalidId = await vendorRequest(app).get('/api/orders/not-an-object-id');
  assert.equal(invalidId.status, 400);
  assert.equal(invalidId.body.error.code, 'INVALID_ID');

  const spoofedIdentity = await vendorRequest(app)
    .patch(`/api/orders/${orderOneId}/status`)
    .send({
      status: 'accepted',
      expectedVersion: 0,
      vendorId: vendorTwoId,
      customerId,
    });
  assert.equal(spoofedIdentity.status, 400);
  assert.equal(spoofedIdentity.body.error.code, 'VALIDATION_ERROR');
});

test('rejection restores reserved stock once and repeated cancellation does not restock again', async () => {
  const { app, orderModel, productModel } = setup({ orders: [makeOrder()] });

  const rejected = await vendorRequest(app)
    .patch(`/api/orders/${orderOneId}/status`)
    .send({ status: 'rejected', expectedVersion: 0, reason: 'Out of stock' });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.body.data.order.status, 'rejected');
  assert.equal(rejected.body.data.order.version, 1);
  assert.equal(rejected.body.data.order.items[0].inventoryState, 'restocked');
  assert.equal(rejected.body.data.order.statusHistory[0].actorType, 'vendor');
  assert.equal(productModel.all()[0].stockQuantity, 7);

  const repeated = await vendorRequest(app)
    .patch(`/api/orders/${orderOneId}/status`)
    .send({ status: 'rejected', expectedVersion: 0 });
  assert.equal(repeated.status, 200);
  assert.equal(repeated.body.data.order.version, 1);
  assert.equal(productModel.all()[0].stockQuantity, 7);
  assert.equal(orderModel.all()[0].statusHistory.length, 1);
});

test('valid status transitions advance version; invalid transitions do not mutate', async () => {
  const { app, orderModel } = setup({
    orders: [makeOrder({ inventoryState: 'none' })],
  });
  let version = 0;
  for (const status of ['accepted', 'inProduction', 'readyForDelivery', 'completed']) {
    const response = await vendorRequest(app)
      .patch(`/api/orders/${orderOneId}/status`)
      .send({ status, expectedVersion: version });
    assert.equal(response.status, 200);
    version++;
    assert.equal(response.body.data.order.version, version);
  }

  const invalid = await vendorRequest(app)
    .patch(`/api/orders/${orderOneId}/status`)
    .send({ status: 'cancelled', expectedVersion: version });
  assert.equal(invalid.status, 409);
  assert.equal(invalid.body.error.code, 'INVALID_STATUS_TRANSITION');
  assert.equal(orderModel.all()[0].status, 'completed');
});

test('restock failure rolls back both product stock and order status', async () => {
  const { app, orderModel, productModel } = setup({ orders: [makeOrder()] });
  productModel.failUpdate = true;

  const response = await vendorRequest(app)
    .patch(`/api/orders/${orderOneId}/status`)
    .send({ status: 'cancelled', expectedVersion: 0 });

  assert.equal(response.status, 500);
  assert.equal(orderModel.all()[0].status, 'pending');
  assert.equal(orderModel.all()[0].items[0].inventoryState, 'reserved');
  assert.equal(productModel.all()[0].stockQuantity, 5);
});

test('concurrent status changes use expectedVersion to prevent conflicting updates', async () => {
  const { app, orderModel } = setup({
    orders: [makeOrder({ inventoryState: 'none' })],
    runTransaction: false,
  });
  const [accepted, rejected] = await Promise.all([
    vendorRequest(app)
      .patch(`/api/orders/${orderOneId}/status`)
      .send({ status: 'accepted', expectedVersion: 0 }),
    vendorRequest(app)
      .patch(`/api/orders/${orderOneId}/status`)
      .send({ status: 'rejected', expectedVersion: 0 }),
  ]);

  assert.deepEqual(
    [accepted.status, rejected.status].sort(),
    [200, 409],
  );
  assert.equal(orderModel.all()[0].version, 1);
});

test('invalid ObjectId in model references is rejected by Mongoose without a database', async () => {
  const invalid = new Order({
    vendorId: 'not-an-object-id',
    customerId,
    orderNumber: 'ORD-1',
    checkoutId: 'checkout-1',
    customerSnapshot: { name: 'Customer', phone: '123' },
    deliveryAddressSnapshot: {
      recipientName: 'Customer',
      phone: '123',
      addressLine: 'Street',
      city: 'City',
      state: 'State',
      postalCode: '00000',
    },
    items: [{
      productId,
      productName: 'Table',
      quantity: 1,
      unitPricePaise: 100,
      lineTotalPaise: 100,
    }],
    subtotalPaise: 100,
    totalPaise: 100,
  });
  const error = invalid.validateSync();
  assert.ok(error);
  assert.ok(error.errors.vendorId);
  assert.ok(error instanceof mongoose.Error.ValidationError);
});
