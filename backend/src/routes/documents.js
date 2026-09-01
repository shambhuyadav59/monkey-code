import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { asyncH, requirePerm, body, logAudit } from '../middleware.js';
import { toNum, makeCode } from '../utils.js';
import { UPLOAD_DIR, MAX_UPLOAD_MB } from '../config.js';

const ALLOWED = {
  '.pdf': 'application/pdf', '.dwg': 'application/acad', '.dxf': 'application/dxf',
  '.skp': 'application/skp', '.skb': 'application/skb', '.ifc': 'application/ifc',
  '.rvt': 'application/revit', '.obj': 'model/obj', '.fbx': 'application/fbx',
  '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.png': 'image/png', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel', '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.zip': 'application/zip',
  '.txt': 'text/plain', '.csv': 'text/csv', '.json': 'application/json'
};
const CATEGORIES = ['drawing', 'model', 'photo', 'contract', 'report', 'output', 'survey', 'other'];

function storage() {
  return multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
    }
  });
}

function fileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ALLOWED[ext]) return cb(null, true);
  cb(new Error(`Unsupported file type "${ext}". Allowed types: ${Object.keys(ALLOWED).join(', ')}`));
}

function documentRow(db, d) {
  if (!d) return null;
  const project = d.project_id ? db.prepare('SELECT code, name FROM projects WHERE id=?').get(d.project_id) : null;
  const uploader = d.uploaded_by ? db.prepare('SELECT name FROM users WHERE id=?').get(d.uploaded_by) : null;
  const versions = db.prepare('SELECT * FROM document_versions WHERE document_id=? ORDER BY version DESC').all(d.id);
  return {
    ...d, ext: d.ext || path.extname(d.original_name || '').slice(1).toUpperCase(),
    project: project ? { code: project.code, name: project.name } : null,
    uploader: uploader ? uploader.name : null,
    previewable: ['.pdf', '.jpg', '.jpeg', '.png', '.gif', '.svg', '.txt', '.csv', '.mp4', '.webm'].includes((d.ext ? '.' + d.ext.toLowerCase() : path.extname(d.original_name || '').toLowerCase())),
    versions
  };
}

export default function documentRoutes(db) {
  const router = Router();
  const upload = multer({ storage: storage(), limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 }, fileFilter });

  router.get('/', requirePerm('documents'), asyncH(async (req, res) => {
    const { project_id, category, search, discipline, status } = req.query;
    let sql = 'SELECT * FROM documents WHERE 1=1';
    const params = [];
    if (project_id && project_id !== 'all') sql += ' AND project_id=?', params.push(toNum(project_id));
    if (category && category !== 'all') sql += ' AND category=?', params.push(category);
    if (discipline && discipline !== 'all') sql += ' AND discipline=?', params.push(discipline);
    if (status && status !== 'all') sql += ' AND status=?', params.push(status);
    if (search) {
      const like = `%${search}%`;
      sql += ' AND (name LIKE ? OR original_name LIKE ? OR discipline LIKE ?)';
      params.push(like, like, like);
    }
    sql += ' ORDER BY created_at DESC';
    res.json({ documents: db.prepare(sql).all(...params).map((d) => documentRow(db, d)), categories: CATEGORIES });
  }));

  router.post('/', requirePerm('documents'), upload.single('file'), asyncH(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file received' });
    const ext = path.extname(req.file.originalname).toLowerCase();
    const info = db.prepare(`INSERT INTO documents (project_id, name, original_name, ext, mime, size, storage_path, category, discipline, phase, revision, version, status, uploaded_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,1,'active',?)`).run(
      toNum(req.body.project_id) || null, req.body.name || path.basename(req.file.originalname, ext),
      req.file.originalname, ext.slice(1).toUpperCase(), req.file.mimetype, req.file.size,
      req.file.filename, req.body.category || 'other', req.body.discipline || null,
      req.body.phase || null, req.body.revision || 'R0', req.user.id
    );
    const docId = info.lastInsertRowid;
    db.prepare('INSERT INTO document_versions (document_id, version, storage_path, original_name, size, uploaded_by, note) VALUES (?,1,?,?,?,?,?)')
      .run(docId, req.file.filename, req.file.originalname, req.file.size, req.user.id, 'Initial upload');
    logAudit(req, 'document.upload', 'documents', { projectId: toNum(req.body.project_id) || null, entityType: 'document', entityId: docId, details: { name: req.file.originalname, size: req.file.size } });
    res.status(201).json({ document: documentRow(db, db.prepare('SELECT * FROM documents WHERE id=?').get(docId)) });
  }));

  router.post('/:id/version', requirePerm('documents'), upload.single('file'), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    const doc = db.prepare('SELECT * FROM documents WHERE id=?').get(id);
    if (!doc) {
      if (req.file) fs.rmSync(path.join(UPLOAD_DIR, req.file.filename), { force: true });
      return res.status(404).json({ error: 'Document not found' });
    }
    if (!req.file) return res.status(400).json({ error: 'No file received' });
    const version = doc.version + 1;
    db.prepare('UPDATE documents SET storage_path=?, original_name=?, size=?, version=?, mime=? WHERE id=?').run(
      req.file.filename, req.file.originalname, req.file.size, version, req.file.mimetype, id
    );
    db.prepare('INSERT INTO document_versions (document_id, version, storage_path, original_name, size, uploaded_by, note) VALUES (?,?,?,?,?,?,?)')
      .run(id, version, req.file.filename, req.file.originalname, req.file.size, req.user.id, req.body.note || 'New revision');
    logAudit(req, 'document.version', 'documents', { projectId: doc.project_id, entityType: 'document', entityId: id, details: { version } });
    res.json({ document: documentRow(db, db.prepare('SELECT * FROM documents WHERE id=?').get(id)) });
  }));

  router.get('/:id/download', asyncH(async (req, res) => {
    const doc = db.prepare('SELECT * FROM documents WHERE id=?').get(toNum(req.params.id));
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    const p = path.join(UPLOAD_DIR, path.basename(doc.storage_path));
    if (!fs.existsSync(p)) return res.status(404).json({ error: 'File missing from storage' });
    res.download(p, doc.original_name || doc.name);
  }));

  router.get('/:id/preview', asyncH(async (req, res) => {
    const doc = db.prepare('SELECT * FROM documents WHERE id=?').get(toNum(req.params.id));
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    const p = path.join(UPLOAD_DIR, path.basename(doc.storage_path));
    if (!fs.existsSync(p)) return res.status(404).json({ error: 'File missing from storage' });
    res.sendFile(p);
  }));

  router.put('/:id', requirePerm('documents'), body(['name']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    const doc = db.prepare('SELECT * FROM documents WHERE id=?').get(id);
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    db.prepare('UPDATE documents SET name=?, category=?, discipline=?, phase=?, revision=? WHERE id=?').run(
      req.body.name.trim(), req.body.category || doc.category, req.body.discipline || doc.discipline,
      req.body.phase || doc.phase, req.body.revision || doc.revision, id
    );
    logAudit(req, 'document.update', 'documents', { projectId: doc.project_id, entityType: 'document', entityId: id });
    res.json({ document: documentRow(db, db.prepare('SELECT * FROM documents WHERE id=?').get(id)) });
  }));

  router.post('/:id/archive', asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    const doc = db.prepare('SELECT * FROM documents WHERE id=?').get(id);
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    const status = req.body.status === 'active' ? 'active' : 'archived';
    db.prepare('UPDATE documents SET status=? WHERE id=?').run(status, id);
    logAudit(req, status === 'active' ? 'document.restore' : 'document.archive', 'documents', { projectId: doc.project_id, entityType: 'document', entityId: id });
    res.json({ ok: true });
  }));

  router.delete('/:id', requirePerm('documents'), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    const doc = db.prepare('SELECT * FROM documents WHERE id=?').get(id);
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    const file = path.join(UPLOAD_DIR, path.basename(doc.storage_path));
    db.prepare('DELETE FROM documents WHERE id=?').run(id);
    db.prepare('DELETE FROM document_versions WHERE document_id=?').run(id);
    try { if (fs.existsSync(file)) fs.unlinkSync(file); } catch (e) { console.error(e); }
    logAudit(req, 'document.delete', 'documents', { projectId: doc.project_id, entityType: 'document', entityId: id, details: { name: doc.original_name } });
    res.json({ ok: true });
  }));

  return router;
}
