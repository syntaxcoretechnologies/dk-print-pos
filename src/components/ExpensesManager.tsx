'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

interface ExpenseRow {
  id: string;
  category: 'rent' | 'electricity' | 'salaries' | 'transport' | 'repairs' | 'other';
  title: string;
  amount: number;
  expense_date: string;
  notes: string | null;
}

export default function ExpensesManager({
  branchId,
  branchCode,
}: {
  branchId: string;
  branchCode: string;
}) {
  const [rows, setRows] = useState<ExpenseRow[]>([]);
  const [category, setCategory] = useState<ExpenseRow['category']>('electricity');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState<number>(0);
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadExpenses() {
    if (!branchId) return;
    const { data } = await supabase
      .from('expenses')
      .select('id, category, title, amount, expense_date, notes')
      .eq('branch_id', branchId)
      .order('expense_date', { ascending: false });
    setRows((data as ExpenseRow[]) ?? []);
  }

  useEffect(() => {
    loadExpenses();
  }, [branchId]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!branchId || !title.trim() || amount <= 0) return;
    setSaving(true);

    const { error } = await supabase.from('expenses').insert({
      branch_id: branchId,
      category,
      title: title.trim(),
      amount: Number(amount),
      expense_date: expenseDate,
      notes: notes.trim() || null,
    });

    setSaving(false);
    if (!error) {
      setTitle('');
      setAmount(0);
      setNotes('');
      loadExpenses();
    }
  }

  const totalExpenses = rows.reduce((s, r) => s + Number(r.amount || 0), 0);

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Branch Expenses ({branchCode || '-'})
            </h2>
            <p className="text-xs text-slate-400">
              Rent, electricity, salaries, transport, repairs &amp; other operating costs
            </p>
          </div>
          <div className="rounded-xl bg-slate-950 border border-slate-800 px-4 py-2 text-sm">
            Total: <span className="font-bold text-red-400">Rs. {totalExpenses.toLocaleString()}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-sm">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseRow['category'])}
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          >
            <option value="rent">Rent</option>
            <option value="electricity">Electricity</option>
            <option value="salaries">Salaries</option>
            <option value="transport">Transport</option>
            <option value="repairs">Repairs</option>
            <option value="other">Other</option>
          </select>

          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Expense title"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
            required
          />

          <input
            type="number"
            min={1}
            value={amount || ''}
            onChange={(e) => setAmount(Number(e.target.value))}
            placeholder="Amount (Rs.)"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
            required
          />

          <input
            type="date"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          />

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 py-2 text-sm disabled:opacity-50"
          >
            {saving ? 'Saving...' : '+ Add Expense'}
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-slate-400 border-b border-slate-800">
            <tr>
              <th className="py-2 pr-3">Date</th>
              <th className="py-2 pr-3">Category</th>
              <th className="py-2 pr-3">Title</th>
              <th className="py-2">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="py-2.5 pr-3 text-slate-400">{r.expense_date}</td>
                <td className="py-2.5 pr-3 capitalize text-emerald-400">{r.category}</td>
                <td className="py-2.5 pr-3 text-white">{r.title}</td>
                <td className="py-2.5 text-red-300 font-medium">
                  Rs. {Number(r.amount).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}