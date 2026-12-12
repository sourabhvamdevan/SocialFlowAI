import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { DEMO_TOKEN } from '../middleware/auth';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

export const authRouter = Router();

authRouter.post('/login', (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    if (email.toLowerCase() !== config.demoEmail.toLowerCase() || password !== config.demoPassword) {
      res.status(401).json({
        error: `Invalid credentials. Use demo account: ${config.demoEmail} / ${config.demoPassword}`,
      });
      return;
    }

    res.json({
      token: DEMO_TOKEN,
      user: {
        email: config.demoEmail,
        name: 'Demo Marketing Manager',
        role: 'Approver & Publisher',
      },
    });
  } catch (err) {
    next(err);
  }
});
