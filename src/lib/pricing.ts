export const SAME_DAY_MARKUP_RATE = 0.1;

export interface InvoicePricingInput {
  sameDayTotal: number;
  previousDue: number;
  paidNow: number;
  isSameDaySettled: boolean;
}

export function calculateInvoicePricing(input: InvoicePricingInput) {
  const sameDayTotal = Math.max(0, Number(input.sameDayTotal) || 0);
  const previousDue = Math.max(0, Number(input.previousDue) || 0);
  const paidNow = Math.max(0, Number(input.paidNow) || 0);

  const grossTotal = Math.round(sameDayTotal * (1 + SAME_DAY_MARKUP_RATE));
  const sameDayDiscount = Math.max(0, grossTotal - sameDayTotal);

  const baseForToday = input.isSameDaySettled ? sameDayTotal : grossTotal;
  const netPayableToday = baseForToday + previousDue;
  const balanceDueAfter = Math.max(0, netPayableToday - paidNow);

  const status: 'paid' | 'partial' | 'unpaid' =
    balanceDueAfter === 0 ? 'paid' : paidNow > 0 ? 'partial' : 'unpaid';

  return {
    sameDayTotal,
    grossTotal,
    sameDayDiscount,
    previousDue,
    netPayableToday,
    balanceDueAfter,
    status,
  };
}