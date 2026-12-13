import React, { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { StatusAlert } from '../../components/common/StatusAlert';
import { useAuth } from '../../context/AuthContext';
import { extractApiError } from '../../services/api';
import { authService } from '../../services/authService';

const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin',
  BRANCH_ADMIN: 'Branch Admin',
  USER: 'Pharmacy Staff',
};

const INPUT = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20';

export const ProfilePage: React.FC = () => {
  const { user } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!user) return null;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!current || !next) {
      setError('Please fill in your current and new password.');
      return;
    }
    if (next.length < 8) {
      setError('The new password must be at least 8 characters.');
      return;
    }
    if (next !== confirm) {
      setError('The new password and its confirmation do not match.');
      return;
    }
    setBusy(true);
    try {
      await authService.changePassword(current, next);
      setSuccess('Your password was changed successfully.');
      setCurrent('');
      setNext('');
      setConfirm('');
    } catch (err) {
      setError(extractApiError(err, 'Could not change the password.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Profile</h1>
        <p className="mt-1 text-sm text-slate-500">
          Your account details. Contact your administrator if anything here needs to be corrected.
        </p>
      </div>

      <div className="max-w-xl rounded-xl border border-slate-200 bg-white p-6">
        <dl className="divide-y divide-slate-100 text-sm">
          <div className="flex justify-between py-3">
            <dt className="text-slate-500">User ID</dt>
            <dd className="font-mono font-medium text-slate-900 tabular-nums">#{user.id}</dd>
          </div>
          <div className="flex justify-between py-3">
            <dt className="text-slate-500">Full Name</dt>
            <dd className="font-medium text-slate-900">{user.name}</dd>
          </div>
          <div className="flex justify-between py-3">
            <dt className="text-slate-500">Email Address</dt>
            <dd className="font-medium text-slate-900">{user.email}</dd>
          </div>
          <div className="flex justify-between py-3">
            <dt className="text-slate-500">Your Role</dt>
            <dd className="font-medium text-emerald-700">{ROLE_LABEL[user.role] || user.role}</dd>
          </div>
          <div className="flex justify-between py-3">
            <dt className="text-slate-500">Your Branch</dt>
            <dd className="font-medium text-slate-900">
              {user.branch_id ? `Branch #${user.branch_id}` : 'Central (All Branches)'}
            </dd>
          </div>
        </dl>
      </div>

      <div className="max-w-xl rounded-xl border border-slate-200 bg-white p-6">
        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-emerald-700" />
          <h2 className="text-base font-semibold text-slate-900">Change my password</h2>
        </div>
        {error && <div className="mb-4"><StatusAlert variant="error" message={error} /></div>}
        {success && <div className="mb-4"><StatusAlert variant="success" message={success} /></div>}
        <form onSubmit={handleChangePassword} className="space-y-4">
          <div>
            <label htmlFor="pw-current" className="mb-1 block text-sm font-medium text-slate-700">Current password</label>
            <input id="pw-current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={INPUT} />
          </div>
          <div>
            <label htmlFor="pw-new" className="mb-1 block text-sm font-medium text-slate-700">New password (at least 8 characters)</label>
            <input id="pw-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={INPUT} />
          </div>
          <div>
            <label htmlFor="pw-confirm" className="mb-1 block text-sm font-medium text-slate-700">Repeat new password</label>
            <input id="pw-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={INPUT} />
          </div>
          <button type="submit" disabled={busy} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60">
            {busy ? 'Saving...' : 'Change password'}
          </button>
        </form>
      </div>
    </div>
  );
};
