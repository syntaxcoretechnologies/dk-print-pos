export function normalizeSriLankaPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('94')) return digits;
  if (digits.startsWith('0')) return `94${digits.slice(1)}`;
  return `94${digits}`;
}

export function buildSinhalaInvoiceMessage(params: {
  branchCode: string;
  customerName: string;
  invoiceNo: string;
  grossTotal: number;
  sameDayDiscount: number;
  paidAmount: number;
  balanceDue: number;
  isSameDaySettled: boolean;
}) {
  const lines = [
    `DK Print (${params.branchCode}) - Invoice #${params.invoiceNo}`,
    `ආයුබෝවන් ${params.customerName},`,
    `මුළු බිල: රු. ${params.grossTotal.toLocaleString()}`,
    params.isSameDaySettled
      ? `එදිනම ගෙවීමේ වට්ටම (10%): -රු. ${params.sameDayDiscount.toLocaleString()}`
      : `වට්ටම්: රු. 0`,
    `ගෙවූ මුදල: රු. ${params.paidAmount.toLocaleString()}`,
    `ඉතිරි හිඟය: රු. ${params.balanceDue.toLocaleString()}`,
    `ස්තූතියි!`,
  ];
  return lines.join('\n');
}

export function getWhatsAppUrl(phone: string, message: string): string {
  const cleanPhone = normalizeSriLankaPhone(phone);
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}