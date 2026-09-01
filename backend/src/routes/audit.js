import { Router } from 'express';
import { asyncH, requireRole } from '../middleware.js';
import { toNum } from '../utils.js';

export default function auditRoutes(db) {
  const router = Router();

  router.get('/', requireRole(db, ['owner', 'admin']), asyncH(async (req, res) => {
    const { category, project_id, user, limit } = req.query;
    let sql = 'SELECT * FROM audit_log WHERE 1=1';
    const params = [];
    if (category && category !== 'all') { sql += ' AND category=?'; params.push(category); }
    if (project_id && project_id !== 'all') { sql += ' AND project_id=?'; params.push(toNum(project_id)); }
    if (user && user !== 'all') { sql += ' AND user_name=?'; params.push(user); }
    sql += ' ORDER BY id DESC LIMIT ?';
    params.push(Math.min(500, toNum(limit, 100)));
    const rows = db.prepare(sql).all(...params);
    const categories = db.prepare('SELECT DISTINCT category FROM audit_log ORDER BY category').all().map((c) => c.category);
    const users = db.prepare('SELECT DISTINCT user_name FROM audit_log WHERE user_name IS NOT NULL ORDER BY user_name').all().map((u) => u.user_name);
    res.json({ logs: rows, categories, users });
  }));

  return router;
}
