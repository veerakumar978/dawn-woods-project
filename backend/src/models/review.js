const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MarketplaceProduct',
    required: true,
    index: true,
  },
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'MarketplaceOrder' },
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MarketplaceUser',
    required: true,
  },
  customerName: { type: String, required: true, trim: true, maxlength: 120 },
  rating: { type: Number, required: true, min: 1, max: 5 },
  vendorRating: { type: Number, min: 1, max: 5, default: 5 },
  deliveryRating: { type: Number, min: 1, max: 5, default: 5 },
  comment: { type: String, trim: true, maxlength: 2000, default: '' },
  images: { type: [String], default: [] },
  status: { type: String, enum: ['approved', 'pending', 'rejected'], default: 'approved' },
}, {
  timestamps: true,
  collection: 'marketplace_reviews',
  toJSON: { transform(_doc, ret) { delete ret.__v; return ret; } },
});

module.exports = mongoose.models.Review || mongoose.model('Review', reviewSchema);
