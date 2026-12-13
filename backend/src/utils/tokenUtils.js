import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

export const generateToken = (userId) => {
  return jwt.sign({ userId }, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  });
};

export const generateRandomToken = () => {
  return crypto.randomBytes(32).toString('hex');
};

// Shorter, so links are easy to share, but still impossible to guess
export const generateLinkToken = () => {
  return crypto.randomBytes(16).toString('base64url');
};

export const verifyToken = (token) => {
  try {
    return jwt.verify(token, config.jwt.secret);
  } catch (error) {
    return null;
  }
};
