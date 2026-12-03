const { z } = require('zod');

const healthQuerySchema = z.object({
  detail: z.enum(['basic', 'full']).optional(),
});

module.exports = { healthQuerySchema };
