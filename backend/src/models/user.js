const mongoose = require('mongoose');

const USER_ROLES = Object.freeze(['customer', 'vendor', 'delivery', 'admin']);
const ACCOUNT_STATUSES = Object.freeze([
  'pending_approval',
  'active',
  'blocked',
  'rejected',
]);

const savedAddressSchema = new mongoose.Schema({
  label: { type: String, trim: true, maxlength: 40, default: 'Home' },
  recipientName: { type: String, required: true, trim: true, maxlength: 120 },
  phone: { type: String, required: true, trim: true, maxlength: 32 },
  addressLine: { type: String, required: true, trim: true, maxlength: 200 },
  city: { type: String, required: true, trim: true, maxlength: 100 },
  state: { type: String, required: true, trim: true, maxlength: 100 },
  postalCode: { type: String, required: true, trim: true, maxlength: 16 },
  country: { type: String, trim: true, maxlength: 80, default: 'India' },
  landmark: { type: String, trim: true, maxlength: 150 },
  lat: { type: Number },
  lng: { type: Number },
  isDefault: { type: Boolean, default: false },
});

const vendorProfileSchema = new mongoose.Schema({
  businessName: { type: String, trim: true, maxlength: 160 },
  businessType: { type: String, trim: true, maxlength: 100, default: 'Woodcraft Workshop' },
  specialty: { type: String, trim: true, maxlength: 200 },
  location: { type: String, trim: true, maxlength: 200 },
  address: {
    addressLine: { type: String, trim: true, maxlength: 200 },
    city: { type: String, trim: true, maxlength: 100 },
    state: { type: String, trim: true, maxlength: 100 },
    pinCode: { type: String, trim: true, maxlength: 12 },
    landmark: { type: String, trim: true, maxlength: 150 },
  },
  gstNumber: { type: String, trim: true, maxlength: 32 },
  panNumber: { type: String, trim: true, maxlength: 20 },
  bankDetails: {
    accountHolder: { type: String, trim: true, maxlength: 120 },
    accountNumber: { type: String, trim: true, maxlength: 40 },
    ifsc: { type: String, trim: true, maxlength: 20 },
    bankName: { type: String, trim: true, maxlength: 120 },
  },
  kycDocuments: {
    aadhaarDoc: { type: String, trim: true, maxlength: 512 },
    panDoc: { type: String, trim: true, maxlength: 512 },
    gstDoc: { type: String, trim: true, maxlength: 512 },
    workshopPhoto: { type: String, trim: true, maxlength: 512 },
  },
  kycStatus: {
    type: String,
    enum: ['pending_review', 'approved', 'rejected'],
    default: 'pending_review',
  },
  commissionRate: { type: Number, min: 0, max: 100, default: 15 },
  payoutFrozen: { type: Boolean, default: false },
  qualityScore: { type: Number, min: 0, max: 100, default: 95 },
  rating: { type: Number, min: 0, max: 5, default: 4.8 },
}, { _id: false });

const deliveryProfileSchema = new mongoose.Schema({
  vehicleType: { type: String, trim: true, maxlength: 120, default: 'Mini Truck (Tata Ace)' },
  vehicleNumber: { type: String, trim: true, maxlength: 32 },
  drivingLicenseNumber: { type: String, trim: true, maxlength: 40 },
  capacity: { type: String, trim: true, maxlength: 80, default: '500 kg' },
  coverageRegion: { type: String, trim: true, maxlength: 120, default: 'Tirupati & Surrounding Hubs' },
  isOnline: { type: Boolean, default: true },
  rating: { type: Number, min: 0, max: 5, default: 4.9 },
  totalDeliveries: { type: Number, min: 0, default: 0 },
  todayEarningsPaise: { type: Number, min: 0, default: 0 },
  walletBalancePaise: { type: Number, min: 0, default: 0 },
  currentLocation: {
    lat: { type: Number, default: 13.6288 },
    lng: { type: Number, default: 79.4192 },
    address: { type: String, trim: true, default: 'Dawn Woods Central Hub, Tirupati' },
  },
}, { _id: false });

const customerProfileSchema = new mongoose.Schema({
  membershipTier: { type: String, trim: true, default: 'Gold Member' },
  rewardPoints: { type: Number, min: 0, default: 100 },
  gstNumber: { type: String, trim: true, maxlength: 32 },
  addresses: { type: [savedAddressSchema], default: [] },
  wishlistProductIds: { type: [mongoose.Schema.Types.ObjectId], default: [] },
}, { _id: false });

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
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
    set: (v) => String(v || '').trim().replace(/[\s().-]/g, ''),
    maxlength: 16,
  },
  passwordHash: { type: String, required: true, select: false },
  refreshTokenHash: { type: String, select: false, default: undefined },
  otpCode: { type: String, select: false, default: undefined },
  otpExpiresAt: { type: Date, select: false, default: undefined },
  role: { type: String, enum: USER_ROLES, required: true, index: true },
  accountStatus: {
    type: String,
    enum: ACCOUNT_STATUSES,
    required: true,
    default: 'active',
    index: true,
  },
  statusReason: { type: String, trim: true, maxlength: 500 },
  customerProfile: { type: customerProfileSchema, default: () => ({}) },
  vendorProfile: { type: vendorProfileSchema, default: () => ({}) },
  deliveryProfile: { type: deliveryProfileSchema, default: () => ({}) },
}, {
  timestamps: true,
  collection: 'marketplace_users',
  toJSON: {
    transform(_doc, ret) {
      delete ret.passwordHash;
      delete ret.refreshTokenHash;
      delete ret.otpCode;
      delete ret.otpExpiresAt;
      delete ret.__v;
      return ret;
    },
  },
});

module.exports = {
  User: mongoose.models.MarketplaceUser || mongoose.model('MarketplaceUser', userSchema),
  USER_ROLES,
  ACCOUNT_STATUSES,
};
