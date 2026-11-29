import { Router } from 'express';
import { roomStore, isStrictProduction } from '../services/roomStore.js';
import { isRedisActive } from '../index.js';

const router = Router();

// Liveness probe (is process alive)
router.get('/', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'vibetogether-api',
    uptimeSec: Math.floor(process.uptime()),
  });
});

// Readiness probe (is database and storage ready to handle traffic)
router.get('/ready', async (_req, res) => {
  let dbOnline = false;
  try {
    dbOnline = await roomStore.checkDbConnectivity();
  } catch {
    dbOnline = false;
  }

  const storageInfo = roomStore.getStorageInfo();
  const redisOnline = isRedisActive();
  const isProd = isStrictProduction();

  const isReady = !isProd || dbOnline;

  const payload = {
    status: isReady ? 'ready' : 'degraded',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    database: {
      status: dbOnline ? 'connected' : 'disconnected',
      storageMode: storageInfo.mode,
      enforced: isProd,
    },
    redis: {
      status: redisOnline ? 'connected' : (process.env.REDIS_URL ? 'disconnected' : 'not_configured'),
      adapter: redisOnline ? 'redis-cluster' : 'in-memory-single-node',
    },
    uptimeSec: Math.floor(process.uptime()),
  };

  if (!isReady) {
    res.status(503).json(payload);
  } else {
    res.json(payload);
  }
});

export { router as healthRouter };
