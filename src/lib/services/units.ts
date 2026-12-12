import Decimal from "decimal.js";
import { UnitOfMeasure } from "@prisma/client";

export interface PackConversionSpec {
  packLabel: string;
  packUnit: UnitOfMeasure;
  packQuantity: number | string | Decimal;
  baseUnit: UnitOfMeasure | null;
  baseQuantityPerPack: number | string | Decimal | null;
  isConversionVerified: boolean;
  allowPartialPack: boolean;
}

export interface PackCalculationResult {
  status: "OK" | "CONVERSION_MISSING" | "UNIT_MISMATCH";
  clarificationMessage?: string;
  recipeRequirementQty: string;
  recipeRequirementUnit: UnitOfMeasure;
  supplierPackLabel: string;
  packsRequired?: number;
  suppliedQtyInReqUnit?: string;
  expectedExcessQty?: string;
  expectedExcessUnit?: UnitOfMeasure;
}

const MASS_TO_GRAMS: Partial<Record<UnitOfMeasure, number>> = {
  G: 1,
  KG: 1000,
};

const VOLUME_TO_ML: Partial<Record<UnitOfMeasure, number>> = {
  ML: 1,
  LITRE: 1000,
};

export function areDirectlyConvertible(from: UnitOfMeasure, to: UnitOfMeasure): boolean {
  if (from === to) return true;
  if (MASS_TO_GRAMS[from] && MASS_TO_GRAMS[to]) return true;
  if (VOLUME_TO_ML[from] && VOLUME_TO_ML[to]) return true;
  return false;
}

/**
 * Converts a quantity between compatible standard units (kg<->g, litre<->ml, or identical units).
 * Never guesses conversions for BOX, CARTON, PACK, or PIECE without verified metadata.
 */
export function convertStandardUnit(
  qty: number | string | Decimal,
  from: UnitOfMeasure,
  to: UnitOfMeasure
): Decimal | null {
  const val = new Decimal(qty.toString());
  if (from === to) return val;

  const fromMass = MASS_TO_GRAMS[from];
  const toMass = MASS_TO_GRAMS[to];
  if (fromMass && toMass) {
    return val.mul(fromMass).div(toMass);
  }

  const fromVol = VOLUME_TO_ML[from];
  const toVol = VOLUME_TO_ML[to];
  if (fromVol && toVol) {
    return val.mul(fromVol).div(toVol);
  }

  return null;
}

/**
 * Normalizes a quantity into canonical standard units (KG for mass, LITRE for volume, PIECE for pieces).
 */
export function toCanonicalUnit(
  qty: number | string | Decimal,
  unit: UnitOfMeasure
): { qty: Decimal; unit: UnitOfMeasure } | null {
  if (unit === "G") {
    return { qty: new Decimal(qty.toString()).div(1000), unit: "KG" };
  }
  if (unit === "KG") {
    return { qty: new Decimal(qty.toString()), unit: "KG" };
  }
  if (unit === "ML") {
    return { qty: new Decimal(qty.toString()).div(1000), unit: "LITRE" };
  }
  if (unit === "LITRE") {
    return { qty: new Decimal(qty.toString()), unit: "LITRE" };
  }
  if (unit === "PIECE") {
    return { qty: new Decimal(qty.toString()), unit: "PIECE" };
  }
  return null;
}

/**
 * Computes price per standard unit (e.g., per KG, per LITRE, per PIECE) ONLY when pack conversion is verified.
 */
export function computePricePerStandardUnit(
  publishedPrice: number | string | Decimal,
  pack: PackConversionSpec
): { pricePerUnit: string; standardUnit: UnitOfMeasure } | null {
  const price = new Decimal(publishedPrice.toString());

  if (pack.baseUnit && pack.baseQuantityPerPack && pack.isConversionVerified) {
    const canonical = toCanonicalUnit(pack.baseQuantityPerPack, pack.baseUnit);
    if (!canonical || canonical.qty.lte(0)) return null;
    return {
      pricePerUnit: price.div(canonical.qty).toDecimalPlaces(2).toString(),
      standardUnit: canonical.unit,
    };
  }

  // Direct standard pack unit (e.g. a 1 KG pack or 500 G bag)
  const canonicalDirect = toCanonicalUnit(pack.packQuantity, pack.packUnit);
  if (canonicalDirect && canonicalDirect.qty.gt(0)) {
    return {
      pricePerUnit: price.div(canonicalDirect.qty).toDecimalPlaces(2).toString(),
      standardUnit: canonicalDirect.unit,
    };
  }

  return null;
}

/**
 * Scales an ingredient quantity using:
 * Required quantity = Original ingredient quantity × (Requested yield / Original recipe yield)
 */
export function scaleRecipeQuantity(params: {
  originalQty: number | string | Decimal;
  originalYield: number;
  requestedYield: number;
}): Decimal {
  if (params.originalYield <= 0 || params.requestedYield <= 0) {
    throw new Error("Recipe yields must be positive numbers.");
  }
  return new Decimal(params.originalQty.toString())
    .mul(params.requestedYield)
    .div(params.originalYield);
}

/**
 * Calculates required supplier packs and expected excess quantity.
 * Refuses to guess unverified box/carton/pack conversions.
 */
export function calculatePacksForRequirement(
  requiredQty: number | string | Decimal,
  requiredUnit: UnitOfMeasure,
  pack: PackConversionSpec
): PackCalculationResult {
  const reqDec = new Decimal(requiredQty.toString());

  // Case 1: The customer requested in the exact container unit (e.g. 2 BOXES of a BOX pack)
  if (requiredUnit === pack.packUnit && !pack.baseUnit) {
    const packQtyDec = new Decimal(pack.packQuantity.toString());
    const packs = pack.allowPartialPack
      ? Math.ceil(reqDec.div(packQtyDec).toNumber())
      : reqDec.div(packQtyDec).ceil().toNumber();
    const supplied = new Decimal(packs).mul(packQtyDec);
    const excess = supplied.minus(reqDec);
    return {
      status: "OK",
      recipeRequirementQty: reqDec.toDecimalPlaces(3).toString(),
      recipeRequirementUnit: requiredUnit,
      supplierPackLabel: pack.packLabel,
      packsRequired: packs,
      suppliedQtyInReqUnit: supplied.toDecimalPlaces(3).toString(),
      expectedExcessQty: excess.toDecimalPlaces(3).toString(),
      expectedExcessUnit: requiredUnit,
    };
  }

  // Case 2: Pack unit itself is directly convertible (e.g. pack is 1 KG or 500 G)
  const directPerPack = convertStandardUnit(pack.packQuantity, pack.packUnit, requiredUnit);
  if (directPerPack && directPerPack.gt(0)) {
    const packs = reqDec.div(directPerPack).ceil().toNumber();
    const supplied = new Decimal(packs).mul(directPerPack);
    const excess = supplied.minus(reqDec);
    return {
      status: "OK",
      recipeRequirementQty: reqDec.toDecimalPlaces(3).toString(),
      recipeRequirementUnit: requiredUnit,
      supplierPackLabel: pack.packLabel,
      packsRequired: packs,
      suppliedQtyInReqUnit: supplied.toDecimalPlaces(3).toString(),
      expectedExcessQty: excess.toDecimalPlaces(3).toString(),
      expectedExcessUnit: requiredUnit,
    };
  }

  // Case 3: Container unit (BOX/CARTON/PACK) with verified base unit conversion
  if (!pack.isConversionVerified || !pack.baseUnit || !pack.baseQuantityPerPack) {
    return {
      status: "CONVERSION_MISSING",
      clarificationMessage: `Pack conversion for "${pack.packLabel}" is not verified. Please confirm the exact weight/volume/piece count per ${pack.packUnit.toLowerCase()} before converting from ${requiredUnit}.`,
      recipeRequirementQty: reqDec.toDecimalPlaces(3).toString(),
      recipeRequirementUnit: requiredUnit,
      supplierPackLabel: pack.packLabel,
    };
  }

  const perPackInReqUnit = convertStandardUnit(pack.baseQuantityPerPack, pack.baseUnit, requiredUnit);
  if (!perPackInReqUnit || perPackInReqUnit.lte(0)) {
    return {
      status: "UNIT_MISMATCH",
      clarificationMessage: `Cannot convert "${pack.packLabel}" (${pack.baseQuantityPerPack} ${pack.baseUnit}) to ${requiredUnit} because the dimensions are incompatible.`,
      recipeRequirementQty: reqDec.toDecimalPlaces(3).toString(),
      recipeRequirementUnit: requiredUnit,
      supplierPackLabel: pack.packLabel,
    };
  }

  const packs = reqDec.div(perPackInReqUnit).ceil().toNumber();
  const supplied = new Decimal(packs).mul(perPackInReqUnit);
  const excess = supplied.minus(reqDec);

  return {
    status: "OK",
    recipeRequirementQty: reqDec.toDecimalPlaces(3).toString(),
    recipeRequirementUnit: requiredUnit,
    supplierPackLabel: pack.packLabel,
    packsRequired: packs,
    suppliedQtyInReqUnit: supplied.toDecimalPlaces(3).toString(),
    expectedExcessQty: excess.toDecimalPlaces(3).toString(),
    expectedExcessUnit: requiredUnit,
  };
}

export function parseUnitLabel(raw: string): UnitOfMeasure | null {
  const norm = raw.trim().toUpperCase();
  if (norm === "KG" || norm === "KGS" || norm === "KILOGRAM" || norm === "KILOGRAMS") return "KG";
  if (norm === "G" || norm === "GRAM" || norm === "GRAMS") return "G";
  if (norm === "L" || norm === "LITRE" || norm === "LITRES" || norm === "LITER" || norm === "LITERS") return "LITRE";
  if (norm === "ML" || norm === "MILLILITRE" || norm === "MILLILITRES" || norm === "MILLILITER") return "ML";
  if (norm === "PC" || norm === "PCS" || norm === "PIECE" || norm === "PIECES") return "PIECE";
  if (norm === "BOX" || norm === "BOXES") return "BOX";
  if (norm === "CARTON" || norm === "CARTONS") return "CARTON";
  if (norm === "PACK" || norm === "PACKS" || norm === "BAG" || norm === "BAGS") return "PACK";
  return null;
}
