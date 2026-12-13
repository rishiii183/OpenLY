import { NextResponse } from "next/server";
import { z } from "zod";
import { generateIssueBrief } from "@/lib/ai";
import { fetchIssueDetails, GitHubApiError, parseRepoSlug } from "@/lib/github";

export const dynamic = "force-dynamic";

const RequestSchema = z.object({
  slug: z.string().trim().min(1),
  issueNumber: z.number().int().positive(),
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

    const { slug } = parseRepoSlug(parsed.data.slug);
    const details = await fetchIssueDetails(slug, parsed.data.issueNumber);
    const issue = await generateIssueBrief({
      slug,
      rawIssue: details.issue,
      comments: details.comments,
      repoFiles: details.repoFiles,
      linkedPrCount: details.linkedPrCount,
    });

    return NextResponse.json({
      issue,
      comments: details.comments,
      linkedPrCount: details.linkedPrCount,
    });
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

    const message = err instanceof Error ? err.message : "Failed to generate issue brief.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
