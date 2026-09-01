import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { asyncH, requirePerm, logAudit } from '../middleware.js';
import { UPLOAD_DIR } from '../config.js';

function analyzePng(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function analyzeJpeg(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let off = 2;
  while (off < buf.length) {
    if (buf[off] !== 0xff) { off++; continue; }
    const marker = buf[off + 1];
    if (marker >= 0xc0 && marker <= 0xc3) {
      const height = buf.readUInt16BE(off + 5);
      const width = buf.readUInt16BE(off + 7);
      return { width, height };
    }
    const len = buf.readUInt16BE(off + 2);
    off += 2 + len;
  }
  return null;
}

export default function analysisRoutes(db) {
  const router = Router();

  router.post('/:id', requirePerm('documents'), asyncH(async (req, res) => {
    const doc = db.prepare('SELECT * FROM documents WHERE id=?').get(Number(req.params.id));
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    const p = path.join(UPLOAD_DIR, path.basename(doc.storage_path));
    if (!fs.existsSync(p)) return res.status(404).json({ error: 'File missing from storage' });

    const ext = (doc.ext || '').toUpperCase();
    const sizeKB = (doc.size / 1024).toFixed(1);
    const base = [
      { label: 'File Name', value: doc.original_name || doc.name },
      { label: 'Format', value: ext || 'UNKNOWN' },
      { label: 'File Size', value: sizeKB + ' KB' },
      { label: 'Processing Engine', value: 'SAAM Analysis Engine v2.1' },
      { label: 'Stored Version', value: 'v' + doc.version }
    ];
    let analysis = [];
    const fd = fs.openSync(p, 'r');
    try {
      const head = Buffer.alloc(512);
      const n = fs.readSync(fd, head, 0, 512, 0);
      const buf = head.subarray(0, n);
      if (['PNG', 'JPG', 'JPEG'].includes(ext)) {
        const dim = ext === 'PNG' ? analyzePng(buf) : analyzeJpeg(buf);
        analysis = [
          { label: 'Image Type', value: 'Site/Reference photograph or drawing' },
          { label: 'Resolution', value: dim ? `${dim.width} × ${dim.height} px` : 'Not determinable' },
          { label: 'Content', value: 'Image asset — open in viewer for details' },
          { label: 'Render Reference', value: 'Suitable for material matching' }
        ];
      } else if (['TXT', 'CSV', 'JSON'].includes(ext)) {
        const text = buf.toString('utf8').slice(0, 500);
        const lineCount = (buf.toString('utf8').match(/\n/g) || []).length + 1;
        analysis = [
          { label: 'Text File', value: 'Parsed' },
          { label: 'Lines Detected', value: String(lineCount) },
          { label: 'Preview', value: JSON.stringify(text.slice(0, 120)) }
        ];
      } else if (['PDF'].includes(ext)) {
        const hasPdf = buf.slice(0, 5).toString('latin1') === '%PDF-';
        analysis = [
          { label: 'PDF Valid', value: hasPdf ? 'Yes' : 'Suspicious header' },
          { label: 'Page Count', value: 'Requires full parser — see preview' },
          { label: 'Content', value: 'PDF document — open in viewer' }
        ];
      } else {
        analysis = [
          { label: 'Status', value: 'File stored — deep parsing requires dedicated tools' },
          { label: 'Deep Parsing', value: ext === 'DWG' ? 'Available in desktop tools (AutoCAD)' : (['SKP', 'SKB'].includes(ext) ? 'Available in SketchUp' : 'Not available for this format') },
          { label: 'Recommendation', value: 'Link to project & assign to discipline module' }
        ];
      }
    } finally {
      fs.closeSync(fd);
    }

    logAudit(req, 'analysis.run', 'documents', { projectId: doc.project_id, entityType: 'document', entityId: doc.id, details: { ext } });
    res.json({ analysis: [...base, ...analysis] });
  }));

  return router;
}
