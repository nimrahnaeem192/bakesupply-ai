import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  clearSessionCookie,
  getCurrentSession,
  SESSION_COOKIE_NAME,
} from "@/lib/security/session";
import { recordAuditLog } from "@/lib/security/audit";

export async function POST() {
  const session = await getCurrentSession();
  if (session) {
    await prisma.session.deleteMany({ where: { id: session.sessionId } }).catch(() => null);
    await recordAuditLog({
      supplierId: session.activeSupplierId,
      actorUserId: session.userId,
      actorRole: session.role,
      action: "USER_LOGOUT",
      resourceType: "Session",
      resourceId: session.sessionId,
    });
  }
  const cookieStore = await cookies();
  if (cookieStore.get(SESSION_COOKIE_NAME)) {
    await clearSessionCookie();
  }
  return NextResponse.json({ success: true });
}
