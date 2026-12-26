import express from 'express';
import bcrypt from 'bcryptjs';
import { User, LoginAttempt } from '../models/index.js';
import { sendError, isDuplicateKeyError } from '../errors.js';
import {
  AUTH_COOKIE_NAME,
  getCookieOptions,
  requireAuth,
  signAuthToken,
} from '../middleware/auth.js';

const router = express.Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WINDOW_MS = 60 * 1000;
const BLOCK_MS = 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;
const INVALID_CREDS_MSG = 'Email or password is incorrect';

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function serializeUser(user) {
  return {
    id: String(user._id),
    familyId: String(user._id),
    name: user.name,
    email: user.email,
  };
}

router.post('/signup', async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    const fields = {};
    if (name.length < 2 || name.length > 100) {
      fields.name = 'Name must be between 2 and 100 characters';
    }
    if (!EMAIL_REGEX.test(email)) {
      fields.email = 'Enter a valid email address';
    }
    if (password.length < 8) {
      fields.password = 'Password must be at least 8 characters';
    }

    if (Object.keys(fields).length > 0) {
      return sendError(res, 400, 'VALIDATION', { fields });
    }

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return sendError(res, 409, 'DUPLICATE', {
        fields: { email: 'An account with this email already exists' },
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, passwordHash });

    const token = signAuthToken(user);
    res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());
    return res.status(201).json({ user: serializeUser(user) });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return sendError(res, 409, 'DUPLICATE', {
        fields: { email: 'An account with this email already exists' },
      });
    }
    console.error('Signup error:', err);
    return sendError(res, 500, 'SERVER_ERROR', { message: 'Unable to create account' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    const fields = {};
    if (!EMAIL_REGEX.test(email)) {
      fields.email = 'Enter a valid email address';
    }
    if (!password) {
      fields.password = 'Password is required';
    }
    if (Object.keys(fields).length > 0) {
      return sendError(res, 400, 'VALIDATION', { fields });
    }

    const ip = getClientIp(req);
    const now = new Date();
    const attempt = await LoginAttempt.findOne({ email, ip });

    if (attempt?.blockedUntil && attempt.blockedUntil > now) {
      return sendError(res, 429, 'RATE_LIMITED', {
        message: 'Too many failed attempts. Please try again in 1 minute.',
      });
    }

    const user = await User.findOne({ email });
    const passwordOk = user ? await bcrypt.compare(password, user.passwordHash) : false;

    if (!user || !passwordOk) {
      const windowExpired =
        !attempt?.windowStartedAt || now.getTime() - attempt.windowStartedAt.getTime() > WINDOW_MS;
      const failedCount = windowExpired ? 1 : (attempt?.failedCount || 0) + 1;
      const windowStartedAt = windowExpired ? now : attempt.windowStartedAt;
      const blockedUntil =
        failedCount >= MAX_FAILED_ATTEMPTS ? new Date(now.getTime() + BLOCK_MS) : null;

      await LoginAttempt.findOneAndUpdate(
        { email, ip },
        { failedCount, windowStartedAt, blockedUntil },
        { upsert: true, new: true }
      );

      if (blockedUntil) {
        return sendError(res, 429, 'RATE_LIMITED', {
          message: 'Too many failed attempts. Please try again in 1 minute.',
        });
      }

      return sendError(res, 401, 'INVALID_CREDENTIALS', { message: INVALID_CREDS_MSG });
    }

    if (attempt) {
      await LoginAttempt.deleteOne({ _id: attempt._id });
    }

    const token = signAuthToken(user);
    res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());
    return res.json({ user: serializeUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    return sendError(res, 500, 'SERVER_ERROR', { message: 'Unable to log in' });
  }
});

router.post('/logout', (_req, res) => {
  const clearOpts = getCookieOptions();
  delete clearOpts.maxAge;
  res.clearCookie(AUTH_COOKIE_NAME, clearOpts);
  return res.json({ ok: true });
});

router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).lean();
    if (!user) {
      return sendError(res, 401, 'UNAUTHORIZED', { message: 'Please log in' });
    }
    return res.json({ user: serializeUser(user) });
  } catch (err) {
    console.error('GET /api/auth/me error:', err);
    return sendError(res, 500, 'SERVER_ERROR', { message: 'Unable to load user' });
  }
});

export default router;
