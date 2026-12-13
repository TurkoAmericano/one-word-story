import rateLimit from 'express-rate-limit';
import { config } from '../config/env.js';

const { windowMs, max, authMax, loginMax, enabled } = config.rateLimit;

const createLimiter = (options) => rateLimit({
  windowMs,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => !enabled,
  message: { error: 'Too many requests. Please try again later.' },
  ...options,
});

// General limit for every API route, per IP
export const apiLimiter = createLimiter({ limit: max });

// Login and registration attempts, per IP
export const authIpLimiter = createLimiter({ limit: authMax });

// Failed logins per account. This still works if an attacker changes or spoofs
// their IP address.
export const loginAccountLimiter = createLimiter({
  limit: loginMax,
  keyGenerator: (req) => String(req.body.email).toLowerCase(),
  skipSuccessfulRequests: true,
});
