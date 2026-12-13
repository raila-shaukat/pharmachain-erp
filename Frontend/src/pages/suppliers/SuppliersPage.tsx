import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Plus, Search } from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { Pagination } from '../../components/common/Pagination';
import { RowActions } from '../../components/common/RowActions';
import { ANY_PHONE_HINT, validateContact } from '../../utils/phone';
import { StatCard } from '../../components/common/StatCard';
import { StatusAlert } from '../../components/common/StatusAlert';
import { useAuth } from '../../context/AuthContext';
import { extractApiError } from '../../services/api';
import { pharmacyService } from '../../services/pharmacyService';
import type { Supplier } from '../../types/api';
import { formatNumber } from '../../utils/formatters';

const PAGE_SIZE = 10;

export const SuppliersPage: React.FC = () => {
  const { user } = useAuth();
  const canCreate = user?.role === 'SUPER_ADMIN' || user?.role === 'BRANCH_ADMIN';

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [deleting, setDeleting] = useState<Supplier | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await pharmacyService.getSuppliers();
      setSuppliers(list);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load suppliers.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.contact.toLowerCase().includes(q) ||
        String(s.id).includes(q)
    );
  }, [suppliers, search]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  useEffect(() => {
    setPage(1);
  }, [search]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setContact('');
    setFormError(null);
    setCreateOpen(true);
  };

  const openEdit = (s: Supplier) => {
    setEditing(s);
    setName(s.name);
    setContact(s.contact || '');
    setFormError(null);
    setCreateOpen(true);
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await pharmacyService.deleteSupplier(deleting.id);
      setSuccessMessage(`Supplier "${deleting.name}" deleted.`);
      setDeleting(null);
      await loadSuppliers();
    } catch (err) {
      setError(extractApiError(err, 'Failed to delete supplier.'));
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const contactError = validateContact(contact);
    if (contactError) {
      setFormError(contactError);
      return;
    }
    if (!name.trim() || !contact.trim()) {
      setFormError('Supplier name and contact information are required.');
      return;
    }

    setSubmitting(true);
    try {
      if (editing) {
        await pharmacyService.updateSupplier(editing.id, { name: name.trim(), contact: contact.trim() });
        setSuccessMessage('Supplier updated successfully.');
      } else {
        const res = await pharmacyService.createSupplier({
          name: name.trim(),
          contact: contact.trim(),
        });
        setSuccessMessage(`Supplier added successfully (ID #${res.id}).`);
      }
      setCreateOpen(false);
      setEditing(null);
      setName('');
      setContact('');
      await loadSuppliers();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to save supplier.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Supplier Management</h1>
          <p className="mt-1 text-sm text-slate-500">
            The companies and distributors you buy medicines from.
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Add Supplier</span>
          </button>
        )}
      </div>

      {successMessage && <StatusAlert variant="success" message={successMessage} />}
      {error && <StatusAlert variant="error" title="Error loading suppliers" message={error} onRetry={loadSuppliers} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard label="Registered Suppliers" value={formatNumber(suppliers.length)} />
        <StatCard label="Matching Search" value={formatNumber(filtered.length)} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 p-4">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search supplier name or contact..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none"
            />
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
              title="No suppliers found"
              description="Adjust your search query or register a new supplier."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-500">
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Supplier Name</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginated.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                        #{s.id}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{s.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{s.contact}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedSupplier(s)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View</span>
                          </button>
                          {canCreate && <RowActions onEdit={() => openEdit(s)} onDelete={() => setDeleting(s)} />}
                        </div>
                      </td>
                    </tr>
                  ))}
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
        title={editing ? 'Edit Supplier' : 'Add Supplier'}
        subtitle={editing ? 'Change the details of this supplier' : 'Add a company you buy medicines from'}
        onClose={() => setCreateOpen(false)}
      >
        {formError && <div className="mb-4"><StatusAlert variant="error" message={formError} /></div>}
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label htmlFor="sup-name" className="mb-1 block text-sm font-medium text-slate-700">
              Supplier Name
            </label>
            <input
              id="sup-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="MediSupply Pakistan"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="sup-contact" className="mb-1 block text-sm font-medium text-slate-700">
              Contact Information
            </label>
            <input
              id="sup-contact"
              type="text"
              required
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="0300-1234567 or sales@company.com"
              maxLength={100}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
            <p className="mt-1 text-xs text-slate-500">{ANY_PHONE_HINT}, or an email address.</p>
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
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Save Supplier'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this supplier?"
        message={`"${deleting?.name ?? ''}" will be removed. A supplier that already has purchase orders cannot be deleted.`}
        confirmLabel="Delete supplier"
        confirmTone="danger"
        loading={deleteBusy}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />

      <Modal
        open={Boolean(selectedSupplier)}
        title="Supplier Details"
        onClose={() => setSelectedSupplier(null)}
      >
        {selectedSupplier && (
          <dl className="divide-y divide-slate-100 text-sm">
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Supplier ID</dt>
              <dd className="font-mono font-medium text-slate-900">#{selectedSupplier.id}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Company Name</dt>
              <dd className="font-medium text-slate-900">{selectedSupplier.name}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Contact</dt>
              <dd className="font-mono text-slate-900">{selectedSupplier.contact}</dd>
            </div>
          </dl>
        )}
      </Modal>
    </div>
  );
};
