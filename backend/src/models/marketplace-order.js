const mongoose = require('mongoose');

const UNIFIED_ORDER_STATUSES = Object.freeze([
  'order_placed',
  'vendor_accepted',
  'preparing',
  'ready_for_pickup',
  'received_by_admin',
  'out_for_delivery',
  'delivered',
  'rejected',
  'cancelled',
]);

const customSpecsSchema = new mongoose.Schema({
  woodMaterial: { type: String, trim: true, maxlength: 120 },
  woodMultiplier: { type: Number, min: 0.1, max: 20 },
  dimensions: { type: String, trim: true, maxlength: 120 },
  polishFinish: { type: String, trim: true, maxlength: 120 },
  fabric: { type: String, trim: true, maxlength: 120 },
  designNotes: { type: String, trim: true, maxlength: 1000 },
  referenceImageUrl: { type: String, trim: true, maxlength: 2048 },
}, { _id: false });

const orderLineSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MarketplaceProduct',
    required: true,
  },
  productName: { type: String, required: true, trim: true, maxlength: 160 },
  imageUrl: { type: String, trim: true, maxlength: 2048 },
  quantity: { type: Number, required: true, min: 1, validate: Number.isInteger },
  unitPricePaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  lineTotalPaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  selectedColor: { type: String, trim: true, maxlength: 60 },
  dimensions: { type: String, trim: true, maxlength: 120 },
  weightKg: { type: Number, min: 0, default: 20 },
  isFragile: { type: Boolean, default: true },
  handlingNotes: { type: String, trim: true, maxlength: 400 },
  customSpecs: { type: customSpecsSchema },
  inventoryState: {
    type: String,
    enum: ['none', 'reserved', 'restocked', 'consumed'],
    default: 'reserved',
    required: true,
  },
}, { _id: false });

const statusEventSchema = new mongoose.Schema({
  fromStatus: { type: String, enum: [...UNIFIED_ORDER_STATUSES, null], default: null },
  toStatus: { type: String, enum: UNIFIED_ORDER_STATUSES, required: true },
  actorType: { type: String, enum: ['customer', 'vendor', 'delivery', 'admin', 'system'], required: true },
  actorId: { type: mongoose.Schema.Types.ObjectId },
  actorName: { type: String, trim: true, maxlength: 120 },
  note: { type: String, trim: true, maxlength: 500 },
  changedAt: { type: Date, required: true, default: Date.now },
}, { _id: false });

const marketplaceOrderSchema = new mongoose.Schema({
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MarketplaceUser',
    required: true,
    index: true,
  },
  vendorName: { type: String, trim: true, maxlength: 160 },
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MarketplaceUser',
    required: true,
    index: true,
  },
  deliveryPartnerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MarketplaceUser',
    default: null,
    index: true,
  },
  deliveryPartnerName: { type: String, trim: true, maxlength: 120 },
  orderNumber: { type: String, required: true, unique: true, trim: true, maxlength: 40 },
  checkoutId: { type: String, required: true, trim: true, maxlength: 80, index: true },
  orderType: { type: String, enum: ['standard', 'custom_studio'], default: 'standard' },
  customerSnapshot: {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 32 },
    email: { type: String, trim: true, maxlength: 254 },
  },
  deliveryAddressSnapshot: {
    recipientName: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 32 },
    addressLine: { type: String, required: true, trim: true, maxlength: 200 },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    state: { type: String, required: true, trim: true, maxlength: 100 },
    postalCode: { type: String, required: true, trim: true, maxlength: 16 },
    country: { type: String, trim: true, default: 'India' },
    landmark: { type: String, trim: true, maxlength: 150 },
    lat: { type: Number, default: 13.6288 },
    lng: { type: Number, default: 79.4192 },
  },
  pickupHub: {
    name: { type: String, trim: true, default: 'Dawn Woods Central Fulfilment Hub, Tirupati' },
    address: { type: String, trim: true, default: 'Renigunta Road, Tirupati, Andhra Pradesh' },
    phone: { type: String, trim: true, default: '+91 9666317749' },
    lat: { type: Number, default: 13.6355 },
    lng: { type: Number, default: 79.4420 },
  },
  items: { type: [orderLineSchema], required: true },
  currency: { type: String, enum: ['INR'], default: 'INR' },
  subtotalPaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  discountPaise: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  couponCode: { type: String, trim: true, maxlength: 40 },
  deliveryFeePaise: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  taxPaise: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  totalPaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  paidPaise: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  balanceDuePaise: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  payment: {
    method: { type: String, enum: ['cod', 'upi', 'card', 'netbanking', 'partial'], default: 'cod' },
    status: { type: String, enum: ['pending', 'partial', 'paid', 'refunded'], default: 'pending' },
    transactionId: { type: String, trim: true, maxlength: 120 },
  },
  commissionRate: { type: Number, default: 15, min: 0, max: 100 },
  platformCommissionPaise: { type: Number, default: 0, min: 0 },
  vendorPayoutPaise: { type: Number, default: 0, min: 0 },
  deliveryPayout: {
    baseFeePaise: { type: Number, default: 35000 },
    heavyItemBonusPaise: { type: Number, default: 15000 },
    distanceBonusPaise: { type: Number, default: 10000 },
    totalPaise: { type: Number, default: 60000 },
  },
  deliverySlot: { type: String, trim: true, default: 'Standard White-Glove (3-5 Days)' },
  deliveryNotes: { type: String, trim: true, maxlength: 500 },
  deliveryOtp: { type: String, trim: true, maxlength: 8 },
  deliveryProofUrl: { type: String, trim: true, maxlength: 2048 },
  expectedCompletionDate: { type: Date },
  deliveredAt: { type: Date },
  status: {
    type: String,
    enum: UNIFIED_ORDER_STATUSES,
    required: true,
    default: 'order_placed',
    index: true,
  },
  statusHistory: { type: [statusEventSchema], default: [] },
  version: { type: Number, default: 0, min: 0, validate: Number.isInteger },
}, {
  timestamps: true,
  collection: 'marketplace_orders',
  toJSON: {
    transform(_doc, ret) {
      delete ret.__v;
      return ret;
    },
  },
});

module.exports = {
  MarketplaceOrder: mongoose.models.MarketplaceOrder ||
    mongoose.model('MarketplaceOrder', marketplaceOrderSchema),
  UNIFIED_ORDER_STATUSES,
};
