import { supabase } from '@/lib/supabase';
import type { BookSetTemplate, Branch, InventoryItem } from '@/types/pos';

export interface PosBootstrapData {
  branches: Branch[];
  items: InventoryItem[];
  bookSets: BookSetTemplate[];
}

export async function loadPosBootstrapData(): Promise<PosBootstrapData> {
  const [branchesRes, itemsRes, setsRes, setItemsRes] = await Promise.all([
    supabase.from('branches').select('id, name').order('name'),
    supabase
      .from('inventory_items')
      .select(
        'id, branch_id, sku, name, category, size_or_gsm, unit, stock_qty, reorder_level, unit_cost, barcode, item_type'
      )
      .order('name'),
    supabase
      .from('book_sets')
      .select('id, name, default_book_qty')
      .order('created_at'),
    supabase
      .from('book_set_items')
      .select('book_set_id, inventory_item_id, per_book_qty'),
  ]);

  if (branchesRes.error) throw branchesRes.error;
  if (itemsRes.error) throw itemsRes.error;
  if (setsRes.error) throw setsRes.error;
  if (setItemsRes.error) throw setItemsRes.error;

  const itemsBySet = new Map<string, { inventory_item_id: string; per_book_qty: number }[]>();
  for (const row of setItemsRes.data ?? []) {
    const list = itemsBySet.get(row.book_set_id) ?? [];
    list.push({
      inventory_item_id: row.inventory_item_id,
      per_book_qty: Number(row.per_book_qty),
    });
    itemsBySet.set(row.book_set_id, list);
  }

  const bookSets: BookSetTemplate[] = (setsRes.data ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    default_book_qty: Number(s.default_book_qty),
    items: itemsBySet.get(s.id) ?? [],
  }));

  const items: InventoryItem[] = (itemsRes.data ?? []).map((row) => ({
    id: row.id,
    branch_id: row.branch_id ?? null,
    sku: row.sku,
    name: row.name,
    category: row.category,
    size_or_gsm: row.size_or_gsm ?? null,
    unit: row.unit,
    stock_qty: Number(row.stock_qty ?? 0),
    reorder_level: Number(row.reorder_level ?? 0),
    unit_cost: Number(row.unit_cost ?? 0),
    barcode: row.barcode ?? null,
    item_type: row.item_type === 'print_component' ? 'print_component' : 'retail',
  }));

  return {
    branches: branchesRes.data ?? [],
    items,
    bookSets,
  };
}

export async function recordPosSaleRpc(params: {
  branchId: string | null;
  transportFee: number;
  items: {
    inventory_item_id: string;
    line_kind: 'set_component' | 'retail';
    qty: number;
    unit_price: number;
  }[];
}): Promise<string> {
  const { data, error } = await supabase.rpc('record_pos_sale', {
    p_branch_id: params.branchId,
    p_transport_fee: params.transportFee,
    p_items: params.items,
  });
  if (error) throw error;
  return String(data);
}