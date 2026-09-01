import { hashPassword, genToken } from './utils.js';

export function seed(db) {
  const count = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (count > 0) return false;

  const insertUser = db.prepare('INSERT INTO users (name, email, password_hash, role, phone, title) VALUES (?,?,?,?,?,?)');
  const users = [
    ['Saam Architect', 'admin@saamarchitect.com', hashPassword('Admin@2026'), 'owner', '+977-9800000001', 'Principal Architect'],
    ['Roshani Kumari', 'architect@saamarchitect.com', hashPassword('Architect@2026'), 'architect', '+977-9800000002', 'Senior Architect'],
    ['Er. Kumar Singh', 'engineer@saamarchitect.com', hashPassword('Engineer@2026'), 'engineer', '+977-9800000003', 'Structural Engineer'],
    ['Accountant Office', 'accounts@saamarchitect.com', hashPassword('Accounts@2026'), 'accountant', '+977-9800000004', 'Accounts Manager'],
    ['Site Supervisor', 'site@saamarchitect.com', hashPassword('Site@2026'), 'site_supervisor', '+977-9800000005', 'Site Supervisor']
  ];
  const ids = {};
  for (const u of users) {
    const r = insertUser.run(...u);
    ids[u[1].split('@')[0]] = r.lastInsertRowid;
  }

  const insertClient = db.prepare('INSERT INTO clients (name, company, contact, phone, email, address, notes) VALUES (?,?,?,?,?,?,?)');
  const clients = [
    ['Rajesh Sharma', '—', 'Rajesh Sharma', '+977-9811111111', 'rajesh@example.com', 'Gaushala, Janakpurdham, Dhanusha', 'Residential client — G+3 luxury'],
    ['Sunita Devi', '—', 'Sunita Devi', '+977-9811111112', 'sunita@example.com', 'Vidhyanagar, Janakpurdham', 'Neo-classical villa client'],
    ['Royal Raghban Construction', 'Royal Raghban Const.', 'Deepak Sah', '+977-9811111113', 'royal@example.com', 'Mahottari', 'Commercial developer'],
    ['Pradeep Gupta', '—', 'Pradeep Gupta', '+977-9811111114', 'pradeep@example.com', 'Birgunj, Parsa', 'Luxury bungalow client'],
    ['Sita Enterprises', 'Sita Enterprises', 'Sita Shah', '+977-9811111115', 'sita@example.com', 'Janakpurdham', 'Heritage hotel project']
  ];
  const clientIds = {};
  for (const c of clients) {
    const r = insertClient.run(...c);
    clientIds[c[0]] = r.lastInsertRowid;
  }

  const insertProject = db.prepare(`INSERT INTO projects (code, name, client_id, type, location, area, floors, budget, tier, status, style, start_date, completion_date, notes, team_ids, created_by)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const projects = [
    ['P-2026-001', 'ROSAN Residence G+3', clientIds['Rajesh Sharma'], 'Residential — Luxury Villa', 'Gaushala, Janakpurdham', 380, 'G+3', 24500000, 'Diamond', 'Construction', 'Neo-Classical Luxury', '2026-01-10', '2026-12-20', 'Flagship project', JSON.stringify([ids.architect, ids.engineer, ids.site]), ids.admin],
    ['P-2026-002', 'Janaki Villa — Neo Classical', clientIds['Sunita Devi'], 'Residential — G+3 Bungalow', 'Vidhyanagar, Janakpurdham', 320, 'G+2', 18200000, 'Gold', 'Design Dev', 'Neo-Classical Luxury', '2026-03-01', '2027-03-01', '', JSON.stringify([ids.architect]), ids.admin],
    ['P-2026-003', 'Mahottari Commercial Block', clientIds['Royal Raghban Construction'], 'Commercial', 'Mahottari', 520, 'G+4', 31000000, 'Diamond', 'Schematic', 'Contemporary Modern', '2026-04-15', '2027-08-01', '', JSON.stringify([ids.architect, ids.engineer]), ids.admin],
    ['P-2026-004', 'Birgunj Luxury Bungalow', clientIds['Pradeep Gupta'], 'Residential — Luxury Villa', 'Birgunj, Parsa', 450, 'G+1', 26800000, 'Gold', 'Concept', 'Contemporary Modern', '2026-05-20', '2027-06-01', '', JSON.stringify([ids.architect]), ids.admin],
    ['P-2026-005', 'Janakpur Heritage Hotel', clientIds['Sita Enterprises'], 'Institutional', 'Janakpurdham', 1200, 'G+3', 52000000, 'Diamond', 'Brief', 'Mithila Heritage Fusion', '2026-06-01', '2028-01-01', 'Heritage restoration + new block', JSON.stringify([ids.architect, ids.engineer]), ids.admin]
  ];
  const projectIds = {};
  for (const p of projects) {
    const r = insertProject.run(...p);
    projectIds[p[0]] = r.lastInsertRowid;
  }

  const insertPhase = db.prepare('INSERT INTO construction_phases (project_id, name, pct, status) VALUES (?,?,?,?)');
  const phases = [
    ['Foundation & Footing', 100, 'complete'], ['Ground Floor Slab', 100, 'complete'],
    ['First Floor Columns', 80, 'active'], ['First Floor Slab', 45, 'active'],
    ['Second Floor Structure', 0, 'pending'], ['Third Floor Structure', 0, 'pending'],
    ['Masonry & Plaster', 0, 'pending'], ['Electrical & Plumbing', 0, 'pending'],
    ['Finishes & Interior', 0, 'pending'], ['Landscape & Handover', 0, 'pending']
  ];
  for (const [name, pct, status] of phases) {
    insertPhase.run(projectIds['P-2026-001'], name, pct, status);
  }

  const insertTask = db.prepare('INSERT INTO tasks (project_id, title, discipline, assignee, priority, due_date, status, created_by) VALUES (?,?,?,?,?,?,?,?)');
  const tasks = [
    [projectIds['P-2026-001'], 'Structural drawing revision', 'Structural', 'Er. Kumar', 'Critical', '2026-08-30', 'In Progress', ids.admin],
    [projectIds['P-2026-003'], 'BOQ update after design change', 'Estimation', 'SA Office', 'High', '2026-09-02', 'To Do', ids.admin],
    [projectIds['P-2026-002'], 'Client approval — concept', 'Architectural', 'Saam', 'High', '2026-08-28', 'Review', ids.admin],
    [projectIds['P-2026-001'], 'Site photo documentation', 'Construction', 'Site Eng.', 'Medium', '2026-08-29', 'In Progress', ids.site],
    [projectIds['P-2026-002'], '3D render — exterior view', 'Visualization', 'AI Agent', 'Medium', '2026-09-05', 'To Do', ids.admin]
  ];
  for (const t of tasks) insertTask.run(...t);

  const insertBoq = db.prepare('INSERT INTO boq_items (project_id, category, unit, qty, rate, sort) VALUES (?,?,?,?,?,?)');
  const boq = [
    ['Earthwork & PCC', 'm³', 180, 3200, 1], ['RCC — Foundation', 'm³', 95, 18500, 2],
    ['RCC — Columns & Beams', 'm³', 65, 22000, 3], ['Reinforcement Steel', 'MT', 18.5, 98000, 4],
    ['Masonry — Brick', 'm³', 210, 6500, 5], ['Plaster & Rendering', 'm²', 1800, 320, 6],
    ['Flooring — Marble/Granite', 'm²', 450, 4200, 7], ['Doors & Windows', 'nos', 32, 28000, 8],
    ['Electrical Works', 'LS', 1, 2800000, 9], ['Plumbing & Sanitary', 'LS', 1, 1800000, 10]
  ];
  for (const [cat, unit, qty, rate, sort] of boq) {
    insertBoq.run(projectIds['P-2026-001'], cat, unit, qty, rate, sort);
  }

  const insertSupplier = db.prepare('INSERT INTO suppliers (name, contact, phone, email, address) VALUES (?,?,?,?,?)');
  const suppliers = [
    ['Jagadamba Cement', 'Ramesh', '+977-9812222221', 'sales@jagadamba.com', 'Simara'],
    ['Shree Steel Traders', 'Anil', '+977-9812222222', 'shree@example.com', 'Birgunj'],
    ['Patan Tiles & Marble', 'Bibek', '+977-9812222223', 'patan@example.com', 'Lalitpur']
  ];
  const supplierIds = {};
  for (const s of suppliers) {
    const r = insertSupplier.run(...s);
    supplierIds[s[0]] = r.lastInsertRowid;
  }

  const insertMaterial = db.prepare('INSERT INTO materials (name, category, unit, unit_cost, stock_qty, min_stock, supplier_id) VALUES (?,?,?,?,?,?,?)');
  const materials = [
    ['OPC Cement 50kg', 'Cement', 'bags', 980, 320, 80, supplierIds['Jagadamba Cement']],
    ['Steel TMT 12mm', 'Steel', 'MT', 98000, 12.5, 4, supplierIds['Shree Steel Traders']],
    ['Steel TMT 16mm', 'Steel', 'MT', 96500, 8.2, 3, supplierIds['Shree Steel Traders']],
    ['Marble Floor Tile', 'Finishing', 'm²', 4200, 96, 30, supplierIds['Patan Tiles & Marble']],
    ['Granite Slab', 'Finishing', 'm²', 5600, 42, 12, supplierIds['Patan Tiles & Marble']],
    ['Brick (Class A)', 'Masonry', 'nos', 18, 24000, 5000, null]
  ];
  for (const m of materials) insertMaterial.run(...m);

  const insertWorker = db.prepare('INSERT INTO workers (project_id, name, role, rate, phone, is_contractor_staff) VALUES (?,?,?,?,?,?)');
  const workers = [
    [projectIds['P-2026-001'], 'Ram Bdr. Magar', 'Mason', 1200, '+977-9813333331', 0],
    [projectIds['P-2026-001'], 'Sita Devi', 'Labourer', 700, '+977-9813333332', 0],
    [projectIds['P-2026-001'], 'Hari Prasad', 'Carpenter', 1500, '+977-9813333333', 0],
    [projectIds['P-2026-001'], 'Kamal Gurung', 'Helper', 650, '+977-9813333334', 1]
  ];
  const workerIds = {};
  for (const w of workers) {
    const r = insertWorker.run(...w);
    workerIds[w[2]] = r.lastInsertRowid;
  }

  const insertAttendance = db.prepare('INSERT INTO attendance (worker_id, project_id, date, hours, overtime_hours, rate, amount, status) VALUES (?,?,?,?,?,?,?,?)');
  const attRows = [
    [workerIds['Mason'], projectIds['P-2026-001'], '2026-08-20', 8, 0, 1200, 9600, 'present'],
    [workerIds['Labourer'], projectIds['P-2026-001'], '2026-08-20', 8, 1, 700, 6300, 'present'],
    [workerIds['Carpenter'], projectIds['P-2026-001'], '2026-08-20', 8, 0, 1500, 12000, 'present'],
    [workerIds['Helper'], projectIds['P-2026-001'], '2026-08-20', 8, 0, 650, 5200, 'present']
  ];
  for (const a of attRows) insertAttendance.run(...a);

  const insertContractor = db.prepare('INSERT INTO contractors (project_id, name, company, contact, work_package, contract_amount, advance, retention, deductions, paid_amount, status) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
  const contractorIds = {};
  const contractors = [
    [projectIds['P-2026-001'], 'Jivan Sapkota', 'Sapkota JV', '+977-9814444441', 'Foundation & Substructure', 6200000, 1200000, 310000, 50000, 3850000, 'Active'],
    [projectIds['P-2026-001'], 'Krishna Yadav', 'KY Construction', '+977-9814444442', 'First floor structure', 3800000, 600000, 190000, 0, 1200000, 'Active']
  ];
  for (const c of contractors) {
    const r = insertContractor.run(...c);
    contractorIds[c[1]] = r.lastInsertRowid;
  }

  const insertCpay = db.prepare('INSERT INTO contractor_payments (contractor_id, project_id, amount, date, method, note, created_by) VALUES (?,?,?,?,?,?,?)');
  insertCpay.run(contractorIds['Jivan Sapkota'], projectIds['P-2026-001'], 1200000, '2026-05-05', 'Bank', 'Advance', ids.admin);
  insertCpay.run(contractorIds['Jivan Sapkota'], projectIds['P-2026-001'], 1400000, '2026-07-02', 'Bank', 'Progress payment 1', ids.admin);
  insertCpay.run(contractorIds['Jivan Sapkota'], projectIds['P-2026-001'], 1250000, '2026-08-10', 'Cheque', 'Progress payment 2', ids.admin);

  const insertInvoice = db.prepare('INSERT INTO invoices (invoice_no, project_id, client_id, issue_date, due_date, subtotal, vat, total, paid_amount, status, notes, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
  const invoiceIds = {};
  const invoices = [
    ['INV-2026-018', projectIds['P-2026-001'], clientIds['Rajesh Sharma'], '2026-08-01', '2026-08-15', 398230, 51770, 450000, 0, 'Overdue', 'Concept design fees 30%', ids.admin],
    ['INV-2026-019', projectIds['P-2026-002'], clientIds['Sunita Devi'], '2026-08-10', '2026-08-25', 194690, 25310, 220000, 0, 'Pending', 'Schematic design fees', ids.admin],
    ['INV-2026-020', projectIds['P-2026-003'], clientIds['Royal Raghban Construction'], '2026-08-15', '2026-09-01', 336283, 43717, 380000, 0, 'Sent', 'Consultancy advance 10%', ids.admin],
    ['INV-2026-021', projectIds['P-2026-004'], clientIds['Pradeep Gupta'], '2026-08-20', '2026-09-05', 132743, 17257, 150000, 150000, 'Paid', 'Booking advance', ids.admin]
  ];
  for (const i of invoices) {
    const r = insertInvoice.run(...i);
    invoiceIds[i[0]] = r.lastInsertRowid;
  }

  const insertItem = db.prepare('INSERT INTO invoice_items (invoice_id, description, qty, unit, rate, amount) VALUES (?,?,?,?,?,?)');
  insertItem.run(invoiceIds['INV-2026-018'], 'Concept design fees — ROSAN Residence (30% of design fee)', 1, 'LS', 398230, 398230);
  insertItem.run(invoiceIds['INV-2026-019'], 'Schematic design fees — Janaki Villa', 1, 'LS', 194690, 194690);
  insertItem.run(invoiceIds['INV-2026-020'], 'Consultancy advance 10% — Mahottari Commercial', 1, 'LS', 336283, 336283);
  insertItem.run(invoiceIds['INV-2026-021'], 'Booking advance — Birgunj Bungalow', 1, 'LS', 132743, 132743);

  const insertPayment = db.prepare('INSERT INTO payments (invoice_id, project_id, direction, amount, date, method, reference, note, created_by) VALUES (?,?,?,?,?,?,?,?,?)');
  insertPayment.run(invoiceIds['INV-2026-021'], projectIds['P-2026-004'], 'received', 150000, '2026-08-22', 'Bank', 'NEFT 884123', 'Full payment', ids.admin);

  const insertExpense = db.prepare('INSERT INTO expenses (project_id, category, amount, date, payment_method, description, created_by) VALUES (?,?,?,?,?,?,?)');
  const expenses = [
    [projectIds['P-2026-001'], 'Transport', 45000, '2026-08-12', 'Cash', 'Steel transport to site', ids.admin],
    [projectIds['P-2026-001'], 'Site Expenses', 18500, '2026-08-15', 'Cash', 'Site office consumables', ids.site],
    [projectIds['P-2026-001'], 'Material', 580000, '2026-08-05', 'Bank', 'Cement purchase — 600 bags', ids.admin],
    [projectIds['P-2026-003'], 'Office', 22000, '2026-08-18', 'Bank', 'Survey equipment hire', ids.admin]
  ];
  for (const e of expenses) insertExpense.run(...e);

  const insertProvider = db.prepare('INSERT INTO ai_providers (name, provider, base_url, model, capability, enabled, monthly_limit) VALUES (?,?,?,?,?,?,?)');
  const providers = [
    ['OpenAI GPT-4o', 'openai', 'https://api.openai.com/v1', 'gpt-4o', 'text', 0, 0],
    ['Claude Sonnet', 'anthropic', 'https://api.anthropic.com/v1', 'claude-sonnet-4-20250514', 'text', 0, 0],
    ['Gemini Pro', 'gemini', 'https://generativelanguage.googleapis.com/v1beta', 'gemini-2.0-flash', 'text', 0, 0]
  ];
  for (const p of providers) insertProvider.run(...p);

  const insertAgent = db.prepare('INSERT INTO ai_agents (name, description, status, approval_required, capability) VALUES (?,?,?,?,?)');
  const agents = [
    ['Site Analysis Agent', 'Orientation · Sun · Wind · Access', 'active', 0, 'analysis'],
    ['Architect Agent', 'Design review · Compliance check', 'active', 1, 'design'],
    ['BOQ Agent', 'Quantity takeoff · Rate analysis', 'active', 1, 'boq'],
    ['Visualization Agent', 'Render analysis · Post-production', 'idle', 0, 'vision'],
    ['Finance Assistant', 'Invoice tracking · Payments', 'active', 1, 'finance'],
    ['Marketing Agent', 'Campaign · Caption · Schedule', 'idle', 1, 'marketing'],
    ['Document Controller', 'Revision management · Approval', 'active', 0, 'documents'],
    ['Construction Agent', 'RFI · QA/QC · Progress tracking', 'active', 0, 'construction'],
    ['Interior Agent', 'Furniture · Colour · Material', 'idle', 1, 'interior'],
    ['Structural Coord. Agent', 'Coordination · Clash detection', 'idle', 1, 'engineering'],
    ['MEP Agent', 'Electrical · Plumbing · HVAC', 'idle', 1, 'engineering'],
    ['Material Agent', 'Sourcing · Specification · Approval', 'active', 1, 'materials']
  ];
  for (const a of agents) insertAgent.run(...a);

  const insertSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?,?)');
  const settings = {
    company: JSON.stringify({ name: 'SAAM Architect Pvt. Ltd.', logoText: 'SAAM', address: 'Janakpurdham, Dhanusha, Nepal', phone: '+977-41-520000', email: 'office@saamarchitect.com', pan: '605221364', vatNo: '605221364', tagline: 'Architecture with Precision' }),
    financial: JSON.stringify({ currency: 'NPR', vatRate: 13, invoicePrefix: 'INV', invoiceNext: 22 }),
    document: JSON.stringify({ letterhead: true, footerNote: 'This document is the property of SAAM Architect Pvt. Ltd. and is subject to confidentiality.' }),
    storage: JSON.stringify({ mode: 'local', backupEnabled: true, backupDir: './data/backups' }),
    notifications: JSON.stringify({ emailEnabled: false, systemEnabled: true })
  };
  for (const [k, v] of Object.entries(settings)) insertSetting.run(k, v);

  const insertAudit = db.prepare('INSERT INTO audit_log (user_id, user_name, action, category, project_id, entity_type, entity_id, details) VALUES (?,?,?,?,?,?,?,?)');
  insertAudit.run(ids.admin, 'Saam Architect', 'system.seeded', 'system', null, 'system', 'seed', 'Initial database seeded with demo workspace');

  const insertNotify = db.prepare('INSERT INTO notifications (user_id, message, type, link) VALUES (?,?,?,?)');
  insertNotify.run(ids.admin, 'Welcome to SAAM Architect Project OS. Workspace is ready.', 'success', '/dashboard');

  return true;
}
