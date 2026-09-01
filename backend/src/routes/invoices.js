import { Router } from 'express';
import { asyncH, requirePerm, body, logAudit } from '../middleware.js';
import { toNum, nextInvoiceNo, today, safeJson, addDays, toIN, fmtMoney, escHtml } from '../utils.js';

const STATUSES = ['Draft', 'Sent', 'Partially Paid', 'Paid', 'Overdue', 'Cancelled'];

export function invoiceStatus(inv, todayStr) {
  if (inv.status === 'Cancelled' || inv.status === 'Draft') return inv.status;
  const paid = toNum(inv.paid_amount);
  const total = toNum(inv.total);
  if (total > 0 && paid >= total) return 'Paid';
  if (paid > 0) return 'Partially Paid';
  if (inv.due_date && inv.due_date < todayStr) return 'Overdue';
  return inv.status || 'Sent';
}

function invoiceDetail(db, inv) {
  const items = db.prepare('SELECT * FROM invoice_items WHERE invoice_id=?').all(inv.id);
  const payments = db.prepare("SELECT * FROM payments WHERE invoice_id=? AND direction='received' ORDER BY id DESC").all(inv.id);
  const project = inv.project_id ? db.prepare('SELECT code, name FROM projects WHERE id=?').get(inv.project_id) : null;
  const client = inv.client_id ? db.prepare('SELECT * FROM clients WHERE id=?').get(inv.client_id) : null;
  const st = invoiceStatus(inv, today());
  return {
    ...inv, items, payments, project: project || null, client: client || null,
    status: st, outstanding: Math.max(0, toNum(inv.total) - toNum(inv.paid_amount)),
    paid_percent: toNum(inv.total) > 0 ? Math.round((toNum(inv.paid_amount) / toNum(inv.total)) * 100) : 0
  };
}

export default function invoiceRoutes(db) {
  const router = Router();

  router.get('/', requirePerm('invoices'), asyncH(async (req, res) => {
    const { project_id, client_id, status, search } = req.query;
    let sql = 'SELECT * FROM invoices WHERE 1=1';
    const params = [];
    if (project_id && project_id !== 'all') { sql += ' AND project_id=?'; params.push(toNum(project_id)); }
    if (client_id && client_id !== 'all') { sql += ' AND client_id=?'; params.push(toNum(client_id)); }
    if (status && status !== 'all') { sql += ' AND status=?'; params.push(status); }
    if (search) { const like = `%${search}%`; sql += ' AND (invoice_no LIKE ? OR notes LIKE ?)'; params.push(like, like); }
    sql += ' ORDER BY id DESC';
    const rows = db.prepare(sql).all(...params).map((i) => invoiceDetail(db, i));
    const receivable = rows.filter((i) => !['Paid', 'Cancelled', 'Draft'].includes(i.status)).reduce((s, i) => s + i.outstanding, 0);
    const overdue = rows.filter((i) => i.status === 'Overdue').reduce((s, i) => s + i.outstanding, 0);
    res.json({ invoices: rows, statuses: STATUSES, summary: { receivable, overdue, count: rows.length } });
  }));

  router.post('/', requirePerm('invoices'), body(['client_id']), asyncH(async (req, res) => {
    const financial = safeJson(db.prepare('SELECT value FROM settings WHERE key=?').get('financial')?.value, {});
    const vatRate = toNum(req.body.vat_rate, toNum(financial.vatRate, 13));
    const items = Array.isArray(req.body.items) ? req.body.items.filter((x) => x.description && toNum(x.rate) > 0 && toNum(x.qty, 1) > 0) : [];
    if (!items.length) return res.status(400).json({ error: 'Invoice must contain at least one line item' });
    const subtotal = items.reduce((s, x) => s + toNum(x.qty, 1) * toNum(x.rate), 0);
    const vat = subtotal * (vatRate / 100);
    const total = subtotal + vat;
    const invoice_no = req.body.invoice_no || nextInvoiceNo(db);
    const info = db.prepare(`INSERT INTO invoices (invoice_no, project_id, client_id, issue_date, due_date, subtotal, vat, total, paid_amount, status, notes, created_by)
      VALUES (?,?,?,?,?,?,?,?,0,?,?,?)`).run(
      invoice_no, toNum(req.body.project_id) || null, toNum(req.body.client_id), req.body.issue_date || today(),
      req.body.due_date || addDays(15), subtotal, vat, total, req.body.status || 'Draft', req.body.notes || null, req.user.id
    );
    const invId = info.lastInsertRowid;
    const ins = db.prepare('INSERT INTO invoice_items (invoice_id, description, qty, unit, rate, amount) VALUES (?,?,?,?,?,?)');
    for (const x of items) {
      const amt = toNum(x.qty, 1) * toNum(x.rate);
      ins.run(invId, x.description, toNum(x.qty, 1), x.unit || 'LS', toNum(x.rate), amt);
    }
    logAudit(req, 'invoice.create', 'invoices', { projectId: toNum(req.body.project_id) || null, entityType: 'invoice', entityId: invId, details: { invoice_no, total } });
    res.status(201).json({ invoice: invoiceDetail(db, db.prepare('SELECT * FROM invoices WHERE id=?').get(invId)) });
  }));

  router.get('/:id', asyncH(async (req, res) => {
    const inv = db.prepare('SELECT * FROM invoices WHERE id=?').get(toNum(req.params.id));
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });
    res.json({ invoice: invoiceDetail(db, inv) });
  }));

  router.put('/:id', requirePerm('invoices'), body(['client_id']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    const existing = db.prepare('SELECT * FROM invoices WHERE id=?').get(id);
    if (!existing) return res.status(404).json({ error: 'Invoice not found' });
    const items = Array.isArray(req.body.items) ? req.body.items.filter((x) => x.description && toNum(x.rate) > 0 && toNum(x.qty, 1) > 0) : null;
    let subtotal = existing.subtotal, vat = existing.vat, total = existing.total;
    if (items && items.length) {
      subtotal = items.reduce((s, x) => s + toNum(x.qty, 1) * toNum(x.rate), 0);
      const vatRate = toNum(req.body.vat_rate, existing.vat > 0 && existing.subtotal > 0 ? (existing.vat / existing.subtotal) * 100 : 13);
      vat = subtotal * (vatRate / 100);
      total = subtotal + vat;
    }
    const status = req.body.status && STATUSES.includes(req.body.status) ? req.body.status : existing.status;
    db.prepare('UPDATE invoices SET client_id=?, project_id=?, issue_date=?, due_date=?, subtotal=?, vat=?, total=?, status=?, notes=? WHERE id=?').run(
      toNum(req.body.client_id), req.body.project_id !== undefined ? toNum(req.body.project_id) || null : existing.project_id,
      req.body.issue_date || existing.issue_date, req.body.due_date || existing.due_date,
      subtotal, vat, total, status, req.body.notes !== undefined ? req.body.notes : existing.notes, id
    );
    if (items && items.length) {
      db.prepare('DELETE FROM invoice_items WHERE invoice_id=?').run(id);
      const ins = db.prepare('INSERT INTO invoice_items (invoice_id, description, qty, unit, rate, amount) VALUES (?,?,?,?,?,?)');
      for (const x of items) ins.run(id, x.description, toNum(x.qty, 1), x.unit || 'LS', toNum(x.rate), toNum(x.qty, 1) * toNum(x.rate));
    }
    logAudit(req, 'invoice.update', 'invoices', { projectId: existing.project_id, entityType: 'invoice', entityId: id });
    res.json({ invoice: invoiceDetail(db, db.prepare('SELECT * FROM invoices WHERE id=?').get(id)) });
  }));

  router.post('/:id/payment', requirePerm('invoices'), body(['amount']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    const inv = db.prepare('SELECT * FROM invoices WHERE id=?').get(id);
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });
    const amount = toNum(req.body.amount);
    const outstanding = toNum(inv.total) - toNum(inv.paid_amount);
    if (amount <= 0) return res.status(400).json({ error: 'Payment amount must be positive' });
    if (amount > outstanding + 1) return res.status(400).json({ error: `Payment exceeds outstanding amount (${outstanding})` });
    const newPaid = toNum(inv.paid_amount) + amount;
    db.prepare('UPDATE invoices SET paid_amount=?, status=? WHERE id=?').run(newPaid, newPaid >= inv.total ? 'Paid' : 'Partially Paid', id);
    db.prepare('INSERT INTO payments (invoice_id, project_id, direction, amount, date, method, reference, note, created_by) VALUES (?,?,?,?,?,?,?,?,?)').run(
      id, inv.project_id, 'received', amount, req.body.date || today(), req.body.method || 'Bank', req.body.reference || null, req.body.note || 'Client payment', req.user.id
    );
    logAudit(req, 'invoice.payment', 'payments', { projectId: inv.project_id, entityType: 'invoice', entityId: id, details: { amount } });
    const updated = db.prepare('SELECT * FROM invoices WHERE id=?').get(id);
    res.json({ invoice: invoiceDetail(db, updated) });
  }));

  router.get('/:id/print', asyncH(async (req, res) => {
    const inv = db.prepare('SELECT * FROM invoices WHERE id=?').get(toNum(req.params.id));
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });
    const detail = invoiceDetail(db, inv);
    const company = safeJson(db.prepare('SELECT value FROM settings WHERE key=?').get('company')?.value, {});
    const html = printInvoiceHTML(company, detail);
    res.type('html').send(html);
  }));

  return router;
}

function printInvoiceHTML(company, inv) {
  const rows = inv.items.map((x) => `
    <tr><td>${escHtml(x.description)}</td><td>${escHtml(x.qty)}</td><td>${escHtml(x.unit || 'LS')}</td><td>${toIN(x.rate)}</td><td>${toIN(x.amount)}</td></tr>`).join('');
  const payRows = inv.payments.length ? inv.payments.map((p) => `<tr><td>${escHtml(p.date)}</td><td>${escHtml(p.method)}</td><td>${escHtml(p.reference || '—')}</td><td>${toIN(p.amount)}</td></tr>`).join('')
    : '<tr><td colspan="4" style="text-align:center;color:#888">No payments recorded</td></tr>';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escHtml(inv.invoice_no)}</title>
<style>body{font-family:Georgia,serif;color:#1A1A1A;margin:40px}table{width:100%;border-collapse:collapse}td,th{padding:8px;border-bottom:1px solid #DDD;font-size:13px;text-align:left}h1{font-size:26px;margin:0} .muted{color:#777;font-size:12px}</style>
</head><body>
<div style="display:flex;justify-content:space-between;border-bottom:2px solid #1A1A1A;padding-bottom:16px">
  <div><div style="font-size:12px;letter-spacing:2px;color:#C9A84C;text-transform:uppercase">SAAM</div><h1>Architect Pvt. Ltd.</h1><div class="muted">${escHtml(company.address || '')}<br>${escHtml(company.phone || '')} · ${escHtml(company.email || '')}<br>PAN/VAT: ${escHtml(company.pan || '')}</div></div>
  <div style="text-align:right"><div style="font-size:11px;letter-spacing:1px;color:#C9A84C">INVOICE</div><h1>${escHtml(inv.invoice_no)}</h1><div class="muted">Issued: ${escHtml(inv.issue_date)}<br>Due: ${escHtml(inv.due_date)}</div></div>
</div>
<div style="display:flex;justify-content:space-between;margin:24px 0">
  <div><div style="font-weight:bold">Bill To</div><div>${escHtml(inv.client ? inv.client.name : '—')}<br>${escHtml(inv.client ? inv.client.address || '' : '')}<br>${escHtml(inv.client ? inv.client.phone || '' : '')}</div></div>
  <div style="text-align:right"><div style="font-weight:bold">Project</div><div>${escHtml(inv.project ? inv.project.code + ' — ' + inv.project.name : '—')}</div><div class="muted">Status: ${escHtml(inv.status)}</div></div>
</div>
<table><thead><tr><th>Description</th><th>Qty</th><th>Unit</th><th>Rate</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table>
<div style="margin-left:auto;width:300px;margin-top:16px">
  <div style="display:flex;justify-content:space-between"><span>Subtotal</span><span>NPR ${toIN(inv.subtotal)}</span></div>
  <div style="display:flex;justify-content:space-between"><span>VAT (13%)</span><span>NPR ${toIN(inv.vat)}</span></div>
  <div style="display:flex;justify-content:space-between;font-weight:bold;border-top:2px solid #1A1A1A;padding-top:8px;font-size:15px"><span>Total</span><span>NPR ${toIN(inv.total)}</span></div>
  <div style="display:flex;justify-content:space-between;color:#777;font-size:12px"><span>Paid</span><span>NPR ${toIN(inv.paid_amount)}</span></div>
  <div style="display:flex;justify-content:space-between;font-weight:bold;color:#C0392B"><span>Outstanding</span><span>NPR ${toIN(inv.outstanding)}</span></div>
</div>
<h3 style="margin-top:32px">Payment History</h3>
<table><thead><tr><th>Date</th><th>Method</th><th>Reference</th><th>Amount</th></tr></thead><tbody>${payRows}</tbody></table>
<div style="margin-top:48px;border-top:1px solid #DDD;padding-top:8px" class="muted">${escHtml(inv.notes || '')}</div>
<script>window.onload=function(){setTimeout(function(){window.print()},300)}</script>
</body></html>`;
}
