import { Router } from 'express';
import { asyncH, requireRole, requirePerm, body, logAudit, publicUser } from '../middleware.js';
import { toNum, hashPassword, genToken } from '../utils.js';
import { ROLE_PERMISSIONS } from '../config.js';

export default function teamRoutes(db) {
  const router = Router();
  const ROLE_NAMES = ['owner', 'admin', 'architect', 'engineer', 'project_manager', 'accountant', 'site_supervisor', 'designer', 'team', 'client'];

  router.get('/', requirePerm('team'), asyncH(async (req, res) => {
    const users = db.prepare('SELECT * FROM users ORDER BY id').all().map(publicUser);
    const withMeta = users.map((u) => {
      const tasks = db.prepare("SELECT COUNT(*) c FROM tasks WHERE assignee = ? AND status NOT IN ('Complete')").get(u.name).c;
      return { ...u, openTasks: tasks };
    });
    res.json({ users: withMeta, roles: ROLE_NAMES, permissions: ROLE_PERMISSIONS });
  }));

  router.post('/', requireRole(db, ['owner', 'admin']), body(['name', 'email', 'password', 'role']), asyncH(async (req, res) => {
    if (!ROLE_NAMES.includes(req.body.role)) return res.status(400).json({ error: 'Invalid role' });
    const email = String(req.body.email).toLowerCase().trim();
    if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) return res.status(409).json({ error: 'Email already in use' });
    if (String(req.body.password).length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    const info = db.prepare('INSERT INTO users (name, email, password_hash, role, phone, title) VALUES (?,?,?,?,?,?)').run(
      req.body.name.trim(), email, hashPassword(req.body.password), req.body.role, req.body.phone || null, req.body.title || null
    );
    logAudit(req, 'user.create', 'team', { entityType: 'user', entityId: info.lastInsertRowid, details: { email, role: req.body.role } });
    res.status(201).json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(info.lastInsertRowid)) });
  }));

  router.put('/:id', requireRole(db, ['owner', 'admin']), body(['name', 'email', 'role']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    const existing = db.prepare('SELECT * FROM users WHERE id=?').get(id);
    if (!existing) return res.status(404).json({ error: 'User not found' });
    const email = String(req.body.email).toLowerCase().trim();
    const dup = db.prepare('SELECT 1 FROM users WHERE email=? AND id!=?').get(email, id);
    if (dup) return res.status(409).json({ error: 'Email already in use' });
    db.prepare('UPDATE users SET name=?, email=?, role=?, phone=?, title=? WHERE id=?').run(
      req.body.name.trim(), email, req.body.role, req.body.phone || null, req.body.title || null, id
    );
    logAudit(req, 'user.update', 'team', { entityType: 'user', entityId: id, details: { role: req.body.role } });
    res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(id)) });
  }));

  router.post('/:id/reset-password', requireRole(db, ['owner', 'admin']), body(['password']), asyncH(async (req, res) => {
    if (String(req.body.password).length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(req.body.password), toNum(req.params.id));
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(toNum(req.params.id));
    logAudit(req, 'user.password_reset', 'team', { entityType: 'user', entityId: toNum(req.params.id) });
    res.json({ ok: true });
  }));

  return router;
}
