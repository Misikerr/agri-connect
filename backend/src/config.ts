import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

const boolFlag = (defaultValue: 'true' | 'false') =>
  z.enum(['true', 'false']).default(defaultValue).transform(value => value === 'true');

const environmentSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default('7d'),
  COMMISSION_RATE: z.coerce.number().min(0).max(0.5).default(0.05),
  CLIENT_ORIGIN: z.string().default('http://localhost:8081'),
  AUTO_VERIFY_ACCOUNTS: boolFlag('true'),
  AUTO_PUBLISH_LISTINGS: boolFlag('true')
});

export const config = environmentSchema.parse(process.env);
