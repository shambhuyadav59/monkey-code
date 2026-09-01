import { Router } from 'express';
import { genToken, hashPassword, verifyPassword } from '../utils.js';
import { SESSION_TTL_MS, ROLE_PERMISSIONS } from '../config.js';
import { asyncH, body, logAudit, publicUser, requireAuth, rateLimit } from '../middleware.js';

export default function authRoutes(db) {
  const router = Router();

  const loginLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 15, keyFn: (req) => req.ip + ':' + String(req.body?.email || '').toLowerCase() });

  router.post('/login', loginLimiter, body(['email', 'password']), asyncH(async (req, res) => {
    db.prepare("DELETE FROM sessions WHERE expires_at <= datetime('now')").run();
    const { email, password } = req.body;
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email).toLowerCase().trim());
    if (!user || !verifyPassword(password, user.password_hash)) {
      await new Promise((r) => setTimeout(r, 400));
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    if (!user.active) return res.status(403).json({ error: 'Account is disabled' });
    const token = genToken();
    db.prepare('INSERT INTO sessions (user_id, token, expires_at, ip) VALUES (?,?,?,?)')
      .run(user.id, token, new Date(Date.now() + SESSION_TTL_MS).toISOString().slice(0, 19).replace('T', ' '), req.ip || null);
    logAudit({ db, user: { id: user.id, name: user.name } }, 'auth.login', 'auth', { entityType: 'user', entityId: user.id });
    res.json({ token, user: publicUser(user) });
  }));

  router.use(requireAuth(db));

  router.post('/logout', (req, res) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (token) {
      const sess = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
      if (sess) {
        logAudit({ db, user: { id: sess.user_id, name: req.body.userName } }, 'auth.logout', 'auth', { entityType: 'user', entityId: sess.user_id });
      }
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    }
    res.json({ ok: true });
  });

  router.get('/me', asyncH(async (req, res) => {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const perms = ROLE_PERMISSIONS[user.role] || [];
    res.json({ user: { ...publicUser(user), permissions: perms.includes('*') ? null : perms } });
  }));

  router.post('/change-password', body(['current', 'next']), asyncH(async (req, res) => {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!verifyPassword(req.body.current, user.password_hash)) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }
    if (String(req.body.next).length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters' });
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(req.body.next), user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').run(user.id, req.user.sessionToken);
    logAudit(req, 'auth.change_password', 'auth', { entityType: 'user', entityId: user.id });
    res.json({ ok: true });
  }));

  return router;
}
