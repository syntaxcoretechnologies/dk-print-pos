'use client';

import { Printer, X } from 'lucide-react';

export interface ReceiptData {
  branchCode: string;
  branchName: string;
  invoiceNo: string;
  customerName: string;
  customerPhone: string;
  createdAt: string;
  items: { name: string; qty: number; unitPrice: number }[];
  grossTotal: number;
  sameDayDiscount: number;
  previousDue: number;
  paidAmount: number;
  balanceDue: number;
  isSameDaySettled: boolean;
}

export default function ReceiptModal({
  receipt,
  onClose,
}: {
  receipt: ReceiptData | null;
  onClose: () => void;
}) {
  if (!receipt) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 print:bg-white print:p-0">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-white text-slate-900 p-6 shadow-2xl print:border-0 print:shadow-none">
        <div className="flex items-start justify-between border-b border-dashed border-slate-300 pb-4">
          <div>
            <div className="text-lg font-extrabold tracking-tight">
              DK PRINT ({receipt.branchCode})
            </div>
            <div className="text-xs text-slate-500">{receipt.branchName}</div>
            <div className="text-xs text-slate-500 mt-1">
              Invoice: <span className="font-mono font-semibold">{receipt.invoiceNo}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 print:hidden"
            aria-label="Close receipt"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="py-3 text-xs space-y-1 border-b border-dashed border-slate-300">
          <div className="flex justify-between">
            <span className="text-slate-500">Customer:</span>
            <span className="font-semibold">{receipt.customerName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Phone:</span>
            <span>{receipt.customerPhone}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Date:</span>
            <span>{receipt.createdAt}</span>
          </div>
        </div>

        <div className="py-3 space-y-2 text-xs border-b border-dashed border-slate-300">
          {receipt.items.map((item, idx) => (
            <div key={idx} className="flex justify-between gap-2">
              <div>
                <div className="font-medium">{item.name}</div>
                <div className="text-slate-500">
                  {item.qty} × Rs. {item.unitPrice.toLocaleString()}
                </div>
              </div>
              <div className="font-semibold">
                Rs. {(item.qty * item.unitPrice).toLocaleString()}
              </div>
            </div>
          ))}
        </div>

        <div className="py-3 space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-600">Gross Total</span>
            <span>Rs. {receipt.grossTotal.toLocaleString()}</span>
          </div>
          {receipt.isSameDaySettled && receipt.sameDayDiscount > 0 && (
            <div className="flex justify-between text-emerald-700 font-medium">
              <span>Same-Day Discount (10%)</span>
              <span>-Rs. {receipt.sameDayDiscount.toLocaleString()}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-600">Previous Due</span>
            <span>Rs. {receipt.previousDue.toLocaleString()}</span>
          </div>
          <div className="flex justify-between font-semibold">
            <span>Paid Now</span>
            <span>Rs. {receipt.paidAmount.toLocaleString()}</span>
          </div>
          <div className="flex justify-between text-sm font-extrabold border-t border-slate-300 pt-2">
            <span>Balance Due</span>
            <span>Rs. {receipt.balanceDue.toLocaleString()}</span>
          </div>
        </div>

        <div className="mt-4 flex gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold py-2.5 text-sm"
          >
            <Printer className="h-4 w-4" />
            Print Receipt
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}