import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, FileText, RefreshCw } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '../../components/common/EmptyState';
import { StatCard } from '../../components/common/StatCard';
import { StatusAlert } from '../../components/common/StatusAlert';
import { useAuth } from '../../context/AuthContext';
import { extractApiError } from '../../services/api';
import { pharmacyService } from '../../services/pharmacyService';
import type { ReportType } from '../../services/pharmacyService';
import type {
  AuditLog,
  Branch,
  FinanceRecord,
  Medicine,
  SaleRecord,
  StockItem,
  StockTransfer,
  UserRecord,
} from '../../types/api';
import { todayStr, validateDateRange } from '../../utils/dateRules';
import { downloadPdf } from '../../utils/exporters';
import { daysUntil, formatCurrency, formatDate, formatNumber } from '../../utils/formatters';

export const ReportsPage: React.FC = () => {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const [branches, setBranches] = useState<Branch[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [stock, setStock] = useState<StockItem[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [finance, setFinance] = useState<FinanceRecord[]>([]);
  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [branchFilter, setBranchFilter] = useState<string>(
    isSuperAdmin ? 'ALL' : String(user?.branch_id ?? 'ALL')
  );
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [downloadType, setDownloadType] = useState<ReportType>('sales');
  const [downloadBusy, setDownloadBusy] = useState(false);
  const dateError = validateDateRange(startDate, endDate);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    const results = await Promise.allSettled([
      pharmacyService.getBranches(),
      pharmacyService.getSales(),
      pharmacyService.getStock(),
      pharmacyService.getMedicines(),
      pharmacyService.getFinanceRecords(),
      pharmacyService.getStockTransfers(),
      pharmacyService.getUsers(),
      isSuperAdmin ? pharmacyService.getAuditLogs() : Promise.resolve([]),
    ]);

    const labels = [
      'Branches',
      'Sales',
      'Stock',
      'Medicines',
      'Finance',
      'Transfers',
      'Users',
      'Audit Logs',
    ];
    const failures: string[] = [];

    results.forEach((r, idx) => {
      if (r.status === 'rejected') {
        failures.push(`${labels[idx]}: ${extractApiError(r.reason)}`);
      }
    });

    if (results[0].status === 'fulfilled') setBranches(results[0].value);
    if (results[1].status === 'fulfilled') setSales(results[1].value);
    if (results[2].status === 'fulfilled') setStock(results[2].value);
    if (results[3].status === 'fulfilled') setMedicines(results[3].value);
    if (results[4].status === 'fulfilled') setFinance(results[4].value);
    if (results[5].status === 'fulfilled') setTransfers(results[5].value);
    if (results[6].status === 'fulfilled') setUsers(results[6].value);
    if (results[7].status === 'fulfilled') setAuditLogs(results[7].value);

    if (failures.length > 0) {
      setError(`Partial report load (${failures.join(' | ')})`);
    }
    setLoading(false);
  }, [isSuperAdmin]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const branchMap = useMemo(() => {
    const map = new Map<number, string>();
    branches.forEach((b) => map.set(Number(b.id), b.name));
    return map;
  }, [branches]);

  const medicineMap = useMemo(() => {
    const map = new Map<number, string>();
    medicines.forEach((m) => map.set(Number(m.id), m.name));
    return map;
  }, [medicines]);

  const inDateRange = useCallback(
    (rawDate?: string) => {
      if (dateError) return true; // an invalid range is not applied
      if (!startDate && !endDate) return true;
      if (!rawDate) return true;
      const d = new Date(rawDate);
      if (Number.isNaN(d.getTime())) return true;
      if (startDate && d < new Date(`${startDate}T00:00:00`)) return false;
      if (endDate && d > new Date(`${endDate}T23:59:59`)) return false;
      return true;
    },
    [startDate, endDate, dateError]
  );

  const scopedSales = useMemo(
    () =>
      sales.filter((s) => {
        const branchMatch = branchFilter === 'ALL' || String(s.branch_id) === branchFilter;
        return branchMatch && inDateRange(s.sale_date || s.created_at);
      }),
    [sales, branchFilter, inDateRange]
  );

  const scopedStock = useMemo(
    () =>
      stock.filter((s) => branchFilter === 'ALL' || String(s.branch_id) === branchFilter),
    [stock, branchFilter]
  );

  const scopedFinance = useMemo(
    () =>
      finance.filter((f) => {
        const branchMatch = branchFilter === 'ALL' || String(f.branch_id) === branchFilter;
        return branchMatch && inDateRange(f.record_date);
      }),
    [finance, branchFilter, inDateRange]
  );

  const scopedTransfers = useMemo(
    () =>
      transfers.filter((t) => {
        const branchMatch =
          branchFilter === 'ALL' ||
          String(t.from_branch_id) === branchFilter ||
          String(t.to_branch_id) === branchFilter;
        return branchMatch && inDateRange(t.created_at || t.transfer_date);
      }),
    [transfers, branchFilter, inDateRange]
  );

  const totalSalesRevenue = useMemo(
    () => scopedSales.reduce((sum, s) => sum + Number(s.total_amount || 0), 0),
    [scopedSales]
  );

  const lowStockRows = useMemo(
    () => scopedStock.filter((s) => Number(s.quantity) <= 20),
    [scopedStock]
  );

  const expiringRows = useMemo(
    () =>
      scopedStock.filter((s) => {
        const d = daysUntil(s.expiry_date);
        return d !== null && d <= 60;
      }),
    [scopedStock]
  );

  const salesByBranchChart = useMemo(() => {
    const map = new Map<number, number>();
    scopedSales.forEach((s) => {
      const bId = Number(s.branch_id);
      map.set(bId, (map.get(bId) || 0) + Number(s.total_amount || 0));
    });
    return Array.from(map.entries()).map(([bId, revenue]) => ({
      branch: branchMap.get(bId) || `Branch #${bId}`,
      revenue: Number(revenue.toFixed(2)),
    }));
  }, [scopedSales, branchMap]);

  const monthlySalesChart = useMemo(() => {
    const map = new Map<string, number>();
    scopedSales.forEach((s) => {
      const raw = s.sale_date || s.created_at;
      const d = raw ? new Date(raw) : new Date();
      const label = Number.isNaN(d.getTime())
        ? 'Current'
        : d.toLocaleDateString('en-US', { year: 'numeric', month: 'short' });
      map.set(label, (map.get(label) || 0) + Number(s.total_amount || 0));
    });
    return Array.from(map.entries()).map(([month, revenue]) => ({
      month,
      revenue: Number(revenue.toFixed(2)),
    }));
  }, [scopedSales]);

  const financeNetSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    scopedFinance.forEach((f) => {
      const cat = String(f.category || '').toUpperCase();
      if (cat.includes('INCOME') || cat.includes('REVENUE') || cat.includes('SALE')) {
        income += Number(f.amount || 0);
      } else {
        expense += Number(f.amount || 0);
      }
    });
    return { income, expense, net: income - expense };
  }, [scopedFinance]);

  const DOWNLOAD_OPTIONS: Array<{ value: ReportType; label: string }> = [
    { value: 'sales', label: 'Sales report' },
    { value: 'finance', label: 'Finance (income & expenses)' },
    { value: 'inventory', label: 'Inventory / stock report' },
    { value: 'transfers', label: 'Stock transfers' },
    { value: 'purchase-orders', label: 'Purchase orders' },
  ];

  const reportParams = () => ({
    start: startDate,
    end: endDate,
    branch_id: isSuperAdmin ? branchFilter : undefined,
  });

  const handleDownloadCsv = async () => {
    if (dateError) return;
    setDownloadBusy(true);
    try {
      await pharmacyService.downloadReportCsv(downloadType, reportParams());
    } catch (err) {
      setError(extractApiError(err, 'Could not download the report.'));
    } finally {
      setDownloadBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (dateError) return;
    setDownloadBusy(true);
    try {
      const report = await pharmacyService.getReport(downloadType, reportParams());
      downloadPdf(
        `${downloadType}-report-${todayStr()}.pdf`,
        report.title,
        report.columns,
        report.rows,
        startDate || endDate ? `Period: ${startDate || 'beginning'} to ${endDate || 'today'}` : 'All dates'
      );
    } catch (err) {
      setError(extractApiError(err, 'Could not create the PDF report.'));
    } finally {
      setDownloadBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Reports & Analytics</h1>
          <p className="mt-1 text-sm text-slate-500">
            See how your pharmacy is doing - sales, stock, money and transfers - and download reports as Excel (CSV) or PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadReports}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && <StatusAlert variant="error" title="Report loading error" message={error} onRetry={loadReports} />}

      <div className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-200 bg-white p-4">
        {isSuperAdmin && (
          <div>
            <label htmlFor="rep-branch" className="mb-1 block text-xs font-medium text-slate-600">
              Branch Scope
            </label>
            <select
              id="rep-branch"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="ALL">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="rep-start" className="mb-1 block text-xs font-medium text-slate-600">
            Start Date
          </label>
          <input
            id="rep-start"
            type="date"
            value={startDate}
            max={endDate && endDate < todayStr() ? endDate : todayStr()}
            onChange={(e) => setStartDate(e.target.value)}
            className={`rounded-lg border px-3 py-2 text-sm ${dateError ? 'border-red-400' : 'border-slate-300'}`}
          />
        </div>

        <div>
          <label htmlFor="rep-end" className="mb-1 block text-xs font-medium text-slate-600">
            End Date
          </label>
          <input
            id="rep-end"
            type="date"
            value={endDate}
            min={startDate || undefined}
            max={todayStr()}
            onChange={(e) => setEndDate(e.target.value)}
            className={`rounded-lg border px-3 py-2 text-sm ${dateError ? 'border-red-400' : 'border-slate-300'}`}
          />
        </div>

        {(startDate || endDate || (isSuperAdmin && branchFilter !== 'ALL')) && (
          <button
            type="button"
            onClick={() => {
              setStartDate('');
              setEndDate('');
              if (isSuperAdmin) setBranchFilter('ALL');
            }}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Reset filters
          </button>
        )}

        {dateError && (
          <p role="alert" className="w-full text-sm font-medium text-red-600">
            {dateError}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
        <div>
          <label htmlFor="rep-download" className="mb-1 block text-xs font-medium text-slate-700">
            Download a report (uses the branch and dates chosen above)
          </label>
          <select
            id="rep-download"
            value={downloadType}
            onChange={(e) => setDownloadType(e.target.value as ReportType)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {DOWNLOAD_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={handleDownloadCsv}
          disabled={Boolean(dateError) || downloadBusy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          <span>{downloadBusy ? 'Preparing...' : 'Excel (CSV)'}</span>
        </button>
        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={Boolean(dateError) || downloadBusy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3.5 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
        >
          <FileText className="h-4 w-4" />
          <span>PDF</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Sales Revenue" value={formatCurrency(totalSalesRevenue)} tone="teal" detail={`${scopedSales.length} invoices`} />
        <StatCard
          label="Inventory Units"
          value={formatNumber(scopedStock.reduce((s, x) => s + Number(x.quantity || 0), 0))}
          detail={`${lowStockRows.length} low-stock · ${expiringRows.length} expiring`}
        />
        <StatCard
          label="Net Finance Balance"
          value={formatCurrency(financeNetSummary.net)}
          tone={financeNetSummary.net >= 0 ? 'teal' : 'red'}
          detail={`In: ${formatCurrency(financeNetSummary.income)}`}
        />
        <StatCard
          label="Stock Transfers"
          value={formatNumber(scopedTransfers.length)}
          detail={`${scopedTransfers.filter((t) => String(t.status).toUpperCase() === 'COMPLETED').length} completed`}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Monthly Sales Revenue</h2>
          <p className="mb-4 text-xs text-slate-500">Sales aggregation over filtered period</p>
          {loading ? (
            <div className="h-64 animate-pulse rounded bg-slate-100" />
          ) : monthlySalesChart.length === 0 ? (
            <EmptyState title="No sales data" description="No sales match the selected date/branch filters." />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlySalesChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: '#475569', fontSize: 12 }} />
                  <YAxis tick={{ fill: '#475569', fontSize: 12 }} width={70} />
                  <Tooltip formatter={(val: unknown) => [formatCurrency(Number(val)), 'Revenue']} />
                  <Line type="monotone" dataKey="revenue" stroke="#0d9488" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Sales by Branch</h2>
          <p className="mb-4 text-xs text-slate-500">Branch contribution breakdown</p>
          {loading ? (
            <div className="h-64 animate-pulse rounded bg-slate-100" />
          ) : salesByBranchChart.length === 0 ? (
            <EmptyState title="No branch sales" description="Record sales to view branch comparisons." />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={salesByBranchChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="branch" tick={{ fill: '#475569', fontSize: 12 }} />
                  <YAxis tick={{ fill: '#475569', fontSize: 12 }} width={70} />
                  <Tooltip formatter={(val: unknown) => [formatCurrency(Number(val)), 'Revenue']} />
                  <Bar dataKey="revenue" fill="#0f172a" radius={[6, 6, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            Low-Stock & Expiry Report ({lowStockRows.length + expiringRows.length})
          </h2>
          {lowStockRows.length === 0 && expiringRows.length === 0 ? (
            <EmptyState title="No stock exceptions" description="All filtered batches are healthy." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Medicine</th>
                    <th className="py-2 pr-3">Batch</th>
                    <th className="py-2 pr-3">Expiry</th>
                    <th className="py-2 text-right">Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {Array.from(new Map([...lowStockRows, ...expiringRows].map((x) => [x.id, x])).values())
                    .slice(0, 8)
                    .map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 pr-3 font-medium text-slate-900">
                          {item.medicine_name || medicineMap.get(Number(item.medicine_id)) || `#${item.medicine_id}`}
                        </td>
                        <td className="py-2 pr-3 font-mono text-slate-600">{item.batch_no}</td>
                        <td className="py-2 pr-3 text-slate-600 tabular-nums">
                          {formatDate(item.expiry_date)}
                        </td>
                        <td className="py-2 text-right font-mono font-semibold text-red-700 tabular-nums">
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
          <h2 className="mb-3 text-base font-semibold text-slate-900">User & Activity Summary</h2>
          <dl className="divide-y divide-slate-100 text-sm">
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Visible User Accounts</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">{users.length}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Branch Admins</dt>
              <dd className="font-mono text-slate-900 tabular-nums">
                {users.filter((u) => u.role === 'BRANCH_ADMIN').length}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Staff Users</dt>
              <dd className="font-mono text-slate-900 tabular-nums">
                {users.filter((u) => u.role === 'USER').length}
              </dd>
            </div>
            {isSuperAdmin && (
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-500">Audit Events Logged (Latest 500)</dt>
                <dd className="font-mono font-semibold text-emerald-700 tabular-nums">
                  {auditLogs.length}
                </dd>
              </div>
            )}
          </dl>
        </div>
      </div>
    </div>
  );
};
