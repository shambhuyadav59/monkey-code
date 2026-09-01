import { api, getToken, setToken, logout, setUnauthorizedHandler } from './api.js';
import {
  fmtMoney, fmtNum, fmtDate, fmtSize, timeAgo, badge, healthBar,
  toast, confirmDialog, openModal, closeModal, setModal, loadingRow,
  emptyState, esc, fileIcon
} from './ui.js';

const state = {
  user: null,
  perms: null,
  currentPage: 'dashboard',
  currentProjectId: null,
  pdTab: 'overview',
  finTab: 'invoices',
  setTab: 'company',
  projects: [],
  clients: [],
  uploads: []
};

const PAGE_PERM = {
  dashboard: 'dashboard', projects: 'projects', clients: 'clients', tasks: 'tasks',
  upload: 'documents', design: 'design', bim: 'design', interior: 'design',
  boq: 'boq', materials: 'materials', construction: 'construction', finance: 'finance',
  contracts: 'contractors', documents: 'documents', team: 'team', media: 'outputs',
  outputs: 'outputs', ai: 'ai', 'ai-gateway': 'ai', marketing: 'marketing',
  reports: 'reports', settings: 'settings', 'new-project': 'projects', 'project-detail': null
};

const MODULE_LIST = [
  'Project Control', 'Contracts', 'Client Brief', 'Site & Survey', 'Reference Library',
  'Concept Design', 'Architectural', 'Structural', 'Electrical', 'Plumbing',
  'HVAC', 'Fire & Life Safety', 'Landscape', 'Interior', 'BIM/CAD/3D',
  'Construction Dwgs', 'BOQ & Estimation', 'Specifications', 'Authority Approval',
  'Client Approval', 'Construction Mgmt', 'Variations', 'Finance',
  'Visualization', 'Media Mgmt', 'Marketing', 'As-Built', 'Revision Archive', 'Final Package'
];

function can(perm) {
  if (!state.user) return false;
  if (state.perms === null) return true;
  return state.perms.includes(perm);
}

function hasPage(pageId) {
  const perm = PAGE_PERM[pageId];
  return perm === null || perm === undefined ? true : can(perm);
}

function isOwner() {
  return state.user && ['owner', 'admin'].includes(state.user.role);
}

function applyNavPermissions() {
  document.querySelectorAll('.nav-item[data-page]').forEach((n) => {
    const id = n.dataset.page;
    n.style.display = hasPage(id) ? '' : 'none';
  });
}

async function loadProjects() {
  if (!can('projects')) return [];
  const r = await api('/projects');
  state.projects = r.projects || [];
  return state.projects;
}

async function loadClients() {
  const r = await api('/clients');
  state.clients = r.clients || [];
  return state.clients;
}

function fillProjectOptions(sel, selected, includeAll = false) {
  if (!sel) return;
  let opts = '';
  if (includeAll) opts += '<option value="all">All Projects</option>';
  for (const p of state.projects) {
    opts += `<option value="${p.id}" ${Number(selected) === p.id ? 'selected' : ''}>${esc(p.code)} — ${esc(p.name)}</option>`;
  }
  sel.innerHTML = opts;
}

function fillClientOptions(sel, selected) {
  if (!sel) return;
  sel.innerHTML = '<option value="">— Select Client —</option>' + state.clients.map((c) =>
    `<option value="${c.id}" ${Number(selected) === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
}

function fillUserOptions(sel, selected) {
  if (!sel) return;
  sel.innerHTML = state.team ? state.team.map((u) =>
    `<option value="${esc(u.name)}" ${selected === u.name ? 'selected' : ''}>${esc(u.name)} (${u.role})</option>`).join('') : '';
}

async function refreshTeam() {
  if (can('team')) {
    try {
      const r = await api('/team');
      state.team = r.users;
    } catch { state.team = []; }
  } else {
    state.team = [state.user];
  }
}

function showPage(id) {
  if (!hasPage(id)) {
    toast('You do not have permission to access this module.', 'error');
    return;
  }
  state.currentPage = id;
  document.querySelectorAll('.page').forEach((p) => p.classList.remove('active'));
  const pg = document.getElementById('page-' + id);
  if (!pg) return;
  pg.classList.add('active');
  document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.page === id));
  document.getElementById('content').scrollTop = 0;
  const renderer = Pages[id] || renderGeneric;
  renderer();
}

const Pages = {};

function renderGeneric() {
  /* placeholder default */
}

function wire() {
  document.getElementById('loginBtn').addEventListener('click', doLogin);
  document.getElementById('loginPassword').addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
  document.getElementById('loginEmail').addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
  document.getElementById('headerNewProject').addEventListener('click', () => showPage('new-project'));
  document.getElementById('projectsNew').addEventListener('click', () => showPage('new-project'));
  document.getElementById('userAvatar').addEventListener('click', toggleAvatarMenu);
  document.getElementById('globalSearch').addEventListener('input', debounce(onSearch, 250));
  document.getElementById('globalSearch').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); onSearch(); }
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.avatar') && !e.target.closest('.avatar-menu')) {
      document.getElementById('avatarMenu').classList.remove('open');
    }
    const goto = e.target.closest('[data-goto]');
    if (goto) {
      const target = goto.dataset.goto;
      if (target.includes(':')) {
        const [pg, tab] = target.split(':');
        if (pg === 'settings') state.setTab = tab;
        if (pg === 'finance') state.finTab = tab;
        showPage(pg);
      } else {
        showPage(target);
      }
      return;
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
  document.addEventListener('drop', (e) => {
    const zone = e.target.closest && e.target.closest('#dropZone');
    if (zone) { e.preventDefault(); zone.classList.remove('drag'); if (e.dataTransfer.files && e.dataTransfer.files[0]) window.__uploadFile(e.dataTransfer.files[0]); }
  });
  document.addEventListener('dragover', (e) => {
    if (e.target.closest && e.target.closest('#dropZone')) e.preventDefault();
  });
  document.addEventListener('click', (e) => {
    const pd = e.target.closest('[data-pdtab]');
    if (pd) {
      state.pdTab = pd.dataset.pdtab;
      document.querySelectorAll('.detail-tab').forEach((t) => t.classList.toggle('active', t === pd));
      renderProjectDetailBody();
      return;
    }
    const ft = e.target.closest('[data-fintab]');
    if (ft) {
      state.finTab = ft.dataset.fintab;
      document.querySelectorAll('[data-fintab]').forEach((t) => t.classList.toggle('active', t === ft));
      renderFinanceTab();
      return;
    }
    const sn = e.target.closest('[data-setting]');
    if (sn) {
      state.setTab = sn.dataset.setting;
      document.querySelectorAll('[data-setting]').forEach((t) => t.classList.toggle('active', t === sn));
      renderSettingsBody();
    }
  });
}

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

async function onSearch() {
  const q = document.getElementById('globalSearch').value.trim();
  const box = document.getElementById('searchResults');
  if (!q) { box.classList.remove('open'); return; }
  try {
    const r = await api('/search?q=' + encodeURIComponent(q));
    if (!document.getElementById('globalSearch').value.trim()) return;
    if (!r.results.length) {
      box.innerHTML = '<div class="sr-item"><span class="text-muted">No results found</span></div>';
    } else {
      box.innerHTML = r.results.map((x) => `
        <div class="sr-item" data-srid="${x.id}" data-srtype="${x.type}">
          <span class="sr-tag">${x.type}</span>
          <div style="flex:1"><div style="font-size:13px;font-weight:500">${esc(x.title)}</div>
          <div class="text-muted text-sm">${esc(x.subtitle || '')}</div></div>
          <span style="color:var(--steel)">→</span>
        </div>`).join('');
      box.querySelectorAll('.sr-item').forEach((el) => el.addEventListener('click', () => {
        box.classList.remove('open');
        navigateToResult(el.dataset.srtype, el.dataset.srid);
      }));
    }
    box.classList.add('open');
  } catch { box.classList.remove('open'); }
}

function navigateToResult(type, id) {
  document.getElementById('globalSearch').value = '';
  if (type === 'project') { state.currentProjectId = Number(id); showPage('project-detail'); }
  else if (type === 'client') { showPage('clients'); }
  else if (type === 'document') { showPage('documents'); }
  else if (type === 'task') { showPage('tasks'); }
  else if (type === 'material') { showPage('materials'); }
  else if (type === 'invoice') { showPage('finance'); }
}

function toggleAvatarMenu() {
  document.getElementById('avatarMenu').classList.toggle('open');
}

async function refreshHeader() {
  const el = document.getElementById('userAvatar');
  el.textContent = initials(state.user.name);
  document.getElementById('avatarMenu').innerHTML = `
    <div class="am-head"><div style="font-weight:600;font-size:14px">${esc(state.user.name)}</div>
    <div class="text-muted text-sm">${esc(state.user.email)} · ${esc(roleLabel(state.user.role))}</div></div>
    <div class="am-item" data-avatar="password">Change Password</div>
    <div class="am-item" data-avatar="settings">Settings</div>
    <div class="am-item" data-avatar="logout" style="color:var(--danger)">Sign Out</div>`;
  const menu = document.getElementById('avatarMenu');
  menu.querySelector('[data-avatar="logout"]').addEventListener('click', async () => {
    await logout();
    location.reload();
  });
  menu.querySelector('[data-avatar="settings"]').addEventListener('click', () => { menu.classList.remove('open'); showPage('settings'); });
  menu.querySelector('[data-avatar="password"]').addEventListener('click', () => { menu.classList.remove('open'); changePasswordModal(); });

  if (can('ai')) {
    try {
      const r = await api('/ai');
      const enabled = (r.providers || []).filter((p) => p.enabled);
      const dot = document.getElementById('aiStatusDot');
      const txt = document.getElementById('aiStatusText');
      if (enabled.length) {
        dot.style.background = 'var(--success)';
        txt.textContent = `AI Gateway · ${enabled.map((p) => p.name.split(' ')[0]).join(' + ')}`;
      } else {
        dot.style.background = 'var(--text-muted)';
        txt.textContent = 'AI Gateway · No Provider';
      }
    } catch { /* ignore */ }
  }

  if (can('tasks')) {
    try {
      const r = await api('/tasks?status=To%20Do');
      const badge = document.getElementById('navTaskBadge');
      if (r.tasks && r.tasks.length) { badge.textContent = r.tasks.length; badge.style.display = ''; }
      else badge.style.display = 'none';
    } catch { /* ignore */ }
  }
  if (can('projects')) {
    try {
      const r = await api('/projects?status=active');
      const badge = document.getElementById('navProjectBadge');
      if (r.projects && r.projects.length) { badge.textContent = r.projects.length; badge.style.display = ''; }
      else badge.style.display = 'none';
    } catch { /* ignore */ }
  }
  if (state.user && state.user.role === 'client') {
    document.getElementById('cloudTag').textContent = '☁ Client Portal';
  }
}

function initials(name) {
  return String(name || 'SA').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || 'SA';
}

function roleLabel(role) {
  const map = { owner: 'Owner', admin: 'Admin', architect: 'Architect', engineer: 'Engineer', project_manager: 'Project Manager', accountant: 'Accountant', site_supervisor: 'Site Supervisor', designer: 'Designer', team: 'Team Member', client: 'Client' };
  return map[role] || role;
}

async function doLogin() {
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const errBox = document.getElementById('loginError');
  errBox.style.display = 'none';
  if (!email || !password) {
    errBox.textContent = 'Please enter your email and password.';
    errBox.style.display = 'block';
    return;
  }
  const btn = document.getElementById('loginBtn');
  btn.disabled = true;
  btn.textContent = 'Signing in…';
  try {
    const r = await login(email, password);
    setToken(r.token);
    state.user = r.user;
    state.perms = r.user.permissions !== undefined ? r.user.permissions : null;
    await bootApp();
  } catch (e) {
    errBox.textContent = e.message || 'Login failed';
    errBox.style.display = 'block';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Sign In →';
  }
}

async function bootApp() {
  try {
    const me = await api('/auth/me');
    state.user = me.user;
    state.perms = me.user.permissions;
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('app').style.display = 'flex';
    await refreshTeam();
    await loadProjects();
    await loadClients();
    const settings = await api('/settings');
    const company = settings.settings.company || {};
    document.getElementById('dashCompanyLine').textContent =
      `${company.name || 'SAAM ARCHITECT'} · ${(company.address || 'JANAKPURDHAM').toUpperCase()}`;
    wire();
    applyNavPermissions();
    refreshHeader();
    showPage('dashboard');
  } catch (e) {
    if (e.status === 401) {
      setToken(null);
      document.getElementById('loginScreen').style.display = 'flex';
      document.getElementById('app').style.display = 'none';
    }
  }
}

setUnauthorizedHandler(() => {
  setToken(null);
  location.reload();
});

/* ══════════════════════════════════════════════════════
   DASHBOARD
══════════════════════════════════════════════════════ */
Pages.dashboard = async function () {
  const wrap = document.getElementById('content');
  const kpis = document.getElementById('dashKpis');
  kpis.innerHTML = Array(5).fill(0).map(() => `<div class="kpi"><div class="kpi-label">…</div><div class="kpi-value">—</div><div class="kpi-sub">loading…</div></div>`).join('');
  document.getElementById('healthMatrix').innerHTML = loadingRow('Loading projects…');
  document.getElementById('alertList').innerHTML = loadingRow();
  document.getElementById('agentList').innerHTML = loadingRow();
  document.getElementById('activityFeed').innerHTML = loadingRow();
  const [dash, ai] = await Promise.all([
    api('/dashboard'),
    can('ai') ? api('/ai').catch(() => null) : Promise.resolve(null)
  ]);

  const k = dash.kpis;
  kpis.innerHTML = `
    <div class="kpi kpi-accent"><div class="kpi-label">Active Projects</div><div class="kpi-value">${String(k.activeProjects).padStart(2, '0')}</div><div class="kpi-sub">${k.inConstruction} in construction</div></div>
    <div class="kpi kpi-gold"><div class="kpi-label">Invoices Due</div><div class="kpi-value">${fmtMoney(k.invoicesDue.total)}</div><div class="kpi-sub">${k.invoicesDue.count} pending</div></div>
    <div class="kpi kpi-warn"><div class="kpi-label">Overdue Tasks</div><div class="kpi-value">${String(k.overdueTasks).padStart(2, '0')}</div><div class="kpi-sub">${k.criticalTasks} critical</div></div>
    <div class="kpi kpi-danger"><div class="kpi-label">Pending Approvals</div><div class="kpi-value">${String(k.pendingApprovals).padStart(2, '0')}</div><div class="kpi-sub">client + authority</div></div>
    <div class="kpi"><div class="kpi-label">Open RFIs</div><div class="kpi-value">${String(k.openRfis).padStart(2, '0')}</div><div class="kpi-sub">Site queries</div></div>`;

  const hm = document.getElementById('healthMatrix');
  if (dash.health.length) {
    hm.innerHTML = dash.health.slice(0, 5).map((p) => `
      <div style="margin-bottom:12px;cursor:pointer" data-open-project="${p.id}">
        <div class="flex items-center mb-4">
          <span style="font-size:12px;font-weight:500">${esc(p.name)}</span>
          ${badge(p.status)}
          <span class="ml-auto text-sm text-muted">${esc(p.id)}</span>
        </div>
        <div class="flex gap-8">
          ${['Design', 'BOQ', 'Const.', 'Finance', 'Mktg'].map((l, i) => {
            const v = [p.design, p.boq, p.constr, p.finance, p.marketing][i];
            return `<div style="flex:1"><div style="font-size:9px;color:var(--text-muted);text-transform:uppercase;margin-bottom:3px">${l}</div>${healthBar(v)}<div style="font-size:9px;color:var(--text-muted);margin-top:2px">${v}%</div></div>`;
          }).join('')}
        </div>
      </div>`).join('');
    hm.querySelectorAll('[data-open-project]').forEach((el) => el.addEventListener('click', () => {
      state.currentProjectId = Number(el.dataset.openProject);
      showPage('project-detail');
    }));
  } else {
    hm.innerHTML = emptyState('📐', 'No projects yet', 'Create your first project to see the health matrix.', '<button class="btn btn-gold" onclick="window.__goto(\'new-project\')">+ Create Project</button>');
  }

  const alerts = document.getElementById('alertList');
  if (dash.alerts.length) {
    alerts.innerHTML = dash.alerts.slice(0, 7).map((a) => `
      <div class="alert-item alert-${a.severity}"><span>${a.icon}</span><div><div style="font-weight:500;margin-bottom:2px">${esc(a.title)}</div><div class="text-muted text-sm">${esc(a.detail)}</div></div></div>`).join('');
  } else {
    alerts.innerHTML = emptyState('✓', 'No alerts', 'Everything looks good.');
  }
  document.getElementById('alertCount').textContent = `${dash.alerts.length} active`;

  const flow = ['Lead', 'Brief', 'Proposal', 'Contract', 'Site Survey', 'Concept', 'Schematic', 'Client Approval', 'Arch. Design', 'Engineering', 'BIM Coord.', 'Const. Drawings', 'BOQ', 'Authority', 'Contractor', 'Construction', 'RFI/QA', 'As-Built', 'Handover', 'Marketing', 'Archive'];
  const flowBase = document.getElementById('masterFlow');
  if (flowBase) {
    const active = flowBase.closest('.card').dataset._unused || 9;
    const idx = Math.max(1, Math.min(flow.length - 1, active));
    flowBase.innerHTML = '<div style="display:flex;flex-wrap:wrap;gap:4px">' + flow.map((s, i) => {
      const cls = i < idx ? 'wf-step wf-complete' : i === idx ? 'wf-step wf-active' : 'wf-step wf-pending';
      return `<span class="${cls}">${s}</span>`;
    }).join('') + '</div>';
  }

  const feed = document.getElementById('activityFeed');
  if (dash.activity && dash.activity.length) {
    feed.innerHTML = dash.activity.slice(0, 6).map((a) => `
      <div class="flex items-center gap-8 mb-8">
        <div class="avatar" style="width:26px;height:26px;font-size:10px">${esc(initials(a.user_name))}</div>
        <div style="flex:1;font-size:12.5px"><span style="font-weight:500">${esc(a.user_name)}</span> ${esc(humanizeAction(a.action))}</div>
        <div class="text-muted" style="font-size:10px">${timeAgo(a.created_at)}</div>
      </div>`).join('');
  } else {
    feed.innerHTML = emptyState('📜', 'No activity yet');
  }

  const agentList = document.getElementById('agentList');
  if (ai && ai.agents && ai.agents.length) {
    document.getElementById('aiPanelSub').textContent = 'Live agent status';
    agentList.innerHTML = ai.agents.slice(0, 6).map((a) => `
      <div class="ai-agent">
        <div class="ai-dot ${a.status === 'active' ? '' : 'idle'}"></div>
        <div class="ai-agent-name">${esc(a.name)}</div>
        <div class="ai-agent-status">${a.status === 'active' ? 'Active' : 'Idle'}</div>
      </div>`).join('');
  } else {
    document.getElementById('aiPanelSub').textContent = 'No agents configured';
    agentList.innerHTML = '<div style="color:rgba(255,255,255,0.5);font-size:12px;padding:8px 0">Configure AI Gateway to activate agents.</div>';
  }
};

function humanizeAction(a) {
  const map = { login: 'signed in', logout: 'signed out', 'project.create': 'created a project', 'project.update': 'updated a project', 'project.phase_update': 'updated construction progress', 'client.create': 'added a client', 'document.upload': 'uploaded a document', 'invoice.create': 'created an invoice', 'invoice.payment': 'recorded a payment', 'expense.create': 'recorded an expense', 'contractor.payment': 'paid a contractor', 'material.purchase': 'received materials', 'material.issue': 'issued materials', 'task.create': 'created a task', 'task.update': 'updated a task', 'report.generate': 'generated a report', 'settings.update': 'updated settings', 'ai.provider_configured': 'configured an AI provider', 'user.create': 'added a team member' };
  return map[a] || a.replace(/\./g, ' ');
}

/* ══════════════════════════════════════════════════════
   PROJECTS
══════════════════════════════════════════════════════ */
Pages.projects = async function () {
  const f = document.getElementById('projectStatusFilter');
  const status = f.value;
  const search = document.getElementById('projectSearchInput').value.trim();
  let url = '/projects?status=' + encodeURIComponent(status);
  if (search) url += '&search=' + encodeURIComponent(search);
  const body = document.getElementById('projectTableBody');
  body.innerHTML = '<tr><td colspan="10">' + loadingRow('Loading projects…') + '</td></tr>';
  const r = await api(url);
  if (r.projects.length === 0) {
    body.innerHTML = `<tr><td colspan="10">${emptyState('📐', 'No projects found', 'Create a new project or adjust filters.', '<button class="btn btn-gold" id="emptyNewProject">+ Create Project</button>')}</td></tr>`;
    const b = document.getElementById('emptyNewProject');
    if (b) b.onclick = () => showPage('new-project');
    return;
  }
  body.innerHTML = r.projects.map((p) => `
    <tr data-project-row="${p.id}">
      <td style="font-family:monospace;font-size:11px;color:var(--text-muted)">${esc(p.code)}</td>
      <td style="font-weight:500">${esc(p.name)}</td>
      <td>${esc(p.client_name || '—')}</td>
      <td>${badge(p.tier)}</td>
      <td>${badge(p.status)}</td>
      <td><div style="min-width:60px">${healthBar(p.progress.design)}<span style="font-size:10px;color:var(--text-muted)">${p.progress.design}%</span></div></td>
      <td><div style="min-width:60px">${healthBar(p.progress.boq)}<span style="font-size:10px;color:var(--text-muted)">${p.progress.boq}%</span></div></td>
      <td><div style="min-width:60px">${healthBar(p.progress.constr)}<span style="font-size:10px;color:var(--text-muted)">${p.progress.constr}%</span></div></td>
      <td><div style="min-width:60px">${healthBar(p.progress.finance)}<span style="font-size:10px;color:var(--text-muted)">${p.progress.finance}%</span></div></td>
      <td><button class="btn btn-ghost" style="font-size:10px;padding:4px 8px" data-open-project="${p.id}">Open</button></td>
    </tr>`).join('');
  body.querySelectorAll('[data-open-project]').forEach((el) => el.addEventListener('click', (e) => {
    e.stopPropagation();
    state.currentProjectId = Number(el.dataset.openProject);
    showPage('project-detail');
  }));
  body.querySelectorAll('tr[data-project-row]').forEach((el) => el.addEventListener('click', () => {
    state.currentProjectId = Number(el.dataset.projectRow);
    showPage('project-detail');
  }));
};

document.getElementById && null;

/* ══════════════════════════════════════════════════════
   PROJECT DETAIL
══════════════════════════════════════════════════════ */
Pages['project-detail'] = async function () {
  if (!state.currentProjectId) { showPage('projects'); return; }
  const title = document.getElementById('pdTitle');
  title.textContent = 'Loading project…';
  const [pr, docs, tasks, boq, finance] = await Promise.all([
    api('/projects/' + state.currentProjectId),
    api('/documents?project_id=' + state.currentProjectId).catch(() => ({ documents: [] })),
    api('/tasks?project_id=' + state.currentProjectId).catch(() => ({ tasks: [] })),
    api('/boq/' + state.currentProjectId).catch(() => null),
    api('/invoices?project_id=' + state.currentProjectId).catch(() => ({ invoices: [], summary: {} }))
  ]);
  const p = pr.project;
  state.currentProject = p;
  title.textContent = `${p.name}`;
  document.getElementById('pdSub').textContent = `${p.code} · ${p.type || '—'} · ${p.location || '—'}`;
  document.getElementById('pdStatusBadges').innerHTML = `${badge(p.status)} ${badge(p.tier)}`;
  renderProjectDetailBody(p, { docs: docs.documents, tasks: tasks.tasks, boq, finance: finance.invoices, finSummary: finance.summary });
};

function renderProjectDetailBody(p, extra) {
  const body = document.getElementById('pdBody');
  const tab = state.pdTab;
  if (!p) { body.innerHTML = loadingRow(); return; }
  if (tab === 'overview') body.innerHTML = renderPdOverview(p, extra);
  else if (tab === 'boq') body.innerHTML = renderPdBoq(p, extra);
  else if (tab === 'documents') body.innerHTML = renderPdDocuments(p, extra);
  else if (tab === 'tasks') body.innerHTML = renderPdTasks(p, extra);
  else if (tab === 'construction') renderPdConstruction(p, extra, body);
  else if (tab === 'finance') body.innerHTML = renderPdFinance(p, extra);
  else if (tab === 'activity') renderPdActivity(p, extra, body);
}

function renderPdOverview(p, extra) {
  const client = p.client || {};
  const st = p.stats || {};
  const pr = p.progress || {};
  return `
  <div class="grid-2 gap-16">
    <div class="card">
      <div class="section-title mb-12" style="font-size:15px">Project Information</div>
      <div class="stat-inline"><span>Client</span><span>${esc(client.name || '—')}</span></div>
      <div class="stat-inline"><span>Building Type</span><span>${esc(p.type || '—')}</span></div>
      <div class="stat-inline"><span>Style</span><span>${esc(p.style || '—')}</span></div>
      <div class="stat-inline"><span>Location</span><span>${esc(p.location || '—')}</span></div>
      <div class="stat-inline"><span>Area</span><span>${p.area ? p.area + ' m²' : '—'}</span></div>
      <div class="stat-inline"><span>Floors</span><span>${esc(p.floors || '—')}</span></div>
      <div class="stat-inline"><span>Budget</span><span>${p.budget ? fmtMoney(p.budget) : '—'}</span></div>
      <div class="stat-inline"><span>Start Date</span><span>${esc(p.start_date || '—')}</span></div>
      <div class="stat-inline"><span>Est. Completion</span><span>${esc(p.completion_date || '—')}</span></div>
      ${p.notes ? `<div class="mt-12" style="background:var(--surface-1);padding:10px;border-radius:6px;font-size:12.5px">${esc(p.notes)}</div>` : ''}
    </div>
    <div class="card">
      <div class="section-title mb-12" style="font-size:15px">Progress Matrix</div>
      <div class="health-row"><div class="health-label">Design</div><div class="health-bar"><div class="health-fill" style="width:${pr.design}%"></div></div><div class="health-pct">${pr.design}%</div></div>
      <div class="health-row"><div class="health-label">BOQ</div><div class="health-bar"><div class="health-fill" style="width:${pr.boq}%"></div></div><div class="health-pct">${pr.boq}%</div></div>
      <div class="health-row"><div class="health-label">Construction</div><div class="health-bar"><div class="health-fill" style="width:${pr.constr}%"></div></div><div class="health-pct">${pr.constr}%</div></div>
      <div class="health-row"><div class="health-label">Finance</div><div class="health-bar"><div class="health-fill" style="width:${pr.finance}%"></div></div><div class="health-pct">${pr.finance}%</div></div>
      <div class="health-row"><div class="health-label">Marketing</div><div class="health-bar"><div class="health-fill" style="width:${pr.marketing}%"></div></div><div class="health-pct">${pr.marketing}%</div></div>
      <div class="divider"></div>
      <div class="section-title mb-12" style="font-size:15px">Financial Snapshot</div>
      <div class="stat-inline"><span>Billed</span><span>${fmtMoney(st.billed)}</span></div>
      <div class="stat-inline"><span>Paid</span><span>${fmtMoney(st.paid)}</span></div>
      <div class="stat-inline"><span>Outstanding</span><span style="color:${st.outstanding > 0 ? 'var(--danger)' : 'var(--success)'}">${fmtMoney(st.outstanding)}</span></div>
      <div class="stat-inline"><span>Expenses</span><span>${fmtMoney(st.expenses)}</span></div>
      <div class="stat-inline"><span>Documents</span><span>${st.docCount}</span></div>
      <div class="stat-inline"><span>Tasks</span><span>${st.taskCount}</span></div>
    </div>
  </div>
  <div class="card mt-16">
    <div class="flex items-center mb-12">
      <div class="section-title" style="font-size:15px">Comments & Discussion</div>
      <button class="btn btn-ghost btn-sm ml-auto" id="pdCommentBtn">+ Comment</button>
    </div>
    <div class="chat-thread" id="pdChat"></div>
  </div>`;
}

function renderPdBoq(p, extra) {
  const bq = extra.boq;
  if (!bq) return emptyState('≡', 'No BOQ for this project yet', 'Create BOQ items to start estimating.', '<button class="btn btn-gold" data-goto="boq">Open BOQ Module</button>');
  return `
  <div class="grid-2 gap-16">
    <div class="card">
      <div class="section-title mb-12" style="font-size:15px">BOQ Items</div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>#</th><th>Category</th><th>Unit</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
        <tbody>${bq.items.map((x, i) => `<tr><td class="text-muted" style="font-size:11px">${String(i + 1).padStart(2, '0')}</td><td style="font-weight:500">${esc(x.category)}</td><td>${esc(x.unit)}</td><td>${fmtNum(x.qty)}</td><td>${fmtMoney(x.rate)}</td><td style="font-weight:500;color:var(--steel)">${fmtMoney(x.qty * x.rate)}</td></tr>`).join('')}</tbody>
      </table></div>
    </div>
    <div class="card">
      <div class="section-title mb-12" style="font-size:15px">Estimate Summary</div>
      <div class="stat-inline"><span>Subtotal</span><span>${fmtMoney(bq.subtotal)}</span></div>
      <div class="stat-inline"><span>VAT (${bq.vatRate}%)</span><span>${fmtMoney(bq.vat)}</span></div>
      <div class="stat-inline" style="font-weight:600"><span>Grand Total</span><span style="color:var(--steel)">${fmtMoney(bq.grandTotal)}</span></div>
    </div>
  </div>`;
}

function renderPdDocuments(p, extra) {
  const docs = extra.docs || [];
  if (!docs.length) return emptyState('📄', 'No documents yet', 'Upload drawings, models and files for this project.', '<button class="btn btn-gold" data-goto="upload">↑ Upload Document</button>');
  return `<div class="card"><div class="section-title mb-12" style="font-size:15px">Documents (${docs.length})</div><div class="table-wrap"><table class="table"><thead><tr><th>Document</th><th>Type</th><th>Discipline</th><th>Version</th><th>Status</th><th>Action</th></tr></thead><tbody>${docs.map((d) => `
    <tr><td><span style="margin-right:6px">${fileIcon(d.ext)}</span><span style="font-weight:500">${esc(d.name)}</span><div class="text-muted" style="font-size:10px">${esc(d.original_name)}</div></td>
    <td>${badge(d.category)}</td><td>${esc(d.discipline || '—')}</td><td>v${d.version}</td><td>${badge(d.status === 'active' ? 'Active' : 'Archived')}</td>
    <td><div class="flex gap-6">${d.previewable ? `<a class="btn btn-ghost btn-sm" target="_blank" href="/api/documents/${d.id}/preview">View</a>` : ''}<a class="btn btn-ghost btn-sm" href="/api/documents/${d.id}/download">↓</a></div></td></tr>`).join('')}</tbody></table></div></div>`;
}

function renderPdTasks(p, extra) {
  const tasks = extra.tasks || [];
  if (!tasks.length) return emptyState('✓', 'No tasks for this project', 'Assign tasks to keep the team moving.', '<button class="btn btn-gold" id="pdTaskBtn">+ New Task</button>');
  return `<div class="card"><div class="section-title mb-12" style="font-size:15px">Tasks (${tasks.length})</div><div class="table-wrap"><table class="table"><thead><tr><th>Task</th><th>Assignee</th><th>Priority</th><th>Due</th><th>Status</th></tr></thead><tbody>${tasks.map((t) => `<tr><td style="font-weight:500">${esc(t.title)}</td><td>${esc(t.assignee || '—')}</td><td>${badge(t.priority)}</td><td class="text-muted">${esc(t.due_date || '—')}</td><td>${badge(t.status)}</td></tr>`).join('')}</tbody></table></div></div>`;
}

function renderPdConstruction(p, extra, bodyEl) {
  const phases = (p.construction_phases || []).map((ph) => `
    <div class="flex items-center gap-12 mb-8">
      <div style="width:190px;font-size:12.5px;color:var(--text-secondary)">${esc(ph.name)}</div>
      <div style="flex:1"><div class="progress-bar" style="height:8px"><div class="progress-fill ${ph.status === 'complete' ? 'success' : ph.status === 'active' ? '' : ''}" style="width:${ph.pct}%;${ph.pct === 0 ? 'background:var(--border-strong)' : ''}"></div></div></div>
      <div style="width:36px;font-size:11px;color:var(--text-muted);text-align:right">${ph.pct}%</div>
      ${isOwner() ? `<input type="range" min="0" max="100" value="${ph.pct}" style="width:90px" data-phase-id="${ph.id}" data-phase-name="${esc(ph.name)}">` : ''}
    </div>`).join('') || emptyState('▲', 'No construction phases');
  bodyEl.innerHTML = `<div class="card"><div class="section-title mb-12" style="font-size:15px">Construction Phase Tracker</div>${phases}</div>`;
  bodyEl.querySelectorAll('input[data-phase-id]').forEach((el) => el.addEventListener('input', debounce(async () => {
    try {
      await api(`/projects/${p.id}/phases`, { method: 'POST', body: { phase_id: el.dataset.phaseId, name: el.dataset.phaseName, pct: el.value } });
    } catch (e) { toast(e.message, 'error'); }
  }, 400)));
}

function renderPdFinance(p, extra) {
  const invs = extra.finance || [];
  if (!invs.length) return emptyState('₹', 'No invoices for this project', 'Create an invoice to start billing.', '<button class="btn btn-gold" data-goto="finance">Open Finance</button>');
  return `<div class="card"><div class="section-title mb-12" style="font-size:15px">Invoices (${invs.length})</div><div class="table-wrap"><table class="table"><thead><tr><th>Invoice</th><th>Date</th><th>Due</th><th>Amount</th><th>Paid</th><th>Status</th></tr></thead><tbody>${invs.map((i) => `<tr><td style="font-family:monospace;font-size:12px">${esc(i.invoice_no)}</td><td class="text-muted">${esc(i.issue_date)}</td><td class="text-muted">${esc(i.due_date)}</td><td>${fmtMoney(i.total)}</td><td>${fmtMoney(i.paid_amount)}</td><td>${badge(i.status)}</td></tr>`).join('')}</tbody></table></div></div>`;
}

async function renderPdActivity(p, extra, bodyEl) {
  bodyEl.innerHTML = loadingRow('Loading activity…');
  try {
    const [audit, comments] = await Promise.all([
      api('/audit?project_id=' + p.id + '&limit=50'),
      api('/comments?entity_type=project&entity_id=' + p.id).catch(() => ({ comments: [] }))
    ]);
    const acts = audit.logs.map((a) => `
      <div class="flex items-center gap-8 mb-8">
        <div class="avatar" style="width:26px;height:26px;font-size:10px">${esc(initials(a.user_name))}</div>
        <div style="flex:1;font-size:12.5px"><span style="font-weight:500">${esc(a.user_name)}</span> ${esc(humanizeAction(a.action))}</div>
        <div class="text-muted" style="font-size:10px">${timeAgo(a.created_at)}</div>
      </div>`).join('') || emptyState('📜', 'No activity yet');
    const chat = comments.comments.map((c) => `
      <div class="chat-msg"><div class="cm-name">${esc(c.user_name)}<span class="cm-time">${timeAgo(c.created_at)}</span></div><div class="cm-body">${esc(c.content)}</div></div>`).join('') || emptyState('💬', 'No comments yet', 'Start the discussion below.');
    bodyEl.innerHTML = `<div class="grid-2 gap-16"><div class="card"><div class="section-title mb-12" style="font-size:15px">Activity Timeline</div>${acts}</div>
      <div class="card"><div class="section-title mb-12" style="font-size:15px">Comments</div><div class="chat-thread" id="pdChatBody">${chat}</div>
      <div class="form-field mt-12"><textarea class="form-input" id="pdCommentInput" placeholder="Write a comment…"></textarea></div>
      <button class="btn btn-primary" id="pdCommentSend">Post Comment</button></div></div>`;
    const send = document.getElementById('pdCommentSend');
    if (send) send.onclick = async () => {
      const txt = document.getElementById('pdCommentInput').value.trim();
      if (!txt) return;
      try {
        await api('/comments', { method: 'POST', body: { entity_type: 'project', entity_id: String(p.id), content: txt } });
        document.getElementById('pdCommentInput').value = '';
        renderPdActivity(p, extra, bodyEl);
        toast('Comment posted');
      } catch (e) { toast(e.message, 'error'); }
    };
  } catch (e) { bodyEl.innerHTML = emptyState('⚠', 'Could not load activity', e.message); }
}

/* ══════════════════════════════════════════════════════
   CLIENTS
══════════════════════════════════════════════════════ */
Pages.clients = async function () {
  const search = document.getElementById('clientSearch').value.trim();
  const tbody = document.getElementById('clientTable');
  tbody.innerHTML = '<tr><td colspan="7">' + loadingRow('Loading clients…') + '</td></tr>';
  const r = await api('/clients' + (search ? '?search=' + encodeURIComponent(search) : ''));
  if (!r.clients.length) {
    tbody.innerHTML = `<tr><td colspan="7">${emptyState('👥', 'No clients yet', 'Add your first client.', '<button class="btn btn-gold" id="clientEmptyBtn">+ Add Client</button>')}</td></tr>`;
    document.getElementById('clientEmptyBtn').onclick = () => clientModal();
    return;
  }
  tbody.innerHTML = r.clients.map((c) => `
    <tr>
      <td style="font-weight:500">${esc(c.name)}</td>
      <td>${esc(c.company && c.company !== '—' ? c.company : '—')}</td>
      <td>${esc(c.phone || '—')}</td>
      <td class="text-muted">${esc(c.email || '—')}</td>
      <td>${c.projects}</td>
      <td style="${c.outstanding > 0 ? 'color:var(--danger);font-weight:500' : ''}">${fmtMoney(c.outstanding)}</td>
      <td><button class="btn btn-ghost btn-sm" data-edit-client="${c.id}">Edit</button></td>
    </tr>`).join('');
  tbody.querySelectorAll('[data-edit-client]').forEach((el) => el.addEventListener('click', () => clientModal(Number(el.dataset.editClient))));
};

async function clientModal(id) {
  let c = null;
  if (id) {
    c = state.clients.find((x) => x.id === id);
  }
  setModal(id ? 'Edit Client' : 'Add Client', `
    <div class="form-field"><div class="form-label">Client Name *</div><input class="form-input" id="clName" value="${esc(c?.name || '')}"></div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Company</div><input class="form-input" id="clCompany" value="${esc(c?.company || '')}"></div>
      <div class="form-field"><div class="form-label">Contact Person</div><input class="form-input" id="clContact" value="${esc(c?.contact || '')}"></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Phone</div><input class="form-input" id="clPhone" value="${esc(c?.phone || '')}"></div>
      <div class="form-field"><div class="form-label">Email</div><input class="form-input" id="clEmail" type="email" value="${esc(c?.email || '')}"></div>
    </div>
    <div class="form-field"><div class="form-label">Address</div><input class="form-input" id="clAddress" value="${esc(c?.address || '')}"></div>
    <div class="form-field"><div class="form-label">Notes</div><textarea class="form-input" id="clNotes">${esc(c?.notes || '')}</textarea></div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="clSave">${id ? 'Save Changes' : 'Add Client'}</button>`);
  document.getElementById('clSave').onclick = async () => {
    const name = document.getElementById('clName').value.trim();
    if (!name) { toast('Client name is required', 'error'); return; }
    try {
      if (id) await api('/clients/' + id, { method: 'PUT', body: { name, company: document.getElementById('clCompany').value, contact: document.getElementById('clContact').value, phone: document.getElementById('clPhone').value, email: document.getElementById('clEmail').value, address: document.getElementById('clAddress').value, notes: document.getElementById('clNotes').value } });
      else await api('/clients', { method: 'POST', body: { name, company: document.getElementById('clCompany').value, contact: document.getElementById('clContact').value, phone: document.getElementById('clPhone').value, email: document.getElementById('clEmail').value, address: document.getElementById('clAddress').value, notes: document.getElementById('clNotes').value } });
      closeModal();
      toast('Client saved');
      await loadClients();
      Pages.clients();
    } catch (e) { toast(e.message, 'error'); }
  };
}

/* ══════════════════════════════════════════════════════
   TASKS
══════════════════════════════════════════════════════ */
Pages.tasks = async function () {
  const f = document.getElementById('taskStatusFilter').value;
  const proj = document.getElementById('taskProjectFilter').value;
  let url = '/tasks?status=' + encodeURIComponent(f);
  if (proj !== 'all') url += '&project_id=' + proj;
  const tbody = document.getElementById('taskTable');
  tbody.innerHTML = '<tr><td colspan="8">' + loadingRow('Loading tasks…') + '</td></tr>';
  const r = await api(url);
  if (!r.tasks.length) {
    tbody.innerHTML = `<tr><td colspan="8">${emptyState('✓', 'No tasks found', 'Create a task to get started.', '<button class="btn btn-gold" id="taskEmptyBtn">+ New Task</button>')}</td></tr>`;
    document.getElementById('taskEmptyBtn').onclick = () => taskModal();
    return;
  }
  tbody.innerHTML = r.tasks.map((t) => `
    <tr>
      <td style="font-weight:500">${esc(t.title)}</td>
      <td style="font-size:11px;font-family:monospace;color:var(--text-muted)">${esc(t.project_code || '—')}</td>
      <td>${esc(t.discipline || '—')}</td>
      <td>${esc(t.assignee || '—')}</td>
      <td>${badge(t.priority)}</td>
      <td style="font-size:12px;color:var(--text-muted)">${esc(t.due_date || '—')}</td>
      <td>${badge(t.status)}</td>
      <td><select class="form-select" style="min-width:110px;padding:4px 6px" data-task-status="${t.id}">
        ${['To Do', 'In Progress', 'Review', 'Complete'].map((s) => `<option ${t.status === s ? 'selected' : ''}>${s}</option>`).join('')}
      </select></td>
    </tr>`).join('');
  tbody.querySelectorAll('[data-task-status]').forEach((el) => el.addEventListener('change', async () => {
    const id = el.dataset.taskStatus;
    const task = r.tasks.find((t) => String(t.id) === String(id));
    try {
      await api('/tasks/' + id, { method: 'PUT', body: { title: task.title, status: el.value } });
      toast(`Task moved to ${el.value}`);
      Pages.tasks();
    } catch (e) { toast(e.message, 'error'); }
  }));
};

async function taskModal() {
  await loadProjects();
  await refreshTeam();
  setModal('New Task', `
    <div class="form-field"><div class="form-label">Task Title *</div><input class="form-input" id="tkTitle"></div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Project</div><select class="form-select" id="tkProject">${state.projects.map((p) => `<option value="${p.id}">${esc(p.code)} — ${esc(p.name)}</option>`).join('')}</select></div>
      <div class="form-field"><div class="form-label">Discipline</div><input class="form-input" id="tkDisc" placeholder="Architectural / Structural…"></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Assignee</div><select class="form-select" id="tkAssignee">${(state.team || []).map((u) => `<option>${esc(u.name)}</option>`).join('')}</select></div>
      <div class="form-field"><div class="form-label">Priority</div><select class="form-select" id="tkPriority"><option>Critical</option><option>High</option><option selected>Medium</option><option>Low</option></select></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Due Date</div><input class="form-input" id="tkDue" type="date"></div>
      <div class="form-field"><div class="form-label">Status</div><select class="form-select" id="tkStatus"><option>To Do</option><option>In Progress</option><option>Review</option><option>Complete</option></select></div>
    </div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="tkSave">Create Task</button>`);
  document.getElementById('tkSave').onclick = async () => {
    const title = document.getElementById('tkTitle').value.trim();
    if (!title) { toast('Task title is required', 'error'); return; }
    try {
      await api('/tasks', { method: 'POST', body: { title, project_id: document.getElementById('tkProject').value, discipline: document.getElementById('tkDisc').value, assignee: document.getElementById('tkAssignee').value, priority: document.getElementById('tkPriority').value, due_date: document.getElementById('tkDue').value, status: document.getElementById('tkStatus').value } });
      closeModal();
      toast('Task created');
      Pages.tasks();
      refreshHeader();
    } catch (e) { toast(e.message, 'error'); }
  };
}

/* ══════════════════════════════════════════════════════
   UPLOAD & ANALYSE
══════════════════════════════════════════════════════ */
Pages.upload = async function () {
  await loadProjects();
  fillProjectOptions(document.getElementById('uploadProject'), null, true);
  const caps = ['Site Orientation Analysis', 'Solar Path Simulation', 'Wind & Ventilation Study', 'Topography & Drainage', 'Planning Constraints'];
  const caps2 = ['Floor Plan Proportion Check', 'Furniture Circulation', 'Material Combination Review', 'Lighting Design Analysis', 'BOQ Auto-Generation'];
  document.getElementById('aiCapabilities').innerHTML = caps.map((c) => `<div class="flex items-center gap-6 mb-6"><span style="color:var(--steel);font-size:12px">◎</span><span style="font-size:12px">${c}</span></div>`).join('');
  document.getElementById('aiCapabilities2').innerHTML = caps2.map((c) => `<div class="flex items-center gap-6 mb-6"><span style="color:var(--gold-dark);font-size:12px">◎</span><span style="font-size:12px">${c}</span></div>`).join('');
};

window.__uploadFile = async function (file) {
  if (!file) return;
  const ext = file.name.split('.').pop().toUpperCase();
  const queue = document.getElementById('uploadQueue');
  const panel = document.getElementById('analysisTitle');
  const status = document.getElementById('analysisStatus');
  const body = document.getElementById('analysisBody');

  queue.innerHTML = `
    <div class="flex items-center gap-10" style="background:var(--surface-1);border-radius:6px;padding:10px">
      <span style="font-size:20px">${fileIcon(ext)}</span>
      <div style="flex:1"><div style="font-size:13px;font-weight:500">${esc(file.name)}</div><div style="font-size:11px;color:var(--text-muted)">${ext} · ${fmtSize(file.size)}</div></div>
      <span class="badge badge-blue">Uploading…</span>
    </div>`;
  if (panel) panel.textContent = `AI Analysis — ${file.name}`;
  if (status) { status.textContent = 'UPLOADING…'; status.style.color = '#FAC775'; }
  if (body) body.innerHTML = loadingRow('Uploading to storage…');

  try {
    const fd = new FormData();
    fd.append('file', file);
    const projectId = document.getElementById('uploadProject').value;
    if (projectId) fd.append('project_id', projectId);
    fd.append('category', fileCatFor(ext));
    fd.append('name', file.name.replace(/\.[^.]+$/, ''));
    const r = await api('/documents', { method: 'POST', body: fd });
    state.uploads.unshift(r.document);

    if (status) { status.textContent = 'ANALYSING…'; status.style.color = '#FAC775'; }
    const analysis = await api('/analysis/' + r.document.id, { method: 'POST' });
    if (status) { status.textContent = 'COMPLETE'; status.style.color = 'var(--success)'; }
    if (body) {
      body.innerHTML = analysis.analysis.map((a) => `
        <div class="analysis-row">
          <span style="color:var(--text-muted)">${esc(a.label)}</span>
          <span>${esc(a.value)}</span>
        </div>`).join('') + `
        <div class="analysis-reco">
          <div class="reco-label">Storage & Next Steps</div>
          <div class="reco-text">Stored as <b>v${r.document.version}</b> in the document library${projectId ? ' and linked to ' + esc(state.projects.find((p) => String(p.id) === String(projectId))?.code || '') : ''}. ${ext === 'DWG' || ext === 'DXF' ? 'Open in AutoCAD for full geometry parsing — quantities can be taken from the drawing.' : ext === 'SKP' || ext === 'SKB' ? 'Open in SketchUp — Geometry Guard baseline can be set.' : 'Available for preview and download.'}</div>
        </div>
        <div style="display:flex;gap:8px;margin-top:4px">
          <a class="btn btn-ghost" style="flex:1" href="/api/documents/${r.document.id}/download">Download</a>
          <a class="btn btn-gold" style="flex:1" target="_blank" href="/api/documents/${r.document.id}/preview">Preview</a>
        </div>`;
    }
    queue.innerHTML = `
      <div class="flex items-center gap-10" style="background:var(--surface-1);border-radius:6px;padding:10px">
        <span style="font-size:20px">${fileIcon(ext)}</span>
        <div style="flex:1"><div style="font-size:13px;font-weight:500">${esc(file.name)}</div><div style="font-size:11px;color:var(--text-muted)">Stored in library · v${r.document.version}</div></div>
        <span class="badge badge-green">Complete</span>
      </div>`;
    toast('File uploaded & analysed');
    refreshHeader();
  } catch (e) {
    if (status) { status.textContent = 'ERROR'; status.style.color = 'var(--danger)'; }
    if (body) body.innerHTML = `<div class="alert-item alert-danger"><span>⚠</span><div><div style="font-weight:500">Upload failed</div><div class="text-muted text-sm">${esc(e.message)}</div></div></div>`;
    toast(e.message, 'error');
  }
};

function fileCatFor(ext) {
  if (['DWG', 'DXF'].includes(ext)) return 'drawing';
  if (['SKP', 'SKB', 'IFC', 'RVT', 'OBJ', 'FBX', 'GLB'].includes(ext)) return 'model';
  if (['JPG', 'PNG', 'GIF'].includes(ext)) return 'photo';
  if (['DOC', 'DOCX', 'PDF'].includes(ext)) return 'contract';
  if (['MP4', 'MOV'].includes(ext)) return 'output';
  return 'other';
}

/* ══════════════════════════════════════════════════════
   NEW PROJECT
══════════════════════════════════════════════════════ */
Pages['new-project'] = async function () {
  const steps = ['Project Info', 'Client', 'Location', 'Building Type', 'Area / Floors', 'Tier', 'Team', 'Contract', 'AI Config', 'Create'];
  document.getElementById('wizardSteps').innerHTML = steps.map((s, i) => `
    <div class="flex items-center gap-4">
      <div style="display:flex;align-items:center;gap:6px">
        <div style="width:22px;height:22px;border-radius:50%;background:${i === 0 ? 'var(--steel)' : i < 3 ? 'var(--success)' : 'var(--surface-1)'};border:1px solid ${i === 0 ? 'var(--steel)' : i < 3 ? 'var(--success)' : 'var(--border)'};color:${i < 3 ? '#fff' : 'var(--text-muted)'};display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:600;flex-shrink:0">${i < 3 && i !== 0 ? '✓' : i + 1}</div>
        <span style="font-size:11px;font-family:'Barlow Condensed',sans-serif;text-transform:uppercase;letter-spacing:0.3px;color:${i === 0 ? 'var(--steel)' : i < 3 ? 'var(--text-secondary)' : 'var(--text-muted)'};white-space:nowrap">${s}</span>
      </div>
      ${i < 9 ? '<span style="color:var(--border-strong);margin:0 4px;font-size:14px">→</span>' : ''}
    </div>`).join('');
  document.getElementById('moduleGrid').innerHTML = MODULE_LIST.map((m, i) => `
    <div class="module-card ${i < 6 ? 'active' : ''}"><div class="module-num">${String(i + 1).padStart(2, '0')}</div><div class="module-name">${m}</div></div>`).join('');

  await loadClients();
  await refreshTeam();
  fillClientOptions(document.getElementById('npClient'));
  const teamSel = document.getElementById('npTeam');
  teamSel.innerHTML = (state.team || []).map((u) => `<option value="${u.id}">${esc(u.name)} (${u.role})</option>`).join('');
  document.getElementById('npTier').addEventListener('change', () => {
    document.getElementById('npTierName').textContent = document.getElementById('npTier').value;
  });
  document.getElementById('npCreateBtn').onclick = createProject;
};

async function createProject() {
  const name = document.getElementById('npName').value.trim();
  const clientId = document.getElementById('npClient').value;
  if (!name) { toast('Project name is required', 'error'); document.getElementById('npName').focus(); return; }
  if (!clientId) { toast('Please select a client', 'error'); return; }
  const team = Array.from(document.getElementById('npTeam').selectedOptions).map((o) => Number(o.value));
  const btn = document.getElementById('npCreateBtn');
  btn.disabled = true;
  btn.textContent = 'Creating workspace…';
  try {
    const r = await api('/projects', { method: 'POST', body: {
      name, client_id: clientId, type: document.getElementById('npType').value,
      location: document.getElementById('npLocation').value, style: document.getElementById('npStyle').value,
      area: document.getElementById('npArea').value, floors: document.getElementById('npFloors').value,
      budget: document.getElementById('npBudget').value, tier: document.getElementById('npTier').value,
      start_date: document.getElementById('npStart').value, completion_date: document.getElementById('npEnd').value,
      team_ids: team, notes: document.getElementById('npNotes').value, autoPhases: true
    }});
    toast(`Project ${r.project.code} created — workspace generated`);
    await loadProjects();
    state.currentProjectId = r.project.id;
    showPage('project-detail');
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Create Project & Generate Workspace →';
  }
}

/* ══════════════════════════════════════════════════════
   DESIGN STUDIO
══════════════════════════════════════════════════════ */
Pages.design = async function () {
  await loadProjects();
  fillProjectOptions(document.getElementById('designProject'), state.currentProjectId, true);
  const projId = document.getElementById('designProject').value;
  const wfSteps = ['Client Brief', 'Site Analysis', 'Concept', 'Vastu Review', 'Code Review', 'Schematic', 'Client Approval', 'Design Development', 'Engineering', 'BIM Coordination', 'Construction Docs', 'BOQ'];
  const dw = document.getElementById('designWorkflow');
  const modules = document.getElementById('designModules');
  if (projId === 'all') {
    dw.innerHTML = emptyState('◈', 'Select a project to view design workflow');
    modules.innerHTML = emptyState('◈', 'Select a project to view modules');
    return;
  }
  dw.innerHTML = loadingRow();
  modules.innerHTML = loadingRow();
  const r = await api('/projects/' + projId).catch(() => null);
  if (!r) { dw.innerHTML = emptyState('◈', 'No project selected'); return; }
  const p = r.project;
  const stageMap = { Lead: 0, Proposal: 1, Approved: 2, Planning: 3, Design: 4, Engineering: 5, Documentation: 6, BOQ: 7, Construction: 8, Monitoring: 9, Completion: 10, Handover: 11, Archived: 11 };
  const done = Math.min(wfSteps.length, (stageMap[p.status] || 0) + 2);
  dw.innerHTML = wfSteps.map((s, i) => `
    <div class="flex items-center gap-8 mb-8">
      <div style="width:16px;height:16px;border-radius:50%;background:${i < done ? 'var(--success)' : 'var(--surface-1)'};border:1.5px solid ${i < done ? 'var(--success)' : 'var(--border-strong)'};display:flex;align-items:center;justify-content:center;font-size:9px;color:#fff;flex-shrink:0">${i < done ? '✓' : ''}</div>
      <div style="font-size:12.5px;${i < done ? '' : 'color:var(--text-muted)'}">${s}</div>
    </div>`).join('');
  modules.innerHTML = MODULE_LIST.slice(0, 10).map((m, i) => `
    <div class="flex items-center gap-8 mb-8" style="padding:8px 10px;background:var(--surface-1);border-radius:6px">
      <span style="font-size:10px;color:var(--text-muted);font-family:monospace">${String(i + 1).padStart(2, '0')}</span>
      <span style="font-size:12.5px;font-family:'Barlow Condensed',sans-serif;text-transform:uppercase;letter-spacing:0.5px;font-weight:500">${m}</span>
      ${badge(i < done ? 'In Progress' : 'To Do')}
    </div>`).join('');
};

/* ══════════════════════════════════════════════════════
   BIM / CAD
══════════════════════════════════════════════════════ */
Pages.bim = async function () {
  await loadProjects();
  fillProjectOptions(document.getElementById('bimProject'), state.currentProjectId, true);
  const projId = document.getElementById('bimProject').value;
  const el = document.getElementById('bimDocs');
  el.innerHTML = loadingRow();
  const r = await api('/documents?category=model' + (projId !== 'all' ? '&project_id=' + projId : ''));
  if (!r.documents.length) {
    el.innerHTML = emptyState('⬡', 'No model files yet', 'Upload DWG / SKP / IFC / RVT models via Upload & Analyse.', '<button class="btn btn-gold" data-goto="upload">↑ Upload Model</button>');
    return;
  }
  el.innerHTML = `<div class="table-wrap"><table class="table"><thead><tr><th>Model / Drawing</th><th>Project</th><th>Type</th><th>Version</th><th>Size</th><th>Action</th></tr></thead><tbody>${r.documents.map((d) => `
    <tr><td><span style="margin-right:6px">${fileIcon(d.ext)}</span><span style="font-weight:500">${esc(d.name)}</span></td>
    <td class="text-muted" style="font-family:monospace;font-size:11px">${esc(d.project?.code || '—')}</td>
    <td>${esc(d.ext)}</td><td>v${d.version}</td><td>${fmtSize(d.size)}</td>
    <td><div class="flex gap-6"><a class="btn btn-ghost btn-sm" href="/api/documents/${d.id}/download">↓</a>${d.previewable ? `<a class="btn btn-ghost btn-sm" target="_blank" href="/api/documents/${d.id}/preview">View</a>` : ''}</div></td></tr>`).join('')}</tbody></table></div>`;
};

/* ══════════════════════════════════════════════════════
   INTERIOR
══════════════════════════════════════════════════════ */
Pages.interior = async function () {
  document.getElementById('interiorFinishes').innerHTML = [
    ['Flooring', 'Marble / Vitrified / Wooden', 'In Progress'],
    ['Wall Finish', 'Texture paint / Veneer', 'To Do'],
    ['Ceiling', 'Gypsum false ceiling', 'To Do'],
    ['Joinery', 'Teak / Meranti', 'To Do']
  ].map((r) => `<div class="flex items-center gap-8 mb-8" style="padding:8px;background:var(--surface-1);border-radius:6px"><div style="flex:1"><div style="font-size:12.5px;font-weight:500">${r[0]}</div><div class="text-muted text-sm">${r[1]}</div></div>${badge(r[2])}</div>`).join('');
  document.getElementById('interiorFurniture').innerHTML = [
    ['Living Room', 'Sofa, center table, TV unit'],
    ['Bedrooms', 'Beds, wardrobes, dressing'],
    ['Kitchen', 'Modular kitchen + island'],
    ['Study', 'Workstations & shelving']
  ].map((r) => `<div class="flex items-center gap-8 mb-8" style="padding:8px;background:var(--surface-1);border-radius:6px"><span style="font-size:16px">🪑</span><div><div style="font-size:12.5px;font-weight:500">${r[0]}</div><div class="text-muted text-sm">${r[1]}</div></div></div>`).join('');
  document.getElementById('interiorLighting').innerHTML = [
    ['Ambient', 'Recessed + cove lighting', 'Approved'],
    ['Accent', 'Track & picture lights', 'To Do'],
    ['Task', 'Under-cabinet + reading', 'To Do'],
    ['Decor', 'Pendants & wall sconces', 'To Do']
  ].map((r) => `<div class="flex items-center gap-8 mb-8" style="padding:8px;background:var(--surface-1);border-radius:6px"><div style="flex:1"><div style="font-size:12.5px;font-weight:500">${r[0]}</div><div class="text-muted text-sm">${r[1]}</div></div>${badge(r[2])}</div>`).join('');
  const r = await api('/outputs').catch(() => ({ outputs: [] }));
  const outs = (r.outputs || []).filter((o) => ['render', 'image', 'video'].includes(o.output_type));
  document.getElementById('interiorOutputs').innerHTML = outs.length
    ? outs.map((o) => `<div class="file-row"><span class="file-icon">${o.output_type === 'video' ? '🎬' : '🖼'}</span><div style="flex:1"><div style="font-weight:500">${esc(o.name)}</div><div class="file-meta">${o.project_code || ''} · v${o.version} · ${o.source}</div></div>${badge(o.status)}</div>`).join('')
    : emptyState('⌂', 'No interior outputs yet', 'Create outputs from Media Studio / Output Center.');
};

/* ══════════════════════════════════════════════════════
   BOQ
══════════════════════════════════════════════════════ */
Pages.boq = async function () {
  await loadProjects();
  fillProjectOptions(document.getElementById('boqProject'), state.currentProjectId, true);
  const projId = document.getElementById('boqProject').value;
  if (projId === 'all') {
    document.getElementById('boqTable').innerHTML = `<tr><td colspan="7">${emptyState('≡', 'Select a project to view its BOQ')}</td></tr>`;
    document.getElementById('boqTotal').textContent = 'NPR 0';
    document.getElementById('costBreakdown').innerHTML = emptyState('≡', 'Select a project');
    return;
  }
  const tbody = document.getElementById('boqTable');
  tbody.innerHTML = '<tr><td colspan="7">' + loadingRow('Loading BOQ…') + '</td></tr>';
  const r = await api('/boq/' + projId);
  if (!r.items.length) {
    tbody.innerHTML = `<tr><td colspan="7">${emptyState('≡', 'No BOQ items yet', 'Add the first quantity item.', '<button class="btn btn-gold" id="boqEmptyBtn">+ Add Item</button>')}</td></tr>`;
    document.getElementById('boqEmptyBtn').onclick = () => boqItemModal(projId);
    renderBoqSummary(r);
    return;
  }
  tbody.innerHTML = r.items.map((row, i) => `
    <tr>
      <td style="color:var(--text-muted);font-size:11px">${String(i + 1).padStart(2, '0')}</td>
      <td style="font-weight:500">${esc(row.category)}</td>
      <td style="color:var(--text-muted)">${esc(row.unit)}</td>
      <td>${fmtNum(row.qty)}</td>
      <td>${fmtMoney(row.rate)}</td>
      <td style="font-weight:500;color:var(--steel)">${fmtMoney(row.qty * row.rate)}</td>
      <td><div class="flex gap-6">
        <button class="btn btn-ghost btn-sm" data-edit-boq="${row.id}">Edit</button>
        <button class="btn btn-ghost btn-sm" data-del-boq="${row.id}" style="color:var(--danger)">×</button>
      </div></td>
    </tr>`).join('');
  tbody.querySelectorAll('[data-edit-boq]').forEach((el) => el.addEventListener('click', () => {
    const row = r.items.find((x) => String(x.id) === el.dataset.editBoq);
    boqItemModal(projId, row);
  }));
  tbody.querySelectorAll('[data-del-boq]').forEach((el) => el.addEventListener('click', async () => {
    const ok = await confirmDialog('Delete BOQ item', 'Remove this item from the estimate?');
    if (!ok) return;
    try {
      await api(`/boq/${projId}/items/${el.dataset.delBoq}`, { method: 'DELETE' });
      toast('BOQ item removed');
      Pages.boq();
    } catch (e) { toast(e.message, 'error'); }
  }));
  renderBoqSummary(r);
};

function renderBoqSummary(r) {
  document.getElementById('boqTotal').textContent = fmtMoney(r.grandTotal);
  document.getElementById('boqProgress').style.width = Math.min(100, Math.round((r.grandTotal / (state.currentProject?.budget || r.grandTotal)) * 100)) + '%';
  const cats = [{ n: 'Civil & Structural', p: 48, c: 'var(--steel)' }, { n: 'Finishing Works', p: 22, c: 'var(--gold)' }, { n: 'M&E Services', p: 22, c: 'var(--steel-light)' }, { n: 'Interior', p: 8, c: 'var(--gold-light)' }];
  document.getElementById('costBreakdown').innerHTML = cats.map((c) => `
    <div class="health-row"><div class="health-label">${c.n}</div><div class="health-bar"><div style="height:100%;width:${c.p}%;background:${c.c};border-radius:3px"></div></div><div class="health-pct">${c.p}%</div></div>`).join('');
  document.getElementById('boqBreakdownLabels').innerHTML = `<span>Subtotal: ${fmtMoney(r.subtotal)}</span><span class="ml-auto">VAT (${r.vatRate}%): ${fmtMoney(r.vat)}</span>`;
}

async function boqItemModal(projId, row) {
  setModal(row ? 'Edit BOQ Item' : 'Add BOQ Item', `
    <div class="form-field"><div class="form-label">Category *</div><input class="form-input" id="bqCat" value="${esc(row?.category || '')}"></div>
    <div class="form-row-3">
      <div class="form-field"><div class="form-label">Unit</div><input class="form-input" id="bqUnit" value="${esc(row?.unit || 'LS')}"></div>
      <div class="form-field"><div class="form-label">Qty *</div><input class="form-input" id="bqQty" type="number" min="1" value="${row?.qty ?? 1}"></div>
      <div class="form-field"><div class="form-label">Rate (NPR) *</div><input class="form-input" id="bqRate" type="number" min="0" value="${row?.rate ?? 0}"></div>
    </div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="bqSave">${row ? 'Save Item' : 'Add Item'}</button>`);
  document.getElementById('bqSave').onclick = async () => {
    const category = document.getElementById('bqCat').value.trim();
    const qty = Number(document.getElementById('bqQty').value);
    const rate = Number(document.getElementById('bqRate').value);
    if (!category) { toast('Category is required', 'error'); return; }
    if (!(qty >= 0) || !(rate >= 0)) { toast('Enter valid quantity and rate', 'error'); return; }
    try {
      const body = { category, unit: document.getElementById('bqUnit').value || 'LS', qty, rate };
      if (row) await api(`/boq/${projId}/items/${row.id}`, { method: 'PUT', body });
      else await api(`/boq/${projId}/items`, { method: 'POST', body });
      closeModal();
      toast('BOQ saved');
      Pages.boq();
    } catch (e) { toast(e.message, 'error'); }
  };
}

/* ══════════════════════════════════════════════════════
   MATERIALS
══════════════════════════════════════════════════════ */
Pages.materials = async function () {
  const search = document.getElementById('matSearch').value.trim();
  const cat = document.getElementById('matCategoryFilter').value;
  const lowOnly = document.getElementById('matLowOnly').checked;
  let url = '/materials';
  const qs = [];
  if (search) qs.push('search=' + encodeURIComponent(search));
  if (cat !== 'all') qs.push('category=' + encodeURIComponent(cat));
  if (lowOnly) qs.push('low=1');
  if (qs.length) url += '?' + qs.join('&');
  const tbody = document.getElementById('materialTable');
  tbody.innerHTML = '<tr><td colspan="8">' + loadingRow('Loading materials…') + '</td></tr>';
  const r = await api(url);
  document.getElementById('stockValue').textContent = fmtMoney(r.totalStock);
  document.getElementById('lowStockCount').textContent = r.lowCount;
  document.getElementById('materialCount').textContent = r.materials.length;
  document.getElementById('recentPurchaseCount').textContent = r.recent.length;

  const cats = [...new Set(r.materials.map((m) => m.category))];
  const catSel = document.getElementById('matCategoryFilter');
  if (catSel.options.length <= 1) {
    catSel.innerHTML = '<option value="all">All Categories</option>' + cats.map((c) => `<option>${esc(c)}</option>`).join('');
  }

  if (!r.materials.length) {
    tbody.innerHTML = `<tr><td colspan="8">${emptyState('▣', 'No materials found', 'Add materials to build your inventory.', '<button class="btn btn-gold" id="matEmptyBtn">+ Add Material</button>')}</td></tr>`;
    document.getElementById('matEmptyBtn').onclick = () => materialModal();
    renderMaterialSide(r);
    return;
  }
  tbody.innerHTML = r.materials.map((m) => `
    <tr>
      <td style="font-weight:500">${esc(m.name)}</td>
      <td>${esc(m.category)}</td>
      <td>${fmtNum(m.stock_qty)} ${esc(m.unit)}</td>
      <td>${fmtMoney(m.unit_cost)}</td>
      <td style="font-weight:500">${fmtMoney(m.stock_qty * m.unit_cost)}</td>
      <td>${fmtNum(m.min_stock)} ${esc(m.unit)}</td>
      <td>${m.lowStock ? '<span class="badge badge-red">Low</span>' : '<span class="badge badge-green">OK</span>'}</td>
      <td><div class="flex gap-6">
        <button class="btn btn-ghost btn-sm" data-buy-mat="${m.id}">Receive</button>
        <button class="btn btn-ghost btn-sm" data-issue-mat="${m.id}">Issue</button>
        <button class="btn btn-ghost btn-sm" data-edit-mat="${m.id}">Edit</button>
      </div></td>
    </tr>`).join('');
  tbody.querySelectorAll('[data-buy-mat]').forEach((el) => el.addEventListener('click', () => materialPurchaseModal(Number(el.dataset.buyMat))));
  tbody.querySelectorAll('[data-issue-mat]').forEach((el) => el.addEventListener('click', () => materialIssueModal(Number(el.dataset.issueMat))));
  tbody.querySelectorAll('[data-edit-mat]').forEach((el) => el.addEventListener('click', () => materialModal(Number(el.dataset.editMat))));
  renderMaterialSide(r);
};

function renderMaterialSide(r) {
  const recent = document.getElementById('recentPurchases');
  recent.innerHTML = r.recent.length
    ? r.recent.map((p) => `<div class="file-row"><span class="file-icon">📦</span><div style="flex:1"><div style="font-weight:500">${esc(p.material_name)}</div><div class="file-meta">${esc(p.supplier_name || '—')} · ${fmtNum(p.qty)} × ${fmtMoney(p.unit_cost)}</div></div><span class="text-muted text-sm">${esc(p.date || '—')}</span></div>`).join('')
    : emptyState('📦', 'No recent purchases');
  const usage = document.getElementById('projectUsage');
  usage.innerHTML = r.projectUsage.length
    ? r.projectUsage.map((u) => `<div class="file-row"><span class="file-icon">🏗</span><div style="flex:1"><div style="font-weight:500">${esc(u.name)}</div><div class="file-meta">${esc(u.code)}</div></div><span style="font-weight:500">${fmtMoney(u.value)}</span></div>`).join('')
    : emptyState('🏗', 'No material usage yet');
}

async function materialModal(id) {
  let m = null;
  if (id) m = state.materialCache?.find((x) => x.id === id);
  const suppliers = await api('/materials');
  const suppOpts = suppliers.suppliers.map((s) => `<option value="${s.id}" ${m?.supplier_id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  setModal(id ? 'Edit Material' : 'Add Material', `
    <div class="form-row">
      <div class="form-field"><div class="form-label">Material Name *</div><input class="form-input" id="mtName" value="${esc(m?.name || '')}"></div>
      <div class="form-field"><div class="form-label">Category</div><input class="form-input" id="mtCat" value="${esc(m?.category || '')}"></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Unit</div><input class="form-input" id="mtUnit" value="${esc(m?.unit || 'bags')}"></div>
      <div class="form-field"><div class="form-label">Unit Cost (NPR)</div><input class="form-input" id="mtCost" type="number" min="0" value="${m?.unit_cost ?? 0}"></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Opening Stock</div><input class="form-input" id="mtStock" type="number" min="0" value="${m?.stock_qty ?? 0}"></div>
      <div class="form-field"><div class="form-label">Min Stock Level</div><input class="form-input" id="mtMin" type="number" min="0" value="${m?.min_stock ?? 0}"></div>
    </div>
    <div class="form-field"><div class="form-label">Supplier</div><select class="form-select" id="mtSupplier"><option value="">—</option>${suppOpts}</select></div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="mtSave">${id ? 'Save' : 'Add Material'}</button>`);
  document.getElementById('mtSave').onclick = async () => {
    const name = document.getElementById('mtName').value.trim();
    const unit = document.getElementById('mtUnit').value.trim();
    if (!name || !unit) { toast('Name and unit are required', 'error'); return; }
    try {
      const body = { name, category: document.getElementById('mtCat').value, unit, unit_cost: Number(document.getElementById('mtCost').value) || 0, stock_qty: Number(document.getElementById('mtStock').value) || 0, min_stock: Number(document.getElementById('mtMin').value) || 0, supplier_id: document.getElementById('mtSupplier').value };
      if (id) await api('/materials/' + id, { method: 'PUT', body });
      else await api('/materials', { method: 'POST', body });
      closeModal();
      toast('Material saved');
      Pages.materials();
    } catch (e) { toast(e.message, 'error'); }
  };
}

async function materialPurchaseModal(id) {
  const m = await api('/materials');
  const mat = m.materials.find((x) => x.id === id);
  setModal(`Receive Stock — ${mat.name}`, `
    <div class="form-row">
      <div class="form-field"><div class="form-label">Quantity *</div><input class="form-input" id="buyQty" type="number" min="1"></div>
      <div class="form-field"><div class="form-label">Unit Cost (NPR)</div><input class="form-input" id="buyCost" type="number" min="0" value="${mat.unit_cost}"></div>
    </div>
    <div class="form-field"><div class="form-label">Link to Project</div><select class="form-select" id="buyProject">${state.projects.map((p) => `<option value="${p.id}">${esc(p.code)} — ${esc(p.name)}</option>`).join('')}</select></div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="buySave">Receive Stock</button>`);
  document.getElementById('buySave').onclick = async () => {
    const qty = Number(document.getElementById('buyQty').value);
    if (!(qty > 0)) { toast('Enter a valid quantity', 'error'); return; }
    try {
      await api('/materials/' + id + '/purchase', { method: 'POST', body: { qty, unit_cost: Number(document.getElementById('buyCost').value) || mat.unit_cost, project_id: document.getElementById('buyProject').value } });
      closeModal();
      toast('Stock received (GRN recorded)');
      Pages.materials();
    } catch (e) { toast(e.message, 'error'); }
  };
}

async function materialIssueModal(id) {
  await loadProjects();
  setModal('Issue Material', `
    <div class="form-field"><div class="form-label">Project *</div><select class="form-select" id="issueProject">${state.projects.map((p) => `<option value="${p.id}">${esc(p.code)} — ${esc(p.name)}</option>`).join('')}</select></div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Quantity *</div><input class="form-input" id="issueQty" type="number" min="1"></div>
      <div class="form-field"><div class="form-label">Purpose</div><input class="form-input" id="issuePurpose" placeholder="e.g. Column casting"></div>
    </div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="issueSave">Issue to Site</button>`);
  document.getElementById('issueSave').onclick = async () => {
    const qty = Number(document.getElementById('issueQty').value);
    if (!(qty > 0)) { toast('Enter a valid quantity', 'error'); return; }
    try {
      await api('/materials/' + id + '/issue', { method: 'POST', body: { qty, project_id: document.getElementById('issueProject').value, purpose: document.getElementById('issuePurpose').value } });
      closeModal();
      toast('Material issued');
      Pages.materials();
    } catch (e) { toast(e.message, 'error'); }
  };
}

/* ══════════════════════════════════════════════════════
   CONSTRUCTION
══════════════════════════════════════════════════════ */
Pages.construction = async function () {
  await loadProjects();
  fillProjectOptions(document.getElementById('constrProject'), state.currentProjectId, true);
  const projId = document.getElementById('constrProject').value;
  const phasesEl = document.getElementById('constructionPhases');
  const rfiEl = document.getElementById('rfiList');
  if (projId === 'all') {
    phasesEl.innerHTML = emptyState('▲', 'Select a project to view its construction progress');
    rfiEl.innerHTML = loadingRow();
    const rfis = await api('/construction/rfi');
    renderRfiList(rfis.rfi);
    document.getElementById('constrPct').textContent = '—';
    document.getElementById('constrRfi').textContent = rfis.rfi.filter((r) => r.status === 'Open').length;
    document.getElementById('constrVariations').textContent = '—';
    document.getElementById('constrHold').textContent = '—';
    return;
  }
  phasesEl.innerHTML = loadingRow();
  const [pr, rfis] = await Promise.all([
    api('/projects/' + projId),
    api('/construction/rfi?project_id=' + projId)
  ]);
  const p = pr.project;
  const phases = p.construction_phases || [];
  const avg = phases.length ? Math.round(phases.reduce((s, x) => s + x.pct, 0) / phases.length) : 0;
  document.getElementById('constrPct').textContent = avg + '%';
  document.getElementById('constrRfi').textContent = rfis.rfi.filter((r) => r.status === 'Open').length;
  document.getElementById('constrVariations').textContent = '—';
  document.getElementById('constrHold').textContent = '—';
  phasesEl.innerHTML = phases.length
    ? phases.map((ph) => `
      <div class="flex items-center gap-12 mb-8">
        <div style="width:180px;font-size:12.5px;color:var(--text-secondary)">${esc(ph.name)}</div>
        <div style="flex:1"><div class="progress-bar" style="height:8px"><div class="progress-fill ${ph.status === 'complete' ? 'success' : ph.status === 'active' ? '' : ''}" style="width:${ph.pct}%;${ph.pct === 0 ? 'background:var(--border-strong)' : ''}"></div></div></div>
        <div style="width:36px;font-size:11px;color:var(--text-muted);text-align:right">${ph.pct}%</div>
        ${isOwner() ? `<input type="range" min="0" max="100" value="${ph.pct}" style="width:90px" data-phase-id="${ph.id}" data-phase-name="${esc(ph.name)}">` : badge(ph.status === 'complete' ? 'Paid' : ph.status === 'active' ? 'In Progress' : 'To Do')}
      </div>`).join('')
    : emptyState('▲', 'No construction phases', 'Select a project in Construction status.');
  phasesEl.querySelectorAll('input[data-phase-id]').forEach((el) => el.addEventListener('input', debounce(async () => {
    try {
      await api(`/projects/${projId}/phases`, { method: 'POST', body: { phase_id: el.dataset.phaseId, name: el.dataset.phaseName, pct: el.value } });
    } catch (e) { toast(e.message, 'error'); }
  }, 400)));
  renderRfiList(rfis.rfi);
};

function renderRfiList(list) {
  const el = document.getElementById('rfiList');
  if (!list.length) {
    el.innerHTML = emptyState('⚡', 'No RFIs yet', 'Open a site query.', '<button class="btn btn-ghost" id="rfiEmptyBtn">+ New RFI</button>');
    document.getElementById('rfiEmptyBtn').onclick = () => rfiModal();
    return;
  }
  el.innerHTML = list.map((r) => `
    <div class="file-row">
      <span class="file-icon">⚡</span>
      <div style="flex:1"><div style="font-weight:500">${esc(r.number)} — ${esc(r.subject)}</div><div class="file-meta">${esc(r.project_code || '')} · ${esc(r.assigned_to || 'Unassigned')} · due ${esc(r.due_date || '—')}</div></div>
      ${badge(r.status)}
      <select class="form-select" style="min-width:90px;padding:3px 6px" data-rfi-status="${r.id}"><option ${r.status === 'Open' ? 'selected' : ''}>Open</option><option ${r.status === 'Closed' ? 'selected' : ''}>Closed</option></select>
    </div>`).join('');
  el.querySelectorAll('[data-rfi-status]').forEach((s) => s.addEventListener('change', async () => {
    try { await api('/construction/rfi/' + s.dataset.rfiStatus, { method: 'PUT', body: { status: s.value } }); toast('RFI updated'); Pages.construction(); } catch (e) { toast(e.message, 'error'); }
  }));
}

async function rfiModal() {
  await loadProjects();
  const sel = document.getElementById('constrProject').value;
  setModal('New RFI', `
    <div class="form-field"><div class="form-label">Project</div><select class="form-select" id="rfiProject">${state.projects.map((p) => `<option value="${p.id}" ${String(p.id) === sel ? 'selected' : ''}>${esc(p.code)} — ${esc(p.name)}</option>`).join('')}</select></div>
    <div class="form-field"><div class="form-label">Subject *</div><input class="form-input" id="rfiSubject"></div>
    <div class="form-field"><div class="form-label">Description</div><textarea class="form-input" id="rfiDesc"></textarea></div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Priority</div><select class="form-select" id="rfiPriority"><option>Critical</option><option>High</option><option selected>Medium</option><option>Low</option></select></div>
      <div class="form-field"><div class="form-label">Due Date</div><input class="form-input" id="rfiDue" type="date"></div>
    </div>
    <div class="form-field"><div class="form-label">Assigned To</div><input class="form-input" id="rfiAssign"></div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="rfiSave">Open RFI</button>`);
  document.getElementById('rfiSave').onclick = async () => {
    const subject = document.getElementById('rfiSubject').value.trim();
    if (!subject) { toast('Subject is required', 'error'); return; }
    try {
      await api('/construction/rfi', { method: 'POST', body: { project_id: document.getElementById('rfiProject').value, subject, description: document.getElementById('rfiDesc').value, priority: document.getElementById('rfiPriority').value, due_date: document.getElementById('rfiDue').value, assigned_to: document.getElementById('rfiAssign').value } });
      closeModal();
      toast('RFI opened');
      Pages.construction();
    } catch (e) { toast(e.message, 'error'); }
  };
}

/* ══════════════════════════════════════════════════════
   FINANCE
══════════════════════════════════════════════════════ */
Pages.finance = async function () {
  const wrap = document.getElementById('financeKpis');
  const [fin, payments, expenses, cashflow] = await Promise.all([
    api('/invoices'),
    api('/payments'),
    api('/expenses'),
    api('/payments/summary')
  ]);
  const s = fin.summary;
  const pSum = payments.summary;
  wrap.innerHTML = `
    <div class="kpi kpi-accent"><div class="kpi-label">Total Receivable</div><div class="kpi-value">${fmtMoney(s.receivable)}</div><div class="kpi-sub">${s.count} invoices</div></div>
    <div class="kpi kpi-danger"><div class="kpi-label">Overdue</div><div class="kpi-value">${fmtMoney(s.overdue)}</div><div class="kpi-sub">past due</div></div>
    <div class="kpi kpi-warn"><div class="kpi-label">Paid Out (30d)</div><div class="kpi-value">${fmtMoney(pSum.paid)}</div><div class="kpi-sub">contractors</div></div>
    <div class="kpi kpi-gold"><div class="kpi-label">Net Position</div><div class="kpi-value">${fmtMoney(pSum.net)}</div><div class="kpi-sub">received − paid</div></div>`;
  renderFinanceTab();
};

function renderFinanceTab() {
  const body = document.getElementById('financeTabBody');
  const tab = state.finTab;
  if (tab === 'invoices') renderInvoices(body);
  else if (tab === 'payments') renderPayments(body);
  else if (tab === 'expenses') renderExpenses(body);
  else if (tab === 'cashflow') renderCashflow(body);
}

async function renderInvoices(body) {
  body.innerHTML = loadingRow('Loading invoices…');
  const r = await api('/invoices');
  if (!r.invoices.length) {
    body.innerHTML = `<div class="card">${emptyState('₹', 'No invoices yet', 'Create an invoice to bill clients.', '<button class="btn btn-gold" id="invEmptyBtn">+ New Invoice</button>')}</div>`;
    document.getElementById('invEmptyBtn').onclick = () => invoiceModal();
    return;
  }
  body.innerHTML = `<div class="card"><div class="table-wrap"><table class="table">
    <thead><tr><th>Invoice #</th><th>Project</th><th>Client</th><th>Date</th><th>Due</th><th>Amount</th><th>Paid</th><th>Status</th><th>Action</th></tr></thead>
    <tbody>${r.invoices.map((i) => `
      <tr>
        <td style="font-family:monospace;font-size:12px">${esc(i.invoice_no)}</td>
        <td style="font-size:11px;color:var(--text-muted)">${esc(i.project?.code || '—')}</td>
        <td>${esc(i.client?.name || '—')}</td>
        <td style="font-size:12px;color:var(--text-muted)">${esc(i.issue_date)}</td>
        <td style="font-size:12px;color:var(--text-muted)">${esc(i.due_date)}</td>
        <td style="font-weight:500">${fmtMoney(i.total)}</td>
        <td>${fmtMoney(i.paid_amount)}</td>
        <td>${badge(i.status)}</td>
        <td><div class="flex gap-6">
          <button class="btn btn-ghost btn-sm" data-view-inv="${i.id}">View</button>
          <a class="btn btn-ghost btn-sm" target="_blank" href="/api/invoices/${i.id}/print">PDF</a>
        </div></td>
      </tr>`).join('')}</tbody></table></div></div>`;
  body.querySelectorAll('[data-view-inv]').forEach((el) => el.addEventListener('click', () => invoiceViewModal(Number(el.dataset.viewInv))));
}

async function renderPayments(body) {
  body.innerHTML = loadingRow('Loading payments…');
  const r = await api('/payments');
  if (!r.payments.length) {
    body.innerHTML = `<div class="card">${emptyState('₹', 'No payments recorded yet', 'Record client receipts or contractor payments.', '<button class="btn btn-gold" id="payEmptyBtn">+ Record Payment</button>')}</div>`;
    document.getElementById('payEmptyBtn').onclick = () => paymentModal();
    return;
  }
  body.innerHTML = `<div class="card"><div class="table-wrap"><table class="table">
    <thead><tr><th>Date</th><th>Type</th><th>Invoice / Contractor</th><th>Project</th><th>Method</th><th>Amount</th><th>By</th></tr></thead>
    <tbody>${r.payments.map((p) => `
      <tr>
        <td class="text-muted">${esc(p.date)}</td>
        <td>${p.direction === 'received' ? '<span class="badge badge-green">Received</span>' : '<span class="badge badge-red">Paid</span>'}</td>
        <td>${esc(p.invoice_no || p.contractor_name || '—')}</td>
        <td class="text-muted" style="font-family:monospace;font-size:11px">${esc(p.project_code || '—')}</td>
        <td>${esc(p.method || '—')}</td>
        <td style="font-weight:500">${fmtMoney(p.amount)}</td>
        <td class="text-muted text-sm">${esc(p.created_by_name || '—')}</td>
      </tr>`).join('')}</tbody></table></div></div>`;
}

async function renderExpenses(body) {
  body.innerHTML = loadingRow('Loading expenses…');
  const r = await api('/expenses');
  if (!r.expenses.length) {
    body.innerHTML = `<div class="card">${emptyState('🧾', 'No expenses recorded', 'Record project or office expenses.', '<button class="btn btn-gold" id="expEmptyBtn">+ Add Expense</button>')}</div>`;
    document.getElementById('expEmptyBtn').onclick = () => expenseModal();
    return;
  }
  const total = r.expenses.reduce((s, x) => s + (Number(x.amount) || 0), 0);
  body.innerHTML = `
    <div class="grid-2 gap-16">
      <div class="card"><div class="section-title mb-12" style="font-size:14px">Expense Breakdown (${fmtMoney(total)})</div>
        <div class="health-row"><div class="health-label" style="width:120px">Total</div><div class="health-bar"><div style="height:100%;width:100%;background:var(--steel);border-radius:3px"></div></div><div class="health-pct">100%</div></div>
        ${r.byCategory.map((c) => `<div class="health-row"><div class="health-label" style="width:120px">${esc(c.category)}</div><div class="health-bar"><div style="height:100%;width:${total ? Math.round((c.amount / total) * 100) : 0}%;background:var(--gold);border-radius:3px"></div></div><div class="health-pct" style="width:110px">${fmtMoney(c.amount)}</div></div>`).join('')}
      </div>
      <div class="card"><div class="section-title mb-12" style="font-size:14px">Expense Register</div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Category</th><th>Project</th><th>Description</th><th>Amount</th></tr></thead>
        <tbody>${r.expenses.map((e) => `<tr><td class="text-muted">${esc(e.date)}</td><td>${esc(e.category)}</td><td class="text-muted" style="font-family:monospace;font-size:11px">${esc(e.project_code || '—')}</td><td>${esc(e.description || '—')}</td><td style="font-weight:500">${fmtMoney(e.amount)}</td></tr>`).join('')}</tbody></table></div>
      </div>
    </div>`;
}

async function renderCashflow(body) {
  body.innerHTML = loadingRow('Loading cash flow…');
  const r = await api('/payments/summary');
  const months = r.cashflow || [];
  if (!months.length) {
    body.innerHTML = `<div class="card">${emptyState('📊', 'No cash flow data yet', 'Record payments to see monthly cash flow.')}</div>`;
    return;
  }
  const max = Math.max(1, ...months.map((m) => Math.max(m.received, m.paid)));
  body.innerHTML = `<div class="card">
    <div class="section-title mb-12" style="font-size:14px">Monthly Cash Flow</div>
    ${months.map((m) => `
      <div class="mb-12">
        <div class="flex items-center mb-4"><span style="font-family:monospace;font-size:11px;color:var(--text-muted);width:60px">${m.month}</span>
        <span class="text-sm" style="color:var(--success);width:90px">+${fmtMoney(m.received, false)}</span>
        <span class="text-sm" style="color:var(--danger);width:90px">−${fmtMoney(m.paid, false)}</span>
        <span class="ml-auto text-sm" style="font-weight:500">${m.net >= 0 ? '+' : ''}${fmtMoney(m.net, false)}</span></div>
        <div class="flex" style="height:14px;border-radius:3px;overflow:hidden;gap:1px">
          <div style="width:${(m.received / max) * 100}%;background:var(--success)"></div>
          <div style="width:${(m.paid / max) * 100}%;background:var(--danger)"></div>
        </div>
      </div>`).join('')}
  </div>`;
}

async function invoiceModal() {
  await loadClients();
  await loadProjects();
  setModal('New Invoice', `
    <div class="form-row">
      <div class="form-field"><div class="form-label">Client *</div><select class="form-select" id="ivClient">${state.clients.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
      <div class="form-field"><div class="form-label">Project</div><select class="form-select" id="ivProject"><option value="">—</option>${state.projects.map((p) => `<option value="${p.id}">${esc(p.code)} — ${esc(p.name)}</option>`).join('')}</select></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Issue Date</div><input class="form-input" id="ivDate" type="date" value="${new Date().toISOString().slice(0, 10)}"></div>
      <div class="form-field"><div class="form-label">Due Date</div><input class="form-input" id="ivDue" type="date"></div>
    </div>
    <div class="form-field"><div class="form-label">Status</div><select class="form-select" id="ivStatus"><option>Draft</option><option selected>Sent</option></select></div>
    <div class="section-title mb-8" style="font-size:13px">Line Items</div>
    <div id="ivItems">
      <div class="form-row-3">
        <div class="form-field"><div class="form-label">Description</div><input class="form-input iv-desc" placeholder="Design fees…"></div>
        <div class="form-field"><div class="form-label">Qty</div><input class="form-input iv-qty" type="number" min="1" value="1"></div>
        <div class="form-field"><div class="form-label">Rate (NPR)</div><input class="form-input iv-rate" type="number" min="0" value="0"></div>
      </div>
    </div>
    <button class="btn btn-ghost btn-sm" id="ivAddItem">+ Add Line Item</button>
    <div class="mt-12" style="font-size:12px;color:var(--text-muted)">VAT at 13% is applied automatically.</div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="ivSave">Create Invoice</button>`);
  document.getElementById('ivAddItem').onclick = () => {
    const wrap = document.getElementById('ivItems');
    wrap.insertAdjacentHTML('beforeend', `
      <div class="form-row-3">
        <div class="form-field"><div class="form-label">Description</div><input class="form-input iv-desc" placeholder="Design fees…"></div>
        <div class="form-field"><div class="form-label">Qty</div><input class="form-input iv-qty" type="number" min="1" value="1"></div>
        <div class="form-field"><div class="form-label">Rate (NPR)</div><input class="form-input iv-rate" type="number" min="0" value="0"></div>
      </div>`);
  };
  document.getElementById('ivSave').onclick = async () => {
    const clientId = document.getElementById('ivClient').value;
    if (!clientId) { toast('Client is required', 'error'); return; }
    const items = Array.from(document.querySelectorAll('#ivItems .form-row-3')).map((row) => ({
      description: row.querySelector('.iv-desc').value.trim(),
      qty: Number(row.querySelector('.iv-qty').value) || 1,
      rate: Number(row.querySelector('.iv-rate').value) || 0
    })).filter((x) => x.description && x.rate > 0);
    if (!items.length) { toast('Add at least one line item with a rate', 'error'); return; }
    try {
      await api('/invoices', { method: 'POST', body: { client_id: clientId, project_id: document.getElementById('ivProject').value, issue_date: document.getElementById('ivDate').value, due_date: document.getElementById('ivDue').value, status: document.getElementById('ivStatus').value, items } });
      closeModal();
      toast('Invoice created');
      Pages.finance();
    } catch (e) { toast(e.message, 'error'); }
  };
}

async function invoiceViewModal(id) {
  const r = await api('/invoices/' + id);
  const i = r.invoice;
  setModal(`Invoice ${i.invoice_no}`, `
    <div class="grid-2 gap-8">
      <div class="stat-inline"><span>Client</span><span>${esc(i.client?.name || '—')}</span></div>
      <div class="stat-inline"><span>Project</span><span>${esc(i.project?.code || '—')}</span></div>
      <div class="stat-inline"><span>Issued</span><span>${esc(i.issue_date)}</span></div>
      <div class="stat-inline"><span>Due</span><span>${esc(i.due_date)}</span></div>
      <div class="stat-inline"><span>Status</span><span>${badge(i.status)}</span></div>
      <div class="stat-inline"><span>Outstanding</span><span style="color:var(--danger)">${fmtMoney(i.outstanding)}</span></div>
    </div>
    <div class="divider"></div>
    <div class="section-title mb-8" style="font-size:13px">Line Items</div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
    <tbody>${i.items.map((x) => `<tr><td>${esc(x.description)}</td><td>${x.qty}</td><td>${fmtMoney(x.rate)}</td><td>${fmtMoney(x.amount)}</td></tr>`).join('')}</tbody></table></div>
    <div class="divider"></div>
    <div class="stat-inline"><span>Subtotal</span><span>${fmtMoney(i.subtotal)}</span></div>
    <div class="stat-inline"><span>VAT (13%)</span><span>${fmtMoney(i.vat)}</span></div>
    <div class="stat-inline" style="font-weight:600"><span>Total</span><span style="color:var(--steel)">${fmtMoney(i.total)}</span></div>
    <div class="divider"></div>
    <div class="section-title mb-8" style="font-size:13px">Payment History</div>
    ${i.payments.length ? i.payments.map((p) => `<div class="file-row"><span class="file-icon">✓</span><div style="flex:1"><span style="font-weight:500">${esc(p.date)}</span> · ${esc(p.method)}</div><span style="font-weight:500;color:var(--success)">+${fmtMoney(p.amount)}</span></div>`).join('') : emptyState('₹', 'No payments received yet')}
  `, `
    <a class="btn btn-ghost" target="_blank" href="/api/invoices/${i.id}/print">PDF</a>
    ${i.outstanding > 0 ? `<button class="btn btn-gold" id="ivPayBtn">Record Payment</button>` : ''}
    <button class="btn btn-ghost" onclick="closeModal()">Close</button>`);
  const pay = document.getElementById('ivPayBtn');
  if (pay) pay.onclick = () => paymentModal(i);
}

async function paymentModal(invoice) {
  await loadProjects();
  const clients = await api('/invoices');
  const openInvoices = clients.invoices.filter((x) => x.outstanding > 0);
  setModal('Record Payment', `
    <div class="form-field"><div class="form-label">Type</div><select class="form-select" id="payType"><option value="client" ${invoice ? 'selected' : ''}>Client Receipt</option><option value="contractor">Contractor Payment</option></select></div>
    <div class="form-field" id="payInvWrap"><div class="form-label">Invoice</div><select class="form-select" id="payInvoice">${openInvoices.map((x) => `<option value="${x.id}" ${invoice?.id === x.id ? 'selected' : ''}>${esc(x.invoice_no)} — ${esc(x.client?.name || '')} (${fmtMoney(x.outstanding)} open)</option>`).join('')}</select></div>
    <div class="form-field" id="payConWrap" style="display:none"><div class="form-label">Contractor</div><select class="form-select" id="payContractor"></select></div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Amount (NPR) *</div><input class="form-input" id="payAmount" type="number" min="0"></div>
      <div class="form-field"><div class="form-label">Date</div><input class="form-input" id="payDate" type="date" value="${new Date().toISOString().slice(0, 10)}"></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Method</div><select class="form-select" id="payMethod"><option>Bank</option><option>Cheque</option><option>Cash</option><option>eSewa</option><option>Khalth</option></select></div>
      <div class="form-field"><div class="form-label">Reference</div><input class="form-input" id="payRef"></div>
    </div>
    <div class="form-field"><div class="form-label">Note</div><input class="form-input" id="payNote"></div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="paySave">Record Payment</button>`);
  const typeSel = document.getElementById('payType');
  typeSel.onchange = async () => {
    const t = typeSel.value;
    document.getElementById('payInvWrap').style.display = t === 'client' ? '' : 'none';
    document.getElementById('payConWrap').style.display = t === 'contractor' ? '' : 'none';
    if (t === 'contractor') {
      const con = await api('/contractors');
      document.getElementById('payContractor').innerHTML = con.contractors.map((c) => `<option value="${c.id}">${esc(c.name)} — ${esc(c.work_package)} (${fmtMoney(c.remaining)} left)</option>`).join('');
    }
  };
  if (invoice) await typeSel.onchange();
  else {
    const con = await api('/contractors');
    document.getElementById('payContractor').innerHTML = con.contractors.map((c) => `<option value="${c.id}">${esc(c.name)} — ${esc(c.work_package)}</option>`).join('');
  }
  document.getElementById('paySave').onclick = async () => {
    const amount = Number(document.getElementById('payAmount').value);
    if (!(amount > 0)) { toast('Enter a valid amount', 'error'); return; }
    const type = typeSel.value;
    const date = document.getElementById('payDate').value;
    const method = document.getElementById('payMethod').value;
    const ref = document.getElementById('payRef').value;
    const note = document.getElementById('payNote').value;
    try {
      if (type === 'client') {
        const invId = document.getElementById('payInvoice').value;
        if (!invId) { toast('Select an invoice', 'error'); return; }
        await api('/invoices/' + invId + '/payment', { method: 'POST', body: { amount, date, method, reference: ref, note } });
      } else {
        const conId = document.getElementById('payContractor').value;
        if (!conId) { toast('Select a contractor', 'error'); return; }
        await api('/contractors/' + conId + '/payment', { method: 'POST', body: { amount, date, method, reference: ref, note } });
      }
      closeModal();
      toast('Payment recorded');
      Pages.finance();
    } catch (e) { toast(e.message, 'error'); }
  };
}

async function expenseModal() {
  await loadProjects();
  setModal('Add Expense', `
    <div class="form-row">
      <div class="form-field"><div class="form-label">Project</div><select class="form-select" id="exProject">${state.projects.map((p) => `<option value="${p.id}">${esc(p.code)} — ${esc(p.name)}</option>`).join('')}</select></div>
      <div class="form-field"><div class="form-label">Category</div><select class="form-select" id="exCat"><option>Material</option><option>Labour</option><option>Transport</option><option>Site Expenses</option><option>Office</option><option>Subcontractor</option><option>Miscellaneous</option></select></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Amount (NPR) *</div><input class="form-input" id="exAmount" type="number" min="0"></div>
      <div class="form-field"><div class="form-label">Date</div><input class="form-input" id="exDate" type="date" value="${new Date().toISOString().slice(0, 10)}"></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Payment Method</div><select class="form-select" id="exMethod"><option>Cash</option><option>Bank</option><option>Cheque</option><option>Credit</option></select></div>
      <div class="form-field"><div class="form-label">Description</div><input class="form-input" id="exDesc"></div>
    </div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="exSave">Record Expense</button>`);
  document.getElementById('exSave').onclick = async () => {
    const amount = Number(document.getElementById('exAmount').value);
    if (!(amount > 0)) { toast('Enter a valid amount', 'error'); return; }
    try {
      await api('/expenses', { method: 'POST', body: { project_id: document.getElementById('exProject').value, category: document.getElementById('exCat').value, amount, date: document.getElementById('exDate').value, payment_method: document.getElementById('exMethod').value, description: document.getElementById('exDesc').value } });
      closeModal();
      toast('Expense recorded');
      Pages.finance();
    } catch (e) { toast(e.message, 'error'); }
  };
}

/* ══════════════════════════════════════════════════════
   CONTRACTS / CONTRACTORS
══════════════════════════════════════════════════════ */
Pages.contracts = async function () {
  await loadProjects();
  fillProjectOptions(document.getElementById('contractorProjectFilter'), null, true);
  const projId = document.getElementById('contractorProjectFilter').value;
  const tbody = document.getElementById('contractorTable');
  tbody.innerHTML = '<tr><td colspan="10">' + loadingRow('Loading contractors…') + '</td></tr>';
  const r = await api('/contractors' + (projId !== 'all' ? '?project_id=' + projId : ''));
  if (!r.contractors.length) {
    tbody.innerHTML = `<tr><td colspan="10">${emptyState('§', 'No contractors yet', 'Register contractors and work packages.', '<button class="btn btn-gold" id="conEmptyBtn">+ Add Contractor</button>')}</td></tr>`;
    document.getElementById('conEmptyBtn').onclick = () => contractorModal();
    return;
  }
  tbody.innerHTML = r.contractors.map((c) => `
    <tr>
      <td style="font-weight:500">${esc(c.name)}</td>
      <td>${esc(c.company || '—')}</td>
      <td class="text-muted" style="font-family:monospace;font-size:11px">${esc(c.project_code || '—')}</td>
      <td>${esc(c.work_package)}</td>
      <td style="font-weight:500">${fmtMoney(c.contract_amount)}</td>
      <td>${fmtMoney(c.paid)}</td>
      <td style="color:${c.remaining > 0 ? 'var(--danger)' : 'var(--success)'};font-weight:500">${fmtMoney(c.remaining)}</td>
      <td><div style="min-width:70px">${healthBar(c.progress)}<span style="font-size:10px;color:var(--text-muted)">${c.progress}%</span></div></td>
      <td>${badge(c.status)}</td>
      <td><div class="flex gap-6">
        <button class="btn btn-ghost btn-sm" data-pay-con="${c.id}">Pay</button>
        <button class="btn btn-ghost btn-sm" data-edit-con="${c.id}">Edit</button>
      </div></td>
    </tr>`).join('');
  tbody.querySelectorAll('[data-pay-con]').forEach((el) => el.addEventListener('click', () => contractorPayModal(Number(el.dataset.payCon))));
  tbody.querySelectorAll('[data-edit-con]').forEach((el) => el.addEventListener('click', () => contractorModal(Number(el.dataset.editCon))));
};

async function contractorModal(id) {
  await loadProjects();
  let c = null;
  if (id) {
    const r = await api('/contractors');
    c = r.contractors.find((x) => x.id === id);
  }
  setModal(id ? 'Edit Contractor' : 'Add Contractor', `
    <div class="form-row">
      <div class="form-field"><div class="form-label">Contractor Name *</div><input class="form-input" id="coName" value="${esc(c?.name || '')}"></div>
      <div class="form-field"><div class="form-label">Company</div><input class="form-input" id="coCompany" value="${esc(c?.company || '')}"></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Project</div><select class="form-select" id="coProject">${state.projects.map((p) => `<option value="${p.id}" ${c?.project_id === p.id ? 'selected' : ''}>${esc(p.code)} — ${esc(p.name)}</option>`).join('')}</select></div>
      <div class="form-field"><div class="form-label">Contact</div><input class="form-input" id="coContact" value="${esc(c?.contact || '')}"></div>
    </div>
    <div class="form-field"><div class="form-label">Work Package *</div><input class="form-input" id="coPackage" value="${esc(c?.work_package || '')}" placeholder="e.g. Foundation & Substructure"></div>
    <div class="form-row-3">
      <div class="form-field"><div class="form-label">Contract Amount (NPR) *</div><input class="form-input" id="coAmount" type="number" min="0" value="${c?.contract_amount ?? 0}"></div>
      <div class="form-field"><div class="form-label">Retention</div><input class="form-input" id="coRetention" type="number" min="0" value="${c?.retention ?? 0}"></div>
      <div class="form-field"><div class="form-label">Deductions</div><input class="form-input" id="coDeductions" type="number" min="0" value="${c?.deductions ?? 0}"></div>
    </div>
    <div class="form-field"><div class="form-label">Status</div><select class="form-select" id="coStatus"><option ${c?.status === 'Active' ? 'selected' : ''}>Active</option><option ${c?.status === 'Completed' ? 'selected' : ''}>Completed</option><option ${c?.status === 'On Hold' ? 'selected' : ''}>On Hold</option></select></div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="coSave">${id ? 'Save Changes' : 'Add Contractor'}</button>`);
  document.getElementById('coSave').onclick = async () => {
    const name = document.getElementById('coName').value.trim();
    const pkg = document.getElementById('coPackage').value.trim();
    if (!name || !pkg) { toast('Name and work package are required', 'error'); return; }
    try {
      const body = { name, company: document.getElementById('coCompany').value, project_id: document.getElementById('coProject').value, contact: document.getElementById('coContact').value, work_package: pkg, contract_amount: Number(document.getElementById('coAmount').value) || 0, retention: Number(document.getElementById('coRetention').value) || 0, deductions: Number(document.getElementById('coDeductions').value) || 0, status: document.getElementById('coStatus').value };
      if (id) await api('/contractors/' + id, { method: 'PUT', body });
      else await api('/contractors', { method: 'POST', body });
      closeModal();
      toast('Contractor saved');
      Pages.contracts();
    } catch (e) { toast(e.message, 'error'); }
  };
}

async function contractorPayModal(id) {
  const r = await api('/contractors');
  const c = r.contractors.find((x) => x.id === id);
  setModal(`Payment — ${c.name}`, `
    <div class="stat-inline"><span>Contract</span><span>${fmtMoney(c.contract_amount)}</span></div>
    <div class="stat-inline"><span>Paid to date</span><span>${fmtMoney(c.paid)}</span></div>
    <div class="stat-inline"><span>Remaining</span><span style="color:var(--danger)">${fmtMoney(c.remaining)}</span></div>
    <div class="divider"></div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Amount (NPR) *</div><input class="form-input" id="cpAmount" type="number" min="0" max="${c.remaining}"></div>
      <div class="form-field"><div class="form-label">Date</div><input class="form-input" id="cpDate" type="date" value="${new Date().toISOString().slice(0, 10)}"></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Method</div><select class="form-select" id="cpMethod"><option>Bank</option><option>Cheque</option><option>Cash</option></select></div>
      <div class="form-field"><div class="form-label">Reference</div><input class="form-input" id="cpRef"></div>
    </div>
    <div class="form-field"><div class="form-label">Note</div><input class="form-input" id="cpNote"></div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="cpSave">Record Payment</button>`);
  document.getElementById('cpSave').onclick = async () => {
    const amount = Number(document.getElementById('cpAmount').value);
    if (!(amount > 0)) { toast('Enter a valid amount', 'error'); return; }
    if (amount > c.remaining) { toast(`Payment exceeds remaining (${fmtMoney(c.remaining)})`, 'error'); return; }
    try {
      await api('/contractors/' + id + '/payment', { method: 'POST', body: { amount, date: document.getElementById('cpDate').value, method: document.getElementById('cpMethod').value, reference: document.getElementById('cpRef').value, note: document.getElementById('cpNote').value } });
      closeModal();
      toast('Payment recorded');
      Pages.contracts();
    } catch (e) { toast(e.message, 'error'); }
  };
}

/* ══════════════════════════════════════════════════════
   DOCUMENTS
══════════════════════════════════════════════════════ */
Pages.documents = async function () {
  await loadProjects();
  fillProjectOptions(document.getElementById('docProjectFilter'), null, true);
  const projId = document.getElementById('docProjectFilter').value;
  const cat = document.getElementById('docCategoryFilter').value;
  const search = document.getElementById('docSearch').value.trim();
  const qs = [];
  if (projId !== 'all') qs.push('project_id=' + projId);
  if (cat !== 'all') qs.push('category=' + encodeURIComponent(cat));
  if (search) qs.push('search=' + encodeURIComponent(search));
  const tbody = document.getElementById('documentTable');
  tbody.innerHTML = '<tr><td colspan="9">' + loadingRow('Loading documents…') + '</td></tr>';
  const r = await api('/documents' + (qs.length ? '?' + qs.join('&') : ''));
  if (!r.documents.length) {
    tbody.innerHTML = `<tr><td colspan="9">${emptyState('📄', 'No documents found', 'Upload documents via Upload & Analyse.', '<button class="btn btn-gold" data-goto="upload">↑ Upload</button>')}</td></tr>`;
    return;
  }
  tbody.innerHTML = r.documents.map((d) => `
    <tr>
      <td><span style="margin-right:6px">${fileIcon(d.ext)}</span><span style="font-weight:500">${esc(d.name)}</span><div class="text-muted" style="font-size:10px">${esc(d.original_name)}</div></td>
      <td class="text-muted" style="font-family:monospace;font-size:11px">${esc(d.project?.code || '—')}</td>
      <td>${badge(d.category)}</td>
      <td>${esc(d.discipline || '—')}</td>
      <td>v${d.version}</td>
      <td>${fmtSize(d.size)}</td>
      <td>${badge(d.status === 'active' ? 'Active' : 'Archived')}</td>
      <td class="text-muted text-sm">${esc(d.uploader || '—')}</td>
      <td><div class="flex gap-6">
        ${d.previewable ? `<a class="btn btn-ghost btn-sm" target="_blank" href="/api/documents/${d.id}/preview">View</a>` : ''}
        <a class="btn btn-ghost btn-sm" href="/api/documents/${d.id}/download">↓</a>
        <button class="btn btn-ghost btn-sm" data-doc-archive="${d.id}" data-doc-status="${d.status}">${d.status === 'active' ? 'Archive' : 'Restore'}</button>
        ${isOwner() ? `<button class="btn btn-ghost btn-sm" style="color:var(--danger)" data-doc-del="${d.id}">×</button>` : ''}
      </div></td>
    </tr>`).join('');
  tbody.querySelectorAll('[data-doc-archive]').forEach((el) => el.addEventListener('click', async () => {
    try {
      await api('/documents/' + el.dataset.docArchive + '/archive', { method: 'POST', body: { status: el.dataset.docStatus === 'active' ? 'archived' : 'active' } });
      toast('Document status updated');
      Pages.documents();
    } catch (e) { toast(e.message, 'error'); }
  }));
  tbody.querySelectorAll('[data-doc-del]').forEach((el) => el.addEventListener('click', async () => {
    const ok = await confirmDialog('Delete document', 'This permanently removes the file and its revision history. Continue?', 'Delete');
    if (!ok) return;
    try {
      await api('/documents/' + el.dataset.docDel, { method: 'DELETE' });
      toast('Document deleted');
      Pages.documents();
    } catch (e) { toast(e.message, 'error'); }
  }));
};

/* ══════════════════════════════════════════════════════
   MEDIA STUDIO
══════════════════════════════════════════════════════ */
Pages.media = async function () {
  const [docs, outs] = await Promise.all([api('/documents'), api('/outputs')]);
  const mediaFiles = (docs.documents || []).filter((d) => ['photo', 'output'].includes(d.category) || ['MP4', 'JPG', 'PNG', 'GIF'].includes(d.ext));
  const outputs = outs.outputs || [];
  const kpis = document.getElementById('mediaKpis');
  kpis.innerHTML = `
    <div class="kpi"><div class="kpi-label">Total Media Files</div><div class="kpi-value">${mediaFiles.length}</div><div class="kpi-sub">across projects</div></div>
    <div class="kpi kpi-gold"><div class="kpi-label">Outputs in Draft</div><div class="kpi-value">${outputs.filter((o) => o.status === 'Draft').length}</div><div class="kpi-sub">pending approval</div></div>
    <div class="kpi"><div class="kpi-label">Approved</div><div class="kpi-value">${outputs.filter((o) => ['Approved', 'Published'].includes(o.status)).length}</div><div class="kpi-sub">ready to publish</div></div>`;
  const pp = document.getElementById('postProduction');
  pp.innerHTML = [{ label: 'Raw Render', s: 'wf-complete' }, { label: 'AI Analysis', s: 'wf-complete' }, { label: 'Lighting', s: 'wf-active' }, { label: 'Materials', s: 'wf-pending' }, { label: 'Environment', s: 'wf-pending' }, { label: 'Colour Grade', s: 'wf-pending' }, { label: 'Upscale', s: 'wf-pending' }, { label: 'QC', s: 'wf-pending' }, { label: 'Approved', s: 'wf-pending' }].map((s) => `<span class="wf-step ${s.s}">${s.label}</span><span class="flow-arrow">→</span>`).join('').replace(/→$/, '');
  const mf = document.getElementById('mediaFiles');
  if (!mediaFiles.length) {
    mf.innerHTML = emptyState('▶', 'No media files yet', 'Upload photos and renders via Upload & Analyse.', '<button class="btn btn-gold" data-goto="upload">↑ Upload</button>');
    return;
  }
  mf.innerHTML = `<div class="table-wrap"><table class="table"><thead><tr><th>File</th><th>Project</th><th>Type</th><th>Size</th><th>Action</th></tr></thead><tbody>${mediaFiles.map((d) => `
    <tr><td><span style="margin-right:6px">${fileIcon(d.ext)}</span><span style="font-weight:500">${esc(d.name)}</span></td>
    <td class="text-muted" style="font-family:monospace;font-size:11px">${esc(d.project?.code || '—')}</td><td>${esc(d.ext)}</td><td>${fmtSize(d.size)}</td>
    <td><div class="flex gap-6"><a class="btn btn-ghost btn-sm" target="_blank" href="/api/documents/${d.id}/preview">View</a><a class="btn btn-ghost btn-sm" href="/api/documents/${d.id}/download">↓</a></div></td></tr>`).join('')}</tbody></table></div>`;
};

/* ══════════════════════════════════════════════════════
   OUTPUT CENTER
══════════════════════════════════════════════════════ */
Pages.outputs = async function () {
  const typeF = document.getElementById('outputTypeFilter');
  const statusF = document.getElementById('outputStatusFilter');
  const qs = [];
  if (typeF.value !== 'all') qs.push('status=' + encodeURIComponent(typeF.value));
  if (statusF.value !== 'all') qs.push('status=' + encodeURIComponent(statusF.value));
  const tbody = document.getElementById('outputTable');
  tbody.innerHTML = '<tr><td colspan="8">' + loadingRow('Loading outputs…') + '</td></tr>';
  const r = await api('/outputs' + (qs.length ? '?' + qs.join('&') : ''));
  if (typeF.options.length <= 1) {
    typeF.innerHTML = '<option value="all">All Types</option>' + r.outputTypes.map((t) => `<option>${t}</option>`).join('');
  }
  if (!r.outputs.length) {
    tbody.innerHTML = `<tr><td colspan="8">${emptyState('◧', 'No outputs registered', 'Register renders, videos, PDFs and presentations.', '<button class="btn btn-gold" id="outEmptyBtn">+ Register Output</button>')}</td></tr>`;
    document.getElementById('outEmptyBtn').onclick = () => outputModal();
    return;
  }
  tbody.innerHTML = r.outputs.map((o) => `
    <tr>
      <td style="font-weight:500">${esc(o.name)}</td>
      <td class="text-muted" style="font-family:monospace;font-size:11px">${esc(o.project_code || '—')}</td>
      <td>${badge(o.output_type)}</td>
      <td>${esc(o.version)}</td>
      <td>${esc(o.source)}</td>
      <td>${badge(o.status)}</td>
      <td class="text-muted">${fmtDate(o.created_at).slice(0, 10)}</td>
      <td><button class="btn btn-ghost btn-sm" data-edit-output="${o.id}">Update</button></td>
    </tr>`).join('');
  tbody.querySelectorAll('[data-edit-output]').forEach((el) => el.addEventListener('click', () => outputModal(Number(el.dataset.editOutput))));
};

async function outputModal(id) {
  await loadProjects();
  let o = null;
  if (id) { const r = await api('/outputs'); o = r.outputs.find((x) => x.id === id); }
  setModal(id ? 'Update Output' : 'Register Output', `
    <div class="form-field"><div class="form-label">Output Name *</div><input class="form-input" id="opName" value="${esc(o?.name || '')}"></div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Type</div><select class="form-select" id="opType">${['render', 'video', 'pdf', 'report', 'presentation', 'drawing', 'marketing', 'image', 'animation'].map((t) => `<option ${o?.output_type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="form-field"><div class="form-label">Project</div><select class="form-select" id="opProject">${state.projects.map((p) => `<option value="${p.id}" ${o?.project_id === p.id ? 'selected' : ''}>${esc(p.code)} — ${esc(p.name)}</option>`).join('')}</select></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Version</div><input class="form-input" id="opVersion" value="${esc(o?.version || 'v1')}"></div>
      <div class="form-field"><div class="form-label">Status</div><select class="form-select" id="opStatus"><option ${o?.status === 'Draft' ? 'selected' : ''}>Draft</option><option ${o?.status === 'In Progress' ? 'selected' : ''}>In Progress</option><option ${o?.status === 'Approved' ? 'selected' : ''}>Approved</option><option ${o?.status === 'Published' ? 'selected' : ''}>Published</option></select></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Source</div><select class="form-select" id="opSource"><option ${o?.source === 'AI' ? 'selected' : ''}>AI</option><option ${o?.source === 'Manual' ? 'selected' : ''}>Manual</option><option ${o?.source === 'Design' ? 'selected' : ''}>Design</option></select></div>
      <div class="form-field"><div class="form-label">Creator</div><input class="form-input" id="opCreator" value="${esc(o?.creator || state.user.name)}"></div>
    </div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="opSave">${id ? 'Update' : 'Register'}</button>`);
  document.getElementById('opSave').onclick = async () => {
    const name = document.getElementById('opName').value.trim();
    if (!name) { toast('Output name is required', 'error'); return; }
    try {
      const body = { name, output_type: document.getElementById('opType').value, project_id: document.getElementById('opProject').value, version: document.getElementById('opVersion').value, status: document.getElementById('opStatus').value, source: document.getElementById('opSource').value, creator: document.getElementById('opCreator').value };
      if (id) await api('/outputs/' + id, { method: 'PUT', body });
      else await api('/outputs', { method: 'POST', body });
      closeModal();
      toast('Output saved');
      Pages.outputs();
    } catch (e) { toast(e.message, 'error'); }
  };
}

/* ══════════════════════════════════════════════════════
   AI AGENTS
══════════════════════════════════════════════════════ */
Pages.ai = async function () {
  const [ai] = await Promise.all([api('/ai')]);
  const cards = document.getElementById('aiProviderCards');
  cards.innerHTML = (ai.providers || []).map((p) => `
    <div class="card" style="border-color:${p.enabled ? 'var(--steel)' : 'var(--border)'}">
      <div class="flex items-center gap-8 mb-8"><div class="status-dot" style="background:${p.enabled ? 'var(--success)' : 'var(--text-muted)'}"></div><div style="font-family:'Barlow Condensed',sans-serif;letter-spacing:1px;text-transform:uppercase;font-size:12px;font-weight:600">${esc(p.name)}</div></div>
      <div class="text-muted text-sm mb-8">${esc(p.model || '—')} · ${p.enabled ? 'Enabled' : 'Disabled'} · ${p.has_key ? 'Key set' : 'No key'}</div>
      <div class="progress-bar"><div class="progress-fill" style="width:${p.enabled ? 40 : 0}%"></div></div>
      <div class="text-sm mt-4" style="color:var(--text-muted)">${p.monthly_limit ? `Monthly budget ${fmtMoney(p.monthly_limit)}` : 'No monthly budget set'}</div>
    </div>`).join('') || emptyState('◎', 'No AI providers configured', 'Configure the AI Gateway first.', '<button class="btn btn-gold" data-goto="ai-gateway">Open AI Gateway</button>');

  const agents = document.getElementById('agentCards');
  if (!(ai.agents || []).length) {
    agents.innerHTML = emptyState('◎', 'No agents registered');
    return;
  }
  agents.innerHTML = ai.agents.map((a) => `
    <div class="flex items-center gap-8 mb-8" style="padding:8px;background:var(--surface-1);border-radius:6px">
      <div style="width:6px;height:6px;border-radius:50%;background:${a.status === 'active' ? 'var(--success)' : 'var(--border-strong)'};flex-shrink:0"></div>
      <div style="flex:1"><div style="font-size:12px;font-weight:500;font-family:'Barlow Condensed',sans-serif;text-transform:uppercase;letter-spacing:0.5px">${esc(a.name)}</div><div style="font-size:11px;color:var(--text-muted)">${esc(a.description)}</div></div>
      ${a.approval_required ? '<span class="badge badge-red">Approval</span>' : '<span class="badge badge-green">Auto</span>'}
      <span class="badge ${a.status === 'active' ? 'badge-green' : 'badge-gray'}">${a.status === 'active' ? 'Active' : 'Idle'}</span>
    </div>`).join('');
};

/* ══════════════════════════════════════════════════════
   AI GATEWAY
══════════════════════════════════════════════════════ */
Pages['ai-gateway'] = async function () {
  const r = await api('/ai');
  document.getElementById('aiCalls').textContent = r.usageMeta.calls;
  document.getElementById('aiCost').textContent = fmtMoney(r.usageMeta.cost);
  document.getElementById('aiErrors').textContent = r.usageMeta.errors;
  const wrap = document.getElementById('aiGatewayProviders');
  if (!r.providers.length) {
    wrap.innerHTML = `<div class="card">${emptyState('◎', 'No AI providers configured', 'Add OpenAI, Gemini or Claude. API keys are stored encrypted server-side and never exposed.', '<button class="btn btn-gold" id="provEmptyBtn">+ Add Provider</button>')}</div>`;
    document.getElementById('provEmptyBtn').onclick = () => providerModal();
  } else {
    wrap.innerHTML = r.providers.map((p) => `
      <div class="provider-card">
        <div class="pc-head">
          <div class="status-dot" style="background:${p.enabled ? 'var(--success)' : 'var(--text-muted)'}"></div>
          <div style="font-weight:600;font-family:'Barlow Condensed',sans-serif;text-transform:uppercase;letter-spacing:0.5px;font-size:14px">${esc(p.name)}</div>
          <span class="ml-auto">${badge(p.provider)}</span>
        </div>
        <div class="pc-model">Model: <b>${esc(p.model || '—')}</b> · Capability: ${esc(p.capability)}</div>
        <div class="pc-model">Key: ${p.has_key ? `<span style="color:var(--success)">${esc(p.api_key_masked)}</span>` : '<span style="color:var(--danger)">Not configured</span>'}</div>
        <div class="pc-model">Monthly budget: ${p.monthly_limit ? fmtMoney(p.monthly_limit) : 'Unlimited'} · Used: ${fmtMoney(p.usage_cost)}</div>
        <div class="flex gap-8 mt-12">
          <button class="btn btn-ghost btn-sm" data-test-prov="${p.id}">Test</button>
          <button class="btn btn-ghost btn-sm" data-edit-prov="${p.id}">Edit</button>
          <label class="ml-auto flex items-center gap-6" style="font-size:12px;cursor:pointer"><input type="checkbox" data-toggle-prov="${p.id}" ${p.enabled ? 'checked' : ''}> Enabled</label>
        </div>
      </div>`).join('');
    wrap.querySelectorAll('[data-edit-prov]').forEach((el) => el.addEventListener('click', () => providerModal(Number(el.dataset.editProv))));
    wrap.querySelectorAll('[data-toggle-prov]').forEach((el) => el.addEventListener('change', async () => {
      const p = r.providers.find((x) => x.id === Number(el.dataset.toggleProv));
      try {
        await api('/ai/providers/' + p.id, { method: 'PUT', body: { name: p.name, provider: p.provider, base_url: p.base_url, model: p.model, capability: p.capability, enabled: el.checked, monthly_limit: p.monthly_limit } });
        toast(el.checked ? 'Provider enabled' : 'Provider disabled');
        Pages['ai-gateway']();
        refreshHeader();
      } catch (e) { toast(e.message, 'error'); }
    }));
    wrap.querySelectorAll('[data-test-prov]').forEach((el) => el.addEventListener('click', async () => {
      try {
        const res = await api('/ai/providers/' + el.dataset.testProv + '/test', { method: 'POST' });
        toast('Provider responded: ' + String(res.output || 'OK').slice(0, 60));
      } catch (e) { toast('Test failed: ' + e.message, 'error'); }
      Pages['ai-gateway']();
    }));
  }

  const logs = document.getElementById('aiUsageLogs');
  if (!r.usage.length) {
    logs.innerHTML = emptyState('◎', 'No AI calls yet', 'Configure and enable a provider to start using the gateway.');
  } else {
    logs.innerHTML = `<div class="table-wrap"><table class="table"><thead><tr><th>Time</th><th>Provider</th><th>Model</th><th>Action</th><th>Status</th><th>Error</th></tr></thead><tbody>${r.usage.map((u) => `
      <tr><td class="text-muted text-sm">${timeAgo(u.created_at)}</td><td>${esc(u.provider_id ? (r.providers.find((p) => p.id === u.provider_id)?.name || u.provider_id) : '—')}</td><td class="text-muted">${esc(u.model || '—')}</td><td>${esc(u.action || '—')}</td><td>${badge(u.status === 'ok' ? 'ok' : 'Error')}</td><td class="text-muted text-sm">${esc(u.error ? u.error.slice(0, 50) : '—')}</td></tr>`).join('')}</tbody></table></div>`;
  }
  document.getElementById('aiRunBtn').onclick = async () => {
    const prompt = document.getElementById('aiPrompt').value.trim();
    if (!prompt) { toast('Enter a prompt to test', 'warn'); return; }
    const btn = document.getElementById('aiRunBtn');
    btn.disabled = true;
    btn.textContent = 'Running…';
    try {
      const r2 = await api('/ai/run', { method: 'POST', body: { prompt } });
      toast('AI response received');
      document.getElementById('aiPrompt').value = '';
      Pages['ai-gateway']();
    } catch (e) { toast(e.message, 'error'); }
    btn.disabled = false;
    btn.textContent = 'Run';
  };
};

async function providerModal(id) {
  const r = await api('/ai');
  let p = null;
  if (id) p = r.providers.find((x) => x.id === id);
  setModal(id ? 'Edit AI Provider' : 'Add AI Provider', `
    <div class="form-row">
      <div class="form-field"><div class="form-label">Display Name *</div><input class="form-input" id="prName" value="${esc(p?.name || '')}"></div>
      <div class="form-field"><div class="form-label">Provider</div><select class="form-select" id="prKind">${['openai', 'anthropic', 'gemini', 'custom'].map((k) => `<option ${p?.provider === k ? 'selected' : ''}>${k}</option>`).join('')}</select></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Model</div><input class="form-input" id="prModel" value="${esc(p?.model || '')}" placeholder="gpt-4o / claude-sonnet…"></div>
      <div class="form-field"><div class="form-label">Base URL</div><input class="form-input" id="prUrl" value="${esc(p?.base_url || '')}" placeholder="https://api.openai.com/v1"></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">API Key ${p?.has_key ? '(current key hidden — enter to replace)' : '*'}</div><input class="form-input" id="prKey" type="password" placeholder="${p?.has_key ? '••••••••••••' : 'sk-…'}"></div>
      <div class="form-field"><div class="form-label">Capability</div><select class="form-select" id="prCap">${['text', 'image', 'vision', 'code', 'analysis', 'documents'].map((c) => `<option ${p?.capability === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Monthly Budget (NPR)</div><input class="form-input" id="prLimit" type="number" min="0" value="${p?.monthly_limit ?? 0}"></div>
      <div class="form-field"><div class="form-label">Enabled</div><select class="form-select" id="prEnabled"><option value="1" ${p?.enabled ? 'selected' : ''}>Yes</option><option value="0" ${!p?.enabled ? 'selected' : ''}>No</option></select></div>
    </div>
    <div class="text-muted text-sm" style="background:var(--surface-1);padding:8px;border-radius:6px">Keys are encrypted at rest on the server. They are never returned to the browser or stored in frontend code.</div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="prSave">${id ? 'Save Provider' : 'Add Provider'}</button>`);
  document.getElementById('prSave').onclick = async () => {
    const name = document.getElementById('prName').value.trim();
    if (!name) { toast('Name is required', 'error'); return; }
    const body = { name, provider: document.getElementById('prKind').value, model: document.getElementById('prModel').value, base_url: document.getElementById('prUrl').value, capability: document.getElementById('prCap').value, monthly_limit: Number(document.getElementById('prLimit').value) || 0, enabled: document.getElementById('prEnabled').value === '1' };
    const key = document.getElementById('prKey').value;
    if (key) body.api_key = key;
    if (!id && !key) { toast('API key is required for a new provider', 'error'); return; }
    try {
      if (id) await api('/ai/providers/' + id, { method: 'PUT', body });
      else await api('/ai/providers', { method: 'POST', body });
      closeModal();
      toast('Provider saved');
      Pages['ai-gateway']();
      refreshHeader();
    } catch (e) { toast(e.message, 'error'); }
  };
}

/* ══════════════════════════════════════════════════════
   MARKETING
══════════════════════════════════════════════════════ */
Pages.marketing = async function () {
  const mf = ['Approved Media', 'AI Campaign Brief', 'Caption + Hashtags', 'Platform Adaptation', 'Human Approval', 'Schedule', 'Publish', 'Analytics'];
  document.getElementById('marketingFlow').innerHTML = mf.map((s, i) => `
    <div class="flex items-center gap-8 mb-8">
      <div style="width:20px;height:20px;border-radius:50%;background:${i < 2 ? 'var(--success)' : i === 2 ? 'var(--steel)' : 'var(--surface-1)'};color:${i < 2 ? '#fff' : i === 2 ? '#fff' : 'var(--text-muted)'};display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:600;flex-shrink:0">${i + 1}</div>
      <div style="flex:1;font-size:12.5px;${i === 2 ? 'font-weight:500;color:var(--steel)' : ''}">${s}</div>
      ${i === 4 ? '<span class="badge badge-red">Required</span>' : ''}
    </div>`).join('');
  const platforms = [
    { name: 'Instagram', status: 'Scheduled', icon: '📸', date: 'Aug 28' },
    { name: 'Facebook', status: 'Scheduled', icon: '📘', date: 'Aug 28' },
    { name: 'LinkedIn', status: 'Ready', icon: '💼', date: '—' },
    { name: 'YouTube', status: 'Draft', icon: '▶', date: '—' },
    { name: 'Website', status: 'Published', icon: '🌐', date: 'Aug 20' }
  ];
  document.getElementById('platformStatus').innerHTML = platforms.map((p) => `
    <div class="flex items-center gap-10 mb-10" style="padding:8px;background:var(--surface-1);border-radius:6px">
      <span style="font-size:18px">${p.icon}</span>
      <div><div style="font-size:12px;font-weight:500">${p.name}</div><div style="font-size:11px;color:var(--text-muted)">${p.date}</div></div>
      ${badge(p.status)}
    </div>`).join('') + `
    <div class="mt-12 text-muted text-sm" style="background:var(--surface-1);padding:8px 12px;border-radius:6px;border-left:3px solid var(--gold)">
      <strong>Approval Gate Active:</strong> No campaign is published without human approval. AI drafts captions and schedules only.
    </div>`;
};

/* ══════════════════════════════════════════════════════
   REPORTS
══════════════════════════════════════════════════════ */
Pages.reports = async function () {
  await loadProjects();
  fillProjectOptions(document.getElementById('reportProject'), null, true);
  const tbody = document.getElementById('reportTable');
  tbody.innerHTML = '<tr><td colspan="6">' + loadingRow('Loading reports…') + '</td></tr>';
  const r = await api('/reports');
  if (!r.reports.length) {
    tbody.innerHTML = `<tr><td colspan="6">${emptyState('↗', 'No reports generated yet', 'Generate a report to export project data.', '<button class="btn btn-gold" id="repEmptyBtn">Generate Report</button>')}</td></tr>`;
    document.getElementById('repEmptyBtn').onclick = () => generateReport();
    return;
  }
  tbody.innerHTML = r.reports.map((rep) => `
    <tr>
      <td style="font-weight:500">${esc(rep.title)}</td>
      <td>${badge(rep.report_type)}</td>
      <td class="text-muted" style="font-family:monospace;font-size:11px">${rep.project_id ? esc(state.projects.find((p) => p.id === rep.project_id)?.code || rep.project_id) : 'All'}</td>
      <td>${esc(rep.creator_name || '—')}</td>
      <td class="text-muted">${esc(rep.created_at)}</td>
      <td><a class="btn btn-ghost btn-sm" target="_blank" href="/api/reports/${rep.id}/print">Print / PDF</a></td>
    </tr>`).join('');
};

async function generateReport() {
  const type = document.getElementById('reportType').value;
  const proj = document.getElementById('reportProject').value;
  const btn = document.getElementById('reportGenerateBtn');
  btn.disabled = true;
  btn.textContent = 'Generating…';
  try {
    const r = await api('/reports/generate', { method: 'POST', body: { type, project_id: proj } });
    toast('Report generated');
    window.open(`/api/reports/${r.report.id}/print`, '_blank');
    Pages.reports();
  } catch (e) { toast(e.message, 'error'); }
  btn.disabled = false;
  btn.textContent = 'Generate Report →';
}

/* ══════════════════════════════════════════════════════
   TEAM
══════════════════════════════════════════════════════ */
Pages.team = async function () {
  const grid = document.getElementById('teamGrid');
  grid.innerHTML = loadingRow('Loading team…');
  const r = await api('/team');
  const users = r.users;
  const roleColors = { owner: 'var(--gold-dark)', admin: 'var(--danger)', architect: 'var(--steel)', engineer: 'var(--steel-light)', project_manager: 'var(--warning)', accountant: 'var(--success)', site_supervisor: 'var(--gold)', designer: 'var(--steel)', team: 'var(--text-muted)', client: 'var(--text-secondary)' };
  grid.innerHTML = users.map((u) => `
    <div class="card">
      <div class="flex items-center gap-8 mb-8">
        <div class="avatar" style="background:${roleColors[u.role] || 'var(--steel)'}">${initials(u.name)}</div>
        <div style="flex:1"><div style="font-weight:600">${esc(u.name)}</div><div class="text-muted text-sm">${esc(u.email)}</div></div>
      </div>
      <div class="flex items-center gap-8">
        ${badge(u.role)}
        <span class="ml-auto text-sm text-muted">${u.openTasks} open tasks</span>
      </div>
      ${u.title ? `<div class="mt-8 text-muted text-sm">${esc(u.title)}</div>` : ''}
      ${isOwner() ? `<div class="flex gap-8 mt-12"><button class="btn btn-ghost btn-sm" data-edit-user="${u.id}">Edit</button><button class="btn btn-ghost btn-sm" data-reset-user="${u.id}">Reset PW</button></div>` : ''}
    </div>`).join('');
  if (isOwner()) {
    grid.querySelectorAll('[data-edit-user]').forEach((el) => el.addEventListener('click', () => userModal(Number(el.dataset.editUser))));
    grid.querySelectorAll('[data-reset-user]').forEach((el) => el.addEventListener('click', () => resetPasswordModal(Number(el.dataset.resetUser))));
  }
};

async function userModal(id) {
  const r = await api('/team');
  let u = null;
  if (id) u = r.users.find((x) => x.id === id);
  setModal(id ? 'Edit Member' : 'Add Team Member', `
    <div class="form-row">
      <div class="form-field"><div class="form-label">Name *</div><input class="form-input" id="usName" value="${esc(u?.name || '')}"></div>
      <div class="form-field"><div class="form-label">Email *</div><input class="form-input" id="usEmail" type="email" value="${esc(u?.email || '')}"></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Role</div><select class="form-select" id="usRole">${r.roles.map((role) => `<option ${u?.role === role ? 'selected' : ''}>${role}</option>`).join('')}</select></div>
      <div class="form-field"><div class="form-label">Title</div><input class="form-input" id="usTitle" value="${esc(u?.title || '')}"></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Phone</div><input class="form-input" id="usPhone" value="${esc(u?.phone || '')}"></div>
      ${id ? '' : '<div class="form-field"><div class="form-label">Password * (min 8 chars)</div><input class="form-input" id="usPass" type="password"></div>'}
    </div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="usSave">${id ? 'Save Changes' : 'Add Member'}</button>`);
  document.getElementById('usSave').onclick = async () => {
    const name = document.getElementById('usName').value.trim();
    const email = document.getElementById('usEmail').value.trim();
    const role = document.getElementById('usRole').value;
    if (!name || !email) { toast('Name and email are required', 'error'); return; }
    try {
      const body = { name, email, role, phone: document.getElementById('usPhone').value, title: document.getElementById('usTitle').value };
      if (id) await api('/team/' + id, { method: 'PUT', body });
      else {
        const pass = document.getElementById('usPass').value;
        if (pass.length < 8) { toast('Password must be at least 8 characters', 'error'); return; }
        await api('/team', { method: 'POST', body: { ...body, password: pass } });
      }
      closeModal();
      toast('Member saved');
      Pages.team();
    } catch (e) { toast(e.message, 'error'); }
  };
}

async function resetPasswordModal(id) {
  const r = await api('/team');
  const u = r.users.find((x) => x.id === id);
  setModal(`Reset Password — ${u.name}`, `
    <div class="form-field"><div class="form-label">New Password *</div><input class="form-input" id="rpPass" type="password"></div>
    <div class="text-muted text-sm" style="margin-top:8px">All active sessions for this user will be terminated.</div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="rpSave">Reset Password</button>`);
  document.getElementById('rpSave').onclick = async () => {
    const pass = document.getElementById('rpPass').value;
    if (pass.length < 8) { toast('Password must be at least 8 characters', 'error'); return; }
    try {
      await api(`/team/${id}/reset-password`, { method: 'POST', body: { password: pass } });
      closeModal();
      toast('Password reset');
    } catch (e) { toast(e.message, 'error'); }
  };
}

/* ══════════════════════════════════════════════════════
   SETTINGS
══════════════════════════════════════════════════════ */
Pages.settings = async function () {
  document.querySelectorAll('[data-setting]').forEach((t) => t.classList.toggle('active', t.dataset.setting === state.setTab));
  renderSettingsBody();
};

async function renderSettingsBody() {
  const body = document.getElementById('settingsBody');
  const tab = state.setTab;
  const r = await api('/settings');
  const s = r.settings;
  if (tab === 'company') {
    const c = s.company;
    body.innerHTML = `
      <div class="card">
        <div class="section-title mb-12" style="font-size:15px">Company Profile</div>
        <div class="form-field"><div class="form-label">Company Name</div><input class="form-input" id="stName" value="${esc(c.name || '')}"></div>
        <div class="form-field"><div class="form-label">Tagline</div><input class="form-input" id="stTag" value="${esc(c.tagline || '')}"></div>
        <div class="form-row">
          <div class="form-field"><div class="form-label">Phone</div><input class="form-input" id="stPhone" value="${esc(c.phone || '')}"></div>
          <div class="form-field"><div class="form-label">Email</div><input class="form-input" id="stEmail" value="${esc(c.email || '')}"></div>
        </div>
        <div class="form-field"><div class="form-label">Address</div><input class="form-input" id="stAddress" value="${esc(c.address || '')}"></div>
        <div class="form-row">
          <div class="form-field"><div class="form-label">PAN</div><input class="form-input" id="stPan" value="${esc(c.pan || '')}"></div>
          <div class="form-field"><div class="form-label">VAT No.</div><input class="form-input" id="stVat" value="${esc(c.vatNo || '')}"></div>
        </div>
        <button class="btn btn-gold" id="stCompanySave">Save Company</button>
      </div>`;
    document.getElementById('stCompanySave').onclick = async () => {
      const value = { name: document.getElementById('stName').value, tagline: document.getElementById('stTag').value, phone: document.getElementById('stPhone').value, email: document.getElementById('stEmail').value, address: document.getElementById('stAddress').value, pan: document.getElementById('stPan').value, vatNo: document.getElementById('stVat').value };
      try { await api('/settings/company', { method: 'PUT', body: { value } }); toast('Company saved'); } catch (e) { toast(e.message, 'error'); }
    };
  } else if (tab === 'financial') {
    const f = s.financial;
    body.innerHTML = `
      <div class="card">
        <div class="section-title mb-12" style="font-size:15px">Financial Settings</div>
        <div class="form-row">
          <div class="form-field"><div class="form-label">Currency</div><input class="form-input" id="fnCur" value="${esc(f.currency || 'NPR')}"></div>
          <div class="form-field"><div class="form-label">VAT Rate (%)</div><input class="form-input" id="fnVat" type="number" min="0" max="100" value="${f.vatRate ?? 13}"></div>
        </div>
        <div class="form-row">
          <div class="form-field"><div class="form-label">Invoice Prefix</div><input class="form-input" id="fnPrefix" value="${esc(f.invoicePrefix || 'INV')}"></div>
          <div class="form-field"><div class="form-label">Next Invoice #</div><input class="form-input" id="fnNext" type="number" min="1" value="${f.invoiceNext ?? 1}"></div>
        </div>
        <div class="text-muted text-sm mb-12">Nepal VAT default: 13%. Currency default: NPR.</div>
        <button class="btn btn-gold" id="fnSave">Save Financial Settings</button>
      </div>`;
    document.getElementById('fnSave').onclick = async () => {
      const value = { currency: document.getElementById('fnCur').value, vatRate: Number(document.getElementById('fnVat').value) || 13, invoicePrefix: document.getElementById('fnPrefix').value, invoiceNext: Number(document.getElementById('fnNext').value) || 1 };
      try { await api('/settings/financial', { method: 'PUT', body: { value } }); toast('Financial settings saved'); } catch (e) { toast(e.message, 'error'); }
    };
  } else if (tab === 'document') {
    const d = s.document;
    body.innerHTML = `
      <div class="card">
        <div class="section-title mb-12" style="font-size:15px">Document Settings</div>
        <label class="flex items-center gap-8 mb-12" style="font-size:13px"><input type="checkbox" id="docLh" ${d.letterhead ? 'checked' : ''}> Include letterhead on printed documents</label>
        <div class="form-field"><div class="form-label">Footer Note</div><textarea class="form-input" id="docFoot">${esc(d.footerNote || '')}</textarea></div>
        <button class="btn btn-gold" id="docSave">Save Document Settings</button>
      </div>`;
    document.getElementById('docSave').onclick = async () => {
      const value = { letterhead: document.getElementById('docLh').checked, footerNote: document.getElementById('docFoot').value };
      try { await api('/settings/document', { method: 'PUT', body: { value } }); toast('Document settings saved'); } catch (e) { toast(e.message, 'error'); }
    };
  } else if (tab === 'storage') {
    const st = s.storage;
    body.innerHTML = `
      <div class="card">
        <div class="section-title mb-12" style="font-size:15px">Storage & Backup</div>
        <div class="form-field"><div class="form-label">Storage Mode</div><select class="form-select" id="stMode"><option ${st.mode === 'local' ? 'selected' : ''}>local</option><option ${st.mode === 'cloud' ? 'selected' : ''}>cloud</option></select></div>
        <label class="flex items-center gap-8 mb-12" style="font-size:13px"><input type="checkbox" id="stBackup" ${st.backupEnabled ? 'checked' : ''}> Enable scheduled backup</label>
        <div class="stat-inline"><span>Documents on disk</span><span id="stDocCount">—</span></div>
        <div class="stat-inline"><span>Upload directory</span><span style="font-family:monospace;font-size:11px">/backend/data/uploads</span></div>
        <div class="divider"></div>
        <div class="section-title mb-8" style="font-size:14px">Backup & Recovery</div>
        <div class="text-muted text-sm mb-12">Export the full database (all tables) as a JSON snapshot. Restore by loading the snapshot through the platform tooling.</div>
        <div class="flex gap-8">
          <button class="btn btn-primary" id="stBackupBtn">⬇ Download Backup</button>
          <button class="btn btn-ghost" id="stSaveBtn">Save Storage Settings</button>
        </div>
      </div>`;
    try {
      const docs = await api('/documents');
      document.getElementById('stDocCount').textContent = docs.documents.length + ' files';
    } catch { /* ignore */ }
    document.getElementById('stBackupBtn').onclick = () => {
      const a = document.createElement('a');
      a.href = '/api/settings/backup';
      a.download = 'saam-backup.json';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast('Backup download started');
    };
    document.getElementById('stSaveBtn').onclick = async () => {
      const value = { mode: document.getElementById('stMode').value, backupEnabled: document.getElementById('stBackup').checked };
      try { await api('/settings/storage', { method: 'PUT', body: { value } }); toast('Storage settings saved'); } catch (e) { toast(e.message, 'error'); }
    };
  } else if (tab === 'notifications') {
    const n = s.notifications;
    body.innerHTML = `
      <div class="card">
        <div class="section-title mb-12" style="font-size:15px">Notifications</div>
        <label class="flex items-center gap-8 mb-8" style="font-size:13px"><input type="checkbox" id="ntSys" ${n.systemEnabled ? 'checked' : ''}> System notifications</label>
        <label class="flex items-center gap-8 mb-12" style="font-size:13px"><input type="checkbox" id="ntEmail" ${n.emailEnabled ? 'checked' : ''}> Email notifications (requires SMTP configuration)</label>
        <button class="btn btn-gold" id="ntSave">Save Notification Settings</button>
      </div>`;
    document.getElementById('ntSave').onclick = async () => {
      const value = { systemEnabled: document.getElementById('ntSys').checked, emailEnabled: document.getElementById('ntEmail').checked };
      try { await api('/settings/notifications', { method: 'PUT', body: { value } }); toast('Notification settings saved'); } catch (e) { toast(e.message, 'error'); }
    };
  } else if (tab === 'security') {
    body.innerHTML = `
      <div class="card">
        <div class="section-title mb-12" style="font-size:15px">Security</div>
        <div class="form-field"><div class="form-label">Current Password</div><input class="form-input" id="pwCur" type="password"></div>
        <div class="form-field"><div class="form-label">New Password</div><input class="form-input" id="pwNew" type="password"></div>
        <button class="btn btn-gold" id="pwSave">Change Password</button>
        <div class="divider"></div>
        <div class="text-muted text-sm">Security controls in place: bcrypt password hashing, server-side session tokens, role-based access control, encrypted AI API keys at rest, file-type allow-list on uploads, parameterised SQL queries.</div>
      </div>`;
    document.getElementById('pwSave').onclick = async () => {
      const current = document.getElementById('pwCur').value;
      const next = document.getElementById('pwNew').value;
      if (!current || next.length < 8) { toast('Enter current password and a new password of 8+ characters', 'error'); return; }
      try { await api('/auth/change-password', { method: 'POST', body: { current, next } }); toast('Password changed'); document.getElementById('pwCur').value = ''; document.getElementById('pwNew').value = ''; } catch (e) { toast(e.message, 'error'); }
    };
  } else if (tab === 'audit') {
    body.innerHTML = loadingRow('Loading audit log…');
    const log = await api('/audit?limit=100');
    const cats = ['all', ...new Set(log.categories)];
    body.innerHTML = `
      <div class="card">
        <div class="flex items-center mb-12">
          <div class="section-title" style="font-size:15px">Activity / Audit Log</div>
          <select class="form-select ml-auto" id="auditCat" style="max-width:180px">${cats.map((c) => `<option value="${c}">${c === 'all' ? 'All Categories' : esc(c)}</option>`).join('')}</select>
        </div>
        <div id="auditRows">${log.logs.map((l) => `
          <div class="flex items-center gap-8 mb-8" style="padding:7px;background:var(--surface-1);border-radius:6px;font-size:12.5px">
            <span class="badge badge-gray">${esc(l.category)}</span>
            <div style="flex:1"><b>${esc(l.user_name || 'system')}</b> ${esc(humanizeAction(l.action))}${l.project_id ? ` · project #${l.project_id}` : ''}</div>
            <span class="text-muted text-sm">${timeAgo(l.created_at)}</span>
          </div>`).join('')}</div>
      </div>`;
    document.getElementById('auditCat').onchange = async () => {
      const cat = document.getElementById('auditCat').value;
      const rr = await api('/audit?limit=100' + (cat !== 'all' ? '&category=' + encodeURIComponent(cat) : ''));
      document.getElementById('auditRows').innerHTML = rr.logs.map((l) => `
        <div class="flex items-center gap-8 mb-8" style="padding:7px;background:var(--surface-1);border-radius:6px;font-size:12.5px">
          <span class="badge badge-gray">${esc(l.category)}</span>
          <div style="flex:1"><b>${esc(l.user_name || 'system')}</b> ${esc(humanizeAction(l.action))}${l.project_id ? ` · project #${l.project_id}` : ''}</div>
          <span class="text-muted text-sm">${timeAgo(l.created_at)}</span>
        </div>`).join('');
    };
  }
}

async function changePasswordModal() {
  setModal('Change Password', `
    <div class="form-field"><div class="form-label">Current Password</div><input class="form-input" id="cpCur" type="password"></div>
    <div class="form-field"><div class="form-label">New Password</div><input class="form-input" id="cpNew" type="password"></div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="cpSave2">Change Password</button>`);
  document.getElementById('cpSave2').onclick = async () => {
    const current = document.getElementById('cpCur').value;
    const next = document.getElementById('cpNew').value;
    if (!current || next.length < 8) { toast('Enter current password and a new password of 8+ characters', 'error'); return; }
    try { await api('/auth/change-password', { method: 'POST', body: { current, next } }); closeModal(); toast('Password changed'); } catch (e) { toast(e.message, 'error'); }
  };
}

/* ══════════════════════════════════════════════════════
   WIRING BUTTONS
══════════════════════════════════════════════════════ */
function wirePageButtons() {
  const ids = {
    clientAddBtn: clientModal,
    taskAddBtn: taskModal,
    boqAddBtn: () => { const p = document.getElementById('boqProject').value; if (p !== 'all') boqItemModal(p); else toast('Select a project first', 'warn'); },
    materialAddBtn: materialModal,
    rfiAddBtn: rfiModal,
    invoiceAddBtn: invoiceModal,
    paymentAddBtn: paymentModal,
    expenseAddBtn: expenseModal,
    contractorAddBtn: contractorModal,
    outputAddBtn: outputModal,
    providerAddBtn: providerModal,
    userAddBtn: userModal,
    reportGenerateBtn: generateReport
  };
  for (const [id, fn] of Object.entries(ids)) {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', fn);
  }
  const pdEdit = document.getElementById('pdEditBtn');
  if (pdEdit) pdEdit.addEventListener('click', () => { if (state.currentProject) projectEditModal(state.currentProject); });
  document.getElementById('projectStatusFilter').addEventListener('change', () => Pages.projects());
  document.getElementById('projectSearchBtn').addEventListener('click', () => Pages.projects());
  document.getElementById('projectSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') Pages.projects(); });
  document.getElementById('clientSearch').addEventListener('input', debounce(() => Pages.clients(), 300));
  document.getElementById('taskStatusFilter').addEventListener('change', () => Pages.tasks());
  document.getElementById('taskProjectFilter').addEventListener('change', () => Pages.tasks());
  document.getElementById('boqProject').addEventListener('change', () => Pages.boq());
  document.getElementById('designProject').addEventListener('change', () => Pages.design());
  document.getElementById('bimProject').addEventListener('change', () => Pages.bim());
  document.getElementById('constrProject').addEventListener('change', () => Pages.construction());
  document.getElementById('contractorProjectFilter').addEventListener('change', () => Pages.contracts());
  document.getElementById('docProjectFilter').addEventListener('change', () => Pages.documents());
  document.getElementById('docCategoryFilter').addEventListener('change', () => Pages.documents());
  document.getElementById('docSearch').addEventListener('input', debounce(() => Pages.documents(), 300));
  document.getElementById('matCategoryFilter').addEventListener('change', () => Pages.materials());
  document.getElementById('matSearch').addEventListener('input', debounce(() => Pages.materials(), 300));
  document.getElementById('matLowOnly').addEventListener('change', () => Pages.materials());
  document.getElementById('outputTypeFilter').addEventListener('change', () => Pages.outputs());
  document.getElementById('outputStatusFilter').addEventListener('change', () => Pages.outputs());
  const pdComment = document.getElementById('pdCommentBtn');
  if (pdComment) pdComment.addEventListener('click', () => {
    if (!state.currentProjectId) return;
    setModal('Add Comment', '<div class="form-field"><div class="form-label">Comment</div><textarea class="form-input" id="cmtText"></textarea></div>', `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="cmtSave">Post</button>`);
    document.getElementById('cmtSave').onclick = async () => {
      const txt = document.getElementById('cmtText').value.trim();
      if (!txt) return;
      try { await api('/comments', { method: 'POST', body: { entity_type: 'project', entity_id: String(state.currentProjectId), content: txt } }); closeModal(); toast('Comment posted'); Pages['project-detail'](); } catch (e) { toast(e.message, 'error'); }
    };
  });
}

async function projectEditModal(p) {
  await loadClients();
  await refreshTeam();
  fillClientOptions(document.getElementById('npClient') || null, p.client_id);
  setModal(`Edit Project — ${p.code}`, `
    <div class="form-field"><div class="form-label">Project Name *</div><input class="form-input" id="peName" value="${esc(p.name)}"></div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Client</div><select class="form-select" id="peClient">${state.clients.map((c) => `<option value="${c.id}" ${p.client_id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
      <div class="form-field"><div class="form-label">Status</div><select class="form-select" id="peStatus">${['Lead', 'Proposal', 'Approved', 'Planning', 'Design', 'Engineering', 'Documentation', 'BOQ', 'Construction', 'Monitoring', 'Completion', 'Handover', 'Archived'].map((s) => `<option ${p.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Tier</div><select class="form-select" id="peTier">${['Diamond', 'Gold', 'Silver', 'Custom'].map((t) => `<option ${p.tier === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="form-field"><div class="form-label">Budget (NPR)</div><input class="form-input" id="peBudget" type="number" min="0" value="${p.budget ?? ''}"></div>
    </div>
    <div class="form-row">
      <div class="form-field"><div class="form-label">Location</div><input class="form-input" id="peLocation" value="${esc(p.location || '')}"></div>
      <div class="form-field"><div class="form-label">Floors</div><input class="form-input" id="peFloors" value="${esc(p.floors || '')}"></div>
    </div>
    <div class="form-field"><div class="form-label">Notes</div><textarea class="form-input" id="peNotes">${esc(p.notes || '')}</textarea></div>
  `, `<button class="btn btn-ghost" onclick="closeModal()">Cancel</button><button class="btn btn-gold" id="peSave">Save Changes</button>`);
  document.getElementById('peSave').onclick = async () => {
    const name = document.getElementById('peName').value.trim();
    if (!name) { toast('Project name is required', 'error'); return; }
    try {
      await api('/projects/' + p.id, { method: 'PUT', body: {
        name, client_id: document.getElementById('peClient').value, status: document.getElementById('peStatus').value,
        tier: document.getElementById('peTier').value, budget: Number(document.getElementById('peBudget').value) || 0,
        location: document.getElementById('peLocation').value, floors: document.getElementById('peFloors').value,
        notes: document.getElementById('peNotes').value
      } });
      closeModal();
      toast('Project updated');
      await loadProjects();
      Pages['project-detail']();
    } catch (e) { toast(e.message, 'error'); }
  };
}

/* ══════════════════════════════════════════════════════
   BOOT
══════════════════════════════════════════════════════ */
window.__goto = (page) => showPage(page);

async function init() {
  window.closeModal = closeModal;
  wirePageButtons();
  const token = getToken();
  if (!token) {
    document.getElementById('loginScreen').style.display = 'flex';
    return;
  }
  try {
    await bootApp();
  } catch (e) {
    setToken(null);
    document.getElementById('loginScreen').style.display = 'flex';
  }
}

init();
