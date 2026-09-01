import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { asyncH, requirePerm, body, logAudit } from '../middleware.js';
import { toNum, safeJson, parseError } from '../utils.js';
import { DATA_DIR } from '../config.js';

const SECRET_PATH = path.join(DATA_DIR, '.secret');

function getSecret() {
  if (fs.existsSync(SECRET_PATH)) return fs.readFileSync(SECRET_PATH, 'utf8').trim();
  const s = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_PATH, s, { mode: 0o600 });
  return s;
}

function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', crypto.createHash('sha256').update(getSecret()).digest(), iv);
  const enc = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return `${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${enc.toString('hex')}`;
}

function decrypt(blob) {
  try {
    const [ivH, tagH, dataH] = blob.split(':');
    const decipher = crypto.createDecipheriv('aes-256-gcm', crypto.createHash('sha256').update(getSecret()).digest(), Buffer.from(ivH, 'hex'));
    decipher.setAuthTag(Buffer.from(tagH, 'hex'));
    return Buffer.concat([decipher.update(Buffer.from(dataH, 'hex')), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

function maskKey(k) {
  if (!k || k.length < 8) return '••••••••';
  return k.slice(0, 4) + '••••••••' + k.slice(-4);
}

function providerPublic(p) {
  const hasKey = !!p.api_key_enc;
  return { ...p, api_key_enc: undefined, has_key: hasKey, api_key_masked: hasKey ? maskKey(decrypt(p.api_key_enc)) : null };
}

const PROVIDER_KINDS = ['openai', 'anthropic', 'gemini', 'custom'];
const CAPABILITIES = ['text', 'image', 'vision', 'code', 'analysis', 'documents'];

async function callProvider(p, payload) {
  const key = decrypt(p.api_key_enc);
  const base = (p.base_url || '').replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    let url, headers = { 'Content-Type': 'application/json' }, body;
    if (p.provider === 'openai') {
      url = `${base || 'https://api.openai.com/v1'}/chat/completions`;
      headers.Authorization = `Bearer ${key}`;
      body = JSON.stringify({ model: p.model || 'gpt-4o', messages: [{ role: 'user', content: payload.prompt }] });
    } else if (p.provider === 'anthropic') {
      url = `${base || 'https://api.anthropic.com/v1'}/messages`;
      headers['x-api-key'] = key;
      headers['anthropic-version'] = '2023-06-01';
      body = JSON.stringify({ model: p.model || 'claude-sonnet-4-20250514', max_tokens: 1024, messages: [{ role: 'user', content: payload.prompt }] });
    } else if (p.provider === 'gemini') {
      url = `${base || 'https://generativelanguage.googleapis.com/v1beta'}/models/${p.model || 'gemini-2.0-flash'}:generateContent?key=${encodeURIComponent(key)}`;
      body = JSON.stringify({ contents: [{ parts: [{ text: payload.prompt }] }] });
    } else {
      url = `${base || 'http://localhost:4000'}/v1/chat/completions`;
      headers.Authorization = `Bearer ${key}`;
      body = JSON.stringify({ model: p.model, messages: [{ role: 'user', content: payload.prompt }] });
    }
    const resp = await fetch(url, { method: 'POST', headers, body, signal: controller.signal });
    const text = await resp.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* not json */ }
    if (!resp.ok) {
      const errMsg = (data && (data.error?.message || data.error)) || `Provider returned ${resp.status}`;
      throw new Error(String(errMsg).slice(0, 300));
    }
    let output = '';
    try {
      if (p.provider === 'anthropic') output = data.content?.[0]?.text || '';
      else output = data.choices?.[0]?.message?.content || data.candidates?.[0]?.content?.parts?.map(x => x.text).join('') || '';
    } catch { /* ignore */ }
    return { output: String(output).slice(0, 4000), raw: data };
  } finally {
    clearTimeout(timer);
  }
}

export default function aiRoutes(db) {
  const router = Router();

  router.get('/', asyncH(async (req, res) => {
    const providers = db.prepare('SELECT * FROM ai_providers ORDER BY id').all().map(providerPublic);
    const agents = db.prepare('SELECT * FROM ai_agents ORDER BY id').all();
    const usage = db.prepare('SELECT * FROM ai_usage ORDER BY id DESC LIMIT 20').all();
    const usageMeta = db.prepare('SELECT COALESCE(SUM(cost),0) cost, COUNT(*) calls, SUM(CASE WHEN status=\'error\' THEN 1 ELSE 0 END) errors FROM ai_usage').get();
    const monthlyUsage = db.prepare("SELECT COALESCE(SUM(cost),0) cost FROM ai_usage WHERE created_at >= date('now','start of month')").get().cost;
    res.json({ providers, agents, usage, usageMeta, monthlyUsage, providerKinds: PROVIDER_KINDS, capabilities: CAPABILITIES });
  }));

  router.post('/providers', requirePerm('ai'), body(['name', 'provider']), asyncH(async (req, res) => {
    if (!PROVIDER_KINDS.includes(req.body.provider)) return res.status(400).json({ error: 'Invalid provider type' });
    const info = db.prepare('INSERT INTO ai_providers (name, provider, base_url, api_key_enc, model, capability, enabled, monthly_limit) VALUES (?,?,?,?,?,?,?,?)').run(
      req.body.name.trim(), req.body.provider, req.body.base_url || null,
      req.body.api_key ? encrypt(req.body.api_key) : null, req.body.model || null,
      req.body.capability || 'text', req.body.enabled ? 1 : 0, toNum(req.body.monthly_limit)
    );
    logAudit(req, 'ai.provider_configured', 'ai', { entityType: 'ai_provider', entityId: info.lastInsertRowid, details: { name: req.body.name, provider: req.body.provider, has_key: !!req.body.api_key } });
    res.status(201).json({ provider: providerPublic(db.prepare('SELECT * FROM ai_providers WHERE id=?').get(info.lastInsertRowid)) });
  }));

  router.put('/providers/:id', requirePerm('ai'), body(['name', 'provider']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    const existing = db.prepare('SELECT * FROM ai_providers WHERE id=?').get(id);
    if (!existing) return res.status(404).json({ error: 'Provider not found' });
    const enc = req.body.api_key ? encrypt(req.body.api_key) : existing.api_key_enc;
    db.prepare('UPDATE ai_providers SET name=?, provider=?, base_url=?, api_key_enc=?, model=?, capability=?, enabled=?, monthly_limit=?, updated_at=datetime(\'now\') WHERE id=?').run(
      req.body.name.trim(), req.body.provider, req.body.base_url || null, enc, req.body.model || null,
      req.body.capability || existing.capability, req.body.enabled ? 1 : 0, toNum(req.body.monthly_limit), id
    );
    logAudit(req, 'ai.provider_updated', 'ai', { entityType: 'ai_provider', entityId: id, details: { name: req.body.name } });
    res.json({ provider: providerPublic(db.prepare('SELECT * FROM ai_providers WHERE id=?').get(id)) });
  }));

  router.post('/providers/:id/test', requirePerm('ai'), asyncH(async (req, res) => {
    const p = db.prepare('SELECT * FROM ai_providers WHERE id=?').get(toNum(req.params.id));
    if (!p) return res.status(404).json({ error: 'Provider not found' });
    if (!p.api_key_enc) {
      db.prepare('INSERT INTO ai_usage (provider_id, model, action, status, error, user_id) VALUES (?,?,?,?,?,?)').run(p.id, p.model, 'test', 'error', 'No API key configured', req.user.id);
      return res.status(400).json({ ok: false, error: 'No API key configured for this provider. Save an API key first.' });
    }
    try {
      const result = await callProvider(p, { prompt: 'Reply with exactly: OK' });
      db.prepare('INSERT INTO ai_usage (provider_id, model, action, status, cost, user_id) VALUES (?,?,?,?,?,?)').run(p.id, p.model, 'test', 'ok', 0, req.user.id);
      logAudit(req, 'ai.provider_test', 'ai', { entityType: 'ai_provider', entityId: p.id, details: { ok: true } });
      res.json({ ok: true, output: result.output });
    } catch (e) {
      const msg = parseError(e);
      db.prepare('INSERT INTO ai_usage (provider_id, model, action, status, error, user_id) VALUES (?,?,?,?,?,?)').run(p.id, p.model, 'test', 'error', msg, req.user.id);
      logAudit(req, 'ai.provider_test', 'ai', { entityType: 'ai_provider', entityId: p.id, details: { ok: false, error: msg } });
      res.status(502).json({ ok: false, error: msg });
    }
  }));

  router.post('/run', requirePerm('ai'), body(['prompt']), asyncH(async (req, res) => {
    const providerId = toNum(req.body.provider_id);
    const provider = providerId
      ? db.prepare('SELECT * FROM ai_providers WHERE id=? AND enabled=1').get(providerId)
      : db.prepare('SELECT * FROM ai_providers WHERE enabled=1 ORDER BY id LIMIT 1').get();
    if (!provider) {
      db.prepare('INSERT INTO ai_usage (model, action, status, error, user_id) VALUES (?,?,?,?,?)').run(null, req.body.action || 'run', 'error', 'No enabled AI provider configured. Configure one in AI Gateway.', req.user.id);
      return res.status(400).json({ ok: false, error: 'No enabled AI provider configured. Open AI Gateway → add provider with API key and enable it.' });
    }
    if (!provider.api_key_enc) {
      db.prepare('INSERT INTO ai_usage (provider_id, model, action, status, error, user_id) VALUES (?,?,?,?,?,?)').run(provider.id, provider.model, req.body.action || 'run', 'error', 'Provider has no API key', req.user.id);
      return res.status(400).json({ ok: false, error: `Provider "${provider.name}" has no API key configured.` });
    }
    try {
      const result = await callProvider(provider, { prompt: req.body.prompt });
      db.prepare('INSERT INTO ai_usage (provider_id, model, action, status, cost, user_id) VALUES (?,?,?,?,?,?)').run(provider.id, provider.model, req.body.action || 'run', 'ok', 0, req.user.id);
      logAudit(req, 'ai.run', 'ai', { entityType: 'ai_provider', entityId: provider.id, details: { action: req.body.action || 'run', ok: true } });
      res.json({ ok: true, output: result.output, provider: provider.name, model: provider.model });
    } catch (e) {
      const msg = parseError(e);
      db.prepare('INSERT INTO ai_usage (provider_id, model, action, status, error, user_id) VALUES (?,?,?,?,?,?)').run(provider.id, provider.model, req.body.action || 'run', 'error', msg, req.user.id);
      res.status(502).json({ ok: false, error: msg });
    }
  }));

  router.post('/agents', requirePerm('ai'), body(['name']), asyncH(async (req, res) => {
    const info = db.prepare('INSERT INTO ai_agents (name, description, status, approval_required, capability) VALUES (?,?,?,?,?)').run(
      req.body.name.trim(), req.body.description || null, req.body.status || 'idle', req.body.approval_required ? 1 : 0, req.body.capability || null
    );
    logAudit(req, 'ai.agent_created', 'ai', { entityType: 'ai_agent', entityId: info.lastInsertRowid });
    res.status(201).json({ agent: db.prepare('SELECT * FROM ai_agents WHERE id=?').get(info.lastInsertRowid) });
  }));

  router.put('/agents/:id', requirePerm('ai'), body(['name']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    db.prepare('UPDATE ai_agents SET name=?, description=?, status=?, approval_required=?, capability=? WHERE id=?').run(
      req.body.name.trim(), req.body.description || null, req.body.status || 'idle', req.body.approval_required ? 1 : 0, req.body.capability || null, id
    );
    logAudit(req, 'ai.agent_updated', 'ai', { entityType: 'ai_agent', entityId: id });
    res.json({ agent: db.prepare('SELECT * FROM ai_agents WHERE id=?').get(id) });
  }));

  return router;
}
