import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

export function genToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function hashPassword(pw) {
  return bcrypt.hashSync(pw, 10);
}

export function verifyPassword(pw, hash) {
  try {
    return bcrypt.compareSync(pw, hash);
  } catch {
    return false;
  }
}

export function toNum(v, def = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

export function posNum(v, def = 0) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : def;
}

export function escHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function nowISO() {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

export function today() {
  return nowISO().slice(0, 10);
}

export function addDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function fmtMoney(n) {
  const v = toNum(n);
  const abs = Math.round(Math.abs(v)).toLocaleString('en-IN');
  return `${v < 0 ? '-' : ''}NPR ${abs}`;
}

export function toIN(n) {
  return Math.round(Math.round(toNum(n))).toLocaleString('en-IN');
}

export function safeJson(str, fallback = null) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch {
    return fallback;
  }
}

export function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

export function nextProjectCode(db) {
  const year = new Date().getFullYear();
  const row = db.prepare('SELECT code FROM projects WHERE code LIKE ? ORDER BY code DESC LIMIT 1').get(`P-${year}-%`);
  let n = 1;
  if (row) {
    const m = row.code.match(/(\d+)$/);
    if (m) n = parseInt(m[1], 10) + 1;
  }
  return `P-${year}-${String(n).padStart(3, '0')}`;
}

export function nextInvoiceNo(db) {
  const year = new Date().getFullYear();
  const row = db.prepare('SELECT invoice_no FROM invoices WHERE invoice_no LIKE ? ORDER BY invoice_no DESC LIMIT 1').get(`INV-${year}-%`);
  let n = 1;
  if (row) {
    const m = row.invoice_no.match(/(\d+)$/);
    if (m) n = parseInt(m[1], 10) + 1;
  }
  return `INV-${year}-${String(n).padStart(3, '0')}`;
}

export function makeCode(db, table, column, prefix, seed = 1) {
  const row = db.prepare(`SELECT ${column} FROM ${table} WHERE ${column} LIKE ? ORDER BY ${column} DESC LIMIT 1`).get(`${prefix}-%`);
  let n = seed;
  if (row) {
    const m = row[column].match(/(\d+)$/);
    if (m) n = parseInt(m[1], 10) + 1;
  }
  return `${prefix}-${String(n).padStart(3, '0')}`;
}

export function parseError(err) {
  return (err && err.message) || 'Unknown error';
}
