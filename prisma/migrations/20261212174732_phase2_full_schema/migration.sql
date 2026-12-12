-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('PLATFORM_ADMIN', 'SUPPLIER_OWNER', 'SUPPLIER_STAFF', 'BAKERY_CUSTOMER');

-- CreateEnum
CREATE TYPE "SupplierStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "CrawlStatus" AS ENUM ('PENDING', 'MAPPING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ProductApprovalStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "InventorySourceType" AS ENUM ('MANUAL', 'CSV_EXCEL', 'SUPPLIER_API');

-- CreateEnum
CREATE TYPE "StockFreshness" AS ENUM ('VERIFIED', 'UNVERIFIED', 'STALE');

-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('ADJUSTMENT', 'IMPORT', 'API_SYNC', 'RESERVATION', 'RELEASE', 'FULFILMENT');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('ACTIVE', 'RELEASED', 'EXPIRED', 'CONVERTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "UnitOfMeasure" AS ENUM ('KG', 'G', 'LITRE', 'ML', 'PIECE', 'BOX', 'CARTON', 'PACK');

-- CreateEnum
CREATE TYPE "EnquiryStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'QUOTED', 'ACCEPTED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING_SUPPLIER_CONFIRMATION', 'CONFIRMED', 'PREPARING', 'DISPATCHED', 'DELIVERED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MessageRole" AS ENUM ('CUSTOMER', 'ASSISTANT', 'SYSTEM');

-- CreateEnum
CREATE TYPE "KnowledgeSourceType" AS ENUM ('PRODUCT', 'WEBPAGE', 'FAQ', 'POLICY', 'MANUAL');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "role" "UserRole" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "businessName" TEXT NOT NULL,
    "ownerName" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "contactPhone" TEXT,
    "description" TEXT,
    "websiteUrl" TEXT,
    "logoUrl" TEXT,
    "addressLine1" TEXT,
    "city" TEXT,
    "country" TEXT,
    "postalCode" TEXT,
    "status" "SupplierStatus" NOT NULL DEFAULT 'ACTIVE',
    "chatbotName" TEXT NOT NULL DEFAULT 'BakeSupply Assistant',
    "chatbotGreeting" TEXT NOT NULL DEFAULT 'Welcome! Ask me about our bakery ingredients, pack sizes, prices, or recipes.',
    "chatbotInstructions" TEXT,
    "chatbotFaqs" JSONB NOT NULL DEFAULT '[]',
    "purchasingRules" JSONB NOT NULL DEFAULT '{}',
    "deliveryRules" JSONB NOT NULL DEFAULT '{}',
    "brandAccentColor" TEXT NOT NULL DEFAULT '#7A4A3A',
    "inventoryApiUrl" TEXT,
    "inventoryApiAuthHeader" TEXT,
    "inventoryApiSyncStatus" TEXT,
    "inventoryApiLastSyncAt" TIMESTAMP(3),
    "orderingApiUrl" TEXT,
    "orderingApiAuthHeader" TEXT,
    "orderingApiDocsUrl" TEXT,
    "orderingApiLastStatus" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierMembership" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "permissions" JSONB NOT NULL DEFAULT '{}',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BakeryCustomer" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "userId" TEXT,
    "bakeryName" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "deliveryAddress" TEXT,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BakeryCustomer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Website" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "lastMappedAt" TIMESTAMP(3),
    "lastCrawledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Website_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CrawlJob" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "websiteId" TEXT NOT NULL,
    "olostepJobId" TEXT,
    "mode" TEXT NOT NULL DEFAULT 'crawl',
    "status" "CrawlStatus" NOT NULL DEFAULT 'PENDING',
    "isMock" BOOLEAN NOT NULL DEFAULT false,
    "pagesDiscovered" INTEGER NOT NULL DEFAULT 0,
    "pagesCrawled" INTEGER NOT NULL DEFAULT 0,
    "productsExtracted" INTEGER NOT NULL DEFAULT 0,
    "duplicatesSkipped" INTEGER NOT NULL DEFAULT 0,
    "invalidCount" INTEGER NOT NULL DEFAULT 0,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "cursor" TEXT,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrawlJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebPage" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "websiteId" TEXT NOT NULL,
    "crawlJobId" TEXT,
    "url" TEXT NOT NULL,
    "title" TEXT,
    "markdownContent" TEXT,
    "rawMetadata" JSONB NOT NULL DEFAULT '{}',
    "httpStatus" INTEGER,
    "extractedAt" TIMESTAMP(3),
    "crawlStatus" "CrawlStatus" NOT NULL DEFAULT 'COMPLETED',
    "contentHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebPage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductCategory" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductBrand" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductBrand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "categoryId" TEXT,
    "brandId" TEXT,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "intendedUses" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "specifications" JSONB NOT NULL DEFAULT '{}',
    "imageUrl" TEXT,
    "sourceUrl" TEXT,
    "pageTitle" TEXT,
    "extractedAt" TIMESTAMP(3),
    "crawlStatus" TEXT,
    "approvalStatus" "ProductApprovalStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "isEnabled" BOOLEAN NOT NULL DEFAULT false,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductVariant" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "attributes" JSONB NOT NULL DEFAULT '{}',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductVariant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductPackSize" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "packUnit" "UnitOfMeasure" NOT NULL,
    "packQuantity" DECIMAL(12,4) NOT NULL,
    "baseUnit" "UnitOfMeasure",
    "baseQuantityPerPack" DECIMAL(12,4),
    "isConversionVerified" BOOLEAN NOT NULL DEFAULT false,
    "allowPartialPack" BOOLEAN NOT NULL DEFAULT false,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductPackSize_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierPrice" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "packSizeId" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "publishedPrice" DECIMAL(12,2) NOT NULL,
    "priceType" TEXT NOT NULL DEFAULT 'PUBLISHED_CATALOGUE',
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierPrice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Inventory" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "availableQty" DECIMAL(12,4) NOT NULL,
    "reservedQty" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "incomingQty" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "reorderThreshold" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "unit" "UnitOfMeasure" NOT NULL,
    "source" "InventorySourceType" NOT NULL DEFAULT 'MANUAL',
    "freshness" "StockFreshness" NOT NULL DEFAULT 'VERIFIED',
    "lastUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSyncedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Inventory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryMovement" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "inventoryId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "type" "MovementType" NOT NULL,
    "source" "InventorySourceType" NOT NULL,
    "quantityDelta" DECIMAL(12,4) NOT NULL,
    "previousAvailable" DECIMAL(12,4) NOT NULL,
    "newAvailable" DECIMAL(12,4) NOT NULL,
    "referenceType" TEXT,
    "referenceId" TEXT,
    "actorUserId" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnowledgeChunk" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "productId" TEXT,
    "webPageId" TEXT,
    "sourceType" "KnowledgeSourceType" NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "embedding" vector(768),
    "embeddingModel" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnowledgeChunk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Conversation" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT 'Purchasing Assistant',
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "role" "MessageRole" NOT NULL,
    "content" TEXT NOT NULL,
    "structuredPayload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Enquiry" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "conversationId" TEXT,
    "enquiryNumber" TEXT NOT NULL,
    "status" "EnquiryStatus" NOT NULL DEFAULT 'SUBMITTED',
    "items" JSONB NOT NULL DEFAULT '[]',
    "estimatedTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "quotedTotal" DECIMAL(12,2),
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "deliveryRequirements" TEXT,
    "notes" TEXT,
    "quotationNotes" TEXT,
    "quotedAt" TIMESTAMP(3),
    "quotedByUserId" TEXT,
    "rejectedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "customerConfirmedAt" TIMESTAMP(3),
    "customerApprovedQuoteAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Enquiry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnquiryLineItem" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "packSizeId" TEXT,
    "productName" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "packLabel" TEXT NOT NULL,
    "requestedQty" DECIMAL(12,4),
    "requestedUnit" TEXT,
    "quantityPacks" INTEGER NOT NULL,
    "publishedPrice" DECIMAL(12,2) NOT NULL,
    "quotedUnitPrice" DECIMAL(12,2),
    "lineTotal" DECIMAL(12,2) NOT NULL,
    "priceKind" TEXT NOT NULL DEFAULT 'PUBLISHED_CATALOGUE',
    "availabilityStatus" TEXT NOT NULL DEFAULT 'UNVERIFIED',
    "shortageQty" DECIMAL(12,4),
    "substitutionOffered" BOOLEAN NOT NULL DEFAULT false,
    "customerAcceptedSubstitution" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EnquiryLineItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockReservation" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "inventoryId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "enquiryId" TEXT,
    "orderId" TEXT,
    "quantity" DECIMAL(12,4) NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "releasedAt" TIMESTAMP(3),

    CONSTRAINT "StockReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "enquiryId" TEXT,
    "orderNumber" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING_SUPPLIER_CONFIRMATION',
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "estimatedTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "confirmedTotal" DECIMAL(12,2),
    "deliveryDetails" JSONB NOT NULL DEFAULT '{}',
    "notes" TEXT,
    "customerApprovedAt" TIMESTAMP(3),
    "approvalMethod" TEXT,
    "approvalIp" TEXT,
    "supplierConfirmedAt" TIMESTAMP(3),
    "externalOrderRef" TEXT,
    "externalOrderStatus" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "packSizeId" TEXT,
    "productName" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "packLabel" TEXT NOT NULL,
    "quantityPacks" INTEGER NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "lineTotal" DECIMAL(12,2) NOT NULL,
    "priceStatus" TEXT NOT NULL DEFAULT 'PUBLISHED_CATALOGUE',
    "availabilityStatus" TEXT NOT NULL DEFAULT 'UNVERIFIED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalyticsEvent" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "customerId" TEXT,
    "eventType" TEXT NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalyticsEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT,
    "actorUserId" TEXT,
    "actorRole" "UserRole",
    "action" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceId" TEXT,
    "details" JSONB NOT NULL DEFAULT '{}',
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_slug_key" ON "Supplier"("slug");

-- CreateIndex
CREATE INDEX "SupplierMembership_userId_idx" ON "SupplierMembership"("userId");

-- CreateIndex
CREATE INDEX "SupplierMembership_supplierId_idx" ON "SupplierMembership"("supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierMembership_supplierId_userId_key" ON "SupplierMembership"("supplierId", "userId");

-- CreateIndex
CREATE INDEX "BakeryCustomer_supplierId_idx" ON "BakeryCustomer"("supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "BakeryCustomer_id_supplierId_key" ON "BakeryCustomer"("id", "supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "BakeryCustomer_supplierId_email_key" ON "BakeryCustomer"("supplierId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "BakeryCustomer_supplierId_userId_key" ON "BakeryCustomer"("supplierId", "userId");

-- CreateIndex
CREATE INDEX "Website_supplierId_idx" ON "Website"("supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "Website_id_supplierId_key" ON "Website"("id", "supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "Website_supplierId_url_key" ON "Website"("supplierId", "url");

-- CreateIndex
CREATE INDEX "CrawlJob_supplierId_status_idx" ON "CrawlJob"("supplierId", "status");

-- CreateIndex
CREATE INDEX "CrawlJob_websiteId_idx" ON "CrawlJob"("websiteId");

-- CreateIndex
CREATE UNIQUE INDEX "CrawlJob_id_supplierId_key" ON "CrawlJob"("id", "supplierId");

-- CreateIndex
CREATE INDEX "WebPage_supplierId_crawlJobId_idx" ON "WebPage"("supplierId", "crawlJobId");

-- CreateIndex
CREATE UNIQUE INDEX "WebPage_id_supplierId_key" ON "WebPage"("id", "supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "WebPage_supplierId_url_key" ON "WebPage"("supplierId", "url");

-- CreateIndex
CREATE INDEX "ProductCategory_supplierId_idx" ON "ProductCategory"("supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductCategory_id_supplierId_key" ON "ProductCategory"("id", "supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductCategory_supplierId_slug_key" ON "ProductCategory"("supplierId", "slug");

-- CreateIndex
CREATE INDEX "ProductBrand_supplierId_idx" ON "ProductBrand"("supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductBrand_id_supplierId_key" ON "ProductBrand"("id", "supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductBrand_supplierId_slug_key" ON "ProductBrand"("supplierId", "slug");

-- CreateIndex
CREATE INDEX "Product_supplierId_approvalStatus_isEnabled_idx" ON "Product"("supplierId", "approvalStatus", "isEnabled");

-- CreateIndex
CREATE UNIQUE INDEX "Product_id_supplierId_key" ON "Product"("id", "supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "Product_supplierId_slug_key" ON "Product"("supplierId", "slug");

-- CreateIndex
CREATE INDEX "ProductVariant_supplierId_productId_idx" ON "ProductVariant"("supplierId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductVariant_id_supplierId_key" ON "ProductVariant"("id", "supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductVariant_supplierId_id_key" ON "ProductVariant"("supplierId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ProductVariant_supplierId_sku_key" ON "ProductVariant"("supplierId", "sku");

-- CreateIndex
CREATE INDEX "ProductPackSize_supplierId_variantId_idx" ON "ProductPackSize"("supplierId", "variantId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductPackSize_id_supplierId_key" ON "ProductPackSize"("id", "supplierId");

-- CreateIndex
CREATE INDEX "SupplierPrice_supplierId_variantId_isActive_idx" ON "SupplierPrice"("supplierId", "variantId", "isActive");

-- CreateIndex
CREATE INDEX "Inventory_supplierId_freshness_idx" ON "Inventory"("supplierId", "freshness");

-- CreateIndex
CREATE UNIQUE INDEX "Inventory_id_supplierId_key" ON "Inventory"("id", "supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "Inventory_supplierId_variantId_key" ON "Inventory"("supplierId", "variantId");

-- CreateIndex
CREATE UNIQUE INDEX "Inventory_supplierId_sku_key" ON "Inventory"("supplierId", "sku");

-- CreateIndex
CREATE INDEX "InventoryMovement_supplierId_inventoryId_createdAt_idx" ON "InventoryMovement"("supplierId", "inventoryId", "createdAt");

-- CreateIndex
CREATE INDEX "KnowledgeChunk_supplierId_sourceType_idx" ON "KnowledgeChunk"("supplierId", "sourceType");

-- CreateIndex
CREATE INDEX "KnowledgeChunk_supplierId_productId_idx" ON "KnowledgeChunk"("supplierId", "productId");

-- CreateIndex
CREATE INDEX "Conversation_supplierId_customerId_lastMessageAt_idx" ON "Conversation"("supplierId", "customerId", "lastMessageAt");

-- CreateIndex
CREATE UNIQUE INDEX "Conversation_id_supplierId_key" ON "Conversation"("id", "supplierId");

-- CreateIndex
CREATE INDEX "Message_supplierId_conversationId_createdAt_idx" ON "Message"("supplierId", "conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "Enquiry_supplierId_status_idx" ON "Enquiry"("supplierId", "status");

-- CreateIndex
CREATE INDEX "Enquiry_supplierId_customerId_idx" ON "Enquiry"("supplierId", "customerId");

-- CreateIndex
CREATE UNIQUE INDEX "Enquiry_id_supplierId_key" ON "Enquiry"("id", "supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "Enquiry_supplierId_enquiryNumber_key" ON "Enquiry"("supplierId", "enquiryNumber");

-- CreateIndex
CREATE INDEX "EnquiryLineItem_supplierId_enquiryId_idx" ON "EnquiryLineItem"("supplierId", "enquiryId");

-- CreateIndex
CREATE INDEX "StockReservation_supplierId_status_expiresAt_idx" ON "StockReservation"("supplierId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "StockReservation_supplierId_enquiryId_variantId_idx" ON "StockReservation"("supplierId", "enquiryId", "variantId");

-- CreateIndex
CREATE INDEX "StockReservation_supplierId_orderId_variantId_idx" ON "StockReservation"("supplierId", "orderId", "variantId");

-- CreateIndex
CREATE UNIQUE INDEX "StockReservation_id_supplierId_key" ON "StockReservation"("id", "supplierId");

-- CreateIndex
CREATE INDEX "Order_supplierId_status_idx" ON "Order"("supplierId", "status");

-- CreateIndex
CREATE INDEX "Order_supplierId_customerId_idx" ON "Order"("supplierId", "customerId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_id_supplierId_key" ON "Order"("id", "supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_supplierId_orderNumber_key" ON "Order"("supplierId", "orderNumber");

-- CreateIndex
CREATE INDEX "OrderItem_supplierId_orderId_idx" ON "OrderItem"("supplierId", "orderId");

-- CreateIndex
CREATE INDEX "AnalyticsEvent_supplierId_eventType_createdAt_idx" ON "AnalyticsEvent"("supplierId", "eventType", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_supplierId_createdAt_idx" ON "AuditLog"("supplierId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_actorUserId_createdAt_idx" ON "AuditLog"("actorUserId", "createdAt");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierMembership" ADD CONSTRAINT "SupplierMembership_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierMembership" ADD CONSTRAINT "SupplierMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BakeryCustomer" ADD CONSTRAINT "BakeryCustomer_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BakeryCustomer" ADD CONSTRAINT "BakeryCustomer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Website" ADD CONSTRAINT "Website_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrawlJob" ADD CONSTRAINT "CrawlJob_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrawlJob" ADD CONSTRAINT "CrawlJob_websiteId_supplierId_fkey" FOREIGN KEY ("websiteId", "supplierId") REFERENCES "Website"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebPage" ADD CONSTRAINT "WebPage_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebPage" ADD CONSTRAINT "WebPage_websiteId_supplierId_fkey" FOREIGN KEY ("websiteId", "supplierId") REFERENCES "Website"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebPage" ADD CONSTRAINT "WebPage_crawlJobId_supplierId_fkey" FOREIGN KEY ("crawlJobId", "supplierId") REFERENCES "CrawlJob"("id", "supplierId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductCategory" ADD CONSTRAINT "ProductCategory_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductBrand" ADD CONSTRAINT "ProductBrand_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_categoryId_supplierId_fkey" FOREIGN KEY ("categoryId", "supplierId") REFERENCES "ProductCategory"("id", "supplierId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_brandId_supplierId_fkey" FOREIGN KEY ("brandId", "supplierId") REFERENCES "ProductBrand"("id", "supplierId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_productId_supplierId_fkey" FOREIGN KEY ("productId", "supplierId") REFERENCES "Product"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductPackSize" ADD CONSTRAINT "ProductPackSize_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductPackSize" ADD CONSTRAINT "ProductPackSize_variantId_supplierId_fkey" FOREIGN KEY ("variantId", "supplierId") REFERENCES "ProductVariant"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierPrice" ADD CONSTRAINT "SupplierPrice_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierPrice" ADD CONSTRAINT "SupplierPrice_variantId_supplierId_fkey" FOREIGN KEY ("variantId", "supplierId") REFERENCES "ProductVariant"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierPrice" ADD CONSTRAINT "SupplierPrice_packSizeId_supplierId_fkey" FOREIGN KEY ("packSizeId", "supplierId") REFERENCES "ProductPackSize"("id", "supplierId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inventory" ADD CONSTRAINT "Inventory_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inventory" ADD CONSTRAINT "Inventory_supplierId_variantId_fkey" FOREIGN KEY ("supplierId", "variantId") REFERENCES "ProductVariant"("supplierId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_inventoryId_supplierId_fkey" FOREIGN KEY ("inventoryId", "supplierId") REFERENCES "Inventory"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_variantId_supplierId_fkey" FOREIGN KEY ("variantId", "supplierId") REFERENCES "ProductVariant"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeChunk" ADD CONSTRAINT "KnowledgeChunk_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeChunk" ADD CONSTRAINT "KnowledgeChunk_productId_supplierId_fkey" FOREIGN KEY ("productId", "supplierId") REFERENCES "Product"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeChunk" ADD CONSTRAINT "KnowledgeChunk_webPageId_supplierId_fkey" FOREIGN KEY ("webPageId", "supplierId") REFERENCES "WebPage"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_customerId_supplierId_fkey" FOREIGN KEY ("customerId", "supplierId") REFERENCES "BakeryCustomer"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_conversationId_supplierId_fkey" FOREIGN KEY ("conversationId", "supplierId") REFERENCES "Conversation"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enquiry" ADD CONSTRAINT "Enquiry_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enquiry" ADD CONSTRAINT "Enquiry_customerId_supplierId_fkey" FOREIGN KEY ("customerId", "supplierId") REFERENCES "BakeryCustomer"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enquiry" ADD CONSTRAINT "Enquiry_conversationId_supplierId_fkey" FOREIGN KEY ("conversationId", "supplierId") REFERENCES "Conversation"("id", "supplierId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnquiryLineItem" ADD CONSTRAINT "EnquiryLineItem_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnquiryLineItem" ADD CONSTRAINT "EnquiryLineItem_enquiryId_supplierId_fkey" FOREIGN KEY ("enquiryId", "supplierId") REFERENCES "Enquiry"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnquiryLineItem" ADD CONSTRAINT "EnquiryLineItem_variantId_supplierId_fkey" FOREIGN KEY ("variantId", "supplierId") REFERENCES "ProductVariant"("id", "supplierId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnquiryLineItem" ADD CONSTRAINT "EnquiryLineItem_packSizeId_supplierId_fkey" FOREIGN KEY ("packSizeId", "supplierId") REFERENCES "ProductPackSize"("id", "supplierId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockReservation" ADD CONSTRAINT "StockReservation_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockReservation" ADD CONSTRAINT "StockReservation_inventoryId_supplierId_fkey" FOREIGN KEY ("inventoryId", "supplierId") REFERENCES "Inventory"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockReservation" ADD CONSTRAINT "StockReservation_variantId_supplierId_fkey" FOREIGN KEY ("variantId", "supplierId") REFERENCES "ProductVariant"("id", "supplierId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockReservation" ADD CONSTRAINT "StockReservation_customerId_supplierId_fkey" FOREIGN KEY ("customerId", "supplierId") REFERENCES "BakeryCustomer"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockReservation" ADD CONSTRAINT "StockReservation_enquiryId_supplierId_fkey" FOREIGN KEY ("enquiryId", "supplierId") REFERENCES "Enquiry"("id", "supplierId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockReservation" ADD CONSTRAINT "StockReservation_orderId_supplierId_fkey" FOREIGN KEY ("orderId", "supplierId") REFERENCES "Order"("id", "supplierId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_customerId_supplierId_fkey" FOREIGN KEY ("customerId", "supplierId") REFERENCES "BakeryCustomer"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_enquiryId_supplierId_fkey" FOREIGN KEY ("enquiryId", "supplierId") REFERENCES "Enquiry"("id", "supplierId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_supplierId_fkey" FOREIGN KEY ("orderId", "supplierId") REFERENCES "Order"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_variantId_supplierId_fkey" FOREIGN KEY ("variantId", "supplierId") REFERENCES "ProductVariant"("id", "supplierId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_packSizeId_supplierId_fkey" FOREIGN KEY ("packSizeId", "supplierId") REFERENCES "ProductPackSize"("id", "supplierId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalyticsEvent" ADD CONSTRAINT "AnalyticsEvent_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalyticsEvent" ADD CONSTRAINT "AnalyticsEvent_customerId_supplierId_fkey" FOREIGN KEY ("customerId", "supplierId") REFERENCES "BakeryCustomer"("id", "supplierId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
