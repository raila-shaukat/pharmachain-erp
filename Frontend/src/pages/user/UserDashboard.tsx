import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AboutSystemCard } from '../../components/common/AboutSystemCard';
import { Link } from 'react-router-dom';
import { RefreshCw, ShoppingCart } from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { DashboardSkeleton } from '../../components/common/LoadingSkeleton';
import { StatCard } from '../../components/common/StatCard';
import { StatusAlert } from '../../components/common/StatusAlert';
import { useAuth } from '../../context/AuthContext';
import { extractApiError } from '../../services/api';
import { pharmacyService } from '../../services/pharmacyService';
import type { Medicine, SaleRecord, StockItem } from '../../types/api';
import { daysUntil, formatCurrency, formatDate, formatDateTime, formatNumber } from '../../utils/formatters';

export const UserDashboard: React.FC = () => {
  const { user } = useAuth();
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [stock, setStock] = useState<StockItem[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const [medList, stockList, saleList] = await Promise.all([
        pharmacyService.getMedicines(),
        pharmacyService.getStock(),
        pharmacyService.getSales(),
      ]);

      const branchId = user?.branch_id;
      setMedicines(medList);
      setStock(branchId ? stockList.filter((s) => Number(s.branch_id) === Number(branchId)) : stockList);
      setSales(branchId ? saleList.filter((s) => Number(s.branch_id) === Number(branchId)) : saleList);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load staff workspace data.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.branch_id]);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const totalUnits = useMemo(
    () => stock.reduce((sum, s) => sum + Number(s.quantity || 0), 0),
    [stock]
  );

  const expiringSoon = useMemo(
    () =>
      stock.filter((item) => {
        const d = daysUntil(item.expiry_date);
        return d !== null && d <= 60;
      }),
    [stock]
  );

  const medicineNameMap = useMemo(() => {
    const map = new Map<number, string>();
    medicines.forEach((m) => map.set(Number(m.id), m.name));
    return map;
  }, [medicines]);

  if (loading) return <DashboardSkeleton />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Pharmacy Staff Counter
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Welcome, {user?.name} · Assigned to Branch #{user?.branch_id ?? '—'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <Link
            to="/sales"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 transition-colors whitespace-nowrap"
          >
            <ShoppingCart className="h-4 w-4" />
            <span>Open POS Billing</span>
          </Link>
        </div>
      </div>

      <AboutSystemCard />

      {error && (
        <StatusAlert
          variant="error"
          title="Unable to load counter data"
          message={error}
          onRetry={() => loadData(false)}
        />
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Catalog Medicines" value={formatNumber(medicines.length)} detail="Available to dispense" />
        <StatCard label="Branch Stock Units" value={formatNumber(totalUnits)} detail={`${stock.length} active batches`} />
        <StatCard
          label="Expiring Within 60d"
          value={formatNumber(expiringSoon.length)}
          tone={expiringSoon.length > 0 ? 'amber' : 'neutral'}
          detail="Check batch dates before sale"
        />
        <StatCard label="Branch Sales" value={formatNumber(sales.length)} tone="teal" detail="Recorded invoices" />
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Branch Sales</h2>
            <Link to="/sales" className="text-xs font-medium text-emerald-700 hover:text-emerald-800">
              View all sales
            </Link>
          </div>
          {sales.length === 0 ? (
            <EmptyState
              title="No sales recorded yet"
              description="Create a new invoice from the POS counter to see it listed here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="pb-2.5 pr-3">Invoice</th>
                    <th className="pb-2.5 pr-3">Date</th>
                    <th className="pb-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sales.slice(0, 6).map((sale) => (
                    <tr key={sale.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-slate-900">
                        #{sale.id}
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-slate-500 tabular-nums">
                        {formatDateTime(sale.sale_date || sale.created_at)}
                      </td>
                      <td className="py-2.5 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                        {formatCurrency(sale.total_amount)}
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
            <h2 className="text-base font-semibold text-slate-900">Expiring Batch Watchlist</h2>
            <Link to="/inventory" className="text-xs font-medium text-emerald-700 hover:text-emerald-800">
              View inventory
            </Link>
          </div>
          {expiringSoon.length === 0 ? (
            <EmptyState
              title="No imminent expiries"
              description="All branch batches expire more than 60 days from today."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="pb-2.5 pr-3">Medicine</th>
                    <th className="pb-2.5 pr-3">Batch</th>
                    <th className="pb-2.5 pr-3">Expiry</th>
                    <th className="pb-2.5 text-right">Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expiringSoon.slice(0, 6).map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-medium text-slate-900">
                        {item.medicine_name || medicineNameMap.get(Number(item.medicine_id)) || `Medicine #${item.medicine_id}`}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-xs text-slate-600">
                        {item.batch_no}
                      </td>
                      <td className="py-2.5 pr-3 text-xs font-medium text-amber-700 tabular-nums">
                        {formatDate(item.expiry_date)}
                      </td>
                      <td className="py-2.5 text-right font-mono text-xs text-slate-800 tabular-nums">
                        {formatNumber(item.quantity)}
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
