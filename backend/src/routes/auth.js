import express from 'express';
import { register, login, verifyEmail, getCurrentUser } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { authIpLimiter, loginAccountLimiter } from '../middleware/rateLimit.js';
import { validate, registerValidation, loginValidation } from '../utils/validators.js';

const router = express.Router();

// Public routes
router.post('/register', authIpLimiter, validate(registerValidation), register);
router.post('/login', authIpLimiter, validate(loginValidation), loginAccountLimiter, login);
router.get('/verify/:token', verifyEmail);

// Protected routes
router.get('/me', authenticate, getCurrentUser);

export default router;
