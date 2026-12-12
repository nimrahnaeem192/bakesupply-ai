import { z } from "zod";
import {
  EnquiryStatus,
  InventorySourceType,
  OrderStatus,
  ProductApprovalStatus,
  StockFreshness,
  UnitOfMeasure,
} from "@prisma/client";

export const loginSchema = z.object({
  email: z.string().email("Valid email is required").max(200),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  supplierSlug: z.string().min(2).max(80).optional(),
});

export const supplierOnboardingSchema = z.object({
  businessName: z.string().min(2, "Business name is required").max(150),
  ownerName: z.string().min(2, "Owner name is required").max(120),
  email: z.string().email("Valid business email is required").max(200),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  contactPhone: z.string().max(40).optional().or(z.literal("")),
  description: z.string().max(2000).optional().or(z.literal("")),
  websiteUrl: z.string().url("Valid website URL is required").max(500).optional().or(z.literal("")),
  logoUrl: z.string().max(500).optional().or(z.literal("")),
  addressLine1: z.string().max(250).optional().or(z.literal("")),
  city: z.string().max(100).optional().or(z.literal("")),
  country: z.string().max(100).optional().or(z.literal("")),
  postalCode: z.string().max(30).optional().or(z.literal("")),
  chatbotName: z.string().min(2).max(100).optional(),
  chatbotGreeting: z.string().min(5).max(500).optional(),
  chatbotInstructions: z.string().max(3000).optional().or(z.literal("")),
});

export const customerRegisterSchema = z.object({
  supplierSlug: z.string().min(2).max(80),
  bakeryName: z.string().min(2, "Bakery name is required").max(150),
  contactName: z.string().min(2, "Contact name is required").max(120),
  email: z.string().email("Valid email is required").max(200),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  phone: z.string().max(40).optional().or(z.literal("")),
  deliveryAddress: z.string().max(500).optional().or(z.literal("")),
});

export const websiteCreateSchema = z.object({
  url: z.string().url("Valid website URL is required").max(500),
});

export const crawlJobTriggerSchema = z.object({
  websiteId: z.string().min(1),
  mode: z.enum(["map", "crawl", "scrape"]).default("crawl"),
  maxPages: z.number().int().min(1).max(100).default(20),
  maxDepth: z.number().int().min(1).max(5).default(2),
  includeUrls: z.array(z.string().max(200)).optional(),
  excludeUrls: z.array(z.string().max(200)).optional(),
});

export const productCreateSchema = z.object({
  name: z.string().min(2).max(200),
  categoryName: z.string().max(100).optional().or(z.literal("")),
  brandName: z.string().max(100).optional().or(z.literal("")),
  description: z.string().max(4000).optional().or(z.literal("")),
  intendedUses: z.array(z.string().max(100)).default([]),
  specifications: z.record(z.unknown()).default({}),
  imageUrl: z.string().max(500).optional().or(z.literal("")),
  sourceUrl: z.string().max(500).optional().or(z.literal("")),
  sku: z.string().min(1).max(100),
  variantName: z.string().min(1).max(150).default("Standard"),
  packLabel: z.string().min(1).max(100),
  packUnit: z.nativeEnum(UnitOfMeasure),
  packQuantity: z.coerce.number().positive(),
  baseUnit: z.nativeEnum(UnitOfMeasure).optional().nullable(),
  baseQuantityPerPack: z.coerce.number().positive().optional().nullable(),
  isConversionVerified: z.boolean().default(false),
  allowPartialPack: z.boolean().default(false),
  publishedPrice: z.coerce.number().nonnegative(),
  currency: z.string().length(3).default("USD"),
  approvalStatus: z.nativeEnum(ProductApprovalStatus).default(ProductApprovalStatus.APPROVED),
  isEnabled: z.boolean().default(true),
});

export const productReviewSchema = z.object({
  approvalStatus: z.nativeEnum(ProductApprovalStatus),
  isEnabled: z.boolean().optional(),
  reviewNotes: z.string().max(1000).optional(),
  name: z.string().min(2).max(200).optional(),
  description: z.string().max(4000).optional(),
  publishedPrice: z.coerce.number().nonnegative().optional(),
});

export const manualInventorySchema = z.object({
  variantId: z.string().min(1),
  availableQty: z.coerce.number().min(0),
  reservedQty: z.coerce.number().min(0).default(0),
  incomingQty: z.coerce.number().min(0).default(0),
  reorderThreshold: z.coerce.number().min(0).default(0),
  unit: z.nativeEnum(UnitOfMeasure),
  freshness: z.nativeEnum(StockFreshness).default(StockFreshness.VERIFIED),
  notes: z.string().max(500).optional().or(z.literal("")),
});

export const inventoryApiSyncSchema = z.object({
  inventoryApiUrl: z.string().url("Valid API endpoint URL required").max(500),
  inventoryApiAuthHeader: z.string().max(500).optional().or(z.literal("")),
  dryRun: z.boolean().default(false),
});

export const inventoryImportRowSchema = z.object({
  sku: z.string().min(1, "SKU is required"),
  availableQty: z.coerce.number().min(0),
  reservedQty: z.coerce.number().min(0).default(0),
  incomingQty: z.coerce.number().min(0).default(0),
  reorderThreshold: z.coerce.number().min(0).default(0),
  unit: z.nativeEnum(UnitOfMeasure),
  freshness: z.nativeEnum(StockFreshness).default(StockFreshness.VERIFIED),
});

export const chatbotSettingsSchema = z.object({
  chatbotName: z.string().min(2).max(100),
  chatbotGreeting: z.string().min(5).max(500),
  chatbotInstructions: z.string().max(4000).optional().or(z.literal("")),
  chatbotFaqs: z
    .array(
      z.object({
        question: z.string().min(2).max(300),
        answer: z.string().min(2).max(1500),
      })
    )
    .default([]),
  purchasingRules: z
    .object({
      minimumOrderValue: z.coerce.number().min(0).optional(),
      allowPartialPacks: z.boolean().optional(),
      staleAfterHours: z.coerce.number().int().min(1).max(720).optional(),
    })
    .default({}),
  deliveryRules: z
    .object({
      leadTimeDays: z.coerce.number().int().min(0).max(60).optional(),
      deliveryAreas: z.string().max(500).optional(),
      deliveryNotes: z.string().max(1000).optional(),
    })
    .default({}),
});

export const businessSettingsSchema = z.object({
  businessName: z.string().min(2).max(150),
  ownerName: z.string().min(2).max(120),
  contactEmail: z.string().email().max(200),
  contactPhone: z.string().max(40).optional().or(z.literal("")),
  description: z.string().max(2000).optional().or(z.literal("")),
  websiteUrl: z.string().url().max(500).optional().or(z.literal("")),
  logoUrl: z.string().max(500).optional().or(z.literal("")),
  addressLine1: z.string().max(250).optional().or(z.literal("")),
  city: z.string().max(100).optional().or(z.literal("")),
  country: z.string().max(100).optional().or(z.literal("")),
  postalCode: z.string().max(30).optional().or(z.literal("")),
  brandAccentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
});

export const staffInviteSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(200),
  password: z.string().min(8).max(200),
  role: z.enum(["SUPPLIER_OWNER", "SUPPLIER_STAFF"]).default("SUPPLIER_STAFF"),
});

export const chatMessageSchema = z.object({
  supplierSlug: z.string().min(2).max(80),
  conversationId: z.string().optional(),
  message: z.string().min(1).max(4000),
  useSampleRecipe: z.boolean().optional(),
});

export const enquiryCreateSchema = z.object({
  supplierSlug: z.string().min(2).max(80),
  conversationId: z.string().optional(),
  deliveryRequirements: z.string().max(1000).optional(),
  notes: z.string().max(2000).optional(),
  customerConfirmed: z.boolean().default(false),
  items: z
    .array(
      z.object({
        variantId: z.string().min(1),
        packSizeId: z.string().optional().nullable(),
        quantityPacks: z.number().int().positive(),
        requestedQty: z.coerce.number().positive().optional(),
        requestedUnit: z.string().max(20).optional(),
        customerAcceptedSubstitution: z.boolean().optional(),
      })
    )
    .min(1, "At least one product item is required"),
});

export const enquiryStatusUpdateSchema = z.object({
  status: z.nativeEnum(EnquiryStatus),
  notes: z.string().max(2000).optional(),
  quotationNotes: z.string().max(2000).optional(),
  quotedTotal: z.coerce.number().nonnegative().optional(),
  rejectionReason: z.string().max(2000).optional(),
  lineQuotes: z
    .array(
      z.object({
        lineItemId: z.string().min(1),
        quotedUnitPrice: z.coerce.number().nonnegative(),
      })
    )
    .optional(),
});

export const orderCreateFromEnquirySchema = z.object({
  enquiryId: z.string().min(1),
  customerConfirmed: z.boolean(),
  reserveStock: z.boolean().optional().default(true),
});

export const orderStatusUpdateSchema = z.object({
  status: z.nativeEnum(OrderStatus),
  confirmedTotal: z.coerce.number().nonnegative().optional(),
  notes: z.string().max(2000).optional(),
});

export type InventorySource = InventorySourceType;
