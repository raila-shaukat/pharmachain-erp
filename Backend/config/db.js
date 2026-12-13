const mysql = require('mysql2/promise');
require('dotenv').config();

let pool;

function buildConfig(withDatabase = true) {
  const cfg = {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    waitForConnections: true,
    connectionLimit: 10,
    // Store/return datetimes in UTC so JSON dates are unambiguous ISO strings.
    timezone: 'Z',
    // DATE columns (e.g. expiry_date) come back as plain 'YYYY-MM-DD' strings,
    // which avoids "one day off" timezone bugs in the browser.
    dateStrings: ['DATE'],
    // DECIMAL columns (prices, totals) come back as JS numbers.
    decimalNumbers: true,
  };
  if (withDatabase) cfg.database = process.env.DB_NAME || 'pharmacy_chain';
  return cfg;
}

async function initPool() {
  if (pool) return pool;
  pool = mysql.createPool(buildConfig(true));
  pool.on('connection', (conn) => {
    conn.query("SET time_zone = '+00:00'");
  });
  // Fail fast with a clear message if MySQL is not reachable / DB is missing.
  const conn = await pool.getConnection();
  conn.release();
  console.log(`MySQL connection pool created (${process.env.DB_NAME || 'pharmacy_chain'})`);
  return pool;
}

function getPool() {
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
}

// Run one query and return the rows (SELECT) or the result header (INSERT/UPDATE/DELETE).
async function query(sql, params = []) {
  const [rows] = await getPool().query(sql, params);
  return rows;
}

// Get a dedicated connection (needed for transactions). Always call release() when finished.
async function getConnection() {
  return getPool().getConnection();
}

// Run `work(conn)` inside a transaction: commit on success, roll back on any error.
async function withTransaction(work) {
  const conn = await getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try { await conn.rollback(); } catch (_) { /* ignore */ }
    throw err;
  } finally {
    conn.release();
  }
}

async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = { initPool, getPool, query, getConnection, withTransaction, closePool, buildConfig };
