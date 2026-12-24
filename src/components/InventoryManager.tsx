'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

interface InventoryRow {
  id: string;
  sku: string;
  name: string;
  category: 'paper' | 'ink_toner' | 'finishing' | 'media' | 'other';
  size_or_gsm: string | null;
  unit: string;
  stock_qty: number;
  reorder_level: number;
  unit_cost: number;
}

export default function InventoryManager({ branchId }: { branchId: string }) {
  const [items, setItems] = useState<InventoryRow[]>([]);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<InventoryRow['category']>('paper');
  const [sizeOrGsm, setSizeOrGsm] = useState('A4 80gsm');
  const [unit, setUnit] = useState('sheet');
  const [stockQty, setStockQty] = useState<number>(500);
  const [reorderLevel, setReorderLevel] = useState<number>(100);
  const [unitCost, setUnitCost] = useState<number>(0);
  const [saving, setSaving] = useState(false);

  async function loadItems() {
    const { data } = await supabase
      .from('inventory_items')
      .select('id, sku, name, category, size_or_gsm, unit, stock_qty, reorder_level, unit_cost')
      .order('name');
    setItems((data as InventoryRow[]) ?? []);
  }

  useEffect(() => {
    loadItems();
  }, [branchId]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    const code = sku.trim() || `SKU-${Date.now().toString().slice(-5)}`;

    const { error } = await supabase.from('inventory_items').insert({
      branch_id: branchId || null,
      sku: code,
      name: name.trim(),
      category,
      size_or_gsm: sizeOrGsm.trim() || null,
      unit: unit.trim() || 'sheet',
      stock_qty: Number(stockQty) || 0,
      reorder_level: Number(reorderLevel) || 0,
      unit_cost: Number(unitCost) || 0,
    });

    setSaving(false);
    if (!error) {
      setSku('');
      setName('');
      loadItems();
    }
  }

  async function adjustStock(item: InventoryRow, delta: number) {
    const nextQty = Math.max(0, Number(item.stock_qty) + delta);
    await supabase
      .from('inventory_items')
      .update({ stock_qty: nextQty, updated_at: new Date().toISOString() })
      .eq('id', item.id);
    loadItems();
  }

  const lowStockCount = items.filter(
    (i) => Number(i.stock_qty) <= Number(i.reorder_level)
  ).length;

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">Inventory &amp; GSM Stock</h2>
            <p className="text-xs text-slate-400">
              Track paper GSM, ink/toner, media, reorder levels &amp; wastage adjustments
            </p>
          </div>
          {lowStockCount > 0 && (
            <span className="rounded-full bg-red-500/20 border border-red-500/40 px-3 py-1 text-xs text-red-300">
              {lowStockCount} Low Stock Alerts
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
          <input
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            placeholder="SKU (optional)"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Item Name (e.g. Double A Paper)"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
            required
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as InventoryRow['category'])}
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          >
            <option value="paper">Paper</option>
            <option value="ink_toner">Ink / Toner</option>
            <option value="finishing">Finishing</option>
            <option value="media">Media / Flex</option>
            <option value="other">Other</option>
          </select>
          <input
            value={sizeOrGsm}
            onChange={(e) => setSizeOrGsm(e.target.value)}
            placeholder="Size / GSM"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          />
          <input
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            placeholder="Unit (sheet / roll / pack)"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          />
          <input
            type="number"
            value={stockQty}
            onChange={(e) => setStockQty(Number(e.target.value))}
            placeholder="Stock Qty"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          />
          <input
            type="number"
            value={reorderLevel}
            onChange={(e) => setReorderLevel(Number(e.target.value))}
            placeholder="Reorder Level"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          />
          <input
            type="number"
            value={unitCost || ''}
            onChange={(e) => setUnitCost(Number(e.target.value))}
            placeholder="Unit Cost (Rs.)"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-5 py-2.5 text-sm disabled:opacity-50"
        >
          {saving ? 'Saving...' : '+ Add Stock Item'}
        </button>
      </form>

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-slate-400 border-b border-slate-800">
            <tr>
              <th className="py-2 pr-3">SKU</th>
              <th className="py-2 pr-3">Item &amp; Spec</th>
              <th className="py-2 pr-3">Stock</th>
              <th className="py-2 pr-3">Reorder</th>
              <th className="py-2">Adjust</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {items.map((item) => {
              const isLow = Number(item.stock_qty) <= Number(item.reorder_level);
              return (
                <tr key={item.id}>
                  <td className="py-2.5 pr-3 font-mono text-xs text-slate-400">{item.sku}</td>
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-white">{item.name}</div>
                    <div className="text-xs text-slate-400">
                      {item.category} • {item.size_or_gsm ?? '-'}
                    </div>
                  </td>
                  <td className={`py-2.5 pr-3 font-semibold ${isLow ? 'text-red-400' : 'text-emerald-300'}`}>
                    {Number(item.stock_qty).toLocaleString()} {item.unit}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-400">{item.reorder_level}</td>
                  <td className="py-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => adjustStock(item, 50)}
                      className="rounded bg-emerald-500/20 text-emerald-300 px-2 py-1 text-xs"
                    >
                      +50
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustStock(item, -10)}
                      className="rounded bg-red-500/20 text-red-300 px-2 py-1 text-xs"
                    >
                      -10
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}