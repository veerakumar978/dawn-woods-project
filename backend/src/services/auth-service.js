const bcrypt = require('bcrypt');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { ApiError } = require('../utils/api-error');
const { normalizeMobileNumber } = require('../validators/auth-validator');

const BCRYPT_SALT_ROUNDS = 12;

function unauthorized() {
  return new ApiError(401, 'UNAUTHORIZED', 'Authentication is required or the token is invalid.');
}

function hashRefreshToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function matchesRefreshToken(token, storedHash) {
  if (typeof storedHash !== 'string') return false;
  const candidate = Buffer.from(hashRefreshToken(token), 'hex');
  const stored = Buffer.from(storedHash, 'hex');
  return candidate.length === stored.length &&
    crypto.timingSafeEqual(candidate, stored);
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

function createAuthService({ vendorModel, config }) {
  function signTokens(vendorId) {
    const subject = String(vendorId);
    const accessToken = jwt.sign(
      { type: 'access', role: 'vendor' },
      config.JWT_ACCESS_SECRET,
      { subject, expiresIn: config.JWT_ACCESS_EXPIRES_IN },
    );
    const refreshToken = jwt.sign(
      { type: 'refresh', jti: crypto.randomUUID() },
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

  async function findVendorById(id, selection = '') {
    return vendorModel.findById(id).select(selection);
  }

  async function createSession(vendor) {
    const tokens = signTokens(vendor._id);
    vendor.refreshTokenHash = hashRefreshToken(tokens.refreshToken);
    await vendor.save();
    return { vendor: vendor.toJSON(), tokens };
  }

  async function register(input) {
    const existing = await vendorModel.findOne({
      $or: [{ email: input.email }, { mobileNumber: input.mobileNumber }],
    });
    if (existing) {
      throw new ApiError(409, 'DUPLICATE_VENDOR', 'Email or mobile number is already registered.');
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);
    try {
      const vendor = await vendorModel.create({
        ownerName: input.ownerName,
        businessName: input.businessName,
        email: input.email,
        mobileNumber: input.mobileNumber,
        passwordHash,
        businessType: input.businessType,
        address: input.address,
        accountStatus: 'active',
        role: 'vendor',
      });
      return createSession(vendor);
    } catch (error) {
      if (error && error.code === 11000) {
        const key = Object.keys(error.keyPattern || error.keyValue || {})[0];
        const field = key === 'email' ? 'email' : key === 'mobileNumber'
          ? 'mobile number'
          : 'email or mobile number';
        throw new ApiError(409, 'DUPLICATE_VENDOR', `This ${field} is already registered.`);
      }
      throw error;
    }
  }

  async function login({ identifier, password }) {
    const normalizedEmail = identifier.includes('@')
      ? identifier.toLowerCase()
      : null;
    const normalizedMobile = normalizedEmail ? null : normalizeMobileNumber(identifier);
    const vendor = await vendorModel.findOne({
      $or: [
        ...(normalizedEmail ? [{ email: normalizedEmail }] : []),
        ...(normalizedMobile ? [{ mobileNumber: normalizedMobile }] : []),
      ],
    }).select('+passwordHash +refreshTokenHash');

    if (!vendor || vendor.accountStatus !== 'active' ||
        !await bcrypt.compare(password, vendor.passwordHash)) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email/mobile number or password.');
    }
    return createSession(vendor);
  }

  async function refresh(refreshToken) {
    const payload = verifyToken(refreshToken, config.JWT_REFRESH_SECRET, 'refresh');
    const vendor = await findVendorById(payload.sub, '+refreshTokenHash');
    if (!vendor || vendor.accountStatus !== 'active' ||
        !matchesRefreshToken(refreshToken, vendor.refreshTokenHash)) {
      throw unauthorized();
    }

    const tokens = signTokens(vendor._id);
    const updatedVendor = await vendorModel.findOneAndUpdate(
      {
        _id: vendor._id,
        refreshTokenHash: vendor.refreshTokenHash,
      },
      { $set: { refreshTokenHash: hashRefreshToken(tokens.refreshToken) } },
      { new: true },
    );
    if (!updatedVendor) throw unauthorized();
    return { vendor: updatedVendor.toJSON(), tokens };
  }

  async function logout(refreshToken) {
    const payload = verifyToken(refreshToken, config.JWT_REFRESH_SECRET, 'refresh');
    const vendor = await findVendorById(payload.sub, '+refreshTokenHash');
    if (vendor && matchesRefreshToken(refreshToken, vendor.refreshTokenHash)) {
      await vendorModel.findOneAndUpdate(
        {
          _id: vendor._id,
          refreshTokenHash: vendor.refreshTokenHash,
        },
        { $unset: { refreshTokenHash: 1 } },
      );
    }
  }

  async function authenticate(accessToken) {
    const payload = verifyToken(accessToken, config.JWT_ACCESS_SECRET, 'access');
    const vendor = await findVendorById(payload.sub);
    if (!vendor || vendor.accountStatus !== 'active') throw unauthorized();
    return vendor;
  }

  return { authenticate, login, logout, refresh, register };
}

module.exports = {
  BCRYPT_SALT_ROUNDS,
  createAuthService,
  hashRefreshToken,
  matchesRefreshToken,
  verifyToken,
};
