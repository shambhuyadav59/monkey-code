import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireAuth, errorHandler, notFoundHandler } from './middleware.js';
import { seed } from './seed.js';
import { ROOT } from './config.js';

import authRoutes from './routes/auth.js';
import dashboardRoutes from './routes/dashboard.js';
import projectRoutes from './routes/projects.js';
import clientRoutes from './routes/clients.js';
import teamRoutes from './routes/team.js';
import documentRoutes from './routes/documents.js';
import taskRoutes from './routes/tasks.js';
import boqRoutes from './routes/boq.js';
import materialRoutes from './routes/materials.js';
import labourRoutes from './routes/labour.js';
import contractorRoutes from './routes/contractors.js';
import expenseRoutes from './routes/expenses.js';
import invoiceRoutes from './routes/invoices.js';
import paymentRoutes from './routes/payments.js';
import aiRoutes from './routes/ai.js';
import reportRoutes from './routes/reports.js';
import outputRoutes from './routes/outputs.js';
import auditRoutes from './routes/audit.js';
import settingsRoutes from './routes/settings.js';
import searchRoutes from './routes/search.js';
import constructionRoutes from './routes/construction.js';
import commentRoutes from './routes/comments.js';
import analysisRoutes from './routes/analysis.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp(db, opts = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  seed(db);

  app.get('/api/health', (req, res) => res.json({ ok: true, service: 'saam-architect-api', time: new Date().toISOString() }));

  app.use('/api/auth', authRoutes(db));
  app.use('/api', requireAuth(db));

  app.use('/api/dashboard', dashboardRoutes(db));
  app.use('/api/projects', projectRoutes(db));
  app.use('/api/clients', clientRoutes(db));
  app.use('/api/team', teamRoutes(db));
  app.use('/api/documents', documentRoutes(db));
  app.use('/api/tasks', taskRoutes(db));
  app.use('/api/boq', boqRoutes(db));
  app.use('/api/materials', materialRoutes(db));
  app.use('/api/labour', labourRoutes(db));
  app.use('/api/contractors', contractorRoutes(db));
  app.use('/api/expenses', expenseRoutes(db));
  app.use('/api/invoices', invoiceRoutes(db));
  app.use('/api/payments', paymentRoutes(db));
  app.use('/api/ai', aiRoutes(db));
  app.use('/api/reports', reportRoutes(db));
  app.use('/api/outputs', outputRoutes(db));
  app.use('/api/audit', auditRoutes(db));
  app.use('/api/settings', settingsRoutes(db));
  app.use('/api/search', searchRoutes(db));
  app.use('/api/construction', constructionRoutes(db));
  app.use('/api/comments', commentRoutes(db));
  app.use('/api/analysis', analysisRoutes(db));

  app.use('/api', notFoundHandler);

  const distDir = opts.frontendDir || path.resolve(ROOT, '..', 'frontend', 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(distDir, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
