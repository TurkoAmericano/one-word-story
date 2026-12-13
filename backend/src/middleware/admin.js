import { config } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export const requireAdmin = (req, res, next) => {
  if (!config.adminEmail) {
    return next(new AppError('Admin access not configured', 500));
  }

  // Anyone can register an address, so it only counts once it is verified
  if (req.user.email !== config.adminEmail || !req.user.email_verified) {
    return next(new AppError('Admin access required', 403));
  }

  next();
};
