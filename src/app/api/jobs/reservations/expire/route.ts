import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/security/http";
import { SecurityError } from "@/lib/security/tenant";
import { releaseExpiredReservations } from "@/lib/services/reservations";

export async function POST(req: NextRequest) {
  try {
    const secret = process.env.CRON_SECRET || process.env.AUTH_SECRET;
    const provided = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!secret || provided !== secret) {
      throw new SecurityError("Unauthorized reservation expiry job.", 401, "UNAUTHENTICATED");
    }
    const released = await releaseExpiredReservations();
    return NextResponse.json({ released });
  } catch (error) {
    return handleApiError(error);
  }
}
