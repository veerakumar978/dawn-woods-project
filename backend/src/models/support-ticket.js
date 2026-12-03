const mongoose = require('mongoose');

const supportTicketSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MarketplaceUser',
    required: true,
    index: true,
  },
  userName: { type: String, required: true, trim: true, maxlength: 120 },
  userRole: { type: String, enum: ['customer', 'vendor', 'delivery'], required: true },
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'MarketplaceOrder', default: null },
  orderNumber: { type: String, trim: true, maxlength: 40 },
  category: { type: String, trim: true, maxlength: 80, default: 'Order Support' },
  subject: { type: String, required: true, trim: true, maxlength: 200 },
  message: { type: String, required: true, trim: true, maxlength: 3000 },
  status: { type: String, enum: ['open', 'in_progress', 'resolved'], default: 'open', index: true },
  adminReply: { type: String, trim: true, maxlength: 3000 },
}, {
  timestamps: true,
  collection: 'marketplace_support_tickets',
  toJSON: { transform(_doc, ret) { delete ret.__v; return ret; } },
});

module.exports = mongoose.models.SupportTicket ||
  mongoose.model('SupportTicket', supportTicketSchema);
