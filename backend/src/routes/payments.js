import { Router } from 'express';
import { asyncH, requirePerm } from '../middleware.js';
import { toNum, today } from '../utils.js';

export default function paymentRoutes(db) {
  const router = Router();

  router.get('/', requirePerm('payments'), asyncH(async (req, res) => {
    const { direction, from, to } = req.query;
    let sql = `SELECT pm.*, i.invoice_no, c.name AS contractor_name, p.code AS project_code, u.name AS created_by_name
      FROM payments pm
      LEFT JOIN invoices i ON i.id = pm.invoice_id
      LEFT JOIN contractors c ON c.id = pm.contractor_id
      LEFT JOIN projects p ON p.id = pm.project_id
      LEFT JOIN users u ON u.id = pm.created_by
      WHERE 1=1`;
    const params = [];
    if (direction && direction !== 'all') { sql += ' AND pm.direction=?'; params.push(direction); }
    if (from) { sql += ' AND pm.date >= ?'; params.push(from); }
    if (to) { sql += ' AND pm.date <= ?'; params.push(to); }
    sql += ' ORDER BY pm.date DESC, pm.id DESC';
    const rows = db.prepare(sql).all(...params);
    const received = rows.filter((r) => r.direction === 'received').reduce((s, r) => s + toNum(r.amount), 0);
    const paid = rows.filter((r) => r.direction === 'paid').reduce((s, r) => s + toNum(r.amount), 0);
    res.json({ payments: rows, summary: { received, paid, net: received - paid } });
  }));

  router.get('/summary', requirePerm('payments'), asyncH(async (req, res) => {
    const all = db.prepare('SELECT * FROM payments').all();
    const monthly = {};
    for (const p of all) {
      const key = (p.date || '').slice(0, 7);
      if (!key) continue;
      if (!monthly[key]) monthly[key] = { received: 0, paid: 0 };
      monthly[key][p.direction === 'received' ? 'received' : 'paid'] += toNum(p.amount);
    }
    const cashflow = Object.entries(monthly).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([m, v]) => ({ month: m, ...v, net: v.received - v.paid }));
    res.json({ cashflow });
  }));

  return router;
}
