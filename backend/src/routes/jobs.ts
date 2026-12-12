import { Router } from 'express';
import { store } from '../db/store';
import { publishQueue } from '../services/publishQueue';

export const jobsRouter = Router();

jobsRouter.get('/', async (req, res, next) => {
  try {
    const postId = typeof req.query.postId === 'string' ? req.query.postId : undefined;
    const jobs = await store.listJobs(postId);
    res.json({ jobs });
  } catch (err) {
    next(err);
  }
});

jobsRouter.post('/:id/retry', async (req, res, next) => {
  try {
    const clearSimulatedFailure = req.body?.clearSimulatedFailure !== false;
    const job = await publishQueue.retryJob(req.params.id, clearSimulatedFailure);
    res.json({ job });
  } catch (err) {
    next(err);
  }
});
