import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import authRoutes from './routes/auth.js';
import memberRoutes from './routes/members.js';
import companyRoutes from './routes/companies.js';
import fdRoutes from './routes/fds.js';
import dashboardRoutes from './routes/dashboard.js';

const app = express();

app.use(express.json());
app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  const readyState = mongoose.connection.readyState;
  res.json({
    ok: true,
    mongo: readyState === 1 ? 'connected' : 'disconnected',
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/members', memberRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/fds', fdRoutes);
app.use('/api/dashboard', dashboardRoutes);

export default app;
