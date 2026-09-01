import { Router } from 'express';
import { asyncH, requirePerm, body, logAudit, notify } from '../middleware.js';
import { toNum, nextProjectCode, safeJson, makeCode, today } from '../utils.js';
import { projectProgress } from './dashboard.js';

const PROJECT_STATUSES = ['Lead', 'Proposal', 'Approved', 'Planning', 'Design', 'Engineering', 'Documentation', 'BOQ', 'Construction', 'Monitoring', 'Completion', 'Handover', 'Archived'];
const TIERS = ['Diamond', 'Gold', 'Silver', 'Custom'];

function projectDetail(db, id) {
  const p = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  if (!p) return null;
  const client = p.client_id ? db.prepare('SELECT * FROM clients WHERE id = ?').get(p.client_id) : null;
  const progress = projectProgress(db, p);
  const boqCount = db.prepare('SELECT COUNT(*) c FROM boq_items WHERE project_id = ?').get(id).c;
  const docCount = db.prepare('SELECT COUNT(*) c FROM documents WHERE project_id = ?').get(id).c;
  const taskCount = db.prepare('SELECT COUNT(*) c FROM tasks WHERE project_id = ?').get(id).c;
  const phases = db.prepare('SELECT * FROM construction_phases WHERE project_id = ? ORDER BY id').all(id);
  const totals = db.prepare('SELECT COALESCE(SUM(total),0) billed, COALESCE(SUM(paid_amount),0) paid FROM invoices WHERE project_id = ?').get(id);
  const expenses = db.prepare('SELECT COALESCE(SUM(amount),0) s FROM expenses WHERE project_id = ?').get(id).s;
  return {
    ...p,
    client: client ? { id: client.id, name: client.name, company: client.company, phone: client.phone, email: client.email } : null,
    team_ids: safeJson(p.team_ids, []),
    progress,
    stats: { boqCount, docCount, taskCount, billed: totals.billed, paid: totals.paid, expenses, outstanding: Math.max(0, totals.billed - totals.paid) },
    construction_phases: phases
  };
}

export default function projectRoutes(db) {
  const router = Router();

  router.get('/', requirePerm('projects'), asyncH(async (req, res) => {
    const { status, search, client_id } = req.query;
    let sql = 'SELECT p.*, c.name AS client_name FROM projects p LEFT JOIN clients c ON c.id = p.client_id';
    const where = [];
    const params = [];
    if (status && status !== 'all') {
      if (status === 'active') where.push("p.status NOT IN ('Archived','Completion','Handover')");
      else where.push('p.status = ?'), params.push(status);
    }
    if (client_id) where.push('p.client_id = ?'), params.push(client_id);
    if (search) {
      where.push('(p.name LIKE ? OR p.code LIKE ? OR p.location LIKE ? OR c.name LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (where.length) sql += ' WHERE ' + where.join(' AND ');
    sql += ' ORDER BY p.created_at DESC';
    const rows = db.prepare(sql).all(...params);
    res.json({ projects: rows.map((p) => ({ ...p, progress: projectProgress(db, p) })) });
  }));

  router.get('/statuses', (req, res) => res.json({ statuses: PROJECT_STATUSES, tiers: TIERS }));

  router.post('/', requirePerm('projects'), body(['name']), asyncH(async (req, res) => {
    const area = req.body.area != null ? toNum(req.body.area) : null;
    const budget = req.body.budget != null ? toNum(req.body.budget) : null;
    if (area != null && area < 0) return res.status(400).json({ error: 'Area cannot be negative' });
    if (budget != null && budget < 0) return res.status(400).json({ error: 'Budget cannot be negative' });
    const code = nextProjectCode(db);
    const info = db.prepare(`INSERT INTO projects (code, name, client_id, type, location, area, floors, budget, tier, status, style, start_date, completion_date, notes, team_ids, created_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      code, req.body.name.trim(), req.body.client_id || null, req.body.type || null,
      req.body.location || null, area,
      req.body.floors || null, budget,
      req.body.tier || 'Silver', PROJECT_STATUSES.includes(req.body.status) ? req.body.status : 'Lead',
      req.body.style || null, req.body.start_date || null, req.body.completion_date || null,
      req.body.notes || null, req.body.team_ids ? JSON.stringify(req.body.team_ids) : null, req.user.id
    );
    const id = info.lastInsertRowid;
    if (req.body.autoPhases && !db.prepare('SELECT 1 FROM construction_phases WHERE project_id = ?').get(id)) {
      const phases = ['Foundation & Footing', 'Ground Floor Slab', 'First Floor Columns', 'First Floor Slab', 'Second Floor Structure', 'Third Floor Structure', 'Masonry & Plaster', 'Electrical & Plumbing', 'Finishes & Interior', 'Landscape & Handover'];
      const ins = db.prepare('INSERT INTO construction_phases (project_id, name, pct, status) VALUES (?,?,0,?)');
      phases.forEach((name) => ins.run(id, name, 'pending'));
    }
    logAudit(req, 'project.create', 'projects', { projectId: id, entityType: 'project', entityId: id, details: { code, name: req.body.name } });
    res.status(201).json({ project: projectDetail(db, id) });
  }));

  router.get('/:id', asyncH(async (req, res) => {
    const p = projectDetail(db, toNum(req.params.id));
    if (!p) return res.status(404).json({ error: 'Project not found' });
    res.json({ project: p });
  }));

  router.put('/:id', requirePerm('projects'), body(['name']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    const existing = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Project not found' });
    const status = PROJECT_STATUSES.includes(req.body.status) ? req.body.status : existing.status;
    const team = req.body.team_ids !== undefined ? JSON.stringify(req.body.team_ids) : existing.team_ids;
    db.prepare(`UPDATE projects SET name=?, client_id=?, type=?, location=?, area=?, floors=?, budget=?, tier=?, status=?, style=?, start_date=?, completion_date=?, notes=?, team_ids=?, updated_at=datetime('now') WHERE id=?`).run(
      req.body.name.trim(), req.body.client_id !== undefined ? req.body.client_id : existing.client_id,
      req.body.type !== undefined ? req.body.type : existing.type,
      req.body.location !== undefined ? req.body.location : existing.location,
      req.body.area !== undefined ? toNum(req.body.area) : existing.area,
      req.body.floors !== undefined ? req.body.floors : existing.floors,
      req.body.budget !== undefined ? toNum(req.body.budget) : existing.budget,
      req.body.tier !== undefined ? req.body.tier : existing.tier,
      status, req.body.style !== undefined ? req.body.style : existing.style,
      req.body.start_date !== undefined ? req.body.start_date : existing.start_date,
      req.body.completion_date !== undefined ? req.body.completion_date : existing.completion_date,
      req.body.notes !== undefined ? req.body.notes : existing.notes,
      team, id
    );
    if (status !== existing.status && ['Construction', 'Completion', 'Handover', 'Archived'].includes(status)) {
      notify(db, existing.created_by || req.user.id, `Project ${existing.code} moved to ${status}`, 'info', `/projects/${id}`);
    }
    logAudit(req, 'project.update', 'projects', { projectId: id, entityType: 'project', entityId: id, details: { from: existing.status, to: status } });
    res.json({ project: projectDetail(db, id) });
  }));

  router.post('/:id/phases', body(['name', 'pct']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    const pct = Math.min(100, Math.max(0, toNum(req.body.pct)));
    const status = pct === 100 ? 'complete' : pct > 0 ? 'active' : 'pending';
    let phase;
    if (req.body.phase_id) {
      phase = db.prepare('UPDATE construction_phases SET pct=?, status=?, name=? WHERE id=? AND project_id=?').run(pct, status, req.body.name, toNum(req.body.phase_id), id);
    } else {
      const existing = db.prepare('SELECT * FROM construction_phases WHERE project_id=? AND name=?').get(id, req.body.name);
      if (existing) phase = db.prepare('UPDATE construction_phases SET pct=?, status=? WHERE id=?').run(pct, status, existing.id);
      else phase = db.prepare('INSERT INTO construction_phases (project_id, name, pct, status) VALUES (?,?,?,?)').run(id, req.body.name, pct, status);
    }
    logAudit(req, 'project.phase_update', 'construction', { projectId: id, entityType: 'phase', entityId: req.body.phase_id || phase.lastInsertRowid, details: { name: req.body.name, pct } });
    res.json({ ok: true });
  }));

  return router;
}
