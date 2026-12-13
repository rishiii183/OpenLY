export type AiProviderName = "gemini" | "openai" | "anthropic" | "heuristic";

export function getConfig() {
  const githubToken = process.env.GITHUB_TOKEN?.trim() || "";
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const openaiApiKey = process.env.OPENAI_API_KEY?.trim() || "";
  const anthropicApiKey = process.env.ANTHROPIC_API_KEY?.trim() || "";
  const ttlRaw = Number(process.env.OPENLY_CACHE_TTL ?? "900");

  let activeAiProvider: AiProviderName = "heuristic";
  if (geminiApiKey) activeAiProvider = "gemini";
  else if (openaiApiKey) activeAiProvider = "openai";
  else if (anthropicApiKey) activeAiProvider = "anthropic";

  return {
    githubToken,
    geminiApiKey,
    openaiApiKey,
    anthropicApiKey,
    geminiModel: process.env.OPENLY_GEMINI_MODEL?.trim() || "gemini-2.5-flash",
    openaiModel: process.env.OPENLY_OPENAI_MODEL?.trim() || "gpt-4o-mini",
    anthropicModel: process.env.OPENLY_ANTHROPIC_MODEL?.trim() || "claude-3-5-haiku-latest",
    activeAiProvider,
    cacheTtlSeconds: Number.isFinite(ttlRaw) && ttlRaw > 0 ? ttlRaw : 900,
  };
}
