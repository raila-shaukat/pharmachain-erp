import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AboutSystemCard } from '../../components/common/AboutSystemCard';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '../../components/common/EmptyState';
import { DashboardSkeleton } from '../../components/common/LoadingSkeleton';
import { StatCard } from '../../components/common/StatCard';
import { StatusAlert } from '../../components/common/StatusAlert';
import { useAuth } from '../../context/AuthContext';
import { extractApiError } from '../../services/api';
import { pharmacyService } from '../../services/pharmacyService';
import type {
  FinanceRecord,
  Medicine,
  SaleRecord,
  StockItem,
  StockTransfer,
} from '../../types/api';
import {
  daysUntil,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
} from '../../utils/formatters';

interface BranchState {
  medicines: Medicine[];
  stock: StockItem[];
  sales: SaleRecord[];
  finance: FinanceRecord[];
  transfers: StockTransfer[];
}

const INITIAL_BRANCH_STATE: BranchState = {
  medicines: [],
  stock: [],
  sales: [],
  finance: [],
  transfers: [],
};

export const BranchAdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const [data, setData] = useState<BranchState>(INITIAL_BRANCH_STATE);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const [medicines, stock, sales, finance, transfers] = await Promise.all([
        pharmacyService.getMedicines(),
        pharmacyService.getStock(),
        pharmacyService.getSales(),
        pharmacyService.getFinanceRecords(),
        pharmacyService.getStockTransfers(),
      ]);

      const branchId = user?.branch_id;
      setData({
        medicines,
        stock: branchId ? stock.filter((s) => Number(s.branch_id) === Number(branchId)) : stock,
        sales: branchId ? sales.filter((s) => Number(s.branch_id) === Number(branchId)) : sales,
        finance: branchId
          ? finance.filter((f) => Number(f.branch_id) === Number(branchId))
          : finance,
        transfers,
      });
    } catch (err) {
      setError(extractApiError(err, 'Failed to load branch dashboard data.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.branch_id]);

  useEffect(() => {
    loadDashboard(false);
  }, [loadDashboard]);

  const medicineNameMap = useMemo(() => {
    const map = new Map<number, string>();
    data.medicines.forEach((m) => map.set(Number(m.id), m.name));
    return map;
  }, [data.medicines]);

  const branchInventoryUnits = useMemo(
    () => data.stock.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    [data.stock]
  );

  const branchRevenue = useMemo(
    () => data.sales.reduce((sum, s) => sum + Number(s.total_amount || 0), 0),
    [data.sales]
  );

  const lowStockItems = useMemo(
    () =>
      data.stock
        .filter((s) => Number(s.quantity) <= 20)
        .sort((a, b) => Number(a.quantity) - Number(b.quantity)),
    [data.stock]
  );

  const expiringSoonCount = useMemo(
    () =>
      data.stock.filter((s) => {
        const d = daysUntil(s.expiry_date);
        return d !== null && d <= 60;
      }).length,
    [data.stock]
  );

  const salesTrendData = useMemo(() => {
    const grouped = new Map<string, number>();
    data.sales.forEach((sale) => {
      const rawDate = sale.sale_date || sale.created_at;
      const label = rawDate ? formatDate(rawDate) : 'Recent';
      grouped.set(label, (grouped.get(label) || 0) + Number(sale.total_amount || 0));
    });
    return Array.from(grouped.entries())
      .map(([date, revenue]) => ({ date, revenue: Number(revenue.toFixed(2)) }))
      .slice(-10);
  }, [data.sales]);

  if (loading) return <DashboardSkeleton />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Branch Operations Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Scoped strictly to Branch #{user?.branch_id ?? '—'} · Managed by {user?.name}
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

      {error && (
        <StatusAlert
          variant="error"
          title="Unable to load branch metrics"
          message={error}
          onRetry={() => loadDashboard(false)}
        />
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Branch Sales" value={formatNumber(data.sales.length)} detail="Completed invoices" />
        <StatCard
          label="Branch Inventory"
          value={formatNumber(branchInventoryUnits)}
          detail={`${expiringSoonCount} batches expiring ≤ 60d`}
        />
        <StatCard label="Total Medicines" value={formatNumber(data.medicines.length)} detail="Shared catalog" />
        <StatCard
          label="Low-Stock Alerts"
          value={formatNumber(lowStockItems.length)}
          tone={lowStockItems.length > 0 ? 'amber' : 'neutral'}
          detail="≤ 20 units remaining"
        />
        <StatCard label="Branch Revenue" value={formatCurrency(branchRevenue)} tone="teal" detail="Gross branch sales" />
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">Branch Revenue Trend</h2>
            <p className="text-xs text-slate-500">Daily sales revenue for Branch #{user?.branch_id}</p>
          </div>
          {salesTrendData.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500">
              No branch sales recorded yet.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={salesTrendData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: '#475569', fontSize: 12 }} tickLine={false} />
                  <YAxis tick={{ fill: '#475569', fontSize: 12 }} axisLine={false} tickLine={false} width={70} />
                  <Tooltip
                    formatter={(val: unknown) => [formatCurrency(Number(val)), 'Revenue']}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#e2e8f0',
                      borderRadius: '0.5rem',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#0d9488"
                    strokeWidth={2}
                    fill="#ccfbf1"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Transactions</h2>
            <Link to="/finance" className="text-xs font-medium text-emerald-700 hover:text-emerald-800">
              Finance ledger
            </Link>
          </div>

          {data.sales.length === 0 && data.finance.length === 0 ? (
            <EmptyState
              title="No transactions yet"
              description="POS sales and branch finance entries will appear here."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.sales.slice(0, 4).map((s) => (
                <li key={`sale-${s.id}`} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">Sale #{s.id}</p>
                    <p className="text-slate-500">{formatDateTime(s.sale_date || s.created_at)}</p>
                  </div>
                  <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                    {formatCurrency(s.total_amount)}
                  </span>
                </li>
              ))}
              {data.finance.slice(0, 3).map((f) => (
                <li key={`fin-${f.id}`} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{f.category}</p>
                    <p className="max-w-[160px] truncate text-slate-500">{f.description}</p>
                  </div>
                  <span className="font-mono font-semibold text-slate-800 tabular-nums">
                    {formatCurrency(f.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Branch Low-Stock Watchlist</h2>
            <p className="text-xs text-slate-500">Inventory batches in your branch requiring replenishment</p>
          </div>
          <Link to="/inventory" className="text-xs font-medium text-emerald-700 hover:text-emerald-800">
            Open inventory
          </Link>
        </div>

        {lowStockItems.length === 0 ? (
          <EmptyState
            title="All branch stock levels nominal"
            description="No batches in your branch are currently below 20 units."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="pb-2.5 pr-3">Medicine</th>
                  <th className="pb-2.5 pr-3">Batch No</th>
                  <th className="pb-2.5 pr-3">Expiry Date</th>
                  <th className="pb-2.5 text-right">Quantity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lowStockItems.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-medium text-slate-900">
                      {item.medicine_name || medicineNameMap.get(Number(item.medicine_id)) || `Medicine #${item.medicine_id}`}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-xs text-slate-600">{item.batch_no}</td>
                    <td className="py-2.5 pr-3 text-xs text-slate-500 tabular-nums">
                      {formatDate(item.expiry_date)}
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
      </section>
    </div>
  );
};
