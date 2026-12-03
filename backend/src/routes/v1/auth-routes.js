const express = require('express');
const { z } = require('zod');
const { validateRequest } = require('../../middleware/validate-request');
const { createRequireUser } = require('../../middleware/require-role');
const { createUnifiedAuthService } = require('../../services/unified-auth-service');
const { mobileNumber, password, refreshSchema } = require('../../validators/auth-validator');

const registerV1Schema = z.object({
  role: z.enum(['customer', 'vendor', 'delivery']).default('customer'),
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254).transform((v) => v.toLowerCase()),
  mobileNumber,
  password,
  businessName: z.string().trim().max(160).optional(),
  businessType: z.string().trim().max(100).optional(),
  specialty: z.string().trim().max(200).optional(),
  location: z.string().trim().max(200).optional(),
  gstNumber: z.string().trim().max(32).optional(),
  panNumber: z.string().trim().max(20).optional(),
  address: z.object({
    addressLine: z.string().trim().max(200).optional(),
    city: z.string().trim().max(100).optional(),
    state: z.string().trim().max(100).optional(),
    pinCode: z.string().trim().max(12).optional(),
    landmark: z.string().trim().max(150).optional(),
  }).optional(),
  bankDetails: z.object({
    accountHolder: z.string().trim().max(120).optional(),
    accountNumber: z.string().trim().max(40).optional(),
    ifsc: z.string().trim().max(20).optional(),
    bankName: z.string().trim().max(120).optional(),
  }).optional(),
  kycDocuments: z.object({
    aadhaarDoc: z.string().trim().max(512).optional(),
    panDoc: z.string().trim().max(512).optional(),
    gstDoc: z.string().trim().max(512).optional(),
    workshopPhoto: z.string().trim().max(512).optional(),
  }).optional(),
  vehicleType: z.string().trim().max(120).optional(),
  vehicleNumber: z.string().trim().max(32).optional(),
  drivingLicenseNumber: z.string().trim().max(40).optional(),
  capacity: z.string().trim().max(80).optional(),
  coverageRegion: z.string().trim().max(120).optional(),
});

const loginV1Schema = z.object({
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(72),
});

const otpRequestSchema = z.object({
  identifier: z.string().trim().min(1).max(254),
});

const otpVerifySchema = z.object({
  identifier: z.string().trim().min(1).max(254),
  otp: z.string().trim().min(4).max(8),
});

const profileUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  gstNumber: z.string().trim().max(32).optional(),
});

function createV1AuthRouter({ config, userModel }) {
  const router = express.Router();
  const authService = createUnifiedAuthService({ config, userModel });
  const requireUser = createRequireUser(authService);

  router.post('/register', validateRequest(registerV1Schema), async (req, res, next) => {
    try {
      const result = await authService.register(req.body);
      return res.status(201).json({ data: result });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/login', validateRequest(loginV1Schema), async (req, res, next) => {
    try {
      const result = await authService.login(req.body);
      return res.status(200).json({ data: result });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/otp/request', validateRequest(otpRequestSchema), async (req, res, next) => {
    try {
      const result = await authService.requestOtp(req.body);
      return res.status(200).json({ data: result });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/otp/verify', validateRequest(otpVerifySchema), async (req, res, next) => {
    try {
      const result = await authService.verifyOtp(req.body);
      return res.status(200).json({ data: result });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/refresh', validateRequest(refreshSchema), async (req, res, next) => {
    try {
      const result = await authService.refresh(req.body.refreshToken);
      return res.status(200).json({ data: result });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/logout', async (req, res, next) => {
    try {
      await authService.logout(req.body?.refreshToken);
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  });

  router.get('/me', requireUser, (req, res) => {
    return res.status(200).json({ data: { user: req.user.toJSON() } });
  });

  router.patch('/me', requireUser, validateRequest(profileUpdateSchema), async (req, res, next) => {
    try {
      const user = await authService.updateProfile(req.user._id, req.body);
      return res.status(200).json({ data: { user } });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = { createV1AuthRouter };
