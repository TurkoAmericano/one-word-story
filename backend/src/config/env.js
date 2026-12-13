import dotenv from 'dotenv';

dotenv.config();

if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production');
}

export const config = {
  port: process.env.PORT || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL,

  jwt: {
    secret: process.env.JWT_SECRET || 'fallback-secret-key-change-me',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },

  smtp: {
    host: process.env.SMTP_HOST || 'localhost',
    port: parseInt(process.env.SMTP_PORT || '1025', 10),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER ? {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    } : null,
  },

  email: {
    from: process.env.FROM_EMAIL || 'noreply@onewordstory.local',
    fromName: process.env.FROM_NAME || 'One Word Story',
  },

  frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, ''),

  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
    max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '5000', 10),
    // High enough for a whole class or office behind one IP address
    authMax: parseInt(process.env.RATE_LIMIT_AUTH_MAX || '60', 10),
    loginMax: parseInt(process.env.RATE_LIMIT_LOGIN_MAX || '20', 10),
    // On in production only by default, so local and e2e runs are not throttled
    enabled: process.env.RATE_LIMIT_ENABLED
      ? process.env.RATE_LIMIT_ENABLED === 'true'
      : process.env.NODE_ENV === 'production',
  },

  // Each sign-up sends an email, so this protects the mail account's daily limit
  maxSignupsPerDay: parseInt(process.env.MAX_SIGNUPS_PER_DAY || '200', 10),

  // Number of reverse proxies in front of the app, used to find the client IP
  trustProxyHops: parseInt(process.env.TRUST_PROXY_HOPS || '1', 10),

  adminEmail: process.env.ADMIN_EMAIL || null,
};
