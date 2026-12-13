// Dynamic modules: the Super Admin designs a new module (name, icon, fields, who can use it).
// It then appears in the sidebar and gets a full Create / Read / Update / Delete screen
// automatically - no code changes needed.
const { query } = require('../config/db');
const { logAction } = require('../utils/auditLogger');
const { sendCSV } = require('../utils/csv');
const { isValidDateStr, todayStr } = require('../utils/dates');
const { checkAnyPhone } = require('../utils/phone');
const { handler, HttpError, toId, str, writeBranch } = require('../utils/http');

const FIELD_TYPES = ['text', 'textarea', 'number', 'date', 'select', 'checkbox', 'email', 'phone'];
const DATE_RULES = ['any', 'not_future', 'not_past'];
const ROLES = ['SUPER_ADMIN', 'BRANCH_ADMIN', 'USER'];
// Must match ICON_OPTIONS in the React app (src/utils/moduleIcons.ts).
const ICONS = ['Boxes', 'Package', 'Pill', 'Stethoscope', 'HeartPulse', 'Syringe', 'Truck', 'Users',
  'ClipboardList', 'FileText', 'Wallet', 'Building2', 'CalendarDays', 'Tag', 'ShieldCheck',
  'Thermometer', 'Microscope', 'Receipt', 'Star', 'Bell'];

function parseJson(value, fallback) {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string') {
    try { return JSON.parse(value); } catch (e) { return fallback; }
  }
  return value; // MySQL returns JSON columns already parsed; MariaDB returns text
}

function slugify(text) {
  return String(text).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'module';
}

function fieldKey(label) {
  return String(label).toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'field';
}

function presentModule(row) {
  return {
    id: row.id, name: row.name, slug: row.slug, description: row.description, icon: row.icon,
    fields: parseJson(row.fields, []),
    allowed_roles: String(row.allowed_roles || '').split(',').filter(Boolean),
    branch_scoped: Boolean(row.branch_scoped), is_active: Boolean(row.is_active),
    created_at: row.created_at, updated_at: row.updated_at,
  };
}

function readDefinition(body) {
  const name = str(body.name, 100);
  if (!name || name.length < 2) throw new HttpError(400, 'Module name is required (at least 2 characters)');
  const icon = ICONS.includes(body.icon) ? body.icon : 'Boxes';
  const description = str(body.description, 255);

  if (!Array.isArray(body.fields) || body.fields.length === 0) throw new HttpError(400, 'Add at least one field to the module');
  if (body.fields.length > 30) throw new HttpError(400, 'A module can have at most 30 fields');
  const used = new Set();
  const fields = body.fields.map((f, idx) => {
    const label = str(f.label, 60);
    if (!label) throw new HttpError(400, `Field ${idx + 1} needs a label`);
    const type = FIELD_TYPES.includes(f.type) ? f.type : null;
    if (!type) throw new HttpError(400, `Field "${label}" has an invalid type`);
    let key = str(f.key, 40) ? fieldKey(f.key) : fieldKey(label);
    let n = 2;
    const base = key;
    while (used.has(key)) key = `${base}_${n++}`;
    used.add(key);
    const field = { key, label, type, required: Boolean(f.required) };
    if (type === 'select') {
      const options = (Array.isArray(f.options) ? f.options : []).map((o) => str(o, 60)).filter(Boolean);
      if (!options.length) throw new HttpError(400, `Dropdown field "${label}" needs at least one option`);
      field.options = [...new Set(options)];
    }
    if (type === 'date') field.date_rule = DATE_RULES.includes(f.date_rule) ? f.date_rule : 'any';
    return field;
  });

  let roles = (Array.isArray(body.allowed_roles) ? body.allowed_roles : []).filter((r) => ROLES.includes(r));
  roles = [...new Set(['SUPER_ADMIN', ...roles])]; // Super Admin always has access
  return {
    name, icon, description, fields, roles: roles.join(','),
    branchScoped: body.branch_scoped === undefined ? 1 : (body.branch_scoped ? 1 : 0),
    isActive: body.is_active === undefined ? 1 : (body.is_active ? 1 : 0),
  };
}

function canUse(user, module) {
  return user.role === 'SUPER_ADMIN' || module.allowed_roles.includes(user.role);
}

async function loadModule(req, { requireActive = true } = {}) {
  const id = toId(req.params.id);
  if (!id) throw new HttpError(400, 'Invalid module id');
  const rows = await query('SELECT * FROM custom_modules WHERE id = ?', [id]);
  if (!rows.length) throw new HttpError(404, 'Module not found');
  const module = presentModule(rows[0]);
  if (!canUse(req.user, module)) throw new HttpError(403, 'Your role does not have access to this module');
  if (requireActive && !module.is_active && req.user.role !== 'SUPER_ADMIN') throw new HttpError(403, 'This module is switched off');
  return module;
}

// ---------- module definitions (design time) ----------

// Everyone gets the list of modules THEY may open (used for the sidebar).
// Super Admin can pass ?all=1 to also see switched-off modules while managing them.
const listModules = handler(async (req, res) => {
  const rows = await query(`SELECT m.*, (SELECT COUNT(*) FROM custom_module_records r WHERE r.module_id = m.id) AS record_count
                            FROM custom_modules m ORDER BY m.name`);
  let modules = rows.map((r) => ({ ...presentModule(r), record_count: Number(r.record_count) }));
  const manageAll = req.user.role === 'SUPER_ADMIN' && req.query.all === '1';
  if (!manageAll) modules = modules.filter((m) => m.is_active && canUse(req.user, m));
  res.json({ success: true, modules });
});

const createModule = handler(async (req, res) => {
  const def = readDefinition(req.body);
  const dup = await query('SELECT id FROM custom_modules WHERE LOWER(name) = LOWER(?)', [def.name]);
  if (dup.length) throw new HttpError(409, 'A module with this name already exists');
  let slug = slugify(def.name);
  const base = slug;
  let n = 2;
  while ((await query('SELECT id FROM custom_modules WHERE slug = ?', [slug])).length) slug = `${base}-${n++}`;

  const result = await query(
    `INSERT INTO custom_modules (name, slug, description, icon, fields, allowed_roles, branch_scoped, is_active, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [def.name, slug, def.description, def.icon, JSON.stringify(def.fields), def.roles, def.branchScoped, def.isActive, req.user.id]
  );
  await logAction({ userId: req.user.id, action: 'CREATE_MODULE', tableName: 'custom_modules', recordId: result.insertId, details: def.name, ipAddress: req.ip });
  res.status(201).json({ success: true, id: result.insertId, slug });
});

const updateModule = handler(async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw new HttpError(400, 'Invalid module id');
  const existing = await query('SELECT id FROM custom_modules WHERE id = ?', [id]);
  if (!existing.length) throw new HttpError(404, 'Module not found');
  const def = readDefinition(req.body);
  const dup = await query('SELECT id FROM custom_modules WHERE LOWER(name) = LOWER(?) AND id <> ?', [def.name, id]);
  if (dup.length) throw new HttpError(409, 'Another module already uses this name');
  await query(
    `UPDATE custom_modules SET name = ?, description = ?, icon = ?, fields = ?, allowed_roles = ?, branch_scoped = ?, is_active = ?
     WHERE id = ?`,
    [def.name, def.description, def.icon, JSON.stringify(def.fields), def.roles, def.branchScoped, def.isActive, id]
  );
  await logAction({ userId: req.user.id, action: 'UPDATE_MODULE', tableName: 'custom_modules', recordId: id, details: def.name, ipAddress: req.ip });
  res.json({ success: true });
});

const deleteModule = handler(async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw new HttpError(400, 'Invalid module id');
  const rows = await query('SELECT name FROM custom_modules WHERE id = ?', [id]);
  if (!rows.length) throw new HttpError(404, 'Module not found');
  await query('DELETE FROM custom_modules WHERE id = ?', [id]); // its records are removed by ON DELETE CASCADE
  await logAction({ userId: req.user.id, action: 'DELETE_MODULE', tableName: 'custom_modules', recordId: id, details: rows[0].name, ipAddress: req.ip });
  res.json({ success: true });
});

// ---------- records (run time) ----------

function cleanData(module, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new HttpError(400, 'data object is required');
  const out = {};
  for (const f of module.fields) {
    let v = input[f.key];
    const empty = v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
    if (f.type === 'checkbox') { out[f.key] = Boolean(v); continue; }
    if (empty) {
      if (f.required) throw new HttpError(400, `"${f.label}" is required`);
      out[f.key] = null;
      continue;
    }
    switch (f.type) {
      case 'number': {
        const n = Number(v);
        if (!Number.isFinite(n)) throw new HttpError(400, `"${f.label}" must be a number`);
        out[f.key] = n;
        break;
      }
      case 'date': {
        const d = String(v).slice(0, 10);
        if (!isValidDateStr(d)) throw new HttpError(400, `"${f.label}" is not a valid date`);
        if (f.date_rule === 'not_future' && d > todayStr()) throw new HttpError(400, `"${f.label}" cannot be in the future`);
        if (f.date_rule === 'not_past' && d < todayStr()) throw new HttpError(400, `"${f.label}" cannot be in the past`);
        out[f.key] = d;
        break;
      }
      case 'select':
        if (!f.options.includes(String(v))) throw new HttpError(400, `"${f.label}" must be one of: ${f.options.join(', ')}`);
        out[f.key] = String(v);
        break;
      case 'email':
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim())) throw new HttpError(400, `"${f.label}" must be a valid email`);
        out[f.key] = String(v).trim().slice(0, 150);
        break;
      case 'phone':
      {
        const checked = checkAnyPhone(v);
        if (checked.error) throw new HttpError(400, `"${f.label}": ${checked.error}`);
        out[f.key] = checked.value;
        break;
      }
      case 'textarea':
        out[f.key] = String(v).slice(0, 2000);
        break;
      default:
        out[f.key] = String(v).slice(0, 500);
    }
  }
  return out;
}

function presentRecord(r) {
  return { id: r.id, branch_id: r.branch_id, branch_name: r.branch_name, data: parseJson(r.data, {}), created_by: r.created_by, created_at: r.created_at, updated_at: r.updated_at };
}

async function fetchRecords(req, module) {
  const where = ['r.module_id = ?'];
  const params = [module.id];
  if (module.branch_scoped) {
    const branchId = req.user.role === 'SUPER_ADMIN' ? toId(req.query.branch_id) : toId(req.user.branch_id);
    if (req.user.role !== 'SUPER_ADMIN' && !branchId) return [];
    if (branchId) { where.push('r.branch_id = ?'); params.push(branchId); }
  }
  const rows = await query(
    `SELECT r.*, b.name AS branch_name FROM custom_module_records r
     LEFT JOIN branches b ON b.id = r.branch_id WHERE ${where.join(' AND ')} ORDER BY r.id DESC LIMIT 5000`,
    params
  );
  return rows.map(presentRecord);
}

const getModule = handler(async (req, res) => {
  res.json({ success: true, module: await loadModule(req) });
});

const listRecords = handler(async (req, res) => {
  const module = await loadModule(req);
  res.json({ success: true, module, records: await fetchRecords(req, module) });
});

const createRecord = handler(async (req, res) => {
  const module = await loadModule(req);
  const data = cleanData(module, req.body.data);
  let branchId = null;
  if (module.branch_scoped) {
    branchId = writeBranch(req);
    if (!branchId) throw new HttpError(400, 'branch_id is required');
    const b = await query('SELECT id FROM branches WHERE id = ?', [branchId]);
    if (!b.length) throw new HttpError(400, 'Selected branch does not exist');
  }
  const result = await query(
    'INSERT INTO custom_module_records (module_id, branch_id, data, created_by) VALUES (?, ?, ?, ?)',
    [module.id, branchId, JSON.stringify(data), req.user.id]
  );
  await logAction({ userId: req.user.id, branchId: req.user.branch_id, action: 'CREATE_MODULE_RECORD', tableName: `module:${module.slug}`, recordId: result.insertId, ipAddress: req.ip });
  res.status(201).json({ success: true, id: result.insertId });
});

async function loadRecord(req, module) {
  const rid = toId(req.params.rid);
  if (!rid) throw new HttpError(400, 'Invalid record id');
  const rows = await query('SELECT * FROM custom_module_records WHERE id = ? AND module_id = ?', [rid, module.id]);
  if (!rows.length) throw new HttpError(404, 'Record not found');
  if (module.branch_scoped && req.user.role !== 'SUPER_ADMIN' && Number(rows[0].branch_id) !== Number(req.user.branch_id)) {
    throw new HttpError(403, 'You can only access records of your own branch.');
  }
  return rows[0];
}

const updateRecord = handler(async (req, res) => {
  const module = await loadModule(req);
  const rec = await loadRecord(req, module);
  const data = cleanData(module, req.body.data);
  await query('UPDATE custom_module_records SET data = ? WHERE id = ?', [JSON.stringify(data), rec.id]);
  await logAction({ userId: req.user.id, branchId: req.user.branch_id, action: 'UPDATE_MODULE_RECORD', tableName: `module:${module.slug}`, recordId: rec.id, ipAddress: req.ip });
  res.json({ success: true });
});

const deleteRecord = handler(async (req, res) => {
  const module = await loadModule(req);
  if (req.user.role === 'USER') throw new HttpError(403, 'Only Branch Admin or Super Admin can delete records');
  const rec = await loadRecord(req, module);
  await query('DELETE FROM custom_module_records WHERE id = ?', [rec.id]);
  await logAction({ userId: req.user.id, branchId: req.user.branch_id, action: 'DELETE_MODULE_RECORD', tableName: `module:${module.slug}`, recordId: rec.id, ipAddress: req.ip });
  res.json({ success: true });
});

const exportRecords = handler(async (req, res) => {
  const module = await loadModule(req);
  const records = await fetchRecords(req, module);
  const columns = [
    { key: '__id', label: 'ID' },
    ...(module.branch_scoped ? [{ key: '__branch', label: 'Branch' }] : []),
    ...module.fields.map((f) => ({ key: f.key, label: f.label })),
    { key: '__created', label: 'Created (UTC)' },
  ];
  const rows = records.map((r) => ({ __id: r.id, __branch: r.branch_name || '', __created: r.created_at, ...r.data }));
  sendCSV(res, `${module.slug}-${new Date().toISOString().slice(0, 10)}.csv`, columns, rows);
});

module.exports = {
  listModules, createModule, updateModule, deleteModule, getModule,
  listRecords, createRecord, updateRecord, deleteRecord, exportRecords,
};
