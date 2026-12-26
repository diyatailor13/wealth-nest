import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { config } from '../src/config.js';
import { User, LoginAttempt } from '../src/models/index.js';
import { AUTH_COOKIE_NAME } from '../src/middleware/auth.js';

describe('Auth API (/api/auth)', () => {
  let users;
  let attempts;

  beforeEach(() => {
    vi.restoreAllMocks();
    config.jwtSecret = 'test-secret-for-vitest-only-at-least-32-chars';
    users = [];
    attempts = [];

    vi.spyOn(User, 'findOne').mockImplementation((query) => {
      const found = users.find((u) => u.email === query.email) || null;
      return {
        lean: async () => (found ? { ...found } : null),
        then: (resolve, reject) => Promise.resolve(found).then(resolve, reject),
      };
    });

    vi.spyOn(User, 'findById').mockImplementation((id) => {
      const found = users.find((u) => String(u._id) === String(id)) || null;
      return {
        lean: async () => (found ? { ...found } : null),
        then: (resolve, reject) => Promise.resolve(found).then(resolve, reject),
      };
    });

    vi.spyOn(User, 'create').mockImplementation(async (doc) => {
      if (users.some((u) => u.email === doc.email)) {
        const err = new Error('Duplicate key');
        err.code = 11000;
        throw err;
      }
      const user = {
        _id: new mongoose.Types.ObjectId(),
        name: doc.name,
        email: doc.email,
        passwordHash: doc.passwordHash,
      };
      users.push(user);
      return user;
    });

    vi.spyOn(LoginAttempt, 'findOne').mockImplementation(async (query) => {
      return attempts.find((a) => a.email === query.email && a.ip === query.ip) || null;
    });

    vi.spyOn(LoginAttempt, 'findOneAndUpdate').mockImplementation(async (query, update) => {
      let existing = attempts.find((a) => a.email === query.email && a.ip === query.ip);
      if (existing) {
        Object.assign(existing, update);
      } else {
        existing = { _id: new mongoose.Types.ObjectId(), ...query, ...update };
        attempts.push(existing);
      }
      return existing;
    });

    vi.spyOn(LoginAttempt, 'deleteOne').mockImplementation(async (query) => {
      attempts = attempts.filter((a) => String(a._id) !== String(query._id));
      return { deletedCount: 1 };
    });
  });

  it('signs up, returns httpOnly cookie, reads /me, and logs out', async () => {
    const signup = await request(app).post('/api/auth/signup').send({
      name: 'Vikram Shah',
      email: 'Vikram@Example.com',
      password: 'password123',
    });

    expect(signup.status).toBe(201);
    expect(signup.body.user.email).toBe('vikram@example.com');
    const cookies = signup.headers['set-cookie'];
    expect(cookies).toBeDefined();
    expect(cookies[0]).toMatch(/wn_token=/);
    expect(cookies[0]).toMatch(/HttpOnly/i);
    expect(cookies[0]).toMatch(/SameSite=Lax/i);

    const me = await request(app).get('/api/auth/me').set('Cookie', cookies);
    expect(me.status).toBe(200);
    expect(me.body.user.name).toBe('Vikram Shah');

    const logout = await request(app).post('/api/auth/logout');
    expect(logout.status).toBe(200);
    expect(logout.headers['set-cookie'][0]).toMatch(/wn_token=;/);
  });

  it('rejects short password and duplicate email', async () => {
    const shortRes = await request(app).post('/api/auth/signup').send({
      name: 'Vikram',
      email: 'vikram@example.com',
      password: 'short',
    });
    expect(shortRes.status).toBe(400);
    expect(shortRes.body.error.code).toBe('VALIDATION');
    expect(shortRes.body.error.fields.password).toBeTruthy();

    await request(app).post('/api/auth/signup').send({
      name: 'Vikram',
      email: 'vikram@example.com',
      password: 'password123',
    });
    const dup = await request(app).post('/api/auth/signup').send({
      name: 'Vikram 2',
      email: 'vikram@example.com',
      password: 'password123',
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DUPLICATE');
  });

  it('rejects /me without cookie or with expired token', async () => {
    const noCookie = await request(app).get('/api/auth/me');
    expect(noCookie.status).toBe(401);

    const expired = jwt.sign({ sub: '123', familyId: '123' }, config.jwtSecret, { expiresIn: -10 });
    const expiredRes = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `${AUTH_COOKIE_NAME}=${expired}`);
    expect(expiredRes.status).toBe(401);
  });

  it('returns identical error for wrong email and wrong password, and blocks after 5 failures', async () => {
    const passwordHash = await bcrypt.hash('correctPass1', 4);
    users.push({
      _id: new mongoose.Types.ObjectId(),
      name: 'Vikram Shah',
      email: 'vikram@example.com',
      passwordHash,
    });

    const wrongEmail = await request(app).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'wrongPassword',
    });
    expect(wrongEmail.status).toBe(401);
    expect(wrongEmail.body.error.message).toBe('Email or password is incorrect');

    for (let i = 1; i <= 4; i++) {
      const res = await request(app).post('/api/auth/login').send({
        email: 'vikram@example.com',
        password: 'wrongPassword',
      });
      expect(res.status).toBe(401);
      expect(res.body.error.message).toBe('Email or password is incorrect');
    }

    const fifth = await request(app).post('/api/auth/login').send({
      email: 'vikram@example.com',
      password: 'wrongPassword',
    });
    expect(fifth.status).toBe(429);

    const sixth = await request(app).post('/api/auth/login').send({
      email: 'vikram@example.com',
      password: 'correctPass1',
    });
    expect(sixth.status).toBe(429);
  });
});
