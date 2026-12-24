'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { getWhatsAppUrl } from '@/lib/whatsapp';

interface CustomerOption {
  id: string;
  name: string;
  phone: string;
}

interface QuotationRow {
  id: string;
  quote_no: string;
  customer_id: string;
  valid_until: string | null;
  total_amount: number;
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'converted';
  notes: string | null;
  customers: { name: string; phone: string } | null;
}

export default function QuotationsManager({
  branchId,
  branchCode,
  onConvertedToJobs,
}: {
  branchId: string;
  branchCode: string;
  onConvertedToJobs?: () => void;
}) {
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [quotes, setQuotes] = useState<QuotationRow[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [totalAmount, setTotalAmount] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadData() {
    if (!branchId) return;
    const [{ data: custData }, { data: quoteData }] = await Promise.all([
      supabase.from('customers').select('id, name, phone').order('name'),
      supabase
        .from('quotations')
        .select('id, quote_no, customer_id, valid_until, total_amount, status, notes, customers ( name, phone )')
        .eq('branch_id', branchId)
        .order('created_at', { ascending: false }),
    ]);

    const cList = (custData as CustomerOption[]) ?? [];
    setCustomers(cList);
    if (cList.length > 0 && !customerId) setCustomerId(cList[0].id);
    setQuotes((quoteData as unknown as QuotationRow[]) ?? []);
  }

  useEffect(() => {
    loadData();
  }, [branchId]);

  async function handleCreateQuote(e: React.FormEvent) {
    e.preventDefault();
    if (!branchId || !customerId || totalAmount <= 0) return;
    setSaving(true);

    const quoteNo = `QT-${Date.now().toString().slice(-6)}`;
    const { error } = await supabase.from('quotations').insert({
      branch_id: branchId,
      customer_id: customerId,
      quote_no: quoteNo,
      valid_until: validUntil || null,
      total_amount: Number(totalAmount),
      status: 'sent',
      notes: notes.trim() || null,
    });

    setSaving(false);
    if (!error) {
      setNotes('');
      setTotalAmount(0);
      loadData();
    }
  }

  async function convertToJob(quote: QuotationRow) {
    if (!branchId) return;
    const jobNo = `PR-${Date.now().toString().slice(-6)}`;

    const { error: jobErr } = await supabase.from('jobs').insert({
      branch_id: branchId,
      customer_id: quote.customer_id,
      quotation_id: quote.id,
      job_no: jobNo,
      service_type: quote.notes?.trim() || `Quoted Job (${quote.quote_no})`,
      qty: 1,
      status: 'quoted_confirmed',
      quoted_amount: Number(quote.total_amount),
    });

    if (!jobErr) {
      await supabase
        .from('quotations')
        .update({ status: 'converted' })
        .eq('id', quote.id);
      loadData();
      onConvertedToJobs?.();
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreateQuote}
        className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4"
      >
        <div>
          <h2 className="text-lg font-semibold text-white">
            Create Quotation ({branchCode || '-'})
          </h2>
          <p className="text-xs text-slate-400">
            Validity period, WhatsApp share &amp; one-click convert to PR- job ticket
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-sm">
          <select
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          >
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={validUntil}
            onChange={(e) => setValidUntil(e.target.value)}
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          />

          <input
            type="number"
            min={1}
            value={totalAmount || ''}
            onChange={(e) => setTotalAmount(Number(e.target.value))}
            placeholder="Quote Total (Rs.)"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
            required
          />

          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Scope (e.g. 500 Flyers A5)"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          />
        </div>

        <button
          type="submit"
          disabled={saving || !customerId}
          className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-5 py-2.5 text-sm disabled:opacity-50"
        >
          {saving ? 'Saving Quote...' : '+ Save Quotation'}
        </button>
      </form>

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
        <h3 className="text-base font-semibold text-white">Quotations ({quotes.length})</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2 pr-3">Quote No</th>
                <th className="py-2 pr-3">Customer</th>
                <th className="py-2 pr-3">Scope</th>
                <th className="py-2 pr-3">Valid Until</th>
                <th className="py-2 pr-3">Amount</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {quotes.map((q) => {
                const waMsg = `DK Print (${branchCode}) - Quotation #${q.quote_no}\nTotal: Rs. ${Number(q.total_amount).toLocaleString()}\n${q.notes ?? ''}`;
                const waUrl = q.customers?.phone
                  ? getWhatsAppUrl(q.customers.phone, waMsg)
                  : '#';

                return (
                  <tr key={q.id}>
                    <td className="py-2.5 pr-3 font-mono text-xs text-emerald-400">
                      {q.quote_no}
                    </td>
                    <td className="py-2.5 pr-3 text-white">{q.customers?.name ?? '-'}</td>
                    <td className="py-2.5 pr-3 text-slate-300">{q.notes ?? '-'}</td>
                    <td className="py-2.5 pr-3 text-slate-400">{q.valid_until ?? '-'}</td>
                    <td className="py-2.5 pr-3 text-white">
                      Rs. {Number(q.total_amount).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3 capitalize text-amber-300">{q.status}</td>
                    <td className="py-2.5 flex flex-wrap gap-2">
                      {q.status !== 'converted' && (
                        <button
                          type="button"
                          onClick={() => convertToJob(q)}
                          className="rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 px-2.5 py-1 text-xs hover:bg-emerald-500/30"
                        >
                          Convert to Job
                        </button>
                      )}
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded bg-green-600/20 border border-green-500/40 text-green-300 px-2.5 py-1 text-xs hover:bg-green-600/30"
                      >
                        WhatsApp
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}