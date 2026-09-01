import { Router } from 'express';
import { asyncH, requirePerm, body, logAudit } from '../middleware.js';
import { toNum, today } from '../utils.js';

export default function labourRoutes(db) {
  const router = Router();

  function workerDetail(db, w) {
    const att = db.prepare('SELECT COUNT(*) days, COALESCE(SUM(amount),0) amt, COALESCE(SUM(overtime_hours),0) ot FROM attendance WHERE worker_id=?').get(w.id);
    const advances = db.prepare('SELECT COALESCE(SUM(amount),0) s FROM worker_advances WHERE worker_id=?').get(w.id).s;
    const payments = db.prepare("SELECT COALESCE(SUM(amount),0) s FROM attendance WHERE worker_id=? AND status='paid'").get(w.id).s;
    return { ...w, days: att.days, earned: att.amt, overtimeHours: att.ot, advances, payable: Math.max(0, att.amt - advances) };
  }

  router.get('/', requirePerm('labour'), asyncH(async (req, res) => {
    const { project_id, search } = req.query;
    let sql = 'SELECT * FROM workers WHERE 1=1';
    const params = [];
    if (project_id && project_id !== 'all') { sql += ' AND project_id=?'; params.push(toNum(project_id)); }
    if (search) { const like = `%${search}%`; sql += ' AND (name LIKE ? OR role LIKE ?)'; params.push(like, like); }
    sql += ' ORDER BY name';
    const workers = db.prepare(sql).all(...params).map((w) => workerDetail(db, w));
    const summary = {
      workers: db.prepare('SELECT COUNT(*) c FROM workers WHERE active=1').get().c,
      costToday: db.prepare('SELECT COALESCE(SUM(amount),0) s FROM attendance WHERE date=?').get(today()).s,
      costMonth: db.prepare("SELECT COALESCE(SUM(amount),0) s FROM attendance WHERE date >= date('now','start of month')").get().s,
      advancesOutstanding: db.prepare('SELECT COALESCE(SUM(amount),0) s FROM worker_advances').get().s
    };
    res.json({ workers, summary });
  }));

  router.post('/', requirePerm('labour'), body(['name', 'role', 'rate']), asyncH(async (req, res) => {
    const rate = toNum(req.body.rate);
    if (rate <= 0) return res.status(400).json({ error: 'Worker rate must be greater than zero' });
    const info = db.prepare('INSERT INTO workers (project_id, name, role, rate, rate_unit, phone, is_contractor_staff) VALUES (?,?,?,?,?,?,?)').run(
      toNum(req.body.project_id) || null, req.body.name.trim(), req.body.role, rate,
      req.body.rate_unit || 'day', req.body.phone || null, req.body.is_contractor_staff ? 1 : 0
    );
    logAudit(req, 'labour.worker_add', 'labour', { projectId: toNum(req.body.project_id) || null, entityType: 'worker', entityId: info.lastInsertRowid, details: { name: req.body.name } });
    res.status(201).json({ worker: workerDetail(db, db.prepare('SELECT * FROM workers WHERE id=?').get(info.lastInsertRowid)) });
  }));

  router.post('/:id/attendance', requirePerm('labour'), body(['date']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    const w = db.prepare('SELECT * FROM workers WHERE id=?').get(id);
    if (!w) return res.status(404).json({ error: 'Worker not found' });
    const hours = toNum(req.body.hours, 8);
    const ot = toNum(req.body.overtime_hours);
    if (hours < 0 || ot < 0) return res.status(400).json({ error: 'Hours cannot be negative' });
    const rate = toNum(req.body.rate, w.rate);
    const amount = rate * hours + rate * ot;
    const dup = db.prepare('SELECT * FROM attendance WHERE worker_id=? AND date=?').get(id, req.body.date);
    let attId;
    if (dup) {
      db.prepare('UPDATE attendance SET hours=?, overtime_hours=?, amount=?, status=? WHERE id=?').run(hours, ot, amount, req.body.status || 'present', dup.id);
      attId = dup.id;
    } else {
      const info = db.prepare('INSERT INTO attendance (worker_id, project_id, date, hours, overtime_hours, rate, amount, status) VALUES (?,?,?,?,?,?,?,?)').run(
        id, w.project_id, req.body.date, hours, ot, rate, amount, req.body.status || 'present'
      );
      attId = info.lastInsertRowid;
    }
    logAudit(req, 'labour.attendance', 'labour', { projectId: w.project_id, entityType: 'attendance', entityId: attId, details: { date: req.body.date, amount } });
    res.json({ ok: true, attendance_id: attId });
  }));

  router.post('/:id/advance', requirePerm('labour'), body(['amount']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    const w = db.prepare('SELECT * FROM workers WHERE id=?').get(id);
    if (!w) return res.status(404).json({ error: 'Worker not found' });
    const amount = toNum(req.body.amount);
    if (amount <= 0) return res.status(400).json({ error: 'Advance amount must be greater than zero' });
    const info = db.prepare('INSERT INTO worker_advances (worker_id, project_id, amount, date, note) VALUES (?,?,?,?,?)').run(
      id, w.project_id, amount, req.body.date || today(), req.body.note || null
    );
    logAudit(req, 'labour.advance', 'labour', { projectId: w.project_id, entityType: 'advance', entityId: info.lastInsertRowid, details: { amount: req.body.amount } });
    res.status(201).json({ ok: true });
  }));

  return router;
}
