import Decimal from "decimal.js";

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

export type MoneyLike = string | number | Decimal;

export function toMoney(value: MoneyLike | null | undefined): Decimal {
  if (value === null || value === undefined || value === "") {
    return new Decimal(0);
  }
  return new Decimal(value.toString());
}

export function roundMoney(value: MoneyLike): Decimal {
  return toMoney(value).toDecimalPlaces(2);
}

export function moneyMul(unitPrice: MoneyLike, quantity: MoneyLike): Decimal {
  return roundMoney(toMoney(unitPrice).mul(toMoney(quantity)));
}

export function moneyAdd(...values: MoneyLike[]): Decimal {
  return roundMoney(values.reduce<Decimal>((acc, v) => acc.plus(toMoney(v)), new Decimal(0)));
}

export function assertNonNegativeMoney(value: MoneyLike, label = "amount"): Decimal {
  const money = roundMoney(value);
  if (money.isNegative()) {
    throw new Error(`${label} cannot be negative.`);
  }
  return money;
}

export function moneyEquals(a: MoneyLike, b: MoneyLike): boolean {
  return roundMoney(a).eq(roundMoney(b));
}

export type PriceKind =
  | "PUBLISHED_CATALOGUE"
  | "SUPPLIER_QUOTATION"
  | "ESTIMATED_TOTAL"
  | "FINAL_CONFIRMED";

export function priceDisclaimer(kind: PriceKind): string {
  switch (kind) {
    case "FINAL_CONFIRMED":
      return "Final confirmed price agreed by the supplier.";
    case "SUPPLIER_QUOTATION":
      return "Supplier quotation — not a final confirmed price until the supplier confirms the order.";
    case "ESTIMATED_TOTAL":
      return "Estimated total from published catalogue prices. This is not a final confirmed price.";
    default:
      return "Published catalogue price. This is not a final confirmed price.";
  }
}
