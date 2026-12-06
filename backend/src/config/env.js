import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(32),
  APP_ORIGIN: z.string().url().default('http://localhost:3000'),
  TRUST_PROXY: z.enum(['0', '1']).default('0'),
  INITIAL_ADMIN_EMAIL: z.string().email().optional(),
  INITIAL_ADMIN_USERNAME: z.string().regex(/^[a-zA-Z0-9_]{3,32}$/).optional(),
  INITIAL_ADMIN_PASSWORD: z.string().min(12).optional(),
  PUBLIC_BASE_URL: z.string().url().default('http://localhost:3000'),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().min(3).optional(),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_PRICE_ID: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET_NAME: z.string().optional(),
  R2_MAX_FILE_BYTES: z.coerce.number().int().positive().default(536870912),
  R2_GLOBAL_STORAGE_CAP_BYTES: z.coerce.number().int().positive().default(8589934592),
  TIKTOK_CLIENT_KEY: z.string().optional(),
  TIKTOK_CLIENT_SECRET: z.string().optional(),
  TIKTOK_REDIRECT_URI: z.string().url().optional(),
  TIKTOK_VIDEO_LIST_APPROVED: z.enum(['true', 'false']).default('false'),
  INTERAPI_API_KEY: z.string().optional(),
  VIDEO_DOWNLOAD_MAX_BYTES: z.coerce.number().int().positive().default(536870912)
});
export const env = schema.parse(process.env);
