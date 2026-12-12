import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isGeminiLiveConfigured } from "@/lib/services/gemini";
import { isOlostepLiveConfigured } from "@/lib/services/olostep";

export async function GET() {
  let databaseConnected = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    databaseConnected = true;
  } catch {
    databaseConnected = false;
  }

  return NextResponse.json({
    status: "ok",
    service: "BakeSupply AI",
    phase: 1,
    databaseConnected,
    integrations: {
      olostep: isOlostepLiveConfigured() ? "LIVE" : "MOCK_ADAPTER",
      gemini: isGeminiLiveConfigured() ? "LIVE" : "DETERMINISTIC_FALLBACK",
    },
  });
}
