import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import authRoutes from './routes/auth.js';
import memberRoutes from './routes/members.js';
import companyRoutes from './routes/companies.js';
import fdRoutes from './routes/fds.js';
import dashboardRoutes from './routes/dashboard.js';

const app = express();

app.set('trust proxy', 1);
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

const dir = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(dir, '../../web/dist');
const hasBuild = fs.existsSync(path.join(dist, 'index.html'));
console.log('React build:', dist, hasBuild ? 'FOUND' : 'NOT FOUND');

if (hasBuild) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

export default app;

// import express from 'express';
// import cookieParser from 'cookie-parser';
// import mongoose from 'mongoose';
// import authRoutes from './routes/auth.js';
// import memberRoutes from './routes/members.js';
// import companyRoutes from './routes/companies.js';
// import fdRoutes from './routes/fds.js';
// import dashboardRoutes from './routes/dashboard.js';

// const app = express();

// app.use(express.json());
// app.use(cookieParser());

// app.get('/api/health', (_req, res) => {
//   const readyState = mongoose.connection.readyState;
//   res.json({
//     ok: true,
//     mongo: readyState === 1 ? 'connected' : 'disconnected',
//   });
// });

// app.use('/api/auth', authRoutes);
// app.use('/api/members', memberRoutes);
// app.use('/api/companies', companyRoutes);
// app.use('/api/fds', fdRoutes);
// app.use('/api/dashboard', dashboardRoutes);

// export default app;
