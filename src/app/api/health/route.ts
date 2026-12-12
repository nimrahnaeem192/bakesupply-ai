import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isGeminiLiveConfigured } from "@/lib/services/gemini";
import { isGlmLiveConfigured } from "@/lib/services/glm";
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
    phase: 2,
    databaseConnected,
    integrations: {
      olostep: isOlostepLiveConfigured() ? "LIVE" : "MOCK_ADAPTER",
      glm: isGlmLiveConfigured() ? "LIVE" : "NOT_CONFIGURED",
      gemini: isGeminiLiveConfigured() ? "LIVE" : "DETERMINISTIC_FALLBACK",
    },
  });
}
