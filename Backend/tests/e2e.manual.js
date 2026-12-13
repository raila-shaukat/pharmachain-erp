// Manual end-to-end check against a RUNNING server:  node tests/e2e.manual.js
// (uses the seeded demo accounts; creates and removes its own temporary records)
const axios = require('axios');
const BASE = process.env.BASE || 'http://localhost:3000/api';
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) { pass++; console.log('  ok  ', name); } else { fail++; console.log('  FAIL', name, extra || ''); } }
const call = async (method, url, token, data, opts = {}) => {
  try {
    const r = await axios({ method, url: BASE + url, data, headers: token ? { Authorization: `Bearer ${token}` } : {}, validateStatus: () => true, ...opts });
    return r;
  } catch (e) { return { status: 0, data: { error: e.message } }; }
};
const login = async (email, password) => (await call('post', '/auth/login', null, { email, password })).data.token;
const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`; };

(async () => {
  const SA = await login('superadmin@pharmacychain.com', 'SuperAdmin123!');
  const BA1 = await login('branchadmin1@pharmacychain.com', 'BranchAdmin123!');
  const U1 = await login('user1@pharmacychain.com', 'User123!');
  ok('logins work', SA && BA1 && U1);

  console.log('Branches CRUD');
  let r = await call('post', '/branches', SA, { name: 'Test Branch X', city: 'Quetta', phone: '081-5555555' });
  ok('create branch', r.status === 201); const bid = r.data.id;
  r = await call('put', `/branches/${bid}`, SA, { city: 'Peshawar' });
  ok('update branch', r.status === 200);
  r = await call('get', '/branches', SA); ok('branch city updated', r.data.branches.find((b) => b.id === bid)?.city === 'Peshawar');
  r = await call('put', `/branches/${bid}`, BA1, { city: 'x' }); ok('branch admin cannot edit branch (403)', r.status === 403);

  console.log('Medicines CRUD');
  r = await call('post', '/medicines', BA1, { name: 'TestMed', category: 'Test', unit_price: 10, requires_prescription: false });
  ok('create medicine', r.status === 201); const mid = r.data.id;
  r = await call('post', '/medicines', BA1, { name: 'TestMed', category: 'Test', unit_price: 10 }); ok('duplicate medicine 409', r.status === 409);
  r = await call('put', `/medicines/${mid}`, BA1, { unit_price: 12.5, requires_prescription: true }); ok('update medicine', r.status === 200);
  r = await call('get', '/medicines', U1); const med = r.data.medicines.find((m) => m.id === mid); ok('medicine price updated', Number(med.unit_price) === 12.5 && med.requires_prescription === 1);
  r = await call('post', '/medicines', U1, { name: 'Z', unit_price: 1 }); ok('cashier cannot create medicine', r.status === 403);

  console.log('Suppliers + Customers CRUD');
  r = await call('post', '/suppliers', BA1, { name: 'TestSup', contact: '0300-1112223' }); ok('create supplier', r.status === 201); const sid = r.data.id;
  r = await call('put', `/suppliers/${sid}`, BA1, { contact: '0311-1112223' }); ok('update supplier', r.status === 200);
  r = await call('post', '/customers', U1, { name: 'Ali', phone: '0300-1111111' }); ok('cashier creates customer', r.status === 201); const cid = r.data.id;
  r = await call('put', `/customers/${cid}`, U1, { name: 'Ali Khan' }); ok('cashier updates customer', r.status === 200);
  r = await call('delete', `/customers/${cid}`, U1); ok('cashier cannot delete customer', r.status === 403);
  r = await call('get', '/customers', U1); ok('cashier sees own customers', r.data.customers.some((c) => c.id === cid && c.name === 'Ali Khan'));

  console.log('Phone number rules');
  r = await call('post', '/customers', U1, { name: 'Bad Phone', phone: '030012345678' }); ok('12-digit mobile rejected', r.status === 400, JSON.stringify(r.data));
  r = await call('post', '/customers', U1, { name: 'Bad Phone', phone: '0300123456' }); ok('10-digit mobile rejected', r.status === 400);
  r = await call('post', '/customers', U1, { name: 'Bad Phone', phone: '12345678901' }); ok('non-03 number rejected', r.status === 400);
  r = await call('post', '/customers', U1, { name: 'Plus92', phone: '+92 300 7654321' }); ok('+92 mobile accepted', r.status === 201);
  r = await call('get', '/customers', U1); ok('stored tidy as 0300-7654321', r.data.customers.some((c) => c.phone === '0300-7654321'));
  r = await call('put', `/customers/${cid}`, U1, { phone: '03001234567890' }); ok('update with 14 digits rejected', r.status === 400);
  r = await call('post', '/branches', SA, { name: 'Bad Phone Branch', city: 'X', phone: '0511234567890123' }); ok('long branch phone rejected', r.status === 400);
  r = await call('post', '/suppliers', BA1, { name: 'Bad Sup', contact: '0300123456789' }); ok('bad supplier phone rejected', r.status === 400);
  r = await call('post', '/suppliers', BA1, { name: 'Email Sup', contact: 'sales@x.com' }); ok('supplier email contact allowed', r.status === 201);

  console.log('Stock + date rules');
  r = await call('post', '/stock', BA1, { medicine_id: mid, quantity: 50, batch_no: 'T1', expiry_date: d(-1) }); ok('past expiry rejected', r.status === 400, JSON.stringify(r.data));
  r = await call('post', '/stock', BA1, { medicine_id: mid, quantity: 50, batch_no: 'T1', expiry_date: d(100) }); ok('add stock', r.status === 201); const stid = r.data.id;
  r = await call('put', `/stock/${stid}`, BA1, { quantity: 60 }); ok('update stock', r.status === 200);

  console.log('Purchase order lifecycle');
  r = await call('post', '/purchase-orders', BA1, { supplier_id: sid, items: [{ medicine_id: mid, quantity: 10, unit_cost: 5 }] }); ok('create PO', r.status === 201); const po = r.data.id;
  r = await call('put', `/purchase-orders/${po}`, BA1, { items: [{ medicine_id: mid, quantity: 20, unit_cost: 6 }] }); ok('edit pending PO', r.status === 200);
  r = await call('get', '/purchase-orders', BA1); const poRow = r.data.purchase_orders.find((p) => p.id === po); ok('PO total = 120', Number(poRow.total_amount) === 120 && poRow.items.length === 1, JSON.stringify(poRow));
  r = await call('post', `/purchase-orders/${po}/receive`, BA1, { expiry_date: d(-2) }); ok('receive with past expiry rejected', r.status === 400);
  r = await call('post', `/purchase-orders/${po}/receive`, BA1, { expiry_date: d(200) }); ok('receive PO', r.status === 200);
  r = await call('post', `/purchase-orders/${po}/receive`, BA1, {}); ok('double receive rejected', r.status === 400);
  r = await call('delete', `/purchase-orders/${po}`, BA1); ok('received PO cannot be deleted', r.status === 400);
  r = await call('post', '/purchase-orders', BA1, { supplier_id: sid, items: [{ medicine_id: mid, quantity: 1, unit_cost: 1 }] }); const po2 = r.data.id;
  r = await call('post', `/purchase-orders/${po2}/cancel`, BA1); ok('cancel PO', r.status === 200);
  r = await call('delete', `/purchase-orders/${po2}`, BA1); ok('delete cancelled PO', r.status === 200);

  console.log('Sales + void');
  const stockQty = async () => (await call('get', '/stock', BA1)).data.stock.filter((s) => s.medicine_id === mid).reduce((a, s) => a + s.quantity, 0);
  const before = await stockQty(); // 60 + 20
  r = await call('post', '/sales', U1, { customer_id: cid, items: [{ medicine_id: mid, quantity: 70 }] }); ok('sale ok', r.status === 201, JSON.stringify(r.data)); const sale = r.data.sale_id;
  ok('sale total uses DB price 12.5*70=875', r.data.total_amount === 875, r.data.total_amount);
  ok('stock reduced', (await stockQty()) === before - 70);
  r = await call('post', '/sales', U1, { items: [{ medicine_id: mid, quantity: 999 }] }); ok('oversell rejected', r.status === 400);
  r = await call('delete', `/sales/${sale}`, U1); ok('cashier cannot void', r.status === 403);
  r = await call('delete', `/sales/${sale}`, BA1); ok('void sale', r.status === 200);
  ok('stock restored after void', (await stockQty()) === before);

  console.log('Stock transfer (batch/expiry preserved)');
  const BR2 = (await call('get', '/branches', SA)).data.branches.find((b) => b.name.includes('Islamabad')).id;
  r = await call('post', '/stock-transfers', BA1, { to_branch_id: BR2, medicine_id: mid, quantity: 15 }); ok('request transfer', r.status === 201); const tr = r.data.id;
  r = await call('put', `/stock-transfers/${tr}`, BA1, { quantity: 10 }); ok('edit pending transfer', r.status === 200);
  r = await call('post', `/stock-transfers/${tr}/approve`, BA1); ok('approve transfer', r.status === 200, JSON.stringify(r.data));
  r = await call('get', '/stock', SA); const dest = r.data.stock.filter((s) => s.branch_id === BR2 && s.medicine_id === mid);
  ok('destination got batch + expiry', dest.length > 0 && dest.every((s) => s.expiry_date), JSON.stringify(dest));
  r = await call('post', '/stock-transfers', BA1, { to_branch_id: BR2, medicine_id: mid, quantity: 5 }); const tr2 = r.data.id;
  r = await call('post', `/stock-transfers/${tr2}/reject`, BA1); ok('reject transfer', r.status === 200);
  r = await call('delete', `/stock-transfers/${tr2}`, BA1); ok('delete rejected transfer', r.status === 200);
  r = await call('delete', `/stock-transfers/${tr}`, BA1); ok('completed transfer cannot be deleted', r.status === 400);

  console.log('Finance CRUD');
  r = await call('post', '/finance', BA1, { category: 'Rent', amount: 5000, description: 'x', record_date: d(1) }); ok('future finance date rejected', r.status === 400);
  r = await call('post', '/finance', BA1, { category: 'Rent', amount: 5000, description: 'x', record_date: d(-3) }); ok('create finance', r.status === 201); const fid = r.data.id;
  r = await call('put', `/finance/${fid}`, BA1, { amount: 5500 }); ok('update finance', r.status === 200);
  r = await call('delete', `/finance/${fid}`, BA1); ok('delete finance', r.status === 200);

  console.log('Users CRUD');
  const email = `tmp${Date.now()}@pharmacychain.com`;
  r = await call('post', '/auth/register', BA1, { name: 'Tmp Cashier', email, password: 'Passw0rd!', role: 'USER' }); ok('branch admin creates cashier', r.status === 201); const uid = r.data.id;
  r = await call('put', `/users/${uid}`, BA1, { name: 'Tmp Renamed' }); ok('update user', r.status === 200);
  r = await call('put', `/users/${uid}`, BA1, { is_active: false }); ok('deactivate user', r.status === 200);
  r = await call('post', '/auth/login', null, { email, password: 'Passw0rd!' }); ok('deactivated user cannot log in', r.status === 403);
  r = await call('delete', `/users/${uid}`, BA1); ok('delete user', r.status === 200);
  r = await call('delete', '/users/1', BA1); ok('cannot delete other roles', r.status === 403 || r.status === 404);

  console.log('Audit logs + reports + dates');
  r = await call('get', `/audit-logs?start=${d(1)}`, SA); ok('audit: future start rejected', r.status === 400);
  r = await call('get', `/audit-logs?start=${d(-1)}&end=${d(-5)}`, SA); ok('audit: end before start rejected', r.status === 400);
  r = await call('get', `/audit-logs?start=${d(-1)}&end=${d(0)}`, SA); ok('audit: valid range ok', r.status === 200 && r.data.logs.length > 0);
  r = await call('get', `/audit-logs/export?start=${d(-1)}&end=${d(0)}`, SA, null, { responseType: 'text' }); ok('audit CSV export', r.status === 200 && String(r.headers['content-type']).includes('text/csv') && r.data.includes('Log ID'));
  r = await call('get', '/audit-logs', BA1); ok('branch admin cannot read audit logs', r.status === 403);
  for (const t of ['sales', 'finance', 'inventory', 'transfers', 'purchase-orders']) {
    r = await call('get', `/reports/${t}?format=csv`, BA1, null, { responseType: 'text' }); ok(`report csv: ${t}`, r.status === 200 && r.data.length > 5, r.status);
  }
  r = await call('get', `/reports/sales?end=${d(2)}`, SA); ok('report future end rejected', r.status === 400);

  console.log('Dynamic modules');
  r = await call('post', '/modules', SA, { name: 'Doctors Directory', icon: 'Stethoscope', description: 'Referring doctors', allowed_roles: ['BRANCH_ADMIN'], branch_scoped: true,
    fields: [{ label: 'Doctor Name', type: 'text', required: true }, { label: 'Speciality', type: 'select', options: ['GP', 'Cardio'], required: true }, { label: 'Fee', type: 'number' }, { label: 'Joined On', type: 'date', date_rule: 'not_future' }] });
  ok('create module', r.status === 201, JSON.stringify(r.data)); const modId = r.data.id;
  r = await call('post', '/modules', BA1, { name: 'Hack', fields: [{ label: 'a', type: 'text' }] }); ok('branch admin cannot create module', r.status === 403);
  r = await call('get', '/modules', BA1); ok('branch admin sees allowed module', r.data.modules.some((m) => m.id === modId));
  r = await call('get', '/modules', U1); ok('cashier does not see restricted module', !r.data.modules.some((m) => m.id === modId));
  r = await call('post', `/modules/${modId}/records`, U1, { data: {} }); ok('cashier blocked from module records', r.status === 403);
  r = await call('post', `/modules/${modId}/records`, BA1, { data: { doctor_name: 'Dr A', speciality: 'Neuro' } }); ok('invalid select rejected', r.status === 400);
  r = await call('post', `/modules/${modId}/records`, BA1, { data: { doctor_name: 'Dr A', speciality: 'GP', joined_on: d(3) } }); ok('future date rule enforced', r.status === 400);
  r = await call('post', `/modules/${modId}/records`, BA1, { data: { doctor_name: 'Dr A', speciality: 'GP', fee: 1500, joined_on: d(-30) } }); ok('create record', r.status === 201, JSON.stringify(r.data)); const rec = r.data.id;
  r = await call('put', `/modules/${modId}/records/${rec}`, BA1, { data: { doctor_name: 'Dr A Updated', speciality: 'Cardio', fee: 2000 } }); ok('update record', r.status === 200);
  r = await call('get', `/modules/${modId}/records`, BA1); ok('list record (data parsed)', r.data.records[0]?.data?.doctor_name === 'Dr A Updated' && r.data.records[0].branch_id === 1, JSON.stringify(r.data.records[0]));
  r = await call('get', `/modules/${modId}/records`, SA); ok('super admin sees all', r.status === 200 && r.data.records.length === 1);
  r = await call('get', `/modules/${modId}/records/export`, BA1, null, { responseType: 'text' }); ok('module CSV export', r.status === 200 && r.data.includes('Doctor Name'));
  r = await call('delete', `/modules/${modId}/records/${rec}`, BA1); ok('delete record', r.status === 200);
  r = await call('put', `/modules/${modId}`, SA, { name: 'Doctors Directory', fields: [{ label: 'Doctor Name', type: 'text' }], allowed_roles: ['BRANCH_ADMIN', 'USER'] }); ok('update module', r.status === 200);
  r = await call('delete', `/modules/${modId}`, SA); ok('delete module', r.status === 200);

  console.log('Backup / restore');
  r = await call('post', '/backup/run', SA); ok('backup run', r.status === 200, JSON.stringify(r.data));
  r = await call('get', '/backup', SA); const name = r.data.backups[0]; ok('backup listed', !!name);
  const beforeCount = (await call('get', '/medicines', SA)).data.medicines.length;
  r = await call('post', '/medicines', SA, { name: 'AfterBackupMed', category: 'T', unit_price: 1 });
  r = await call('post', `/backup/restore/${name}`, SA); ok('restore', r.status === 200, JSON.stringify(r.data));
  const afterCount = (await call('get', '/medicines', SA)).data.medicines.length;
  ok('restore rolled data back', afterCount === beforeCount);
  r = await call('get', '/audit-logs?limit=5', SA); ok('audit logs survive restore', r.data.logs.length > 0);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
