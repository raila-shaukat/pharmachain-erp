import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Plus, Search } from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { Pagination } from '../../components/common/Pagination';
import { RowActions } from '../../components/common/RowActions';
import { ANY_PHONE_HINT, cleanPhoneInput, validateAnyPhone } from '../../utils/phone';
import { StatCard } from '../../components/common/StatCard';
import { StatusAlert } from '../../components/common/StatusAlert';
import { extractApiError } from '../../services/api';
import { pharmacyService } from '../../services/pharmacyService';
import type { Branch } from '../../types/api';
import { formatDateTime, formatNumber } from '../../utils/formatters';

const PAGE_SIZE = 10;

export const BranchesPage: React.FC = () => {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [deleting, setDeleting] = useState<Branch | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadBranches = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await pharmacyService.getBranches();
      setBranches(list);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load branches from backend.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBranches();
  }, [loadBranches]);

  const cities = useMemo(() => {
    const unique = new Set<string>();
    branches.forEach((b) => {
      if (b.city) unique.add(b.city);
    });
    return Array.from(unique).sort();
  }, [branches]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branches.filter((b) => {
      const matchesCity = cityFilter === 'ALL' || b.city === cityFilter;
      const matchesSearch =
        !q ||
        b.name.toLowerCase().includes(q) ||
        b.city.toLowerCase().includes(q) ||
        b.phone.toLowerCase().includes(q) ||
        String(b.id).includes(q);
      return matchesCity && matchesSearch;
    });
  }, [branches, search, cityFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  const paginated = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, currentPage]);

  useEffect(() => {
    setPage(1);
  }, [search, cityFilter]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCity('');
    setPhone('');
    setFormError(null);
    setCreateOpen(true);
  };

  const openEdit = (branch: Branch) => {
    setEditing(branch);
    setName(branch.name);
    setCity(branch.city || '');
    setPhone(branch.phone || '');
    setFormError(null);
    setCreateOpen(true);
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await pharmacyService.deleteBranch(deleting.id);
      setSuccessMessage(`Branch "${deleting.name}" deleted.`);
      setDeleting(null);
      await loadBranches();
    } catch (err) {
      setError(extractApiError(err, 'Failed to delete branch.'));
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const phoneError = validateAnyPhone(phone);
    if (phoneError) {
      setFormError(phoneError);
      return;
    }
    if (!name.trim() || !city.trim() || !phone.trim()) {
      setFormError('Branch name, city, and phone number are required.');
      return;
    }

    setSubmitting(true);
    try {
      if (editing) {
        await pharmacyService.updateBranch(editing.id, { name: name.trim(), city: city.trim(), phone: phone.trim() });
        setSuccessMessage('Branch updated successfully.');
      } else {
        const res = await pharmacyService.createBranch({
          name: name.trim(),
          city: city.trim(),
          phone: phone.trim(),
        });
        setSuccessMessage(`Branch created successfully (ID #${res.id}).`);
        setPage(Number.MAX_SAFE_INTEGER); // jump to the last page so the new branch is visible
      }
      setCreateOpen(false);
      setEditing(null);
      setName('');
      setCity('');
      setPhone('');
      await loadBranches();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to save branch.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Branch Management</h1>
          <p className="mt-1 text-sm text-slate-500">
            Add, change or remove the pharmacy locations (branches) of your chain.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Add Branch</span>
        </button>
      </div>

      {successMessage && <StatusAlert variant="success" message={successMessage} />}
      {error && <StatusAlert variant="error" title="Error loading branches" message={error} onRetry={loadBranches} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Total Branches" value={formatNumber(branches.length)} />
        <StatCard label="Cities Covered" value={formatNumber(cities.length)} />
        <StatCard label="Filtered Results" value={formatNumber(filtered.length)} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search branch name, city, phone..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            aria-label="Filter by city"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-emerald-600 focus:outline-none"
          >
            <option value="ALL">All Cities</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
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
              title="No branches found"
              description="Adjust your search filter or add a new pharmacy branch."
              actionLabel="Add Branch"
              onAction={openCreate}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-500">
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Branch Name</th>
                    <th className="px-4 py-3">City</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginated.map((branch) => (
                    <tr key={branch.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                        #{branch.id}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{branch.name}</td>
                      <td className="px-4 py-3 text-slate-600">{branch.city}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                        {branch.phone}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedBranch(branch)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Details</span>
                          </button>
                          <RowActions onEdit={() => openEdit(branch)} onDelete={() => setDeleting(branch)} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={currentPage}
              pageSize={PAGE_SIZE}
              totalItems={filtered.length}
              onPageChange={setPage}
            />
          </>
        )}
      </div>

      <Modal
        open={createOpen}
        title={editing ? 'Edit Branch' : 'Add New Branch'}
        subtitle={editing ? 'Change the details of this pharmacy branch' : 'Add a new pharmacy location to your chain'}
        onClose={() => setCreateOpen(false)}
      >
        {formError && <div className="mb-4"><StatusAlert variant="error" message={formError} /></div>}
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label htmlFor="branch-name" className="mb-1 block text-sm font-medium text-slate-700">
              Branch Name
            </label>
            <input
              id="branch-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Pharmacy - Karachi Clifton"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>
          <div>
            <label htmlFor="branch-city" className="mb-1 block text-sm font-medium text-slate-700">
              City
            </label>
            <input
              id="branch-city"
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Karachi"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>
          <div>
            <label htmlFor="branch-phone" className="mb-1 block text-sm font-medium text-slate-700">
              Phone Number
            </label>
            <input
              id="branch-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(cleanPhoneInput(e.target.value))}
              inputMode="tel"
              maxLength={16}
              placeholder="051-1234567"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
            <p className="mt-1 text-xs text-slate-500">{ANY_PHONE_HINT}</p>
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
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Save Branch'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this branch?"
        message={`"${deleting?.name ?? ''}" will be removed. A branch that still has staff, stock or sales cannot be deleted.`}
        confirmLabel="Delete branch"
        confirmTone="danger"
        loading={deleteBusy}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />

      <Modal
        open={Boolean(selectedBranch)}
        title="Branch Details"
        onClose={() => setSelectedBranch(null)}
      >
        {selectedBranch && (
          <dl className="divide-y divide-slate-100 text-sm">
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Branch ID</dt>
              <dd className="font-mono font-medium text-slate-900">#{selectedBranch.id}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Name</dt>
              <dd className="font-medium text-slate-900">{selectedBranch.name}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">City</dt>
              <dd className="text-slate-900">{selectedBranch.city}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Phone</dt>
              <dd className="font-mono text-slate-900">{selectedBranch.phone}</dd>
            </div>
            {selectedBranch.created_at && (
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-500">Created At</dt>
                <dd className="text-slate-700 tabular-nums">
                  {formatDateTime(selectedBranch.created_at)}
                </dd>
              </div>
            )}
          </dl>
        )}
      </Modal>
    </div>
  );
};
