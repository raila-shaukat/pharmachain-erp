import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AboutSystemCard } from '../../components/common/AboutSystemCard';
import { Link } from 'react-router-dom';
import { Building2, Puzzle, RefreshCw, UserCog } from 'lucide-react';
import { BranchSalesChart, type BranchSalesPoint } from '../../components/charts/BranchSalesChart';
import { EmptyState } from '../../components/common/EmptyState';
import { DashboardSkeleton } from '../../components/common/LoadingSkeleton';
import { StatCard } from '../../components/common/StatCard';
import { StatusAlert } from '../../components/common/StatusAlert';
import { extractApiError } from '../../services/api';
import { pharmacyService } from '../../services/pharmacyService';
import type {
  AuditLog,
  Branch,
  Medicine,
  PurchaseOrder,
  SaleRecord,
  StockItem,
  StockTransfer,
  UserRecord,
} from '../../types/api';
import { formatCurrency, formatDate, formatDateTime, formatNumber } from '../../utils/formatters';

interface SuperAdminState {
  branches: Branch[];
  users: UserRecord[];
  medicines: Medicine[];
  sales: SaleRecord[];
  stock: StockItem[];
  transfers: StockTransfer[];
  purchaseOrders: PurchaseOrder[];
  auditLogs: AuditLog[];
}

const INITIAL_STATE: SuperAdminState = {
  branches: [],
  users: [],
  medicines: [],
  sales: [],
  stock: [],
  transfers: [],
  purchaseOrders: [],
  auditLogs: [],
};

export const SuperAdminDashboard: React.FC = () => {
  const [data, setData] = useState<SuperAdminState>(INITIAL_STATE);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [partialWarnings, setPartialWarnings] = useState<string[]>([]);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    setPartialWarnings([]);

    const results = await Promise.allSettled([
      pharmacyService.getBranches(),
      pharmacyService.getUsers(),
      pharmacyService.getMedicines(),
      pharmacyService.getSales(),
      pharmacyService.getStock(),
      pharmacyService.getStockTransfers(),
      pharmacyService.getPurchaseOrders(),
      pharmacyService.getAuditLogs(),
    ]);

    const labels = [
      'Branches',
      'Users',
      'Medicines',
      'Sales',
      'Stock',
      'Stock Transfers',
      'Purchase Orders',
      'Audit Logs',
    ];

    const warnings: string[] = [];
    const nextState: SuperAdminState = { ...INITIAL_STATE };

    results.forEach((res, idx) => {
      if (res.status === 'rejected') {
        warnings.push(`${labels[idx]}: ${extractApiError(res.reason)}`);
      }
    });

    if (results[0].status === 'fulfilled') nextState.branches = results[0].value;
    if (results[1].status === 'fulfilled') nextState.users = results[1].value;
    if (results[2].status === 'fulfilled') nextState.medicines = results[2].value;
    if (results[3].status === 'fulfilled') nextState.sales = results[3].value;
    if (results[4].status === 'fulfilled') nextState.stock = results[4].value;
    if (results[5].status === 'fulfilled') nextState.transfers = results[5].value;
    if (results[6].status === 'fulfilled') nextState.purchaseOrders = results[6].value;
    if (results[7].status === 'fulfilled') nextState.auditLogs = results[7].value;

    const allFailed = results.every((r) => r.status === 'rejected');
    if (allFailed) {
      setError('Unable to load dashboard metrics from Express API. Check that your server is running.');
    } else if (warnings.length > 0) {
      setPartialWarnings(warnings);
    }

    setData(nextState);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    loadDashboard(false);
  }, [loadDashboard]);

  const branchNameMap = useMemo(() => {
    const map = new Map<number, string>();
    data.branches.forEach((b) => map.set(Number(b.id), b.name));
    return map;
  }, [data.branches]);

  const medicineNameMap = useMemo(() => {
    const map = new Map<number, string>();
    data.medicines.forEach((m) => map.set(Number(m.id), m.name));
    return map;
  }, [data.medicines]);

  const totalInventoryUnits = useMemo(
    () => data.stock.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    [data.stock]
  );

  const overallRevenue = useMemo(
    () => data.sales.reduce((sum, sale) => sum + Number(sale.total_amount || 0), 0),
    [data.sales]
  );

  const lowStockItems = useMemo(
    () =>
      data.stock
        .filter((item) => Number(item.quantity) <= 20)
        .sort((a, b) => Number(a.quantity) - Number(b.quantity)),
    [data.stock]
  );

  const branchSalesData = useMemo<BranchSalesPoint[]>(() => {
    const grouped = new Map<number, { revenue: number; transactions: number }>();

    data.branches.forEach((b) => {
      grouped.set(Number(b.id), { revenue: 0, transactions: 0 });
    });

    data.sales.forEach((sale) => {
      const bId = Number(sale.branch_id);
      const current = grouped.get(bId) || { revenue: 0, transactions: 0 };
      current.revenue += Number(sale.total_amount || 0);
      current.transactions += 1;
      grouped.set(bId, current);
    });

    return Array.from(grouped.entries()).map(([branchId, stats]) => ({
      branchName: branchNameMap.get(branchId) || `Branch #${branchId}`,
      revenue: Number(stats.revenue.toFixed(2)),
      transactions: stats.transactions,
    }));
  }, [data.branches, data.sales, branchNameMap]);

  const recentActivities = useMemo(() => {
    const items: Array<{ id: string; type: string; detail: string; timestamp: string }> = [];

    data.sales.slice(0, 5).forEach((s) => {
      items.push({
        id: `sale-${s.id}`,
        type: 'Sale',
        detail: `Invoice #${s.id} · ${branchNameMap.get(Number(s.branch_id)) || `Branch #${s.branch_id}`} · ${formatCurrency(s.total_amount)}`,
        timestamp: s.sale_date || s.created_at || '',
      });
    });

    data.transfers.slice(0, 4).forEach((t) => {
      items.push({
        id: `tr-${t.id}`,
        type: 'Stock Transfer',
        detail: `Transfer #${t.id} · ${t.quantity} units (${t.status})`,
        timestamp: t.created_at || '',
      });
    });

    data.purchaseOrders.slice(0, 4).forEach((po) => {
      items.push({
        id: `po-${po.id}`,
        type: 'Purchase Order',
        detail: `PO #${po.id} · ${branchNameMap.get(Number(po.branch_id)) || `Branch #${po.branch_id}`} · ${po.status}`,
        timestamp: po.created_at || '',
      });
    });

    return items.slice(0, 8);
  }, [data.sales, data.transfers, data.purchaseOrders, branchNameMap]);

  if (loading) return <DashboardSkeleton />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Super Admin Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            A summary of your whole pharmacy chain: sales, stock, expiry warnings and staff across all branches.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadDashboard(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Refreshing...' : 'Refresh data'}</span>
        </button>
      </div>

      <AboutSystemCard />

      <div className="grid gap-4 sm:grid-cols-3">
        <Link to="/branches" className="flex items-center gap-4 rounded-xl border border-emerald-200 bg-white p-4 transition hover:border-emerald-400 hover:bg-emerald-50/50">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white"><Building2 className="h-6 w-6" /></div>
          <div>
            <p className="font-semibold text-slate-900">Add / manage branches</p>
            <p className="text-xs text-slate-500">Open a new pharmacy location</p>
          </div>
        </Link>
        <Link to="/module-builder" className="flex items-center gap-4 rounded-xl border border-emerald-200 bg-white p-4 transition hover:border-emerald-400 hover:bg-emerald-50/50">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white"><Puzzle className="h-6 w-6" /></div>
          <div>
            <p className="font-semibold text-slate-900">Create a new module</p>
            <p className="text-xs text-slate-500">Add your own section to the system</p>
          </div>
        </Link>
        <Link to="/users" className="flex items-center gap-4 rounded-xl border border-emerald-200 bg-white p-4 transition hover:border-emerald-400 hover:bg-emerald-50/50">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white"><UserCog className="h-6 w-6" /></div>
          <div>
            <p className="font-semibold text-slate-900">Add staff accounts</p>
            <p className="text-xs text-slate-500">Branch Admins and cashiers</p>
          </div>
        </Link>
      </div>

      {error && <StatusAlert variant="error" title="Connection error" message={error} onRetry={() => loadDashboard(false)} />}
      {!error && partialWarnings.length > 0 && (
        <StatusAlert
          variant="warning"
          title="Some modules could not be loaded"
          message={partialWarnings.join(' | ')}
          onRetry={() => loadDashboard(true)}
        />
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Total Branches" value={formatNumber(data.branches.length)} detail="Active chain nodes" />
        <StatCard label="Total Users" value={formatNumber(data.users.length)} detail="Staff & admins" />
        <StatCard label="Total Medicines" value={formatNumber(data.medicines.length)} detail="Global catalog" />
        <StatCard label="Total Sales" value={formatNumber(data.sales.length)} detail="Completed invoices" />
        <StatCard
          label="Total Inventory"
          value={formatNumber(totalInventoryUnits)}
          detail={`${lowStockItems.length} low-stock batches`}
          tone={lowStockItems.length > 0 ? 'amber' : 'neutral'}
        />
        <StatCard label="Overall Revenue" value={formatCurrency(overallRevenue)} tone="teal" detail="Gross chain sales" />
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <BranchSalesChart
            data={branchSalesData}
            title="Branch-wise Sales Revenue"
            subtitle="Total sales (revenue) of each branch"
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Activities</h2>
            <Link to="/sales" className="text-xs font-medium text-emerald-700 hover:text-emerald-800">
              View sales
            </Link>
          </div>
          {recentActivities.length === 0 ? (
            <EmptyState
              title="No recent activity"
              description="Sales, purchase orders, and stock transfers will appear here."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentActivities.map((act) => (
                <li key={act.id} className="py-2.5">
                  <p className="text-xs font-semibold text-slate-800">{act.type}</p>
                  <p className="mt-0.5 text-xs text-slate-600">{act.detail}</p>
                  {act.timestamp && (
                    <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                      {formatDateTime(act.timestamp)}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Low-Stock Medicines</h2>
              <p className="text-xs text-slate-500">Batches with 20 units or fewer remaining</p>
            </div>
            <Link to="/inventory" className="text-xs font-medium text-emerald-700 hover:text-emerald-800">
              Manage stock
            </Link>
          </div>

          {lowStockItems.length === 0 ? (
            <EmptyState
              title="Stock levels healthy"
              description="No batches are currently at or below the 20-unit low-stock threshold."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="pb-2.5 pr-3">Medicine</th>
                    <th className="pb-2.5 pr-3">Branch</th>
                    <th className="pb-2.5 pr-3">Batch / Expiry</th>
                    <th className="pb-2.5 text-right">Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lowStockItems.slice(0, 6).map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-medium text-slate-900">
                        {item.medicine_name || medicineNameMap.get(Number(item.medicine_id)) || `Medicine #${item.medicine_id}`}
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-slate-600">
                        {item.branch_name || branchNameMap.get(Number(item.branch_id)) || `Branch #${item.branch_id}`}
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-slate-500 tabular-nums">
                        {item.batch_no} · {formatDate(item.expiry_date)}
                      </td>
                      <td className="py-2.5 text-right font-mono text-xs font-semibold text-red-700 tabular-nums">
                        {formatNumber(item.quantity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Recent Audit Logs</h2>
              <p className="text-xs text-slate-500">Read-only security trail from AUDIT_LOGS</p>
            </div>
            <Link to="/audit-logs" className="text-xs font-medium text-emerald-700 hover:text-emerald-800">
              Full audit trail
            </Link>
          </div>

          {data.auditLogs.length === 0 ? (
            <EmptyState
              title="No audit records available"
              description="Authentication events and database mutations will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="pb-2.5 pr-3">Action</th>
                    <th className="pb-2.5 pr-3">Table</th>
                    <th className="pb-2.5 pr-3">IP Address</th>
                    <th className="pb-2.5 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.auditLogs.slice(0, 6).map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 text-xs font-semibold text-slate-900">
                        {log.action}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-xs text-slate-600">
                        {log.table_name}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-xs text-slate-500">
                        {log.ip_address || '—'}
                      </td>
                      <td className="py-2.5 text-right text-xs text-slate-500 tabular-nums">
                        {formatDateTime(log.log_timestamp)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
