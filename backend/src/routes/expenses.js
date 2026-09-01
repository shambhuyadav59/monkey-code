import { Router } from 'express';
import { asyncH, requirePerm, body, logAudit } from '../middleware.js';
import { toNum, today } from '../utils.js';

const CATEGORIES = ['Material', 'Labour', 'Transport', 'Site Expenses', 'Office', 'Subcontractor', 'Miscellaneous'];

export default function expenseRoutes(db) {
  const router = Router();

  router.get('/', requirePerm('expenses'), asyncH(async (req, res) => {
    const { project_id, category, from, to } = req.query;
    let sql = 'SELECT e.*, p.code AS project_code, p.name AS project_name, u.name AS creator_name FROM expenses e LEFT JOIN projects p ON p.id=e.project_id LEFT JOIN users u ON u.id=e.created_by WHERE 1=1';
    const params = [];
    if (project_id && project_id !== 'all') { sql += ' AND e.project_id=?'; params.push(toNum(project_id)); }
    if (category && category !== 'all') { sql += ' AND e.category=?'; params.push(category); }
    if (from) { sql += ' AND e.date >= ?'; params.push(from); }
    if (to) { sql += ' AND e.date <= ?'; params.push(to); }
    sql += ' ORDER BY e.date DESC, e.id DESC';
    const rows = db.prepare(sql).all(...params);
    const total = rows.reduce((s, r) => s + toNum(r.amount), 0);
    const byCategory = CATEGORIES.map((c) => ({
      category: c,
      amount: rows.filter((r) => r.category === c).reduce((s, r) => s + toNum(r.amount), 0)
    })).filter((c) => c.amount > 0);
    res.json({ expenses: rows, total, byCategory, categories: CATEGORIES });
  }));

  router.post('/', requirePerm('expenses'), body(['amount', 'category', 'date']), asyncH(async (req, res) => {
    const amount = toNum(req.body.amount);
    if (amount <= 0) return res.status(400).json({ error: 'Expense amount must be greater than zero' });
    const info = db.prepare('INSERT INTO expenses (project_id, category, amount, date, payment_method, description, created_by) VALUES (?,?,?,?,?,?,?)').run(
      toNum(req.body.project_id) || null, req.body.category, amount, req.body.date, req.body.payment_method || 'Cash',
      req.body.description || null, req.user.id
    );
    logAudit(req, 'expense.create', 'expenses', { projectId: toNum(req.body.project_id) || null, entityType: 'expense', entityId: info.lastInsertRowid, details: { amount, category: req.body.category } });
    res.status(201).json({ expense: db.prepare('SELECT * FROM expenses WHERE id=?').get(info.lastInsertRowid) });
  }));

  return router;
}
