const mongoose = require('mongoose');

const PRODUCT_APPROVAL_STATUSES = Object.freeze([
  'pending_review',
  'approved',
  'rejected',
  'suspended',
]);

const colorSwatchSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  colorHex: { type: String, required: true, trim: true, maxlength: 16 },
}, { _id: false });

const marketplaceProductSchema = new mongoose.Schema({
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MarketplaceUser',
    required: true,
    index: true,
  },
  vendorName: { type: String, trim: true, maxlength: 160, default: 'Dawn Woods Artisan' },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  category: { type: String, required: true, trim: true, maxlength: 100, index: true },
  categoryName: { type: String, trim: true, maxlength: 100 },
  description: { type: String, required: true, trim: true, maxlength: 5000 },
  price: { type: Number, required: true, min: 0 },
  discountPrice: { type: Number, min: 0 },
  stockQuantity: { type: Number, required: true, min: 0, validate: Number.isInteger },
  lowStockThreshold: { type: Number, required: true, min: 0, validate: Number.isInteger, default: 3 },
  isAvailable: { type: Boolean, required: true, default: true },
  material: { type: String, trim: true, maxlength: 160, default: 'Seasoned Teakwood' },
  finish: { type: String, trim: true, maxlength: 120, default: 'Natural Matte Polish' },
  dimensions: { type: String, trim: true, maxlength: 200 },
  weightKg: { type: Number, min: 0, default: 25 },
  warranty: { type: String, trim: true, maxlength: 160, default: '5 Years Structural & Termite Warranty' },
  deliveryEstimate: { type: String, trim: true, maxlength: 120, default: '3 - 5 business days' },
  colors: { type: [colorSwatchSchema], default: [] },
  imageUrl: { type: String, trim: true, maxlength: 2048 },
  imagePublicId: { type: String, trim: true, maxlength: 512 },
  customizable: { type: Boolean, default: true },
  isFeatured: { type: Boolean, default: false },
  isNewArrival: { type: Boolean, default: true },
  isBestSeller: { type: Boolean, default: false },
  approvalStatus: {
    type: String,
    enum: PRODUCT_APPROVAL_STATUSES,
    default: 'pending_review',
    index: true,
  },
  rejectionReason: { type: String, trim: true, maxlength: 500 },
  rating: { type: Number, min: 0, max: 5, default: 4.8 },
  reviewCount: { type: Number, min: 0, default: 0 },
}, {
  timestamps: true,
  collection: 'marketplace_products',
  toJSON: {
    transform(_doc, ret) {
      delete ret.__v;
      delete ret.imagePublicId;
      return ret;
    },
  },
});

marketplaceProductSchema.index({ approvalStatus: 1, isAvailable: 1, category: 1 });
marketplaceProductSchema.index({ vendorId: 1, createdAt: -1 });

module.exports = {
  MarketplaceProduct: mongoose.models.MarketplaceProduct ||
    mongoose.model('MarketplaceProduct', marketplaceProductSchema),
  PRODUCT_APPROVAL_STATUSES,
};
