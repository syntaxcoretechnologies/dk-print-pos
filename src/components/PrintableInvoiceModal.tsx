'use client';

import { X, Printer, MessageCircle, Copy } from 'lucide-react';
import { useState } from 'react';

export interface PrintableInvoiceLine {
  label: string;
  qty: number;
  unitPrice: number;
}

export interface PrintableInvoiceData {
  invoiceNo: string;
  branchName: string;
  branchCode: string;
  customerName: string;
  customerPhone?: string | null;
  paymentMode: 'cash' | 'credit' | 'split';
  status: string;
  grossTotal: number;
  sameDayDiscount: number;
  netPayableToday: number;
  paidNow: number;
  creditAmount: number;
  previousDue: number;
  balanceDueAfter: number;
  lines: PrintableInvoiceLine[];
  createdAt?: string;
}

interface PrintableInvoiceModalProps {
  invoice: PrintableInvoiceData | null;
  onClose: () => void;
}

export function normalizeSriLankaPhone(raw?: string | null): string {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('94') && digits.length >= 11) return digits;
  if (digits.startsWith('0') && digits.length === 10) return `94${digits.slice(1)}`;
  if (digits.length === 9 && digits.startsWith('7')) return `94${digits}`;
  return digits;
}

export default function PrintableInvoiceModal({
  invoice,
  onClose,
}: PrintableInvoiceModalProps) {
  const [paperSize, setPaperSize] = useState<'A4' | 'A5'>('A4');
  const [copied, setCopied] = useState(false);

  if (!invoice) return null;

  const waPhone = normalizeSriLankaPhone(invoice.customerPhone);
  const summaryText = [
    `*${invoice.branchName} (${invoice.branchCode})*`,
    `Invoice: ${invoice.invoiceNo}`,
    `Customer: ${invoice.customerName}`,
    ...invoice.lines.map(
      (l) => `• ${l.label} x${l.qty} = Rs. ${(l.qty * l.unitPrice).toLocaleString()}`
    ),
    `Gross: Rs. ${invoice.grossTotal.toLocaleString()}`,
    invoice.sameDayDiscount > 0
      ? `10% Discount: -Rs. ${invoice.sameDayDiscount.toLocaleString()}`
      : null,
    `Net Payable: Rs. ${invoice.netPayableToday.toLocaleString()}`,
    `Paid: Rs. ${invoice.paidNow.toLocaleString()}`,
    invoice.creditAmount > 0
      ? `Credit Added: Rs. ${invoice.creditAmount.toLocaleString()}`
      : null,
    `Balance Due: Rs. ${invoice.balanceDueAfter.toLocaleString()}`,
  ]
    .filter(Boolean)
    .join('\n');

  function handleWhatsApp() {
    const url = waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(summaryText)}`
      : `https://wa.me/?text=${encodeURIComponent(summaryText)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden print:border-0 print:shadow-none print:max-w-none print:rounded-none">
        {/* Toolbar (hidden on print) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-5 py-3 print:hidden">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold">Invoice Preview</span>
            <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 p-0.5 text-xs">
              {(['A4', 'A5'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPaperSize(sz)}
                  className={`px-2.5 py-1 rounded-md font-semibold ${
                    paperSize === sz
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={handleWhatsApp}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-3 py-1.5 text-xs font-bold"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 px-3 py-1.5 text-xs font-bold"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice preview"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Sheet */}
        <div
          className={`mx-auto bg-white text-slate-900 ${
            paperSize === 'A5' ? 'max-w-[148mm] p-6 text-xs' : 'max-w-[210mm] p-8 text-sm'
          }`}
        >
          <div className="flex items-start justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight">{invoice.branchName}</h2>
              <p className="text-xs text-slate-500">
                Branch Code: {invoice.branchCode || 'DK'} · Tax/Billing Invoice
              </p>
            </div>
            <div className="text-right">
              <div className="text-sm font-bold">{invoice.invoiceNo}</div>
              <div className="text-xs text-slate-500">
                {invoice.createdAt ?? new Date().toLocaleString()}
              </div>
              <span className="mt-1 inline-block rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase">
                {invoice.paymentMode} · {invoice.status}
              </span>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap justify-between gap-2 text-xs">
            <div>
              <span className="text-slate-500">Customer: </span>
              <span className="font-semibold">{invoice.customerName}</span>
            </div>
            {invoice.customerPhone && (
              <div>
                <span className="text-slate-500">Phone: </span>
                <span className="font-semibold">{invoice.customerPhone}</span>
              </div>
            )}
          </div>

          <table className="mt-4 w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-300 text-xs text-slate-600">
                <th className="py-2">Item</th>
                <th className="py-2 text-right">Qty</th>
                <th className="py-2 text-right">Unit (Rs.)</th>
                <th className="py-2 text-right">Total (Rs.)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {invoice.lines.map((line, i) => (
                <tr key={`${line.label}-${i}`}>
                  <td className="py-2 pr-2 font-medium">{line.label}</td>
                  <td className="py-2 text-right">{line.qty}</td>
                  <td className="py-2 text-right">{line.unitPrice.toLocaleString()}</td>
                  <td className="py-2 text-right font-semibold">
                    {(line.qty * line.unitPrice).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-5 flex justify-end">
            <div className="w-full max-w-xs space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Gross Total</span>
                <span>Rs. {invoice.grossTotal.toLocaleString()}</span>
              </div>
              {invoice.sameDayDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>10% Same-Day Discount</span>
                  <span>-Rs. {invoice.sameDayDiscount.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-300 pt-1.5 text-sm font-extrabold">
                <span>Net Payable</span>
                <span>Rs. {invoice.netPayableToday.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Paid Today</span>
                <span>Rs. {invoice.paidNow.toLocaleString()}</span>
              </div>
              {invoice.creditAmount > 0 && (
                <div className="flex justify-between text-amber-700">
                  <span>Added to Credit</span>
                  <span>Rs. {invoice.creditAmount.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold">
                <span>Total Balance Due</span>
                <span>Rs. {invoice.balanceDueAfter.toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}