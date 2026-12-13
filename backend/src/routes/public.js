import express from 'express';
import { getInvite, getPublicStory, joinStory } from '../controllers/sharingController.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

// Anyone with the link can open these
router.get('/stories/:token', getPublicStory);
router.get('/invites/:token', getInvite);

// Joining needs an account
router.post('/invites/:token/join', authenticate, joinStory);

export default router;
