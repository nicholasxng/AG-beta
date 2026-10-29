import 'dotenv/config';
import './src/server/config/env';
import express from 'express';
import fs from 'fs';
import path from 'path';
import apiRoutes from './src/server/api/routes';
import morgan from 'morgan';

import logger from './src/server/lib/logger';
import { setupEventListeners } from './src/server/api/events';
import { initDailyJobDiscoveryScheduler } from './src/server/agents/job-finder/scheduler';

// Process-level safety net for unhandled asynchronous rejections (e.g. dropped upstream LLM sockets)
process.on('unhandledRejection', (reason: any) => {
  logger.error('[Process] Unhandled Promise Rejection (caught by safety net):', {
    reason: reason?.message || reason,
    stack: reason?.stack,
  });
});

process.on('uncaughtException', (error: Error) => {
  logger.error('[Process] Uncaught Exception (caught by safety net):', {
    error: error.message,
    stack: error.stack,
  });
});

export async function createApp() {
  const app = express();

  app.use(morgan('dev'));
  if (process.env.LOG_TO_FILE === 'true' && process.env.NODE_ENV !== 'test') {
    const accessLogStream = fs.createWriteStream(path.join(process.cwd(), 'server.log'), { flags: 'a' });
    // Sanitize query parameters from URL to avoid PII / auth tokens leaking into log file
    morgan.token('clean-url', (req: express.Request) => req.originalUrl?.split('?')[0] || req.url?.split('?')[0] || '');
    app.use(
      morgan('[:date[iso]] [HTTP] :method :clean-url :status :res[content-length] - :response-time ms', {
        stream: accessLogStream,
      }),
    );
  }
  app.use(express.json());

  // Set up event listeners for async tasks
  setupEventListeners();

  // API Routes
  app.use('/api', apiRoutes);

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'test') {
    if (process.env.NODE_ENV !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distPath = path.join(process.cwd(), 'dist');
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  return app;
}

if (process.env.NODE_ENV !== 'test' && process.env.VITEST !== 'true') {
  const port = parseInt(process.env.PORT || '3000', 10);
  const host = process.env.HOST || '0.0.0.0';
  const displayHost = host === '0.0.0.0' ? 'localhost' : host;
  createApp().then((app) => {
    app.listen(port, host, () => {
      console.log(`[WebServer] Running on http://${displayHost}:${port}`);
      initDailyJobDiscoveryScheduler();
    });
  });
}
