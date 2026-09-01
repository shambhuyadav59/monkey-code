import { Router } from 'express';
import { asyncH, requirePerm, body, logAudit } from '../middleware.js';
import { toNum, today } from '../utils.js';

export default function contractorRoutes(db) {
  const router = Router();

  function contractorDetail(db, c) {
    const payments = db.prepare('SELECT * FROM contractor_payments WHERE contractor_id=? ORDER BY id DESC').all(c.id);
    const paid = payments.reduce((s, p) => s + toNum(p.amount), 0);
    const progress = c.contract_amount > 0 ? Math.min(100, Math.round((paid / c.contract_amount) * 100)) : 0;
    const remaining = Math.max(0, c.contract_amount - paid - toNum(c.deductions) - toNum(c.retention));
    return { ...c, payments, paid, progress, remaining };
  }

  router.get('/', requirePerm('contractors'), asyncH(async (req, res) => {
    const { project_id, search } = req.query;
    let sql = 'SELECT c.*, p.code AS project_code, p.name AS project_name FROM contractors c LEFT JOIN projects p ON p.id=c.project_id WHERE 1=1';
    const params = [];
    if (project_id && project_id !== 'all') { sql += ' AND c.project_id=?'; params.push(toNum(project_id)); }
    if (search) { const like = `%${search}%`; sql += ' AND (c.name LIKE ? OR c.company LIKE ? OR c.work_package LIKE ?)'; params.push(like, like, like); }
    sql += ' ORDER BY c.id DESC';
    const rows = db.prepare(sql).all(...params).map((c) => contractorDetail(db, c));
    res.json({ contractors: rows });
  }));

  router.post('/', requirePerm('contractors'), body(['name', 'work_package', 'contract_amount']), asyncH(async (req, res) => {
    const contractAmount = toNum(req.body.contract_amount);
    const advance = toNum(req.body.advance);
    const retention = toNum(req.body.retention);
    const deductions = toNum(req.body.deductions);
    if (contractAmount < 0 || advance < 0 || retention < 0 || deductions < 0) {
      return res.status(400).json({ error: 'Contract amounts cannot be negative' });
    }
    const info = db.prepare(`INSERT INTO contractors (project_id, name, company, contact, work_package, contract_amount, advance, retention, deductions, paid_amount, status)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(
      toNum(req.body.project_id) || null, req.body.name.trim(), req.body.company || null, req.body.contact || null,
      req.body.work_package, contractAmount, advance, retention, deductions, 0, req.body.status || 'Active'
    );
    const id = info.lastInsertRowid;
    if (advance > 0) {
      db.prepare('INSERT INTO contractor_payments (contractor_id, project_id, amount, date, method, note, created_by) VALUES (?,?,?,?,?,?,?)').run(
        id, toNum(req.body.project_id) || null, advance, today(), 'Bank', 'Advance', req.user.id
      );
    }
    logAudit(req, 'contractor.create', 'contractors', { projectId: toNum(req.body.project_id) || null, entityType: 'contractor', entityId: id, details: { name: req.body.name } });
    res.status(201).json({ contractor: contractorDetail(db, db.prepare('SELECT * FROM contractors WHERE id=?').get(id)) });
  }));

  router.post('/:id/payment', requirePerm('contractors'), body(['amount']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    const c = db.prepare('SELECT * FROM contractors WHERE id=?').get(id);
    if (!c) return res.status(404).json({ error: 'Contractor not found' });
    const amount = toNum(req.body.amount);
    if (amount <= 0) return res.status(400).json({ error: 'Payment amount must be greater than zero' });
    const remaining = Math.max(0, toNum(c.contract_amount) - toNum(c.paid_amount) - toNum(c.deductions) - toNum(c.retention));
    if (amount > remaining + 1) return res.status(400).json({ error: `Payment exceeds remaining contract value (${remaining})` });
    db.prepare('INSERT INTO contractor_payments (contractor_id, project_id, amount, date, method, note, created_by) VALUES (?,?,?,?,?,?,?)').run(
      id, c.project_id, amount, req.body.date || today(), req.body.method || 'Bank', req.body.note || null, req.user.id
    );
    db.prepare('UPDATE contractors SET paid_amount = paid_amount + ? WHERE id=?').run(amount, id);
    db.prepare('INSERT INTO payments (contractor_id, project_id, direction, amount, date, method, reference, note, created_by) VALUES (?,?,?,?,?,?,?,?,?)').run(
      id, c.project_id, 'paid', amount, req.body.date || today(), req.body.method || 'Bank', req.body.reference || null, req.body.note || 'Contractor payment', req.user.id
    );
    logAudit(req, 'contractor.payment', 'payments', { projectId: c.project_id, entityType: 'contractor', entityId: id, details: { amount } });
    res.json({ contractor: contractorDetail(db, db.prepare('SELECT * FROM contractors WHERE id=?').get(id)) });
  }));

  router.put('/:id', requirePerm('contractors'), body(['name', 'work_package', 'contract_amount']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    db.prepare('UPDATE contractors SET name=?, company=?, contact=?, work_package=?, contract_amount=?, retention=?, deductions=?, status=? WHERE id=?').run(
      req.body.name.trim(), req.body.company || null, req.body.contact || null, req.body.work_package,
      toNum(req.body.contract_amount), toNum(req.body.retention), toNum(req.body.deductions),
      req.body.status || 'Active', id
    );
    logAudit(req, 'contractor.update', 'contractors', { entityType: 'contractor', entityId: id });
    res.json({ contractor: contractorDetail(db, db.prepare('SELECT * FROM contractors WHERE id=?').get(id)) });
  }));

  return router;
}
