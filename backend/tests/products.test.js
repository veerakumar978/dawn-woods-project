const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const request = require('supertest');
const Product = require('../src/models/product');
const { createCloudCleanupWorker } = require('../src/services/cloud-cleanup-worker');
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
  PRODUCT_IMAGE_MAX_BYTES: 64,
};
const vendorOneId = '64b000000000000000000001';
const vendorTwoId = '64b000000000000000000002';

function fakeQuery(run) {
  let sortFields = null;
  let skip = 0;
  let limit = Infinity;
  return {
    sort(fields) {
      sortFields = fields;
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
    select() {
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve().then(run).then((value) => {
        if (!Array.isArray(value)) return value;
        if (sortFields) {
          const [field, direction] = Object.entries(sortFields)[0];
          value.sort((a, b) => direction * (a[field] - b[field]));
        }
        return value.slice(skip, skip + limit);
      }).then(resolve, reject);
    },
  };
}

function matches(product, filter) {
  if (filter.vendorId && product.vendorId !== filter.vendorId) return false;
  if (filter.imagePublicId && product.imagePublicId !== filter.imagePublicId) return false;
  if (filter.imageUrl && product.imageUrl !== filter.imageUrl) return false;
  if (filter.category && product.category !== filter.category) return false;
  if (filter.isAvailable !== undefined && product.isAvailable !== filter.isAvailable) {
    return false;
  }
  if (filter.stockQuantity) {
    const { $gt, $lte } = filter.stockQuantity;
    if ($gt !== undefined && !(product.stockQuantity > $gt)) return false;
    if ($lte !== undefined && !(product.stockQuantity <= $lte)) return false;
  }
  if (filter.$expr?.$gt &&
      !(product.stockQuantity > product.lowStockThreshold)) return false;
  if (filter.$expr?.$lte &&
      !(product.stockQuantity <= product.lowStockThreshold)) return false;
  if (filter.$or && !filter.$or.some((condition) => {
    const [field, regex] = Object.entries(condition)[0];
    return regex.test(product[field] || '');
  })) return false;
  return true;
}

function createFakeProductModel() {
  const products = [];
  let nextId = 1;
  class FakeProductModel {
    static create(fields) {
      const product = {
        ...fields,
        _id: String(nextId++).padStart(24, '0'),
        createdAt: new Date(Date.now() + nextId),
        updatedAt: new Date(),
      };
      products.push(product);
      return Promise.resolve(product);
    }

    static find(filter) {
      return fakeQuery(() => products.filter((product) => matches(product, filter)));
    }

    static countDocuments(filter) {
      return Promise.resolve(products.filter((product) => matches(product, filter)).length);
    }

    static findOne(filter) {
      const product = products.find((item) => matches(item, filter));
      return Promise.resolve(product ? { ...product } : null);
    }

    static findOneAndUpdate(filter, update) {
      if (FakeProductModel.failUpdates) {
        return Promise.reject(new Error('database connection details must not leak'));
      }
      const product = products.find((item) => matches(item, filter));
      if (!product) return Promise.resolve(null);
      Object.assign(product, update.$set, { updatedAt: new Date() });
      for (const key of Object.keys(update.$unset || {})) delete product[key];
      return Promise.resolve(product);
    }

    static findOneAndDelete(filter) {
      const index = products.findIndex((product) => matches(product, filter));
      if (index < 0) return Promise.resolve(null);
      return Promise.resolve(products.splice(index, 1)[0]);
    }

    static all() {
      return products;
    }
  }
  FakeProductModel.failUpdates = false;
  return FakeProductModel;
}

function createFakeCleanupJobModel() {
  const jobs = [];
  let nextId = 1;
  return {
    async create(documents) {
      const created = (Array.isArray(documents) ? documents : [documents]).map((document) => {
        const job = {
          ...document,
          _id: String(nextId++).padStart(24, '0'),
          createdAt: new Date(),
        };
        jobs.push(job);
        return job;
      });
      return created;
    },
    find(filter) {
      return fakeQuery(() => jobs.filter((job) =>
        job.nextAttemptAt <= filter.nextAttemptAt.$lte));
    },
    async deleteOne(filter) {
      const index = jobs.findIndex((job) => job._id === filter._id);
      if (index >= 0) jobs.splice(index, 1);
    },
    async updateOne(filter, update) {
      const job = jobs.find((item) => item._id === filter._id);
      if (job) Object.assign(job, update.$set);
    },
    all() {
      return jobs;
    },
  };
}

function createFakeImageService() {
  const events = [];
  let uploadCount = 0;
  let uploadFailure = false;
  let deleteFailure = false;
  return {
    events,
    set uploadFailure(value) {
      uploadFailure = value;
    },
    set deleteFailure(value) {
      deleteFailure = value;
    },
    service: {
      async uploadImage(buffer) {
        events.push(`upload:${buffer.length}`);
        if (uploadFailure) throw new Error('provider credentials must not leak');
        uploadCount++;
        return {
          secureUrl: `https://images.example/${uploadCount}.jpg`,
          publicId: `products/image-${uploadCount}`,
        };
      },
      async deleteImage(publicId) {
        events.push(`delete:${publicId}`);
        if (deleteFailure) throw new Error('provider credentials must not leak');
      },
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

function setup({ imageService = createFakeImageService(), maxBytes = 128 } = {}) {
  const productModel = createFakeProductModel();
  const cleanupJobModel = createFakeCleanupJobModel();
  const app = createApp({
    authConfig: { ...config, PRODUCT_IMAGE_MAX_BYTES: maxBytes },
    vendorModel: createFakeVendorModel(),
    productModel,
    cleanupJobModel,
    imageService: imageService.service,
    transactionRunner: (work) => work(null),
    databaseStatus: () => 'disconnected',
    rateLimitMax: 1000,
  });
  return { app, productModel, cleanupJobModel, imageService };
}

function accessToken(vendorId = vendorOneId) {
  return jwt.sign(
    { type: 'access', role: 'vendor' },
    config.JWT_ACCESS_SECRET,
    { subject: vendorId, expiresIn: '15m' },
  );
}

function api(app, vendorId = vendorOneId) {
  const withAuth = (testRequest) =>
    testRequest.set('Authorization', `Bearer ${accessToken(vendorId)}`);
  return {
    delete: (path) => withAuth(request(app).delete(path)),
    get: (path) => withAuth(request(app).get(path)),
    patch: (path) => withAuth(request(app).patch(path)),
    post: (path) => withAuth(request(app).post(path)),
  };
}

function product(overrides = {}) {
  return {
    title: 'Teak dining table',
    category: 'Dining & Kitchen',
    description: 'Solid teak furniture',
    price: 25000,
    discountPrice: 22000,
    stockQuantity: 4,
    lowStockThreshold: 3,
    isAvailable: true,
    material: 'Teak',
    dimensions: '180 x 90 x 76 cm',
    ...overrides,
  };
}

const pngSignature = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/b+0AAAAASUVORK5CYII=',
  'base64',
);

function attachImage(testRequest, content = pngSignature) {
  return testRequest.attach('image', content, {
    filename: 'product.png',
    contentType: 'image/png',
  });
}

test('Product model defines vendor ownership, fields, and timestamps', () => {
  assert.equal(Product.schema.path('vendorId').options.required, true);
  assert.equal(Product.schema.path('vendorId').options.ref, 'Vendor');
  assert.equal(Product.schema.path('title').options.required, true);
  assert.equal(Product.schema.path('price').options.required, true);
  assert.equal(Product.schema.options.timestamps, true);
  assert.equal(Product.schema.path('imagePath'), undefined);
  assert.ok(Product.schema.path('imageUrl'));
  assert.ok(Product.schema.path('imagePublicId'));
  const serialized = new Product({ imagePublicId: 'private/public-id' }).toJSON();
  assert.equal('imagePublicId' in serialized, false);
  assert.ok(Product.schema.indexes().some(([index]) => index.vendorId === 1));
});

test('product routes require authentication', async () => {
  const { app } = setup();
  await request(app).get('/api/products').expect(401);
  await request(app).post('/api/products').send(product()).expect(401);
});

test('create assigns authenticated ownership and rejects client vendorId', async () => {
  const { app, productModel } = setup();
  const response = await api(app).post('/api/products').send(product()).expect(201);
  assert.equal(response.body.data.product.vendorId, vendorOneId);
  assert.equal(productModel.all().length, 1);

  await api(app).post('/api/products')
    .send(product({ vendorId: vendorTwoId }))
    .expect(400)
    .expect(({ body }) => assert.equal(body.error.code, 'VALIDATION_ERROR'));
  assert.equal(productModel.all().length, 1);
});

test('create validates required fields, types, and discount price', async () => {
  const { app, productModel } = setup();
  await api(app).post('/api/products').send(product({ price: -1 })).expect(400);
  await api(app).post('/api/products').send(product({ stockQuantity: 1.5 })).expect(400);
  await api(app).post('/api/products').send(product({ discountPrice: 25000 })).expect(400);
  await api(app).post('/api/products').send({ title: 'Incomplete' }).expect(400);
  assert.equal(productModel.all().length, 0);
});

test('create accepts omitted, null, trimmed, and blank specification fields', async () => {
  const { app } = setup();
  const omitted = product();
  delete omitted.material;
  delete omitted.dimensions;

  const omittedResponse = await api(app).post('/api/products').send(omitted).expect(201);
  assert.equal(Object.hasOwn(omittedResponse.body.data.product, 'material'), false);
  assert.equal(Object.hasOwn(omittedResponse.body.data.product, 'dimensions'), false);

  const nullResponse = await api(app).post('/api/products')
    .send(product({ material: null, dimensions: null }))
    .expect(201);
  assert.equal(nullResponse.body.data.product.material, null);
  assert.equal(nullResponse.body.data.product.dimensions, null);

  const trimmedResponse = await api(app).post('/api/products')
    .send(product({ material: '  Teak  ', dimensions: '  180 x 90 cm  ' }))
    .expect(201);
  assert.equal(trimmedResponse.body.data.product.material, 'Teak');
  assert.equal(trimmedResponse.body.data.product.dimensions, '180 x 90 cm');

  const blankResponse = await api(app).post('/api/products')
    .send(product({ material: '  ', dimensions: '' }))
    .expect(201);
  assert.equal(blankResponse.body.data.product.material, '');
  assert.equal(blankResponse.body.data.product.dimensions, '');
});

test('update accepts nullable and trimmed specification fields', async () => {
  const { app } = setup();
  const created = await api(app).post('/api/products').send(product()).expect(201);
  const productId = created.body.data.product._id;

  const nullResponse = await api(app).patch(`/api/products/${productId}`)
    .send({ material: null, dimensions: null })
    .expect(200);
  assert.equal(nullResponse.body.data.product.material, null);
  assert.equal(nullResponse.body.data.product.dimensions, null);

  const trimmedResponse = await api(app).patch(`/api/products/${productId}`)
    .send({ material: '  Oak  ', dimensions: '  80 x 60 cm  ' })
    .expect(200);
  assert.equal(trimmedResponse.body.data.product.material, 'Oak');
  assert.equal(trimmedResponse.body.data.product.dimensions, '80 x 60 cm');

  const blankResponse = await api(app).patch(`/api/products/${productId}`)
    .send({ material: '  ', dimensions: '' })
    .expect(200);
  assert.equal(blankResponse.body.data.product.material, '');
  assert.equal(blankResponse.body.data.product.dimensions, '');
});

test('create and update reject overlong and non-string specification fields', async () => {
  const { app } = setup();
  const created = await api(app).post('/api/products').send(product()).expect(201);
  const productId = created.body.data.product._id;
  const invalidFields = [
    { material: 'm'.repeat(161) },
    { dimensions: 'd'.repeat(201) },
    { material: 123 },
    { dimensions: 123 },
  ];

  for (const fields of invalidFields) {
    await api(app).post('/api/products').send(product(fields)).expect(400);
    await api(app).patch(`/api/products/${productId}`).send(fields).expect(400);
  }
});

test('list paginates and filters by vendor, search, category, and availability', async () => {
  const { app } = setup();
  await api(app).post('/api/products').send(product()).expect(201);
  await api(app).post('/api/products').send(product({
    title: 'Oak chair',
    category: 'Living Room',
    material: 'Oak',
    stockQuantity: 1,
  })).expect(201);
  await api(app, vendorTwoId).post('/api/products').send(product({
    title: 'Teak cabinet',
  })).expect(201);

  const firstPage = await api(app).get('/api/products?page=1&limit=1').expect(200);
  assert.equal(firstPage.body.data.products.length, 1);
  assert.equal(firstPage.body.data.pagination.total, 2);
  assert.equal(firstPage.body.data.pagination.totalPages, 2);

  const searched = await api(app)
    .get('/api/products?search=teak&category=Dining%20%26%20Kitchen')
    .expect(200);
  assert.equal(searched.body.data.products.length, 1);
  assert.equal(searched.body.data.products[0].title, 'Teak dining table');

  const lowStock = await api(app).get('/api/products?availability=lowStock').expect(200);
  assert.equal(lowStock.body.data.products.length, 1);
  assert.equal(lowStock.body.data.products[0].title, 'Oak chair');
});

test('list rejects invalid pagination and availability query values', async () => {
  const { app } = setup();
  await api(app).get('/api/products?page=0').expect(400);
  await api(app).get('/api/products?limit=101').expect(400);
  await api(app).get('/api/products?availability=unknown').expect(400);
});

test('details, updates, and deletes are confined to the owning vendor', async () => {
  const { app } = setup();
  const created = await api(app).post('/api/products').send(product()).expect(201);
  const productId = created.body.data.product._id;

  await api(app).get(`/api/products/${productId}`).expect(200);
  await api(app, vendorTwoId).get(`/api/products/${productId}`)
    .expect(404)
    .expect(({ body }) => assert.equal(body.error.code, 'PRODUCT_NOT_FOUND'));
  await api(app, vendorTwoId).patch(`/api/products/${productId}`)
    .send({ title: 'Hijacked' })
    .expect(404);
  await api(app, vendorTwoId).delete(`/api/products/${productId}`).expect(404);
  await api(app).get(`/api/products/${productId}`)
    .expect(({ body }) => assert.equal(body.data.product.title, 'Teak dining table'));
});

test('owner can update fields and delete product; invalid IDs and empty patches fail', async () => {
  const { app } = setup();
  const created = await api(app).post('/api/products').send(product()).expect(201);
  const productId = created.body.data.product._id;

  await api(app).patch(`/api/products/${productId}`)
    .send({ title: 'Updated teak table', stockQuantity: 2 })
    .expect(200)
    .expect(({ body }) => {
      assert.equal(body.data.product.title, 'Updated teak table');
      assert.equal(body.data.product.stockQuantity, 2);
    });
  await api(app).patch(`/api/products/${productId}`).send({}).expect(400);
  await api(app).get('/api/products/not-an-id').expect(400);
  await api(app).delete('/api/products/not-an-id').expect(400);
  await api(app).delete(`/api/products/${productId}`).expect(204);
  await api(app).get(`/api/products/${productId}`).expect(404);
});

test('update prevents a discount price equal to or above the regular price', async () => {
  const { app } = setup();
  const created = await api(app).post('/api/products').send(product()).expect(201);
  const productId = created.body.data.product._id;

  await api(app).patch(`/api/products/${productId}`)
    .send({ price: 20000 })
    .expect(400)
    .expect(({ body }) => assert.equal(body.error.code, 'VALIDATION_ERROR'));
});

test('image routes authenticate before parsing or calling the image provider', async () => {
  const { app, imageService } = setup();
  await attachImage(request(app).post('/api/products/64b000000000000000000001/image'))
    .expect(401);
  await request(app).delete('/api/products/64b000000000000000000001/image')
    .expect(401);
  assert.deepEqual(imageService.events, []);
});

test('image routes reject invalid IDs and enforce vendor ownership before upload', async () => {
  const { app, imageService } = setup();
  await attachImage(api(app).post('/api/products/not-an-id/image')).expect(400);

  const created = await api(app).post('/api/products').send(product()).expect(201);
  const productId = created.body.data.product._id;
  await attachImage(api(app, vendorTwoId).post(`/api/products/${productId}/image`))
    .expect(404)
    .expect(({ body }) => assert.equal(body.error.code, 'PRODUCT_NOT_FOUND'));
  await api(app, vendorTwoId).delete(`/api/products/${productId}/image`)
    .expect(404)
    .expect(({ body }) => assert.equal(body.error.code, 'PRODUCT_NOT_FOUND'));
  assert.deepEqual(imageService.events, []);
});

test('image upload requires one supported file within the configured size limit', async () => {
  const { app } = setup({ maxBytes: 128 });
  const created = await api(app).post('/api/products').send(product()).expect(201);
  const imagePath = `/api/products/${created.body.data.product._id}/image`;

  await api(app).post(imagePath)
    .field('publicId', 'attacker/supplied')
    .attach('image', pngSignature, { filename: 'product.png', contentType: 'image/png' })
    .expect(400)
    .expect(({ body }) => assert.equal(body.error.code, 'INVALID_UPLOAD'));
  await api(app).post(imagePath)
    .attach('image', pngSignature, { filename: 'first.png', contentType: 'image/png' })
    .attach('image', pngSignature, { filename: 'second.png', contentType: 'image/png' })
    .expect(400)
    .expect(({ body }) => assert.equal(body.error.code, 'INVALID_UPLOAD'));
  await api(app).post(imagePath).expect(400)
    .expect(({ body }) => assert.equal(body.error.code, 'IMAGE_REQUIRED'));
  await attachImage(api(app).post(imagePath), Buffer.from('not an image'))
    .expect(415)
    .expect(({ body }) => assert.equal(body.error.code, 'UNSUPPORTED_IMAGE_TYPE'));
  await attachImage(api(app).post(imagePath), Buffer.alloc(129))
    .expect(413)
    .expect(({ body }) => assert.equal(body.error.code, 'FILE_TOO_LARGE'));
});

test('upload stores server-created metadata and replacement queues old asset cleanup', async () => {
  const { app, productModel, cleanupJobModel, imageService } = setup();
  const created = await api(app).post('/api/products').send(product()).expect(201);
  const imagePath = `/api/products/${created.body.data.product._id}/image`;

  const first = await attachImage(api(app).post(imagePath)).expect(200);
  assert.equal(first.body.data.product.imageUrl, 'https://images.example/1.jpg');
  assert.equal('imagePublicId' in first.body.data.product, false);
  assert.equal(productModel.all()[0].imagePublicId, 'products/image-1');

  const replacement = await attachImage(api(app).post(imagePath)).expect(200);
  assert.equal(replacement.body.data.product.imageUrl, 'https://images.example/2.jpg');
  assert.equal(productModel.all()[0].imagePublicId, 'products/image-2');
  assert.deepEqual(cleanupJobModel.all().map((job) => job.publicId), [
    'products/image-1',
  ]);
  assert.deepEqual(imageService.events, ['upload:68', 'upload:68']);

  const worker = createCloudCleanupWorker({
    cleanupJobModel,
    imageService: imageService.service,
    logger: { error() {} },
  });
  await worker.processPending();
  assert.deepEqual(imageService.events, [
    'upload:68',
    'upload:68',
    'delete:products/image-1',
  ]);
  assert.equal(cleanupJobModel.all().length, 0);
});

test('image removal clears metadata and durably queues the asset for deletion', async () => {
  const { app, productModel, cleanupJobModel, imageService } = setup();
  const created = await api(app).post('/api/products').send(product()).expect(201);
  const productId = created.body.data.product._id;
  await attachImage(api(app).post(`/api/products/${productId}/image`)).expect(200);

  const response = await api(app).delete(`/api/products/${productId}/image`)
    .expect(200);
  assert.equal(response.body.data.product.imageUrl, undefined);
  assert.equal(productModel.all()[0].imageUrl, undefined);
  assert.equal(cleanupJobModel.all()[0].publicId, 'products/image-1');
  assert.deepEqual(imageService.events, ['upload:68']);
});

test('product deletion queues its image for cleanup', async () => {
  const { app, cleanupJobModel, imageService } = setup();
  const created = await api(app).post('/api/products').send(product()).expect(201);
  const productId = created.body.data.product._id;
  await attachImage(api(app).post(`/api/products/${productId}/image`)).expect(200);

  await api(app).delete(`/api/products/${productId}`).expect(204);
  assert.equal(cleanupJobModel.all()[0].publicId, 'products/image-1');
  assert.deepEqual(imageService.events, ['upload:68']);
});

test('Cloudinary upload failures are sanitized and do not persist image metadata', async () => {
  const { app, productModel, imageService } = setup();
  const created = await api(app).post('/api/products').send(product()).expect(201);
  imageService.uploadFailure = true;

  await attachImage(
    api(app).post(`/api/products/${created.body.data.product._id}/image`),
  )
    .expect(502)
    .expect(({ body }) => {
      assert.equal(body.error.code, 'IMAGE_UPLOAD_FAILED');
      assert.doesNotMatch(JSON.stringify(body), /provider credentials/);
    });
  assert.equal(productModel.all()[0].imageUrl, undefined);
  assert.equal(productModel.all()[0].imagePublicId, undefined);
});

test('database save failure compensates a successful upload and leaves product metadata unchanged', async () => {
  const { app, productModel, imageService } = setup();
  const created = await api(app).post('/api/products').send(product()).expect(201);
  productModel.failUpdates = true;

  await attachImage(
    api(app).post(`/api/products/${created.body.data.product._id}/image`),
  )
    .expect(500)
    .expect(({ body }) => {
      assert.equal(body.error.code, 'IMAGE_SAVE_FAILED');
      assert.doesNotMatch(JSON.stringify(body), /database connection details/);
    });
  assert.equal(productModel.all()[0].imageUrl, undefined);
  assert.deepEqual(imageService.events, [
    'upload:68',
    'delete:products/image-1',
  ]);
});

test('Cloudinary cleanup failures remain queued for retry without provider details in logs', async () => {
  const { app, cleanupJobModel, imageService } = setup();
  const created = await api(app).post('/api/products').send(product()).expect(201);
  const productId = created.body.data.product._id;
  await attachImage(api(app).post(`/api/products/${productId}/image`)).expect(200);
  await api(app).delete(`/api/products/${productId}/image`).expect(200);
  imageService.deleteFailure = true;

  const messages = [];
  const worker = createCloudCleanupWorker({
    cleanupJobModel,
    imageService: imageService.service,
    logger: { error: (message) => messages.push(message) },
  });
  await worker.processPending();

  assert.equal(cleanupJobModel.all()[0].attempts, 1);
  assert.match(messages[0], /details redacted/);
  assert.doesNotMatch(messages.join(' '), /provider credentials/);
});

test('Mongoose ObjectId validation supports the route ID format', () => {
  assert.equal(mongoose.Types.ObjectId.isValid(vendorOneId), true);
});
