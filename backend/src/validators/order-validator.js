const { z } = require('zod');
const { ORDER_STATUSES } = require('../models/order');

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Must be a valid ID.');

const deliveryAddressSchema = z.object({
  recipientName: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(1).max(32),
  addressLine: z.string().trim().min(1).max(200),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  postalCode: z.string().trim().min(1).max(16),
  country: z.string().trim().min(1).max(80).default('India'),
  landmark: z.string().trim().max(150).optional(),
}).strict();

const checkoutRequestSchema = z.object({
  items: z.array(z.object({
    productId: objectIdSchema,
    quantity: z.number().int().min(1).max(100),
  }).strict()).min(1).max(100),
  deliveryAddress: deliveryAddressSchema,
}).strict();

const orderStatusUpdateSchema = z.object({
  status: z.enum(ORDER_STATUSES.filter((status) => status !== 'pending')),
  expectedVersion: z.number().int().min(0),
  reason: z.string().trim().min(1).max(500).optional(),
}).strict();

const orderIdSchema = objectIdSchema;

const orderQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(ORDER_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
}).strict();

module.exports = {
  checkoutRequestSchema,
  deliveryAddressSchema,
  orderIdSchema,
  orderQuerySchema,
  orderStatusUpdateSchema,
};
