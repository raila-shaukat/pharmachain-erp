import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Power, Puzzle, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { StatusAlert } from '../../components/common/StatusAlert';
import { useModules } from '../../context/ModulesContext';
import { extractApiError } from '../../services/api';
import { pharmacyService } from '../../services/pharmacyService';
import type { CustomModule, ModuleDateRule, ModuleFieldType, UserRole } from '../../types/api';
import { ICON_OPTIONS, getModuleIcon } from '../../utils/moduleIcons';

const INPUT = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20';

const TYPE_LABELS: Record<ModuleFieldType, string> = {
  text: 'Short text',
  textarea: 'Long text',
  number: 'Number',
  date: 'Date',
  select: 'Dropdown list',
  checkbox: 'Yes / No tick box',
  email: 'Email',
  phone: 'Phone number',
};

interface DraftField {
  uid: number;
  key?: string;
  label: string;
  type: ModuleFieldType;
  required: boolean;
  optionsText: string;
  date_rule: ModuleDateRule;
}

let uidCounter = 1;
const newField = (): DraftField => ({ uid: uidCounter++, label: '', type: 'text', required: false, optionsText: '', date_rule: 'any' });

const ROLE_CHOICES: Array<{ role: UserRole; label: string }> = [
  { role: 'BRANCH_ADMIN', label: 'Branch Admins' },
  { role: 'USER', label: 'Pharmacy Staff (cashiers)' },
];

export const ModuleBuilderPage: React.FC = () => {
  const { refreshModules } = useModules();
  const [modules, setModules] = useState<CustomModule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CustomModule | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('Boxes');
  const [roles, setRoles] = useState<UserRole[]>(['BRANCH_ADMIN']);
  const [branchScoped, setBranchScoped] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [fields, setFields] = useState<DraftField[]>([newField()]);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState<CustomModule | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setModules(await pharmacyService.getModules(true));
    } catch (err) {
      setError(extractApiError(err, 'Could not load modules.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setIcon('Boxes');
    setRoles(['BRANCH_ADMIN']);
    setBranchScoped(true);
    setIsActive(true);
    setFields([newField()]);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (m: CustomModule) => {
    setEditing(m);
    setName(m.name);
    setDescription(m.description || '');
    setIcon(m.icon);
    setRoles(m.allowed_roles.filter((r) => r !== 'SUPER_ADMIN'));
    setBranchScoped(m.branch_scoped);
    setIsActive(m.is_active);
    setFields(
      m.fields.map((f) => ({
        uid: uidCounter++, key: f.key, label: f.label, type: f.type, required: f.required,
        optionsText: (f.options ?? []).join(', '), date_rule: f.date_rule ?? 'any',
      }))
    );
    setFormError(null);
    setFormOpen(true);
  };

  const updateField = (uid: number, patch: Partial<DraftField>) =>
    setFields((list) => list.map((f) => (f.uid === uid ? { ...f, ...patch } : f)));

  const moveField = (idx: number, dir: -1 | 1) =>
    setFields((list) => {
      const next = [...list];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return list;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });

  const toggleRole = (role: UserRole) =>
    setRoles((list) => (list.includes(role) ? list.filter((r) => r !== role) : [...list, role]));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (name.trim().length < 2) {
      setFormError('Please give the module a name (at least 2 letters).');
      return;
    }
    if (fields.length === 0) {
      setFormError('Add at least one field.');
      return;
    }
    for (const f of fields) {
      if (!f.label.trim()) { setFormError('Every field needs a label (name).'); return; }
      if (f.type === 'select' && f.optionsText.split(',').map((o) => o.trim()).filter(Boolean).length === 0) {
        setFormError(`Dropdown field "${f.label}" needs at least one option (separate options with commas).`);
        return;
      }
    }
    const payload = {
      name: name.trim(),
      description: description.trim(),
      icon,
      allowed_roles: roles,
      branch_scoped: branchScoped,
      is_active: isActive,
      fields: fields.map((f) => ({
        key: f.key,
        label: f.label.trim(),
        type: f.type,
        required: f.required,
        options: f.type === 'select' ? f.optionsText.split(',').map((o) => o.trim()).filter(Boolean) : undefined,
        date_rule: f.type === 'date' ? f.date_rule : undefined,
      })),
    };
    setSaving(true);
    try {
      if (editing) {
        await pharmacyService.updateModule(editing.id, payload);
        setSuccess(`Module "${payload.name}" updated.`);
      } else {
        await pharmacyService.createModule(payload);
        setSuccess(`Module "${payload.name}" created. It now appears in the left menu for the chosen roles.`);
      }
      setFormOpen(false);
      await Promise.all([load(), refreshModules()]);
    } catch (err) {
      setFormError(extractApiError(err, 'Could not save the module.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (m: CustomModule) => {
    try {
      await pharmacyService.updateModule(m.id, {
        name: m.name, description: m.description || '', icon: m.icon, fields: m.fields,
        allowed_roles: m.allowed_roles, branch_scoped: m.branch_scoped, is_active: !m.is_active,
      });
      setSuccess(`Module "${m.name}" is now ${m.is_active ? 'switched off' : 'switched on'}.`);
      await Promise.all([load(), refreshModules()]);
    } catch (err) {
      setError(extractApiError(err, 'Could not change the module status.'));
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await pharmacyService.deleteModule(deleting.id);
      setSuccess(`Module "${deleting.name}" and its records were deleted.`);
      setDeleting(null);
      await Promise.all([load(), refreshModules()]);
    } catch (err) {
      setError(extractApiError(err, 'Could not delete the module.'));
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Module Builder</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Need a new section in the system (for example “Doctors”, “Returns” or “Vaccinations”)? Create it here -
            choose a name, an icon and the information to collect. It appears in the left menu straight away with
            add, edit, delete and download features. No programming needed.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /><span>Create New Module</span>
        </button>
      </div>

      {success && <StatusAlert variant="success" message={success} />}
      {error && <StatusAlert variant="error" title="Something went wrong" message={error} onRetry={load} />}

      <div className="rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded bg-slate-100" />)}</div>
        ) : modules.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No extra modules yet"
              description="Click “Create New Module” to add your first custom section."
              actionLabel="Create New Module"
              onAction={openCreate}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-emerald-50/60 text-xs font-medium text-slate-600">
                  <th className="px-4 py-3">Module</th>
                  <th className="px-4 py-3">Fields</th>
                  <th className="px-4 py-3">Who can use it</th>
                  <th className="px-4 py-3">Records</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {modules.map((m) => {
                  const Icon = getModuleIcon(m.icon);
                  return (
                    <tr key={m.id} className="hover:bg-emerald-50/30">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700"><Icon className="h-5 w-5" /></div>
                          <div>
                            <p className="font-medium text-slate-900">{m.name}</p>
                            <p className="text-xs text-slate-500">{m.description || '—'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{m.fields.map((f) => f.label).join(', ')}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        Super Admin{m.allowed_roles.includes('BRANCH_ADMIN') ? ', Branch Admins' : ''}{m.allowed_roles.includes('USER') ? ', Staff' : ''}
                        <br /><span className="text-slate-400">{m.branch_scoped ? 'Separate per branch' : 'Shared by all branches'}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-700">{m.record_count ?? 0}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${m.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                          {m.is_active ? 'Active' : 'Switched off'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button type="button" onClick={() => openEdit(m)} className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-emerald-50">
                            <Pencil className="h-3.5 w-3.5" /><span>Edit</span>
                          </button>
                          <button type="button" onClick={() => toggleActive(m)} className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-amber-50">
                            <Power className="h-3.5 w-3.5" /><span>{m.is_active ? 'Switch off' : 'Switch on'}</span>
                          </button>
                          <button type="button" onClick={() => setDeleting(m)} className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50">
                            <Trash2 className="h-3.5 w-3.5" /><span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={formOpen}
        title={editing ? `Edit module: ${editing.name}` : 'Create a new module'}
        subtitle="Step 1: name & icon  ·  Step 2: who can use it  ·  Step 3: what information to collect"
        onClose={() => setFormOpen(false)}
        maxWidthClass="max-w-3xl"
      >
        {formError && <div className="mb-4"><StatusAlert variant="error" message={formError} /></div>}
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Module name</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Doctors Directory" className={INPUT} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Short description (optional)</label>
              <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this module for?" className={INPUT} />
            </div>
          </div>

          <div>
            <p className="mb-1 text-sm font-medium text-slate-700">Menu icon</p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(ICON_OPTIONS).map(([key, IconComp]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setIcon(key)}
                  title={key}
                  className={`flex h-10 w-10 items-center justify-center rounded-lg border ${icon === key ? 'border-emerald-600 bg-emerald-50 text-emerald-700' : 'border-slate-200 text-slate-500 hover:bg-slate-50'}`}
                >
                  <IconComp className="h-5 w-5" />
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-sm font-medium text-slate-700">Who can open this module?</p>
              <p className="mb-2 text-xs text-slate-500">Super Admin can always open it.</p>
              {ROLE_CHOICES.map((r) => (
                <label key={r.role} className="mb-1.5 flex items-center gap-2.5 text-sm text-slate-700">
                  <input type="checkbox" checked={roles.includes(r.role)} onChange={() => toggleRole(r.role)} className="h-4 w-4 rounded border-slate-300 text-emerald-600" />
                  <span>{r.label}</span>
                </label>
              ))}
            </div>
            <div className="space-y-2">
              <label className="flex items-start gap-2.5 text-sm text-slate-700">
                <input type="checkbox" checked={branchScoped} onChange={(e) => setBranchScoped(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600" />
                <span>Keep records separate for each branch<br /><span className="text-xs text-slate-500">Branch staff only see their own branch’s records.</span></span>
              </label>
              <label className="flex items-center gap-2.5 text-sm text-slate-700">
                <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-emerald-600" />
                <span>Module is switched on</span>
              </label>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-medium text-slate-700">Information to collect (fields)</p>
              <button type="button" onClick={() => setFields((l) => [...l, newField()])} className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100">
                <Plus className="h-3.5 w-3.5" /><span>Add field</span>
              </button>
            </div>
            <div className="space-y-3">
              {fields.map((f, idx) => (
                <div key={f.uid} className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                  <div className="grid gap-3 sm:grid-cols-12">
                    <input
                      type="text"
                      value={f.label}
                      onChange={(e) => updateField(f.uid, { label: e.target.value })}
                      placeholder="Field name (e.g. Doctor Name)"
                      className={`${INPUT} sm:col-span-5`}
                    />
                    <select
                      value={f.type}
                      onChange={(e) => updateField(f.uid, { type: e.target.value as ModuleFieldType })}
                      className={`${INPUT} sm:col-span-4`}
                    >
                      {(Object.keys(TYPE_LABELS) as ModuleFieldType[]).map((t) => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
                    </select>
                    <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
                      <input type="checkbox" checked={f.required} onChange={(e) => updateField(f.uid, { required: e.target.checked })} className="h-4 w-4 rounded border-slate-300 text-emerald-600" />
                      <span>Required</span>
                    </label>
                    <div className="flex items-center justify-end gap-1 sm:col-span-1">
                      <button type="button" onClick={() => moveField(idx, -1)} disabled={idx === 0} aria-label="Move up" className="rounded p-1 text-slate-500 hover:bg-white disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                      <button type="button" onClick={() => moveField(idx, 1)} disabled={idx === fields.length - 1} aria-label="Move down" className="rounded p-1 text-slate-500 hover:bg-white disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                      <button type="button" onClick={() => setFields((l) => l.filter((x) => x.uid !== f.uid))} aria-label="Remove field" className="rounded p-1 text-red-600 hover:bg-red-50"><X className="h-4 w-4" /></button>
                    </div>
                  </div>
                  {f.type === 'select' && (
                    <input
                      type="text"
                      value={f.optionsText}
                      onChange={(e) => updateField(f.uid, { optionsText: e.target.value })}
                      placeholder="Dropdown choices, separated by commas (e.g. GP, Cardiologist, Dentist)"
                      className={`${INPUT} mt-3`}
                    />
                  )}
                  {f.type === 'date' && (
                    <select
                      value={f.date_rule}
                      onChange={(e) => updateField(f.uid, { date_rule: e.target.value as ModuleDateRule })}
                      className={`${INPUT} mt-3`}
                    >
                      <option value="any">Any date is allowed</option>
                      <option value="not_future">Date cannot be in the future (e.g. date of joining)</option>
                      <option value="not_past">Date cannot be in the past (e.g. expiry date)</option>
                    </select>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60">
              <Puzzle className="h-4 w-4" /><span>{saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Module'}</span>
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this module?"
        message={`“${deleting?.name ?? ''}” and ALL of its records will be permanently deleted. If you only want to hide it, use “Switch off” instead.`}
        confirmLabel="Delete module"
        confirmTone="danger"
        loading={deleteBusy}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
};
