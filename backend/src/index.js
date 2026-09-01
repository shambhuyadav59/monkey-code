import { getDB } from './db.js';
import { createApp } from './app.js';
import { PORT, ensureDirs } from './config.js';

ensureDirs();
const db = getDB();
const app = createApp(db);

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[saam-backend] SAAM Architect API listening on http://0.0.0.0:${PORT}`);
});

setInterval(() => {
  try {
    db.prepare("DELETE FROM sessions WHERE expires_at <= datetime('now')").run();
  } catch (e) {
    console.error('[session-cleanup]', e.message);
  }
}, 30 * 60 * 1000).unref();

process.on('SIGINT', () => { db.close(); process.exit(0); });
process.on('SIGTERM', () => { db.close(); process.exit(0); });
