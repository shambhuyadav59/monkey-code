import { Router } from 'express';
import { asyncH, requireRole, requirePerm, body, logAudit, notify } from '../middleware.js';
import { safeJson, toNum } from '../utils.js';

const DEFAULTS = {
  company: { name: 'SAAM Architect Pvt. Ltd.', logoText: 'SAAM', address: 'Janakpurdham, Dhanusha, Nepal', phone: '+977-41-520000', email: 'office@saamarchitect.com', pan: '', vatNo: '', tagline: 'Architecture with Precision' },
  financial: { currency: 'NPR', vatRate: 13, invoicePrefix: 'INV', invoiceNext: 22 },
  document: { letterhead: true, footerNote: 'This document is the property of SAAM Architect Pvt. Ltd.' },
  storage: { mode: 'local', backupEnabled: true, backupDir: './data/backups' },
  notifications: { emailEnabled: false, systemEnabled: true },
  projectDefaults: { numbering: 'P-YYYY-NNN', defaultTier: 'Silver' }
};

export default function settingsRoutes(db) {
  const router = Router();

  router.get('/', asyncH(async (req, res) => {
    const out = {};
    for (const key of Object.keys(DEFAULTS)) {
      const row = db.prepare('SELECT value FROM settings WHERE key=?').get(key);
      out[key] = row ? safeJson(row.value, DEFAULTS[key]) : DEFAULTS[key];
    }
    out.projectStatuses = ['Lead', 'Proposal', 'Approved', 'Planning', 'Design', 'Engineering', 'Documentation', 'BOQ', 'Construction', 'Monitoring', 'Completion', 'Handover', 'Archived'];
    res.json({ settings: out });
  }));

  router.put('/:key', requireRole(db, ['owner', 'admin']), asyncH(async (req, res) => {
    const key = req.params.key;
    if (!Object.prototype.hasOwnProperty.call(DEFAULTS, key)) return res.status(400).json({ error: 'Unknown setting key' });
    const value = JSON.stringify(req.body.value ?? DEFAULTS[key]);
    db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, value);
    logAudit(req, 'settings.update', 'settings', { entityType: 'setting', entityId: key, details: { key } });
    notify(db, req.user.id, `Settings updated: ${key}`, 'info', null);
    res.json({ ok: true });
  }));

  router.get('/notifications', asyncH(async (req, res) => {
    const rows = db.prepare('SELECT * FROM notifications WHERE user_id=? OR user_id IS NULL ORDER BY id DESC LIMIT 30').all(req.user.id);
    const unread = db.prepare('SELECT COUNT(*) c FROM notifications WHERE (user_id=? OR user_id IS NULL) AND read=0').get(req.user.id).c;
    res.json({ notifications: rows, unread });
  }));

  router.post('/notifications/read', asyncH(async (req, res) => {
    db.prepare('UPDATE notifications SET read=1 WHERE (user_id=? OR user_id IS NULL) AND read=0').run(req.user.id);
    res.json({ ok: true });
  }));

  router.post('/notifications/send', requireRole(db, ['owner', 'admin']), body(['message', 'user_id']), asyncH(async (req, res) => {
    notify(db, toNum(req.body.user_id) || null, req.body.message, req.body.type || 'info', req.body.link || null);
    logAudit(req, 'notification.send', 'team', { entityType: 'notification', details: { to: req.body.user_id } });
    res.json({ ok: true });
  }));

  router.post('/backup', requireRole(db, ['owner', 'admin']), asyncH(async (req, res) => {
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map((t) => t.name);
    const dump = {};
    for (const t of tables) {
      dump[t] = db.prepare(`SELECT * FROM ${t}`).all();
    }
    dump._meta = { exported_at: new Date().toISOString(), exported_by: req.user.name, version: '1.0' };
    logAudit(req, 'backup.create', 'settings', { entityType: 'backup', details: { tables: tables.length } });
    res.type('application/json').attachment(`saam-backup-${new Date().toISOString().slice(0, 10)}.json`).send(JSON.stringify(dump, null, 2));
  }));

  return router;
}
