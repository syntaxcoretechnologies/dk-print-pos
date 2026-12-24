import type { NavTab } from '@/components/AppShell';

export type StaffRole = 'admin' | 'manager' | 'cashier' | 'designer' | 'production';

export const ROLE_TABS: Record<StaffRole, NavTab[]> = {
  admin: ['dashboard', 'pos', 'jobs', 'quotations', 'customers', 'invoices', 'inventory', 'expenses', 'pricing'],
  manager: ['dashboard', 'pos', 'jobs', 'quotations', 'customers', 'invoices', 'inventory', 'expenses', 'pricing'],
  cashier: ['dashboard', 'pos', 'jobs', 'quotations', 'customers', 'invoices'],
  designer: ['dashboard', 'jobs', 'quotations'],
  production: ['dashboard', 'jobs', 'inventory'],
};

export function isTabAllowed(role: StaffRole, tab: NavTab): boolean {
  return ROLE_TABS[role]?.includes(tab) ?? false;
}