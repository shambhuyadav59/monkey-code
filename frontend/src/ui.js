export function fmtMoney(n, showSymbol = true) {
  const v = Number(n) || 0;
  const s = Math.round(Math.abs(v)).toLocaleString('en-IN');
  return `${v < 0 ? '-' : ''}${showSymbol ? 'NPR ' : ''}${s}`;
}

export function fmtNum(n) {
  const v = Number(n) || 0;
  return Math.round(v).toLocaleString('en-IN');
}

export function fmtDate(d) {
  if (!d) return '—';
  return String(d);
}

export function fmtSize(bytes) {
  if (!bytes) return '—';
  const kb = bytes / 1024;
  if (kb < 1024) return kb.toFixed(1) + ' KB';
  return (kb / 1024).toFixed(2) + ' MB';
}

export function timeAgo(ts) {
  if (!ts) return '—';
  const diff = Date.now() - new Date(ts.replace(' ', 'T')).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts.replace(' ', 'T')).toLocaleDateString();
}

const BADGE_MAP = {
  Construction: 'badge-blue', 'Design Dev': 'badge-gold', Schematic: 'badge-warn',
  Concept: 'badge-gray', Brief: 'badge-gray', Complete: 'badge-green',
  Overdue: 'badge-red', Pending: 'badge-warn', Sent: 'badge-blue',
  Paid: 'badge-green', Critical: 'badge-red', High: 'badge-warn',
  Medium: 'badge-blue', 'In Progress': 'badge-blue', 'To Do': 'badge-gray',
  Review: 'badge-gold', Scheduled: 'badge-blue', Ready: 'badge-green',
  Draft: 'badge-gray', Published: 'badge-green', Approved: 'badge-green',
  'Partially Paid': 'badge-warn', Cancelled: 'badge-gray', Archived: 'badge-gray',
  Handover: 'badge-green', Completion: 'badge-blue', Monitoring: 'badge-warn',
  Documentation: 'badge-blue', Engineering: 'badge-blue', Planning: 'badge-blue',
  Proposal: 'badge-gold', Approved: 'badge-green', Lead: 'badge-gray',
  Active: 'badge-green', Idle: 'badge-gray', Open: 'badge-warn', Closed: 'badge-green',
  Diamond: 'badge-gold', Gold: 'badge-blue', Silver: 'badge-gray', Custom: 'badge-warn',
  Error: 'badge-red', ok: 'badge-green', success: 'badge-green', info: 'badge-blue', warn: 'badge-warn', danger: 'badge-red'
};

export function badge(s) {
  return `<span class="badge ${BADGE_MAP[s] || 'badge-gray'}">${s || '—'}</span>`;
}

export function healthBar(pct, color = '') {
  const c = pct === 100 ? 'success' : pct > 60 ? '' : pct > 30 ? 'gold' : 'danger';
  return `<div class="progress-bar"><div class="progress-fill ${c}" style="width:${Math.min(100, Math.max(0, pct || 0))}%"></div></div>`;
}

export function toast(msg, type = 'success') {
  const wrap = document.getElementById('toastWrap');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  const icon = type === 'success' ? '✓' : type === 'error' ? '✕' : type === 'warn' ? '⚠' : 'ℹ';
  el.innerHTML = `<span>${icon}</span><span>${msg}</span>`;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

export function confirmDialog(title, message, okLabel = 'Confirm') {
  return new Promise((resolve) => {
    const body = document.getElementById('modalBody');
    const foot = document.getElementById('modalFoot');
    document.getElementById('modalTitle').textContent = title;
    body.innerHTML = `<p style="font-size:14px">${message}</p>`;
    foot.innerHTML = `
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-danger" id="confirmOk">${okLabel}</button>`;
    openModal();
    document.getElementById('confirmOk').onclick = () => { closeModal(); resolve(true); };
  });
}

export function openModal() {
  document.getElementById('modalBackdrop').classList.add('open');
}

export function closeModal() {
  document.getElementById('modalBackdrop').classList.remove('open');
}

export function setModal(title, bodyHTML, footHTML = '') {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = bodyHTML;
  document.getElementById('modalFoot').innerHTML = footHTML;
  openModal();
}

export function loadingRow(text = 'Loading…') {
  return `<div class="loading-row"><div class="spinner"></div>${text}</div>`;
}

export function emptyState(icon, title, sub = '', action = '') {
  return `<div class="empty-state"><div class="es-icon">${icon}</div><div class="es-title">${title}</div>${sub ? `<div class="es-sub">${sub}</div>` : ''}${action}</div>`;
}

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function fileIcon(ext) {
  const map = { PDF: '📕', DWG: '📐', DXF: '📐', SKP: '🧊', IFC: '🏗', RVT: '🏗', JPG: '🖼', PNG: '🖼', DOC: '📘', DOCX: '📘', XLS: '📊', XLSX: '📊', PPTX: '📽', MP4: '🎬', ZIP: '🗜', OBJ: '🧊', GLB: '🧊' };
  return map[String(ext).toUpperCase()] || '📄';
}

window.closeModal = closeModal;
