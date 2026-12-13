import { NextResponse } from "next/server";
import { cacheStats } from "@/lib/cache";
import { getConfig } from "@/lib/env";
import { checkGithubRateLimit } from "@/lib/github";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = getConfig();
  const github = await checkGithubRateLimit();

  return NextResponse.json({
    ok: true,
    service: "openly-backend",
    github,
    ai: {
      provider: cfg.activeAiProvider,
      configured: cfg.activeAiProvider !== "heuristic",
    },
    cache: cacheStats(),
    timestamp: new Date().toISOString(),
  });
}
