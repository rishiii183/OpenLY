import { z } from "zod";
import { getCached, setCached } from "./cache";
import { getConfig, type AiProviderName } from "./env";
import {
  buildHeuristicBrief,
  buildIssueFromRaw,
  extractFileHintsFromText,
  type RawGithubIssue,
} from "./readiness";
import type { Difficulty, Issue, IssueComment, ReadinessFactor } from "./types";

const BriefSchema = z.object({
  problem: z.string().min(10),
  task: z.string().min(10),
  investigate: z.array(z.string().min(2)).min(2).max(5),
  success: z.string().min(10),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]),
  evidence: z.string().min(8),
  factorAdjustments: z
    .object({
      clarity: z.number().min(0).max(100).optional(),
      repro: z.number().min(0).max(100).optional(),
      scope: z.number().min(0).max(100).optional(),
      activity: z.number().min(0).max(100).optional(),
    })
    .optional(),
});

type BriefPayload = z.infer<typeof BriefSchema>;

function selectCandidateFiles(title: string, body: string, repoFiles: string[]): string[] {
  if (repoFiles.length === 0) return [];
  const text = `${title} ${body}`.toLowerCase();
  const keywords = Array.from(
    new Set(
      text
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 3 && !["the", "and", "for", "with", "that", "this", "from", "when"].includes(w)),
    ),
  ).slice(0, 20);

  const scored = repoFiles.map((filePath) => {
    const lower = filePath.toLowerCase();
    let score = 0;
    for (const kw of keywords) {
      if (lower.includes(kw)) score += 2;
    }
    if (lower.includes("readme") || lower.includes("contributing")) score += 1;
    if (lower.includes("test")) score += 0.5;
    return { filePath, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 60)
    .map((s) => s.filePath);
}

function buildPrompt(
  slug: string,
  issue: RawGithubIssue,
  comments: IssueComment[],
  candidateFiles: string[],
): string {
  const commentText =
    comments.length > 0
      ? comments
          .slice(0, 6)
          .map((c) => `@${c.author} (${c.authorAssociation || "user"}): ${c.body.slice(0, 400)}`)
          .join("\n---\n")
      : "No comments yet.";

  const filesText =
    candidateFiles.length > 0 ? candidateFiles.join("\n") : "Repository tree unavailable.";

  return `You are OpenLY, an assistant helping open-source contributors understand GitHub issues before writing code.
Return ONLY valid JSON matching this schema:
{
  "problem": "1-2 plain-English sentences explaining what is broken or missing.",
  "task": "1-2 concrete sentences explaining what needs to be changed.",
  "investigate": ["3 to 4 specific file paths or areas to inspect first"],
  "success": "1-2 sentences defining what a successful PR looks like.",
  "difficulty": "Beginner" | "Intermediate" | "Advanced",
  "evidence": "1 short sentence explaining why this difficulty/readiness estimate fits (mentioning uncertainty if any).",
  "factorAdjustments": { "clarity": 0-100, "repro": 0-100, "scope": 0-100, "activity": 0-100 }
}

Rules:
- Only cite file paths in "investigate" that appear in the Candidate Files list below (or general module areas if none match).
- Mark assumptions clearly inside "evidence".
- Keep every field concise and practical for a developer.

Repository: ${slug}
Issue #${issue.number}: ${issue.title}
Labels: ${issue.labels.map((l) => (typeof l === "string" ? l : l.name ?? "")).join(", ") || "none"}

Issue Body:
${(issue.body ?? "").slice(0, 2500) || "(empty)"}

Recent Comments:
${commentText}

Candidate Repository Files:
${filesText}`;
}

function parseJsonFromLlm(rawText: string): BriefPayload | null {
  const trimmed = rawText.trim();
  const unfenced = trimmed
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(unfenced);
    const validated = BriefSchema.safeParse(parsed);
    return validated.success ? validated.data : null;
  } catch {
    const start = unfenced.indexOf("{");
    const end = unfenced.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(unfenced.slice(start, end + 1));
        const validated = BriefSchema.safeParse(parsed);
        return validated.success ? validated.data : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callLlmProvider(
  provider: AiProviderName,
  prompt: string,
): Promise<{ payload: BriefPayload; provider: AiProviderName } | null> {
  const cfg = getConfig();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    if (provider === "gemini" && cfg.geminiApiKey) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.geminiModel)}:generateContent?key=${encodeURIComponent(cfg.geminiApiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      const payload = parseJsonFromLlm(text);
      return payload ? { payload, provider: "gemini" } : null;
    }

    if (provider === "openai" && cfg.openaiApiKey) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cfg.openaiApiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: cfg.openaiModel,
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content ?? "";
      const payload = parseJsonFromLlm(text);
      return payload ? { payload, provider: "openai" } : null;
    }

    if (provider === "anthropic" && cfg.anthropicApiKey) {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": cfg.anthropicApiKey,
          "anthropic-version": "2023-06-01",
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: cfg.anthropicModel,
          max_tokens: 900,
          temperature: 0.2,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      const text = data.content?.find((c) => c.type === "text")?.text ?? "";
      const payload = parseJsonFromLlm(text);
      return payload ? { payload, provider: "anthropic" } : null;
    }

    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function mergeFactors(
  base: ReadinessFactor[],
  adj?: BriefPayload["factorAdjustments"],
): { factors: ReadinessFactor[]; readiness: number } {
  if (!adj) {
    const readiness = Math.round(
      base[0].value * 0.28 + base[1].value * 0.24 + base[2].value * 0.28 + base[3].value * 0.2,
    );
    return { factors: base, readiness };
  }
  const blend = (a: number, b?: number) =>
    typeof b === "number" ? Math.round(a * 0.45 + b * 0.55) : a;
  const factors: ReadinessFactor[] = [
    { label: "Problem clarity", value: blend(base[0].value, adj.clarity) },
    { label: "Reproducibility", value: blend(base[1].value, adj.repro) },
    { label: "Scope control", value: blend(base[2].value, adj.scope) },
    { label: "Maintainer activity", value: blend(base[3].value, adj.activity) },
  ];
  const readiness = Math.round(
    factors[0].value * 0.28 +
      factors[1].value * 0.24 +
      factors[2].value * 0.28 +
      factors[3].value * 0.2,
  );
  return { factors, readiness };
}

export async function generateIssueBrief(params: {
  slug: string;
  rawIssue: RawGithubIssue;
  comments: IssueComment[];
  repoFiles: string[];
  linkedPrCount?: number;
}): Promise<Issue> {
  const { slug, rawIssue, comments, repoFiles, linkedPrCount = 0 } = params;
  const cacheKey = `brief:${slug.toLowerCase()}#${rawIssue.number}`;
  const cached = getCached<Issue>(cacheKey);
  if (cached) return cached;

  const baseIssue = buildIssueFromRaw(rawIssue, slug, repoFiles);
  const cfg = getConfig();

  const candidateFiles = selectCandidateFiles(rawIssue.title, rawIssue.body ?? "", repoFiles);
  const directHints = extractFileHintsFromText(
    `${rawIssue.title}\n${rawIssue.body ?? ""}\n${comments.map((c) => c.body).join("\n")}`,
    repoFiles,
  );

  let enriched: Issue = {
    ...baseIssue,
    linkedPrCount,
  };

  if (cfg.activeAiProvider !== "heuristic") {
    const prompt = buildPrompt(slug, rawIssue, comments, candidateFiles);
    const llmResult = await callLlmProvider(cfg.activeAiProvider, prompt);
    if (llmResult) {
      const { payload, provider } = llmResult;
      const { factors, readiness } = mergeFactors(baseIssue.factors, payload.factorAdjustments);
      enriched = {
        ...enriched,
        problem: payload.problem,
        task: payload.task,
        investigate: payload.investigate.length > 0 ? payload.investigate : enriched.investigate,
        success: payload.success,
        difficulty: payload.difficulty as Difficulty,
        evidence: payload.evidence,
        factors,
        readiness,
        aiGenerated: true,
        aiProvider: provider,
      };
      setCached(cacheKey, enriched, 1800);
      return enriched;
    }
  }

  // Fallback: enhanced heuristic brief incorporating comment hints & verified repo paths
  const fallback = buildHeuristicBrief(rawIssue, slug, repoFiles);
  const mergedHints = Array.from(new Set([...directHints, ...fallback.investigate])).slice(0, 4);
  const prNote =
    linkedPrCount > 0
      ? ` Note: ${linkedPrCount} linked pull request(s) already reference this issue.`
      : "";

  enriched = {
    ...enriched,
    ...fallback,
    investigate: mergedHints,
    evidence: `${fallback.evidence}${prNote}`,
    aiGenerated: false,
    aiProvider: "heuristic",
  };

  setCached(cacheKey, enriched, 900);
  return enriched;
}
