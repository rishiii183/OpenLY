import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeGithubRepository, GitHubApiError } from "@/lib/github";

export const dynamic = "force-dynamic";

const RequestSchema = z.object({
  repoUrl: z.string().trim().min(1, "Please enter a GitHub repository URL or owner/name."),
  forceRefresh: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request body." },
        { status: 400 },
      );
    }

    const repo = await analyzeGithubRepository(parsed.data.repoUrl, Boolean(parsed.data.forceRefresh));
    return NextResponse.json({ repo });
  } catch (err) {
    if (err instanceof GitHubApiError) {
      return NextResponse.json(
        {
          error: err.message,
          rateLimitRemaining: err.rateLimitRemaining,
          resetAt: err.resetAt,
        },
        { status: err.status === 403 && err.rateLimitRemaining === 0 ? 429 : err.status },
      );
    }

    const message = err instanceof Error ? err.message : "Failed to analyze repository.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
