// Creates the database and all tables (safe to run more than once).
//   npm run db:init
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config();
const { buildConfig } = require('../config/db');

async function run() {
  const sql = fs.readFileSync(path.join(__dirname, 'pharmacy_chain_schema.sql'), 'utf8');
  const dbName = process.env.DB_NAME || 'pharmacy_chain';
  // The schema file creates/uses "pharmacy_chain"; honour a different DB_NAME from .env.
  const finalSql = sql.replace(/pharmacy_chain(?!_)/g, dbName);
  const conn = await mysql.createConnection({ ...buildConfig(false), multipleStatements: true });
  try {
    await conn.query(finalSql);
    console.log(`Database "${dbName}" is ready (all tables created / already present).`);
  } finally {
    await conn.end();
  }
}

run().catch((err) => {
  console.error('Database initialisation failed:', err.message);
  console.error('Check DB_HOST, DB_USER and DB_PASSWORD in your .env file and that MySQL is running.');
  process.exit(1);
});
