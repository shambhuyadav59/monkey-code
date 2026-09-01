import { Router } from 'express';
import { asyncH, requirePerm, body, logAudit } from '../middleware.js';
import { toNum, today } from '../utils.js';

export default function materialRoutes(db) {
  const router = Router();

  function materialDetail(db, m) {
    const supplier = m.supplier_id ? db.prepare('SELECT name FROM suppliers WHERE id=?').get(m.supplier_id) : null;
    const issued = db.prepare('SELECT COALESCE(SUM(qty),0) s FROM material_issues WHERE material_id=?').get(m.id).s;
    const purchased = db.prepare('SELECT COALESCE(SUM(qty),0) s FROM purchases WHERE material_id=?').get(m.id).s;
    return { ...m, supplier: supplier ? supplier.name : '—', issued, purchased, lowStock: m.stock_qty <= m.min_stock && m.min_stock > 0 };
  }

  router.get('/', requirePerm('materials'), asyncH(async (req, res) => {
    const { search, category, low } = req.query;
    let sql = 'SELECT * FROM materials WHERE 1=1';
    const params = [];
    if (search) { const like = `%${search}%`; sql += ' AND (name LIKE ? OR category LIKE ?)'; params.push(like, like); }
    if (category && category !== 'all') { sql += ' AND category=?'; params.push(category); }
    if (low === '1') { sql += ' AND stock_qty <= min_stock AND min_stock > 0'; }
    sql += ' ORDER BY name';
    const rows = db.prepare(sql).all(...params).map((m) => materialDetail(db, m));
    const totalStock = db.prepare('SELECT COALESCE(SUM(stock_qty*unit_cost),0) s FROM materials').get().s;
    const lowCount = db.prepare('SELECT COUNT(*) c FROM materials WHERE stock_qty <= min_stock AND min_stock > 0').get().c;
    const recent = db.prepare('SELECT p.*, m.name AS material_name, s.name AS supplier_name FROM purchases p LEFT JOIN materials m ON m.id=p.material_id LEFT JOIN suppliers s ON s.id=p.supplier_id ORDER BY p.id DESC LIMIT 6').all();
    const projectUsage = db.prepare(`SELECT p.code, p.name, COALESCE(SUM(mi.qty * m.unit_cost),0) value FROM material_issues mi JOIN projects p ON p.id=mi.project_id JOIN materials m ON m.id=mi.material_id GROUP BY mi.project_id ORDER BY value DESC`).all();
    res.json({ materials: rows, totalStock, lowCount, recent, projectUsage, suppliers: db.prepare('SELECT * FROM suppliers ORDER BY name').all() });
  }));

  router.post('/', requirePerm('materials'), body(['name', 'unit']), asyncH(async (req, res) => {
    const unitCost = toNum(req.body.unit_cost);
    const stock = toNum(req.body.stock_qty);
    const minStock = toNum(req.body.min_stock);
    if (unitCost < 0 || stock < 0 || minStock < 0) {
      return res.status(400).json({ error: 'Unit cost, stock and minimum stock cannot be negative' });
    }
    const info = db.prepare('INSERT INTO materials (name, category, unit, unit_cost, stock_qty, min_stock, supplier_id) VALUES (?,?,?,?,?,?,?)').run(
      req.body.name.trim(), req.body.category || 'General', req.body.unit, unitCost,
      stock, minStock, toNum(req.body.supplier_id) || null
    );
    logAudit(req, 'material.create', 'materials', { entityType: 'material', entityId: info.lastInsertRowid, details: { name: req.body.name } });
    res.status(201).json({ material: materialDetail(db, db.prepare('SELECT * FROM materials WHERE id=?').get(info.lastInsertRowid)) });
  }));

  router.put('/:id', requirePerm('materials'), body(['name', 'unit']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    db.prepare('UPDATE materials SET name=?, category=?, unit=?, unit_cost=?, stock_qty=?, min_stock=?, supplier_id=? WHERE id=?').run(
      req.body.name.trim(), req.body.category || 'General', req.body.unit, toNum(req.body.unit_cost),
      req.body.stock_qty !== undefined ? toNum(req.body.stock_qty) : 0, toNum(req.body.min_stock),
      req.body.supplier_id != null ? toNum(req.body.supplier_id) : null, id
    );
    logAudit(req, 'material.update', 'materials', { entityType: 'material', entityId: id });
    res.json({ material: materialDetail(db, db.prepare('SELECT * FROM materials WHERE id=?').get(id)) });
  }));

  router.post('/:id/purchase', requirePerm('materials'), body(['qty', 'unit_cost']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    const m = db.prepare('SELECT * FROM materials WHERE id=?').get(id);
    if (!m) return res.status(404).json({ error: 'Material not found' });
    const qty = toNum(req.body.qty);
    const cost = req.body.unit_cost != null ? toNum(req.body.unit_cost) : m.unit_cost;
    if (qty <= 0) return res.status(400).json({ error: 'Purchase quantity must be greater than zero' });
    if (cost < 0) return res.status(400).json({ error: 'Unit cost cannot be negative' });
    db.prepare('INSERT INTO purchases (material_id, project_id, supplier_id, qty, unit_cost, date, status, created_by) VALUES (?,?,?,?,?,?,?,?)').run(
      id, toNum(req.body.project_id) || null, m.supplier_id, qty, cost, req.body.date || today(), 'received', req.user.id
    );
    db.prepare('UPDATE materials SET stock_qty = stock_qty + ?, unit_cost=? WHERE id=?').run(qty, cost, id);
    logAudit(req, 'material.purchase', 'materials', { projectId: toNum(req.body.project_id) || null, entityType: 'material', entityId: id, details: { qty, cost } });
    res.json({ material: materialDetail(db, db.prepare('SELECT * FROM materials WHERE id=?').get(id)) });
  }));

  router.post('/:id/issue', requirePerm('materials'), body(['qty', 'project_id']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    const m = db.prepare('SELECT * FROM materials WHERE id=?').get(id);
    if (!m) return res.status(404).json({ error: 'Material not found' });
    const qty = toNum(req.body.qty);
    if (qty <= 0) return res.status(400).json({ error: 'Issue quantity must be greater than zero' });
    if (qty > m.stock_qty) return res.status(400).json({ error: `Insufficient stock. Only ${m.stock_qty} ${m.unit} available.` });
    db.prepare('INSERT INTO material_issues (material_id, project_id, qty, date, purpose, created_by) VALUES (?,?,?,?,?,?)').run(
      id, toNum(req.body.project_id), qty, req.body.date || today(), req.body.purpose || 'Site use', req.user.id
    );
    db.prepare('UPDATE materials SET stock_qty = stock_qty - ? WHERE id=?').run(qty, id);
    logAudit(req, 'material.issue', 'materials', { projectId: toNum(req.body.project_id) || null, entityType: 'material', entityId: id, details: { qty } });
    res.json({ material: materialDetail(db, db.prepare('SELECT * FROM materials WHERE id=?').get(id)) });
  }));

  return router;
}
