import { Router } from 'express';
import { asyncH, requirePerm, body, logAudit } from '../middleware.js';
import { toNum } from '../utils.js';

const OUTPUT_TYPES = ['render', 'video', 'pdf', 'report', 'presentation', 'drawing', 'marketing', 'image', 'animation'];

export default function outputRoutes(db) {
  const router = Router();

  router.get('/', requirePerm('outputs'), asyncH(async (req, res) => {
    const { project_id, status } = req.query;
    let sql = 'SELECT o.*, p.code AS project_code, p.name AS project_name, d.original_name AS file_name FROM outputs o LEFT JOIN projects p ON p.id=o.project_id LEFT JOIN documents d ON d.id=o.document_id WHERE 1=1';
    const params = [];
    if (project_id && project_id !== 'all') { sql += ' AND o.project_id=?'; params.push(toNum(project_id)); }
    if (status && status !== 'all') { sql += ' AND o.status=?'; params.push(status); }
    sql += ' ORDER BY o.id DESC';
    const rows = db.prepare(sql).all(...params);
    const byType = OUTPUT_TYPES.map((t) => ({ type: t, count: rows.filter((r) => r.output_type === t).length }));
    res.json({ outputs: rows, outputTypes: OUTPUT_TYPES, byType });
  }));

  router.post('/', requirePerm('outputs'), body(['name', 'output_type']), asyncH(async (req, res) => {
    const info = db.prepare('INSERT INTO outputs (project_id, name, output_type, version, status, source, creator, document_id) VALUES (?,?,?,?,?,?,?,?)').run(
      toNum(req.body.project_id) || null, req.body.name.trim(), req.body.output_type, req.body.version || 'v1',
      req.body.status || 'Draft', req.body.source || 'Manual', req.body.creator || req.user.name, toNum(req.body.document_id) || null
    );
    logAudit(req, 'output.create', 'outputs', { projectId: toNum(req.body.project_id) || null, entityType: 'output', entityId: info.lastInsertRowid, details: { name: req.body.name } });
    res.status(201).json({ output: db.prepare('SELECT * FROM outputs WHERE id=?').get(info.lastInsertRowid) });
  }));

  router.put('/:id', body(['name']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    db.prepare('UPDATE outputs SET name=?, output_type=?, version=?, status=?, source=?, creator=? WHERE id=?').run(
      req.body.name.trim(), req.body.output_type || 'report', req.body.version || 'v1', req.body.status || 'Draft',
      req.body.source || 'Manual', req.body.creator || req.user.name, id
    );
    logAudit(req, 'output.update', 'outputs', { entityType: 'output', entityId: id });
    res.json({ output: db.prepare('SELECT * FROM outputs WHERE id=?').get(id) });
  }));

  return router;
}
