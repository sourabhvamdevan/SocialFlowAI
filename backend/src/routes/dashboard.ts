import { Router } from 'express';
import { store } from '../db/store';
import { publishQueue } from '../services/publishQueue';

export const dashboardRouter = Router();

dashboardRouter.get('/', async (_req, res, next) => {
  try {
    const [summary, posts, jobs] = await Promise.all([
      store.getDashboardSummary(publishQueue.getQueueMode()),
      store.listPosts(),
      store.listJobs(),
    ]);
    res.json({ summary, recentPosts: posts.slice(0, 10), recentJobs: jobs.slice(0, 20) });
  } catch (err) {
    next(err);
  }
});
