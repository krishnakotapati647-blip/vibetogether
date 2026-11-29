import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { prisma } from '@vibetogether/database';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

// GET /api/watchlist
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    if (user.isGuest) return res.json([]);

    const watchlist = await prisma.watchlist.findMany({
      where: { userId: user.id },
      orderBy: { addedAt: 'desc' },
    });

    res.json(watchlist);
  } catch (err) {
    next(err);
  }
});

// POST /api/watchlist
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    if (user.isGuest) {
      throw new AppError(403, 'GUEST_RESTRICTION', 'Sign in to save items to your watchlist');
    }

    const { tmdbId, mediaType, title, posterPath } = req.body;
    if (!tmdbId || !mediaType) {
      throw new AppError(400, 'VALIDATION_ERROR', 'tmdbId and mediaType are required');
    }

    const item = await prisma.watchlist.upsert({
      where: {
        userId_tmdbId_mediaType: {
          userId: user.id,
          tmdbId: Number(tmdbId),
          mediaType,
        },
      },
      update: {
        title,
        posterPath,
      },
      create: {
        userId: user.id,
        tmdbId: Number(tmdbId),
        mediaType,
        title,
        posterPath,
      },
    });

    res.status(201).json(item);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/watchlist/:id
router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    const id = String(req.params.id);

    await prisma.watchlist.deleteMany({
      where: {
        id,
        userId: user.id,
      },
    });

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export { router as watchlistRouter };
