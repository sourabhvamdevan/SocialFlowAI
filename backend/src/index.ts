import { createApp } from './app';
import { config } from './config';
import { store } from './db/store';
import { publishQueue } from './services/publishQueue';

async function start() {
  await store.init();
  await publishQueue.init();

  const app = createApp();
  app.listen(config.port, () => {
    console.log(`[Server] SocialFlow AI Backend running on http://localhost:${config.port}`);
  });
}

start().catch((err) => {
  console.error('[Fatal] Failed to start server:', err);
  process.exit(1);
});
