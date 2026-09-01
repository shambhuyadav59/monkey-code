import { Router } from 'express';
import { asyncH, requirePerm, logAudit } from '../middleware.js';
import { toNum, safeJson, today, toIN, escHtml } from '../utils.js';
import { projectProgress } from './dashboard.js';

export default function reportRoutes(db) {
  const router = Router();

  function buildReport(db, type, projectId) {
    const p = projectId ? db.prepare('SELECT * FROM projects WHERE id=?').get(toNum(projectId)) : null;
    const c = p && p.client_id ? db.prepare('SELECT * FROM clients WHERE id=?').get(p.client_id) : null;
    const company = safeJson(db.prepare('SELECT value FROM settings WHERE key=?').get('company')?.value, {});
    const generated = today();

    if (type === 'project') {
      const docs = db.prepare('SELECT * FROM documents WHERE project_id=? ORDER BY created_at DESC').all(p.id);
      const tasks = db.prepare('SELECT * FROM tasks WHERE project_id=? ORDER BY due_date').all(p.id);
      const pr = projectProgress(db, p);
      return {
        title: `Project Report — ${p.code}`,
        sections: [
          { h: 'Project Summary', rows: [
            ['Project', p.name], ['Status', p.status], ['Tier', p.tier], ['Client', c ? c.name : '—'],
            ['Location', p.location || '—'], ['Area', p.area ? p.area + ' m²' : '—'], ['Floors', p.floors || '—'],
            ['Budget', p.budget ? toIN(p.budget) : '—'], ['Start', p.start_date || '—'], ['Completion', p.completion_date || '—']
          ]},
          { h: 'Progress (derived from live data)', rows: [
            ['Design', pr.design + '%'], ['BOQ', pr.boq + '%'], ['Construction', pr.constr + '%'], ['Finance', pr.finance + '%'], ['Marketing', pr.marketing + '%']
          ]},
          { h: `Documents (${docs.length})`, rows: docs.slice(0, 15).map((d) => [d.name, `${d.ext} · v${d.version} · ${d.status}`]) },
          { h: `Tasks (${tasks.length})`, rows: tasks.slice(0, 15).map((t) => [t.title, `${t.status} · ${t.priority}`]) }
        ]
      };
    }
    if (type === 'financial') {
      const invoices = db.prepare('SELECT * FROM invoices ORDER BY id DESC').all().map((i) => {
        const cl = i.client_id ? db.prepare('SELECT name FROM clients WHERE id=?').get(i.client_id) : null;
        return { ...i, client_name: cl ? cl.name : '—' };
      });
      const expenses = db.prepare('SELECT e.*, p.code AS project_code FROM expenses e LEFT JOIN projects p ON p.id=e.project_id ORDER BY e.date DESC').all();
      const payments = db.prepare('SELECT * FROM payments ORDER BY date DESC').all();
      const totalBilled = invoices.reduce((s, x) => s + toNum(x.total), 0);
      const totalPaid = payments.filter((x) => x.direction === 'received').reduce((s, x) => s + toNum(x.amount), 0);
      const totalExpense = expenses.reduce((s, x) => s + toNum(x.amount), 0);
      return {
        title: 'Financial Report',
        sections: [
          { h: 'Summary', rows: [['Total Billed (incl. VAT)', toIN(totalBilled)], ['Received', toIN(totalPaid)], ['Outstanding', toIN(totalBilled - totalPaid)], ['Total Expenses', toIN(totalExpense)], ['Net Position (received - expenses)', toIN(totalPaid - totalExpense)]] },
          { h: `Invoices (${invoices.length})`, rows: invoices.map((i) => [`${i.invoice_no} — ${i.client_name}`, `${i.status} · ${toIN(i.total)} · Paid ${toIN(i.paid_amount)}`]) },
          { h: `Expenses (${expenses.length})`, rows: expenses.slice(0, 20).map((e) => [`${e.date} ${e.category}${e.project_code ? ' — ' + e.project_code : ''}`, toIN(e.amount)]) },
          { h: `Payments (${payments.length})`, rows: payments.slice(0, 20).map((pm) => [`${pm.date} ${pm.direction === 'received' ? 'Received' : 'Paid'}`, toIN(pm.amount)]) }
        ]
      };
    }
    if (type === 'boq') {
      const items = db.prepare('SELECT * FROM boq_items WHERE project_id=? ORDER BY sort, id').all(p.id);
      const subtotal = items.reduce((s, x) => s + toNum(x.qty) * toNum(x.rate), 0);
      const vat = subtotal * 0.13;
      return {
        title: `BOQ Report — ${p.code}`,
        sections: [
          { h: `BOQ Items (${items.length})`, rows: items.map((x) => [`${x.category} (${x.unit})`, `${x.qty} × ${toIN(x.rate)} = ${toIN(x.qty * x.rate)}`]) },
          { h: 'Totals', rows: [['Subtotal', toIN(subtotal)], ['VAT (13%)', toIN(vat)], ['Grand Total', toIN(subtotal + vat)]] }
        ]
      };
    }
    if (type === 'materials') {
      const materials = db.prepare('SELECT * FROM materials ORDER BY name').all();
      return {
        title: 'Material & Inventory Report',
        sections: [{ h: `Materials (${materials.length})`, rows: materials.map((m) => [`${m.name}`, `${toNum(m.stock_qty)} ${m.unit} · rate ${toIN(m.unit_cost)} · ${m.stock_qty <= m.min_stock ? 'LOW STOCK' : 'OK'}`]) }]
      };
    }
    if (type === 'labour') {
      const rows = db.prepare('SELECT a.*, w.name AS worker_name, w.role FROM attendance a LEFT JOIN workers w ON w.id=a.worker_id ORDER BY a.date DESC').all();
      const total = rows.reduce((s, x) => s + toNum(x.amount), 0);
      return {
        title: 'Labour & Attendance Report',
        sections: [
          { h: `Attendance Records (${rows.length})`, rows: rows.map((a) => [`${a.date} — ${a.worker_name} (${a.role || '—'})`, `${a.hours} hrs · ${toIN(a.amount)}`]) },
          { h: 'Total Labour Cost', rows: [['Total', toIN(total)]] }
        ]
      };
    }
    if (type === 'payments') {
      const payments = db.prepare('SELECT * FROM payments ORDER BY date DESC').all();
      const received = payments.filter((x) => x.direction === 'received').reduce((s, x) => s + toNum(x.amount), 0);
      const paid = payments.filter((x) => x.direction === 'paid').reduce((s, x) => s + toNum(x.amount), 0);
      return {
        title: 'Payment Report',
        sections: [
          { h: 'Summary', rows: [['Received (client)', toIN(received)], ['Paid (contractors/vendors)', toIN(paid)], ['Net', toIN(received - paid)]] },
          { h: `Transactions (${payments.length})`, rows: payments.map((pm) => [`${pm.date} — ${pm.direction === 'received' ? 'Received' : 'Paid'}`, toIN(pm.amount)]) }
        ]
      };
    }
    if (type === 'clients') {
      const clients = db.prepare('SELECT * FROM clients ORDER BY name').all();
      return {
        title: 'Client Billing Report',
        sections: [{ h: `Clients (${clients.length})`, rows: clients.map((cl) => {
          const st = db.prepare("SELECT COALESCE(SUM(total),0) total, COALESCE(SUM(paid_amount),0) paid FROM invoices WHERE client_id=?").get(cl.id);
          return [`${cl.name}${cl.company ? ' — ' + cl.company : ''}`, `Billed ${toIN(st.total)} · Paid ${toIN(st.paid)} · Outstanding ${toIN(st.total - st.paid)}`];
        }) }]
      };
    }
    if (type === 'progress') {
      const projects = db.prepare("SELECT * FROM projects WHERE status NOT IN ('Archived') ORDER BY created_at DESC").all();
      return {
        title: 'Project Progress Report',
        sections: [{ h: `Projects (${projects.length})`, rows: projects.map((pr) => {
          const prog = projectProgress(db, pr);
          return [`${pr.code} — ${pr.name}`, `${pr.status} · Design ${prog.design}% · BOQ ${prog.boq}% · Const ${prog.constr}% · Fin ${prog.finance}%`];
        }) }]
      };
    }
    return { title: 'Report', sections: [{ h: 'No data', rows: [] }] };
  }

  router.get('/types', (req, res) => res.json({ types: ['project', 'financial', 'boq', 'materials', 'labour', 'payments', 'clients', 'progress'] }));

  router.get('/', requirePerm('reports'), asyncH(async (req, res) => {
    const rows = db.prepare('SELECT r.*, u.name AS creator_name FROM reports r LEFT JOIN users u ON u.id=r.created_by ORDER BY r.id DESC').all();
    res.json({ reports: rows });
  }));

  router.post('/generate', requirePerm('reports'), asyncH(async (req, res) => {
    const { type, project_id } = req.body;
    const report = buildReport(db, type, project_id);
    const info = db.prepare('INSERT INTO reports (title, report_type, project_id, created_by, content) VALUES (?,?,?,?,?)').run(
      report.title, type, project_id ? toNum(project_id) : null, req.user.id, JSON.stringify(report.sections)
    );
    logAudit(req, 'report.generate', 'reports', { projectId: project_id ? toNum(project_id) : null, entityType: 'report', entityId: info.lastInsertRowid, details: { type } });
    res.status(201).json({ report: { ...report, id: info.lastInsertRowid } });
  }));

  router.get('/:id', asyncH(async (req, res) => {
    const r = db.prepare('SELECT * FROM reports WHERE id=?').get(toNum(req.params.id));
    if (!r) return res.status(404).json({ error: 'Report not found' });
    res.json({ report: { ...r, sections: safeJson(r.content, []) } });
  }));

  router.get('/:id/print', asyncH(async (req, res) => {
    const r = db.prepare('SELECT * FROM reports WHERE id=?').get(toNum(req.params.id));
    if (!r) return res.status(404).json({ error: 'Report not found' });
    const company = safeJson(db.prepare('SELECT value FROM settings WHERE key=?').get('company')?.value, {});
    const sections = safeJson(r.content, []).map((s) => `
      <h2>${escHtml(s.h)}</h2><table><tbody>${s.rows.map((row) => `<tr><td>${escHtml(row[0])}</td><td>${escHtml(row[1])}</td></tr>`).join('')}</tbody></table>`).join('');
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escHtml(r.title)}</title>
<style>body{font-family:Georgia,serif;margin:40px;color:#1A1A1A}h1{font-size:22px}h2{font-size:15px;color:#2E4F7A;border-bottom:2px solid #C9A84C;padding-bottom:4px;margin-top:28px}table{width:100%;border-collapse:collapse;margin-top:8px}td{border-bottom:1px solid #EEE;padding:7px;font-size:13px}td:first-child{width:55%}.muted{color:#777;font-size:12px}</style></head><body>
<div style="display:flex;justify-content:space-between;border-bottom:2px solid #1A1A1A;padding-bottom:12px">
<div><div style="font-size:12px;letter-spacing:2px;color:#C9A84C">SAAM</div><h1>Architect Pvt. Ltd.</h1><div class="muted">${escHtml(company.address || '')}</div></div>
<div style="text-align:right"><h1 style="font-size:18px">${escHtml(r.title)}</h1><div class="muted">Generated ${escHtml(r.created_at)}</div></div></div>
${sections}
<div class="muted" style="margin-top:40px;border-top:1px solid #DDD;padding-top:8px">SAAM Architect Project OS — generated report</div>
<script>window.onload=function(){setTimeout(function(){window.print()},300)}</script></body></html>`;
    res.type('html').send(html);
  }));

  return router;
}
