const { z } = require('zod');

const productFields = {
  title: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(100),
  description: z.string().trim().min(1).max(5000),
  price: z.number().finite().min(0),
  discountPrice: z.number().finite().min(0).nullable().optional(),
  stockQuantity: z.number().int().min(0),
  lowStockThreshold: z.number().int().min(0).default(3),
  isAvailable: z.boolean().default(true),
  material: z.string().trim().max(160).nullable().optional(),
  dimensions: z.string().trim().max(200).nullable().optional(),
};

const createProductSchema = z.object(productFields).strict().superRefine(
  (product, context) => {
    if (product.discountPrice != null && product.discountPrice >= product.price) {
      context.addIssue({
        code: 'custom',
        path: ['discountPrice'],
        message: 'Discount price must be less than the regular price.',
      });
    }
  },
);

const updateProductSchema = z.object({
  ...productFields,
  lowStockThreshold: z.number().int().min(0).optional(),
  isAvailable: z.boolean().optional(),
}).partial().strict().refine((product) => Object.keys(product).length > 0, {
  message: 'At least one product field must be provided.',
});

const productIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Product ID must be a valid ID.');

const productQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().min(1).max(100).optional(),
  availability: z.enum(['all', 'inStock', 'lowStock', 'outOfStock', 'discontinued'])
    .default('all'),
}).strict();

module.exports = {
  createProductSchema,
  productIdSchema,
  productQuerySchema,
  updateProductSchema,
};
