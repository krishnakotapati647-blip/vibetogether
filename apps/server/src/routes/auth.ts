import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { nanoid } from 'nanoid';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();
const AUTH_SECRET = process.env.AUTH_SECRET || 'dev-auth-secret';
const GUEST_TOKEN_SECRET = process.env.GUEST_TOKEN_SECRET || 'dev-guest-secret';

// Guest login / session creation
router.post('/guest', (req, res, next) => {
  try {
    const { displayName } = req.body;
    const name = displayName?.trim() || `Guest-${nanoid(4)}`;
    const guestId = `guest_${nanoid(12)}`;

    const token = jwt.sign(
      {
        sub: guestId,
        id: guestId,
        name,
        isGuest: true,
      },
      GUEST_TOKEN_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      user: {
        id: guestId,
        name,
        isGuest: true,
      },
      token,
    });
  } catch (err) {
    next(err);
  }
});

// Socket token minting (short-lived 10min)
router.post('/socket-token', requireAuth, (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Not authenticated');
    }

    const token = jwt.sign(
      {
        sub: req.user.id,
        id: req.user.id,
        name: req.user.name,
        isGuest: req.user.isGuest,
      },
      AUTH_SECRET,
      { expiresIn: '10m' }
    );

    res.json({ token, expiresIn: 600 });
  } catch (err) {
    next(err);
  }
});

// Get current user
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export { router as authRouter };
