import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const SESSION_COOKIE_NAME = "bakesupply_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export interface SessionPayload {
  sessionId: string;
  userId: string;
  role: UserRole;
  activeSupplierId: string | null;
  exp: number;
}

export interface AuthenticatedSession {
  sessionId: string;
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  activeSupplierId: string | null;
  memberships: Array<{
    supplierId: string;
    role: UserRole;
    supplierSlug: string;
    businessName: string;
  }>;
  customerProfiles: Array<{
    id: string;
    supplierId: string;
    bakeryName: string;
    supplierSlug: string;
  }>;
}

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 16) {
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET environment variable must be set (min 16 chars) in production.");
  }
  return "dev-only-insecure-bakesupply-secret-change-me";
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function signSessionToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getAuthSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySignedSessionToken(token: string): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");

  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!decoded.sessionId || !decoded.userId || !decoded.role || !decoded.exp) {
      return null;
    }
    if (Date.now() > decoded.exp) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export async function createUserSession(params: {
  userId: string;
  role: UserRole;
  activeSupplierId: string | null;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawSecret = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  const dbSession = await prisma.session.create({
    data: {
      userId: params.userId,
      tokenHash: hashToken(rawSecret),
      expiresAt,
      ipAddress: params.ipAddress ?? null,
      userAgent: params.userAgent ?? null,
    },
  });

  const payload: SessionPayload = {
    sessionId: dbSession.id,
    userId: params.userId,
    role: params.role,
    activeSupplierId: params.activeSupplierId,
    exp: expiresAt.getTime(),
  };

  return {
    rawToken: signSessionToken(payload),
    expiresAt,
  };
}

export async function setSessionCookie(rawToken: string, expiresAt: Date): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentSession(): Promise<AuthenticatedSession | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const payload = verifySignedSessionToken(rawToken);
  if (!payload) return null;

  const dbSession = await prisma.session.findUnique({
    where: { id: payload.sessionId },
    include: {
      user: {
        include: {
          memberships: {
            where: { isActive: true },
            include: {
              supplier: {
                select: { id: true, slug: true, businessName: true, status: true },
              },
            },
          },
          customerProfiles: {
            where: { isActive: true },
            include: {
              supplier: {
                select: { id: true, slug: true, businessName: true },
              },
            },
          },
        },
      },
    },
  });

  if (!dbSession || dbSession.expiresAt < new Date() || !dbSession.user.isActive) {
    return null;
  }

  return {
    sessionId: dbSession.id,
    userId: dbSession.user.id,
    email: dbSession.user.email,
    name: dbSession.user.name,
    role: dbSession.user.role,
    activeSupplierId: payload.activeSupplierId,
    memberships: dbSession.user.memberships.map((m) => ({
      supplierId: m.supplierId,
      role: m.role,
      supplierSlug: m.supplier.slug,
      businessName: m.supplier.businessName,
    })),
    customerProfiles: dbSession.user.customerProfiles.map((c) => ({
      id: c.id,
      supplierId: c.supplierId,
      bakeryName: c.bakeryName,
      supplierSlug: c.supplier.slug,
    })),
  };
}
