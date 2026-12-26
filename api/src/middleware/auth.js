import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { sendError } from '../errors.js';

export const AUTH_COOKIE_NAME = 'wn_token';
export const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      familyId: String(user._id),
      name: user.name,
      email: user.email,
    },
    config.jwtSecret,
    { expiresIn: '8h' }
  );
}

export function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.nodeEnv === 'production',
    maxAge: TOKEN_TTL_MS,
    path: '/',
  };
}

export function requireAuth(req, res, next) {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token) {
    return sendError(res, 401, 'UNAUTHORIZED', { message: 'Please log in' });
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    req.user = {
      userId: payload.sub,
      familyId: payload.familyId,
      name: payload.name,
      email: payload.email,
    };
    return next();
  } catch {
    return sendError(res, 401, 'UNAUTHORIZED', { message: 'Session expired. Please log in.' });
  }
}
