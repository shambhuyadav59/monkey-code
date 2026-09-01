import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'saam-test-'));
process.env.SAAM_DB_PATH = path.join(tmp, 'test.db');
process.env.SAAM_UPLOAD_DIR = path.join(tmp, 'uploads');
process.env.SAAM_DATA_DIR = tmp;
process.env.PORT = '3999';

const { createApp } = await import('../src/app.js');
const { getDB } = await import('../src/db.js');

let db;
let server;
let base;
let adminToken;
let clientToken;

function req(method, url, opts = {}) {
  return fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}), ...(opts.headers || {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
}

async function json(method, url, opts = {}) {
  const r = await req(method, url, opts);
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: r.status, data, headers: r.headers };
}

before(async () => {
  db = getDB();
  const app = createApp(db);
  server = app.listen(0);
  await new Promise((res) => server.on('listening', res));
  base = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await json('POST', '/api/auth/login', { body: { email: 'admin@saamarchitect.com', password: 'Admin@2026' } })).data.token;
  const clientUser = await json('POST', '/api/team', { token: adminToken, body: { name: 'Client Test', email: 'client.test@example.com', password: 'password123', role: 'client' } });
  assert.equal(clientUser.status, 201);
  clientToken = (await json('POST', '/api/auth/login', { body: { email: 'client.test@example.com', password: 'password123' } })).data.token;
});

after(() => {
  server && server.close();
  db && db.close();
});

beforeEach(() => {
  try { fs.rmSync(tmp + '/uploads', { recursive: true, force: true }); } catch { /* ignore */ }
  fs.mkdirSync(tmp + '/uploads', { recursive: true });
});

test('health endpoint works', async () => {
  const r = await json('GET', '/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
});

test('login rejects bad credentials', async () => {
  const r = await json('POST', '/api/auth/login', { body: { email: 'admin@saamarchitect.com', password: 'wrongpass' } });
  assert.equal(r.status, 401);
});

test('auth required on protected routes', async () => {
  const r = await json('GET', '/api/projects');
  assert.equal(r.status, 401);
});

test('RBAC: client cannot access team management', async () => {
  const r = await json('GET', '/api/team', { token: clientToken });
  assert.equal(r.status, 403);
});

test('RBAC: client can access projects', async () => {
  const r = await json('GET', '/api/projects', { token: clientToken });
  assert.equal(r.status, 200);
});

test('project lifecycle: create → update → phases', async () => {
  const created = await json('POST', '/api/projects', { token: adminToken, body: {
    name: 'Test Villa G+2', client_id: 1, type: 'Residential — G+3 Bungalow',
    location: 'Janakpurdham', area: 250, floors: 'G+2', budget: 18000000,
    tier: 'Gold', status: 'Proposal', start_date: '2026-09-01', autoPhases: true
  }});
  assert.equal(created.status, 201);
  const project = created.data.project;
  assert.match(project.code, /^P-2026-\d{3}$/);
  assert.ok(project.construction_phases.length >= 5);

  const updated = await json('PUT', `/api/projects/${project.id}`, { token: adminToken, body: { name: 'Test Villa G+2', status: 'Design' } });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.project.status, 'Design');

  const phase = await json('POST', `/api/projects/${project.id}/phases`, { token: adminToken, body: { name: 'Foundation & Footing', pct: 100 } });
  assert.equal(phase.status, 200);
});

test('project creation requires name', async () => {
  const r = await json('POST', '/api/projects', { token: adminToken, body: { location: 'Nowhere' } });
  assert.equal(r.status, 400);
});

test('document upload, version, rename, archive, download, delete', async () => {
  const fbuf = Buffer.from('dummy-dwg-bytes');
  const form = new FormData();
  form.append('file', new Blob([fbuf], { type: 'application/pdf' }), 'sample.pdf');
  form.append('project_id', '1');
  form.append('category', 'drawing');
  form.append('name', 'Ground Floor Plan');

  const up = await fetch(base + '/api/documents', { method: 'POST', headers: { Authorization: `Bearer ${adminToken}` }, body: form });
  assert.equal(up.status, 201);
  const doc = (await up.json()).document;
  assert.equal(doc.version, 1);

  const list = await json('GET', '/api/documents?project_id=1', { token: adminToken });
  assert.ok(list.data.documents.some((d) => d.id === doc.id));

  const rename = await json('PUT', `/api/documents/${doc.id}`, { token: adminToken, body: { name: 'Ground Floor Plan R1', revision: 'R1' } });
  assert.equal(rename.data.document.name, 'Ground Floor Plan R1');

  const down = await fetch(base + `/api/documents/${doc.id}/download`, { headers: { Authorization: `Bearer ${adminToken}` } });
  assert.equal(down.status, 200);
  assert.deepEqual(Buffer.from(await down.arrayBuffer()), fbuf);

  const arch = await json('POST', `/api/documents/${doc.id}/archive`, { token: adminToken, body: { status: 'archived' } });
  assert.equal(arch.status, 200);

  const del = await json('DELETE', `/api/documents/${doc.id}`, { token: adminToken });
  assert.equal(del.status, 200);
});

test('unsupported file upload rejected', async () => {
  const form = new FormData();
  form.append('file', new Blob([Buffer.from('evil')], { type: 'application/x-msdownload' }), 'bad.exe');
  const r = await fetch(base + '/api/documents', { method: 'POST', headers: { Authorization: `Bearer ${adminToken}` }, body: form });
  assert.notEqual(r.status, 201);
});

test('BOQ: add item, VAT totals correct', async () => {
  const before = await json('GET', '/api/boq/1', { token: adminToken });
  const sub = before.data.subtotal;
  const vat = before.data.vat;
  assert.ok(Math.abs(vat - sub * 0.13) < 0.01);
  assert.ok(Math.abs(before.data.grandTotal - (sub + vat)) < 0.01);

  const add = await json('POST', '/api/boq/1/items', { token: adminToken, body: { category: 'Painting Works', unit: 'm²', qty: 800, rate: 240 } });
  assert.equal(add.status, 201);
  assert.equal(add.data.items.length, before.data.items.length + 1);

  const del = await json('DELETE', `/api/boq/1/items/${add.data.items[add.data.items.length - 1].id}`, { token: adminToken });
  assert.equal(del.status, 200);
});

test('materials: purchase increases stock, issue decreases, insufficient rejected', async () => {
  const list = await json('GET', '/api/materials', { token: adminToken });
  const mat = list.data.materials.find((m) => m.name === 'OPC Cement 50kg');
  const before = mat.stock_qty;

  const buy = await json('POST', `/api/materials/${mat.id}/purchase`, { token: adminToken, body: { qty: 50, unit_cost: 990 } });
  assert.equal(buy.status, 200);
  assert.equal(buy.data.material.stock_qty, before + 50);

  const issue = await json('POST', `/api/materials/${mat.id}/issue`, { token: adminToken, body: { qty: 20, project_id: 1 } });
  assert.equal(issue.status, 200);
  assert.equal(issue.data.material.stock_qty, before + 30);

  const tooMuch = await json('POST', `/api/materials/${mat.id}/issue`, { token: adminToken, body: { qty: 99999, project_id: 1 } });
  assert.equal(tooMuch.status, 400);
});

test('labour: add worker + attendance + advance', async () => {
  const w = await json('POST', '/api/labour', { token: adminToken, body: { name: 'Test Mason', role: 'Mason', rate: 1200, project_id: 1 } });
  assert.equal(w.status, 201);
  const att = await json('POST', `/api/labour/${w.data.worker.id}/attendance`, { token: adminToken, body: { date: '2026-08-25', hours: 8, rate: 1200 } });
  assert.equal(att.status, 200);
  const adv = await json('POST', `/api/labour/${w.data.worker.id}/advance`, { token: adminToken, body: { amount: 5000 } });
  assert.equal(adv.status, 201);
  const list = await json('GET', '/api/labour', { token: adminToken });
  const worker = list.data.workers.find((x) => x.id === w.data.worker.id);
  assert.equal(worker.days, 1);
  assert.equal(worker.advances, 5000);
});

test('contractor: create + payment respects remaining', async () => {
  const c = await json('POST', '/api/contractors', { token: adminToken, body: { name: 'Test Contractor', work_package: 'Finishing', contract_amount: 1000000, project_id: 1 } });
  assert.equal(c.status, 201);
  const pay = await json('POST', `/api/contractors/${c.data.contractor.id}/payment`, { token: adminToken, body: { amount: 400000 } });
  assert.equal(pay.status, 200);
  assert.equal(pay.data.contractor.paid, 400000);
  const over = await json('POST', `/api/contractors/${c.data.contractor.id}/payment`, { token: adminToken, body: { amount: 900000 } });
  assert.equal(over.status, 400);
});

test('invoice: create with items, VAT, partial then full payment, status transitions', async () => {
  const inv = await json('POST', '/api/invoices', { token: adminToken, body: {
    client_id: 1, project_id: 1, issue_date: '2026-08-25', due_date: '2026-09-09',
    items: [{ description: 'Design fees', qty: 1, rate: 100000 }]
  }});
  assert.equal(inv.status, 201);
  assert.equal(inv.data.invoice.subtotal, 100000);
  assert.equal(inv.data.invoice.vat, 13000);
  assert.equal(inv.data.invoice.total, 113000);

  const p1 = await json('POST', `/api/invoices/${inv.data.invoice.id}/payment`, { token: adminToken, body: { amount: 50000 } });
  assert.equal(p1.data.invoice.status, 'Partially Paid');

  const p2 = await json('POST', `/api/invoices/${inv.data.invoice.id}/payment`, { token: adminToken, body: { amount: 63000 } });
  assert.equal(p2.data.invoice.status, 'Paid');

  const overpay = await json('POST', `/api/invoices/${inv.data.invoice.id}/payment`, { token: adminToken, body: { amount: 1000 } });
  assert.equal(overpay.status, 400);

  const print = await fetch(base + `/api/invoices/${inv.data.invoice.id}/print`, { headers: { Authorization: `Bearer ${adminToken}` } });
  assert.equal(print.status, 200);
  assert.match(await print.text(), /INVOICE/);
});

test('expense creation and financial dashboard consistency', async () => {
  const e = await json('POST', '/api/expenses', { token: adminToken, body: { project_id: 1, category: 'Transport', amount: 25000, date: '2026-08-26', payment_method: 'Cash' } });
  assert.equal(e.status, 201);
  const dash = await json('GET', '/api/dashboard', { token: adminToken });
  assert.ok(dash.data.financial.expense30d >= 25000);
});

test('reports: generate and print', async () => {
  const gen = await json('POST', '/api/reports/generate', { token: adminToken, body: { type: 'project', project_id: 1 } });
  assert.equal(gen.status, 201);
  assert.ok(gen.data.report.id);
  const print = await fetch(base + `/api/reports/${gen.data.report.id}/print`, { headers: { Authorization: `Bearer ${adminToken}` } });
  assert.equal(print.status, 200);
  const html = await print.text();
  assert.match(html, /Project Report/);
});

test('outputs: create + update', async () => {
  const o = await json('POST', '/api/outputs', { token: adminToken, body: { name: 'Exterior Render v1', output_type: 'render', project_id: 1, status: 'Draft', source: 'AI' } });
  assert.equal(o.status, 201);
  const upd = await json('PUT', `/api/outputs/${o.data.output.id}`, { token: adminToken, body: { name: 'Exterior Render v1', output_type: 'render', status: 'Approved', source: 'AI' } });
  assert.equal(upd.data.output.status, 'Approved');
});

test('AI: provider key stored encrypted, never exposed, graceful failure without key', async () => {
  const prov = await json('POST', '/api/ai/providers', { token: adminToken, body: { name: 'Test GPT', provider: 'openai', api_key: 'sk-super-secret-key-1234', model: 'gpt-4o', enabled: false } });
  assert.equal(prov.status, 201);
  assert.ok(!('api_key_enc' in prov.data.provider));
  assert.ok(!String(JSON.stringify(prov.data.provider)).includes('sk-super-secret-key-1234'));
  assert.equal(prov.data.provider.has_key, true);
  assert.match(prov.data.provider.api_key_masked, /^sk-/);

  const noKey = await json('POST', '/api/ai/providers', { token: adminToken, body: { name: 'No Key Provider', provider: 'gemini', enabled: true } });
  assert.equal(noKey.status, 201);

  const run = await json('POST', '/api/ai/run', { token: adminToken, body: { prompt: 'hello' } });
  assert.equal(run.status, 400);
  assert.match(run.data.error, /no API key/i);

  const usage = await json('GET', '/api/ai', { token: adminToken });
  assert.ok(usage.data.usage.some((u) => u.status === 'error'));
});

test('search returns linked results', async () => {
  const r = await json('GET', '/api/search?q=ROSAN', { token: adminToken });
  assert.ok(r.data.results.length >= 1);
  assert.equal(r.data.results[0].type, 'project');
});

test('audit log records actions with context', async () => {
  await json('POST', '/api/projects', { token: adminToken, body: { name: 'Audit Probe Project' } });
  const r = await json('GET', '/api/audit?limit=50', { token: adminToken });
  const actions = r.data.logs.map((l) => l.action);
  assert.ok(actions.includes('auth.login'));
  assert.ok(actions.includes('project.create'));
  const created = r.data.logs.find((l) => l.action === 'project.create');
  assert.ok(created.user_name, 'Saam Architect');
});

test('settings: owner can update, non-owner cannot', async () => {
  const upd = await json('PUT', '/api/settings/company', { token: adminToken, body: { value: { ...(await json('GET', '/api/settings', { token: adminToken })).data.settings.company, name: 'SAAM Architect (Test)' } } });
  assert.equal(upd.status, 200);
  const denied = await json('PUT', '/api/settings/company', { token: clientToken, body: { value: {} } });
  assert.equal(denied.status, 403);
});

test('backup exports full JSON snapshot', async () => {
  const r = await fetch(base + '/api/settings/backup', { method: 'POST', headers: { Authorization: `Bearer ${adminToken}` } });
  assert.equal(r.status, 200);
  const text = await r.text();
  const dump = JSON.parse(text);
  assert.ok(dump.projects.length >= 1);
  assert.ok(dump._meta.exported_by);
});

test('session logout invalidates token', async () => {
  const tmpToken = (await json('POST', '/api/auth/login', { body: { email: 'architect@saamarchitect.com', password: 'Architect@2026' } })).data.token;
  await json('POST', '/api/auth/logout', { token: tmpToken });
  const r = await json('GET', '/api/projects', { token: tmpToken });
  assert.equal(r.status, 401);
});
