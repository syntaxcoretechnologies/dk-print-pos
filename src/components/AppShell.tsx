'use client';

import { useEffect, useState } from 'react';
import {
  Printer,
  LayoutGrid,
  LayoutDashboard,
  Users,
  FileText,
  Calculator,
  Briefcase,
  FileSpreadsheet,
  Boxes,
  Receipt,
  Menu,
  X,
  Building2,
  LogOut,
  Lock,
  Sun,
  Moon,
} from 'lucide-react';
import { ROLE_TABS, type StaffRole } from '@/lib/roles';

export type NavTab =
  | 'dashboard'
  | 'pos'
  | 'jobs'
  | 'quotations'
  | 'customers'
  | 'invoices'
  | 'inventory'
  | 'expenses'
  | 'pricing';

interface Branch {
  id: string;
  code: string;
  name: string;
  phone: string | null;
}

interface AppShellProps {
  branches: Branch[];
  selectedBranch: string;
  onSelectBranch: (id: string) => void;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  role: StaffRole;
  staffName: string;
  onSignOut: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  sub: string;
  icon: typeof LayoutGrid;
  badgeCls: string;
}[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    sub: 'Live KPIs & Summary',
    icon: LayoutDashboard,
    badgeCls: 'bg-indigo-500/15 text-indigo-500 dark:text-indigo-400',
  },
  {
    id: 'pos',
    label: 'Touch POS',
    sub: 'Billing & WhatsApp',
    icon: LayoutGrid,
    badgeCls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'jobs',
    label: 'Jobs Queue',
    sub: 'PR- Tickets & Proof',
    icon: Briefcase,
    badgeCls: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
  },
  {
    id: 'quotations',
    label: 'Quotations',
    sub: 'Quotes → Jobs',
    icon: FileSpreadsheet,
    badgeCls: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
  },
  {
    id: 'customers',
    label: 'Customers',
    sub: 'Regular / Permanent',
    icon: Users,
    badgeCls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  },
  {
    id: 'invoices',
    label: 'Invoices',
    sub: 'History & Summary',
    icon: FileText,
    badgeCls: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400',
  },
  {
    id: 'inventory',
    label: 'Inventory',
    sub: 'GSM, Paper & Stock',
    icon: Boxes,
    badgeCls: 'bg-orange-500/15 text-orange-600 dark:text-orange-400',
  },
  {
    id: 'expenses',
    label: 'Expenses',
    sub: 'Rent, Power & Cost',
    icon: Receipt,
    badgeCls: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
  },
  {
    id: 'pricing',
    label: '10% Rule',
    sub: 'Same-Day Calculator',
    icon: Calculator,
    badgeCls: 'bg-teal-500/15 text-teal-600 dark:text-teal-400',
  },
];

export default function AppShell({
  branches,
  selectedBranch,
  onSelectBranch,
  activeTab,
  onSelectTab,
  role,
  staffName,
  onSignOut,
  children,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    const saved =
      typeof window !== 'undefined' ? window.localStorage.getItem('pos_theme') : null;
    const initial: 'dark' | 'light' = saved === 'light' ? 'light' : 'dark';
    setTheme(initial);
    applyThemeToDocument(initial);
  }, []);

  function applyThemeToDocument(next: 'dark' | 'light') {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.setAttribute('data-theme', next);
    if (next === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }

  function handleToggleTheme() {
    setTheme((prev) => {
      const next: 'dark' | 'light' = prev === 'dark' ? 'light' : 'dark';
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('pos_theme', next);
      }
      applyThemeToDocument(next);
      return next;
    });
  }

  const activeBranch = branches.find((b) => b.id === selectedBranch);

  const canSwitchBranch = role === 'admin' || role === 'manager';
  const visibleBranches = canSwitchBranch
    ? branches
    : branches.filter((b) => b.id === selectedBranch);

  const allowedTabs = ROLE_TABS[role] ?? ROLE_TABS.cashier;
  const visibleNavItems = NAV_ITEMS.filter(
    (item) => item.id === 'dashboard' || allowedTabs.includes(item.id)
  );

  const bottomBarItems = visibleNavItems.slice(0, 4);

  const SidebarContent = () => (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-5">
        <div className="flex items-center gap-3 px-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 via-sky-500 to-indigo-500 text-slate-950 shadow-lg shadow-emerald-500/20">
            <Printer className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              DK Print ERP
            </div>
            <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              SyntaxCore Cloud
            </div>
          </div>
        </div>

        <nav className="space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  setDrawerOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition border ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-100 border-transparent'
                }`}
              >
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${item.badgeCls}`}>
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-medium leading-tight truncate">{item.label}</div>
                  <div className="text-[10px] text-slate-500 truncate">{item.sub}</div>
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-3 text-xs mt-4 space-y-1">
        <div className="flex items-center justify-between gap-2 text-slate-800 dark:text-slate-300 font-medium">
          <span className="flex items-center gap-2">
            <Building2 className="h-3.5 w-3.5 text-emerald-500" />
            <span>{activeBranch?.code ?? 'NO BRANCH'}</span>
          </span>
          <span className="uppercase text-[10px] text-emerald-600 dark:text-emerald-400">
            {role}
          </span>
        </div>
        <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
          {activeBranch?.name ?? 'Select a branch'}
        </div>
        <div className="text-[10px] text-slate-500 truncate">{staffName}</div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-950 sticky top-0 h-screen overflow-y-auto">
        <SidebarContent />
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 h-full overflow-y-auto">
            <div className="flex justify-end p-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <SidebarContent />
          </div>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setDrawerOpen(false)}
            className="flex-1 bg-black/60"
          />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-950/90 backdrop-blur px-4 sm:px-6 py-3">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="lg:hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 p-2 text-slate-700 dark:text-slate-300"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div>
                <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight">
                  {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  DK Print Multi-Branch POS &amp; Production ERP
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800">
                {visibleBranches.map((b) => {
                  const selected = b.id === selectedBranch;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      disabled={!canSwitchBranch}
                      onClick={() => {
                        if (canSwitchBranch) onSelectBranch(b.id);
                      }}
                      title={
                        canSwitchBranch
                          ? `Switch to ${b.code}`
                          : `Locked to ${b.code}`
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        selected
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                      } ${!canSwitchBranch ? 'cursor-default' : ''}`}
                    >
                      {!canSwitchBranch && <Lock className="h-3 w-3" />}
                      <span>{b.code}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleToggleTheme}
                title="Toggle Dark / Light Theme"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
              >
                {theme === 'light' ? (
                  <>
                    <Moon className="h-3.5 w-3.5 text-indigo-500" />
                    <span className="hidden sm:inline">Dark</span>
                  </>
                ) : (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-400" />
                    <span className="hidden sm:inline">Light</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition"
              >
                <LogOut className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                <span className="hidden sm:inline">Sign Out ({staffName || role})</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-6">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Quick Nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur px-2 py-1.5">
        <div className="grid grid-cols-5 gap-1">
          {bottomBarItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex flex-col items-center justify-center rounded-xl py-1.5 text-[10px] font-semibold transition ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Icon className="h-4 w-4 mb-0.5" />
                <span className="truncate max-w-full">{item.label.split(' ')[0]}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex flex-col items-center justify-center rounded-xl py-1.5 text-[10px] font-semibold text-slate-600 dark:text-slate-400"
          >
            <Menu className="h-4 w-4 mb-0.5" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}