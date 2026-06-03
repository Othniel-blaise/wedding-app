require('dotenv').config();

function required(key) {
  const val = process.env[key];
  if (!val) throw new Error(`Variable d'environnement manquante : ${key}`);
  return val;
}

module.exports = {
  PORT: parseInt(process.env.PORT || '3000', 10),
  NODE_ENV: process.env.NODE_ENV || 'development',
  SESSION_SECRET: required('SESSION_SECRET'),
  QR_SECRET: required('QR_SECRET'),
  APP_BASE_URL: (process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  ADMIN_USERNAME: process.env.ADMIN_USERNAME || 'admin',
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || null,
  DB_PATH: process.env.DB_PATH || './data/wedding.db',
};
