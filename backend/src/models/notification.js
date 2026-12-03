const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MarketplaceUser',
    required: true,
    index: true,
  },
  role: { type: String, enum: ['customer', 'vendor', 'delivery', 'admin'], required: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  body: { type: String, required: true, trim: true, maxlength: 500 },
  type: { type: String, trim: true, maxlength: 60, default: 'order' },
  referenceId: { type: String, trim: true, maxlength: 80 },
  isRead: { type: Boolean, default: false },
}, {
  timestamps: true,
  collection: 'marketplace_notifications',
  toJSON: { transform(_doc, ret) { delete ret.__v; return ret; } },
});

module.exports = mongoose.models.Notification ||
  mongoose.model('Notification', notificationSchema);
