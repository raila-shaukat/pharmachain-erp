import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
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
import type { Branch, Medicine, StockItem } from '../../types/api';
import { todayStr, validateExpiry } from '../../utils/dateRules';
import { daysUntil, formatDate, formatNumber } from '../../utils/formatters';

const PAGE_SIZE = 10;

export const InventoryPage: React.FC = () => {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const canAddStock = user?.role === 'SUPER_ADMIN' || user?.role === 'BRANCH_ADMIN';

  const [stock, setStock] = useState<StockItem[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [alertFilter, setAlertFilter] = useState<'ALL' | 'LOW' | 'EXPIRING'>('ALL');
  const [page, setPage] = useState(1);

  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<StockItem | null>(null);
  const [deleting, setDeleting] = useState<StockItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [medicineId, setMedicineId] = useState('');
  const [branchId, setBranchId] = useState(user?.branch_id ? String(user.branch_id) : '');
  const [quantity, setQuantity] = useState('');
  const [batchNo, setBatchNo] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const requests: [Promise<StockItem[]>, Promise<Medicine[]>, Promise<Branch[]>] = [
        pharmacyService.getStock(),
        pharmacyService.getMedicines(),
        user?.role !== 'USER' ? pharmacyService.getBranches() : Promise.resolve([]),
      ];
      const [stockList, medList, branchList] = await Promise.all(requests);

      const scopedStock =
        !isSuperAdmin && user?.branch_id
          ? stockList.filter((s) => Number(s.branch_id) === Number(user.branch_id))
          : stockList;

      setStock(scopedStock);
      setMedicines(medList);
      setBranches(branchList);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load branch stock.'));
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, user?.branch_id, user?.role]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const medicineMap = useMemo(() => {
    const map = new Map<number, string>();
    medicines.forEach((m) => map.set(Number(m.id), m.name));
    return map;
  }, [medicines]);

  const branchMap = useMemo(() => {
    const map = new Map<number, string>();
    branches.forEach((b) => map.set(Number(b.id), b.name));
    return map;
  }, [branches]);

  const lowStockCount = useMemo(
    () => stock.filter((s) => Number(s.quantity) <= 20).length,
    [stock]
  );

  const expiringCount = useMemo(
    () =>
      stock.filter((s) => {
        const d = daysUntil(s.expiry_date);
        return d !== null && d <= 60;
      }).length,
    [stock]
  );

  const totalUnits = useMemo(
    () => stock.reduce((sum, s) => sum + Number(s.quantity || 0), 0),
    [stock]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stock.filter((item) => {
      const medName = (
        item.medicine_name ||
        medicineMap.get(Number(item.medicine_id)) ||
        ''
      ).toLowerCase();
      const matchesBranch =
        branchFilter === 'ALL' || String(item.branch_id) === branchFilter;
      const d = daysUntil(item.expiry_date);
      const matchesAlert =
        alertFilter === 'ALL' ||
        (alertFilter === 'LOW' && Number(item.quantity) <= 20) ||
        (alertFilter === 'EXPIRING' && d !== null && d <= 60);
      const matchesSearch =
        !q || medName.includes(q) || (item.batch_no || '').toLowerCase().includes(q);
      return matchesBranch && matchesAlert && matchesSearch;
    });
  }, [stock, search, branchFilter, alertFilter, medicineMap]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  useEffect(() => {
    setPage(1);
  }, [search, branchFilter, alertFilter]);

  const openAddModal = () => {
    setEditing(null);
    setFormError(null);
    setMedicineId(medicines[0] ? String(medicines[0].id) : '');
    setBranchId(
      isSuperAdmin
        ? branches[0]
          ? String(branches[0].id)
          : ''
        : user?.branch_id
        ? String(user.branch_id)
        : ''
    );
    setQuantity('');
    setBatchNo('');
    setExpiryDate('');
    setAddOpen(true);
  };

  const openEditModal = (item: StockItem) => {
    setEditing(item);
    setFormError(null);
    setMedicineId(String(item.medicine_id));
    setBranchId(String(item.branch_id));
    setQuantity(String(item.quantity));
    setBatchNo(item.batch_no || '');
    setExpiryDate(item.expiry_date ? String(item.expiry_date).slice(0, 10) : '');
    setAddOpen(true);
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await pharmacyService.deleteStock(deleting.id);
      setSuccessMessage('Stock batch deleted.');
      setDeleting(null);
      await loadData();
    } catch (err) {
      setError(extractApiError(err, 'Failed to delete stock batch.'));
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleAddStock = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedQty = Number(quantity);
    const targetBranch = isSuperAdmin ? Number(branchId) : Number(user?.branch_id);

    if (!medicineId || !targetBranch || Number.isNaN(parsedQty) || parsedQty < 0 || (!editing && parsedQty === 0) || !Number.isInteger(parsedQty) || !batchNo.trim() || !expiryDate) {
      setFormError('Medicine, branch, a whole-number quantity, batch number, and expiry date are required.');
      return;
    }
    // Expired medicine cannot be put on the shelf. (An old batch being edited may already be expired - only a changed date is checked.)
    const originalExpiry = editing?.expiry_date ? String(editing.expiry_date).slice(0, 10) : '';
    const expiryError = !editing || expiryDate !== originalExpiry ? validateExpiry(expiryDate) : null;
    if (expiryError) {
      setFormError(expiryError);
      return;
    }

    setSubmitting(true);
    try {
      if (editing) {
        await pharmacyService.updateStock(editing.id, { quantity: parsedQty, batch_no: batchNo.trim(), expiry_date: expiryDate });
        setSuccessMessage('Stock batch updated successfully.');
      } else {
        const res = await pharmacyService.addStock({
          medicine_id: Number(medicineId),
          branch_id: targetBranch,
          quantity: parsedQty,
          batch_no: batchNo.trim(),
          expiry_date: expiryDate,
        });
        setSuccessMessage(`Stock batch added successfully (ID #${res.id}).`);
      }
      setAddOpen(false);
      setEditing(null);
      await loadData();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to save stock batch.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Stock / Inventory</h1>
          <p className="mt-1 text-sm text-slate-500">
            {isSuperAdmin
              ? 'All medicine stock across every branch, batch by batch.'
              : `Medicine stock of your branch (Branch #${user?.branch_id}).`}
          </p>
        </div>

        {canAddStock && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Add Stock Batch</span>
          </button>
        )}
      </div>

      {successMessage && <StatusAlert variant="success" message={successMessage} />}
      {error && <StatusAlert variant="error" title="Error loading inventory" message={error} onRetry={loadData} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <StatCard label="Active Batches" value={formatNumber(stock.length)} />
        <StatCard label="Total Units" value={formatNumber(totalUnits)} tone="teal" />
        <StatCard
          label="Low-Stock Batches"
          value={formatNumber(lowStockCount)}
          tone={lowStockCount > 0 ? 'amber' : 'neutral'}
          detail="≤ 20 units"
        />
        <StatCard
          label="Expiring ≤ 60 Days"
          value={formatNumber(expiringCount)}
          tone={expiringCount > 0 ? 'red' : 'neutral'}
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search medicine or batch no..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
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

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(['ALL', 'LOW', 'EXPIRING'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setAlertFilter(mode)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    alertFilter === mode
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode === 'ALL' ? 'All Batches' : mode === 'LOW' ? 'Low Stock' : 'Expiring Soon'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : paginated.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No stock batches found"
              description="No inventory matches your current filters."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-500">
                    <th className="px-4 py-3">Medicine</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Batch No</th>
                    <th className="px-4 py-3">Expiry Date</th>
                    <th className="px-4 py-3 text-right">Quantity</th>
                    <th className="px-4 py-3 text-right">Condition</th>
                    {canAddStock && <th className="px-4 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginated.map((item) => {
                    const daysLeft = daysUntil(item.expiry_date);
                    const isLow = Number(item.quantity) <= 20;
                    const isExpired = daysLeft !== null && daysLeft <= 0;
                    const isExpiring = daysLeft !== null && daysLeft > 0 && daysLeft <= 60;

                    return (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {item.medicine_name || medicineMap.get(Number(item.medicine_id)) || `Medicine #${item.medicine_id}`}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {item.branch_name || branchMap.get(Number(item.branch_id)) || `Branch #${item.branch_id}`}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {item.batch_no}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                          {formatDate(item.expiry_date)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {formatNumber(item.quantity)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs font-medium">
                          {isExpired ? (
                            <span className="text-red-700">Expired</span>
                          ) : isExpiring ? (
                            <span className="text-amber-700">Expiring ({daysLeft}d)</span>
                          ) : isLow ? (
                            <span className="text-amber-700">Low Stock</span>
                          ) : (
                            <span className="text-emerald-700">Good</span>
                          )}
                        </td>
                        {canAddStock && (
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex gap-1.5">
                              <RowActions onEdit={() => openEditModal(item)} onDelete={() => setDeleting(item)} />
                            </div>
                          </td>
                        )}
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
        open={addOpen}
        title={editing ? 'Edit Stock Batch' : 'Add Stock Batch'}
        subtitle={editing ? 'Correct the quantity, batch number or expiry date' : 'Put a new batch of medicine on the shelf'}
        onClose={() => setAddOpen(false)}
      >
        {formError && <div className="mb-4"><StatusAlert variant="error" message={formError} /></div>}
        <form onSubmit={handleAddStock} className="space-y-4">
          <div>
            <label htmlFor="stock-medicine" className="mb-1 block text-sm font-medium text-slate-700">
              Medicine
            </label>
            <select
              id="stock-medicine"
              value={medicineId}
              onChange={(e) => setMedicineId(e.target.value)}
              required
              disabled={Boolean(editing)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {medicines.map((m) => (
                <option key={m.id} value={String(m.id)}>
                  {m.name} ({m.category})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="stock-branch" className="mb-1 block text-sm font-medium text-slate-700">
              Branch
            </label>
            {isSuperAdmin ? (
              <select
                id="stock-branch"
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
                id="stock-branch"
                type="text"
                disabled
                value={`Branch #${user?.branch_id} (your branch)`}
                className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600"
              />
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="stock-qty" className="mb-1 block text-sm font-medium text-slate-700">
                Quantity
              </label>
              <input
                id="stock-qty"
                type="number"
                min={editing ? '0' : '1'}
                step="1"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="100"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="stock-batch" className="mb-1 block text-sm font-medium text-slate-700">
                Batch Number
              </label>
              <input
                id="stock-batch"
                type="text"
                required
                value={batchNo}
                onChange={(e) => setBatchNo(e.target.value)}
                placeholder="B101"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="stock-expiry" className="mb-1 block text-sm font-medium text-slate-700">
              Expiry Date
            </label>
            <input
              id="stock-expiry"
              type="date"
              required
              min={editing ? undefined : todayStr()}
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Save Stock'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this stock batch?"
        message="The batch will be removed from your shelf records. Use this only to correct a mistake or remove damaged / expired stock."
        confirmLabel="Delete batch"
        confirmTone="danger"
        loading={deleteBusy}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
};
