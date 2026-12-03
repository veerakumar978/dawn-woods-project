const mongoose = require('mongoose');

const addressSchema = new mongoose.Schema({
  addressLine: { type: String, trim: true, maxlength: 200 },
  city: { type: String, trim: true, maxlength: 100 },
  state: { type: String, trim: true, maxlength: 100 },
  pinCode: { type: String, trim: true, maxlength: 12 },
  landmark: { type: String, trim: true, maxlength: 150 },
}, { _id: false });

const vendorSchema = new mongoose.Schema({
  ownerName: { type: String, required: true, trim: true, maxlength: 120 },
  businessName: { type: String, required: true, trim: true, maxlength: 160 },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    maxlength: 254,
  },
  mobileNumber: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    set: (value) => value.trim().replace(/[\s().-]/g, ''),
    maxlength: 16,
  },
  passwordHash: { type: String, required: true, select: false },
  refreshTokenHash: { type: String, select: false, default: undefined },
  businessType: { type: String, required: true, trim: true, maxlength: 100 },
  address: { type: addressSchema, default: () => ({}) },
  accountStatus: {
    type: String,
    enum: ['active', 'pending', 'suspended'],
    default: 'active',
    required: true,
  },
  role: { type: String, enum: ['vendor'], default: 'vendor', required: true },
}, {
  timestamps: true,
  toJSON: {
    transform(_document, result) {
      delete result.passwordHash;
      delete result.refreshTokenHash;
      delete result.__v;
      return result;
    },
  },
});

module.exports = mongoose.models.Vendor ||
  mongoose.model('Vendor', vendorSchema);
