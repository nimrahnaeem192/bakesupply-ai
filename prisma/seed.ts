import {
  CrawlStatus,
  EnquiryStatus,
  InventorySourceType,
  MovementType,
  OrderStatus,
  ProductApprovalStatus,
  StockFreshness,
  UnitOfMeasure,
  UserRole,
} from "@prisma/client";
import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/security/password";

async function main() {
  console.log("Seeding BakeSupply AI development & demo data...");

  // 1. Platform Admin
  const adminUser = await prisma.user.upsert({
    where: { email: "admin@bakesupply.ai" },
    update: {},
    create: {
      email: "admin@bakesupply.ai",
      name: "Platform Administrator",
      passwordHash: hashPassword("AdminBake123!"),
      role: UserRole.PLATFORM_ADMIN,
    },
  });

  // 2. Supplier A: Artisan Flour & Cocoa Co.
  const supplierAOwner = await prisma.user.upsert({
    where: { email: "owner@artisancocoa.demo" },
    update: {},
    create: {
      email: "owner@artisancocoa.demo",
      name: "Clara Vance",
      phone: "+1-555-0101",
      passwordHash: hashPassword("SupplierA123!"),
      role: UserRole.SUPPLIER_OWNER,
    },
  });

  const supplierAStaff = await prisma.user.upsert({
    where: { email: "staff@artisancocoa.demo" },
    update: {},
    create: {
      email: "staff@artisancocoa.demo",
      name: "Marco Rossi",
      passwordHash: hashPassword("StaffA123!"),
      role: UserRole.SUPPLIER_STAFF,
    },
  });

  const supplierA = await prisma.supplier.upsert({
    where: { slug: "artisan-cocoa" },
    update: {},
    create: {
      slug: "artisan-cocoa",
      businessName: "Artisan Flour & Cocoa Co.",
      ownerName: "Clara Vance",
      contactEmail: "orders@artisancocoa.demo",
      contactPhone: "+1-555-0101",
      description:
        "Wholesale couverture chocolates, European cultured dairy, and pastry flours for commercial bakeries.",
      websiteUrl: "https://artisancocoa.example.com",
      addressLine1: "420 Roastery Lane",
      city: "Portland",
      country: "USA",
      postalCode: "97209",
      chatbotName: "Artisan Cocoa Purchasing Assistant",
      chatbotGreeting:
        "Welcome to Artisan Flour & Cocoa Co.! Ask me about couverture chocolates, whipping creams, flours, pack sizes, or recipe scaling.",
      chatbotInstructions:
        "Always quote verified pack sizes in kg or L. Minimum order is $100 for free local bakery delivery.",
      chatbotFaqs: [
        {
          question: "What is your lead time for local bakery deliveries?",
          answer: "Orders confirmed before 2:00 PM ship next business morning.",
        },
        {
          question: "Do you split 2.5 kg chocolate bags?",
          answer: "No, couverture bags are sold as sealed full packs.",
        },
      ],
      purchasingRules: {
        minimumOrderValue: 100,
        allowPartialPacks: false,
        staleAfterHours: 72,
      },
      deliveryRules: {
        leadTimeDays: 1,
        deliveryAreas: "Portland Metro & Willamette Valley",
        deliveryNotes: "Refrigerated van delivery for dairy & chocolate.",
      },
    },
  });

  await prisma.supplierMembership.upsert({
    where: { supplierId_userId: { supplierId: supplierA.id, userId: supplierAOwner.id } },
    update: {},
    create: { supplierId: supplierA.id, userId: supplierAOwner.id, role: UserRole.SUPPLIER_OWNER },
  });

  await prisma.supplierMembership.upsert({
    where: { supplierId_userId: { supplierId: supplierA.id, userId: supplierAStaff.id } },
    update: {},
    create: { supplierId: supplierA.id, userId: supplierAStaff.id, role: UserRole.SUPPLIER_STAFF },
  });

  // Supplier A Website + Sample Crawl
  const websiteA = await prisma.website.upsert({
    where: { supplierId_url: { supplierId: supplierA.id, url: "https://artisancocoa.example.com" } },
    update: {},
    create: {
      supplierId: supplierA.id,
      url: "https://artisancocoa.example.com",
      domain: "artisancocoa.example.com",
      isVerified: true,
      lastMappedAt: new Date(),
      lastCrawledAt: new Date(),
    },
  });

  await prisma.crawlJob.create({
    data: {
      supplierId: supplierA.id,
      websiteId: websiteA.id,
      mode: "crawl",
      status: CrawlStatus.COMPLETED,
      isMock: true,
      pagesDiscovered: 4,
      pagesCrawled: 4,
      productsExtracted: 3,
      duplicatesSkipped: 0,
      invalidCount: 1,
      startedAt: new Date(),
      completedAt: new Date(),
    },
  });

  // Categories & Brands for Supplier A
  const catChoc = await prisma.productCategory.upsert({
    where: { supplierId_slug: { supplierId: supplierA.id, slug: "chocolate-couverture" } },
    update: {},
    create: { supplierId: supplierA.id, name: "Chocolate & Couverture", slug: "chocolate-couverture" },
  });
  const catDairy = await prisma.productCategory.upsert({
    where: { supplierId_slug: { supplierId: supplierA.id, slug: "dairy-cream" } },
    update: {},
    create: { supplierId: supplierA.id, name: "Dairy & Cream", slug: "dairy-cream" },
  });
  const catFlour = await prisma.productCategory.upsert({
    where: { supplierId_slug: { supplierId: supplierA.id, slug: "flours-dry" } },
    update: {},
    create: { supplierId: supplierA.id, name: "Flours & Dry Goods", slug: "flours-dry" },
  });

  const brandCallebaut = await prisma.productBrand.upsert({
    where: { supplierId_slug: { supplierId: supplierA.id, slug: "callebaut" } },
    update: {},
    create: { supplierId: supplierA.id, name: "Callebaut", slug: "callebaut" },
  });
  const brandElleVire = await prisma.productBrand.upsert({
    where: { supplierId_slug: { supplierId: supplierA.id, slug: "elle-vire" } },
    update: {},
    create: { supplierId: supplierA.id, name: "Elle & Vire", slug: "elle-vire" },
  });

  // Supplier A Products
  const productsA = [
    {
      name: "Dark Couverture Chocolate 70% (Coating Grade)",
      slug: "dark-couverture-chocolate-70",
      categoryId: catChoc.id,
      brandId: brandCallebaut.id,
      description: "High-fluidity 70.5% cocoa couverture ideal for cake coating, mirror glazes, and tempering.",
      intendedUses: ["cake coating", "glazing", "tempering", "ganache"],
      sku: "AC-CHOC-70-2500",
      packLabel: "2.5 kg Bag",
      packUnit: UnitOfMeasure.KG,
      packQuantity: 2.5,
      baseUnit: UnitOfMeasure.KG,
      baseQuantityPerPack: 2.5,
      isConversionVerified: true,
      price: 44.5,
      availableQty: 42,
      reorderThreshold: 10,
      unit: UnitOfMeasure.PACK,
      freshness: StockFreshness.VERIFIED,
      approvalStatus: ProductApprovalStatus.APPROVED,
      isEnabled: true,
      sourceUrl: "https://artisancocoa.example.com/products/dark-couverture-70",
    },
    {
      name: "Semi-Sweet Coating Compound Wafer",
      slug: "semi-sweet-coating-compound",
      categoryId: catChoc.id,
      brandId: brandCallebaut.id,
      description: "No-temper compound chocolate wafers formulated for quick cake coating and dipping.",
      intendedUses: ["cake coating", "dipping"],
      sku: "AC-COMP-5000",
      packLabel: "5 kg Carton",
      packUnit: UnitOfMeasure.CARTON,
      packQuantity: 1,
      baseUnit: UnitOfMeasure.KG,
      baseQuantityPerPack: 5,
      isConversionVerified: true,
      price: 52.0,
      availableQty: 0,
      reorderThreshold: 5,
      unit: UnitOfMeasure.CARTON,
      freshness: StockFreshness.VERIFIED,
      approvalStatus: ProductApprovalStatus.APPROVED,
      isEnabled: true,
      sourceUrl: "https://artisancocoa.example.com/products/compound-coating-wafers",
    },
    {
      name: "UHT Dairy Whipping Cream 35.1%",
      slug: "uht-dairy-whipping-cream-35",
      categoryId: catDairy.id,
      brandId: brandElleVire.id,
      description: "French UHT whipping cream with 35.1% fat for firm chantilly peaks and mousse.",
      intendedUses: ["whipping", "piping", "mousse", "ganache"],
      sku: "AC-CREAM-35-1L",
      packLabel: "1 L Tetra Pack",
      packUnit: UnitOfMeasure.LITRE,
      packQuantity: 1,
      baseUnit: UnitOfMeasure.LITRE,
      baseQuantityPerPack: 1,
      isConversionVerified: true,
      price: 6.4,
      availableQty: 120,
      reorderThreshold: 24,
      unit: UnitOfMeasure.LITRE,
      freshness: StockFreshness.VERIFIED,
      approvalStatus: ProductApprovalStatus.APPROVED,
      isEnabled: true,
      sourceUrl: "https://artisancocoa.example.com/products/uht-whipping-cream-35",
    },
    {
      name: "Heavy Pastry Whipping Cream 38%",
      slug: "heavy-pastry-whipping-cream-38",
      categoryId: catDairy.id,
      brandId: brandElleVire.id,
      description: "Extra-rich 38% butterfat whipping cream for high-stability cake fillings.",
      intendedUses: ["whipping", "filling"],
      sku: "AC-CREAM-38-BOX",
      packLabel: "10 L Bag-in-Box",
      packUnit: UnitOfMeasure.BOX,
      packQuantity: 1,
      baseUnit: UnitOfMeasure.LITRE,
      baseQuantityPerPack: 10,
      isConversionVerified: true,
      price: 58.0,
      availableQty: 8,
      reorderThreshold: 4,
      unit: UnitOfMeasure.BOX,
      freshness: StockFreshness.UNVERIFIED,
      approvalStatus: ProductApprovalStatus.APPROVED,
      isEnabled: true,
      sourceUrl: "https://artisancocoa.example.com/products/heavy-whipping-cream-38",
    },
    {
      name: "Unbleached Pastry Cake Flour",
      slug: "unbleached-pastry-cake-flour",
      categoryId: catFlour.id,
      brandId: null,
      description: "Low-protein 8.5% finely milled cake flour for tender cupcakes and sponge cakes.",
      intendedUses: ["cupcakes", "sponge cake", "pastry"],
      sku: "AC-FLOUR-CAKE-1KG",
      packLabel: "1 kg Pack",
      packUnit: UnitOfMeasure.KG,
      packQuantity: 1,
      baseUnit: UnitOfMeasure.KG,
      baseQuantityPerPack: 1,
      isConversionVerified: true,
      price: 3.2,
      availableQty: 200,
      reorderThreshold: 30,
      unit: UnitOfMeasure.KG,
      freshness: StockFreshness.VERIFIED,
      approvalStatus: ProductApprovalStatus.APPROVED,
      isEnabled: true,
      sourceUrl: "https://artisancocoa.example.com/products/pastry-cake-flour",
    },
    {
      name: "Dutch-Processed Cocoa Powder 22/24%",
      slug: "dutch-processed-cocoa-powder",
      categoryId: catChoc.id,
      brandId: brandCallebaut.id,
      description: "Rich dark alkalized cocoa powder for chocolate cupcakes and sponge batter.",
      intendedUses: ["cupcakes", "brownies", "chocolate batter"],
      sku: "AC-COCOA-1KG",
      packLabel: "1 kg Tin",
      packUnit: UnitOfMeasure.KG,
      packQuantity: 1,
      baseUnit: UnitOfMeasure.KG,
      baseQuantityPerPack: 1,
      isConversionVerified: true,
      price: 18.9,
      availableQty: 35,
      reorderThreshold: 8,
      unit: UnitOfMeasure.KG,
      freshness: StockFreshness.VERIFIED,
      approvalStatus: ProductApprovalStatus.APPROVED,
      isEnabled: true,
      sourceUrl: "https://artisancocoa.example.com/products/dutch-cocoa-powder",
    },
    {
      name: "Cultured Pastry Butter Block",
      slug: "cultured-pastry-butter-block",
      categoryId: catDairy.id,
      brandId: brandElleVire.id,
      description: "82% butterfat European cultured butter for frostings and cupcake batters.",
      intendedUses: ["buttercream", "cupcakes", "croissants"],
      sku: "AC-BUTTER-1KG",
      packLabel: "1 kg Block",
      packUnit: UnitOfMeasure.KG,
      packQuantity: 1,
      baseUnit: UnitOfMeasure.KG,
      baseQuantityPerPack: 1,
      isConversionVerified: true,
      price: 11.5,
      availableQty: 50,
      reorderThreshold: 12,
      unit: UnitOfMeasure.KG,
      freshness: StockFreshness.VERIFIED,
      approvalStatus: ProductApprovalStatus.APPROVED,
      isEnabled: true,
      sourceUrl: "https://artisancocoa.example.com/products/cultured-butter-block",
    },
    {
      name: "Caster Sugar Fine Bakers Grade",
      slug: "caster-sugar-fine-bakers",
      categoryId: catFlour.id,
      brandId: null,
      description: "Superfine crystal sugar that dissolves rapidly in meringues and cupcake batters.",
      intendedUses: ["cupcakes", "meringue", "frosting"],
      sku: "AC-SUGAR-2KG",
      packLabel: "2 kg Bag",
      packUnit: UnitOfMeasure.KG,
      packQuantity: 2,
      baseUnit: UnitOfMeasure.KG,
      baseQuantityPerPack: 2,
      isConversionVerified: true,
      price: 4.8,
      availableQty: 90,
      reorderThreshold: 20,
      unit: UnitOfMeasure.PACK,
      freshness: StockFreshness.VERIFIED,
      approvalStatus: ProductApprovalStatus.APPROVED,
      isEnabled: true,
      sourceUrl: "https://artisancocoa.example.com/products/caster-sugar-2kg",
    },
    {
      name: "Extracted Organic Almond Meal (Pending Review)",
      slug: "extracted-organic-almond-meal",
      categoryId: catFlour.id,
      brandId: null,
      description: "Blanched finely ground almond flour extracted from supplier website crawl.",
      intendedUses: ["macarons", "frangipane"],
      sku: "AC-ALMOND-PENDING",
      packLabel: "1 kg Pouch",
      packUnit: UnitOfMeasure.KG,
      packQuantity: 1,
      baseUnit: UnitOfMeasure.KG,
      baseQuantityPerPack: 1,
      isConversionVerified: true,
      price: 16.5,
      availableQty: 0,
      reorderThreshold: 0,
      unit: UnitOfMeasure.PACK,
      freshness: StockFreshness.UNVERIFIED,
      approvalStatus: ProductApprovalStatus.PENDING_REVIEW,
      isEnabled: false,
      sourceUrl: "https://artisancocoa.example.com/products/organic-almond-meal",
    },
  ];

  for (const item of productsA) {
    const prod = await prisma.product.upsert({
      where: { supplierId_slug: { supplierId: supplierA.id, slug: item.slug } },
      update: {},
      create: {
        supplierId: supplierA.id,
        categoryId: item.categoryId,
        brandId: item.brandId,
        name: item.name,
        slug: item.slug,
        description: item.description,
        intendedUses: item.intendedUses,
        sourceUrl: item.sourceUrl,
        pageTitle: item.name,
        extractedAt: new Date(),
        crawlStatus: "SEEDED",
        approvalStatus: item.approvalStatus,
        isEnabled: item.isEnabled,
      },
    });

    const variant = await prisma.productVariant.upsert({
      where: { supplierId_sku: { supplierId: supplierA.id, sku: item.sku } },
      update: {},
      create: {
        supplierId: supplierA.id,
        productId: prod.id,
        sku: item.sku,
        name: item.packLabel,
      },
    });

    const pack = await prisma.productPackSize.create({
      data: {
        supplierId: supplierA.id,
        variantId: variant.id,
        label: item.packLabel,
        packUnit: item.packUnit,
        packQuantity: item.packQuantity,
        baseUnit: item.baseUnit,
        baseQuantityPerPack: item.baseQuantityPerPack,
        isConversionVerified: item.isConversionVerified,
        isDefault: true,
      },
    });

    await prisma.supplierPrice.create({
      data: {
        supplierId: supplierA.id,
        variantId: variant.id,
        packSizeId: pack.id,
        publishedPrice: item.price,
        currency: "USD",
      },
    });

    const inv = await prisma.inventory.upsert({
      where: { supplierId_variantId: { supplierId: supplierA.id, variantId: variant.id } },
      update: {},
      create: {
        supplierId: supplierA.id,
        variantId: variant.id,
        sku: item.sku,
        availableQty: item.availableQty,
        reservedQty: 0,
        incomingQty: 10,
        reorderThreshold: item.reorderThreshold,
        unit: item.unit,
        source: InventorySourceType.MANUAL,
        freshness: item.freshness,
        lastUpdatedAt: new Date(),
      },
    });

    await prisma.inventoryMovement.create({
      data: {
        supplierId: supplierA.id,
        inventoryId: inv.id,
        variantId: variant.id,
        type: MovementType.ADJUSTMENT,
        source: InventorySourceType.MANUAL,
        quantityDelta: item.availableQty,
        previousAvailable: 0,
        newAvailable: item.availableQty,
        actorUserId: supplierAOwner.id,
        reason: "Initial seed stock",
      },
    });

    if (item.isEnabled) {
      await prisma.knowledgeChunk.create({
        data: {
          supplierId: supplierA.id,
          productId: prod.id,
          sourceType: "PRODUCT",
          title: item.name,
          content: `${item.name}. ${item.description} Pack size: ${item.packLabel}. Published price: $${item.price}. Intended uses: ${item.intendedUses.join(", ")}.`,
        },
      });
    }
  }

  // Customer for Supplier A
  const custAUser = await prisma.user.upsert({
    where: { email: "buyer@sweetcrumb.demo" },
    update: {},
    create: {
      email: "buyer@sweetcrumb.demo",
      name: "Elena Brooks",
      passwordHash: hashPassword("CustomerA123!"),
      role: UserRole.BAKERY_CUSTOMER,
    },
  });

  const custA = await prisma.bakeryCustomer.upsert({
    where: { supplierId_email: { supplierId: supplierA.id, email: "buyer@sweetcrumb.demo" } },
    update: {},
    create: {
      supplierId: supplierA.id,
      userId: custAUser.id,
      bakeryName: "Sweet Crumb Patisserie",
      contactName: "Elena Brooks",
      email: "buyer@sweetcrumb.demo",
      phone: "+1-555-0199",
      deliveryAddress: "88 Hawthorne Blvd, Portland, OR",
    },
  });

  // Sample Enquiry & Order for Supplier A
  const enqA = await prisma.enquiry.upsert({
    where: { supplierId_enquiryNumber: { supplierId: supplierA.id, enquiryNumber: "ENQ-A-1001" } },
    update: {},
    create: {
      supplierId: supplierA.id,
      customerId: custA.id,
      enquiryNumber: "ENQ-A-1001",
      status: EnquiryStatus.SUBMITTED,
      items: [
        {
          sku: "AC-CHOC-70-2500",
          productName: "Dark Couverture Chocolate 70% (Coating Grade)",
          quantityPacks: 2,
          publishedPrice: 44.5,
          lineTotal: 89.0,
        },
      ],
      estimatedTotal: 89.0,
      deliveryRequirements: "Morning dock delivery before 9 AM",
      customerConfirmedAt: new Date(),
    },
  });

  await prisma.order.upsert({
    where: { supplierId_orderNumber: { supplierId: supplierA.id, orderNumber: "ORD-A-2001" } },
    update: {},
    create: {
      supplierId: supplierA.id,
      customerId: custA.id,
      enquiryId: enqA.id,
      orderNumber: "ORD-A-2001",
      status: OrderStatus.PENDING_SUPPLIER_CONFIRMATION,
      estimatedTotal: 89.0,
      deliveryDetails: { address: "88 Hawthorne Blvd, Portland, OR" },
      customerApprovedAt: new Date(),
    },
  });

  // 3. Supplier B: Golden Grain Wholesale (STRICTLY ISOLATED SECOND TENANT)
  const supplierBOwner = await prisma.user.upsert({
    where: { email: "owner@goldengrain.demo" },
    update: {},
    create: {
      email: "owner@goldengrain.demo",
      name: "Marcus Sterling",
      passwordHash: hashPassword("SupplierB123!"),
      role: UserRole.SUPPLIER_OWNER,
    },
  });

  const supplierB = await prisma.supplier.upsert({
    where: { slug: "golden-grain" },
    update: {},
    create: {
      slug: "golden-grain",
      businessName: "Golden Grain Wholesale",
      ownerName: "Marcus Sterling",
      contactEmail: "sales@goldengrain.demo",
      contactPhone: "+1-555-0202",
      description: "Commercial bread flours, specialty glazes, and bulk dairy products.",
      websiteUrl: "https://goldengrain.example.com",
      city: "Seattle",
      country: "USA",
      chatbotName: "Golden Grain AI Assistant",
      chatbotGreeting: "Hello from Golden Grain Wholesale! How can we supply your bakery today?",
      chatbotInstructions: "Only discuss Golden Grain Wholesale items and Seattle regional delivery.",
    },
  });

  await prisma.supplierMembership.upsert({
    where: { supplierId_userId: { supplierId: supplierB.id, userId: supplierBOwner.id } },
    update: {},
    create: { supplierId: supplierB.id, userId: supplierBOwner.id, role: UserRole.SUPPLIER_OWNER },
  });

  const prodB = await prisma.product.upsert({
    where: { supplierId_slug: { supplierId: supplierB.id, slug: "secret-tenant-b-organic-rye" } },
    update: {},
    create: {
      supplierId: supplierB.id,
      name: "Golden Grain Organic Dark Rye Flour",
      slug: "secret-tenant-b-organic-rye",
      description: "Supplier B exclusive stone-milled organic dark rye flour.",
      intendedUses: ["sourdough", "rye bread"],
      approvalStatus: ProductApprovalStatus.APPROVED,
      isEnabled: true,
    },
  });

  const varB = await prisma.productVariant.upsert({
    where: { supplierId_sku: { supplierId: supplierB.id, sku: "GG-RYE-25KG" } },
    update: {},
    create: {
      supplierId: supplierB.id,
      productId: prodB.id,
      sku: "GG-RYE-25KG",
      name: "25 kg Sack",
    },
  });

  await prisma.productPackSize.create({
    data: {
      supplierId: supplierB.id,
      variantId: varB.id,
      label: "25 kg Sack",
      packUnit: UnitOfMeasure.KG,
      packQuantity: 25,
      baseUnit: UnitOfMeasure.KG,
      baseQuantityPerPack: 25,
      isConversionVerified: true,
      isDefault: true,
    },
  });

  await prisma.supplierPrice.create({
    data: {
      supplierId: supplierB.id,
      variantId: varB.id,
      publishedPrice: 36.0,
    },
  });

  await prisma.inventory.upsert({
    where: { supplierId_variantId: { supplierId: supplierB.id, variantId: varB.id } },
    update: {},
    create: {
      supplierId: supplierB.id,
      variantId: varB.id,
      sku: "GG-RYE-25KG",
      availableQty: 80,
      unit: UnitOfMeasure.KG,
      source: InventorySourceType.MANUAL,
      freshness: StockFreshness.VERIFIED,
    },
  });

  await prisma.knowledgeChunk.create({
    data: {
      supplierId: supplierB.id,
      productId: prodB.id,
      sourceType: "PRODUCT",
      title: "Golden Grain Organic Dark Rye Flour",
      content: "Tenant B confidential product: Golden Grain Organic Dark Rye Flour 25 kg Sack $36.00.",
    },
  });

  await prisma.auditLog.create({
    data: {
      supplierId: supplierA.id,
      actorUserId: adminUser.id,
      actorRole: UserRole.PLATFORM_ADMIN,
      action: "SEED_INITIALIZED",
      resourceType: "Platform",
      details: { suppliersSeeded: ["artisan-cocoa", "golden-grain"] },
    },
  });

  console.log("Seed completed successfully.");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
