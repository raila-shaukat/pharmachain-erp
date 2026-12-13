import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, FileText, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { Pagination } from '../../components/common/Pagination';
import { StatusAlert } from '../../components/common/StatusAlert';
import { useAuth } from '../../context/AuthContext';
import { useModules } from '../../context/ModulesContext';
import { extractApiError } from '../../services/api';
import { pharmacyService } from '../../services/pharmacyService';
import type { Branch, CustomModule, ModuleField, ModuleRecord } from '../../types/api';
import { todayStr } from '../../utils/dateRules';
import { cleanPhoneInput, validateAnyPhone } from '../../utils/phone';
import { downloadCsv, downloadPdf } from '../../utils/exporters';
import { formatDate, formatDateTime } from '../../utils/formatters';
import { getModuleIcon } from '../../utils/moduleIcons';

const PAGE_SIZE = 10;
const INPUT = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20';

function displayValue(field: ModuleField, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (field.type === 'checkbox') return value ? 'Yes' : 'No';
  if (field.type === 'date') return formatDate(String(value));
  return String(value);
}

// The screen for ANY module the Super Admin created in the Module Builder.
export const DynamicModulePage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { modules, loaded } = useModules();
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const canDelete = user?.role !== 'USER';
  const moduleInfo = useMemo(() => modules.find((m) => m.slug === slug), [modules, slug]);

  const [moduleDef, setModuleDef] = useState<CustomModule | null>(null);
  const [records, setRecords] = useState<ModuleRecord[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [branchFilter, setBranchFilter] = useState('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ModuleRecord | null>(null);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [formBranch, setFormBranch] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<ModuleRecord | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    if (!moduleInfo) return;
    setLoading(true);
    setError(null);
    try {
      const res = await pharmacyService.getModuleRecords(moduleInfo.id, branchFilter);
      setModuleDef(res.module);
      setRecords(res.records);
      if (isSuperAdmin && branches.length === 0) setBranches(await pharmacyService.getBranches());
    } catch (err) {
      setError(extractApiError(err, 'Could not load this module.'));
    } finally {
      setLoading(false);
    }
  }, [moduleInfo, branchFilter, isSuperAdmin, branches.length]);

  useEffect(() => {
    setPage(1);
    setSearch('');
    setBranchFilter('ALL');
    setModuleDef(null);
    setRecords([]);
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  const fields = moduleDef?.fields ?? [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter((r) => fields.some((f) => displayValue(f, r.data[f.key]).toLowerCase().includes(q)));
  }, [records, search, fields]);
  const paginated = useMemo(() => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [filtered, page]);
  useEffect(() => setPage(1), [search]);

  const openCreate = () => {
    const initial: Record<string, unknown> = {};
    fields.forEach((f) => { initial[f.key] = f.type === 'checkbox' ? false : ''; });
    setValues(initial);
    setEditing(null);
    setFormBranch('');
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (rec: ModuleRecord) => {
    const initial: Record<string, unknown> = {};
    fields.forEach((f) => { initial[f.key] = rec.data[f.key] ?? (f.type === 'checkbox' ? false : ''); });
    setValues(initial);
    setEditing(rec);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduleDef) return;
    setFormError(null);
    for (const f of fields) {
      const v = values[f.key];
      if (f.required && f.type !== 'checkbox' && (v === '' || v === null || v === undefined)) {
        setFormError(`"${f.label}" is required.`);
        return;
      }
      if (f.type === 'phone' && v) {
        const phoneError = validateAnyPhone(String(v));
        if (phoneError) { setFormError(`"${f.label}": ${phoneError}`); return; }
      }
      if (f.type === 'date' && v) {
        if (f.date_rule === 'not_future' && String(v) > todayStr()) { setFormError(`"${f.label}" cannot be in the future.`); return; }
        if (f.date_rule === 'not_past' && String(v) < todayStr()) { setFormError(`"${f.label}" cannot be in the past.`); return; }
      }
    }
    if (!editing && moduleDef.branch_scoped && isSuperAdmin && !formBranch) {
      setFormError('Please choose the branch this record belongs to.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await pharmacyService.updateModuleRecord(moduleDef.id, editing.id, values);
        setSuccess('Record updated.');
      } else {
        await pharmacyService.createModuleRecord(moduleDef.id, values, formBranch ? Number(formBranch) : undefined);
        setSuccess('Record added.');
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setFormError(extractApiError(err, 'Could not save the record.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting || !moduleDef) return;
    setDeleteBusy(true);
    try {
      await pharmacyService.deleteModuleRecord(moduleDef.id, deleting.id);
      setSuccess('Record deleted.');
      setDeleting(null);
      await load();
    } catch (err) {
      setError(extractApiError(err, 'Could not delete the record.'));
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const exportColumns = [
    { key: '__id', label: 'ID' },
    ...(moduleDef?.branch_scoped ? [{ key: '__branch', label: 'Branch' }] : []),
    ...fields.map((f) => ({ key: f.key, label: f.label })),
  ];
  const exportRows = filtered.map((r) => ({
    __id: r.id,
    __branch: r.branch_name || '',
    ...Object.fromEntries(fields.map((f) => [f.key, f.type === 'checkbox' ? (r.data[f.key] ? 'Yes' : 'No') : r.data[f.key] ?? ''])),
  }));

  if (!loaded) return <div className="h-40 animate-pulse rounded-xl bg-white" />;
  if (!moduleInfo) {
    return (
      <EmptyState
        title="Module not found"
        description="This module does not exist, is switched off, or your account is not allowed to open it."
      />
    );
  }

  const Icon = getModuleIcon(moduleInfo.icon);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <Icon className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{moduleInfo.name}</h1>
            <p className="mt-0.5 text-sm text-slate-500">{moduleInfo.description || 'Records for this module.'}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadCsv(`${moduleInfo.slug}.csv`, exportColumns, exportRows)}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /><span>Excel (CSV)</span>
          </button>
          <button
            type="button"
            onClick={() => downloadPdf(`${moduleInfo.slug}.pdf`, moduleInfo.name, exportColumns, exportRows)}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <FileText className="h-4 w-4" /><span>PDF</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            disabled={!moduleDef}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" /><span>Add New</span>
          </button>
        </div>
      </div>

      {success && <StatusAlert variant="success" message={success} />}
      {error && <StatusAlert variant="error" title="Something went wrong" message={error} onRetry={load} />}

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search..."
              className={`${INPUT} pl-9`}
            />
          </div>
          {isSuperAdmin && moduleInfo.branch_scoped && (
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              aria-label="Filter by branch"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="ALL">All Branches</option>
              {branches.map((b) => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
            </select>
          )}
        </div>

        {loading ? (
          <div className="space-y-3 p-6">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />)}</div>
        ) : paginated.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="Nothing here yet"
              description="Click “Add New” to create the first record in this module."
              actionLabel="Add New"
              onAction={openCreate}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-emerald-50/60 text-xs font-medium text-slate-600">
                    <th className="px-4 py-3">#</th>
                    {moduleInfo.branch_scoped && <th className="px-4 py-3">Branch</th>}
                    {fields.map((f) => <th key={f.key} className="px-4 py-3">{f.label}</th>)}
                    <th className="px-4 py-3">Added</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginated.map((rec) => (
                    <tr key={rec.id} className="hover:bg-emerald-50/30">
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">#{rec.id}</td>
                      {moduleInfo.branch_scoped && <td className="px-4 py-3 text-xs text-slate-600">{rec.branch_name || '—'}</td>}
                      {fields.map((f) => <td key={f.key} className="px-4 py-3 text-slate-800">{displayValue(f, rec.data[f.key])}</td>)}
                      <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">{formatDateTime(rec.created_at)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button type="button" onClick={() => openEdit(rec)} className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-emerald-50">
                            <Pencil className="h-3.5 w-3.5" /><span>Edit</span>
                          </button>
                          {canDelete && (
                            <button type="button" onClick={() => setDeleting(rec)} className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50">
                              <Trash2 className="h-3.5 w-3.5" /><span>Delete</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} totalItems={filtered.length} onPageChange={setPage} />
          </>
        )}
      </div>

      <Modal
        open={formOpen}
        title={editing ? `Edit ${moduleInfo.name} record` : `Add to ${moduleInfo.name}`}
        onClose={() => setFormOpen(false)}
      >
        {formError && <div className="mb-4"><StatusAlert variant="error" message={formError} /></div>}
        <form onSubmit={handleSave} className="space-y-4">
          {!editing && moduleDef?.branch_scoped && isSuperAdmin && (
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Branch</label>
              <select value={formBranch} onChange={(e) => setFormBranch(e.target.value)} className={INPUT}>
                <option value="">Select branch...</option>
                {branches.map((b) => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
              </select>
            </div>
          )}
          {fields.map((f) => (
            <div key={f.key}>
              {f.type === 'checkbox' ? (
                <label className="flex items-center gap-2.5 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(values[f.key])}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.checked }))}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                  />
                  <span>{f.label}</span>
                </label>
              ) : (
                <>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    {f.label}{f.required && <span className="text-red-600"> *</span>}
                  </label>
                  {f.type === 'textarea' ? (
                    <textarea rows={3} value={String(values[f.key] ?? '')} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} className={INPUT} />
                  ) : f.type === 'select' ? (
                    <select value={String(values[f.key] ?? '')} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} className={INPUT}>
                      <option value="">Select...</option>
                      {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input
                      type={f.type === 'phone' ? 'tel' : f.type}
                      step={f.type === 'number' ? 'any' : undefined}
                      min={f.type === 'date' && f.date_rule === 'not_past' ? todayStr() : undefined}
                      max={f.type === 'date' && f.date_rule === 'not_future' ? todayStr() : undefined}
                      value={String(values[f.key] ?? '')}
                      onChange={(e) => setValues((v) => ({ ...v, [f.key]: f.type === 'phone' ? cleanPhoneInput(e.target.value) : e.target.value }))}
                      maxLength={f.type === 'phone' ? 16 : undefined}
                      placeholder={f.type === 'phone' ? '0300-1234567' : undefined}
                      className={INPUT}
                    />
                  )}
                </>
              )}
            </div>
          ))}
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60">
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this record?"
        message="This record will be permanently removed. This cannot be undone."
        confirmLabel="Delete"
        confirmTone="danger"
        loading={deleteBusy}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
};
