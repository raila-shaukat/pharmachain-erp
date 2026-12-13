import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';
import { StatCard } from '../../components/common/StatCard';
import { StatusAlert } from '../../components/common/StatusAlert';
import { extractApiError } from '../../services/api';
import { pharmacyService } from '../../services/pharmacyService';
import type { AuditLog } from '../../types/api';
import { formatDateTime, formatNumber } from '../../utils/formatters';

const DEFENSE_CONTROLS = [
  {
    threat: 'Password Guessing / Brute Force',
    control: 'Account lockout after 5 failed attempts (15-min lock) + express-rate-limit (10 req / 15 min) + bcrypt (10 rounds).',
  },
  {
    threat: 'SQL Injection',
    control: 'All database requests use safe, parameterized queries (protects against SQL injection).',
  },
  {
    threat: 'Cross-Site Scripting (XSS)',
    control: 'Helmet security headers + React escaped JSX rendering (zero raw HTML injection).',
  },
  {
    threat: 'Unauthorized Cross-Branch Access',
    control: "Every request is checked on the server for the user's role and branch, so staff only see their own branch.",
  },
];

export const SecurityPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSecurityEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await pharmacyService.getAuditLogs();
      setLogs(list);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load security audit telemetry.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSecurityEvents();
  }, [loadSecurityEvents]);

  const failedLogins = useMemo(
    () =>
      logs.filter((l) => {
        const act = String(l.action || '').toUpperCase();
        return act.includes('FAIL') || act.includes('LOCK') || act.includes('DENIED');
      }),
    [logs]
  );

  const adminSecurityEvents = useMemo(
    () =>
      logs.filter((l) => {
        const act = String(l.action || '').toUpperCase();
        return (
          act.includes('BACKUP') ||
          act.includes('RESTORE') ||
          act.includes('USER') ||
          act.includes('LOGIN')
        );
      }),
    [logs]
  );

  const uniqueFailedIps = useMemo(() => {
    const ips = new Set<string>();
    failedLogins.forEach((f) => {
      if (f.ip_address) ips.add(f.ip_address);
    });
    return ips.size;
  }, [failedLogins]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Security Overview</h1>
          <p className="mt-1 text-sm text-slate-500">
            Defender summary of failed authentication events and server-side security controls.
          </p>
        </div>

        <button
          type="button"
          onClick={loadSecurityEvents}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Refresh Events</span>
        </button>
      </div>

      {error && <StatusAlert variant="error" title="Security feed error" message={error} onRetry={loadSecurityEvents} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <StatCard label="Total Audited Events" value={formatNumber(logs.length)} />
        <StatCard
          label="Failed Login Events"
          value={formatNumber(failedLogins.length)}
          tone={failedLogins.length > 0 ? 'amber' : 'teal'}
        />
        <StatCard label="Source IPs (Failed)" value={formatNumber(uniqueFailedIps)} />
        <StatCard label="Session Policy" value="8h JWT" detail="In-memory Bearer token" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-700" />
            <h2 className="text-base font-semibold text-slate-900">Verified Defender Controls</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {DEFENSE_CONTROLS.map((item) => (
              <div key={item.threat} className="py-3">
                <p className="text-sm font-semibold text-slate-900">{item.threat}</p>
                <p className="mt-0.5 text-xs text-slate-600">{item.control}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Failed Login & Auth Events</h2>
          <p className="mb-4 text-xs text-slate-500">Latest security-related entries from the Activity Log</p>
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-9 animate-pulse rounded bg-slate-100" />
              ))}
            </div>
          ) : failedLogins.length === 0 ? (
            <EmptyState
              title="No failed login attempts recorded"
              description="Failed authentication or lockout events from your local test scripts will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Action</th>
                    <th className="py-2 pr-3">IP Address</th>
                    <th className="py-2 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {failedLogins.slice(0, 10).map((f) => (
                    <tr key={f.id}>
                      <td className="py-2 pr-3 font-semibold text-red-700">{f.action}</td>
                      <td className="py-2 pr-3 font-mono text-slate-600">{f.ip_address || '—'}</td>
                      <td className="py-2 text-right text-slate-500 tabular-nums">
                        {formatDateTime(f.log_timestamp)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-base font-semibold text-slate-900">
          Recent Authentication & Backup Events
        </h2>
        {adminSecurityEvents.length === 0 ? (
          <EmptyState
            title="No security-sensitive events yet"
            description="Login, user registration, backup, and restore audit entries will be listed here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Event</th>
                  <th className="py-2 pr-3">Table</th>
                  <th className="py-2 pr-3">IP Address</th>
                  <th className="py-2 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {adminSecurityEvents.slice(0, 12).map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2 pr-3 font-semibold text-slate-900">{ev.action}</td>
                    <td className="py-2 pr-3 font-mono text-slate-600">{ev.table_name}</td>
                    <td className="py-2 pr-3 font-mono text-slate-600">{ev.ip_address || '—'}</td>
                    <td className="py-2 text-right text-slate-500 tabular-nums">
                      {formatDateTime(ev.log_timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
