import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

export const env = {
  PORT: parseInt(process.env.PORT || '8008', 10),
  JWT_SECRET: process.env.JWT_SECRET || 'dev-secret-change-me',
  DEFAULT_PASSWORD: process.env.DEFAULT_PASSWORD || 'changeme123',
  GOOGLE_API_KEY: process.env.GOOGLE_API_KEY || '',
  UPLOADS_DIR: path.resolve(__dirname, '../../../../uploads'),
  NODE_ENV: process.env.NODE_ENV || 'development',
};
