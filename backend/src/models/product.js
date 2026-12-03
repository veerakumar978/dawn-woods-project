const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    required: true,
    index: true,
  },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  category: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, required: true, trim: true, maxlength: 5000 },
  price: { type: Number, required: true, min: 0 },
  discountPrice: { type: Number, min: 0 },
  stockQuantity: { type: Number, required: true, min: 0, validate: Number.isInteger },
  lowStockThreshold: {
    type: Number,
    required: true,
    min: 0,
    validate: Number.isInteger,
    default: 3,
  },
  isAvailable: { type: Boolean, required: true, default: true },
  material: { type: String, trim: true, maxlength: 160 },
  dimensions: { type: String, trim: true, maxlength: 200 },
  imageUrl: { type: String, trim: true, maxlength: 2048 },
  imagePublicId: { type: String, trim: true, maxlength: 512 },
}, {
  timestamps: true,
  toJSON: {
    transform(_document, result) {
      delete result.__v;
      delete result.imagePublicId;
      return result;
    },
  },
});

productSchema.index({ vendorId: 1, createdAt: -1 });
productSchema.index({ vendorId: 1, category: 1, createdAt: -1 });

module.exports = mongoose.models.Product ||
  mongoose.model('Product', productSchema);
