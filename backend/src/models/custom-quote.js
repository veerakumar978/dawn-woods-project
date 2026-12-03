const mongoose = require('mongoose');

const customQuoteSchema = new mongoose.Schema({
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MarketplaceUser',
    required: true,
    index: true,
  },
  customerName: { type: String, required: true, trim: true, maxlength: 120 },
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MarketplaceUser',
    default: null,
    index: true,
  },
  vendorName: { type: String, trim: true, maxlength: 160 },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  category: { type: String, required: true, trim: true, maxlength: 100 },
  woodMaterial: { type: String, required: true, trim: true, maxlength: 120 },
  dimensions: { type: String, required: true, trim: true, maxlength: 160 },
  finish: { type: String, trim: true, maxlength: 120, default: 'Natural Matte' },
  fabric: { type: String, trim: true, maxlength: 120 },
  notes: { type: String, trim: true, maxlength: 2000 },
  referenceImageUrl: { type: String, trim: true, maxlength: 2048 },
  estimatedPricePaise: { type: Number, default: 0, min: 0 },
  quotedPricePaise: { type: Number, default: null, min: 0 },
  vendorNotes: { type: String, trim: true, maxlength: 1000 },
  status: {
    type: String,
    enum: ['requested', 'quoted', 'accepted', 'rejected', 'converted_to_order'],
    default: 'requested',
    index: true,
  },
  convertedOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'MarketplaceOrder', default: null },
}, {
  timestamps: true,
  collection: 'marketplace_custom_quotes',
  toJSON: { transform(_doc, ret) { delete ret.__v; return ret; } },
});

module.exports = mongoose.models.CustomQuote || mongoose.model('CustomQuote', customQuoteSchema);
