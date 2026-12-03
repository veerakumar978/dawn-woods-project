const mongoose = require('mongoose');

const couponSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 40 },
  discountType: { type: String, enum: ['percentage', 'fixed'], required: true },
  discountValue: { type: Number, required: true, min: 1 },
  minOrderPaise: { type: Number, default: 0, min: 0 },
  maxDiscountPaise: { type: Number, default: 500000, min: 0 },
  expiresAt: { type: Date, required: true },
  usageLimit: { type: Number, default: 1000, min: 1 },
  usageCount: { type: Number, default: 0, min: 0 },
  isActive: { type: Boolean, default: true },
}, {
  timestamps: true,
  collection: 'marketplace_coupons',
  toJSON: { transform(_doc, ret) { delete ret.__v; return ret; } },
});

module.exports = mongoose.models.Coupon || mongoose.model('Coupon', couponSchema);
