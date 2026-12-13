# PharmaChain - Pharmacy Chain Management System (ERP)

A web-based ERP for a chain of pharmacies. It manages branches, medicines, stock, sales, suppliers,
purchase orders, stock transfers, finance, reports and an audit trail, with role-based access.

**Enterprise Systems**

## Tech stack
| Layer | Technology |
|---|---|
| Frontend | React + TypeScript + Vite + Tailwind CSS |
| Backend | Node.js + Express |
| Database | MySQL |
| Security | JWT login, bcrypt password hashing, role-based access, branch isolation, audit logs |

## Main features
- **Roles:** Super Admin, Branch Admin and Cashier, each with their own screens and permissions.
- **Branches, users, medicines, suppliers, customers** with full Create / Read / Update / Delete.
- **Stock management** with batch numbers and expiry dates (expired stock cannot be added or sold).
- **Purchase orders** (create, edit, receive, cancel) and **stock transfers** between branches.
- **Sales / billing** with printable receipts and sale cancellation (stock is restored).
- **Finance** (income and expenses) and **reports** that can be downloaded as CSV or PDF.
- **Activity (audit) log** that cannot be edited or deleted, downloadable as CSV or PDF.
- **Module Builder:** the Super Admin can create new modules (own fields, icon and access roles) without any coding.
- **Backup and restore** (automatic daily backup at 2 AM).
- Date rules: no future start dates, end date not before start date, no past expiry dates.
- Pakistani phone number validation.

## Project structure
```
Backend/    Express API + MySQL (see Backend/README.md)
Frontend/   React application
```

## How to run
**1. Requirements:** Node.js 18+ and MySQL 8 (or XAMPP).

**2. Backend**
```bash
cd Backend
npm install
# copy .env.example to .env and put your MySQL user/password in it
npm run setup        # creates the database, tables and demo login accounts
npm run seed:demo    # optional: loads dummy data for testing
npm start            # http://localhost:3000
```

**3. Frontend** (in a second terminal)
```bash
cd Frontend
npm install
npm run dev
```
Open the link shown in the terminal.


## Testing
See `Backend/TESTING_GUIDE.md` for a step-by-step test plan of every module.
