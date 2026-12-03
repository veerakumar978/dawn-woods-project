const bcrypt = require('bcrypt');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { ApiError } = require('../utils/api-error');
const { normalizeMobileNumber } = require('../validators/auth-validator');

const BCRYPT_SALT_ROUNDS = 10;

function unauthorized(message = 'Authentication is required or the token is invalid.') {
  return new ApiError(401, 'UNAUTHORIZED', message);
}

function hashValue(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function matchesHash(value, storedHash) {
  if (typeof storedHash !== 'string' || !value) return false;
  const candidate = Buffer.from(hashValue(value), 'hex');
  const stored = Buffer.from(storedHash, 'hex');
  return candidate.length === stored.length && crypto.timingSafeEqual(candidate, stored);
}

function verifyToken(token, secret, type) {
  try {
    const payload = jwt.verify(token, secret);
    if (payload.type !== type || typeof payload.sub !== 'string') {
      throw unauthorized();
    }
    return payload;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw unauthorized();
  }
}

function createUnifiedAuthService({ userModel, config }) {
  function signTokens(user) {
    const subject = String(user._id);
    const accessToken = jwt.sign(
      { type: 'access', role: user.role },
      config.JWT_ACCESS_SECRET,
      { subject, expiresIn: config.JWT_ACCESS_EXPIRES_IN },
    );
    const refreshToken = jwt.sign(
      { type: 'refresh', role: user.role, jti: crypto.randomUUID() },
      config.JWT_REFRESH_SECRET,
      { subject, expiresIn: config.JWT_REFRESH_EXPIRES_IN },
    );
    return {
      accessToken,
      accessTokenExpiresIn: config.JWT_ACCESS_EXPIRES_IN,
      refreshToken,
      refreshTokenExpiresIn: config.JWT_REFRESH_EXPIRES_IN,
      tokenType: 'Bearer',
    };
  }

  async function findByIdentifier(identifier, selectExtra = '') {
    const clean = String(identifier || '').trim();
    const isEmail = clean.includes('@');
    const query = isEmail
      ? { email: clean.toLowerCase() }
      : { mobileNumber: normalizeMobileNumber(clean) };
    return userModel.findOne(query).select(selectExtra);
  }

  function ensureActiveAccount(user) {
    if (!user) throw unauthorized();
    if (user.accountStatus === 'pending_approval') {
      throw new ApiError(
        403,
        'ACCOUNT_PENDING_APPROVAL',
        'Your account is pending Admin approval. Please wait for verification.',
      );
    }
    if (user.accountStatus === 'blocked' || user.accountStatus === 'rejected') {
      throw new ApiError(
        403,
        'ACCOUNT_BLOCKED',
        user.statusReason || 'Your account has been suspended or rejected by Admin.',
      );
    }
  }

  async function createSession(user) {
    const tokens = signTokens(user);
    user.refreshTokenHash = hashValue(tokens.refreshToken);
    await user.save();
    return { user: user.toJSON(), tokens };
  }

  async function register(input) {
    const role = input.role || 'customer';
    if (!['customer', 'vendor', 'delivery'].includes(role)) {
      throw new ApiError(400, 'INVALID_ROLE', 'Self-registration is allowed for customer, vendor, or delivery roles only.');
    }

    const normalizedEmail = String(input.email).trim().toLowerCase();
    const normalizedMobile = normalizeMobileNumber(input.mobileNumber);

    const existing = await userModel.findOne({
      $or: [{ email: normalizedEmail }, { mobileNumber: normalizedMobile }],
    });
    if (existing) {
      throw new ApiError(409, 'DUPLICATE_USER', 'Email or mobile number is already registered.');
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);
    const requiresApproval = role === 'vendor' || role === 'delivery';
    const accountStatus = requiresApproval ? 'pending_approval' : 'active';

    const doc = {
      name: input.name,
      email: normalizedEmail,
      mobileNumber: normalizedMobile,
      passwordHash,
      role,
      accountStatus,
    };

    if (role === 'vendor') {
      doc.vendorProfile = {
        businessName: input.businessName || `${input.name} Woodcraft`,
        businessType: input.businessType || 'Woodcraft Workshop',
        specialty: input.specialty || 'Handcrafted Wooden Furniture',
        location: input.location || (input.address?.city ? `${input.address.city}, ${input.address.state || ''}`.trim() : 'Tirupati, AP'),
        address: input.address || {},
        gstNumber: input.gstNumber || '',
        panNumber: input.panNumber || '',
        bankDetails: input.bankDetails || {},
        kycDocuments: input.kycDocuments || {},
        kycStatus: 'pending_review',
        commissionRate: 15,
      };
    } else if (role === 'delivery') {
      doc.deliveryProfile = {
        vehicleType: input.vehicleType || 'Mini Truck',
        vehicleNumber: input.vehicleNumber || '',
        drivingLicenseNumber: input.drivingLicenseNumber || '',
        capacity: input.capacity || '500 kg',
        coverageRegion: input.coverageRegion || 'Tirupati & Surrounding Hubs',
      };
    }

    const user = await userModel.create(doc);
    if (requiresApproval) {
      return {
        user: user.toJSON(),
        requiresApproval: true,
        message: 'Registration submitted! Your account is awaiting Admin approval.',
      };
    }

    const session = await createSession(user);
    return { ...session, requiresApproval: false };
  }

  async function login({ identifier, password }) {
    const user = await findByIdentifier(identifier, '+passwordHash +refreshTokenHash');
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email/mobile number or password.');
    }
    ensureActiveAccount(user);
    return createSession(user);
  }

  async function requestOtp({ identifier }) {
    const user = await findByIdentifier(identifier);
    if (!user) {
      throw new ApiError(404, 'USER_NOT_FOUND', 'No account found with that email or mobile number.');
    }
    const otp = config.NODE_ENV === 'production'
      ? String(Math.floor(100000 + Math.random() * 900000))
      : '123456';
    user.otpCode = hashValue(otp);
    user.otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await user.save();

    if (config.NODE_ENV !== 'production') {
      console.info(`[DEV OTP] ${user.email} (${user.mobileNumber}) -> ${otp}`);
    }

    return {
      sent: true,
      expiresInSeconds: 600,
      ...(config.NODE_ENV !== 'production' ? { devOtp: otp } : {}),
    };
  }

  async function verifyOtp({ identifier, otp }) {
    const user = await findByIdentifier(identifier, '+otpCode +otpExpiresAt +refreshTokenHash');
    if (!user || !user.otpCode || !user.otpExpiresAt || user.otpExpiresAt < new Date()) {
      throw new ApiError(401, 'INVALID_OTP', 'OTP is invalid or has expired.');
    }
    if (!matchesHash(otp, user.otpCode)) {
      throw new ApiError(401, 'INVALID_OTP', 'OTP is invalid or has expired.');
    }
    user.otpCode = undefined;
    user.otpExpiresAt = undefined;
    ensureActiveAccount(user);
    return createSession(user);
  }

  async function refresh(refreshToken) {
    const payload = verifyToken(refreshToken, config.JWT_REFRESH_SECRET, 'refresh');
    const user = await userModel.findById(payload.sub).select('+refreshTokenHash');
    if (!user || !matchesHash(refreshToken, user.refreshTokenHash)) {
      throw unauthorized();
    }
    ensureActiveAccount(user);
    const tokens = signTokens(user);
    const updated = await userModel.findOneAndUpdate(
      { _id: user._id, refreshTokenHash: user.refreshTokenHash },
      { $set: { refreshTokenHash: hashValue(tokens.refreshToken) } },
      { new: true },
    );
    if (!updated) throw unauthorized();
    return { user: updated.toJSON(), tokens };
  }

  async function logout(refreshToken) {
    if (!refreshToken) return;
    try {
      const payload = verifyToken(refreshToken, config.JWT_REFRESH_SECRET, 'refresh');
      const user = await userModel.findById(payload.sub).select('+refreshTokenHash');
      if (user && matchesHash(refreshToken, user.refreshTokenHash)) {
        await userModel.findOneAndUpdate(
          { _id: user._id, refreshTokenHash: user.refreshTokenHash },
          { $unset: { refreshTokenHash: 1 } },
        );
      }
    } catch {
      // Logout is idempotent
    }
  }

  async function authenticate(accessToken) {
    const payload = verifyToken(accessToken, config.JWT_ACCESS_SECRET, 'access');
    const user = await userModel.findById(payload.sub);
    ensureActiveAccount(user);
    return user;
  }

  async function updateProfile(userId, updates) {
    const user = await userModel.findById(userId);
    ensureActiveAccount(user);
    if (updates.name) user.name = updates.name;
    if (updates.gstNumber !== undefined && user.role === 'customer') {
      user.customerProfile.gstNumber = updates.gstNumber;
    }
    await user.save();
    return user.toJSON();
  }

  return {
    authenticate,
    login,
    logout,
    refresh,
    register,
    requestOtp,
    updateProfile,
    verifyOtp,
  };
}

module.exports = { createUnifiedAuthService };
