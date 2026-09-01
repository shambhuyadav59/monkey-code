import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'saam-val-'));
process.env.SAAM_DB_PATH = path.join(tmp, 'test.db');
process.env.SAAM_UPLOAD_DIR = path.join(tmp, 'uploads');
process.env.SAAM_DATA_DIR = tmp;
process.env.PORT = '3998';

const { createApp } = await import('../src/app.js');
const { getDB } = await import('../src/db.js');

let db;
let server;
let base;
let token;

function json(method, url, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}), ...(opts.headers || {}) };
  return fetch(base + url, { method, headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined }).then(async (r) => {
    const text = await r.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: r.status, data };
  });
}

before(async () => {
  db = getDB();
  const app = createApp(db);
  server = app.listen(0);
  await new Promise((res) => server.on('listening', res));
  base = `http://127.0.0.1:${server.address().port}`;
  token = (await json('POST', '/api/auth/login', { body: { email: 'admin@saamarchitect.com', password: 'Admin@2026' } })).data.token;
});

after(() => {
  server && server.close();
  db && db.close();
});

beforeEach(() => {
  try { fs.rmSync(tmp + '/uploads', { recursive: true, force: true }); } catch { /* ignore */ }
  fs.mkdirSync(tmp + '/uploads', { recursive: true });
});

test('negative material purchase rejected, stock unchanged', async () => {
  const list = await json('GET', '/api/materials', { token });
  const mat = list.data.materials.find((m) => m.name === 'OPC Cement 50kg');
  const before = mat.stock_qty;
  const r = await json('POST', `/api/materials/${mat.id}/purchase`, { token, body: { qty: -50, unit_cost: 100 } });
  assert.equal(r.status, 400);
  const after = (await json('GET', '/api/materials', { token })).data.materials.find((m) => m.id === mat.id);
  assert.equal(after.stock_qty, before);
});

test('negative material issue rejected', async () => {
  const list = await json('GET', '/api/materials', { token });
  const mat = list.data.materials[0];
  const r = await json('POST', `/api/materials/${mat.id}/issue`, { token, body: { qty: -5, project_id: 1 } });
  assert.equal(r.status, 400);
});

test('negative BOQ qty/rate rejected', async () => {
  const r = await json('POST', '/api/boq/1/items', { token, body: { category: 'Bad', qty: -5, rate: 100 } });
  assert.equal(r.status, 400);
  const r2 = await json('POST', '/api/boq/1/items', { token, body: { category: 'Bad2', qty: 5, rate: -100 } });
  assert.equal(r2.status, 400);
});

test('negative expense amount rejected', async () => {
  const r = await json('POST', '/api/expenses', { token, body: { amount: -5000, category: 'Transport', date: '2026-08-29' } });
  assert.equal(r.status, 400);
});

test('negative contractor payment rejected', async () => {
  const c = await json('POST', '/api/contractors', { token, body: { name: 'Neg Co', work_package: 'X', contract_amount: 100000 } });
  assert.equal(c.status, 201);
  const r = await json('POST', `/api/contractors/${c.data.contractor.id}/payment`, { token, body: { amount: -100 } });
  assert.equal(r.status, 400);
});

test('negative project budget rejected', async () => {
  const r = await json('POST', '/api/projects', { token, body: { name: 'Neg Budget', budget: -1 } });
  assert.equal(r.status, 400);
});

test('stored XSS escaped in invoice print HTML', async () => {
  const inv = await json('POST', '/api/invoices', { token, body: {
    client_id: 1, project_id: 1, notes: '<script>alert(1)</script>',
    items: [{ description: '<img src=x onerror=alert(2)>', qty: 1, rate: 100 }]
  }});
  assert.equal(inv.status, 201);
  const print = await fetch(base + `/api/invoices/${inv.data.invoice.id}/print`, { headers: { Authorization: `Bearer ${token}` } });
  const html = await print.text();
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;script&gt;'));
});

test('stored XSS escaped in report print HTML', async () => {
  const evilName = '<img src=x onerror=alert(3)> Villa';
  const proj = await json('POST', '/api/projects', { token, body: { name: evilName } });
  assert.equal(proj.status, 201);
  const gen = await json('POST', '/api/reports/generate', { token, body: { type: 'project', project_id: proj.data.project.id } });
  assert.equal(gen.status, 201);
  const print = await fetch(base + `/api/reports/${gen.data.report.id}/print`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(print.status, 200);
  const html = await print.text();
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;img src=x'));
});

test('unsupported file type returns 400 (not 500)', async () => {
  const form = new FormData();
  form.append('file', new Blob([Buffer.from('MZ')], { type: 'application/x-msdownload' }), 'evil.exe');
  const r = await fetch(base + '/api/documents', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  assert.equal(r.status, 400);
  const data = await r.json();
  assert.match(data.error, /Unsupported file type/);
});

test('malformed JSON body returns friendly 400', async () => {
  const r = await fetch(base + '/api/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: '{bad json'
  });
  assert.equal(r.status, 400);
  const data = await r.json();
  assert.match(data.error, /Invalid JSON/);
});

test('login rate limit blocks repeated failures', async () => {
  const email = 'ratelimit@example.com';
  let last = 401;
  for (let i = 0; i < 20; i++) {
    last = (await json('POST', '/api/auth/login', { body: { email, password: 'wrongpass' } })).status;
  }
  assert.equal(last, 429);
});

test('audit log restricted to owner/admin', async () => {
  const archToken = (await json('POST', '/api/auth/login', { body: { email: 'architect@saamarchitect.com', password: 'Architect@2026' } })).data.token;
  const denied = await json('GET', '/api/audit', { token: archToken });
  assert.equal(denied.status, 403);
  const ok = await json('GET', '/api/audit', { token });
  assert.equal(ok.status, 200);
});
