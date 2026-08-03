import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import apiRoutes from './src/api/routes.ts';
import morgan from 'morgan';

import { setupEventListeners } from './src/api/events.ts';

dotenv.config();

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
    });
  });
}
