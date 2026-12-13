const { query } = require('../config/db');
const { validateDateRange } = require('../utils/dates');
const { sendCSV } = require('../utils/csv');
const { handler, HttpError, toId } = require('../utils/http');

// Each report: SQL, the date column used for the start/end filter, and CSV columns.
const REPORTS = {
  sales: {
    title: 'Sales Report', dateCol: 's.sale_date', branchCol: 's.branch_id',
    sql: `SELECT s.id, b.name AS branch_name, u.name AS cashier, IFNULL(c.name, 'Walk-in') AS customer,
                 s.sale_date, s.total_amount
          FROM sales s JOIN branches b ON b.id = s.branch_id
          LEFT JOIN users u ON u.id = s.user_id LEFT JOIN customers c ON c.id = s.customer_id`,
    order: 's.sale_date DESC',
    columns: [
      { key: 'id', label: 'Invoice #' }, { key: 'sale_date', label: 'Date & Time (UTC)' },
      { key: 'branch_name', label: 'Branch' }, { key: 'cashier', label: 'Cashier' },
      { key: 'customer', label: 'Customer' }, { key: 'total_amount', label: 'Total (PKR)' },
    ],
  },
  finance: {
    title: 'Finance Report', dateCol: 'f.record_date', branchCol: 'f.branch_id',
    sql: `SELECT f.id, b.name AS branch_name, f.category, f.amount, f.record_date, f.description
          FROM finance_records f JOIN branches b ON b.id = f.branch_id`,
    order: 'f.record_date DESC',
    columns: [
      { key: 'id', label: 'ID' }, { key: 'record_date', label: 'Date (UTC)' },
      { key: 'branch_name', label: 'Branch' }, { key: 'category', label: 'Category' },
      { key: 'amount', label: 'Amount (PKR)' }, { key: 'description', label: 'Description' },
    ],
  },
  inventory: {
    title: 'Inventory Report', dateCol: null, branchCol: 's.branch_id',
    sql: `SELECT s.id, b.name AS branch_name, m.name AS medicine_name, m.category, s.batch_no,
                 s.quantity, s.expiry_date
          FROM stock s JOIN branches b ON b.id = s.branch_id JOIN medicines m ON m.id = s.medicine_id`,
    order: 'b.name, m.name',
    columns: [
      { key: 'branch_name', label: 'Branch' }, { key: 'medicine_name', label: 'Medicine' },
      { key: 'category', label: 'Category' }, { key: 'batch_no', label: 'Batch' },
      { key: 'quantity', label: 'Quantity' }, { key: 'expiry_date', label: 'Expiry Date' },
    ],
  },
  transfers: {
    title: 'Stock Transfer Report', dateCol: 't.transfer_date', branchCol: null,
    sql: `SELECT t.id, fb.name AS from_branch, tb.name AS to_branch, m.name AS medicine_name,
                 t.quantity, t.status, t.transfer_date
          FROM stock_transfers t JOIN branches fb ON fb.id = t.from_branch_id
          JOIN branches tb ON tb.id = t.to_branch_id JOIN medicines m ON m.id = t.medicine_id`,
    order: 't.transfer_date DESC',
    columns: [
      { key: 'id', label: 'ID' }, { key: 'transfer_date', label: 'Date (UTC)' },
      { key: 'from_branch', label: 'From Branch' }, { key: 'to_branch', label: 'To Branch' },
      { key: 'medicine_name', label: 'Medicine' }, { key: 'quantity', label: 'Quantity' },
      { key: 'status', label: 'Status' },
    ],
  },
  'purchase-orders': {
    title: 'Purchase Order Report', dateCol: 'po.order_date', branchCol: 'po.branch_id',
    sql: `SELECT po.id, b.name AS branch_name, s.name AS supplier_name, po.order_date, po.status,
                 (SELECT IFNULL(SUM(i.quantity * i.unit_cost), 0) FROM purchase_order_items i WHERE i.po_id = po.id) AS total_amount
          FROM purchase_orders po JOIN branches b ON b.id = po.branch_id JOIN suppliers s ON s.id = po.supplier_id`,
    order: 'po.order_date DESC',
    columns: [
      { key: 'id', label: 'PO #' }, { key: 'order_date', label: 'Date (UTC)' },
      { key: 'branch_name', label: 'Branch' }, { key: 'supplier_name', label: 'Supplier' },
      { key: 'status', label: 'Status' }, { key: 'total_amount', label: 'Total (PKR)' },
    ],
  },
};

// GET /api/reports/:type?start=YYYY-MM-DD&end=YYYY-MM-DD&branch_id=N&format=csv
const runReport = handler(async (req, res) => {
  const report = REPORTS[req.params.type];
  if (!report) throw new HttpError(404, `Unknown report. Use one of: ${Object.keys(REPORTS).join(', ')}`);
  const { start, end } = req.query;
  const rangeError = validateDateRange(start, end);
  if (rangeError) throw new HttpError(400, rangeError);

  const where = [];
  const params = [];
  // Branch isolation: Branch Admins can only ever export their own branch.
  const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
  const branchId = isSuperAdmin ? toId(req.query.branch_id) : toId(req.user.branch_id);
  if (report.branchCol && branchId) { where.push(`${report.branchCol} = ?`); params.push(branchId); }
  if (!report.branchCol && branchId) {
    where.push('(t.from_branch_id = ? OR t.to_branch_id = ?)'); params.push(branchId, branchId);
  }
  if (report.dateCol && start) { where.push(`${report.dateCol} >= ?`); params.push(`${start} 00:00:00`); }
  if (report.dateCol && end) { where.push(`${report.dateCol} < DATE_ADD(?, INTERVAL 1 DAY)`); params.push(`${end} 00:00:00`); }

  const rows = await query(
    `${report.sql} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY ${report.order} LIMIT 50000`,
    params
  );
  if (req.query.format === 'csv') {
    return sendCSV(res, `${req.params.type}-report-${new Date().toISOString().slice(0, 10)}.csv`, report.columns, rows);
  }
  res.json({ success: true, title: report.title, columns: report.columns, rows });
});

module.exports = { runReport };
