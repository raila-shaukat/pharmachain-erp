import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { Pagination } from '../../components/common/Pagination';
import { RowActions } from '../../components/common/RowActions';
import { StatCard } from '../../components/common/StatCard';
import { StatusAlert } from '../../components/common/StatusAlert';
import { useAuth } from '../../context/AuthContext';
import { extractApiError } from '../../services/api';
import { pharmacyService } from '../../services/pharmacyService';
import type { Branch, FinanceRecord, FinanceSummaryItem } from '../../types/api';
import { todayStr, validateNotFuture } from '../../utils/dateRules';
import { formatCurrency, formatDate } from '../../utils/formatters';

const PAGE_SIZE = 10;

export const FinancePage: React.FC = () => {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const [records, setRecords] = useState<FinanceRecord[]>([]);
  const [summary, setSummary] = useState<FinanceSummaryItem[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<FinanceRecord | null>(null);
  const [recordDate, setRecordDate] = useState(todayStr());
  const [deleting, setDeleting] = useState<FinanceRecord | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [category, setCategory] = useState('EXPENSE');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [branchId, setBranchId] = useState(user?.branch_id ? String(user.branch_id) : '');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [recList, sumList, branchList] = await Promise.all([
        pharmacyService.getFinanceRecords(),
        pharmacyService.getFinanceSummary(),
        pharmacyService.getBranches(),
      ]);

      const scoped =
        !isSuperAdmin && user?.branch_id
          ? recList.filter((r) => Number(r.branch_id) === Number(user.branch_id))
          : recList;

      setRecords(scoped);
      setSummary(sumList);
      setBranches(branchList);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load finance records.'));
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, user?.branch_id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const branchMap = useMemo(() => {
    const map = new Map<number, string>();
    branches.forEach((b) => map.set(Number(b.id), b.name));
    return map;
  }, [branches]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    records.forEach((r) => {
      const cat = String(r.category || '').toUpperCase();
      const amt = Number(r.amount || 0);
      if (cat.includes('INCOME') || cat.includes('REVENUE') || cat.includes('SALE')) {
        income += amt;
      } else {
        expense += amt;
      }
    });
    return {
      income,
      expense,
      net: income - expense,
    };
  }, [records]);

  const monthlyChartData = useMemo(() => {
    const buckets = new Map<string, { month: string; income: number; expense: number }>();
    records.forEach((r) => {
      const dateObj = r.record_date ? new Date(r.record_date) : new Date();
      const key = Number.isNaN(dateObj.getTime())
        ? 'Current'
        : dateObj.toLocaleDateString('en-US', { year: 'numeric', month: 'short' });
      const entry = buckets.get(key) || { month: key, income: 0, expense: 0 };
      const cat = String(r.category || '').toUpperCase();
      if (cat.includes('INCOME') || cat.includes('REVENUE') || cat.includes('SALE')) {
        entry.income += Number(r.amount || 0);
      } else {
        entry.expense += Number(r.amount || 0);
      }
      buckets.set(key, entry);
    });
    return Array.from(buckets.values());
  }, [records]);

  const categories = useMemo(() => {
    const set = new Set<string>(['INCOME', 'EXPENSE']);
    records.forEach((r) => {
      if (r.category) set.add(String(r.category).toUpperCase());
    });
    return Array.from(set);
  }, [records]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      const cat = String(r.category || '').toUpperCase();
      const matchesCat = categoryFilter === 'ALL' || cat === categoryFilter;
      const matchesBranch =
        branchFilter === 'ALL' || String(r.branch_id) === branchFilter;
      const matchesSearch =
        !q ||
        (r.description || '').toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q) ||
        String(r.id).includes(q);
      return matchesCat && matchesBranch && matchesSearch;
    });
  }, [records, search, categoryFilter, branchFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  useEffect(() => {
    setPage(1);
  }, [search, categoryFilter, branchFilter]);

  const openCreateModal = () => {
    setEditing(null);
    setRecordDate(todayStr());
    setFormError(null);
    setCategory('EXPENSE');
    setAmount('');
    setDescription('');
    setBranchId(
      isSuperAdmin
        ? branches[0]
          ? String(branches[0].id)
          : ''
        : user?.branch_id
        ? String(user.branch_id)
        : ''
    );
    setCreateOpen(true);
  };

  const openEditModal = (rec: FinanceRecord) => {
    setEditing(rec);
    setFormError(null);
    setCategory(String(rec.category || 'EXPENSE').toUpperCase());
    setAmount(String(rec.amount));
    setDescription(rec.description || '');
    setBranchId(String(rec.branch_id));
    setRecordDate(rec.record_date ? String(rec.record_date).slice(0, 10) : todayStr());
    setCreateOpen(true);
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await pharmacyService.deleteFinanceRecord(deleting.id);
      setSuccessMessage(`Finance record #${deleting.id} deleted.`);
      setDeleting(null);
      await loadData();
    } catch (err) {
      setError(extractApiError(err, 'Failed to delete finance record.'));
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedAmount = Number(amount);
    const targetBranch = isSuperAdmin ? Number(branchId) : Number(user?.branch_id);

    if (!category.trim() || !targetBranch || Number.isNaN(parsedAmount) || parsedAmount <= 0 || !description.trim()) {
      setFormError('Category, branch, positive amount, and description are required.');
      return;
    }

    const dateError = validateNotFuture(recordDate, 'Date');
    if (dateError) {
      setFormError(dateError);
      return;
    }

    setSubmitting(true);
    try {
      if (editing) {
        await pharmacyService.updateFinanceRecord(editing.id, {
          category: category.trim().toUpperCase(),
          amount: parsedAmount,
          description: description.trim(),
          record_date: recordDate,
        });
        setSuccessMessage(`Finance record #${editing.id} updated.`);
      } else {
        const res = await pharmacyService.createFinanceRecord({
          category: category.trim().toUpperCase(),
          amount: parsedAmount,
          description: description.trim(),
          branch_id: targetBranch,
          record_date: recordDate,
        });
        setSuccessMessage(`Finance record #${res.id} added.`);
      }
      setCreateOpen(false);
      setEditing(null);
      await loadData();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to save finance record.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Finance - Income & Expenses</h1>
          <p className="mt-1 text-sm text-slate-500">
            Write down the money coming in (income) and going out (expenses) for each branch.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Add Finance Record</span>
        </button>
      </div>

      {successMessage && <StatusAlert variant="success" message={successMessage} />}
      {error && <StatusAlert variant="error" title="Finance error" message={error} onRetry={loadData} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Total Income" value={formatCurrency(totals.income)} tone="teal" />
        <StatCard label="Total Expenses" value={formatCurrency(totals.expense)} tone="amber" />
        <StatCard
          label="Net Balance"
          value={formatCurrency(totals.net)}
          tone={totals.net >= 0 ? 'teal' : 'red'}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">Monthly Income vs Expense</h2>
            <p className="text-xs text-slate-500">Grouped by record date and category convention</p>
          </div>
          {monthlyChartData.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500">
              No finance records available to chart.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: '#475569', fontSize: 12 }} tickLine={false} />
                  <YAxis tick={{ fill: '#475569', fontSize: 12 }} axisLine={false} tickLine={false} width={70} />
                  <Tooltip
                    formatter={(value: unknown) => formatCurrency(Number(value))}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#e2e8f0',
                      borderRadius: '0.5rem',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="income" name="Income" fill="#0d9488" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expense" name="Expense" fill="#d97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Backend Summary API</h2>
          <p className="mb-3 text-xs text-slate-500">Total of each type of entry, per branch</p>
          {summary.length === 0 ? (
            <EmptyState
              title="No summary rows"
              description="Summary rows grouped by branch and category will appear here."
            />
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {summary.map((item, idx) => (
                <li key={idx} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-semibold text-slate-900">{item.category}</p>
                    <p className="text-slate-500">
                      {item.branch_name ||
                        (item.branch_id ? branchMap.get(Number(item.branch_id)) || `Branch #${item.branch_id}` : 'All')}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(item.total_amount ?? item.total ?? item.amount ?? 0)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search description or category..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="ALL">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            {isSuperAdmin && (
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                aria-label="Filter by branch"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
              >
                <option value="ALL">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : paginated.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No finance records found"
              description="Add an income or expense record to track branch cash flow."
              actionLabel="Add Finance Record"
              onAction={openCreateModal}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-500">
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginated.map((rec) => {
                    const isIncome = String(rec.category || '').toUpperCase().includes('INCOME');
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs text-slate-500">#{rec.id}</td>
                        <td
                          className={`px-4 py-3 text-xs font-semibold ${
                            isIncome ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {rec.category}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {rec.branch_name || branchMap.get(Number(rec.branch_id)) || `Branch #${rec.branch_id}`}
                        </td>
                        <td className="px-4 py-3 text-slate-800">{rec.description}</td>
                        <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">
                          {formatDate(rec.record_date)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(rec.amount)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-1.5">
                            <RowActions onEdit={() => openEditModal(rec)} onDelete={() => setDeleting(rec)} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              totalItems={filtered.length}
              onPageChange={setPage}
            />
          </>
        )}
      </div>

      <Modal
        open={createOpen}
        title={editing ? 'Edit Finance Record' : 'Add Finance Record'}
        subtitle={editing ? 'Correct this income / expense entry' : 'Record money coming in or going out'}
        onClose={() => setCreateOpen(false)}
      >
        {formError && <div className="mb-4"><StatusAlert variant="error" message={formError} /></div>}
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label htmlFor="fin-cat" className="mb-1 block text-sm font-medium text-slate-700">
              Category
            </label>
            <select
              id="fin-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="INCOME">INCOME</option>
              <option value="EXPENSE">EXPENSE</option>
            </select>
          </div>

          <div>
            <label htmlFor="fin-branch" className="mb-1 block text-sm font-medium text-slate-700">
              Branch
            </label>
            {isSuperAdmin ? (
              <select
                id="fin-branch"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                required
                disabled={Boolean(editing)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {branches.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="fin-branch"
                type="text"
                disabled
                value={`Branch #${user?.branch_id}`}
                className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600"
              />
            )}
          </div>

          <div>
            <label htmlFor="fin-amount" className="mb-1 block text-sm font-medium text-slate-700">
              Amount (PKR)
            </label>
            <input
              id="fin-amount"
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="5000"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="fin-date" className="mb-1 block text-sm font-medium text-slate-700">
              Date
            </label>
            <input
              id="fin-date"
              type="date"
              required
              max={todayStr()}
              value={recordDate}
              onChange={(e) => setRecordDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <p className="mt-1 text-xs text-slate-500">Future dates are not allowed.</p>
          </div>

          <div>
            <label htmlFor="fin-desc" className="mb-1 block text-sm font-medium text-slate-700">
              Description
            </label>
            <textarea
              id="fin-desc"
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Branch operational expenses"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Save Record'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this record?"
        message="This income / expense entry will be permanently removed from your finance totals."
        confirmLabel="Delete record"
        confirmTone="danger"
        loading={deleteBusy}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
};
