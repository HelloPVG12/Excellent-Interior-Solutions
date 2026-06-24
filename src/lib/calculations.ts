import type { Charges, QuoteItem } from "../types";

export const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
});

export function formatInr(value: number) {
  return inr.format(Number.isFinite(value) ? value : 0);
}

export function recalcItem(item: QuoteItem): QuoteItem {
  const length = Number(item.length) || 0;
  const height = Number(item.height) || 0;
  const quantity = Number(item.quantity) || 0;
  const rate = Number(item.rate) || 0;
  const sqft = round(length * height * quantity);
  return { ...item, length, height, quantity, rate, sqft, amount: round(sqft * rate) };
}

export function calculateTotals(items: QuoteItem[], charges: Charges) {
  const total_sqft = round(items.reduce((sum, item) => sum + item.sqft, 0));
  const subtotal = round(items.reduce((sum, item) => sum + item.amount, 0));
  const extras = charges.packing + charges.transport + charges.installation + charges.additional;
  const taxable = Math.max(subtotal + extras - charges.discount, 0);
  const gst_amount = round((taxable * charges.gst) / 100);
  const grand_total = round(taxable + gst_amount);
  return { total_sqft, subtotal, gst_amount, grand_total };
}

function round(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function underHundred(n: number) {
  if (n < 20) return ones[n];
  return `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ""}`;
}

function underThousand(n: number) {
  const hundred = Math.floor(n / 100);
  const rest = n % 100;
  return `${hundred ? `${ones[hundred]} Hundred` : ""}${hundred && rest ? " " : ""}${rest ? underHundred(rest) : ""}`.trim();
}

export function amountInWords(amount: number) {
  const n = Math.round(amount);
  if (n === 0) return "Rupees Zero Only";
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  const parts = [
    crore ? `${underThousand(crore)} Crore` : "",
    lakh ? `${underThousand(lakh)} Lakh` : "",
    thousand ? `${underThousand(thousand)} Thousand` : "",
    rest ? underThousand(rest) : ""
  ].filter(Boolean);
  return `Rupees ${parts.join(" ")} Only`;
}
