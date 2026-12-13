import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Plus, Search } from 'lucide-react';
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
import type { Medicine, StockItem } from '../../types/api';
import { daysUntil, formatCurrency, formatDate, formatNumber } from '../../utils/formatters';

const PAGE_SIZE = 10;

export const MedicinesPage: React.FC = () => {
  const { user } = useAuth();
  const canCreate = user?.role === 'SUPER_ADMIN' || user?.role === 'BRANCH_ADMIN';

  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [stock, setStock] = useState<StockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [rxFilter, setRxFilter] = useState<'ALL' | 'RX' | 'OTC'>('ALL');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedMedicine, setSelectedMedicine] = useState<Medicine | null>(null);
  const [editing, setEditing] = useState<Medicine | null>(null);
  const [deleting, setDeleting] = useState<Medicine | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [requiresRx, setRequiresRx] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [medList, stockList] = await Promise.all([
        pharmacyService.getMedicines(),
        pharmacyService.getStock(),
      ]);
      setMedicines(medList);
      setStock(stockList);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load medicine catalog.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stockSummaryByMed = useMemo(() => {
    const map = new Map<number, { totalQty: number; soonestExpiry: string | null; daysLeft: number | null }>();
    stock.forEach((s) => {
      const mId = Number(s.medicine_id);
      const current = map.get(mId) || { totalQty: 0, soonestExpiry: null, daysLeft: null };
      current.totalQty += Number(s.quantity || 0);
      const d = daysUntil(s.expiry_date);
      if (d !== null && (current.daysLeft === null || d < current.daysLeft)) {
        current.daysLeft = d;
        current.soonestExpiry = s.expiry_date;
      }
      map.set(mId, current);
    });
    return map;
  }, [stock]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    medicines.forEach((m) => {
      if (m.category) set.add(m.category);
    });
    return Array.from(set).sort();
  }, [medicines]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return medicines.filter((m) => {
      const isRx = Boolean(Number(m.requires_prescription) || m.requires_prescription === true);
      const matchesCat = categoryFilter === 'ALL' || m.category === categoryFilter;
      const matchesRx =
        rxFilter === 'ALL' || (rxFilter === 'RX' && isRx) || (rxFilter === 'OTC' && !isRx);
      const matchesSearch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        String(m.id).includes(q);
      return matchesCat && matchesRx && matchesSearch;
    });
  }, [medicines, search, categoryFilter, rxFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  useEffect(() => {
    setPage(1);
  }, [search, categoryFilter, rxFilter]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCategory('');
    setUnitPrice('');
    setRequiresRx(false);
    setFormError(null);
    setCreateOpen(true);
  };

  const openEdit = (med: Medicine) => {
    setEditing(med);
    setName(med.name);
    setCategory(med.category || '');
    setUnitPrice(String(med.unit_price));
    setRequiresRx(Boolean(Number(med.requires_prescription) || med.requires_prescription === true));
    setFormError(null);
    setCreateOpen(true);
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await pharmacyService.deleteMedicine(deleting.id);
      setSuccessMessage(`Medicine "${deleting.name}" deleted.`);
      setDeleting(null);
      await loadData();
    } catch (err) {
      setError(extractApiError(err, 'Failed to delete medicine.'));
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedPrice = Number(unitPrice);
    if (!name.trim() || !category.trim() || Number.isNaN(parsedPrice) || parsedPrice <= 0) {
      setFormError('Medicine name, category, and a positive unit price are required.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        category: category.trim(),
        unit_price: parsedPrice,
        requires_prescription: requiresRx,
      };
      if (editing) {
        await pharmacyService.updateMedicine(editing.id, payload);
        setSuccessMessage('Medicine updated successfully.');
      } else {
        const res = await pharmacyService.createMedicine(payload);
        setSuccessMessage(`Medicine added to catalog (ID #${res.id}).`);
      }
      setCreateOpen(false);
      setEditing(null);
      setName('');
      setCategory('');
      setUnitPrice('');
      setRequiresRx(false);
      await loadData();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to save medicine.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Medicine Catalog</h1>
          <p className="mt-1 text-sm text-slate-500">
            All medicines sold by your chain, with price, stock on hand and the nearest expiry date.
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Add Medicine</span>
          </button>
        )}
      </div>

      {successMessage && <StatusAlert variant="success" message={successMessage} />}
      {error && <StatusAlert variant="error" title="Error loading medicines" message={error} onRetry={loadData} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Total Catalog Medicines" value={formatNumber(medicines.length)} />
        <StatCard label="Categories" value={formatNumber(categories.length)} />
        <StatCard
          label="Prescription Required"
          value={formatNumber(
            medicines.filter((m) => Boolean(Number(m.requires_prescription) || m.requires_prescription === true)).length
          )}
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
              placeholder="Search medicine or category..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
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

            <select
              value={rxFilter}
              onChange={(e) => setRxFilter(e.target.value as 'ALL' | 'RX' | 'OTC')}
              aria-label="Filter by prescription requirement"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="ALL">All Types</option>
              <option value="RX">Prescription Only</option>
              <option value="OTC">Over the Counter</option>
            </select>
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
              title="No medicines found"
              description="Adjust your search or category filters."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-500">
                    <th className="px-4 py-3">Medicine</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Soonest Expiry</th>
                    <th className="px-4 py-3 text-right">Stock Units</th>
                    <th className="px-4 py-3 text-right">Selling Price</th>
                    <th className="px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginated.map((med) => {
                    const isRx = Boolean(Number(med.requires_prescription) || med.requires_prescription === true);
                    const summary = stockSummaryByMed.get(Number(med.id));
                    const expiringSoon =
                      summary?.daysLeft !== null &&
                      summary?.daysLeft !== undefined &&
                      summary.daysLeft <= 60;

                    return (
                      <tr key={med.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-slate-900">{med.name}</td>
                        <td className="px-4 py-3 text-slate-600">{med.category}</td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-700">
                          {isRx ? 'Prescription needed' : 'Over the counter'}
                        </td>
                        <td
                          className={`px-4 py-3 text-xs tabular-nums ${
                            expiringSoon ? 'font-semibold text-amber-700' : 'text-slate-500'
                          }`}
                        >
                          {summary?.soonestExpiry
                            ? `${formatDate(summary.soonestExpiry)}${expiringSoon ? ' (Expiring soon)' : ''}`
                            : 'No active batch'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-800 tabular-nums">
                          {formatNumber(summary?.totalQty ?? 0)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(med.unit_price)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedMedicine(med)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>View</span>
                            </button>
                            {canCreate && <RowActions onEdit={() => openEdit(med)} onDelete={() => setDeleting(med)} />}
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
        title={editing ? 'Edit Medicine' : 'Add Medicine'}
        subtitle={editing ? 'Change the details of this medicine' : 'Add a new medicine to your catalog'}
        onClose={() => setCreateOpen(false)}
      >
        {formError && <div className="mb-4"><StatusAlert variant="error" message={formError} /></div>}
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label htmlFor="med-name" className="mb-1 block text-sm font-medium text-slate-700">
              Medicine Name
            </label>
            <input
              id="med-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Panadol 500mg"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="med-category" className="mb-1 block text-sm font-medium text-slate-700">
              Category
            </label>
            <input
              id="med-category"
              type="text"
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Analgesic"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="med-price" className="mb-1 block text-sm font-medium text-slate-700">
              Selling Unit Price (PKR)
            </label>
            <input
              id="med-price"
              type="number"
              step="0.01"
              min="0.01"
              required
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
              placeholder="25.50"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <label className="flex items-center gap-2.5 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={requiresRx}
              onChange={(e) => setRequiresRx(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600"
            />
            <span>Requires prescription</span>
          </label>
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
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Save Medicine'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this medicine?"
        message={`"${deleting?.name ?? ''}" will be removed from the catalog. A medicine that is already used in stock, sales or orders cannot be deleted.`}
        confirmLabel="Delete medicine"
        confirmTone="danger"
        loading={deleteBusy}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />

      <Modal
        open={Boolean(selectedMedicine)}
        title="Medicine Details"
        onClose={() => setSelectedMedicine(null)}
      >
        {selectedMedicine && (
          <div className="space-y-4">
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Catalog ID</dt>
                <dd className="font-mono font-medium text-slate-900">#{selectedMedicine.id}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Name</dt>
                <dd className="font-medium text-slate-900">{selectedMedicine.name}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Category</dt>
                <dd className="text-slate-900">{selectedMedicine.category}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Unit Price</dt>
                <dd className="font-mono font-semibold text-emerald-700">
                  {formatCurrency(selectedMedicine.unit_price)}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Prescription Required</dt>
                <dd className="text-slate-900">
                  {Boolean(Number(selectedMedicine.requires_prescription) || selectedMedicine.requires_prescription === true)
                    ? 'Yes'
                    : 'No'}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </Modal>
    </div>
  );
};
