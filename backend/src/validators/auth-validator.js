const { z } = require('zod');

function normalizeMobileNumber(value) {
  return value.trim().replace(/[\s().-]/g, '');
}

const mobileNumber = z.string()
  .trim()
  .regex(/^\+?[0-9\s().-]{8,24}$/, 'Enter a valid mobile number.')
  .transform(normalizeMobileNumber)
  .refine((value) => /^\+?[1-9]\d{7,14}$/.test(value), {
    message: 'Enter a valid mobile number.',
  });

const password = z.string()
  .min(8)
  .max(72)
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
    message: 'Password must be at most 72 UTF-8 bytes.',
  });

const addressSchema = z.object({
  addressLine: z.string().trim().max(200).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  pinCode: z.string().trim().max(12).optional(),
  landmark: z.string().trim().max(150).optional(),
}).optional();

const registrationSchema = z.object({
  ownerName: z.string().trim().min(1).max(120),
  businessName: z.string().trim().min(1).max(160),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  mobileNumber,
  password,
  businessType: z.string().trim().min(1).max(100),
  address: addressSchema,
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(72)
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
      message: 'Password must be at most 72 UTF-8 bytes.',
    }),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1).max(4096),
});

module.exports = {
  loginSchema,
  mobileNumber,
  normalizeMobileNumber,
  password,
  refreshSchema,
  registrationSchema,
};
