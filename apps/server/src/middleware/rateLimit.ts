import { Request, Response, NextFunction } from 'express';
import { RateLimiterMemory, RateLimiterAbstract } from 'rate-limiter-flexible';
import { AppError } from './errorHandler.js';

const authLimiter = new RateLimiterMemory({
  keyPrefix: 'rl:auth',
  points: 10,
  duration: 60,
});

const apiLimiter = new RateLimiterMemory({
  keyPrefix: 'rl:api',
  points: 100,
  duration: 60,
});

const strictLimiter = new RateLimiterMemory({
  keyPrefix: 'rl:strict',
  points: 10,
  duration: 60,
});

function rateLimitMiddleware(limiter: RateLimiterAbstract) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const key = req.user?.id ?? req.ip ?? 'unknown';

    try {
      const result = await limiter.consume(key);
      res.set({
        'X-RateLimit-Limit': String(limiter.points),
        'X-RateLimit-Remaining': String(result.remainingPoints),
        'X-RateLimit-Reset': String(Math.ceil(result.msBeforeNext / 1000)),
      });
      next();
    } catch (rejRes: unknown) {
      const rej = rejRes as { msBeforeNext?: number };
      const retryAfter = Math.ceil((rej.msBeforeNext ?? 60_000) / 1000);
      res.set({
        'Retry-After': String(retryAfter),
        'X-RateLimit-Limit': String(limiter.points),
        'X-RateLimit-Remaining': '0',
      });
      next(new AppError(429, 'RATE_LIMIT_EXCEEDED', 'Too many requests, please try again later'));
    }
  };
}

export function authRateLimit() {
  return rateLimitMiddleware(authLimiter);
}

export function apiRateLimit() {
  return rateLimitMiddleware(apiLimiter);
}

export function strictRateLimit() {
  return rateLimitMiddleware(strictLimiter);
}
