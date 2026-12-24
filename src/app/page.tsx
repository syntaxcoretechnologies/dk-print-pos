'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Printer,
  Users,
  ReceiptText,
  TrendingUp,
  AlertCircle,
  Wallet,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { calculateInvoicePricing } from '@/lib/pricing';
import { ROLE_TABS, isTabAllowed, type StaffRole } from '@/lib/roles';
import AuthGate from '@/components/AuthGate';
import AppShell, { NavTab } from '@/components/AppShell';
import CustomerManager from '@/components/CustomerManager';
import PosTerminal from '@/components/PosTerminal';
import InvoiceHistory from '@/components/InvoiceHistory';
import JobsManager from '@/components/JobsManager';
import QuotationsManager from '@/components/QuotationsManager';
import InventoryManager from '@/components/InventoryManager';
import ExpensesManager from '@/components/ExpensesManager';

interface Branch {
  id: string;
  code: string;
  name: string;
  phone: string | null;
}

interface DashboardStats {
  todaySales: number;
  todayInvoices: number;
  totalCreditDue: number;
  cashTotal: number;
  creditTotal: number;
  splitTotal: number;
  recentInvoices: {
    id: string;
    invoice_no: string;
    total_amount: number;
    payment_mode: string;
    status: string;
    created_at: string;
  }[];
}

export default function HomePage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [role, setRole] = useState<StaffRole>('cashier');
  const [staffName, setStaffName] = useState<string>('Staff');
  const [lockedBranchId, setLockedBranchId] = useState<string | null>(null);

  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<string>('');
  const [activeTab, setActiveTab] = useState<NavTab>('pos');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Dashboard state
  const [dashLoading, setDashLoading] = useState(false);
  const [dashStats, setDashStats] = useState<DashboardStats>({
    todaySales: 0,
    todayInvoices: 0,
    totalCreditDue: 0,
    cashTotal: 0,
    creditTotal: 0,
    splitTotal: 0,
    recentInvoices: [],
  });

  const [previewAmount, setPreviewAmount] = useState<number>(5900);
  const [previewPrevDue, setPreviewPrevDue] = useState<number>(0);
  const [previewPaid, setPreviewPaid] = useState<number>(5900);
  const [previewSettled, setPreviewSettled] = useState<boolean>(true);

  const samplePricing = calculateInvoicePricing({
    sameDayTotal: previewAmount,
    previousDue: previewPrevDue,
    paidNow: previewPaid,
    isSameDaySettled: previewSettled,
  });

  useEffect(() => {
    let mounted = true;

    async function initAuthAndBranches() {
      setLoading(true);
      setError(null);

      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData.session?.user ?? null;

      if (!mounted) return;
      setIsAuthenticated(Boolean(user));

      if (!user) {
        setLockedBranchId(null);
        setBranches([]);
        setSelectedBranch('');
        setLoading(false);
        return;
      }

      const { data: profile } = await supabase
        .from('staff_profiles')
        .select('full_name, role, branch_id')
        .eq('id', user.id)
        .maybeSingle();

      if (!mounted) return;

      const resolvedRole = (profile?.role as StaffRole) ?? 'cashier';
      const isPrivileged = resolvedRole === 'admin' || resolvedRole === 'manager';
      const branchLock = !isPrivileged ? profile?.branch_id ?? null : null;

      setRole(resolvedRole);
      setStaffName(profile?.full_name ?? user.email ?? 'Staff');
      setLockedBranchId(branchLock);

      setActiveTab((prev) => {
        if (prev === ('dashboard' as NavTab)) return prev;
        return isTabAllowed(resolvedRole, prev) ? prev : ROLE_TABS[resolvedRole][0];
      });

      const { data, error: dbError } = await supabase
        .from('branches')
        .select('id, code, name, phone')
        .order('code', { ascending: true });

      if (!mounted) return;

      if (dbError) {
        setError(dbError.message);
      } else {
        const list = (data as Branch[]) ?? [];
        setBranches(list);

        const preferred = branchLock
          ? list.some((b) => b.id === branchLock)
            ? branchLock
            : list[0]?.id ?? ''
          : profile?.branch_id && list.some((b) => b.id === profile.branch_id)
            ? profile.branch_id
            : list[0]?.id ?? '';

        setSelectedBranch(preferred);
      }

      setLoading(false);
    }

    initAuthAndBranches();

    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      initAuthAndBranches();
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const effectiveBranchId = lockedBranchId ?? selectedBranch;
  const visibleBranches = useMemo(
    () =>
      role === 'admin' || role === 'manager' || !lockedBranchId
        ? branches
        : branches.filter((b) => b.id === lockedBranchId),
    [role, lockedBranchId, branches]
  );

  const activeBranch =
    branches.find((b) => b.id === effectiveBranchId) ??
    branches.find((b) => b.id === selectedBranch);

  async function loadDashboardStats(branchId: string) {
    if (!branchId) return;
    setDashLoading(true);
    try {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const [{ data: invRows }, { data: custRows }] = await Promise.all([
        supabase
          .from('invoices')
          .select('id, invoice_no, total_amount, payment_mode, status, created_at')
          .eq('branch_id', branchId)
          .order('created_at', { ascending: false })
          .limit(30),
        supabase.from('customers').select('credit_balance'),
      ]);

      const rows =
        (invRows as {
          id: string;
          invoice_no: string;
          total_amount: number | null;
          payment_mode: string | null;
          status: string | null;
          created_at: string;
        }[]) ?? [];

      const todayRows = rows.filter((r) => new Date(r.created_at) >= startOfDay);
      const todaySales = todayRows.reduce((s, r) => s + Number(r.total_amount ?? 0), 0);
      const cashTotal = todayRows
        .filter((r) => r.payment_mode === 'cash')
        .reduce((s, r) => s + Number(r.total_amount ?? 0), 0);
      const creditTotal = todayRows
        .filter((r) => r.payment_mode === 'credit')
        .reduce((s, r) => s + Number(r.total_amount ?? 0), 0);
      const splitTotal = todayRows
        .filter((r) => r.payment_mode === 'split')
        .reduce((s, r) => s + Number(r.total_amount ?? 0), 0);

      const totalCreditDue = (
        (custRows as { credit_balance: number | null }[]) ?? []
      ).reduce((s, c) => s + Math.max(0, Number(c.credit_balance ?? 0)), 0);

      setDashStats({
        todaySales,
        todayInvoices: todayRows.length,
        totalCreditDue,
        cashTotal,
        creditTotal,
        splitTotal,
        recentInvoices: rows.slice(0, 8).map((r) => ({
          id: r.id,
          invoice_no: r.invoice_no,
          total_amount: Number(r.total_amount ?? 0),
          payment_mode: r.payment_mode ?? 'cash',
          status: r.status ?? 'paid',
          created_at: r.created_at,
        })),
      });
    } finally {
      setDashLoading(false);
    }
  }

  useEffect(() => {
    if (isAuthenticated && effectiveBranchId && activeTab === ('dashboard' as NavTab)) {
      loadDashboardStats(effectiveBranchId);
    }
  }, [isAuthenticated, effectiveBranchId, activeTab]);

  function handleSelectBranch(branchId: string) {
    const isPrivileged = role === 'admin' || role === 'manager';
    if (!isPrivileged && lockedBranchId && branchId !== lockedBranchId) {
      return;
    }
    setSelectedBranch(branchId);
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    setIsAuthenticated(false);
    setLockedBranchId(null);
    setBranches([]);
    setSelectedBranch('');
  }

  if (!loading && !isAuthenticated) {
    return <AuthGate onAuthenticated={() => setIsAuthenticated(true)} />;
  }

  return (
    <AppShell
      branches={visibleBranches}
      selectedBranch={effectiveBranchId}
      onSelectBranch={handleSelectBranch}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      role={role}
      staffName={staffName}
      onSignOut={handleSignOut}
    >
      {loading && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-sm text-slate-600 dark:text-slate-400">
          Loading DK Print branches...
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/60 p-4 text-sm text-red-700 dark:text-red-200">
          Error: {error}
        </div>
      )}

      {!loading && !error && (
        <div className="space-y-6">
          {activeTab === ('dashboard' as NavTab) && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-emerald-500 to-sky-500 text-slate-950 flex items-center justify-center">
                    <LayoutDashboard className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {activeBranch?.name ?? 'Branch'} Dashboard
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Branch Code: {activeBranch?.code ?? 'N/A'} · Live summary
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadDashboardStats(effectiveBranchId)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${dashLoading ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('pos')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-3.5 py-2 text-xs font-bold"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Open POS</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-emerald-500/30 bg-white dark:bg-slate-900 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Today&apos;s Sales</span>
                    <TrendingUp className="h-4 w-4 text-emerald-500" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    Rs. {dashStats.todaySales.toLocaleString()}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {dashStats.todayInvoices} invoice(s) today
                  </div>
                </div>

                <div className="rounded-2xl border border-sky-500/30 bg-white dark:bg-slate-900 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Cash Collected Today</span>
                    <Wallet className="h-4 w-4 text-sky-500" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-sky-600 dark:text-sky-400">
                    Rs. {dashStats.cashTotal.toLocaleString()}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Split: Rs. {dashStats.splitTotal.toLocaleString()}
                  </div>
                </div>

                <div className="rounded-2xl border border-amber-500/30 bg-white dark:bg-slate-900 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Today&apos;s Credit Bills</span>
                    <ReceiptText className="h-4 w-4 text-amber-500" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-amber-600 dark:text-amber-400">
                    Rs. {dashStats.creditTotal.toLocaleString()}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Deferred / credit mode
                  </div>
                </div>

                <div className="rounded-2xl border border-rose-500/30 bg-white dark:bg-slate-900 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Customer Credit Due</span>
                    <AlertCircle className="h-4 w-4 text-rose-500" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-rose-600 dark:text-rose-400">
                    Rs. {dashStats.totalCreditDue.toLocaleString()}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('customers')}
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-500 hover:underline"
                  >
                    <Users className="h-3 w-3" />
                    <span>Manage Customers</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Recent Invoices
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('invoices')}
                    className="text-xs font-semibold text-emerald-500 hover:underline"
                  >
                    View All
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th className="py-2 pr-3">Invoice #</th>
                        <th className="py-2 pr-3">Mode</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {dashStats.recentInvoices.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-4 text-center text-slate-400">
                            No recent invoices for this branch.
                          </td>
                        </tr>
                      ) : (
                        dashStats.recentInvoices.map((inv) => (
                          <tr key={inv.id}>
                            <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">
                              {inv.invoice_no}
                            </td>
                            <td className="py-2.5 pr-3 uppercase text-slate-600 dark:text-slate-300">
                              {inv.payment_mode}
                            </td>
                            <td className="py-2.5 pr-3">
                              <span className="rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 font-semibold">
                                {inv.status}
                              </span>
                            </td>
                            <td className="py-2.5 text-right font-bold text-slate-900 dark:text-white">
                              Rs. {inv.total_amount.toLocaleString()}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'pos' && (
            <PosTerminal
              branchId={effectiveBranchId}
              branchCode={activeBranch?.code ?? ''}
              branchName={activeBranch?.name ?? 'DK Print Branch'}
            />
          )}

          {activeTab === 'jobs' && (
            <JobsManager
              branchId={effectiveBranchId}
              branchCode={activeBranch?.code ?? ''}
            />
          )}

          {activeTab === 'quotations' && (
            <QuotationsManager
              branchId={effectiveBranchId}
              branchCode={activeBranch?.code ?? ''}
              onConvertedToJobs={() => setActiveTab('jobs')}
            />
          )}

          {activeTab === 'customers' && (
            <CustomerManager branchId={effectiveBranchId} />
          )}

          {activeTab === 'invoices' && (
            <InvoiceHistory
              branchId={effectiveBranchId}
              branchCode={activeBranch?.code ?? ''}
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryManager branchId={effectiveBranchId} />
          )}

          {activeTab === 'expenses' && (
            <ExpensesManager
              branchId={effectiveBranchId}
              branchCode={activeBranch?.code ?? ''}
            />
          )}

          {activeTab === 'pricing' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  10% Same-Day Pricing Simulator
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Test gross markup, same-day 10% discount, and credit balance carry-over.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                  <label className="text-xs text-slate-500 dark:text-slate-400">Same-Day Base (Rs.)</label>
                  <input
                    type="number"
                    value={previewAmount}
                    onChange={(e) => setPreviewAmount(Number(e.target.value))}
                    className="mt-1 w-full rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                  <label className="text-xs text-slate-500 dark:text-slate-400">Previous Due (Rs.)</label>
                  <input
                    type="number"
                    value={previewPrevDue}
                    onChange={(e) => setPreviewPrevDue(Number(e.target.value))}
                    className="mt-1 w-full rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                  <label className="text-xs text-slate-500 dark:text-slate-400">Paid Now (Rs.)</label>
                  <input
                    type="number"
                    value={previewPaid}
                    onChange={(e) => setPreviewPaid(Number(e.target.value))}
                    className="mt-1 w-full rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={previewSettled}
                  onChange={(e) => setPreviewSettled(e.target.checked)}
                />
                <span>Same-Day Settled (apply 10% discount)</span>
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Gross Total</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white mt-1">
                    Rs. {samplePricing.grossTotal.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">10% Discount</div>
                  <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                    Rs. {samplePricing.sameDayDiscount.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Payable Today</div>
                  <div className="text-lg font-bold text-sky-600 dark:text-sky-300 mt-1">
                    Rs. {samplePricing.netPayableToday.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Balance Due</div>
                  <div className="text-lg font-bold text-amber-600 dark:text-amber-300 mt-1">
                    Rs. {samplePricing.balanceDueAfter.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}