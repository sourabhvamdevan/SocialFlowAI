import { NextFunction, Request, Response } from 'express';
import { config } from '../config';

export const DEMO_TOKEN = 'socialflow-demo-token-v1';

export interface AuthRequest extends Request {
  userEmail?: string;
}

export function attachDemoUser(req: AuthRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    req.userEmail = config.demoEmail;
  } else {
    req.userEmail = config.demoEmail;
  }
  next();
}
