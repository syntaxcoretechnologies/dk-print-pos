export type ItemType = 'print_component' | 'retail';

export type GroupKey =
  | 'paper'
  | 'cover'
  | 'laminating'
  | 'binding'
  | 'finishing'
  | 'transport';

export interface Branch {
  id: string;
  name: string;
  code?: string | null;
}

export interface InventoryItem {
  id: string;
  branch_id: string | null;
  sku: string;
  name: string;
  category: string;
  size_or_gsm: string | null;
  unit: string;
  stock_qty: number;
  reorder_level: number;
  unit_cost: number;
  barcode: string | null;
  item_type: ItemType;
}

export interface BookSetTemplateItem {
  inventory_item_id: string;
  per_book_qty: number;
}

export interface BookSetTemplate {
  id: string;
  name: string;
  default_book_qty: number;
  items: BookSetTemplateItem[];
}

export interface CartLine {
  id: string;
  group_key: GroupKey | 'retail';
  label: string;
  qty: number;
  unitPrice: number;
  note?: string;
  inventory_id?: string | null;
  per_book_qty?: number;
  qty_overridden?: boolean;
}

function mapItemToGroupKey(item: InventoryItem): GroupKey | 'retail' {
  const nameLower = item.name.toLowerCase();
  if (nameLower.includes('paper')) return 'paper';
  if (nameLower.includes('cover')) return 'cover';
  if (nameLower.includes('lam')) return 'laminating';
  if (nameLower.includes('bind')) return 'binding';
  if (nameLower.includes('finish')) return 'finishing';
  if (item.category === 'paper') return 'paper';
  if (item.category === 'media') return 'cover';
  if (item.category === 'finishing') return 'finishing';
  return 'retail';
}

export function scaleBookSetLines(
  template: BookSetTemplate,
  itemsById: Map<string, InventoryItem>,
  bookQty: number,
  existingLines: CartLine[] = []
): CartLine[] {
  const existingSetLines = new Map(
    existingLines
      .filter((l) => Boolean(l.inventory_id) && Boolean(l.per_book_qty))
      .map((l) => [l.inventory_id as string, l])
  );

  return template.items
    .map((ti): CartLine | null => {
      const item = itemsById.get(ti.inventory_item_id);
      if (!item) return null;

      const prev = existingSetLines.get(item.id);
      const computedQty = Number((bookQty * ti.per_book_qty).toFixed(3));
      const qty = prev?.qty_overridden ? prev.qty : computedQty;
      const unitPrice = prev ? prev.unitPrice : Number(item.unit_cost);

      return {
        id: prev?.id ?? `set-${template.id}-${item.id}`,
        group_key: mapItemToGroupKey(item),
        label: `${item.name} (${ti.per_book_qty}/book)`,
        qty,
        unitPrice,
        inventory_id: item.id,
        per_book_qty: ti.per_book_qty,
        qty_overridden: prev?.qty_overridden ?? false,
      };
    })
    .filter((x): x is CartLine => x !== null);
}