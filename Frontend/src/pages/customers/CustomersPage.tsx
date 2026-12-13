
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Plus, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { cleanPhoneInput, MOBILE_HINT, validateMobile } from '../../utils/phone';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { Pagination } from '../../components/common/Pagination';
import { RowActions } from '../../components/common/RowActions';
import { StatCard } from '../../components/common/StatCard';
import { StatusAlert } from '../../components/common/StatusAlert';
import { extractApiError } from '../../services/api';
import { pharmacyService } from '../../services/pharmacyService';
import type { Branch, Customer, SaleRecord } from '../../types/api';
import { formatCurrency, formatDateTime, formatNumber } from '../../utils/formatters';

const PAGE_SIZE = 10;

export const CustomersPage: React.FC = () => {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const canDelete = user?.role === 'SUPER_ADMIN' || user?.role === 'BRANCH_ADMIN';
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState<Customer | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [branchId, setBranchId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Only the Super Admin needs the branch list (cashiers / branch admins are tied to their own branch).
      const [custList, salesList, branchList] = await Promise.all([
        pharmacyService.getCustomers(),
        pharmacyService.getSales(),
        isSuperAdmin ? pharmacyService.getBranches() : Promise.resolve([] as Branch[]),
      ]);

      setCustomers(custList);
      setSales(salesList);
      setBranches(branchList);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load customers.'));
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter(
      (c) =>
        !q ||
        (c.name || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        String(c.id).includes(q)
    );
  }, [customers, search]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  useEffect(() => {
    setPage(1);
  }, [search]);

  const customerSales = useMemo(() => {
    if (!selectedCustomer) return [];
    return sales.filter((s) => Number(s.customer_id) === Number(selectedCustomer.id));
  }, [selectedCustomer, sales]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setBranchId('');
    setFormError(null);
    setCreateOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setName(c.name || '');
    setPhone(c.phone || '');
    setBranchId(c.branch_id ? String(c.branch_id) : '');
    setFormError(null);
    setCreateOpen(true);
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await pharmacyService.deleteCustomer(deleting.id);
      setSuccessMessage(`Customer "${deleting.name}" deleted.`);
      setDeleting(null);
      await loadData();
    } catch (err) {
      setError(extractApiError(err, 'Failed to delete customer.'));
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const phoneError = validateMobile(phone);
    if (phoneError) {
      setFormError(phoneError);
      return;
    }
    if (!name.trim() || !phone.trim() || (isSuperAdmin && !branchId)) {
      setFormError(isSuperAdmin ? 'Customer name, phone number and branch are required.' : 'Customer name and phone number are required.');
      return;
    }

    setSubmitting(true);
    try {
      if (editing) {
        await pharmacyService.updateCustomer(editing.id, {
          name: name.trim(),
          phone: phone.trim(),
          ...(isSuperAdmin && branchId ? { branch_id: Number(branchId) } : {}),
        });
        setSuccessMessage('Customer updated successfully.');
      } else {
        // For non-Super-Admins the server uses the branch from the login token, never this value.
        const res = await pharmacyService.createCustomer({
          name: name.trim(),
          phone: phone.trim(),
          branch_id: isSuperAdmin ? Number(branchId) : Number(user?.branch_id),
        });
        setSuccessMessage(`Customer registered successfully (ID #${res.id}).`);
      }
      setCreateOpen(false);
      setEditing(null);
      setName('');
      setPhone('');
      setBranchId('');
      await loadData();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to save customer.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Customer Management</h1>
          <p className="mt-1 text-sm text-slate-500">
            People who buy from your pharmacy. Add them here so you can attach them to bills.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Add Customer</span>
        </button>
      </div>

      {successMessage && <StatusAlert variant="success" message={successMessage} />}
      {error && <StatusAlert variant="error" title="Error loading customers" message={error} onRetry={loadData} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard label="Total Customers" value={formatNumber(customers.length)} />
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
              placeholder="Search customer name or phone..."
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
              title="No customers found"
              description="Add a customer to attach them to POS sales invoices."
              actionLabel="Add Customer"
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
                    <th className="px-4 py-3">Customer Name</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3 text-right">Details & History</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginated.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                        #{c.id}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{c.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{c.phone}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedCustomer(c)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View</span>
                          </button>
                          <RowActions onEdit={() => openEdit(c)} onDelete={canDelete ? () => setDeleting(c) : undefined} />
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
        title={editing ? 'Edit Customer' : 'Add Customer'}
        subtitle={editing ? 'Change the details of this customer' : 'Register a new customer'}
        onClose={() => setCreateOpen(false)}
      >
        {formError && <div className="mb-4"><StatusAlert variant="error" message={formError} /></div>}
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label htmlFor="cust-name" className="mb-1 block text-sm font-medium text-slate-700">
              Customer Name
            </label>
            <input
              id="cust-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ali Khan"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="cust-phone" className="mb-1 block text-sm font-medium text-slate-700">
              Phone Number
            </label>
            <input
              id="cust-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(cleanPhoneInput(e.target.value))}
              placeholder="0300-1234567"
              inputMode="tel"
              maxLength={16}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
            <p className="mt-1 text-xs text-slate-500">{MOBILE_HINT}</p>
          </div>

          {isSuperAdmin && (
          <div>
            <label htmlFor="cust-branch" className="mb-1 block text-sm font-medium text-slate-700">
              Branch
            </label>
            <select
              id="cust-branch"
              required
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            >
              <option value="">Select Branch</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </div>
          )}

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
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Save Customer'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this customer?"
        message={`"${deleting?.name ?? ''}" will be removed. Their past bills are kept.`}
        confirmLabel="Delete customer"
        confirmTone="danger"
        loading={deleteBusy}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />

      <Modal
        open={Boolean(selectedCustomer)}
        title="Customer Profile & Purchase History"
        onClose={() => setSelectedCustomer(null)}
        maxWidthClass="max-w-xl"
      >
        {selectedCustomer && (
          <div className="space-y-5">
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Customer ID</dt>
                <dd className="font-mono font-medium text-slate-900">#{selectedCustomer.id}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Name</dt>
                <dd className="font-medium text-slate-900">{selectedCustomer.name}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Phone</dt>
                <dd className="font-mono text-slate-900">{selectedCustomer.phone}</dd>
              </div>
            </dl>

            <div>
              <h3 className="mb-2 text-xs font-semibold text-slate-700">
                Recorded Branch Invoices ({customerSales.length})
              </h3>
              {customerSales.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                  No sales linked to this customer in accessible branch records.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                        <th className="px-3 py-2">Invoice</th>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {customerSales.map((s) => (
                        <tr key={s.id}>
                          <td className="px-3 py-2 font-mono font-medium text-slate-900">#{s.id}</td>
                          <td className="px-3 py-2 text-slate-600 tabular-nums">
                            {formatDateTime(s.sale_date || s.created_at)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                            {formatCurrency(s.total_amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
