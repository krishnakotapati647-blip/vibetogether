import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { prisma } from '@vibetogether/database';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

// GET /api/users/profile
router.get('/profile', requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    if (user.isGuest) {
      return res.json({
        id: user.id,
        name: user.name,
        isGuest: true,
      });
    }

    const profile = await prisma.user.findUnique({
      where: { id: user.id },
      include: {
        preferences: true,
        _count: {
          select: {
            watchlist: true,
            rooms: true,
            history: true,
          },
        },
      },
    });

    if (!profile) throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    res.json(profile);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/users/profile
router.patch('/profile', requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    if (user.isGuest) {
      throw new AppError(403, 'GUEST_RESTRICTION', 'Guests cannot modify permanent profiles');
    }

    const { name, username, image } = req.body;

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(name && { name }),
        ...(username && { username }),
        ...(image && { image }),
      },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// GET /api/users/preferences
router.get('/preferences', requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    if (user.isGuest) {
      return res.json({
        networkMode: 'auto',
        movieModeMic: true,
        theme: 'dark',
      });
    }

    let prefs = await prisma.userPreference.findUnique({
      where: { userId: user.id },
    });

    if (!prefs) {
      prefs = await prisma.userPreference.create({
        data: { userId: user.id },
      });
    }

    res.json(prefs);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/users/preferences
router.patch('/preferences', requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    if (user.isGuest) {
      return res.json(req.body); // Return as acknowledged for guests
    }

    const { networkMode, movieModeMic, theme, locale, notifications, autoplayTrailers } = req.body;

    const prefs = await prisma.userPreference.upsert({
      where: { userId: user.id },
      update: {
        ...(networkMode && { networkMode }),
        ...(movieModeMic !== undefined && { movieModeMic }),
        ...(theme && { theme }),
        ...(locale && { locale }),
        ...(notifications !== undefined && { notifications }),
        ...(autoplayTrailers !== undefined && { autoplayTrailers }),
      },
      create: {
        userId: user.id,
        networkMode: networkMode || 'auto',
        movieModeMic: movieModeMic !== undefined ? movieModeMic : true,
        theme: theme || 'dark',
        locale: locale || 'en',
      },
    });

    res.json(prefs);
  } catch (err) {
    next(err);
  }
});

// GET /api/users/history
router.get('/history', requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    if (user.isGuest) return res.json([]);

    const history = await prisma.watchHistory.findMany({
      where: { userId: user.id },
      orderBy: { watchedAt: 'desc' },
      take: 50,
    });

    res.json(history);
  } catch (err) {
    next(err);
  }
});

export { router as userRouter };
