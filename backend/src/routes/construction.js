import { Router } from 'express';
import { asyncH, body, logAudit } from '../middleware.js';
import { toNum, makeCode } from '../utils.js';

export default function constructionRoutes(db) {
  const router = Router();

  router.get('/rfi', asyncH(async (req, res) => {
    const { project_id, status } = req.query;
    let sql = 'SELECT r.*, p.code AS project_code FROM rfi r LEFT JOIN projects p ON p.id=r.project_id WHERE 1=1';
    const params = [];
    if (project_id && project_id !== 'all') { sql += ' AND r.project_id=?'; params.push(toNum(project_id)); }
    if (status && status !== 'all') { sql += ' AND r.status=?'; params.push(status); }
    sql += ' ORDER BY r.id DESC';
    res.json({ rfi: db.prepare(sql).all(...params) });
  }));

  router.post('/rfi', body(['subject']), asyncH(async (req, res) => {
    const projectId = toNum(req.body.project_id);
    const number = makeCode(db, 'rfi', 'number', 'RFI', 1);
    const info = db.prepare('INSERT INTO rfi (project_id, number, subject, description, status, priority, due_date, assigned_to, created_by) VALUES (?,?,?,?,?,?,?,?,?)').run(
      projectId || null, number, req.body.subject.trim(), req.body.description || null,
      req.body.status || 'Open', req.body.priority || 'Medium', req.body.due_date || null,
      req.body.assigned_to || null, req.user.id
    );
    logAudit(req, 'construction.rfi_create', 'construction', { projectId: projectId || null, entityType: 'rfi', entityId: info.lastInsertRowid, details: { number } });
    res.status(201).json({ rfi: db.prepare('SELECT * FROM rfi WHERE id=?').get(info.lastInsertRowid) });
  }));

  router.put('/rfi/:id', asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    const existing = db.prepare('SELECT * FROM rfi WHERE id=?').get(id);
    if (!existing) return res.status(404).json({ error: 'RFI not found' });
    db.prepare('UPDATE rfi SET subject=?, description=?, status=?, priority=?, due_date=?, assigned_to=? WHERE id=?').run(
      req.body.subject || existing.subject, req.body.description !== undefined ? req.body.description : existing.description,
      req.body.status || existing.status, req.body.priority || existing.priority,
      req.body.due_date || existing.due_date, req.body.assigned_to !== undefined ? req.body.assigned_to : existing.assigned_to, id
    );
    logAudit(req, 'construction.rfi_update', 'construction', { projectId: existing.project_id, entityType: 'rfi', entityId: id, details: { status: req.body.status || existing.status } });
    res.json({ rfi: db.prepare('SELECT * FROM rfi WHERE id=?').get(id) });
  }));

  return router;
}
