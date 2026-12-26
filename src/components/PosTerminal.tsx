'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Layers,
  ShieldCheck,
  BookOpen,
  Scissors,
  Truck,
  Plus,
  Minus,
  Trash2,
  MessageCircle,
  Printer,
  CheckCircle2,
  Users,
  CreditCard,
  Wallet,
  Split,
  X,
  Sun,
  Moon,
  Search,
  Package,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { calculateInvoicePricing } from '@/lib/pricing';
import PrintableInvoiceModal, {
  type PrintableInvoiceData,
} from '@/components/PrintableInvoiceModal';
import {
  scaleBookSetLines,
  type BookSetTemplate,
  type CartLine,
  type GroupKey,
  type InventoryItem,
} from '@/types/pos';

interface PosTerminalProps {
  branchId: string;
  branchCode: string;
  branchName: string;
}

type PaymentMode = 'cash' | 'credit' | 'split';
type ThemeMode = 'dark' | 'light';

interface Customer {
  id: string;
  name: string;
  phone: string | null;
  credit_balance: number | null;
}

interface PrintOption {
  id: string;
  group_key: GroupKey;
  size_code: string;
  sub_label: string;
  unit_price: number;
  size?: string;
  label?: string;
  price?: number;
  branch_id?: string | null;
  is_custom?: boolean;
}

const PAPER_SIZES = ['A3', 'A4', 'A5', 'B4', 'B5', 'Legal'];
const COVER_SIZES = ['A3', 'B4', 'A4'];
const COVER_GSMS = ['230 GSM', '135 GSM'];
const LAM_SIZES = ['A3', 'B4', 'A4'];
const LAM_TYPES = ['Single', 'Double'];

const DEFAULT_OPTIONS: PrintOption[] = [
  // Paper
  ...PAPER_SIZES.map((s, i) => ({
    id: `paper-${s}`,
    group_key: 'paper' as const,
    size_code: s,
    sub_label: 'Standard',
    unit_price:
      s === 'A3'
        ? 45
        : s === 'Legal'
          ? 20
          : s === 'B4'
            ? 22
            : s === 'B5'
              ? 14
              : s === 'A5'
                ? 8
                : 12 + i * 0,
  })),
  // Cover
  ...COVER_SIZES.flatMap((s) =>
    COVER_GSMS.map((gsm) => ({
      id: `cover-${s}-${gsm}`,
      group_key: 'cover' as const,
      size_code: s,
      sub_label: gsm,
      unit_price: gsm === '230 GSM' ? (s === 'A3' ? 120 : 65) : s === 'A3' ? 80 : 40,
    }))
  ),
  // Laminating
  ...LAM_SIZES.flatMap((s) =>
    LAM_TYPES.map((t) => ({
      id: `lam-${s}-${t}`,
      group_key: 'laminating' as const,
      size_code: s,
      sub_label: t,
      unit_price: t === 'Double' ? (s === 'A3' ? 220 : 120) : s === 'A3' ? 130 : 70,
    }))
  ),
];

function mapCategoryToGroupKey(category: string, name: string): GroupKey | 'retail' {
  const n = name.toLowerCase();
  if (n.includes('paper')) return 'paper';
  if (n.includes('cover')) return 'cover';
  if (n.includes('lam')) return 'laminating';
  if (n.includes('bind')) return 'binding';
  if (n.includes('finish')) return 'finishing';
  if (category === 'paper') return 'paper';
  if (category === 'media') return 'cover';
  if (category === 'finishing') return 'finishing';
  return 'retail';
}

export default function PosTerminal({
  branchId,
  branchCode,
  branchName,
}: PosTerminalProps) {
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [step, setStep] = useState<number>(1);
  const [options, setOptions] = useState<PrintOption[]>(DEFAULT_OPTIONS);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');

  // Inventory, Barcode Search & Book Sets
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [bookSets, setBookSets] = useState<BookSetTemplate[]>([]);
  const [activeSetId, setActiveSetId] = useState<string>('');
  const [bookQty, setBookQty] = useState<number>(50);
  const [bookQtyInput, setBookQtyInput] = useState<string>('50');
  const [scanQuery, setScanQuery] = useState<string>('');
  const scanInputRef = useRef<HTMLInputElement | null>(null);

  // Track initial book-set seed & manual edits so background reloads never reset user input
  const initializedSetRef = useRef<boolean>(false);
  const userEditedBookQtyRef = useRef<boolean>(false);
  const bookSetsRef = useRef<BookSetTemplate[]>([]);
  const inventoryByIdRef = useRef>(new Map());

  // Step 1: Paper
  const [paperSize, setPaperSize] = useState<string>('A4');
  const [paperSub, setPaperSub] = useState<string>('Standard');
  const [paperQty, setPaperQty] = useState<number>(1);

  // Step 2: Cover
  const [coverEnabled, setCoverEnabled] = useState<boolean>(false);
  const [coverSize, setCoverSize] = useState<string>('A4');
  const [coverGsm, setCoverGsm] = useState<string>('230 GSM');
  const [coverQty, setCoverQty] = useState<number>(1);

  // Step 3: Laminating
  const [lamEnabled, setLamEnabled] = useState<boolean>(false);
  const [lamSize, setLamSize] = useState<string>('A4');
  const [lamType, setLamType] = useState<string>('Single');
  const [lamQty, setLamQty] = useState<number>(1);

  // Step 4: Binding (Manual price)
  const [bindingEnabled, setBindingEnabled] = useState<boolean>(false);
  const [bindingPrice, setBindingPrice] = useState<number>(0);
  const [bindingNote, setBindingNote] = useState<string>('Spiral / Binding');

  // Step 5: Finishing (Manual price)
  const [finishingEnabled, setFinishingEnabled] = useState<boolean>(false);
  const [finishingPrice, setFinishingPrice] = useState<number>(0);
  const [finishingNote, setFinishingNote] = useState<string>('Cutting / Finishing');

  // Step 6: Transport (OFF by default, Manual price)
  const [transportEnabled, setTransportEnabled] = useState<boolean>(false);
  const [transportPrice, setTransportPrice] = useState<number>(0);
  const [transportNote, setTransportNote] = useState<string>('Local Delivery');

  // Cart & Checkout
  const [cart, setCart] = useState<CartLine[]>([]);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [cashPaid, setCashPaid] = useState<number>(0);
  const [, setCreditAmount] = useState<number>(0);
  const [sameDaySettled, setSameDaySettled] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [lastBillText, setLastBillText] = useState<string>('');
  const [printableInvoice, setPrintableInvoice] = useState<PrintableInvoiceData | null>(null);

  // + Add Category Modal
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [addGroup, setAddGroup] = useState<GroupKey>('paper');
  const [addSize, setAddSize] = useState<string>('A4');
  const [addLabel, setAddLabel] = useState<string>('');
  const [addPrice, setAddPrice] = useState<number>(0);

  // Guard against double-add (Strict Mode / accidental rapid taps)
  const addLockRef = useRef<{ sig: string; ts: number } | null>(null);

  useEffect(() => {
    const saved =
      typeof window !== 'undefined' ? window.localStorage.getItem('pos_theme') : null;
    if (saved === 'light' || saved === 'dark') {
      setTheme(saved);
    }
  }, []);

  function toggleTheme() {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('pos_theme', next);
      }
      return next;
    });
  }

  useEffect(() => {
    let active = true;
    async function loadData() {
      const [
        { data: custRows },
        { data: optRows },
        { data: invRows },
        { data: setRows },
        { data: setItemRows },
      ] = await Promise.all([
        supabase
          .from('customers')
          .select('id, name, phone, credit_balance')
          .order('name', { ascending: true }),
        supabase
          .from('print_options')
          .select('id, group_key, size, label, price, branch_id')
          .order('size', { ascending: true }),
        supabase
          .from('inventory_items')
          .select(
            'id, branch_id, sku, name, category, size_or_gsm, unit, stock_qty, reorder_level, unit_cost, barcode, item_type'
          )
          .order('name', { ascending: true }),
        supabase
          .from('book_sets')
          .select('id, name, default_book_qty')
          .order('created_at', { ascending: true }),
        supabase
          .from('book_set_items')
          .select('book_set_id, inventory_item_id, per_book_qty'),
      ]);

      if (!active) return;

      if (custRows && custRows.length > 0) {
        setCustomers(custRows as Customer[]);
      }

      const invMap = new Map<string, InventoryItem>();
      if (invRows) {
        const mappedInv: InventoryItem[] = (
          invRows as Array<Record<string, unknown>>
        ).map((raw) => {
          const item: InventoryItem = {
            id: String(raw.id),
            branch_id: raw.branch_id ? String(raw.branch_id) : null,
            sku: String(raw.sku ?? ''),
            name: String(raw.name ?? ''),
            category: String(raw.category ?? 'other'),
            size_or_gsm: raw.size_or_gsm ? String(raw.size_or_gsm) : null,
            unit: String(raw.unit ?? 'pcs'),
            stock_qty: Number(raw.stock_qty ?? 0),
            reorder_level: Number(raw.reorder_level ?? 0),
            unit_cost: Number(raw.unit_cost ?? 0),
            barcode: raw.barcode ? String(raw.barcode) : null,
            item_type: raw.item_type === 'print_component' ? 'print_component' : 'retail',
          };
          invMap.set(item.id, item);
          return item;
        });
        inventoryByIdRef.current = invMap;
        setInventoryItems(mappedInv);
      }

      if (setRows) {
        const itemsBySet = new Map<
          string,
          { inventory_item_id: string; per_book_qty: number }[]
        >();
        for (const r of (setItemRows ?? []) as Array<Record<string, unknown>>) {
          const sid = String(r.book_set_id);
          const list = itemsBySet.get(sid) ?? [];
          list.push({
            inventory_item_id: String(r.inventory_item_id),
            per_book_qty: Number(r.per_book_qty ?? 0),
          });
          itemsBySet.set(sid, list);
        }
        const parsedSets: BookSetTemplate[] = (
          setRows as Array<Record<string, unknown>>
        ).map((s) => ({
          id: String(s.id),
          name: String(s.name),
          default_book_qty: Number(s.default_book_qty ?? 50),
          items: itemsBySet.get(String(s.id)) ?? [],
        }));
        bookSetsRef.current = parsedSets;
        setBookSets(parsedSets);

        if (parsedSets.length > 0 && !initializedSetRef.current) {
          initializedSetRef.current = true;
          const firstSet = parsedSets[0];
          const defaultQty = Math.max(1, firstSet.default_book_qty || 50);
          setActiveSetId((prev) => prev || firstSet.id);
          if (!userEditedBookQtyRef.current) {
            setBookQty(defaultQty);
            setBookQtyInput(String(defaultQty));
          }
        }
      }

      if (optRows && optRows.length > 0) {
        const normalizedRows = (optRows as Array<Record<string, unknown>>).map(
          (raw) => {
            const sizeVal = String(raw.size ?? raw.size_code ?? '');
            const labelVal = String(raw.label ?? raw.sub_label ?? '');
            const priceVal = Number(raw.price ?? raw.unit_price ?? 0);
            return {
              ...(raw as unknown as PrintOption),
              size: sizeVal,
              label: labelVal,
              price: Number.isFinite(priceVal) ? priceVal : 0,
              size_code: String(raw.size_code ?? sizeVal),
              sub_label: String(raw.sub_label ?? labelVal),
              unit_price: Number.isFinite(Number(raw.unit_price))
                ? Number(raw.unit_price)
                : priceVal,
            } as PrintOption;
          }
        );

        const merged = [...DEFAULT_OPTIONS];
        for (const r of normalizedRows) {
          const rSize = r.size ?? r.size_code;
          const rLabel = r.label ?? r.sub_label;
          const idx = merged.findIndex(
            (m) =>
              m.group_key === r.group_key &&
              (m.size ?? m.size_code) === rSize &&
              (m.label ?? m.sub_label) === rLabel
          );
          if (idx >= 0) merged[idx] = { ...merged[idx], ...r, is_custom: true };
          else merged.push({ ...r, is_custom: true });
        }
        setOptions(merged);
      }
    }
    loadData();

    const channel = supabase
      .channel(`print-options-sync-${branchId ?? 'all'}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'print_options' },
        () => {
          if (active) loadData();
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [branchId]);

  const inventoryById = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const item of inventoryItems) map.set(item.id, item);
    return map;
  }, [inventoryItems]);

  const filteredScanItems = useMemo(() => {
    const q = scanQuery.trim().toLowerCase();
    if (!q) return [];
    return inventoryItems
      .filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.sku.toLowerCase().includes(q) ||
          (item.barcode && item.barcode.toLowerCase().includes(q))
      )
      .slice(0, 8);
  }, [inventoryItems, scanQuery]);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) ?? null;

  const paperOptions = useMemo(
    () => options.filter((o) => o.group_key === 'paper'),
    [options]
  );
  const coverOptions = useMemo(
    () => options.filter((o) => o.group_key === 'cover'),
    [options]
  );
  const lamOptions = useMemo(
    () => options.filter((o) => o.group_key === 'laminating'),
    [options]
  );

  const activePaperOption =
    paperOptions.find(
      (o) =>
        (o.size ?? o.size_code) === paperSize && (o.label ?? o.sub_label) === paperSub
    ) ??
    paperOptions.find((o) => (o.size ?? o.size_code) === paperSize) ??
    { unit_price: 15, price: 15 };

  const activeCoverOption =
    coverOptions.find(
      (o) =>
        (o.size ?? o.size_code) === coverSize && (o.label ?? o.sub_label) === coverGsm
    ) ??
    { unit_price: 65, price: 65 };

  const activeLamOption =
    lamOptions.find(
      (o) =>
        (o.size ?? o.size_code) === lamSize && (o.label ?? o.sub_label) === lamType
    ) ??
    { unit_price: 80, price: 80 };

  const cartTotal = cart.reduce((sum, line) => sum + line.qty * line.unitPrice, 0);
  const prevDue = Number(selectedCustomer?.credit_balance ?? 0);

  const effectivePaidNow =
    paymentMode === 'cash'
      ? cartTotal
      : paymentMode === 'credit'
        ? 0
        : Math.max(0, Number(cashPaid || 0));

  const pricing = calculateInvoicePricing({
    sameDayTotal: cartTotal,
    previousDue: prevDue,
    paidNow: effectivePaidNow,
    isSameDaySettled: sameDaySettled && paymentMode === 'cash',
  });

  function addInventoryItemToCart(item: InventoryItem) {
    setCart((prev) => {
      const idx = prev.findIndex(
        (c) => c.inventory_id === item.id && !c.per_book_qty
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [
        ...prev,
        {
          id: `inv-${item.id}-${Date.now()}`,
          group_key: mapCategoryToGroupKey(item.category, item.name),
          label: item.name,
          qty: 1,
          unitPrice: Number(item.unit_cost),
          inventory_id: item.id,
        },
      ];
    });
    setStatusMsg(`${item.name} bill එකට add වුණා.`);
  }

  function handleScanKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    const trimmed = scanQuery.trim();
    if (!trimmed) return;

    const exactBarcode = inventoryItems.find(
      (i) => i.barcode && i.barcode.toLowerCase() === trimmed.toLowerCase()
    );
    if (exactBarcode) {
      e.preventDefault();
      addInventoryItemToCart(exactBarcode);
      setScanQuery('');
      return;
    }

    if (filteredScanItems.length === 1) {
      e.preventDefault();
      addInventoryItemToCart(filteredScanItems[0]);
      setScanQuery('');
    }
  }

  function applyBookSet(setId: string, overrideBookQty?: number) {
    const tpl = bookSetsRef.current.find((s) => s.id === setId) ?? bookSets.find((s) => s.id === setId);
    if (!tpl) {
      setStatusMsg('Book Set template එකක් හම්බවුණේ නැහැ.');
      return;
    }
    const parsedInput = Number(bookQtyInput);
    const targetBookQty = Math.max(
      1,
      overrideBookQty ?? (Number.isFinite(parsedInput) && parsedInput > 0 ? parsedInput : bookQty || tpl.default_book_qty)
    );
    userEditedBookQtyRef.current = true;
    setActiveSetId(setId);
    setBookQty(targetBookQty);
    setBookQtyInput(String(targetBookQty));

    const mapToUse = inventoryById.size > 0 ? inventoryById : inventoryByIdRef.current;

    setCart((prev) => {
      const nonSetLines = prev.filter(
        (c) => !(Boolean(c.inventory_id) && Boolean(c.per_book_qty))
      );
      const scaled = scaleBookSetLines(tpl, mapToUse, targetBookQty, []);
      return [...scaled, ...nonSetLines];
    });
    setStatusMsg(
      `${tpl.name} (${targetBookQty} books) cart එකට add වුණා — Transport වෙනම step 6 එකෙන් add කරන්න.`
    );
  }

  function handleBookQtyInputChange(raw: string) {
    userEditedBookQtyRef.current = true;
    setBookQtyInput(raw);

    const parsed = Number(raw);
    if (!raw.trim() || !Number.isFinite(parsed) || parsed <= 0) return;

    const safeQty = Math.max(1, Math.floor(parsed));
    setBookQty(safeQty);

    const tpl = bookSetsRef.current.find((s) => s.id === activeSetId) ?? bookSets.find((s) => s.id === activeSetId);
    if (!tpl) return;

    const mapToUse = inventoryById.size > 0 ? inventoryById : inventoryByIdRef.current;

    setCart((prev) => {
      const hasSetLines = prev.some(
        (c) => Boolean(c.inventory_id) && Boolean(c.per_book_qty)
      );
      if (!hasSetLines) return prev;
      const nonSetLines = prev.filter(
        (c) => !(Boolean(c.inventory_id) && Boolean(c.per_book_qty))
      );
      const scaled = scaleBookSetLines(tpl, mapToUse, safeQty, prev);
      return [...scaled, ...nonSetLines];
    });
  }

  function handleBookQtyBlur() {
    const parsed = Number(bookQtyInput);
    const safeQty = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : bookQty || 50;
    setBookQty(safeQty);
    setBookQtyInput(String(safeQty));
  }

  function handleAddBuilderToBill() {
    const added: CartLine[] = [];
    const stamp = Date.now();

    if (paperQty > 0) {
      added.push({
        id: `paper-${stamp}-1`,
        group_key: 'paper',
        label: `Paper · ${paperSize} (${paperSub})`,
        qty: paperQty,
        unitPrice: activePaperOption.unit_price,
      });
    }
    if (coverEnabled && coverQty > 0) {
      added.push({
        id: `cover-${stamp}-2`,
        group_key: 'cover',
        label: `Cover · ${coverSize} (${coverGsm})`,
        qty: coverQty,
        unitPrice: activeCoverOption.unit_price,
      });
    }
    if (lamEnabled && lamQty > 0) {
      added.push({
        id: `lam-${stamp}-3`,
        group_key: 'laminating',
        label: `Laminating · ${lamSize} (${lamType})`,
        qty: lamQty,
        unitPrice: activeLamOption.unit_price,
      });
    }
    if (bindingEnabled && bindingPrice > 0) {
      added.push({
        id: `bind-${stamp}-4`,
        group_key: 'binding',
        label: `Binding · ${bindingNote.trim() || 'Manual'}`,
        qty: 1,
        unitPrice: Number(bindingPrice),
      });
    }
    if (finishingEnabled && finishingPrice > 0) {
      added.push({
        id: `fin-${stamp}-5`,
        group_key: 'finishing',
        label: `Finishing · ${finishingNote.trim() || 'Manual'}`,
        qty: 1,
        unitPrice: Number(finishingPrice),
      });
    }
    if (transportEnabled && transportPrice > 0) {
      added.push({
        id: `tr-${stamp}-6`,
        group_key: 'transport',
        label: `Transport · ${transportNote.trim() || 'Manual'}`,
        qty: 1,
        unitPrice: Number(transportPrice),
      });
    }

    if (added.length === 0) {
      setStatusMsg('Bill එකට එකතු කරන්න quantity හෝ manual price එකක් දාන්න.');
      return;
    }

    const sig = added
      .map((a) => `${a.group_key}:${a.label}:${a.qty}:${a.unitPrice}`)
      .join('|');
    const now = Date.now();
    if (
      addLockRef.current &&
      addLockRef.current.sig === sig &&
      now - addLockRef.current.ts < 600
    ) {
      return;
    }
    addLockRef.current = { sig, ts: now };

    setCart((prev) => {
      const next = [...prev];
      for (const item of added) {
        const idx = next.findIndex(
          (c) =>
            c.group_key === item.group_key &&
            c.label === item.label &&
            c.unitPrice === item.unitPrice
        );
        if (idx >= 0) {
          next[idx] = { ...next[idx], qty: next[idx].qty + item.qty };
        } else {
          next.push(item);
        }
      }
      return next;
    });
    setStatusMsg(`${added.length} item(s) bill එකට add වුණා.`);
  }

  function updateQty(id: string, delta: number) {
    setCart((prev) =>
      prev
        .map((c) =>
          c.id === id
            ? {
                ...c,
                qty: Number((c.qty + delta).toFixed(3)),
                qty_overridden: c.per_book_qty ? true : c.qty_overridden,
              }
            : c
        )
        .filter((c) => c.qty > 0)
    );
  }

  function setExactQty(id: string, qty: number) {
    setCart((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              qty: Math.max(0, qty),
              qty_overridden: c.per_book_qty ? true : c.qty_overridden,
            }
          : c
      )
    );
  }

  function setExactUnitPrice(id: string, unitPrice: number) {
    setCart((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, unitPrice: Math.max(0, unitPrice) } : c
      )
    );
  }

  function removeLine(id: string) {
    setCart((prev) => prev.filter((c) => c.id !== id));
  }

  async function handleSaveCategory(e: React.FormEvent) {
    e.preventDefault();
    const cleanLabel = addLabel.trim();
    if (!cleanLabel) return;

    const newOpt: PrintOption = {
      id: `${addGroup}-${Date.now()}`,
      group_key: addGroup,
      size_code: addSize,
      sub_label: cleanLabel,
      unit_price: Number(addPrice || 0),
      is_custom: true,
    };

    setOptions((prev) => [...prev, newOpt]);

    if (addGroup === 'paper') {
      setPaperSize(addSize);
      setPaperSub(cleanLabel);
    } else if (addGroup === 'cover') {
      setCoverEnabled(true);
      setCoverSize(addSize);
      setCoverGsm(cleanLabel);
    } else if (addGroup === 'laminating') {
      setLamEnabled(true);
      setLamSize(addSize);
      setLamType(cleanLabel);
    }

    const { error } = await supabase.from('print_options').insert({
      branch_id: branchId || null,
      group_key: addGroup,
      size_code: addSize,
      sub_label: cleanLabel,
      unit_price: Number(addPrice || 0),
    });

    setAddLabel('');
    setAddPrice(0);
    setAddModalOpen(false);
    setStatusMsg(
      error
        ? `Added locally (DB note: ${error.message}).`
        : `New ${addGroup} category "${cleanLabel}" added.`
    );
  }

  function buildReceiptText(invoiceNo?: string) {
    const lines = cart.map(
      (c) => `• ${c.label} x${c.qty} = Rs. ${(c.qty * c.unitPrice).toLocaleString()}`
    );
    const computedCredit =
      paymentMode === 'credit'
        ? pricing.netPayableToday
        : paymentMode === 'split'
          ? Math.max(0, pricing.netPayableToday - effectivePaidNow)
          : 0;

    return [
      `*${branchName || 'DK Print'} (${branchCode || 'POS'})*`,
      invoiceNo ? `Bill: ${invoiceNo}` : 'Touch POS Bill',
      selectedCustomer ? `Customer: ${selectedCustomer.name}` : 'Customer: Walk-in',
      '----------------------',
      ...lines,
      '----------------------',
      `Gross: Rs. ${pricing.grossTotal.toLocaleString()}`,
      pricing.sameDayDiscount > 0
        ? `10% Discount: -Rs. ${pricing.sameDayDiscount.toLocaleString()}`
        : null,
      `Net Payable: Rs. ${pricing.netPayableToday.toLocaleString()}`,
      `Payment: ${paymentMode.toUpperCase()}`,
      paymentMode === 'split'
        ? `Cash Paid: Rs. ${effectivePaidNow.toLocaleString()} | Credit: Rs. ${computedCredit.toLocaleString()}`
        : null,
      `Balance Due: Rs. ${pricing.balanceDueAfter.toLocaleString()}`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  async function handleCheckout(sendWhatsapp: boolean) {
    if (cart.length === 0) {
      setStatusMsg('Cart එක හිස් — මුලින් items add කරන්න.');
      return;
    }

    if (!branchId) {
      setStatusMsg('Branch select වෙලා නැහැ — branch lock/selection check කරන්න.');
      return;
    }

    if (saving) return;

    setSaving(true);
    setStatusMsg(null);

    const computedCredit =
      paymentMode === 'credit'
        ? pricing.netPayableToday
        : paymentMode === 'split'
          ? Math.max(0, pricing.netPayableToday - effectivePaidNow)
          : 0;

    const invoiceStatus: PrintableInvoiceData['status'] =
      pricing.balanceDueAfter <= 0
        ? 'paid'
        : effectivePaidNow > 0
          ? 'partial'
          : 'unpaid';

    const invoiceNo = `${branchCode || 'DK'}-${Date.now().toString().slice(-6)}`;

    // Map cart items to branch-scoped stock deductions if linked to inventory_items
    const stockDeductions = cart
      .map((item) => {
        const inventoryId = item.inventory_id ?? null;
        const qty = Number(item.qty ?? 0);
        if (!inventoryId || qty <= 0) return null;
        return { inventory_id: inventoryId, qty };
      })
      .filter((x): x is { inventory_id: string; qty: number } => x !== null);

    const { data: rpcData, error: invErr } = await supabase.rpc(
      'checkout_invoice_atomic',
      {
        p_branch_id: branchId,
        p_invoice_no: invoiceNo,
        p_customer_id: selectedCustomerId || null,
        p_same_day_total: cartTotal,
        p_gross_total: pricing.grossTotal,
        p_same_day_discount: pricing.sameDayDiscount,
        p_previous_due: prevDue,
        p_paid_amount: effectivePaidNow,
        p_balance_due: pricing.balanceDueAfter,
        p_credit_amount: computedCredit,
        p_is_same_day_settled: sameDaySettled && paymentMode === 'cash',
        p_status: invoiceStatus,
        p_payment_mode: paymentMode,
        p_subtotal: pricing.grossTotal,
        p_discount_amount: pricing.sameDayDiscount,
        p_total_amount: pricing.netPayableToday,
        p_items_json: {
          lines: cart,
          credit_amount: computedCredit,
          whatsapp_sent_at: sendWhatsapp ? new Date().toISOString() : null,
        },
        p_stock_deductions: stockDeductions,
      }
    );

    const rpcResult = rpcData as { ok?: boolean; invoice_id?: string } | null;

    if (!invErr && rpcResult?.invoice_id && sendWhatsapp) {
      await supabase
        .from('invoices')
        .update({ whatsapp_sent_at: new Date().toISOString() })
        .eq('id', rpcResult.invoice_id)
        .eq('branch_id', branchId);
    }

    const receipt = buildReceiptText(invoiceNo);
    setLastBillText(receipt);

    const activeBranchName =
      typeof branchName === 'string' && branchName.trim()
        ? branchName
        : `DK Print (${branchCode || 'DK'})`;

    const normalizedPaymentMode: PrintableInvoiceData['paymentMode'] =
      paymentMode === 'credit' || paymentMode === 'split' ? paymentMode : 'cash';

    // Prepare A4/A5 PrintableInvoiceModal payload
    setPrintableInvoice({
      invoiceNo,
      branchName: activeBranchName,
      branchCode: branchCode || 'DK',
      customerName: selectedCustomer?.name ?? 'Walk-in Customer',
      customerPhone: selectedCustomer?.phone ?? null,
      paymentMode: normalizedPaymentMode,
      status: invoiceStatus,
      grossTotal: pricing.grossTotal,
      sameDayDiscount: pricing.sameDayDiscount,
      netPayableToday: pricing.netPayableToday,
      paidNow: effectivePaidNow,
      creditAmount: computedCredit,
      previousDue: prevDue,
      balanceDueAfter: pricing.balanceDueAfter,
      lines: cart.map((item) => ({
        label: item.label || 'Print Item',
        qty: Number(item.qty ?? 1),
        unitPrice: Number(item.unitPrice ?? 0),
      })),
      createdAt: new Date().toLocaleString(),
    });

    setSaving(false);

    if (invErr) {
      setStatusMsg(`Saved locally (DB note: ${invErr.message}). Receipt ready.`);
    } else {
      setStatusMsg(`Bill ${invoiceNo} saved atomically!`);
    }

    if (sendWhatsapp) {
      const rawDigits = (selectedCustomer?.phone || '').replace(/\D/g, '');
      const digits =
        rawDigits.startsWith('94') && rawDigits.length >= 11
          ? rawDigits
          : rawDigits.startsWith('0') && rawDigits.length === 10
            ? `94${rawDigits.slice(1)}`
            : rawDigits.length === 9 && rawDigits.startsWith('7')
              ? `94${rawDigits}`
              : rawDigits;

      const waUrl = digits
        ? `https://wa.me/${digits}?text=${encodeURIComponent(receipt)}`
        : `https://wa.me/?text=${encodeURIComponent(receipt)}`;
      window.open(waUrl, '_blank', 'noopener,noreferrer');
    }
  }

  const isLight = theme === 'light';
  const surface = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900 border-slate-800 text-slate-100';
  const subSurface = isLight
    ? 'bg-slate-50 border-slate-200 text-slate-800'
    : 'bg-slate-950 border-slate-800 text-slate-200';
  const inputSurface = isLight
    ? 'bg-white border-slate-300 text-slate-900'
    : 'bg-slate-950 border-slate-700 text-white';
  const muted = isLight ? 'text-slate-600' : 'text-slate-400';

  const STEP_TABS: { num: number; title: string; sub: string; icon: typeof FileText }[] = [
    { num: 1, title: '1. Paper', sub: 'A3–Legal', icon: FileText },
    { num: 2, title: '2. Cover', sub: 'GSM & Size', icon: Layers },
    { num: 3, title: '3. Laminating', sub: 'Single/Double', icon: ShieldCheck },
    { num: 4, title: '4. Binding', sub: 'Manual Rs.', icon: BookOpen },
    { num: 5, title: '5. Finishing', sub: 'Manual Rs.', icon: Scissors },
    { num: 6, title: '6. Transport', sub: 'OFF · Manual', icon: Truck },
  ];

  return (
    <div className="space-y-5">
      {/* Top Touch Bar: Customer + Theme + Add Category */}
      <div className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${surface}`}>
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-500">
            <Users className="h-4 w-4" />
            <span>Customer</span>
          </div>
          <select
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            className={`rounded-xl border px-3 py-2.5 text-sm min-w-[220px] ${inputSurface}`}
          >
            <option value="">Walk-in Customer</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.phone ? `(${c.phone})` : ''}{' '}
                {c.credit_balance ? `· Due Rs.${c.credit_balance}` : ''}
              </option>
            ))}
          </select>
          {selectedCustomer && (
            <span className="rounded-lg bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 text-xs text-amber-500 font-medium">
              Prev Due: Rs. {prevDue.toLocaleString()}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition ${subSurface}`}
          >
            {isLight ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            <span>{isLight ? 'Dark' : 'Light'}</span>
          </button>

          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold px-4 py-2.5 text-sm transition"
          >
            <Plus className="h-4 w-4" />
            <span>Add Category</span>
          </button>
        </div>
      </div>

      {/* Quick Bar: Barcode / Name Search + Book Set Templates */}
      <div className={`rounded-2xl border p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center ${surface}`}>
        <div className="lg:col-span-6 relative">
          <div className="relative flex items-center">
            <Search className={`h-4 w-4 absolute left-3.5 ${muted}`} />
            <input
              ref={scanInputRef}
              type="text"
              value={scanQuery}
              onChange={(e) => setScanQuery(e.target.value)}
              onKeyDown={handleScanKeyDown}
              placeholder="Barcode scan (Enter) හෝ Item name / SKU search..."
              className={`w-full rounded-xl border pl-10 pr-3 py-2.5 text-sm ${inputSurface}`}
            />
          </div>
          {filteredScanItems.length > 0 && (
            <div className={`absolute z-30 mt-1.5 w-full rounded-xl border shadow-xl overflow-hidden ${surface}`}>
              {filteredScanItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    addInventoryItemToCart(item);
                    setScanQuery('');
                  }}
                  className={`w-full px-3.5 py-2.5 text-left text-xs flex items-center justify-between border-b last:border-b-0 border-slate-500/15 hover:bg-emerald-500/10`}
                >
                  <div>
                    <div className="font-semibold text-sm">{item.name}</div>
                    <div className={muted}>
                      {item.barcode ? `#${item.barcode} · ` : `${item.sku} · `}
                      Stock: {item.stock_qty} {item.unit}
                    </div>
                  </div>
                  <span className="font-bold text-emerald-500">
                    Rs. {Number(item.unit_cost).toLocaleString()}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 flex flex-wrap items-center justify-end gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400">
            <Package className="h-4 w-4" />
            <span>Book Set:</span>
          </div>
          {bookSets.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => applyBookSet(s.id)}
              className={`rounded-xl px-3 py-2 text-xs font-bold border transition ${
                activeSetId === s.id
                  ? 'bg-sky-500 text-slate-950 border-sky-400'
                  : subSurface
              }`}
            >
              {s.name}
            </button>
          ))}
          <label className={`inline-flex items-center gap-1.5 text-xs ${muted}`}>
            <span>Books:</span>
            <input
              type="number"
              min={1}
              value={bookQtyInput}
              onChange={(e) => handleBookQtyInputChange(e.target.value)}
              onBlur={handleBookQtyBlur}
              className={`w-20 rounded-xl border px-2 py-2 text-sm font-bold text-center ${inputSurface}`}
            />
          </label>
        </div>
      </div>

      {statusMsg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-4 py-2.5 text-sm text-emerald-400">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {statusMsg}
          </span>
          <button type="button" onClick={() => setStatusMsg(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: 6-Step Big-Button Builder */}
        <div className="xl:col-span-7 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {STEP_TABS.map((t) => {
              const Icon = t.icon;
              const active = step === t.num;
              return (
                <button
                  key={t.num}
                  type="button"
                  onClick={() => setStep(t.num)}
                  className={`flex items-center gap-3 rounded-2xl p-3.5 text-left border transition ${
                    active
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-lg shadow-emerald-500/20'
                      : `${surface} hover:border-emerald-500/50`
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{t.title}</div>
                    <div className={`text-[11px] truncate ${active ? 'text-slate-900' : muted}`}>
                      {t.sub}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className={`rounded-2xl border p-5 space-y-5 ${surface}`}>
            {/* STEP 1: PAPER */}
            {step === 1 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">1. Paper Select</h2>
                  <span className="text-xs text-emerald-500 font-semibold">
                    Rs. {activePaperOption.unit_price} / sheet
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  {PAPER_SIZES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setPaperSize(s)}
                      className={`py-4 rounded-xl text-base font-extrabold border transition ${
                        paperSize === s
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : `${subSurface} hover:border-emerald-500/50`
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  {Array.from(new Set(paperOptions.map((o) => o.sub_label))).map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setPaperSub(sub)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                        paperSub === sub
                          ? 'bg-sky-500/20 text-sky-400 border-sky-500'
                          : subSurface
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>

                <div className={`flex items-center justify-between rounded-xl border p-3 ${subSurface}`}>
                  <span className={`text-sm font-semibold ${muted}`}>Quantity</span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setPaperQty((q) => Math.max(0, q - 1))}
                      className={`h-12 w-12 rounded-xl border flex items-center justify-center ${surface}`}
                    >
                      <Minus className="h-5 w-5" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      value={paperQty}
                      onChange={(e) => setPaperQty(Math.max(0, Number(e.target.value)))}
                      className={`w-24 text-center rounded-xl border py-2.5 text-lg font-bold ${inputSurface}`}
                    />
                    <button
                      type="button"
                      onClick={() => setPaperQty((q) => q + 1)}
                      className="h-12 w-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center"
                    >
                      <Plus className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: COVER */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">2. Cover Select</h2>
                  <button
                    type="button"
                    onClick={() => setCoverEnabled((v) => !v)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold ${
                      coverEnabled ? 'bg-emerald-500 text-slate-950' : subSurface
                    }`}
                  >
                    {coverEnabled ? 'ENABLED' : 'OFF (Tap to ON)'}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  {COVER_SIZES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setCoverEnabled(true);
                        setCoverSize(s);
                      }}
                      className={`py-4 rounded-xl text-base font-extrabold border ${
                        coverSize === s
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : subSurface
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {Array.from(
                    new Set([...COVER_GSMS, ...coverOptions.map((o) => o.sub_label)])
                  ).map((gsm) => (
                    <button
                      key={gsm}
                      type="button"
                      onClick={() => {
                        setCoverEnabled(true);
                        setCoverGsm(gsm);
                      }}
                      className={`py-3.5 rounded-xl text-sm font-bold border ${
                        coverGsm === gsm
                          ? 'bg-sky-500/20 text-sky-400 border-sky-500'
                          : subSurface
                      }`}
                    >
                      {gsm}
                    </button>
                  ))}
                </div>

                <div className={`flex items-center justify-between rounded-xl border p-3 ${subSurface}`}>
                  <span className={`text-sm font-semibold ${muted}`}>
                    Cover Qty (Rs. {activeCoverOption.unit_price})
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setCoverQty((q) => Math.max(0, q - 1))}
                      className={`h-12 w-12 rounded-xl border flex items-center justify-center ${surface}`}
                    >
                      <Minus className="h-5 w-5" />
                    </button>
                    <span className="w-12 text-center text-lg font-bold">{coverQty}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setCoverEnabled(true);
                        setCoverQty((q) => q + 1);
                      }}
                      className="h-12 w-12 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center"
                    >
                      <Plus className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: LAMINATING */}
            {step === 3 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">3. Laminating</h2>
                  <button
                    type="button"
                    onClick={() => setLamEnabled((v) => !v)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold ${
                      lamEnabled ? 'bg-emerald-500 text-slate-950' : subSurface
                    }`}
                  >
                    {lamEnabled ? 'ENABLED' : 'OFF (Tap to ON)'}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  {LAM_SIZES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setLamEnabled(true);
                        setLamSize(s);
                      }}
                      className={`py-4 rounded-xl text-base font-extrabold border ${
                        lamSize === s
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : subSurface
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {Array.from(
                    new Set([...LAM_TYPES, ...lamOptions.map((o) => o.sub_label)])
                  ).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setLamEnabled(true);
                        setLamType(t);
                      }}
                      className={`py-3.5 rounded-xl text-sm font-bold border ${
                        lamType === t
                          ? 'bg-sky-500/20 text-sky-400 border-sky-500'
                          : subSurface
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>

                <div className={`flex items-center justify-between rounded-xl border p-3 ${subSurface}`}>
                  <span className={`text-sm font-semibold ${muted}`}>
                    Laminating Qty (Rs. {activeLamOption.unit_price})
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setLamQty((q) => Math.max(0, q - 1))}
                      className={`h-12 w-12 rounded-xl border flex items-center justify-center ${surface}`}
                    >
                      <Minus className="h-5 w-5" />
                    </button>
                    <span className="w-12 text-center text-lg font-bold">{lamQty}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setLamEnabled(true);
                        setLamQty((q) => q + 1);
                      }}
                      className="h-12 w-12 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center"
                    >
                      <Plus className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: BINDING (Manual Rs.) */}
            {step === 4 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">4. Binding (Manual Price)</h2>
                  <button
                    type="button"
                    onClick={() => setBindingEnabled((v) => !v)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold ${
                      bindingEnabled ? 'bg-emerald-500 text-slate-950' : subSurface
                    }`}
                  >
                    {bindingEnabled ? 'ENABLED' : 'OFF (Tap to ON)'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={`text-xs ${muted}`}>Binding Note / Type</label>
                    <input
                      type="text"
                      value={bindingNote}
                      onChange={(e) => {
                        setBindingEnabled(true);
                        setBindingNote(e.target.value);
                      }}
                      placeholder="Spiral / Stapled / Hard"
                      className={`mt-1 w-full rounded-xl border px-3.5 py-3 text-sm ${inputSurface}`}
                    />
                  </div>
                  <div>
                    <label className={`text-xs ${muted}`}>Manual Price (Rs.)</label>
                    <input
                      type="number"
                      min={0}
                      value={bindingPrice}
                      onChange={(e) => {
                        setBindingEnabled(true);
                        setBindingPrice(Math.max(0, Number(e.target.value)));
                      }}
                      className={`mt-1 w-full rounded-xl border px-3.5 py-3 text-lg font-bold text-emerald-500 ${inputSurface}`}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 5: FINISHING (Manual Rs.) */}
            {step === 5 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">5. Finishing (Manual Price)</h2>
                  <button
                    type="button"
                    onClick={() => setFinishingEnabled((v) => !v)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold ${
                      finishingEnabled ? 'bg-emerald-500 text-slate-950' : subSurface
                    }`}
                  >
                    {finishingEnabled ? 'ENABLED' : 'OFF (Tap to ON)'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={`text-xs ${muted}`}>Finishing Note</label>
                    <input
                      type="text"
                      value={finishingNote}
                      onChange={(e) => {
                        setFinishingEnabled(true);
                        setFinishingNote(e.target.value);
                      }}
                      placeholder="Trim / Fold / Crease"
                      className={`mt-1 w-full rounded-xl border px-3.5 py-3 text-sm ${inputSurface}`}
                    />
                  </div>
                  <div>
                    <label className={`text-xs ${muted}`}>Manual Price (Rs.)</label>
                    <input
                      type="number"
                      min={0}
                      value={finishingPrice}
                      onChange={(e) => {
                        setFinishingEnabled(true);
                        setFinishingPrice(Math.max(0, Number(e.target.value)));
                      }}
                      className={`mt-1 w-full rounded-xl border px-3.5 py-3 text-lg font-bold text-emerald-500 ${inputSurface}`}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 6: TRANSPORT (OFF by default, Manual Rs.) */}
            {step === 6 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold">6. Transport (Manual Price)</h2>
                    <p className={`text-xs ${muted}`}>
                      Default OFF (Rs. 0) — counter එකේදීම change කරන්න
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !transportEnabled;
                      setTransportEnabled(next);
                      if (!next) setTransportPrice(0);
                    }}
                    className={`px-4 py-2 rounded-xl text-xs font-bold ${
                      transportEnabled ? 'bg-amber-400 text-slate-950' : subSurface
                    }`}
                  >
                    {transportEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={`text-xs ${muted}`}>Route / Vehicle Note</label>
                    <input
                      type="text"
                      value={transportNote}
                      onChange={(e) => {
                        setTransportEnabled(true);
                        setTransportNote(e.target.value);
                      }}
                      placeholder="Town / Bike / Van"
                      className={`mt-1 w-full rounded-xl border px-3.5 py-3 text-sm ${inputSurface}`}
                    />
                  </div>
                  <div>
                    <label className={`text-xs ${muted}`}>Transport Fee (Rs.)</label>
                    <input
                      type="number"
                      min={0}
                      value={transportPrice}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value));
                        setTransportEnabled(val > 0);
                        setTransportPrice(val);
                      }}
                      className={`mt-1 w-full rounded-xl border px-3.5 py-3 text-lg font-bold text-amber-500 ${inputSurface}`}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-500/20">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.max(1, s - 1))}
                  className={`rounded-xl border px-4 py-3 text-sm font-semibold ${subSurface}`}
                >
                  Prev
                </button>
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(6, s + 1))}
                  className={`rounded-xl border px-4 py-3 text-sm font-semibold ${subSurface}`}
                >
                  Next Step
                </button>
              </div>

              <button
                type="button"
                onClick={handleAddBuilderToBill}
                className="inline-flex items-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold px-6 py-3.5 text-base shadow-lg shadow-emerald-500/20"
              >
                <Plus className="h-5 w-5" />
                <span>Add Selection to Bill</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Sticky Bill Summary + Credit / Split + WhatsApp */}
        <div className="xl:col-span-5 xl:sticky xl:top-4 space-y-4">
          <div className={`rounded-2xl border p-5 flex flex-col max-h-[calc(100vh-2rem)] space-y-4 ${surface}`}>
            <div className="flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-base font-bold">Current Bill</h2>
                <p className={`text-xs ${muted}`}>{branchCode || 'DK'} Counter</p>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs text-rose-500 hover:underline"
                >
                  Clear All
                </button>
              )}
            </div>

            {/* Scrollable Cart Items Area */}
            <div className="space-y-2 flex-1 min-h-0 max-h-[38vh] overflow-y-auto pr-1">
              {cart.length === 0 ? (
                <div className={`rounded-xl border border-dashed p-6 text-center text-xs ${muted}`}>
                  Left side එකෙන් items select කරලා (හෝ Barcode/Book Set) Bill එකට add කරන්න.
                </div>
              ) : (
                cart.map((line) => (
                  <div
                    key={line.id}
                    className={`rounded-xl border p-3 space-y-2 ${subSurface}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{line.label}</div>
                        <div className={`text-xs ${muted}`}>
                          Line Total:{' '}
                          <span className="text-emerald-500 font-semibold">
                            Rs. {(line.qty * line.unitPrice).toLocaleString()}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeLine(line.id)}
                        className="h-8 w-8 rounded-lg bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateQty(line.id, -1)}
                          className={`h-8 w-8 rounded-lg border flex items-center justify-center ${surface}`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          step="any"
                          min={0}
                          value={line.qty}
                          onChange={(e) => setExactQty(line.id, Number(e.target.value))}
                          className={`w-16 text-center rounded-lg border py-1 text-xs font-bold ${inputSurface}`}
                        />
                        <button
                          type="button"
                          onClick={() => updateQty(line.id, 1)}
                          className={`h-8 w-8 rounded-lg border flex items-center justify-center ${surface}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <label className={`inline-flex items-center gap-1 text-[11px] ${muted}`}>
                        <span>Rs.</span>
                        <input
                          type="number"
                          step="any"
                          min={0}
                          value={line.unitPrice}
                          onChange={(e) =>
                            setExactUnitPrice(line.id, Number(e.target.value))
                          }
                          className={`w-20 text-right rounded-lg border px-1.5 py-1 text-xs font-bold ${inputSurface}`}
                        />
                      </label>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Pinned Payment / Totals / Checkout */}
            <div className="shrink-0 space-y-3 pt-2 border-t border-slate-500/20">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'cash' as const, label: 'Cash', icon: Wallet },
                  { id: 'credit' as const, label: 'Credit', icon: CreditCard },
                  { id: 'split' as const, label: 'Split', icon: Split },
                ].map((m) => {
                  const Icon = m.icon;
                  const active = paymentMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMode(m.id)}
                      className={`py-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border ${
                        active
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : subSurface
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>

              {paymentMode === 'split' && (
                <div className={`grid grid-cols-2 gap-2.5 rounded-xl border p-3 text-xs ${subSurface}`}>
                  <div>
                    <label className={muted}>Cash Paid (Rs.)</label>
                    <input
                      type="number"
                      min={0}
                      value={cashPaid}
                      onChange={(e) => {
                        const v = Math.max(0, Number(e.target.value));
                        setCashPaid(v);
                        setCreditAmount(Math.max(0, pricing.netPayableToday - v));
                      }}
                      className={`mt-1 w-full rounded-lg border px-2.5 py-2 text-sm font-bold ${inputSurface}`}
                    />
                  </div>
                  <div>
                    <label className={muted}>Credit Balance (Rs.)</label>
                    <input
                      type="number"
                      min={0}
                      value={Math.max(0, pricing.netPayableToday - effectivePaidNow)}
                      readOnly
                      className={`mt-1 w-full rounded-lg border px-2.5 py-2 text-sm font-bold text-amber-500 ${inputSurface}`}
                    />
                  </div>
                </div>
              )}

              {paymentMode === 'cash' && (
                <label className={`inline-flex items-center gap-2 text-xs cursor-pointer ${muted}`}>
                  <input
                    type="checkbox"
                    checked={sameDaySettled}
                    onChange={(e) => setSameDaySettled(e.target.checked)}
                  />
                  <span>Same-Day Settled (apply 10% discount)</span>
                </label>
              )}

              <div className={`rounded-xl border p-3.5 space-y-1.5 text-sm ${subSurface}`}>
                <div className={`flex justify-between ${muted}`}>
                  <span>Gross Total</span>
                  <span>Rs. {pricing.grossTotal.toLocaleString()}</span>
                </div>
                {pricing.sameDayDiscount > 0 && (
                  <div className="flex justify-between text-emerald-500">
                    <span>10% Discount</span>
                    <span>-Rs. {pricing.sameDayDiscount.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-extrabold pt-1 border-t border-slate-500/20">
                  <span>Net Payable</span>
                  <span>Rs. {pricing.netPayableToday.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-xs text-amber-500">
                  <span>Total Balance Due</span>
                  <span>Rs. {pricing.balanceDueAfter.toLocaleString()}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleCheckout(false)}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold py-4 text-sm disabled:opacity-50"
                >
                  <Printer className="h-4 w-4" />
                  <span>{saving ? 'Saving...' : 'Save & Print Bill'}</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleCheckout(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold py-4 text-sm disabled:opacity-50"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>WhatsApp Send</span>
                </button>
              </div>

              {lastBillText && (
                <pre className={`rounded-xl border p-3 text-[11px] whitespace-pre-wrap max-h-28 overflow-y-auto ${subSurface}`}>
                  {lastBillText}
                </pre>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* + Add Category Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCategory}
            className={`w-full max-w-md rounded-2xl border p-6 space-y-4 ${surface}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Add Print Category</h3>
              <button type="button" onClick={() => setAddModalOpen(false)}>
                <X className={`h-5 w-5 ${muted}`} />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label className={`text-xs ${muted}`}>Section</label>
                <select
                  value={addGroup}
                  onChange={(e) => setAddGroup(e.target.value as GroupKey)}
                  className={`mt-1 w-full rounded-xl border px-3 py-2.5 ${inputSurface}`}
                >
                  <option value="paper">1. Paper</option>
                  <option value="cover">2. Cover</option>
                  <option value="laminating">3. Laminating</option>
                </select>
              </div>

              <div>
                <label className={`text-xs ${muted}`}>Size</label>
                <select
                  value={addSize}
                  onChange={(e) => setAddSize(e.target.value)}
                  className={`mt-1 w-full rounded-xl border px-3 py-2.5 ${inputSurface}`}
                >
                  {PAPER_SIZES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={`text-xs ${muted}`}>Category / Sub Label</label>
                <input
                  type="text"
                  required
                  value={addLabel}
                  onChange={(e) => setAddLabel(e.target.value)}
                  placeholder="e.g. 300 GSM / Glossy / Matte"
                  className={`mt-1 w-full rounded-xl border px-3 py-2.5 ${inputSurface}`}
                />
              </div>

              <div>
                <label className={`text-xs ${muted}`}>Unit Price (Rs.)</label>
                <input
                  type="number"
                  min={0}
                  value={addPrice}
                  onChange={(e) => setAddPrice(Math.max(0, Number(e.target.value)))}
                  className={`mt-1 w-full rounded-xl border px-3 py-2.5 ${inputSurface}`}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className={`rounded-xl border px-4 py-2 text-sm ${subSurface}`}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-emerald-500 text-slate-950 font-bold px-5 py-2 text-sm"
              >
                Save Category
              </button>
            </div>
          </form>
        </div>
      )}

      {printableInvoice && (
        <PrintableInvoiceModal
          invoice={printableInvoice}
          onClose={() => setPrintableInvoice(null)}
        />
      )}
    </div>
  );
}