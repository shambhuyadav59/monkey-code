import { Router } from 'express';
import { asyncH, requirePerm, body, logAudit } from '../middleware.js';
import { toNum, safeJson } from '../utils.js';

export default function boqRoutes(db) {
  const router = Router();

  function vatRate() {
    const row = db.prepare('SELECT value FROM settings WHERE key=?').get('financial');
    return toNum(safeJson(row?.value, {}).vatRate, 13);
  }

  function boqSummary(db, projectId) {
    const rows = db.prepare('SELECT * FROM boq_items WHERE project_id=? ORDER BY sort, id').all(projectId);
    const subtotal = rows.reduce((s, r) => s + toNum(r.qty) * toNum(r.rate), 0);
    const vat = subtotal * (vatRate() / 100);
    return { items: rows, subtotal, vat, vatRate: vatRate(), grandTotal: subtotal + vat };
  }

  router.get('/:projectId', requirePerm('boq'), asyncH(async (req, res) => {
    const projectId = toNum(req.params.projectId);
    if (!db.prepare('SELECT 1 FROM projects WHERE id=?').get(projectId)) return res.status(404).json({ error: 'Project not found' });
    res.json(boqSummary(db, projectId));
  }));

  router.post('/:projectId/items', requirePerm('boq'), body(['category', 'qty', 'rate']), asyncH(async (req, res) => {
    const projectId = toNum(req.params.projectId);
    const qty = toNum(req.body.qty);
    const rate = toNum(req.body.rate);
    if (qty <= 0) return res.status(400).json({ error: 'BOQ quantity must be greater than zero' });
    if (rate < 0) return res.status(400).json({ error: 'BOQ rate cannot be negative' });
    const sort = db.prepare('SELECT COALESCE(MAX(sort),0) m FROM boq_items WHERE project_id=?').get(projectId).m + 1;
    const info = db.prepare('INSERT INTO boq_items (project_id, category, unit, qty, rate, sort) VALUES (?,?,?,?,?,?)').run(
      projectId, req.body.category.trim(), req.body.unit || 'LS', qty, rate, sort
    );
    logAudit(req, 'boq.item_add', 'boq', { projectId, entityType: 'boq_item', entityId: info.lastInsertRowid, details: { category: req.body.category } });
    res.status(201).json(boqSummary(db, projectId));
  }));

  router.put('/:projectId/items/:itemId', requirePerm('boq'), body(['category', 'qty', 'rate']), asyncH(async (req, res) => {
    const projectId = toNum(req.params.projectId);
    const qty = toNum(req.body.qty);
    const rate = toNum(req.body.rate);
    if (qty <= 0) return res.status(400).json({ error: 'BOQ quantity must be greater than zero' });
    if (rate < 0) return res.status(400).json({ error: 'BOQ rate cannot be negative' });
    db.prepare('UPDATE boq_items SET category=?, unit=?, qty=?, rate=? WHERE id=? AND project_id=?').run(
      req.body.category.trim(), req.body.unit || 'LS', qty, rate, toNum(req.params.itemId), projectId
    );
    logAudit(req, 'boq.item_update', 'boq', { projectId, entityType: 'boq_item', entityId: toNum(req.params.itemId) });
    res.json(boqSummary(db, projectId));
  }));

  router.delete('/:projectId/items/:itemId', requirePerm('boq'), asyncH(async (req, res) => {
    const projectId = toNum(req.params.projectId);
    db.prepare('DELETE FROM boq_items WHERE id=? AND project_id=?').run(toNum(req.params.itemId), projectId);
    logAudit(req, 'boq.item_delete', 'boq', { projectId, entityType: 'boq_item', entityId: toNum(req.params.itemId) });
    res.json(boqSummary(db, projectId));
  }));

  return router;
}
