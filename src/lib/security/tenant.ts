import { UserRole } from "@prisma/client";
import { AuthenticatedSession, getCurrentSession } from "@/lib/security/session";

export class SecurityError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function requireSession(): Promise<AuthenticatedSession> {
  const session = await getCurrentSession();
  if (!session) {
    throw new SecurityError("Authentication required.", 401, "UNAUTHENTICATED");
  }
  return session;
}

export function assertHasRole(session: AuthenticatedSession, allowedRoles: UserRole[]): void {
  if (!allowedRoles.includes(session.role)) {
    throw new SecurityError("Insufficient role permissions.", 403, "FORBIDDEN_ROLE");
  }
}

/**
 * Enforces strict tenant isolation for supplier staff/owners and bakery customers.
 * Returns the authorized supplierId or throws SecurityError(403).
 */
export function assertTenantAccess(
  session: AuthenticatedSession,
  requestedSupplierId: string,
  options: { allowCustomer?: boolean; requireOwner?: boolean } = {}
): string {
  if (!requestedSupplierId) {
    throw new SecurityError("Tenant identifier is required.", 400, "MISSING_TENANT");
  }

  if (session.role === UserRole.PLATFORM_ADMIN) {
    return requestedSupplierId;
  }

  if (session.role === UserRole.SUPPLIER_OWNER || session.role === UserRole.SUPPLIER_STAFF) {
    const membership = session.memberships.find((m) => m.supplierId === requestedSupplierId);
    if (!membership) {
      throw new SecurityError(
        "Cross-tenant access denied: supplier workspace mismatch.",
        403,
        "TENANT_ISOLATION_VIOLATION"
      );
    }
    if (options.requireOwner && membership.role !== UserRole.SUPPLIER_OWNER) {
      throw new SecurityError("Supplier owner privileges required.", 403, "OWNER_REQUIRED");
    }
    return membership.supplierId;
  }

  if (session.role === UserRole.BAKERY_CUSTOMER && options.allowCustomer) {
    const customer = session.customerProfiles.find((c) => c.supplierId === requestedSupplierId);
    if (!customer) {
      throw new SecurityError(
        "Cross-tenant access denied: customer does not belong to this supplier.",
        403,
        "TENANT_ISOLATION_VIOLATION"
      );
    }
    return customer.supplierId;
  }

  throw new SecurityError("Access denied for this tenant resource.", 403, "TENANT_ACCESS_DENIED");
}

/**
 * Resolves the supplierId for an authenticated supplier user from an optional request parameter,
 * always verifying membership and blocking cross-tenant ID manipulation.
 */
export function resolveAuthorizedSupplierId(
  session: AuthenticatedSession,
  requestedSupplierId?: string | null,
  options: { allowCustomer?: boolean; requireOwner?: boolean } = {}
): string {
  if (requestedSupplierId) {
    return assertTenantAccess(session, requestedSupplierId, options);
  }

  if (session.activeSupplierId) {
    return assertTenantAccess(session, session.activeSupplierId, options);
  }

  const firstMembership = session.memberships[0];
  if (firstMembership) {
    return assertTenantAccess(session, firstMembership.supplierId, options);
  }

  if (options.allowCustomer && session.customerProfiles[0]) {
    return assertTenantAccess(session, session.customerProfiles[0].supplierId, options);
  }

  throw new SecurityError("No authorized supplier workspace found.", 403, "NO_TENANT_WORKSPACE");
}

/**
 * Verifies that a database record's supplierId strictly matches the authorized tenantId.
 */
export function assertRecordBelongsToTenant<T extends { supplierId: string }>(
  record: T | null | undefined,
  authorizedSupplierId: string,
  resourceLabel = "record"
): T {
  if (!record) {
    throw new SecurityError(`${resourceLabel} not found.`, 404, "NOT_FOUND");
  }
  if (record.supplierId !== authorizedSupplierId) {
    throw new SecurityError(
      `Cross-tenant access denied for ${resourceLabel}.`,
      403,
      "TENANT_ISOLATION_VIOLATION"
    );
  }
  return record;
}
