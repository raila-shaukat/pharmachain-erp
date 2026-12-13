# What was changed (v2.0)

1. **Oracle -> MySQL**: `oracledb` removed, `mysql2` added; new `config/db.js`, `database/pharmacy_chain_schema.sql`, `npm run db:init`; every controller rewritten with `?` placeholders, transactions and MySQL error handling. Old Oracle-format backups can still be restored.
2. **Dynamic modules**: Super Admin builds new modules (name, icon, fields, who may use it); they appear in the sidebar with full CRUD + CSV/PDF download.
3. **Full CRUD** for branches, users, medicines, suppliers, customers, stock, purchase orders, stock transfers, finance, sales (cancel). Previously only create/list existed.
4. **Downloads**: audit log (CSV + PDF), five reports (CSV + PDF), module records.
5. **Date rules** on server and in forms (see README section 5).
6. **Bug fixes found during review** (see summary in chat).
