// Loads a realistic set of DUMMY data so every module can be tested:
//   npm run seed:demo
// Run "npm run setup" first (it creates the tables and the login accounts).
// Safe to run twice: it stops if the demo data is already there.
require('dotenv').config();
const { initPool, query, withTransaction, closePool } = require('../config/db');
const { takeFromStock } = require('../utils/stockHelpers');

function dayStr(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function daysAgo(n, hour = 11) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setUTCHours(hour, 15, 0, 0);
  return d;
}

const MEDICINES = [
  ['Calpol 120mg Syrup', 'Analgesic', 180, 0],
  ['Paracetamol 500mg Strip', 'Analgesic', 20, 0],
  ['Amoxil 500mg', 'Antibiotic', 260, 1],
  ['Flagyl 400mg', 'Antibiotic', 95, 1],
  ['Ciproxin 500mg', 'Antibiotic', 310, 1],
  ['Risek 20mg', 'Antacid', 210, 0],
  ['Gaviscon Liquid', 'Antacid', 340, 0],
  ['Loratadine 10mg', 'Antihistamine', 75, 0],
  ['Ventolin Inhaler', 'Respiratory', 650, 1],
  ['Glucophage 500mg', 'Diabetes', 120, 1],
  ['Insulin Mixtard 30', 'Diabetes', 1450, 1],
  ['Concor 5mg', 'Heart', 430, 1],
  ['Vitamin C 1000mg', 'Vitamins', 380, 0],
  ['Surbex Z', 'Vitamins', 295, 0],
  ['ORS Sachet', 'Rehydration', 35, 0],
  ['Dettol Antiseptic 250ml', 'First Aid', 310, 0],
];
const SUPPLIERS = [
  ['Getz Pharma', '021-111-438-901'],
  ['Searle Pakistan', '042-111-737-253'],
  ['Abbott Laboratories', '021-111-222-688'],
  ['Hilton Pharma', '021-111-445-866'],
];
const CUSTOMER_NAMES = ['Ahmed Khan', 'Sara Malik', 'Bilal Hussain', 'Ayesha Noor', 'Usman Tariq', 'Fatima Zahra'];

async function run() {
  await initPool();

  if ((await query(`SELECT id FROM medicines WHERE name = 'Calpol 120mg Syrup'`)).length) {
    console.log('Demo data is already loaded - nothing to do.');
    return;
  }
  const branches = await query('SELECT id, name FROM branches ORDER BY id');
  if (branches.length < 3) throw new Error('Run "npm run setup" first (branches / demo users are missing).');

  // ---- medicines, suppliers
  const medIds = {};
  for (const [name, category, price, rx] of MEDICINES) {
    const r = await query('INSERT INTO medicines (name, category, unit_price, requires_prescription) VALUES (?, ?, ?, ?)', [name, category, price, rx]);
    medIds[name] = r.insertId;
  }
  const supIds = [];
  for (const [name, contact] of SUPPLIERS) {
    const found = await query('SELECT id FROM suppliers WHERE name = ?', [name]);
    supIds.push(found.length ? found[0].id : (await query('INSERT INTO suppliers (name, contact) VALUES (?, ?)', [name, contact])).insertId);
  }

  // ---- customers (6 per branch)
  const customersByBranch = {};
  for (const b of branches) {
    customersByBranch[b.id] = [];
    for (let i = 0; i < CUSTOMER_NAMES.length; i += 1) {
      const phone = `03${(10 + (b.id * 7 + i) % 40)}-${String(1000000 + b.id * 111111 + i * 7919).slice(0, 7)}`;
      const r = await query('INSERT INTO customers (branch_id, name, phone) VALUES (?, ?, ?)', [b.id, CUSTOMER_NAMES[i], phone]);
      customersByBranch[b.id].push(r.insertId);
    }
  }

  // ---- stock: a healthy mix so every dashboard alert has something to show
  const names = Object.keys(medIds);
  for (const b of branches) {
    names.forEach((name, i) => {
      b.stockRows = b.stockRows || [];
      let qty = 60 + ((i * 13 + b.id * 7) % 90);   // healthy
      let expiry = dayStr(240 + i * 20);           // far future
      if (i % 7 === 3) qty = 8 + (b.id % 3) * 4;   // LOW stock (20 or fewer)
      if (i % 9 === 5) expiry = dayStr(20 + b.id * 5); // EXPIRING SOON (within 60 days)
      b.stockRows.push([b.id, medIds[name], qty, `DM${b.id}-${String(i + 1).padStart(2, '0')}`, expiry]);
    });
    // one already-expired batch (loaded directly, the screen would not allow adding this)
    b.stockRows.push([b.id, medIds['Paracetamol 500mg Strip'], 40, `EXPIRED-${b.id}`, dayStr(-15)]);
    // one batch with zero quantity (out of stock example)
    b.stockRows.push([b.id, medIds['ORS Sachet'], 0, `EMPTY-${b.id}`, dayStr(300)]);
    for (const row of b.stockRows) {
      await query('INSERT INTO stock (branch_id, medicine_id, quantity, batch_no, expiry_date) VALUES (?, ?, ?, ?, ?)', row);
    }
  }

  // ---- purchase orders: one PENDING, one RECEIVED, one CANCELLED (for the first two branches)
  const poPlan = [
    [branches[0].id, supIds[0], 'PENDING', [['Amoxil 500mg', 100, 190], ['Flagyl 400mg', 80, 60]]],
    [branches[0].id, supIds[1], 'CANCELLED', [['Risek 20mg', 50, 150]]],
    [branches[1].id, supIds[2], 'PENDING', [['Insulin Mixtard 30', 20, 1200], ['Concor 5mg', 40, 330]]],
  ];
  for (const [branchId, supplierId, status, lines] of poPlan) {
    const po = await query('INSERT INTO purchase_orders (branch_id, supplier_id, status, order_date) VALUES (?, ?, ?, ?)', [branchId, supplierId, status, daysAgo(3)]);
    for (const [med, qty, cost] of lines) {
      await query('INSERT INTO purchase_order_items (po_id, medicine_id, quantity, unit_cost) VALUES (?, ?, ?, ?)', [po.insertId, medIds[med], qty, cost]);
    }
  }
  const recvPo = await query(`INSERT INTO purchase_orders (branch_id, supplier_id, status, order_date) VALUES (?, ?, 'RECEIVED', ?)`, [branches[2].id, supIds[3], daysAgo(9)]);
  await query('INSERT INTO purchase_order_items (po_id, medicine_id, quantity, unit_cost) VALUES (?, ?, 60, 230)', [recvPo.insertId, medIds['Ciproxin 500mg']]);

  // ---- stock transfers (pending + rejected; approve the pending one during testing)
  const adminRow = await query(`SELECT id FROM users WHERE role = 'BRANCH_ADMIN' ORDER BY id LIMIT 1`);
  const requester = adminRow[0].id;
  await query(`INSERT INTO stock_transfers (from_branch_id, to_branch_id, medicine_id, quantity, status, requested_by, transfer_date) VALUES (?, ?, ?, 15, 'PENDING', ?, ?)`,
    [branches[0].id, branches[1].id, medIds['Vitamin C 1000mg'], requester, daysAgo(1)]);
  await query(`INSERT INTO stock_transfers (from_branch_id, to_branch_id, medicine_id, quantity, status, requested_by, transfer_date) VALUES (?, ?, ?, 10, 'REJECTED', ?, ?)`,
    [branches[1].id, branches[2].id, medIds['Loratadine 10mg'], requester, daysAgo(6)]);

  // ---- sales over the last 25 days, made with the REAL selling logic (stock goes down properly), then back-dated
  const cashiers = await query(`SELECT id, branch_id FROM users WHERE role = 'USER' ORDER BY id`);
  const cart = [['Paracetamol 500mg Strip', 3], ['Calpol 120mg Syrup', 1], ['Vitamin C 1000mg', 1], ['Risek 20mg', 2], ['ORS Sachet', 4], ['Loratadine 10mg', 2], ['Surbex Z', 1]];
  let saleCount = 0;
  for (const cashier of cashiers) {
    const custs = customersByBranch[cashier.branch_id] || [];
    for (let day = 24; day >= 0; day -= 3) {
      const [m1, q1] = cart[(day + cashier.id) % cart.length];
      const [m2, q2] = cart[(day + cashier.id + 3) % cart.length];
      const customerId = day % 2 === 0 ? custs[day % custs.length] : null; // some walk-in sales
      await withTransaction(async (conn) => {
        let total = 0;
        const [s] = await conn.query('INSERT INTO sales (branch_id, user_id, customer_id, total_amount, sale_date) VALUES (?, ?, ?, 0, ?)',
          [cashier.branch_id, cashier.id, customerId, daysAgo(day, 9 + (day % 8))]);
        for (const [med, qty] of m1 === m2 ? [[m1, q1]] : [[m1, q1], [m2, q2]]) {
          const [priceRow] = await conn.query('SELECT unit_price FROM medicines WHERE id = ?', [medIds[med]]);
          const used = await takeFromStock(conn, { branchId: cashier.branch_id, medicineId: medIds[med], qty });
          if (!used) continue; // not enough stock for this demo line - skip it
          const price = Number(priceRow[0].unit_price);
          const sub = price * qty;
          total += sub;
          const [si] = await conn.query('INSERT INTO sale_items (sale_id, medicine_id, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?)', [s.insertId, medIds[med], qty, price, sub]);
          for (const u of used) {
            await conn.query(`INSERT INTO sale_item_allocations (sale_item_id, stock_id, branch_id, medicine_id, batch_no, expiry_date, quantity) VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [si.insertId, u.stock_id, cashier.branch_id, medIds[med], u.batch_no, u.expiry_date, u.quantity]);
          }
        }
        if (total === 0) throw new Error('skip');
        await conn.query('UPDATE sales SET total_amount = ? WHERE id = ?', [total, s.insertId]);
        saleCount += 1;
      }).catch((e) => { if (e.message !== 'skip') throw e; });
    }
  }

  // ---- finance: income and expenses over the last 3 weeks
  const FIN = [
    ['INCOME', 'Daily counter cash deposit', 48000], ['EXPENSE', 'Shop rent', 65000], ['EXPENSE', 'Electricity bill', 18500],
    ['EXPENSE', 'Staff salaries', 120000], ['INCOME', 'Insurance claim received', 22000], ['EXPENSE', 'Cleaning supplies', 3200],
  ];
  for (const b of branches) {
    for (let i = 0; i < FIN.length; i += 1) {
      const [cat, desc, amt] = FIN[i];
      await query('INSERT INTO finance_records (branch_id, category, amount, description, record_date) VALUES (?, ?, ?, ?, ?)',
        [b.id, cat, amt + b.id * 500, desc, daysAgo(2 + i * 3)]);
    }
  }

  console.log('Demo data loaded:');
  console.log(`  ${MEDICINES.length} medicines, ${SUPPLIERS.length} suppliers, ${CUSTOMER_NAMES.length * branches.length} customers`);
  console.log(`  stock in every branch (incl. low-stock, expiring-soon, expired and empty batches)`);
  console.log(`  4 purchase orders (pending / cancelled / received), 2 transfers (pending / rejected)`);
  console.log(`  ${saleCount} sales over the last 25 days, ${FIN.length * branches.length} finance records`);
}

run()
  .catch((err) => { console.error('Demo data failed:', err.message); process.exitCode = 1; })
  .finally(() => closePool());
