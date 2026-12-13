import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, FileText, RefreshCw, Search } from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { Pagination } from '../../components/common/Pagination';
import { StatCard } from '../../components/common/StatCard';
import { StatusAlert } from '../../components/common/StatusAlert';
import { extractApiError } from '../../services/api';
import { pharmacyService } from '../../services/pharmacyService';
import type { AuditLog, Branch, UserRecord } from '../../types/api';
import { todayStr, validateDateRange } from '../../utils/dateRules';
import { downloadPdf } from '../../utils/exporters';
import { formatDateTime, formatNumber } from '../../utils/formatters';

const PAGE_SIZE = 15;

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [userFilter, setUserFilter] = useState('ALL');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [downloading, setDownloading] = useState(false);
  const dateError = validateDateRange(startDate, endDate);

  const loadLogs = useCallback(async () => {
    // Never ask the server for an invalid date range.
    if (validateDateRange(startDate, endDate)) return;
    setLoading(true);
    setError(null);
    try {
      const [logList, userList, branchList] = await Promise.all([
        pharmacyService.getAuditLogsFiltered({ start: startDate, end: endDate, limit: 2000 }),
        pharmacyService.getUsers(),
        pharmacyService.getBranches(),
      ]);
      setLogs(logList);
      setUsers(userList);
      setBranches(branchList);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load audit logs.'));
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const userMap = useMemo(() => {
    const map = new Map<number, string>();
    users.forEach((u) => map.set(Number(u.id), u.name));
    return map;
  }, [users]);

  const branchMap = useMemo(() => {
    const map = new Map<number, string>();
    branches.forEach((b) => map.set(Number(b.id), b.name));
    return map;
  }, [branches]);

  const distinctActions = useMemo(() => {
    const set = new Set<string>();
    logs.forEach((l) => {
      if (l.action) set.add(l.action);
    });
    return Array.from(set).sort();
  }, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (actionFilter !== 'ALL' && log.action !== actionFilter) return false;
      if (userFilter !== 'ALL' && String(log.user_id ?? '') !== userFilter) return false;
      if (branchFilter !== 'ALL' && String(log.branch_id ?? '') !== branchFilter) return false;

      if (!q) return true;
      const uName = (log.user_id ? userMap.get(Number(log.user_id)) || '' : '').toLowerCase();
      return (
        (log.action || '').toLowerCase().includes(q) ||
        (log.table_name || '').toLowerCase().includes(q) ||
        (log.details || '').toLowerCase().includes(q) ||
        (log.ip_address || '').toLowerCase().includes(q) ||
        uName.includes(q)
      );
    });
  }, [logs, actionFilter, userFilter, branchFilter, search, userMap]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  useEffect(() => {
    setPage(1);
  }, [search, actionFilter, userFilter, branchFilter, startDate, endDate]);

  const handleCsv = async () => {
    if (dateError) return;
    setDownloading(true);
    try {
      await pharmacyService.downloadAuditLogsCsv({
        start: startDate,
        end: endDate,
        action: actionFilter,
        user_id: userFilter,
        branch_id: branchFilter,
      });
    } catch (err) {
      setError(extractApiError(err, 'Could not download the activity log.'));
    } finally {
      setDownloading(false);
    }
  };

  const handlePdf = () => {
    if (dateError) return;
    downloadPdf(
      `activity-log-${todayStr()}.pdf`,
      'Activity Log',
      [
        { key: 'when', label: 'Date & Time' },
        { key: 'who', label: 'User' },
        { key: 'branch', label: 'Branch' },
        { key: 'action', label: 'Action' },
        { key: 'record', label: 'Record' },
        { key: 'details', label: 'Details' },
      ],
      filtered.map((log) => ({
        when: formatDateTime(log.log_timestamp),
        who: log.user_name || (log.user_id ? userMap.get(Number(log.user_id)) || `User #${log.user_id}` : 'System / Guest'),
        branch: log.branch_name || (log.branch_id ? branchMap.get(Number(log.branch_id)) || `Branch #${log.branch_id}` : 'Central'),
        action: log.action,
        record: `${log.table_name || ''}${log.record_id ? ` #${log.record_id}` : ''}`,
        details: log.details || '',
      })),
      startDate || endDate ? `Period: ${startDate || 'beginning'} to ${endDate || 'today'}` : 'All dates'
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Activity Log</h1>
          <p className="mt-1 text-sm text-slate-500">
            A permanent record of who did what and when. Entries can be viewed and downloaded, but never changed or deleted.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCsv}
            disabled={Boolean(dateError) || downloading}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>{downloading ? 'Preparing...' : 'Download Excel (CSV)'}</span>
          </button>
          <button
            type="button"
            onClick={handlePdf}
            disabled={Boolean(dateError) || filtered.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-4 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-50 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <FileText className="h-4 w-4" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={loadLogs}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && <StatusAlert variant="error" title="Error loading audit logs" message={error} onRetry={loadLogs} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Loaded Audit Entries" value={formatNumber(logs.length)} />
        <StatCard label="Distinct Actions" value={formatNumber(distinctActions.length)} />
        <StatCard label="Filtered Matches" value={formatNumber(filtered.length)} tone="teal" />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search action, table, IP, user..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            aria-label="Filter by action"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="ALL">All Actions</option>
            {distinctActions.map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>

          <select
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
            aria-label="Filter by user"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="ALL">All Users</option>
            {users.map((u) => (
              <option key={u.id} value={String(u.id)}>
                {u.name}
              </option>
            ))}
          </select>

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

          <div className="flex gap-2">
            <input
              type="date"
              value={startDate}
              max={endDate && endDate < todayStr() ? endDate : todayStr()}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Start date"
              title="From date (cannot be in the future)"
              className={`w-1/2 rounded-lg border px-2 py-2 text-xs ${dateError ? 'border-red-400' : 'border-slate-300'}`}
            />
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              max={todayStr()}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="End date"
              title="To date (cannot be before the start date or in the future)"
              className={`w-1/2 rounded-lg border px-2 py-2 text-xs ${dateError ? 'border-red-400' : 'border-slate-300'}`}
            />
          </div>
          {dateError && (
            <p role="alert" className="text-xs font-medium text-red-600 sm:col-span-2 lg:col-span-6">
              {dateError}
            </p>
          )}
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-9 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : paginated.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No audit events match your filters"
              description="Try adjusting your date range or action filter."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-500">
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Record</th>
                    <th className="px-4 py-3">Details</th>
                    <th className="px-4 py-3 text-right">IP Address</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginated.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateTime(log.log_timestamp)}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-medium text-slate-900">
                        {log.user_name || (log.user_id ? userMap.get(Number(log.user_id)) || `User #${log.user_id}` : 'System / Guest')}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        {log.branch_id ? branchMap.get(Number(log.branch_id)) || `Branch #${log.branch_id}` : 'Central'}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-semibold text-slate-900">
                        {log.action}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                        {log.table_name}
                        {log.record_id ? ` #${log.record_id}` : ''}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600 max-w-[220px] truncate" title={log.details || ''}>
                        {log.details || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-500">
                        {log.ip_address || '—'}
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
    </div>
  );
};
