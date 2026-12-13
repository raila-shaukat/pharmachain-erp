require('dotenv').config();
const bcrypt = require('bcrypt');
const { initPool, query, closePool } = require('../config/db');

async function run() {
  await initPool();

  const branches = [
    { name: 'Pharmacy - Rawalpindi', city: 'Rawalpindi', phone: '051-1111111' },
    { name: 'Pharmacy - Islamabad', city: 'Islamabad', phone: '051-2222222' },
    { name: 'Pharmacy - Lahore', city: 'Lahore', phone: '042-3333333' },
  ];
  const branchIds = [];
  for (const branch of branches) {
    const found = await query('SELECT id FROM branches WHERE name = ?', [branch.name]);
    if (found.length) {
      branchIds.push(found[0].id);
    } else {
      const ins = await query('INSERT INTO branches (name, city, phone) VALUES (?, ?, ?)', [branch.name, branch.city, branch.phone]);
      branchIds.push(ins.insertId);
    }
  }

  const seedUsers = [
    { name: 'Super Admin', email: 'superadmin@pharmacychain.com', password: 'SuperAdmin123!', role: 'SUPER_ADMIN', branchId: null },
    ...branchIds.flatMap((branchId, index) => [
      { name: `Branch Admin ${index + 1}`, email: `branchadmin${index + 1}@pharmacychain.com`, password: 'BranchAdmin123!', role: 'BRANCH_ADMIN', branchId },
      { name: `Cashier ${index + 1}`, email: `user${index + 1}@pharmacychain.com`, password: 'User123!', role: 'USER', branchId },
    ]),
  ];
  for (const user of seedUsers) {
    const existing = await query('SELECT id FROM users WHERE email = ?', [user.email]);
    if (existing.length) {
      console.log(`Preserved existing user: ${user.email}`);
      continue; // Never overwrite existing password hashes or recreate users.
    }
    const passwordHash = await bcrypt.hash(user.password, 10);
    await query(
      'INSERT INTO users (name, email, password_hash, role, branch_id) VALUES (?, ?, ?, ?, ?)',
      [user.name, user.email, passwordHash, user.role, user.branchId]
    );
    console.log(`Created seed user: ${user.email} (initial password shown in README)`);
  }

  const medicines = [
    { name: 'Panadol 500mg', category: 'Analgesic', unit_price: 25.5, rp: 0 },
    { name: 'Augmentin 625mg', category: 'Antibiotic', unit_price: 350, rp: 1 },
    { name: 'Disprin', category: 'Analgesic', unit_price: 15, rp: 0 },
    { name: 'Brufen 400mg', category: 'NSAID', unit_price: 60, rp: 0 },
    { name: 'Zyrtec', category: 'Antihistamine', unit_price: 120, rp: 0 },
  ];
  const medicineIds = [];
  for (const m of medicines) {
    const found = await query('SELECT id FROM medicines WHERE name = ?', [m.name]);
    if (found.length) {
      medicineIds.push(found[0].id);
    } else {
      const ins = await query(
        'INSERT INTO medicines (name, category, unit_price, requires_prescription) VALUES (?, ?, ?, ?)',
        [m.name, m.category, m.unit_price, m.rp]
      );
      medicineIds.push(ins.insertId);
    }
  }

  // Demo stock expires 2 years from today so the demo data never goes stale.
  const expiry = new Date();
  expiry.setFullYear(expiry.getFullYear() + 2);
  const expiryStr = `${expiry.getFullYear()}-${String(expiry.getMonth() + 1).padStart(2, '0')}-${String(expiry.getDate()).padStart(2, '0')}`;
  for (const branchId of branchIds) {
    for (const medicineId of medicineIds) {
      const found = await query('SELECT id FROM stock WHERE branch_id = ? AND medicine_id = ?', [branchId, medicineId]);
      if (!found.length) {
        await query(
          'INSERT INTO stock (branch_id, medicine_id, quantity, batch_no, expiry_date) VALUES (?, ?, 100, ?, ?)',
          [branchId, medicineId, `B${branchId}${medicineId}`, expiryStr]
        );
      }
    }
  }

  const supplier = await query('SELECT id FROM suppliers WHERE name = ?', ['MediSupply Pakistan']);
  if (!supplier.length) {
    await query('INSERT INTO suppliers (name, contact) VALUES (?, ?)', ['MediSupply Pakistan', '0300-1234567']);
  }

  console.log('Seed completed. Existing records and user password hashes were preserved.');
}

run()
  .catch((err) => {
    console.error('Seeding failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => closePool());
