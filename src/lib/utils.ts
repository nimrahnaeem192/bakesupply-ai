import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import Decimal from "decimal.js";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export function formatCurrency(
  amount: string | number | Decimal | null | undefined,
  currency = "USD"
): string {
  if (amount === null || amount === undefined || amount === "") {
    return "Price unavailable";
  }
  const num = new Decimal(amount.toString()).toNumber();
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDecimal(
  value: string | number | Decimal | null | undefined,
  decimals = 2
): string {
  if (value === null || value === undefined || value === "") return "0";
  const dec = new Decimal(value.toString());
  return dec.toDecimalPlaces(decimals).toString();
}
