const path = require('node:path');
const dotenv = require('dotenv');
const { MongoClient } = require('mongoose').mongo;
const { z } = require('zod');

const envFilePath = path.resolve(__dirname, '../../.env');
dotenv.config({ path: envFilePath });

function inspectMongoUri(uri) {
  let client;
  try {
    client = new MongoClient(uri);
    const scheme = uri.slice(0, uri.indexOf(':')).toLowerCase();
    const hostnames = scheme === 'mongodb+srv'
      ? [client.options.srvHost]
      : client.options.hosts.map((host) => host.host);
    if (!hostnames.length || hostnames.some((hostname) => !hostname)) {
      return null;
    }

    const isAtlas = hostnames.every((hostname) => {
      const normalized = hostname.toLowerCase();
      return normalized === 'mongodb.net' || normalized.endsWith('.mongodb.net');
    });
    if (scheme === 'mongodb+srv' && !isAtlas) return null;

    const isLocalhost = hostnames.every((hostname) => {
      const normalized = hostname.toLowerCase();
      return normalized === 'localhost' ||
        normalized === '::1' ||
        /^127(?:\.\d{1,3}){3}$/.test(normalized);
    });

    return Object.freeze({
      scheme,
      hostType: isAtlas ? 'atlas' : isLocalhost ? 'localhost' : 'other',
    });
  } catch {
    return null;
  } finally {
    if (client) void client.close();
  }
}

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  MONGODB_URI: z
    .string()
    .trim()
    .min(1, 'MONGODB_URI is required')
    .refine((uri) => inspectMongoUri(uri) !== null, {
      message: 'MONGODB_URI must be a valid mongodb:// or MongoDB Atlas mongodb+srv:// URI.',
    }),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  MONGODB_SERVER_SELECTION_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  MONGODB_DB_NAME: z.string().trim().min(1).default('dawn_woods_unified'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRES_IN: z.string().regex(/^[1-9]\d*[smhd]$/, 'Use a duration such as 15m or 1h').default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().regex(/^[1-9]\d*[smhd]$/, 'Use a duration such as 7d').default('7d'),
  CLOUDINARY_URL: z.string().trim().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().trim().min(1, 'CLOUDINARY_CLOUD_NAME is required'),
  CLOUDINARY_API_KEY: z.string().trim().min(1, 'CLOUDINARY_API_KEY is required'),
  CLOUDINARY_API_SECRET: z.string().trim().min(1, 'CLOUDINARY_API_SECRET is required'),
  CLOUDINARY_PRODUCT_IMAGES_FOLDER: z.string().trim().min(1).default('furniture-vendor/products'),
  PRODUCT_IMAGE_MAX_BYTES: z.coerce.number().int().min(1).max(10 * 1024 * 1024).default(5 * 1024 * 1024),
});

function expandCloudinaryUrl(environment) {
  const source = { ...environment };
  if (
    source.CLOUDINARY_URL &&
    (!source.CLOUDINARY_CLOUD_NAME || !source.CLOUDINARY_API_KEY || !source.CLOUDINARY_API_SECRET)
  ) {
    try {
      const parsed = new URL(source.CLOUDINARY_URL);
      if (parsed.protocol === 'cloudinary:') {
        source.CLOUDINARY_CLOUD_NAME = source.CLOUDINARY_CLOUD_NAME || parsed.hostname;
        source.CLOUDINARY_API_KEY = source.CLOUDINARY_API_KEY || decodeURIComponent(parsed.username);
        source.CLOUDINARY_API_SECRET = source.CLOUDINARY_API_SECRET || decodeURIComponent(parsed.password);
      }
    } catch {
      // Let schema validation report invalid configuration cleanly.
    }
  }
  return source;
}

function loadConfig(environment = process.env) {
  const parsed = environmentSchema.safeParse(expandCloudinaryUrl(environment));
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const values = parsed.data;
  if (values.JWT_ACCESS_SECRET === values.JWT_REFRESH_SECRET) {
    throw new Error('Invalid environment configuration: JWT access and refresh secrets must be different.');
  }
  const corsOrigins = values.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return Object.freeze({ ...values, corsOrigins });
}

module.exports = { envFilePath, inspectMongoUri, loadConfig };
