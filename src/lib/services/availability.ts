import Decimal from "decimal.js";
import { StockFreshness } from "@prisma/client";
import { computeStockFreshness } from "@/lib/services/inventory";

export type AvailabilityLabel =
  | "VERIFIED_IN_STOCK"
  | "PARTIALLY_AVAILABLE"
  | "OUT_OF_STOCK"
  | "STOCK_UNVERIFIED"
  | "INVENTORY_STALE";

export interface InventorySnapshot {
  availableQty: string | number;
  reservedQty: string | number;
  incomingQty: string | number;
  reorderThreshold: string | number;
  unit: string;
  source: string;
  freshness: StockFreshness | string;
  lastUpdatedAt: Date;
}

export function sellableQuantity(inventory: InventorySnapshot): Decimal {
  const available = new Decimal(inventory.availableQty.toString());
  const reserved = new Decimal(inventory.reservedQty.toString());
  const net = available.minus(reserved);
  return net.lt(0) ? new Decimal(0) : net;
}

export function evaluateRequestedAvailability(params: {
  inventory: InventorySnapshot | null;
  requestedPacks: number;
  staleAfterHours?: number;
}): {
  label: AvailabilityLabel;
  sellableQty: string;
  shortageQty: string;
  isVerifiedLive: boolean;
} {
  const { inventory, requestedPacks, staleAfterHours = 72 } = params;
  if (!inventory) {
    return {
      label: "STOCK_UNVERIFIED",
      sellableQty: "0",
      shortageQty: String(requestedPacks),
      isVerifiedLive: false,
    };
  }

  const freshness = computeStockFreshness(
    inventory.freshness as StockFreshness,
    inventory.lastUpdatedAt,
    staleAfterHours
  );
  if (freshness === StockFreshness.UNVERIFIED) {
    return {
      label: "STOCK_UNVERIFIED",
      sellableQty: sellableQuantity(inventory).toString(),
      shortageQty: String(requestedPacks),
      isVerifiedLive: false,
    };
  }
  if (freshness === StockFreshness.STALE) {
    return {
      label: "INVENTORY_STALE",
      sellableQty: sellableQuantity(inventory).toString(),
      shortageQty: String(requestedPacks),
      isVerifiedLive: false,
    };
  }

  const sellable = sellableQuantity(inventory);
  const requested = new Decimal(requestedPacks);
  if (sellable.lte(0)) {
    return {
      label: "OUT_OF_STOCK",
      sellableQty: "0",
      shortageQty: requested.toString(),
      isVerifiedLive: true,
    };
  }
  if (sellable.lt(requested)) {
    return {
      label: "PARTIALLY_AVAILABLE",
      sellableQty: sellable.toString(),
      shortageQty: requested.minus(sellable).toString(),
      isVerifiedLive: true,
    };
  }
  return {
    label: "VERIFIED_IN_STOCK",
    sellableQty: sellable.toString(),
    shortageQty: "0",
    isVerifiedLive: true,
  };
}
