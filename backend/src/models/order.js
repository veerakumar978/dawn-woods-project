const mongoose = require('mongoose');

const ORDER_STATUSES = Object.freeze([
  'pending',
  'accepted',
  'inProduction',
  'readyForDelivery',
  'completed',
  'rejected',
  'cancelled',
]);

const customerSnapshotSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  phone: { type: String, required: true, trim: true, maxlength: 32 },
  email: { type: String, trim: true, lowercase: true, maxlength: 254 },
}, { _id: false });

const deliveryAddressSnapshotSchema = new mongoose.Schema({
  recipientName: { type: String, required: true, trim: true, maxlength: 120 },
  phone: { type: String, required: true, trim: true, maxlength: 32 },
  addressLine: { type: String, required: true, trim: true, maxlength: 200 },
  city: { type: String, required: true, trim: true, maxlength: 100 },
  state: { type: String, required: true, trim: true, maxlength: 100 },
  postalCode: { type: String, required: true, trim: true, maxlength: 16 },
  country: { type: String, required: true, trim: true, maxlength: 80, default: 'India' },
  landmark: { type: String, trim: true, maxlength: 150 },
}, { _id: false });

const orderItemSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
  },
  productName: { type: String, required: true, trim: true, maxlength: 160 },
  imageUrl: { type: String, trim: true, maxlength: 2048 },
  quantity: { type: Number, required: true, min: 1, validate: Number.isInteger },
  unitPricePaise: {
    type: Number,
    required: true,
    min: 0,
    validate: Number.isSafeInteger,
  },
  lineTotalPaise: {
    type: Number,
    required: true,
    min: 0,
    validate: Number.isSafeInteger,
  },
  inventoryState: {
    type: String,
    enum: ['none', 'reserved', 'restocked', 'consumed'],
    default: 'none',
    required: true,
  },
}, { _id: false });

const statusHistorySchema = new mongoose.Schema({
  fromStatus: { type: String, enum: [...ORDER_STATUSES, null], default: null },
  toStatus: { type: String, enum: ORDER_STATUSES, required: true },
  actorType: {
    type: String,
    enum: ['customer', 'vendor', 'system'],
    required: true,
  },
  actorId: { type: mongoose.Schema.Types.ObjectId },
  reason: { type: String, trim: true, maxlength: 500 },
  changedAt: { type: Date, required: true, default: Date.now },
}, { _id: false });

const orderSchema = new mongoose.Schema({
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    required: true,
  },
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true,
  },
  orderNumber: { type: String, required: true, trim: true, maxlength: 40 },
  checkoutId: { type: String, required: true, trim: true, maxlength: 80 },
  customerSnapshot: { type: customerSnapshotSchema, required: true },
  deliveryAddressSnapshot: {
    type: deliveryAddressSnapshotSchema,
    required: true,
  },
  items: {
    type: [orderItemSchema],
    required: true,
    validate: {
      validator: (items) => items.length > 0,
      message: 'An order must contain at least one item.',
    },
  },
  currency: { type: String, required: true, enum: ['INR'], default: 'INR' },
  subtotalPaise: {
    type: Number,
    required: true,
    min: 0,
    validate: Number.isSafeInteger,
  },
  deliveryFeePaise: {
    type: Number,
    required: true,
    min: 0,
    default: 0,
    validate: Number.isSafeInteger,
  },
  taxPaise: {
    type: Number,
    required: true,
    min: 0,
    default: 0,
    validate: Number.isSafeInteger,
  },
  totalPaise: {
    type: Number,
    required: true,
    min: 0,
    validate: Number.isSafeInteger,
  },
  status: {
    type: String,
    enum: ORDER_STATUSES,
    required: true,
    default: 'pending',
  },
  statusHistory: { type: [statusHistorySchema], default: [] },
  version: { type: Number, required: true, min: 0, default: 0, validate: Number.isInteger },
  idempotencyKey: {
    type: String,
    trim: true,
    maxlength: 128,
    select: false,
  },
  requestHash: {
    type: String,
    match: /^[a-f\d]{64}$/i,
    select: false,
  },
}, {
  timestamps: true,
  toJSON: {
    transform(_document, result) {
      delete result.__v;
      delete result.customerId;
      delete result.idempotencyKey;
      delete result.requestHash;
      return result;
    },
  },
});

orderSchema.index({ vendorId: 1, createdAt: -1 });
orderSchema.index({ vendorId: 1, status: 1, createdAt: -1 });
orderSchema.index({ customerId: 1, createdAt: -1 });
orderSchema.index({ orderNumber: 1 }, { unique: true });
orderSchema.index({ checkoutId: 1 });
orderSchema.index(
  { customerId: 1, idempotencyKey: 1, vendorId: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  },
);

module.exports = mongoose.models.Order || mongoose.model('Order', orderSchema);
module.exports.ORDER_STATUSES = ORDER_STATUSES;
