import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Building2,
  ClipboardList,
  Cross,
  DatabaseBackup,
  HeartHandshake,
  LayoutDashboard,
  Package,
  Pill,
  Puzzle,
  Receipt,
  Settings,
  ShieldCheck,
  Truck,
  UserCog,
  UserRound,
  Wallet,
  X,
} from 'lucide-react';
import { useModules } from '../../context/ModulesContext';
import type { UserRole } from '../../types/api';
import { getModuleIcon } from '../../utils/moduleIcons';

interface NavItem {
  label: string;
  hint: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const ALL: UserRole[] = ['SUPER_ADMIN', 'BRANCH_ADMIN', 'USER'];
const ADMINS: UserRole[] = ['SUPER_ADMIN', 'BRANCH_ADMIN'];

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Overview',
    items: [{ label: 'Dashboard', hint: 'Summary of your pharmacy', to: '/dashboard', icon: LayoutDashboard, roles: ALL }],
  },
  {
    title: 'Daily Work',
    items: [
      { label: 'Sales & Billing', hint: 'Sell medicines & print receipts', to: '/sales', icon: Receipt, roles: ALL },
      { label: 'Customers', hint: 'People who buy from you', to: '/customers', icon: HeartHandshake, roles: ALL },
      { label: 'Medicines', hint: 'List of all medicines', to: '/medicines', icon: Pill, roles: ALL },
      { label: 'Stock / Inventory', hint: 'What is on the shelf', to: '/inventory', icon: Package, roles: ALL },
    ],
  },
  {
    title: 'Buying & Moving Stock',
    items: [
      { label: 'Suppliers', hint: 'Companies you buy from', to: '/suppliers', icon: Truck, roles: ADMINS },
      { label: 'Purchase Orders', hint: 'Order medicines from suppliers', to: '/purchase-orders', icon: ClipboardList, roles: ADMINS },
      { label: 'Stock Transfers', hint: 'Send stock to another branch', to: '/transfers', icon: ArrowLeftRight, roles: ADMINS },
    ],
  },
  {
    title: 'Money & Reports',
    items: [
      { label: 'Finance', hint: 'Expenses and income', to: '/finance', icon: Wallet, roles: ADMINS },
      { label: 'Reports', hint: 'Charts & downloads', to: '/reports', icon: BarChart3, roles: ADMINS },
    ],
  },
  {
    title: 'Administration',
    items: [
      { label: 'Branches', hint: 'Pharmacy locations', to: '/branches', icon: Building2, roles: ['SUPER_ADMIN'] },
      { label: 'Module Builder', hint: 'Add new modules to the system', to: '/module-builder', icon: Puzzle, roles: ['SUPER_ADMIN'] },
      { label: 'Staff & Users', hint: 'Who can log in', to: '/users', icon: UserCog, roles: ADMINS },
      { label: 'Activity Log', hint: 'Who did what, and when', to: '/audit-logs', icon: Activity, roles: ['SUPER_ADMIN'] },
      { label: 'Backup & Restore', hint: 'Keep your data safe', to: '/backup', icon: DatabaseBackup, roles: ['SUPER_ADMIN'] },
      { label: 'Security', hint: 'Protection overview', to: '/security', icon: ShieldCheck, roles: ['SUPER_ADMIN'] },
      { label: 'Settings', hint: 'Your account', to: '/settings', icon: Settings, roles: ADMINS },
      { label: 'My Profile', hint: 'Your account', to: '/profile', icon: UserRound, roles: ['USER'] },
    ],
  },
];

interface SidebarProps {
  role: UserRole;
  branchId: number | null;
  mobileOpen: boolean;
  onClose: () => void;
}

const ROLE_LABEL: Record<UserRole, string> = {
  SUPER_ADMIN: 'Super Admin',
  BRANCH_ADMIN: 'Branch Admin',
  USER: 'Pharmacy Staff',
};

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
    isActive ? 'bg-white text-emerald-800 shadow-sm' : 'text-emerald-50/90 hover:bg-white/10 hover:text-white'
  }`;

export const Sidebar: React.FC<SidebarProps> = ({ role, branchId, mobileOpen, onClose }) => {
  const { modules } = useModules();

  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => i.roles.includes(role)) })).filter(
    (g) => g.items.length > 0
  );

  const navContent = (
    <div className="flex h-full flex-col bg-gradient-to-b from-emerald-800 to-emerald-900 text-emerald-50">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-emerald-700">
            <Cross className="h-5 w-5" strokeWidth={3} />
          </div>
          <div className="leading-tight">
            <span className="block whitespace-nowrap text-base font-bold tracking-tight text-white">PharmaChain</span>
            <span className="block text-[10px] uppercase tracking-wider text-emerald-200">Pharmacy management</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1.5 text-emerald-100 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="border-b border-white/10 px-5 py-3 text-xs text-emerald-100">
        <span className="font-semibold text-white">{ROLE_LABEL[role]}</span>
        <span aria-hidden="true"> · </span>
        <span>{branchId ? `Branch #${branchId}` : 'All branches'}</span>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Main navigation">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
              {group.title}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink key={item.to} to={item.to} onClick={onClose} className={linkClass} title={item.hint}>
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}

        {modules.length > 0 && (
          <div>
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
              Extra Modules
            </p>
            <div className="space-y-0.5">
              {modules.map((m) => {
                const Icon = getModuleIcon(m.icon);
                return (
                  <NavLink
                    key={m.id}
                    to={`/modules/${m.slug}`}
                    onClick={onClose}
                    className={linkClass}
                    title={m.description || m.name}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{m.name}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        )}
      </nav>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="fixed inset-0 bg-slate-900/50" onClick={onClose} aria-hidden="true" />
          <aside className="relative z-50 h-full w-64 max-w-[80vw]">{navContent}</aside>
        </div>
      )}
    </>
  );
};
