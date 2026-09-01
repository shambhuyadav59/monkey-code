import { Router } from 'express';
import { asyncH, requirePerm, body, logAudit } from '../middleware.js';
import { toNum } from '../utils.js';

export default function clientRoutes(db) {
  const router = Router();

  router.get('/', requirePerm('clients'), asyncH(async (req, res) => {
    const { search } = req.query;
    let rows;
    if (search) {
      const like = `%${search}%`;
      rows = db.prepare('SELECT * FROM clients WHERE name LIKE ? OR company LIKE ? OR phone LIKE ? OR email LIKE ? ORDER BY name').all(like, like, like, like);
    } else {
      rows = db.prepare('SELECT * FROM clients ORDER BY name').all();
    }
    const out = rows.map((c) => {
      const st = db.prepare("SELECT COUNT(*) c, COALESCE(SUM(CASE WHEN status NOT IN ('Paid','Cancelled') THEN total-paid_amount ELSE 0 END),0) out FROM invoices WHERE client_id=?").get(c.id);
      const proj = db.prepare('SELECT COUNT(*) c FROM projects WHERE client_id = ?').get(c.id);
      return { ...c, projects: proj.c, outstanding: st.out, invoice_count: st.c };
    });
    res.json({ clients: out });
  }));

  router.post('/', requirePerm('clients'), body(['name']), asyncH(async (req, res) => {
    const info = db.prepare('INSERT INTO clients (name, company, contact, phone, email, address, notes) VALUES (?,?,?,?,?,?,?)').run(
      req.body.name.trim(), req.body.company || null, req.body.contact || null,
      req.body.phone || null, req.body.email || null, req.body.address || null, req.body.notes || null
    );
    logAudit(req, 'client.create', 'clients', { entityType: 'client', entityId: info.lastInsertRowid, details: { name: req.body.name } });
    res.status(201).json({ client: db.prepare('SELECT * FROM clients WHERE id=?').get(info.lastInsertRowid) });
  }));

  router.put('/:id', requirePerm('clients'), body(['name']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    db.prepare('UPDATE clients SET name=?, company=?, contact=?, phone=?, email=?, address=?, notes=? WHERE id=?').run(
      req.body.name.trim(), req.body.company || null, req.body.contact || null,
      req.body.phone || null, req.body.email || null, req.body.address || null, req.body.notes || null, id
    );
    logAudit(req, 'client.update', 'clients', { entityType: 'client', entityId: id });
    res.json({ client: db.prepare('SELECT * FROM clients WHERE id=?').get(id) });
  }));

  return router;
}
