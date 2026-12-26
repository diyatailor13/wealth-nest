import mongoose from 'mongoose';
import app from './app.js';
import { config } from './config.js';

async function start() {
  await mongoose.connect(config.mongodbUri);
  console.log('MongoDB connected');
  console.log('DB host:', mongoose.connection.host);
  console.log('DB name:', mongoose.connection.name);

  app.listen(config.port, () => {
    console.log(`API listening on http://localhost:${config.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start API:', err);
  process.exit(1);
});
