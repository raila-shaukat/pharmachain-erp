# PharmaChain - Pharmacy Chain Management System (Backend)

Node.js + Express + **MySQL**. (Migrated from Oracle 21c XE.)

## 1. Requirements
- Node.js 18+ and npm
- MySQL 8 (or MariaDB 10.5+) running on your PC (XAMPP / MySQL Workbench / MySQL Server - any works)

## 2. Setup (one time)
```bash
npm install
```
1. Open `.env` and set your MySQL login:
   ```
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=<your mysql password, empty for XAMPP>
   DB_NAME=pharmacy_chain
   JWT_SECRET=<long random text>
   ```
2. Create the database, tables and demo data:
   ```bash
   npm run setup        # = npm run db:init  +  npm run seed
   ```
   (You can also run `database/pharmacy_chain_schema.sql` manually in MySQL Workbench.)
3. Start the server:
   ```bash
   npm start            # http://localhost:3000
   ```

## 3. Demo accounts (created by the seed)
| Role | Email | Password |
|---|---|---|
| Super Admin | superadmin@pharmacychain.com | SuperAdmin123! |
| Branch Admin | branchadmin1@pharmacychain.com (also 2, 3) | BranchAdmin123! |
| Cashier | user1@pharmacychain.com (also 2, 3) | User123! |

Change these passwords after the first login (My Profile / Settings).

## 4. API overview
All routes (except `/api/auth/login`) need `Authorization: Bearer <token>`.

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/me`, `POST /api/auth/change-password` |
| Branches (SA) | `GET/POST /api/branches`, `PUT/DELETE /api/branches/:id` |
| Users | `GET /api/users`, `PUT/DELETE /api/users/:id` (create via `/api/auth/register`) |
| Medicines | `GET/POST /api/medicines`, `PUT/DELETE /api/medicines/:id` |
| Suppliers | `GET/POST /api/suppliers`, `PUT/DELETE /api/suppliers/:id` |
| Customers | `GET/POST /api/customers`, `PUT/DELETE /api/customers/:id` |
| Stock | `GET/POST /api/stock`, `PUT/DELETE /api/stock/:id` |
| Purchase orders | `GET/POST /api/purchase-orders`, `PUT/DELETE /:id`, `POST /:id/receive`, `POST /:id/cancel` |
| Sales | `GET/POST /api/sales`, `DELETE /api/sales/:id` (cancel sale, stock is restored) |
| Stock transfers | `GET/POST /api/stock-transfers`, `PUT/DELETE /:id`, `POST /:id/approve`, `POST /:id/reject` |
| Finance | `GET/POST /api/finance`, `GET /api/finance/summary`, `PUT/DELETE /api/finance/:id` |
| Audit logs (SA, read-only) | `GET /api/audit-logs`, `GET /api/audit-logs/export` (CSV) |
| Reports | `GET /api/reports/:type` (`sales, finance, inventory, transfers, purchase-orders`), add `?format=csv` to download |
| **Dynamic modules** | `GET/POST /api/modules`, `PUT/DELETE /api/modules/:id`, records at `/api/modules/:id/records` (+ `/export`) |
| Backup (SA) | `POST /api/backup/run`, `GET /api/backup`, `POST /api/backup/restore/:name` |

## 5. Business rules enforced by the server
- **Dates:** a start date cannot be in the future; an end date cannot be before the start date (or in the future) for audit-log / report filters; stock expiry dates cannot be in the past; finance entries cannot be future-dated.
- **Branch isolation:** Branch Admins and cashiers only see/change their own branch (taken from their login, never from the request body).
- **Stock:** sales take stock from the nearest-expiry non-expired batch first; transfers keep batch number and expiry date; cancelling a sale returns the exact batches.
- **Audit log:** every create/update/delete/login is recorded; there is no way to edit or delete log entries; restoring a backup never erases them.

## 6. Tests
```bash
npm test                              # unit tests (date rules, CSV)
node tests/e2e.manual.js              # full API check against a running server (BASE=http://localhost:3000/api)
```
(`tests/e2e.manual.js` creates temporary records; run it on a test database.)
