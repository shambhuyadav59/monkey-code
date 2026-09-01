import { SESSION_TTL_MS, ROLE_PERMISSIONS } from './config.js';
import { nowISO } from './utils.js';

export function asyncH(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

export function requireAuth(db) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Authentication required' });
    const sess = db.prepare(`
      SELECT s.*, u.name AS user_name, u.role, u.email, u.active
      FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.expires_at > ?
    `).get(token, nowISO());
    if (!sess) return res.status(401).json({ error: 'Session expired or invalid' });
    if (!sess.active) return res.status(403).json({ error: 'Account disabled' });
    req.user = { id: sess.user_id, name: sess.user_name, role: sess.role, email: sess.email, sessionToken: token };
    req.db = db;
    next();
  };
}

export function requireRole(db, roles) {
  return (req, res, next) => {
    if (req.user && roles.includes(req.user.role)) return next();
    return res.status(403).json({ error: 'You do not have permission to perform this action' });
  };
}

export function hasPermission(user, permission) {
  if (!user) return false;
  const perms = ROLE_PERMISSIONS[user.role] || [];
  return perms.includes('*') || perms.includes(permission);
}

export function requirePerm(permission) {
  return (req, res, next) => {
    if (hasPermission(req.user, permission)) return next();
    return res.status(403).json({ error: 'You do not have permission to perform this action' });
  };
}

export function body(requiredFields = []) {
  return (req, res, next) => {
    const missing = requiredFields.filter((f) => req.body[f] === undefined || req.body[f] === null || req.body[f] === '');
    if (missing.length) {
      return res.status(400).json({ error: `Missing required field(s): ${missing.join(', ')}` });
    }
    next();
  };
}

const rateBuckets = new Map();

export function rateLimit({ windowMs = 10 * 60 * 1000, max = 20, keyFn = (req) => req.ip } = {}) {
  return (req, res, next) => {
    const key = keyFn(req);
    const now = Date.now();
    const bucket = rateBuckets.get(key) || { hits: 0, resetAt: now + windowMs };
    if (now > bucket.resetAt) {
      bucket.hits = 0;
      bucket.resetAt = now + windowMs;
    }
    bucket.hits += 1;
    rateBuckets.set(key, bucket);
    if (bucket.hits > max) {
      return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    }
    next();
  };
}

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets) {
    if (now > bucket.resetAt) rateBuckets.delete(key);
  }
}, 5 * 60 * 1000).unref();

export function logAudit(req, action, category, opts = {}) {
  const db = req.db || opts.db;
  if (!db) return;
  const user = req.user || opts.user;
  try {
    db.prepare(`INSERT INTO audit_log (user_id, user_name, action, category, project_id, entity_type, entity_id, details)
      VALUES (?,?,?,?,?,?,?,?)`).run(
      user ? user.id : null,
      user ? user.name : (opts.userName || 'system'),
      action, category,
      opts.projectId || null,
      opts.entityType || null,
      opts.entityId != null ? String(opts.entityId) : null,
      opts.details ? JSON.stringify(opts.details) : null
    );
  } catch (e) {
    console.error('[audit]', e.message);
  }
}

export function notify(db, userId, message, type = 'info', link = null) {
  try {
    db.prepare('INSERT INTO notifications (user_id, message, type, link) VALUES (?,?,?,?)').run(userId, message, type, link);
  } catch (e) {
    console.error('[notify]', e.message);
  }
}

export function notFoundHandler(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err, req, res, _next) {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'File too large. Maximum allowed size exceeded.' });
  }
  if (err.name === 'MulterError') {
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }
  if (err && /^Unsupported file type/.test(err.message || '')) {
    return res.status(400).json({ error: err.message });
  }
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON in request body.' });
  }
  const status = err.status || 500;
  if (status >= 500) console.error('[server error]', err);
  const message = status >= 500 ? 'Internal server error' : err.message;
  res.status(status).json({ error: message });
}

export function publicUser(u) {
  return {
    id: u.id, name: u.name, email: u.email, role: u.role,
    phone: u.phone, title: u.title, active: !!u.active, created_at: u.created_at
  };
}
