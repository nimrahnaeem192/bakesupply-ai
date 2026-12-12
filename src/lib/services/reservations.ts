import Decimal from "decimal.js";
import { InventorySourceType, MovementType, ReservationStatus, StockFreshness } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { SecurityError } from "@/lib/security/tenant";
import { computeStockFreshness } from "@/lib/services/inventory";

export const DEFAULT_RESERVATION_TTL_MINUTES = 30;

export function reservationTtlMinutes(): number {
  const raw = Number(process.env.RESERVATION_TTL_MINUTES ?? DEFAULT_RESERVATION_TTL_MINUTES);
  if (!Number.isFinite(raw) || raw < 5) return DEFAULT_RESERVATION_TTL_MINUTES;
  return Math.min(raw, 24 * 60);
}

export function computeReservationOutcome(params: {
  availableQty: Decimal.Value;
  reservedQty: Decimal.Value;
  requestedQty: Decimal.Value;
}): { ok: boolean; sellable: Decimal; nextReserved: Decimal; reason?: string } {
  const available = new Decimal(params.availableQty.toString());
  const reserved = new Decimal(params.reservedQty.toString());
  const requested = new Decimal(params.requestedQty.toString());
  if (requested.lte(0)) {
    return { ok: false, sellable: new Decimal(0), nextReserved: reserved, reason: "Quantity must be positive." };
  }
  const sellable = Decimal.max(available.minus(reserved), 0);
  if (requested.gt(sellable)) {
    return {
      ok: false,
      sellable,
      nextReserved: reserved,
      reason: `Insufficient verified stock. Sellable ${sellable.toString()}, requested ${requested.toString()}.`,
    };
  }
  return { ok: true, sellable, nextReserved: reserved.plus(requested) };
}

async function lockInventoryRow(tx: PrismaTx, inventoryId: string, supplierId: string) {
  const rows = await tx.$queryRaw<
    Array<{
      id: string;
      supplierId: string;
      availableQty: Decimal;
      reservedQty: Decimal;
      freshness: StockFreshness;
      lastUpdatedAt: Date;
      variantId: string;
    }>
  >`SELECT id, "supplierId", "availableQty", "reservedQty", freshness, "lastUpdatedAt", "variantId"
    FROM "Inventory"
    WHERE id = ${inventoryId} AND "supplierId" = ${supplierId}
    FOR UPDATE`;
  return rows[0] ?? null;
}

type PrismaTx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

export async function releaseExpiredReservations(now = new Date()): Promise<number> {
  const expired = await prisma.stockReservation.findMany({
    where: { status: ReservationStatus.ACTIVE, expiresAt: { lte: now } },
    select: { id: true, supplierId: true },
  });
  let released = 0;
  for (const row of expired) {
    await releaseReservation({
      supplierId: row.supplierId,
      reservationId: row.id,
      reason: "Reservation expired",
      nextStatus: ReservationStatus.EXPIRED,
    });
    released += 1;
  }
  return released;
}

export async function releaseReservation(params: {
  supplierId: string;
  reservationId: string;
  reason: string;
  actorUserId?: string;
  nextStatus?: ReservationStatus;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const reservation = await tx.stockReservation.findFirst({
      where: { id: params.reservationId, supplierId: params.supplierId },
    });
    if (!reservation || reservation.status !== ReservationStatus.ACTIVE) {
      return;
    }
    const locked = await lockInventoryRow(tx, reservation.inventoryId, params.supplierId);
    if (!locked) {
      throw new SecurityError("Inventory row missing for reservation release.", 404, "NOT_FOUND");
    }
    const prevReserved = new Decimal(locked.reservedQty.toString());
    const qty = new Decimal(reservation.quantity.toString());
    const nextReserved = Decimal.max(prevReserved.minus(qty), 0);
    const available = new Decimal(locked.availableQty.toString());

    await tx.inventory.update({
      where: { id: locked.id },
      data: { reservedQty: nextReserved.toNumber(), lastUpdatedAt: new Date() },
    });
    await tx.stockReservation.update({
      where: { id: reservation.id },
      data: {
        status: params.nextStatus ?? ReservationStatus.RELEASED,
        releasedAt: new Date(),
      },
    });
    await tx.inventoryMovement.create({
      data: {
        supplierId: params.supplierId,
        inventoryId: locked.id,
        variantId: locked.variantId,
        type: MovementType.RELEASE,
        source: InventorySourceType.MANUAL,
        quantityDelta: qty.neg().toNumber(),
        previousAvailable: available.toNumber(),
        newAvailable: available.toNumber(),
        referenceType: "StockReservation",
        referenceId: reservation.id,
        actorUserId: params.actorUserId,
        reason: params.reason,
      },
    });
  });
}

export async function releaseReservationsForOrder(params: {
  supplierId: string;
  orderId: string;
  reason: string;
  actorUserId?: string;
}): Promise<void> {
  const rows = await prisma.stockReservation.findMany({
    where: {
      supplierId: params.supplierId,
      orderId: params.orderId,
      status: ReservationStatus.ACTIVE,
    },
  });
  for (const row of rows) {
    await releaseReservation({
      supplierId: params.supplierId,
      reservationId: row.id,
      reason: params.reason,
      actorUserId: params.actorUserId,
      nextStatus: ReservationStatus.CANCELLED,
    });
  }
}

export async function reserveVerifiedStock(params: {
  supplierId: string;
  customerId: string;
  variantId: string;
  quantityPacks: number;
  enquiryId?: string;
  orderId?: string;
  actorUserId?: string;
  staleAfterHours?: number;
}): Promise<{ reservationId: string; quantity: string; expiresAt: Date }> {
  await releaseExpiredReservations();

  if (params.quantityPacks <= 0) {
    throw new SecurityError("Reservation quantity must be positive.", 400, "INVALID_QTY");
  }

  return prisma.$transaction(async (tx) => {
    if (params.enquiryId) {
      const duplicate = await tx.stockReservation.findFirst({
        where: {
          supplierId: params.supplierId,
          enquiryId: params.enquiryId,
          variantId: params.variantId,
          status: ReservationStatus.ACTIVE,
        },
      });
      if (duplicate) {
        throw new SecurityError("Duplicate reservation for this enquiry line.", 409, "DUPLICATE_RESERVATION");
      }
    }
    if (params.orderId) {
      const duplicate = await tx.stockReservation.findFirst({
        where: {
          supplierId: params.supplierId,
          orderId: params.orderId,
          variantId: params.variantId,
          status: ReservationStatus.ACTIVE,
        },
      });
      if (duplicate) {
        throw new SecurityError("Duplicate reservation for this order line.", 409, "DUPLICATE_RESERVATION");
      }
    }

    const inventory = await tx.inventory.findUnique({
      where: { supplierId_variantId: { supplierId: params.supplierId, variantId: params.variantId } },
    });
    if (!inventory) {
      throw new SecurityError("Verified inventory record not found for this SKU.", 409, "STOCK_UNVERIFIED");
    }

    const locked = await lockInventoryRow(tx, inventory.id, params.supplierId);
    if (!locked) {
      throw new SecurityError("Could not lock inventory row.", 409, "LOCK_FAILED");
    }

    const freshness = computeStockFreshness(
      locked.freshness,
      locked.lastUpdatedAt,
      params.staleAfterHours ?? 72
    );
    if (freshness !== StockFreshness.VERIFIED) {
      throw new SecurityError(
        "Stock is not verified live inventory and cannot be reserved.",
        409,
        "STOCK_NOT_RESERVABLE"
      );
    }

    const outcome = computeReservationOutcome({
      availableQty: locked.availableQty,
      reservedQty: locked.reservedQty,
      requestedQty: params.quantityPacks,
    });
    if (!outcome.ok) {
      throw new SecurityError(outcome.reason ?? "Insufficient stock.", 409, "INSUFFICIENT_STOCK");
    }

    await tx.inventory.update({
      where: { id: locked.id },
      data: { reservedQty: outcome.nextReserved.toNumber(), lastUpdatedAt: new Date() },
    });

    const expiresAt = new Date(Date.now() + reservationTtlMinutes() * 60 * 1000);
    const reservation = await tx.stockReservation.create({
      data: {
        supplierId: params.supplierId,
        inventoryId: locked.id,
        variantId: params.variantId,
        customerId: params.customerId,
        enquiryId: params.enquiryId,
        orderId: params.orderId,
        quantity: params.quantityPacks,
        status: ReservationStatus.ACTIVE,
        expiresAt,
      },
    });

    const available = new Decimal(locked.availableQty.toString());
    await tx.inventoryMovement.create({
      data: {
        supplierId: params.supplierId,
        inventoryId: locked.id,
        variantId: locked.variantId,
        type: MovementType.RESERVATION,
        source: InventorySourceType.MANUAL,
        quantityDelta: params.quantityPacks,
        previousAvailable: available.toNumber(),
        newAvailable: available.toNumber(),
        referenceType: "StockReservation",
        referenceId: reservation.id,
        actorUserId: params.actorUserId,
        reason: "Customer order stock reservation",
      },
    });

    return {
      reservationId: reservation.id,
      quantity: new Decimal(params.quantityPacks).toString(),
      expiresAt,
    };
  });
}

export async function convertReservationsToFulfilment(params: {
  supplierId: string;
  orderId: string;
  actorUserId?: string;
}): Promise<void> {
  const rows = await prisma.stockReservation.findMany({
    where: {
      supplierId: params.supplierId,
      orderId: params.orderId,
      status: ReservationStatus.ACTIVE,
    },
  });

  for (const reservation of rows) {
    await prisma.$transaction(async (tx) => {
      const locked = await lockInventoryRow(tx, reservation.inventoryId, params.supplierId);
      if (!locked) return;
      const qty = new Decimal(reservation.quantity.toString());
      const available = new Decimal(locked.availableQty.toString());
      const reserved = new Decimal(locked.reservedQty.toString());
      const nextAvailable = Decimal.max(available.minus(qty), 0);
      const nextReserved = Decimal.max(reserved.minus(qty), 0);

      await tx.inventory.update({
        where: { id: locked.id },
        data: {
          availableQty: nextAvailable.toNumber(),
          reservedQty: nextReserved.toNumber(),
          lastUpdatedAt: new Date(),
        },
      });
      await tx.stockReservation.update({
        where: { id: reservation.id },
        data: { status: ReservationStatus.CONVERTED, releasedAt: new Date() },
      });
      await tx.inventoryMovement.create({
        data: {
          supplierId: params.supplierId,
          inventoryId: locked.id,
          variantId: locked.variantId,
          type: MovementType.FULFILMENT,
          source: InventorySourceType.MANUAL,
          quantityDelta: qty.neg().toNumber(),
          previousAvailable: available.toNumber(),
          newAvailable: nextAvailable.toNumber(),
          referenceType: "Order",
          referenceId: params.orderId,
          actorUserId: params.actorUserId,
          reason: "Order dispatched — reserved stock fulfilled",
        },
      });
    });
  }
}
