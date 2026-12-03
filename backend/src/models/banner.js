const mongoose = require('mongoose');

const bannerSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 140 },
  subtitle: { type: String, trim: true, maxlength: 300, default: '' },
  badge: { type: String, trim: true, maxlength: 40, default: 'FEATURED' },
  couponCode: { type: String, trim: true, uppercase: true, maxlength: 40 },
  gradientStart: { type: String, trim: true, default: '#173D2E' },
  gradientEnd: { type: String, trim: true, default: '#2B5B46' },
  imageUrl: { type: String, trim: true, maxlength: 2048 },
  sortOrder: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
}, {
  timestamps: true,
  collection: 'marketplace_banners',
  toJSON: { transform(_doc, ret) { delete ret.__v; return ret; } },
});

module.exports = mongoose.models.Banner || mongoose.model('Banner', bannerSchema);
