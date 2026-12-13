import { api, downloadBlob } from './api';
import { normalizeRecord, unwrapList } from '../utils/formatters';
import type {
  AuditLog,
  CustomModule,
  ModuleDefinitionPayload,
  ModuleRecord,
  UserRole,
  BackupEntry,
  Branch,
  Customer,
  FinanceRecord,
  FinanceSummaryItem,
  Medicine,
  PurchaseOrder,
  SaleRecord,
  StockItem,
  StockTransfer,
  Supplier,
  UserRecord,
} from '../types/api';

export interface CreateBranchPayload {
  name: string;
  city: string;
  phone: string;
}

export interface CreateMedicinePayload {
  name: string;
  category: string;
  unit_price: number;
  requires_prescription: boolean;
}

export interface CreateSupplierPayload {
  name: string;
  contact: string;
}

export interface CreateCustomerPayload {
  name: string;
  phone: string;
  branch_id: number;
}

export interface AddStockPayload {
  medicine_id: number;
  quantity: number;
  batch_no: string;
  expiry_date: string;
  branch_id: number;
}

export interface CreatePurchaseOrderPayload {
  supplier_id: number;
  branch_id: number;
  items: Array<{
    medicine_id: number;
    quantity: number;
    unit_cost: number;
  }>;
}

export interface CreateSalePayload {
  customer_id?: number | null;
  items: Array<{
    medicine_id: number;
    quantity: number;
    unit_price: number;
  }>;
}

export interface CreateStockTransferPayload {
  from_branch_id?: number;
  to_branch_id: number;
  medicine_id: number;
  quantity: number;
}

export interface CreateFinancePayload {
  category: string;
  amount: number;
  description: string;
  branch_id: number;
  record_date?: string;
}

export type UpdateBranchPayload = Partial<CreateBranchPayload>;
export type UpdateMedicinePayload = Partial<CreateMedicinePayload>;
export type UpdateSupplierPayload = Partial<CreateSupplierPayload>;
export type UpdateCustomerPayload = Partial<Pick<CreateCustomerPayload, 'name' | 'phone'>> & { branch_id?: number };
export type UpdateStockPayload = { quantity?: number; batch_no?: string; expiry_date?: string | null };
export type UpdateFinancePayload = Partial<Omit<CreateFinancePayload, 'branch_id'>> & { record_date?: string };
export interface UpdateUserPayload {
  name?: string;
  email?: string;
  password?: string;
  role?: UserRole;
  branch_id?: number;
  is_active?: boolean;
}
export interface UpdatePurchaseOrderPayload {
  supplier_id?: number;
  items?: Array<{ medicine_id: number; quantity: number; unit_cost: number }>;
}
export interface ReceivePurchaseOrderPayload {
  batch_no?: string;
  expiry_date?: string;
}
export type UpdateStockTransferPayload = Partial<CreateStockTransferPayload> & { from_branch_id?: number };

export interface ReportPayload {
  title: string;
  columns: Array<{ key: string; label: string }>;
  rows: Array<Record<string, unknown>>;
}

export type ReportType = 'sales' | 'finance' | 'inventory' | 'transfers' | 'purchase-orders';

export interface AuditFilters {
  start?: string;
  end?: string;
  action?: string;
  user_id?: string;
  branch_id?: string;
  limit?: number;
}

function cleanParams(params: Record<string, string | number | undefined>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '' && v !== 'ALL') out[k] = v;
  });
  return out;
}

export const pharmacyService = {
  async getBranches(): Promise<Branch[]> {
    const { data } = await api.get('/api/branches');
    return unwrapList<Branch>(data, ['branches']);
  },

  async createBranch(payload: CreateBranchPayload): Promise<{ success: boolean; id: number }> {
    const { data } = await api.post('/api/branches', payload);
    return normalizeRecord<{ success: boolean; id: number }>(data);
  },

  async getUsers(): Promise<UserRecord[]> {
    const { data } = await api.get('/api/users');
    return unwrapList<UserRecord>(data, ['users']);
  },

  async getMedicines(): Promise<Medicine[]> {
    const { data } = await api.get('/api/medicines');
    return unwrapList<Medicine>(data, ['medicines']);
  },

  async createMedicine(payload: CreateMedicinePayload): Promise<{ success: boolean; id: number }> {
    const { data } = await api.post('/api/medicines', payload);
    return normalizeRecord<{ success: boolean; id: number }>(data);
  },

  async getSuppliers(): Promise<Supplier[]> {
    const { data } = await api.get('/api/suppliers');
    return unwrapList<Supplier>(data, ['suppliers']);
  },

  async createSupplier(payload: CreateSupplierPayload): Promise<{ success: boolean; id: number }> {
    const { data } = await api.post('/api/suppliers', payload);
    return normalizeRecord<{ success: boolean; id: number }>(data);
  },

  async getCustomers(): Promise<Customer[]> {
    const { data } = await api.get('/api/customers');
    return unwrapList<Customer>(data, ['customers']);
  },

  async createCustomer(payload: CreateCustomerPayload): Promise<{ success: boolean; id: number }> {
    const { data } = await api.post('/api/customers', payload);
    return normalizeRecord<{ success: boolean; id: number }>(data);
  },

  async getStock(): Promise<StockItem[]> {
    const { data } = await api.get('/api/stock');
    return unwrapList<StockItem>(data, ['stock', 'inventory']);
  },

  async addStock(payload: AddStockPayload): Promise<{ success: boolean; id: number }> {
    const { data } = await api.post('/api/stock', payload);
    return normalizeRecord<{ success: boolean; id: number }>(data);
  },

  async getPurchaseOrders(): Promise<PurchaseOrder[]> {
    const { data } = await api.get('/api/purchase-orders');
    return unwrapList<PurchaseOrder>(data, ['purchaseOrders', 'purchase_orders', 'orders']);
  },

  async createPurchaseOrder(
    payload: CreatePurchaseOrderPayload
  ): Promise<{ success: boolean; id: number }> {
    const { data } = await api.post('/api/purchase-orders', payload);
    return normalizeRecord<{ success: boolean; id: number }>(data);
  },

  async receivePurchaseOrder(id: number): Promise<{ success: boolean; message?: string }> {
    const { data } = await api.post(`/api/purchase-orders/${id}/receive`);
    return normalizeRecord<{ success: boolean; message?: string }>(data);
  },

  async getSales(): Promise<SaleRecord[]> {
    const { data } = await api.get('/api/sales');
    return unwrapList<SaleRecord>(data, ['sales']);
  },

  async createSale(
    payload: CreateSalePayload
  ): Promise<{ success: boolean; sale_id: number; total_amount: number }> {
    const { data } = await api.post('/api/sales', payload);
    return normalizeRecord<{ success: boolean; sale_id: number; total_amount: number }>(data);
  },

  async getStockTransfers(): Promise<StockTransfer[]> {
    const { data } = await api.get('/api/stock-transfers');
    return unwrapList<StockTransfer>(data, ['transfers', 'stockTransfers', 'stock_transfers']);
  },

  async createStockTransfer(
    payload: CreateStockTransferPayload
  ): Promise<{ success: boolean; id: number }> {
    const { data } = await api.post('/api/stock-transfers', payload);
    return normalizeRecord<{ success: boolean; id: number }>(data);
  },

  async approveStockTransfer(id: number): Promise<{ success: boolean; message?: string }> {
    const { data } = await api.post(`/api/stock-transfers/${id}/approve`);
    return normalizeRecord<{ success: boolean; message?: string }>(data);
  },

  async getFinanceRecords(): Promise<FinanceRecord[]> {
    const { data } = await api.get('/api/finance');
    return unwrapList<FinanceRecord>(data, ['records', 'finance']);
  },

  async getFinanceSummary(): Promise<FinanceSummaryItem[]> {
    const { data } = await api.get('/api/finance/summary');
    return unwrapList<FinanceSummaryItem>(data, ['summary']);
  },

  async createFinanceRecord(
    payload: CreateFinancePayload
  ): Promise<{ success: boolean; id: number }> {
    const { data } = await api.post('/api/finance', payload);
    return normalizeRecord<{ success: boolean; id: number }>(data);
  },

  async getAuditLogs(): Promise<AuditLog[]> {
    const { data } = await api.get('/api/audit-logs');
    return unwrapList<AuditLog>(data, ['logs', 'auditLogs', 'audit_logs']);
  },

  async getBackups(): Promise<BackupEntry[]> {
    const { data } = await api.get('/api/backup');
    const rawList: unknown[] = Array.isArray(data)
      ? data
      : Array.isArray(data?.backups)
      ? data.backups
      : [];

    return rawList.map((item) => {
      if (typeof item === 'string') {
        return { name: item, status: 'AVAILABLE' };
      }
      const normalized = normalizeRecord<Record<string, unknown>>(item);
      return {
        name: String(normalized.name || normalized.backup_name || normalized.folder || ''),
        created_at: normalized.created_at
          ? String(normalized.created_at)
          : normalized.backup_date
          ? String(normalized.backup_date)
          : undefined,
        location: normalized.location ? String(normalized.location) : undefined,
        status: normalized.status ? String(normalized.status) : 'AVAILABLE',
      };
    });
  },

  async runBackup(): Promise<{ success: boolean; location?: string; message?: string }> {
    const { data } = await api.post('/api/backup/run');
    return normalizeRecord<{ success: boolean; location?: string; message?: string }>(data);
  },

  async restoreBackup(backupName: string): Promise<{ success: boolean; message?: string }> {
    const safeName = encodeURIComponent(backupName);
    const { data } = await api.post(`/api/backup/restore/${safeName}`);
    return normalizeRecord<{ success: boolean; message?: string }>(data);
  },

  // ---------------- Update / delete (full CRUD) ----------------
  async updateBranch(id: number, payload: UpdateBranchPayload) {
    const { data } = await api.put(`/api/branches/${id}`, payload);
    return data as { success: boolean };
  },
  async deleteBranch(id: number) {
    const { data } = await api.delete(`/api/branches/${id}`);
    return data as { success: boolean };
  },

  async updateUser(id: number, payload: UpdateUserPayload) {
    const { data } = await api.put(`/api/users/${id}`, payload);
    return data as { success: boolean };
  },
  async deleteUser(id: number) {
    const { data } = await api.delete(`/api/users/${id}`);
    return data as { success: boolean };
  },

  async updateMedicine(id: number, payload: UpdateMedicinePayload) {
    const { data } = await api.put(`/api/medicines/${id}`, payload);
    return data as { success: boolean };
  },
  async deleteMedicine(id: number) {
    const { data } = await api.delete(`/api/medicines/${id}`);
    return data as { success: boolean };
  },

  async updateSupplier(id: number, payload: UpdateSupplierPayload) {
    const { data } = await api.put(`/api/suppliers/${id}`, payload);
    return data as { success: boolean };
  },
  async deleteSupplier(id: number) {
    const { data } = await api.delete(`/api/suppliers/${id}`);
    return data as { success: boolean };
  },

  async updateCustomer(id: number, payload: UpdateCustomerPayload) {
    const { data } = await api.put(`/api/customers/${id}`, payload);
    return data as { success: boolean };
  },
  async deleteCustomer(id: number) {
    const { data } = await api.delete(`/api/customers/${id}`);
    return data as { success: boolean };
  },

  async updateStock(id: number, payload: UpdateStockPayload) {
    const { data } = await api.put(`/api/stock/${id}`, payload);
    return data as { success: boolean };
  },
  async deleteStock(id: number) {
    const { data } = await api.delete(`/api/stock/${id}`);
    return data as { success: boolean };
  },

  async updatePurchaseOrder(id: number, payload: UpdatePurchaseOrderPayload) {
    const { data } = await api.put(`/api/purchase-orders/${id}`, payload);
    return data as { success: boolean };
  },
  async cancelPurchaseOrder(id: number) {
    const { data } = await api.post(`/api/purchase-orders/${id}/cancel`);
    return data as { success: boolean };
  },
  async deletePurchaseOrder(id: number) {
    const { data } = await api.delete(`/api/purchase-orders/${id}`);
    return data as { success: boolean };
  },
  async receivePurchaseOrderWithBatch(id: number, payload: ReceivePurchaseOrderPayload) {
    const { data } = await api.post(`/api/purchase-orders/${id}/receive`, payload);
    return data as { success: boolean; message?: string };
  },

  async deleteSale(id: number) {
    const { data } = await api.delete(`/api/sales/${id}`);
    return data as { success: boolean };
  },

  async updateStockTransfer(id: number, payload: UpdateStockTransferPayload) {
    const { data } = await api.put(`/api/stock-transfers/${id}`, payload);
    return data as { success: boolean };
  },
  async rejectStockTransfer(id: number) {
    const { data } = await api.post(`/api/stock-transfers/${id}/reject`);
    return data as { success: boolean };
  },
  async deleteStockTransfer(id: number) {
    const { data } = await api.delete(`/api/stock-transfers/${id}`);
    return data as { success: boolean };
  },

  async updateFinanceRecord(id: number, payload: UpdateFinancePayload) {
    const { data } = await api.put(`/api/finance/${id}`, payload);
    return data as { success: boolean };
  },
  async deleteFinanceRecord(id: number) {
    const { data } = await api.delete(`/api/finance/${id}`);
    return data as { success: boolean };
  },

  // ---------------- Audit logs & reports (filters + downloads) ----------------
  async getAuditLogsFiltered(filters: AuditFilters): Promise<AuditLog[]> {
    const { data } = await api.get('/api/audit-logs', { params: cleanParams({ ...filters }) });
    return unwrapList<AuditLog>(data, ['logs']);
  },
  async downloadAuditLogsCsv(filters: AuditFilters): Promise<void> {
    await downloadBlob('/api/audit-logs/export', cleanParams({ ...filters }), 'audit-logs.csv');
  },
  async getReport(type: ReportType, params: { start?: string; end?: string; branch_id?: string }): Promise<ReportPayload> {
    const { data } = await api.get(`/api/reports/${type}`, { params: cleanParams({ ...params }) });
    return data as ReportPayload;
  },
  async downloadReportCsv(type: ReportType, params: { start?: string; end?: string; branch_id?: string }): Promise<void> {
    await downloadBlob(`/api/reports/${type}`, cleanParams({ ...params, format: 'csv' }), `${type}-report.csv`);
  },

  // ---------------- Dynamic modules ----------------
  async getModules(all = false): Promise<CustomModule[]> {
    const { data } = await api.get('/api/modules', { params: all ? { all: 1 } : {} });
    return (data?.modules ?? []) as CustomModule[];
  },
  async createModule(payload: ModuleDefinitionPayload): Promise<{ success: boolean; id: number; slug: string }> {
    const { data } = await api.post('/api/modules', payload);
    return data;
  },
  async updateModule(id: number, payload: ModuleDefinitionPayload) {
    const { data } = await api.put(`/api/modules/${id}`, payload);
    return data as { success: boolean };
  },
  async deleteModule(id: number) {
    const { data } = await api.delete(`/api/modules/${id}`);
    return data as { success: boolean };
  },
  async getModuleRecords(id: number, branchId?: string): Promise<{ module: CustomModule; records: ModuleRecord[] }> {
    const { data } = await api.get(`/api/modules/${id}/records`, { params: cleanParams({ branch_id: branchId }) });
    return { module: data.module as CustomModule, records: (data.records ?? []) as ModuleRecord[] };
  },
  async createModuleRecord(id: number, data: Record<string, unknown>, branchId?: number) {
    const res = await api.post(`/api/modules/${id}/records`, { data, branch_id: branchId });
    return res.data as { success: boolean; id: number };
  },
  async updateModuleRecord(id: number, recordId: number, data: Record<string, unknown>) {
    const res = await api.put(`/api/modules/${id}/records/${recordId}`, { data });
    return res.data as { success: boolean };
  },
  async deleteModuleRecord(id: number, recordId: number) {
    const res = await api.delete(`/api/modules/${id}/records/${recordId}`);
    return res.data as { success: boolean };
  },
  async downloadModuleRecordsCsv(id: number, slug: string, branchId?: string): Promise<void> {
    await downloadBlob(`/api/modules/${id}/records/export`, cleanParams({ branch_id: branchId }), `${slug}.csv`);
  },
};
