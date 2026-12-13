import { NextResponse } from "next/server";
import { z } from "zod";
import { GitHubApiError, matchGithubContributor } from "@/lib/github";

export const dynamic = "force-dynamic";

const RequestSchema = z.object({
  username: z.string().trim().min(1, "Enter a GitHub username."),
  repoLanguages: z.array(z.string()).default([]),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request." },
        { status: 400 },
      );
    }

    const match = await matchGithubContributor(parsed.data.username, parsed.data.repoLanguages);
    return NextResponse.json({ match });
  } catch (err) {
    if (err instanceof GitHubApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Failed to match contributor profile.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
