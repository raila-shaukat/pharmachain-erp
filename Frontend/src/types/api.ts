export type UserRole = 'SUPER_ADMIN' | 'BRANCH_ADMIN' | 'USER';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  branch_id: number | null;
}

export interface LoginResponse {
  success: boolean;
  token: string;
  user: AuthUser;
  message?: string;
}

export interface Branch {
  id: number;
  name: string;
  city: string;
  phone: string;
  created_at?: string;
}

export interface UserRecord {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  branch_id: number | null;
  branch_name?: string;
  is_active?: boolean | number;
  locked_until?: string | null;
  created_at?: string;
}

export interface Medicine {
  id: number;
  name: string;
  category: string;
  unit_price: number;
  requires_prescription: boolean | number;
}

export interface Supplier {
  id: number;
  name: string;
  contact: string;
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  branch_id?: number;
  branch_name?: string;
}

export interface StockItem {
  id: number;
  medicine_id: number;
  medicine_name?: string;
  branch_id: number;
  branch_name?: string;
  quantity: number;
  batch_no: string;
  expiry_date: string;
}

export interface PurchaseOrderItem {
  id?: number;
  po_id?: number;
  medicine_id: number;
  medicine_name?: string;
  quantity: number;
  unit_cost: number;
}

export interface PurchaseOrder {
  id: number;
  supplier_id: number;
  supplier_name?: string;
  branch_id: number;
  branch_name?: string;
  status: string;
  total_amount?: number;
  created_at?: string;
  order_date?: string;
  items?: PurchaseOrderItem[];
}

export interface SaleItemLine {
  sale_id: number;
  medicine_id: number;
  medicine_name?: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export interface SaleRecord {
  id: number;
  user_name?: string;
  items?: SaleItemLine[];
  customer_id: number | null;
  customer_name?: string;
  branch_id: number;
  branch_name?: string;
  user_id?: number;
  total_amount: number;
  sale_date?: string;
  created_at?: string;
}

export interface StockTransfer {
  id: number;
  from_branch_id: number;
  from_branch_name?: string;
  to_branch_id: number;
  to_branch_name?: string;
  medicine_id: number;
  medicine_name?: string;
  quantity: number;
  status: 'PENDING' | 'COMPLETED' | 'REJECTED' | string;
  created_at?: string;
  transfer_date?: string;
}

export interface FinanceRecord {
  id: number;
  branch_id: number;
  branch_name?: string;
  category: string;
  amount: number;
  description: string;
  record_date?: string;
}

export interface FinanceSummaryItem {
  branch_id?: number;
  branch_name?: string;
  category: string;
  total_amount?: number;
  total?: number;
  amount?: number;
}

export interface AuditLog {
  id: number;
  user_name?: string | null;
  branch_name?: string | null;
  details?: string | null;
  user_id: number | null;
  branch_id: number | null;
  action: string;
  table_name: string;
  record_id: number | null;
  log_timestamp: string;
  ip_address: string | null;
}

export interface BackupEntry {
  name: string;
  created_at?: string;
  location?: string;
  status?: string;
}

// ---------------- Dynamic modules ----------------
export type ModuleFieldType = 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox' | 'email' | 'phone';
export type ModuleDateRule = 'any' | 'not_future' | 'not_past';

export interface ModuleField {
  key: string;
  label: string;
  type: ModuleFieldType;
  required: boolean;
  options?: string[];
  date_rule?: ModuleDateRule;
}

export interface CustomModule {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  icon: string;
  fields: ModuleField[];
  allowed_roles: UserRole[];
  branch_scoped: boolean;
  is_active: boolean;
  record_count?: number;
  created_at?: string;
}

export interface ModuleDefinitionPayload {
  name: string;
  description: string;
  icon: string;
  fields: Array<Partial<ModuleField>>;
  allowed_roles: UserRole[];
  branch_scoped: boolean;
  is_active: boolean;
}

export interface ModuleRecord {
  id: number;
  branch_id: number | null;
  branch_name?: string | null;
  data: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}
