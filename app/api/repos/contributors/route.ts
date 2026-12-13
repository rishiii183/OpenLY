import { NextResponse } from "next/server";
import { z } from "zod";
import {
  fetchContributionGuidelines,
  fetchRepoContributors,
  GitHubApiError,
} from "@/lib/github";

export const dynamic = "force-dynamic";

const RequestSchema = z.object({
  slug: z.string().trim().min(1),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Repository slug is required." }, { status: 400 });
    }

    const [contributors, guidelines] = await Promise.all([
      fetchRepoContributors(parsed.data.slug).catch(() => []),
      fetchContributionGuidelines(parsed.data.slug).catch(() => null),
    ]);

    return NextResponse.json({ contributors, guidelines });
  } catch (err) {
    if (err instanceof GitHubApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Failed to load contributors.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
