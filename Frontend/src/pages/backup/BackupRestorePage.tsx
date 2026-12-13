import React, { useCallback, useEffect, useState } from 'react';
import { DatabaseBackup, RefreshCw, RotateCcw } from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { StatCard } from '../../components/common/StatCard';
import { StatusAlert } from '../../components/common/StatusAlert';
import { extractApiError } from '../../services/api';
import { pharmacyService } from '../../services/pharmacyService';
import type { BackupEntry } from '../../types/api';
import { formatDateTime, formatNumber } from '../../utils/formatters';

export const BackupRestorePage: React.FC = () => {
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningBackup, setRunningBackup] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [selectedRestore, setSelectedRestore] = useState<BackupEntry | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [lastLocation, setLastLocation] = useState<string | null>(null);

  const loadBackups = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await pharmacyService.getBackups();
      setBackups(list);
    } catch (err) {
      setError(extractApiError(err, 'Failed to list server backup folders.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBackups();
  }, [loadBackups]);

  const handleRunBackup = async () => {
    setRunningBackup(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await pharmacyService.runBackup();
      if (!res.success) {
        throw new Error(res.message || 'Backup request did not confirm success.');
      }
      setLastLocation(res.location || null);
      setSuccessMessage(
        res.location
          ? `Backup completed and stored at: ${res.location}`
          : res.message || 'Database backup completed successfully.'
      );
      await loadBackups();
    } catch (err) {
      setError(extractApiError(err, 'Backup operation failed on the server.'));
    } finally {
      setRunningBackup(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!selectedRestore) return;
    setRestoring(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await pharmacyService.restoreBackup(selectedRestore.name);
      if (!res.success) {
        throw new Error(res.message || 'Restore failed.');
      }
      setSuccessMessage(
        res.message || `Database restored successfully from ${selectedRestore.name}.`
      );
      setSelectedRestore(null);
      await loadBackups();
    } catch (err) {
      setError(extractApiError(err, 'Failed to restore selected backup.'));
      setSelectedRestore(null);
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Backup & Restore</h1>
          <p className="mt-1 text-sm text-slate-500">
            Keep a safe copy of all your data. If something ever goes wrong, you can restore it from a backup.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={loadBackups}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleRunBackup}
            disabled={runningBackup}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <DatabaseBackup className="h-4 w-4" />
            <span>{runningBackup ? 'Running Backup...' : 'Backup Now'}</span>
          </button>
        </div>
      </div>

      {successMessage && <StatusAlert variant="success" title="Backup Status" message={successMessage} />}
      {error && <StatusAlert variant="error" title="Backup / Restore Error" message={error} onRetry={loadBackups} />}

      <StatusAlert
        variant="warning"
        title="Automatic & Restore Safety Policy"
        message="A backup is taken automatically every day at 2:00 AM and saved in a separate folder (pharmacy_backups). Restoring a backup replaces the current data with the saved copy (the Activity Log is always kept) - double-check the date before you confirm."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Available Backups" value={formatNumber(backups.length)} />
        <StatCard label="Automated Schedule" value="02:00 Daily" detail="Server node-cron job" />
        <StatCard
          label="Latest Backup Path"
          value={lastLocation ? 'Saved Externally' : 'Server Configured'}
          detail={lastLocation || 'Separate pharmacy_backups folder'}
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Backup History</h2>
          <p className="text-xs text-slate-500">Saved backups, newest first</p>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : backups.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No backup folders found"
              description="Click Backup Now to trigger a full 14-table JSON snapshot on the backend."
              actionLabel="Backup Now"
              onAction={handleRunBackup}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">Backup Snapshot</th>
                  <th className="px-4 py-3">Date & Time</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Restore</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {backups.map((b) => (
                  <tr key={b.name} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {b.name}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                      {b.created_at ? formatDateTime(b.created_at) : 'Timestamp encoded in folder name'}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-emerald-700">
                      {b.status || 'AVAILABLE'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedRestore(b)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 transition-colors"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Restore</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(selectedRestore)}
        title="Confirm Database Restore"
        message={
          selectedRestore
            ? `WARNING: Restoring "${selectedRestore.name}" will replace the current data with the saved copy. Ensure you have a recent backup before proceeding.`
            : ''
        }
        confirmLabel="Yes, Restore Database"
        confirmTone="danger"
        loading={restoring}
        onConfirm={handleConfirmRestore}
        onCancel={() => setSelectedRestore(null)}
      />
    </div>
  );
};
