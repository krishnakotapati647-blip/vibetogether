import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AppError } from './errorHandler';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  image?: string;
  isGuest: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const AUTH_SECRET = process.env.AUTH_SECRET || 'dev-auth-secret';
const GUEST_TOKEN_SECRET = process.env.GUEST_TOKEN_SECRET || 'dev-guest-secret';

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7);
  }

  const cookieToken = req.cookies?.token;
  if (cookieToken) {
    return cookieToken;
  }

  return null;
}

function verifyToken(token: string): AuthUser | null {
  // Try regular auth secret first
  if (AUTH_SECRET) {
    try {
      const payload = jwt.verify(token, AUTH_SECRET) as jwt.JwtPayload;
      return {
        id: payload.sub ?? payload.id,
        email: payload.email,
        name: payload.name,
        image: payload.image,
        isGuest: false,
      };
    } catch {
      // Fall through to guest verification
    }
  }

  // Try guest token secret
  if (GUEST_TOKEN_SECRET) {
    try {
      const payload = jwt.verify(token, GUEST_TOKEN_SECRET) as jwt.JwtPayload;
      return {
        id: payload.sub ?? payload.id,
        email: payload.email ?? '',
        name: payload.name ?? 'Guest',
        image: payload.image,
        isGuest: true,
      };
    } catch {
      // Token invalid for both secrets
    }
  }

  return null;
}

/**
 * Required auth middleware — rejects the request with 401 if no valid token is present.
 */
export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req);

  if (!token) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
  }

  const user = verifyToken(token);
  if (!user) {
    return next(new AppError(401, 'INVALID_TOKEN', 'Invalid or expired token'));
  }

  req.user = user;
  next();
}

/**
 * Optional auth middleware — attaches user to request if a valid token is present,
 * but proceeds without error if no token or an invalid token is provided.
 */
export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req);

  if (token) {
    const user = verifyToken(token);
    if (user) {
      req.user = user;
    }
  }

  next();
}
