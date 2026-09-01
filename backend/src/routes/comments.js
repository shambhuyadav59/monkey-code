import { Router } from 'express';
import { asyncH, body, logAudit } from '../middleware.js';
import { toNum, today } from '../utils.js';

export default function commentRoutes(db) {
  const router = Router();

  router.get('/', asyncH(async (req, res) => {
    const { entity_type, entity_id } = req.query;
    const rows = db.prepare(`SELECT c.*, u.name AS user_name FROM comments c LEFT JOIN users u ON u.id=c.user_id
      WHERE c.entity_type=? AND c.entity_id=? ORDER BY c.id ASC`).all(entity_type, entity_id);
    res.json({ comments: rows });
  }));

  router.post('/', body(['entity_type', 'entity_id', 'content']), asyncH(async (req, res) => {
    const info = db.prepare('INSERT INTO comments (entity_type, entity_id, user_id, content) VALUES (?,?,?,?)').run(
      req.body.entity_type, String(req.body.entity_id), req.user.id, req.body.content.trim()
    );
    logAudit(req, 'comment.create', 'collaboration', { entityType: req.body.entity_type, entityId: String(req.body.entity_id) });
    const row = db.prepare('SELECT c.*, u.name AS user_name FROM comments c LEFT JOIN users u ON u.id=c.user_id WHERE c.id=?').get(info.lastInsertRowid);
    res.status(201).json({ comment: row });
  }));

  return router;
}
