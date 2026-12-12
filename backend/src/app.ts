import cors from 'cors';
import express from 'express';
import { config } from './config';
import { store } from './db/store';
import { attachDemoUser } from './middleware/auth';
import { errorHandler } from './middleware/errorHandler';
import { authRouter } from './routes/auth';
import { dashboardRouter } from './routes/dashboard';
import { jobsRouter } from './routes/jobs';
import { postsRouter } from './routes/posts';
import { publishQueue } from './services/publishQueue';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(','),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(attachDemoUser);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'socialflow-ai-backend',
      storageMode: store.getStorageMode(),
      queueMode: publishQueue.getQueueMode(),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/posts', postsRouter);
  app.use('/api/jobs', jobsRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found' });
  });

  app.use(errorHandler);

  return app;
}
