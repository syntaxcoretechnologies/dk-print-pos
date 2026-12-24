'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

type GroupKey = 'paper' | 'cover' | 'laminating';

interface PrintOptionRow {
  id: string;
  group_key: GroupKey;
  size: string;
  label: string;
  price: number;
  branch_id: string | null;
}

export default function AdminPricesPage() {
  const router = useRouter();
  const [checkingRole, setCheckingRole] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const [activeGroup, setActiveGroup] = useState<GroupKey>('paper');
  const [rows, setRows] = useState<PrintOptionRow[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [newSize, setNewSize] = useState('A4');
  const [newLabel, setNewLabel] = useState('');
  const [newPrice, setNewPrice] = useState<number>(0);

  useEffect(() => {
    let active = true;

    async function init() {
      const { data: userData, error: userErr } = await supabase.auth.getUser();
      const user = userData?.user;
      if (userErr || !user) {
        if (active) {
          setMsg(`Auth session missing: ${userErr?.message ?? 'Not logged in'}`);
          setCheckingRole(false);
        }
        return;
      }

      const { data: roleRow, error: roleErr } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!active) return;
      if (roleErr || roleRow?.role !== 'admin') {
        setMsg(
          `Admin check failed (uid: ${user.id}, role: ${roleRow?.role ?? 'none'}${roleErr ? `, ${roleErr.message}` : ''})`
        );
        setCheckingRole(false);
        return;
      }

      setIsAdmin(true);
      setCheckingRole(false);
      await loadOptions();
    }

    init();
    return () => {
      active = false;
    };
  }, [router]);

  async function loadOptions() {
    const { data, error } = await supabase
      .from('print_options')
      .select('id, group_key, size, label, price, branch_id')
      .order('group_key', { ascending: true })
      .order('size', { ascending: true });

    if (error) {
      setMsg(`Load error: ${error.message}`);
      return;
    }
    setRows((data ?? []) as PrintOptionRow[]);
  }

  const filteredRows = useMemo(
    () => rows.filter((r) => r.group_key === activeGroup),
    [rows, activeGroup]
  );

  function updateLocalPrice(id: string, value: number) {
    setRows((prev) =>
      prev.map((r) =>
        r.id === id ? { ...r, price: Number.isFinite(value) ? value : 0 } : r
      )
    );
  }

  async function saveRow(row: PrintOptionRow) {
    setSavingId(row.id);
    setMsg(null);

    const { error } = await supabase
      .from('print_options')
      .update({ price: row.price })
      .eq('id', row.id);

    setSavingId(null);
    if (error) {
      setMsg(`Save failed: ${error.message}`);
    } else {
      setMsg(`Saved: ${row.size} - ${row.label} → Rs. ${row.price}`);
    }
  }

  async function addOption(e: React.FormEvent) {
    e.preventDefault();
    if (!newLabel.trim()) return;
    setMsg(null);

    const { error } = await supabase.from('print_options').insert({
      group_key: activeGroup,
      size: newSize.trim() || 'A4',
      label: newLabel.trim(),
      price: Number(newPrice) || 0,
      branch_id: null,
    });

    if (error) {
      setMsg(`Add failed: ${error.message}`);
      return;
    }

    setNewLabel('');
    setNewPrice(0);
    setMsg('New option added.');
    await loadOptions();
  }

  if (checkingRole) {
    return <div className="p-6 text-sm">Checking admin access...</div>;
  }

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto p-6 space-y-4">
        <h1 className="text-lg font-bold">Admin Access Required</h1>
        <div className="p-3 rounded border text-sm">{msg ?? 'Access denied.'}</div>
        <button
          onClick={() => router.push('/')}
          className="px-3 py-1.5 rounded border text-sm"
        >
          Back to POS
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Admin — Print Price Manager</h1>
        <button
          onClick={() => router.push('/')}
          className="px-3 py-1.5 rounded border text-sm"
        >
          Back to POS
        </button>
      </div>

      <div className="flex gap-2">
        {(['paper', 'cover', 'laminating'] as GroupKey[]).map((g) => (
          <button
            key={g}
            onClick={() => setActiveGroup(g)}
            className={`px-4 py-2 rounded text-sm capitalize border ${
              activeGroup === g ? 'font-semibold bg-neutral-900 text-white' : ''
            }`}
          >
            {g}
          </button>
        ))}
      </div>

      {msg && <div className="p-3 rounded border text-sm">{msg}</div>}

      <form onSubmit={addOption} className="flex flex-wrap gap-2 p-4 border rounded">
        <input
          value={newSize}
          onChange={(e) => setNewSize(e.target.value)}
          placeholder="Size (A4 / A5)"
          className="border px-3 py-2 rounded w-28"
        />
        <input
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="Label (e.g. 80gsm Color)"
          className="border px-3 py-2 rounded flex-1 min-w-44"
        />
        <input
          type="number"
          step="0.01"
          value={newPrice}
          onChange={(e) => setNewPrice(Number(e.target.value))}
          placeholder="Price"
          className="border px-3 py-2 rounded w-32"
        />
        <button
          type="submit"
          className="px-4 py-2 rounded bg-neutral-900 text-white text-sm"
        >
          + Add
        </button>
      </form>

      <div className="border rounded divide-y">
        {filteredRows.map((row) => (
          <div key={row.id} className="flex items-center justify-between p-3 gap-4">
            <div>
              <div className="font-medium">
                {row.size} — {row.label}
              </div>
              <div className="text-xs opacity-70">
                {row.branch_id ? `Branch: ${row.branch_id}` : 'All Branches'}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                step="0.01"
                value={row.price}
                onChange={(e) => updateLocalPrice(row.id, Number(e.target.value))}
                className="border px-3 py-1.5 rounded w-32 text-right"
              />
              <button
                onClick={() => saveRow(row)}
                disabled={savingId === row.id}
                className="px-3 py-1.5 rounded bg-neutral-900 text-white text-sm"
              >
                {savingId === row.id ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        ))}
        {filteredRows.length === 0 && (
          <div className="p-4 text-sm opacity-70">No items in this category yet.</div>
        )}
      </div>
    </div>
  );
}