import { Router } from 'express';
import { asyncH, requirePerm, body, logAudit, notify } from '../middleware.js';
import { toNum } from '../utils.js';

export default function taskRoutes(db) {
  const router = Router();

  router.get('/', requirePerm('tasks'), asyncH(async (req, res) => {
    const { project_id, status, assignee, search } = req.query;
    let sql = 'SELECT t.*, p.code AS project_code, p.name AS project_name FROM tasks t LEFT JOIN projects p ON p.id = t.project_id WHERE 1=1';
    const params = [];
    if (project_id && project_id !== 'all') sql += ' AND t.project_id=?', params.push(toNum(project_id));
    if (status && status !== 'all') sql += ' AND t.status=?', params.push(status);
    if (assignee && assignee !== 'all') sql += ' AND t.assignee=?', params.push(assignee);
    if (search) {
      const like = `%${search}%`;
      sql += ' AND (t.title LIKE ? OR t.discipline LIKE ?)';
      params.push(like, like);
    }
    sql += ' ORDER BY CASE t.priority WHEN \'Critical\' THEN 0 WHEN \'High\' THEN 1 WHEN \'Medium\' THEN 2 ELSE 3 END, t.due_date';
    res.json({ tasks: db.prepare(sql).all(...params) });
  }));

  router.post('/', requirePerm('tasks'), body(['title']), asyncH(async (req, res) => {
    const info = db.prepare('INSERT INTO tasks (project_id, title, discipline, assignee, priority, due_date, status, created_by) VALUES (?,?,?,?,?,?,?,?)').run(
      toNum(req.body.project_id) || null, req.body.title.trim(), req.body.discipline || null,
      req.body.assignee || null, req.body.priority || 'Medium', req.body.due_date || null,
      req.body.status || 'To Do', req.user.id
    );
    logAudit(req, 'task.create', 'tasks', { projectId: toNum(req.body.project_id) || null, entityType: 'task', entityId: info.lastInsertRowid, details: { title: req.body.title } });
    res.status(201).json({ task: db.prepare('SELECT * FROM tasks WHERE id=?').get(info.lastInsertRowid) });
  }));

  router.put('/:id', body(['title']), asyncH(async (req, res) => {
    const id = toNum(req.params.id);
    const existing = db.prepare('SELECT * FROM tasks WHERE id=?').get(id);
    if (!existing) return res.status(404).json({ error: 'Task not found' });
    const next = req.body.status || existing.status;
    db.prepare('UPDATE tasks SET title=?, discipline=?, assignee=?, priority=?, due_date=?, status=?, updated_at=datetime(\'now\') WHERE id=?').run(
      req.body.title.trim(), req.body.discipline || existing.discipline, req.body.assignee !== undefined ? req.body.assignee : existing.assignee,
      req.body.priority || existing.priority, req.body.due_date || existing.due_date, next, id
    );
    if (next !== existing.status && next === 'Complete') {
      notify(db, existing.created_by || req.user.id, `Task completed: ${existing.title}`, 'success', null);
    }
    logAudit(req, 'task.update', 'tasks', { projectId: existing.project_id, entityType: 'task', entityId: id, details: { from: existing.status, to: next } });
    res.json({ task: db.prepare('SELECT * FROM tasks WHERE id=?').get(id) });
  }));

  return router;
}
