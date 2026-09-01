import { Router } from 'express';
import { asyncH } from '../middleware.js';
import { toNum } from '../utils.js';

export default function searchRoutes(db) {
  const router = Router();

  router.get('/', asyncH(async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ results: [] });
    const like = `%${q}%`;
    const projects = db.prepare('SELECT id, code AS key, name AS title, location AS subtitle, \'project\' AS type FROM projects WHERE name LIKE ? OR code LIKE ? OR location LIKE ? LIMIT 6').all(like, like, like);
    const clients = db.prepare('SELECT id, name AS title, company AS subtitle, \'client\' AS type, name AS key FROM clients WHERE name LIKE ? OR company LIKE ? OR phone LIKE ? LIMIT 6').all(like, like, like);
    const documents = db.prepare('SELECT id, name AS title, original_name AS subtitle, \'document\' AS type FROM documents WHERE name LIKE ? OR original_name LIKE ? LIMIT 6').all(like, like);
    const tasks = db.prepare('SELECT id, title AS title, status AS subtitle, \'task\' AS type FROM tasks WHERE title LIKE ? LIMIT 6').all(like);
    const materials = db.prepare('SELECT id, name AS title, category AS subtitle, \'material\' AS type FROM materials WHERE name LIKE ? OR category LIKE ? LIMIT 4').all(like, like);
    const invoices = db.prepare('SELECT id, invoice_no AS title, status AS subtitle, \'invoice\' AS type FROM invoices WHERE invoice_no LIKE ? LIMIT 4').all(like);
    res.json({ results: [...projects, ...clients, ...documents, ...tasks, ...materials, ...invoices] });
  }));

  return router;
}
