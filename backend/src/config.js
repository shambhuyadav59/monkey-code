import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = process.env.SAAM_DATA_DIR || path.join(ROOT, 'data');
export const UPLOAD_DIR = process.env.SAAM_UPLOAD_DIR || path.join(DATA_DIR, 'uploads');
export const DB_PATH = process.env.SAAM_DB_PATH || path.join(DATA_DIR, 'saam.db');
export const PORT = parseInt(process.env.PORT || '3001', 10);
export const SESSION_TTL_MS = 1000 * 60 * 60 * 12;
export const MAX_UPLOAD_MB = 50;

export const ROLE_PERMISSIONS = {
  owner: ['*'],
  admin: ['*'],
  architect: ['dashboard', 'projects', 'clients', 'design', 'boq', 'documents', 'outputs', 'reports', 'tasks', 'team', 'ai', 'materials', 'contractors', 'marketing'],
  engineer: ['dashboard', 'projects', 'design', 'engineering', 'documents', 'boq', 'materials', 'contractors', 'reports', 'tasks', 'construction'],
  project_manager: ['dashboard', 'projects', 'clients', 'tasks', 'documents', 'contractors', 'expenses', 'reports', 'team', 'construction', 'labour', 'marketing'],
  accountant: ['dashboard', 'projects', 'finance', 'invoices', 'payments', 'expenses', 'reports', 'clients'],
  site_supervisor: ['dashboard', 'projects', 'construction', 'materials', 'labour', 'tasks', 'documents', 'reports'],
  designer: ['dashboard', 'projects', 'design', 'documents', 'outputs', 'reports', 'tasks', 'marketing'],
  team: ['dashboard', 'projects', 'tasks', 'documents', 'reports'],
  client: ['dashboard', 'projects', 'documents', 'reports']
};

export function ensureDirs() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
