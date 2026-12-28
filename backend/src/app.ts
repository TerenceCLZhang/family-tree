import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import apiRouter from './routes/api';
import { FRONTEND_DIST, PHOTOS_DIR } from './data';

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '8mb' }));
  app.use('/api/photos', express.static(PHOTOS_DIR, { index: false }));
  app.use('/api', apiRouter);

  if (fs.existsSync(FRONTEND_DIST)) {
    app.use(express.static(FRONTEND_DIST));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    const status =
      typeof err === 'object' && err !== null && 'status' in err && (err as { status?: number }).status === 400
        ? 400
        : 500;
    res.status(status).json({ error: status === 400 ? 'Invalid JSON body' : 'Internal server error' });
  });

  return app;
}
