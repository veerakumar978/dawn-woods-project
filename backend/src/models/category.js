const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 100 },
  icon: { type: String, trim: true, maxlength: 32, default: '🪵' },
  description: { type: String, trim: true, maxlength: 500, default: '' },
  imageUrl: { type: String, trim: true, maxlength: 2048 },
  sortOrder: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
}, {
  timestamps: true,
  collection: 'marketplace_categories',
  toJSON: {
    transform(_doc, ret) {
      delete ret.__v;
      return ret;
    },
  },
});

module.exports = mongoose.models.Category || mongoose.model('Category', categorySchema);
