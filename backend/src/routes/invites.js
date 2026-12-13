import express from 'express';
import { getInvite, joinStory } from '../controllers/inviteController.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

// Anyone with the link can see who invited them
router.get('/:token', getInvite);

// Joining needs an account
router.post('/:token/join', authenticate, joinStory);

export default router;
