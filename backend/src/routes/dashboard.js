import { Router } from 'express';
import { asyncH, requirePerm } from '../middleware.js';
import { toNum, today, safeJson } from '../utils.js';

const STAGE_ORDER = ['Lead', 'Proposal', 'Approved', 'Planning', 'Design', 'Engineering', 'Documentation', 'BOQ', 'Construction', 'Monitoring', 'Completion', 'Handover', 'Archived'];

export function projectProgress(db, p) {
  const pid = p.id;
  const docCount = db.prepare('SELECT COUNT(*) c FROM documents WHERE project_id = ?').get(pid).c;
  const designDocs = db.prepare("SELECT COUNT(*) c FROM documents WHERE project_id = ? AND category IN ('drawing','design')").get(pid).c;
  const boqCount = db.prepare('SELECT COUNT(*) c FROM boq_items WHERE project_id = ?').get(pid).c;
  const phases = db.prepare('SELECT pct FROM construction_phases WHERE project_id = ?').all(pid);
  const tasks = db.prepare('SELECT status FROM tasks WHERE project_id = ?').all(pid);
  const outputs = db.prepare('SELECT COUNT(*) c FROM outputs WHERE project_id = ?').get(pid).c;
  const invoices = db.prepare('SELECT total, paid_amount FROM invoices WHERE project_id = ?').all(pid);

  const stageIdx = STAGE_ORDER.indexOf(p.status);
  const late = stageIdx > STAGE_ORDER.indexOf('Design') ? 100 : stageIdx > STAGE_ORDER.indexOf('Planning') ? 70 : stageIdx >= 0 ? 40 : 10;

  const design = designDocs > 0 ? Math.min(100, late + 10) : p.status === 'Construction' ? 100 : docCount > 0 ? 50 : late;
  const boq = boqCount > 0 ? (late >= 100 ? 100 : Math.max(60, late)) : (late >= 100 ? 80 : late);
  const constr = phases.length ? Math.round(phases.reduce((s, x) => s + toNum(x.pct), 0) / phases.length) : late >= 100 ? 35 : 0;
  const paid = invoices.reduce((s, x) => s + toNum(x.paid_amount), 0);
  const billed = invoices.reduce((s, x) => s + toNum(x.total), 0);
  const finance = billed > 0 ? Math.round(Math.min(100, (paid / billed) * 100 + late * 0.2)) : late;
  const marketing = outputs > 0 ? Math.min(100, outputs * 20) : 0;
  const tasksDone = tasks.filter((t) => ['Complete', 'Done', 'Approved'].includes(t.status)).length;
  const taskPct = tasks.length ? Math.round((tasksDone / tasks.length) * 100) : 0;

  return { design: Math.min(100, design), boq: Math.min(100, boq), constr: Math.min(100, constr), finance: Math.min(100, finance), marketing: Math.min(100, marketing), taskPct, docCount, outputs };
}

export default function dashboardRoutes(db) {
  const router = Router();

  router.get('/', requirePerm('dashboard'), asyncH(async (req, res) => {
    const activeProjects = db.prepare("SELECT * FROM projects WHERE status NOT IN ('Archived','Completion','Handover') ORDER BY created_at DESC").all();
    const todayStr = today();

    const overdueInvoices = db.prepare(`SELECT * FROM invoices WHERE status IN ('Sent','Partially Paid','Pending','Overdue') AND due_date < ?`).all(todayStr);
    const openTasks = db.prepare("SELECT * FROM tasks WHERE status IN ('To Do','In Progress','Review') AND due_date < ?").all(todayStr);
    const openRfis = db.prepare("SELECT * FROM rfi WHERE status = 'Open'").all();
    const approvals = db.prepare("SELECT * FROM tasks WHERE status = 'Review'").all();
    const lowStock = db.prepare('SELECT * FROM materials WHERE stock_qty <= min_stock AND min_stock > 0').all();

    const invoicesDue = db.prepare("SELECT * FROM invoices WHERE status IN ('Sent','Partially Paid','Pending','Overdue')").all();
    const dueTotal = invoicesDue.reduce((s, x) => s + Math.max(0, toNum(x.total) - toNum(x.paid_amount)), 0);

    const expenses = db.prepare("SELECT SUM(amount) s FROM expenses WHERE date >= date('now','-30 day')").get();
    const received = db.prepare("SELECT SUM(amount) s FROM payments WHERE direction = 'received' AND date >= date('now','-30 day')").get();
    const paidOut = db.prepare("SELECT SUM(amount) s FROM payments WHERE direction = 'paid' AND date >= date('now','-30 day')").get();

    const health = activeProjects.map((p) => {
      const pr = projectProgress(db, p);
      const client = p.client_id ? db.prepare('SELECT name FROM clients WHERE id = ?').get(p.client_id) : null;
      return {
        id: p.code, name: p.name, status: p.status, tier: p.tier,
        client: client ? client.name : '—',
        design: pr.design, boq: pr.boq, constr: pr.constr, finance: pr.finance, marketing: pr.marketing,
        budget: p.budget, progress: Math.round((pr.design + pr.boq + pr.constr + pr.finance) / 4)
      };
    });

    const alerts = [];
    for (const inv of overdueInvoices) {
      alerts.push({ severity: 'danger', icon: '⚠', title: `Payment Overdue — ${inv.invoice_no}`, detail: `Invoice ${inv.invoice_no} · ${(new Date(inv.due_date).getTime()) ? Math.max(1, Math.round((Date.now() - new Date(inv.due_date + 'T00:00:00').getTime()) / 86400000)) : 0} days past due` });
    }
    for (const rfi of openRfis.slice(0, 3)) {
      alerts.push({ severity: 'warn', icon: '⚡', title: `RFI ${rfi.number || rfi.id} — ${rfi.subject}`, detail: rfi.description ? String(rfi.description).slice(0, 60) : 'Open site query' });
    }
    for (const t of openTasks.slice(0, 3)) {
      alerts.push({ severity: 'warn', icon: '📐', title: `Overdue task — ${t.title}`, detail: `${t.project_id ? db.prepare('SELECT code FROM projects WHERE id = ?').get(t.project_id)?.code : ''} · Due ${t.due_date}` });
    }
    for (const m of lowStock.slice(0, 3)) {
      alerts.push({ severity: 'warn', icon: '▣', title: `Low stock — ${m.name}`, detail: `${toNum(m.stock_qty)} ${m.unit} remaining (min ${toNum(m.min_stock)})` });
    }
    for (const a of approvals.slice(0, 3)) {
      alerts.push({ severity: 'info', icon: '✉', title: `Approval pending — ${a.title}`, detail: 'Task awaiting review' });
    }
    const done = db.prepare("SELECT COUNT(*) c FROM tasks WHERE status = 'Complete'").get().c;
    alerts.push({ severity: 'success', icon: '✓', title: `${done} tasks completed`, detail: 'Across all active projects' });

    const activity = db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT 10').all();

    res.json({
      kpis: {
        activeProjects: activeProjects.length,
        inConstruction: activeProjects.filter((p) => p.status === 'Construction').length,
        invoicesDue: { count: invoicesDue.length, total: dueTotal },
        overdueTasks: openTasks.length,
        criticalTasks: openTasks.filter((t) => t.priority === 'Critical').length,
        pendingApprovals: approvals.length,
        openRfis: openRfis.length
      },
      financial: {
        receivable: dueTotal,
        overdue: overdueInvoices.reduce((s, x) => s + Math.max(0, toNum(x.total) - toNum(x.paid_amount)), 0),
        payable: db.prepare("SELECT SUM(CASE WHEN contract_amount > paid_amount THEN contract_amount - paid_amount - deductions - retention ELSE 0 END) s FROM contractors WHERE status = 'Active'").get().s || 0,
        net: toNum(received.s) - toNum(paidOut.s),
        expense30d: toNum(expenses.s),
        received30d: toNum(received.s),
        paidOut30d: toNum(paidOut.s)
      },
      health,
      alerts: alerts.slice(0, 8),
      activity,
      lowStock: lowStock.map((m) => ({ name: m.name, stock_qty: m.stock_qty, min_stock: m.min_stock, unit: m.unit }))
    });
  }));

  return router;
}
