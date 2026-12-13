import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, ChevronDown, LogOut, Menu, User as UserIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useModules } from '../../context/ModulesContext';
import { pharmacyService } from '../../services/pharmacyService';
import { daysUntil } from '../../utils/formatters';

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/branches': 'Branches',
  '/users': 'Staff & Users',
  '/medicines': 'Medicines',
  '/inventory': 'Stock / Inventory',
  '/suppliers': 'Suppliers',
  '/customers': 'Customers',
  '/purchase-orders': 'Purchase Orders',
  '/sales': 'Sales & Billing',
  '/transfers': 'Stock Transfers',
  '/finance': 'Finance',
  '/reports': 'Reports & Analytics',
  '/audit-logs': 'Activity Log',
  '/backup': 'Backup & Restore',
  '/security': 'Security Overview',
  '/module-builder': 'Module Builder',
  '/settings': 'Settings',
  '/profile': 'My Profile',
  '/unauthorized': 'Access Restricted',
};

interface AlertItem {
  id: string;
  label: string;
  detail: string;
  to: string;
}

interface TopbarProps {
  onOpenMobileMenu: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({ onOpenMobileMenu }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);

  useEffect(() => {
    let active = true;
    if (!user) return;

    Promise.allSettled([
      pharmacyService.getStock(),
      user.role !== 'USER' ? pharmacyService.getStockTransfers() : Promise.resolve([]),
    ]).then(([stockResult, transferResult]) => {
      if (!active) return;
      const items: AlertItem[] = [];

      if (stockResult.status === 'fulfilled') {
        const lowCount = stockResult.value.filter((s) => Number(s.quantity) <= 20).length;
        const expiringCount = stockResult.value.filter((s) => {
          const d = daysUntil(s.expiry_date);
          return d !== null && d <= 60;
        }).length;

        if (lowCount > 0) {
          items.push({
            id: 'low-stock',
            label: `${lowCount} low-stock batch${lowCount === 1 ? '' : 'es'}`,
            detail: 'Running low: 20 units or fewer',
            to: '/inventory',
          });
        }
        if (expiringCount > 0) {
          items.push({
            id: 'expiring-stock',
            label: `${expiringCount} expiring batch${expiringCount === 1 ? '' : 'es'}`,
            detail: 'Expires within 60 days (or already expired)',
            to: '/inventory',
          });
        }
      }

      if (transferResult.status === 'fulfilled') {
        const pendingTransfers = transferResult.value.filter(
          (t) => String(t.status).toUpperCase() === 'PENDING'
        ).length;
        if (pendingTransfers > 0) {
          items.push({
            id: 'pending-transfers',
            label: `${pendingTransfers} pending transfer${pendingTransfers === 1 ? '' : 's'}`,
            detail: 'Waiting for approval',
            to: '/transfers',
          });
        }
      }

      setAlerts(items);
    });

    return () => {
      active = false;
    };
  }, [user, location.pathname]);

  const { modules } = useModules();
  const moduleMatch = location.pathname.startsWith('/modules/')
    ? modules.find((m) => `/modules/${m.slug}` === location.pathname)
    : undefined;
  const pageTitle = ROUTE_TITLES[location.pathname] || moduleMatch?.name || 'Workspace';

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
          <Link
            to="/dashboard"
            className="text-slate-500 hover:text-slate-800 whitespace-nowrap shrink-0"
          >
            PharmaChain
          </Link>
          <span className="text-slate-300" aria-hidden="true">/</span>
          <span className="font-semibold text-slate-900 truncate">{pageTitle}</span>
        </nav>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setAlertsOpen((prev) => !prev);
              setMenuOpen(false);
            }}
            className="relative flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            aria-label="Operational alerts"
            aria-expanded={alertsOpen}
          >
            <Bell className="h-4 w-4 text-slate-600" />
            <span className="tabular-nums">{alerts.length}</span>
          </button>

          {alertsOpen && (
            <div
              className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white py-2 shadow-sm"
              onMouseLeave={() => setAlertsOpen(false)}
            >
              <div className="border-b border-slate-100 px-4 py-2">
                <p className="text-xs font-semibold text-slate-900">Operational Alerts</p>
              </div>
              {alerts.length === 0 ? (
                <p className="px-4 py-3 text-xs text-slate-500">
                  Everything looks fine - no low-stock, expiry or transfer alerts.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {alerts.map((alert) => (
                    <Link
                      key={alert.id}
                      to={alert.to}
                      onClick={() => setAlertsOpen(false)}
                      className="block px-4 py-2.5 hover:bg-slate-50 transition-colors"
                    >
                      <p className="text-xs font-semibold text-slate-900">{alert.label}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{alert.detail}</p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setMenuOpen((prev) => !prev);
              setAlertsOpen(false);
            }}
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm hover:bg-slate-50 transition-colors whitespace-nowrap"
            aria-expanded={menuOpen}
          >
            <UserIcon className="h-4 w-4 text-emerald-700 shrink-0" />
            <span className="font-medium text-slate-800 max-w-[130px] truncate">
              {user?.name}
            </span>
            <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
          </button>

          {menuOpen && (
            <div
              className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 bg-white py-2 shadow-sm"
              onMouseLeave={() => setMenuOpen(false)}
            >
              <div className="border-b border-slate-100 px-4 py-2.5">
                <p className="text-sm font-semibold text-slate-900 truncate">{user?.name}</p>
                <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {user?.role} · {user?.branch_id ? `Branch #${user.branch_id}` : 'Central'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  logout();
                }}
                className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-red-700 hover:bg-red-50 transition-colors"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
