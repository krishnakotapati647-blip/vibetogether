import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import pino from 'pino';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';

// Routes
import { authRouter } from './routes/auth.js';
import { roomRouter } from './routes/rooms.js';
import { tmdbRouter } from './routes/tmdb.js';
import { userRouter } from './routes/users.js';
import { watchlistRouter } from './routes/watchlist.js';
import { healthRouter } from './routes/health.js';

// Socket
import { setupSocketHandlers } from './sockets/index.js';

// Middleware
import { errorHandler } from './middleware/errorHandler.js';

const logger = pino({
  transport: process.env.NODE_ENV === 'development'
    ? { target: 'pino-pretty', options: { colorize: true } }
    : undefined,
});

const app = express();
const httpServer = createServer(app);

// Production reverse proxy support (Cloudflare, Caddy, Nginx)
app.set('trust proxy', 1);

// CORS configuration
const corsOrigins = process.env.CORS_ORIGINS?.split(',').map((s) => s.trim()) || ['http://localhost:3000'];
app.use(cors({
  origin: corsOrigins,
  credentials: true,
}));

// Helmet security headers (configured for WebRTC & media embedding)
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false, // CSP handled by edge / reverse proxy for iframe video players
}));

app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Request logging
app.use((req, _res, next) => {
  logger.info({ method: req.method, url: req.url }, 'request');
  next();
});

// API Routes
app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/rooms', roomRouter);
app.use('/api/tmdb', tmdbRouter);
app.use('/api/users', userRouter);
app.use('/api/watchlist', watchlistRouter);

// Error handler
app.use(errorHandler);

// Socket.IO
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: corsOrigins,
    credentials: true,
  },
  transports: ['websocket', 'polling'],
  pingInterval: 25000,
  pingTimeout: 20000,
});

// Redis Adapter Configuration for multi-node horizontal scaling
let redisConnected = false;
let redisPubClient: Redis | null = null;
let redisSubClient: Redis | null = null;

if (process.env.REDIS_URL) {
  try {
    redisPubClient = new Redis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 3,
      retryStrategy: (times) => Math.min(times * 100, 3000),
      lazyConnect: true,
    });
    redisSubClient = redisPubClient.duplicate();

    redisPubClient.connect().then(() => {
      redisConnected = true;
      logger.info('✅ Connected to Redis for Socket.IO horizontal clustering');
      io.adapter(createAdapter(redisPubClient!, redisSubClient!));
    }).catch((err) => {
      logger.warn({ err }, '⚠️ Redis connection failed. Falling back to single-instance memory adapter');
    });

    redisPubClient.on('error', (err) => {
      redisConnected = false;
      logger.warn({ err: err.message }, 'Redis pub client error');
    });
    redisSubClient.on('error', (err) => {
      logger.warn({ err: err.message }, 'Redis sub client error');
    });
  } catch (err: any) {
    logger.warn({ err: err?.message }, 'Failed to initialize Redis client. Using in-memory adapter');
  }
} else {
  logger.info('ℹ️ REDIS_URL not configured: Running single-instance in-memory Socket.IO adapter');
}

export function isRedisActive(): boolean {
  return redisConnected;
}

setupSocketHandlers(io, logger);

// Start server
const PORT = process.env.PORT || 4000;
httpServer.listen(PORT, () => {
  logger.info(`🚀 VibeTogether API server running on port ${PORT}`);
  logger.info(`📡 Socket.IO ready (Adapter: ${redisConnected ? 'Redis' : 'In-Memory'})`);
  logger.info(`🔗 CORS origins: ${corsOrigins.join(', ')}`);
});

export { app, httpServer, io };
