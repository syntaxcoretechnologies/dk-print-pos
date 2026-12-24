'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { buildSinhalaInvoiceMessage, getWhatsAppUrl } from '@/lib/whatsapp';

interface InvoiceRow {
  id: string;
  invoice_no: string;
  same_day_total: number;
  gross_total: number;
  same_day_discount: number;
  previous_due: number;
  paid_amount: number;
  balance_due: number;
  is_same_day_settled: boolean;
  status: 'paid' | 'partial' | 'unpaid' | 'void';
  created_at: string;
  customers: {
    name: string;
    phone: string;
  } | null;
}

export default function InvoiceHistory({
  branchId,
  branchCode,
}: {
  branchId: string;
  branchCode: string;
}) {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [loading, setLoading] = useState(false);

  async function loadInvoices() {
    if (!branchId) return;
    setLoading(true);
    const { data } = await supabase
      .from('invoices')
      .select(
        `
        id,
        invoice_no,
        same_day_total,
        gross_total,
        same_day_discount,
        previous_due,
        paid_amount,
        balance_due,
        is_same_day_settled,
        status,
        created_at,
        customers ( name, phone )
      `
      )
      .eq('branch_id', branchId)
      .order('created_at', { ascending: false })
      .limit(30);

    setInvoices((data as unknown as InvoiceRow[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    loadInvoices();
  }, [branchId]);

  const totalGross = invoices.reduce((s, i) => s + Number(i.gross_total || 0), 0);
  const totalCollected = invoices.reduce((s, i) => s + Number(i.paid_amount || 0), 0);
  const totalPending = invoices.reduce((s, i) => s + Number(i.balance_due || 0), 0);

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">
            Invoice History &amp; Branch Summary ({branchCode || '-'})
          </h2>
          <p className="text-xs text-slate-400">
            Recent 30 invoices • Live totals &amp; one-click WhatsApp resend
          </p>
        </div>
        <button
          type="button"
          onClick={loadInvoices}
          className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs text-white"
        >
          Refresh
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl bg-slate-950 border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Total Billed (Gross)</div>
          <div className="text-xl font-bold text-white mt-1">
            Rs. {totalGross.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl bg-slate-950 border border-emerald-900/60 p-4">
          <div className="text-xs text-emerald-400">Total Collected</div>
          <div className="text-xl font-bold text-emerald-300 mt-1">
            Rs. {totalCollected.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl bg-slate-950 border border-amber-900/60 p-4">
          <div className="text-xs text-amber-400">Pending Balance</div>
          <div className="text-xl font-bold text-amber-300 mt-1">
            Rs. {totalPending.toLocaleString()}
          </div>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-slate-400">Loading invoices...</p>
      ) : invoices.length === 0 ? (
        <p className="text-sm text-slate-500">No invoices found for this branch yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2 pr-3">Invoice</th>
                <th className="py-2 pr-3">Customer</th>
                <th className="py-2 pr-3">Gross</th>
                <th className="py-2 pr-3">Paid</th>
                <th className="py-2 pr-3">Balance</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">WhatsApp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {invoices.map((inv) => {
                const msg = buildSinhalaInvoiceMessage({
                  branchCode: branchCode || 'DK',
                  customerName: inv.customers?.name ?? 'Customer',
                  invoiceNo: inv.invoice_no,
                  grossTotal: Number(inv.gross_total),
                  sameDayDiscount: Number(inv.same_day_discount),
                  paidAmount: Number(inv.paid_amount),
                  balanceDue: Number(inv.balance_due),
                  isSameDaySettled: inv.is_same_day_settled,
                });
                const waUrl = inv.customers?.phone
                  ? getWhatsAppUrl(inv.customers.phone, msg)
                  : '#';

                return (
                  <tr key={inv.id}>
                    <td className="py-2.5 pr-3 font-mono text-xs text-white">
                      {inv.invoice_no}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-200">
                      {inv.customers?.name ?? '-'}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300">
                      Rs. {Number(inv.gross_total).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3 text-emerald-400">
                      Rs. {Number(inv.paid_amount).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3 text-amber-300">
                      Rs. {Number(inv.balance_due).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs capitalize ${
                          inv.status === 'paid'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : inv.status === 'partial'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-red-500/20 text-red-300'
                        }`}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded bg-green-600/20 border border-green-500/40 text-green-300 px-2.5 py-1 text-xs hover:bg-green-600/30"
                      >
                        Resend
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}