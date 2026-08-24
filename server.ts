import 'dotenv/config';
import './src/server/config/env.ts';
import express from 'express';
import path from 'path';
import apiRoutes from './src/server/api/routes.ts';
import morgan from 'morgan';

import logger from './src/server/lib/logger.ts';
import { setupEventListeners } from './src/server/api/events.ts';
import { initDailyJobDiscoveryScheduler } from './src/server/agents/job-finder/scheduler.ts';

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

  app.use(morgan('dev')); // Added HTTP request logging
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
      app.get('*', (req, res) => {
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
