'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

interface Customer {
  id: string;
  branch_id: string | null;
  name: string;
  phone: string;
  customer_type: 'regular' | 'permanent' | 'walk_in' | 'business';
  credit_balance: number;
  notes: string | null;
}

type PaymentMethod = 'cash' | 'bank' | 'card';

function normalizeWhatsAppPhone(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length === 10) {
    return `94${digits.slice(1)}`;
  }
  return digits;
}

function buildCreditWhatsAppMessage(params: {
  customerName: string;
  previousDue: number;
  paidAmount: number;
  remainingDue: number;
  method: PaymentMethod;
  note?: string;
}) {
  return [
    `*DK Print — Credit Payment Receipt*`,
    `Customer: ${params.customerName}`,
    `----------------------`,
    `Previous Due: Rs. ${params.previousDue.toLocaleString()}`,
    `Paid Now (${params.method.toUpperCase()}): -Rs. ${params.paidAmount.toLocaleString()}`,
    `Remaining Due: Rs. ${params.remainingDue.toLocaleString()}`,
    params.note ? `Note: ${params.note}` : null,
  ]
    .filter(Boolean)
    .join('\n');
}

export default function CustomerManager({ branchId }: { branchId: string }) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [customerType, setCustomerType] = useState<Customer['customer_type']>('regular');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Partial credit payment modal state
  const [payingCustomer, setPayingCustomer] = useState<Customer | null>(null);
  const [payAmount, setPayAmount] = useState<string>('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [payNote, setPayNote] = useState<string>('');
  const [sendWhatsappOnPay, setSendWhatsappOnPay] = useState<boolean>(true);
  const [processingPay, setProcessingPay] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function loadCustomers() {
    const { data } = await supabase
      .from('customers')
      .select('id, branch_id, name, phone, customer_type, credit_balance, notes')
      .order('created_at', { ascending: false });
    setCustomers((data as Customer[]) ?? []);
  }

  useEffect(() => {
    loadCustomers();
  }, []);

  async function handleAddCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    setSaving(true);
    setFeedback(null);

    const { error } = await supabase.from('customers').insert({
      branch_id: branchId || null,
      name: name.trim(),
      phone: phone.trim(),
      customer_type: customerType,
      credit_balance: 0,
      notes: notes.trim() || null,
    });

    setSaving(false);
    if (!error) {
      setName('');
      setPhone('');
      setNotes('');
      setFeedback('Customer added.');
      loadCustomers();
    }
  }

  function openPaymentModal(customer: Customer) {
    setPayingCustomer(customer);
    setPayAmount(String(Number(customer.credit_balance)));
    setPayMethod('cash');
    setPayNote('');
    setSendWhatsappOnPay(true);
  }

  function sendWhatsAppReceipt(
    customer: Customer,
    previousDue: number,
    paidAmount: number,
    remainingDue: number,
    method: PaymentMethod,
    note?: string
  ) {
    const msg = buildCreditWhatsAppMessage({
      customerName: customer.name,
      previousDue,
      paidAmount,
      remainingDue,
      method,
      note,
    });
    const waDigits = normalizeWhatsAppPhone(customer.phone);
    const url = waDigits
      ? `https://wa.me/${waDigits}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function applyCreditPayment(params: {
    customer: Customer;
    payAmount: number;
    method: PaymentMethod;
    note?: string;
    sendWhatsapp: boolean;
  }) {
    const prevDue = Number(params.customer.credit_balance);
    const amount = Math.min(prevDue, Math.max(0, Number(params.payAmount)));
    if (amount <= 0) return;

    const nextBalance = Math.max(0, prevDue - amount);
    setProcessingPay(true);
    setFeedback(null);

    const { error: custErr } = await supabase
      .from('customers')
      .update({ credit_balance: nextBalance })
      .eq('id', params.customer.id);

    if (!custErr) {
      if (branchId) {
        await supabase.from('payments').insert({
          branch_id: branchId,
          customer_id: params.customer.id,
          payment_type: 'credit_clearance',
          method: params.method,
          amount,
          notes: params.note?.trim() || null,
        });
      }

      if (params.sendWhatsapp) {
        sendWhatsAppReceipt(
          params.customer,
          prevDue,
          amount,
          nextBalance,
          params.method,
          params.note
        );
      }

      setFeedback(
        `${params.customer.name} — Rs. ${amount.toLocaleString()} deducted. Remaining due: Rs. ${nextBalance.toLocaleString()}.`
      );
      setPayingCustomer(null);
      await loadCustomers();
    }

    setProcessingPay(false);
  }

  async function handleClearCredit(customer: Customer, payAmountValue: number) {
    await applyCreditPayment({
      customer,
      payAmount: payAmountValue,
      method: 'cash',
      note: 'Full credit clearance',
      sendWhatsapp: true,
    });
  }

  async function handleSubmitPartialPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payingCustomer) return;
    await applyCreditPayment({
      customer: payingCustomer,
      payAmount: Number(payAmount),
      method: payMethod,
      note: payNote,
      sendWhatsapp: sendWhatsappOnPay,
    });
  }

  const filtered = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone.includes(search)
  );

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">Customers &amp; Credit Ledger</h2>
          <p className="text-xs text-slate-400">Regular / Permanent accounts &amp; quick due clearance</p>
        </div>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or phone..."
          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
        />
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-700/60 bg-emerald-950/50 px-3.5 py-2 text-xs text-emerald-200">
          {feedback}
        </div>
      )}

      <form onSubmit={handleAddCustomer} className="grid grid-cols-1 sm:grid-cols-5 gap-3">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Customer / Teacher Name"
          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
          required
        />
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="94771234567"
          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
          required
        />
        <select
          value={customerType}
          onChange={(e) => setCustomerType(e.target.value as Customer['customer_type'])}
          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
        >
          <option value="regular">Regular</option>
          <option value="permanent">Permanent</option>
          <option value="business">Business</option>
          <option value="walk_in">Walk-in</option>
        </select>
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Notes (optional)"
          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
        />
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 py-2 text-sm disabled:opacity-50"
        >
          {saving ? 'Saving...' : '+ Add Customer'}
        </button>
      </form>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-slate-400 border-b border-slate-800">
            <tr>
              <th className="py-2 pr-3">Name</th>
              <th className="py-2 pr-3">Phone</th>
              <th className="py-2 pr-3">Type</th>
              <th className="py-2 pr-3">Credit Due</th>
              <th className="py-2">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {filtered.map((c) => (
              <tr key={c.id}>
                <td className="py-2.5 pr-3 font-medium text-white">{c.name}</td>
                <td className="py-2.5 pr-3 text-slate-300">{c.phone}</td>
                <td className="py-2.5 pr-3 capitalize text-emerald-400">{c.customer_type}</td>
                <td className="py-2.5 pr-3 text-amber-300">Rs. {Number(c.credit_balance).toFixed(2)}</td>
                <td className="py-2.5">
                  {Number(c.credit_balance) > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openPaymentModal(c)}
                        className="rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 px-2.5 py-1 text-xs hover:bg-emerald-500/30"
                      >
                        Receive Payment
                      </button>
                      <button
                        type="button"
                        onClick={() => handleClearCredit(c, Number(c.credit_balance))}
                        className="rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 px-2.5 py-1 text-xs hover:bg-amber-500/30"
                      >
                        Clear Full Due
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-500">Settled</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Partial Credit Payment + WhatsApp Modal */}
      {payingCustomer && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitPartialPayment}
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4"
          >
            <div>
              <h3 className="text-base font-bold text-white">Receive Credit Payment</h3>
              <p className="text-xs text-slate-400">
                {payingCustomer.name} · Current Due:{' '}
                <span className="text-amber-300 font-semibold">
                  Rs. {Number(payingCustomer.credit_balance).toLocaleString()}
                </span>
              </p>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label className="text-xs text-slate-400">Amount Received (Rs.)</label>
                <input
                  type="number"
                  min={1}
                  max={Number(payingCustomer.credit_balance)}
                  step="0.01"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white font-semibold"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400">Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                >
                  <option value="cash">Cash</option>
                  <option value="bank">Bank Transfer</option>
                  <option value="card">Card</option>
                </select>
              </div>

              <div>
                <label className="text-xs text-slate-400">Note (optional)</label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="e.g. Part payment for PR-104"
                  className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-emerald-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendWhatsappOnPay}
                  onChange={(e) => setSendWhatsappOnPay(e.target.checked)}
                />
                <span>Send WhatsApp receipt after deducting balance</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayingCustomer(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={processingPay}
                className="rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-4 py-2 text-xs disabled:opacity-50"
              >
                {processingPay ? 'Saving...' : 'Deduct & Send'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}