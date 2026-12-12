import { describe, expect, it } from "vitest";
import { UserRole } from "@prisma/client";
import { hashPassword, verifyPassword } from "@/lib/security/password";
import {
  signSessionToken,
  verifySignedSessionToken,
} from "@/lib/security/session";
import {
  assertHasRole,
  assertRecordBelongsToTenant,
  assertTenantAccess,
  resolveAuthorizedSupplierId,
  SecurityError,
} from "@/lib/security/tenant";
import { isPrivateOrReservedIp, validateSafeExternalUrl } from "@/lib/security/ssrf";
import { supplierOnboardingSchema, productCreateSchema } from "@/lib/validation/schemas";
import type { AuthenticatedSession } from "@/lib/security/session";

const supplierASession: AuthenticatedSession = {
  sessionId: "sess_a",
  userId: "user_a",
  email: "owner@artisancocoa.demo",
  name: "Clara Vance",
  role: UserRole.SUPPLIER_OWNER,
  activeSupplierId: "supplier_a",
  memberships: [
    {
      supplierId: "supplier_a",
      role: UserRole.SUPPLIER_OWNER,
      supplierSlug: "artisan-cocoa",
      businessName: "Artisan Flour & Cocoa Co.",
    },
  ],
  customerProfiles: [],
};

const customerASession: AuthenticatedSession = {
  sessionId: "sess_cust_a",
  userId: "user_cust_a",
  email: "buyer@sweetcrumb.demo",
  name: "Elena Brooks",
  role: UserRole.BAKERY_CUSTOMER,
  activeSupplierId: "supplier_a",
  memberships: [],
  customerProfiles: [
    {
      id: "cust_a",
      supplierId: "supplier_a",
      bakeryName: "Sweet Crumb Patisserie",
      supplierSlug: "artisan-cocoa",
    },
  ],
};

describe("Authentication & Session Security", () => {
  it("hashes and verifies passwords using salted scrypt", () => {
    const hash = hashPassword("SupplierA123!");
    expect(hash).toMatch(/^scrypt:/);
    expect(verifyPassword("SupplierA123!", hash)).toBe(true);
    expect(verifyPassword("WrongPassword", hash)).toBe(false);
  });

  it("signs, verifies, and rejects tampered or expired session tokens", () => {
    const valid = signSessionToken({
      sessionId: "s1",
      userId: "u1",
      role: UserRole.SUPPLIER_OWNER,
      activeSupplierId: "sup1",
      exp: Date.now() + 60_000,
    });
    expect(verifySignedSessionToken(valid)?.userId).toBe("u1");

    const tampered = valid.slice(0, -3) + "xxx";
    expect(verifySignedSessionToken(tampered)).toBeNull();

    const expired = signSessionToken({
      sessionId: "s1",
      userId: "u1",
      role: UserRole.SUPPLIER_OWNER,
      activeSupplierId: "sup1",
      exp: Date.now() - 1000,
    });
    expect(verifySignedSessionToken(expired)).toBeNull();
  });
});

describe("RBAC & Cross-Tenant Isolation", () => {
  it("enforces role permissions", () => {
    expect(() =>
      assertHasRole(customerASession, [UserRole.SUPPLIER_OWNER, UserRole.SUPPLIER_STAFF])
    ).toThrow(SecurityError);
  });

  it("allows Supplier A access to own tenant and blocks access to Supplier B", () => {
    expect(assertTenantAccess(supplierASession, "supplier_a")).toBe("supplier_a");
    expect(() => assertTenantAccess(supplierASession, "supplier_b")).toThrowError(
      /Cross-tenant access denied/
    );
  });

  it("blocks ID/query-param manipulation via resolveAuthorizedSupplierId", () => {
    expect(resolveAuthorizedSupplierId(supplierASession, null)).toBe("supplier_a");
    expect(() =>
      resolveAuthorizedSupplierId(supplierASession, "supplier_b")
    ).toThrowError(/Cross-tenant access denied/);
  });

  it("blocks Customer A from accessing Supplier B portal or records", () => {
    expect(
      assertTenantAccess(customerASession, "supplier_a", { allowCustomer: true })
    ).toBe("supplier_a");
    expect(() =>
      assertTenantAccess(customerASession, "supplier_b", { allowCustomer: true })
    ).toThrowError(/Cross-tenant access denied/);
  });

  it("blocks accessing a database record owned by another tenant", () => {
    const recordOwnedByB = { id: "prod_b1", supplierId: "supplier_b" };
    expect(() =>
      assertRecordBelongsToTenant(recordOwnedByB, "supplier_a", "Product")
    ).toThrowError(/Cross-tenant access denied/);
  });
});

describe("SSRF Protection & Zod Input Validation", () => {
  it("blocks private/loopback/metadata IPs and localhost URLs", async () => {
    expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("10.0.1.5")).toBe(true);
    expect(isPrivateOrReservedIp("169.254.169.254")).toBe(true);
    expect(isPrivateOrReservedIp("192.168.1.10")).toBe(true);
    expect(isPrivateOrReservedIp("8.8.8.8")).toBe(false);

    const local = await validateSafeExternalUrl("http://localhost:3000/admin", { skipDnsLookup: true });
    expect(local.valid).toBe(false);

    const metadata = await validateSafeExternalUrl("http://169.254.169.254/latest/meta-data", {
      skipDnsLookup: true,
    });
    expect(metadata.valid).toBe(false);

    const validPublic = await validateSafeExternalUrl("https://artisancocoa.example.com", {
      skipDnsLookup: true,
    });
    expect(validPublic.valid).toBe(true);
  });

  it("validates supplier onboarding and product schemas", () => {
    const bad = supplierOnboardingSchema.safeParse({
      businessName: "A",
      ownerName: "B",
      email: "not-an-email",
      password: "123",
    });
    expect(bad.success).toBe(false);

    const goodProd = productCreateSchema.safeParse({
      name: "Dark Couverture 70%",
      sku: "CHOC-70",
      packLabel: "2.5 kg Bag",
      packUnit: "KG",
      packQuantity: 2.5,
      publishedPrice: 44.5,
    });
    expect(goodProd.success).toBe(true);
  });
});
