-- ============================================================
-- Pharmacy Chain Management System - MySQL Schema
-- Enterprise Systems Semester Project
-- Works on MySQL 8.0+ (and MariaDB 10.5+).
-- Run with:  npm run db:init   (or paste into MySQL Workbench)
-- ============================================================

CREATE DATABASE IF NOT EXISTS pharmacy_chain
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE pharmacy_chain;

CREATE TABLE IF NOT EXISTS branches (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    city        VARCHAR(50),
    phone       VARCHAR(20),
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
    id               INT AUTO_INCREMENT PRIMARY KEY,
    name             VARCHAR(100) NOT NULL,
    email            VARCHAR(100) NOT NULL UNIQUE,
    password_hash    VARCHAR(255) NOT NULL,
    role             VARCHAR(20)  NOT NULL,
    branch_id        INT NULL,
    is_active        TINYINT(1) NOT NULL DEFAULT 1,
    failed_attempts  INT NOT NULL DEFAULT 0,
    locked_until     DATETIME NULL,
    created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_users_role CHECK (role IN ('SUPER_ADMIN','BRANCH_ADMIN','USER')),
    CONSTRAINT fk_users_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS medicines (
    id                      INT AUTO_INCREMENT PRIMARY KEY,
    name                    VARCHAR(150) NOT NULL,
    category                VARCHAR(50),
    unit_price              DECIMAL(10,2) NOT NULL,
    requires_prescription   TINYINT(1) NOT NULL DEFAULT 0,
    CONSTRAINT chk_med_rx CHECK (requires_prescription IN (0,1)),
    CONSTRAINT chk_med_price CHECK (unit_price >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS suppliers (
    id       INT AUTO_INCREMENT PRIMARY KEY,
    name     VARCHAR(150) NOT NULL,
    contact  VARCHAR(100)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customers (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    branch_id  INT NULL,
    name       VARCHAR(100),
    phone      VARCHAR(20),
    CONSTRAINT fk_customer_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stock (
    id           INT AUTO_INCREMENT PRIMARY KEY,
    branch_id    INT NOT NULL,
    medicine_id  INT NOT NULL,
    quantity     INT NOT NULL DEFAULT 0,
    batch_no     VARCHAR(50),
    expiry_date  DATE NULL,
    CONSTRAINT chk_stock_qty CHECK (quantity >= 0),
    CONSTRAINT fk_stock_branch   FOREIGN KEY (branch_id)   REFERENCES branches(id),
    CONSTRAINT fk_stock_medicine FOREIGN KEY (medicine_id) REFERENCES medicines(id),
    INDEX idx_stock_branch_med (branch_id, medicine_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchase_orders (
    id           INT AUTO_INCREMENT PRIMARY KEY,
    branch_id    INT NOT NULL,
    supplier_id  INT NOT NULL,
    order_date   DATETIME DEFAULT CURRENT_TIMESTAMP,
    status       VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    CONSTRAINT fk_po_branch   FOREIGN KEY (branch_id)   REFERENCES branches(id),
    CONSTRAINT fk_po_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchase_order_items (
    id           INT AUTO_INCREMENT PRIMARY KEY,
    po_id        INT NOT NULL,
    medicine_id  INT NOT NULL,
    quantity     INT NOT NULL,
    unit_cost    DECIMAL(10,2) NOT NULL,
    CONSTRAINT fk_poi_po       FOREIGN KEY (po_id)       REFERENCES purchase_orders(id) ON DELETE CASCADE,
    CONSTRAINT fk_poi_medicine FOREIGN KEY (medicine_id) REFERENCES medicines(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sales (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    branch_id     INT NOT NULL,
    user_id       INT NOT NULL,
    customer_id   INT NULL,
    sale_date     DATETIME DEFAULT CURRENT_TIMESTAMP,
    total_amount  DECIMAL(12,2) NOT NULL DEFAULT 0,
    CONSTRAINT fk_sale_branch   FOREIGN KEY (branch_id)   REFERENCES branches(id),
    CONSTRAINT fk_sale_user     FOREIGN KEY (user_id)     REFERENCES users(id),
    CONSTRAINT fk_sale_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL,
    INDEX idx_sales_branch_date (branch_id, sale_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sale_items (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    sale_id       INT NOT NULL,
    medicine_id   INT NOT NULL,
    quantity      INT NOT NULL,
    unit_price    DECIMAL(10,2) NOT NULL DEFAULT 0,
    subtotal      DECIMAL(12,2) NOT NULL,
    CONSTRAINT fk_si_sale     FOREIGN KEY (sale_id)     REFERENCES sales(id) ON DELETE CASCADE,
    CONSTRAINT fk_si_medicine FOREIGN KEY (medicine_id) REFERENCES medicines(id)
) ENGINE=InnoDB;

-- Remembers which stock batches a sale took units from, so a sale can be
-- cancelled (voided) and the exact units returned to the exact batches.
CREATE TABLE IF NOT EXISTS sale_item_allocations (
    id             INT AUTO_INCREMENT PRIMARY KEY,
    sale_item_id   INT NOT NULL,
    stock_id       INT NULL,
    branch_id      INT NOT NULL,
    medicine_id    INT NOT NULL,
    batch_no       VARCHAR(50),
    expiry_date    DATE NULL,
    quantity       INT NOT NULL,
    CONSTRAINT fk_alloc_item FOREIGN KEY (sale_item_id) REFERENCES sale_items(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stock_transfers (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    from_branch_id  INT NOT NULL,
    to_branch_id    INT NOT NULL,
    medicine_id     INT NOT NULL,
    quantity        INT NOT NULL,
    status          VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    requested_by    INT NOT NULL,
    transfer_date   DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_st_from_branch FOREIGN KEY (from_branch_id) REFERENCES branches(id),
    CONSTRAINT fk_st_to_branch   FOREIGN KEY (to_branch_id)   REFERENCES branches(id),
    CONSTRAINT fk_st_medicine    FOREIGN KEY (medicine_id)    REFERENCES medicines(id),
    CONSTRAINT fk_st_user        FOREIGN KEY (requested_by)   REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS finance_records (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    branch_id     INT NOT NULL,
    category      VARCHAR(50),
    amount        DECIMAL(12,2) NOT NULL,
    record_date   DATETIME DEFAULT CURRENT_TIMESTAMP,
    description   VARCHAR(255),
    CONSTRAINT fk_fr_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

-- Audit trail: the application exposes NO update/delete route for this table.
CREATE TABLE IF NOT EXISTS audit_logs (
    id             INT AUTO_INCREMENT PRIMARY KEY,
    user_id        INT NULL,
    branch_id      INT NULL,
    action         VARCHAR(50) NOT NULL,
    table_name     VARCHAR(50),
    record_id      INT NULL,
    details        VARCHAR(500) NULL,
    log_timestamp  DATETIME DEFAULT CURRENT_TIMESTAMP,
    ip_address     VARCHAR(45),
    CONSTRAINT fk_log_user   FOREIGN KEY (user_id)   REFERENCES users(id)    ON DELETE SET NULL,
    CONSTRAINT fk_log_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL,
    INDEX idx_audit_ts (log_timestamp)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS backups (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    performed_by    INT NULL,
    backup_date     DATETIME DEFAULT CURRENT_TIMESTAMP,
    file_location   VARCHAR(255),
    status          VARCHAR(20),
    CONSTRAINT fk_backup_user FOREIGN KEY (performed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- Dynamic modules: Super Admin can create new modules at runtime.
-- `fields` holds the field definitions (label, type, required, options),
-- `custom_module_records.data` holds each saved record as JSON.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS custom_modules (
    id             INT AUTO_INCREMENT PRIMARY KEY,
    name           VARCHAR(100) NOT NULL UNIQUE,
    slug           VARCHAR(100) NOT NULL UNIQUE,
    description    VARCHAR(255) NULL,
    icon           VARCHAR(50)  NOT NULL DEFAULT 'Boxes',
    fields         JSON NOT NULL,
    allowed_roles  VARCHAR(100) NOT NULL DEFAULT 'SUPER_ADMIN,BRANCH_ADMIN',
    branch_scoped  TINYINT(1) NOT NULL DEFAULT 1,
    is_active      TINYINT(1) NOT NULL DEFAULT 1,
    created_by     INT NULL,
    created_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at     DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_module_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS custom_module_records (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    module_id   INT NOT NULL,
    branch_id   INT NULL,
    data        JSON NOT NULL,
    created_by  INT NULL,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_cmr_module FOREIGN KEY (module_id) REFERENCES custom_modules(id) ON DELETE CASCADE,
    CONSTRAINT fk_cmr_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL,
    CONSTRAINT fk_cmr_user   FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_cmr_module (module_id, branch_id)
) ENGINE=InnoDB;
