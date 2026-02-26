import type { ScrapePageResult } from "@/lib/scraper";

export type EnrichmentInsights = {
  summary: string;
  whatTheyDo: string[];
  keywords: string[];
  derivedSignals: {
    careersPageExists: boolean;
    recentBlogPost: boolean;
    changelogPresent: boolean;
    hiringSignals: boolean;
  };
};

type EnrichmentLLMResult = {
  insights: EnrichmentInsights;
  provider: "openai" | "anthropic" | "heuristic";
};

const OPENAI_DEFAULT_MODEL = "gpt-4o-mini";
const ANTHROPIC_DEFAULT_MODEL = "claude-3-5-haiku-latest";
const LLM_TIMEOUT_MS = 25000;

function cleanText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function truncate(value: string, maxLength: number) {
  if (value.length <= maxLength) return value;
  return value.slice(0, maxLength);
}

function buildContext(companyName: string, pages: ScrapePageResult[]) {
  const okPages = pages.filter((page) => page.ok && page.rawContent);
  return okPages
    .map((page) => {
      const snippet = truncate(cleanText(page.rawContent || ""), 7000);
      return `SOURCE: ${page.source}\nURL: ${page.targetUrl}\nCONTENT:\n${snippet}`;
    })
    .join("\n\n---\n\n")
    .slice(0, 24000);
}

function parseJSON<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function signalFromContent(pages: ScrapePageResult[], pattern: RegExp) {
  return pages.some((page) => page.ok && pattern.test((page.rawContent || "").toLowerCase()));
}

function heuristicInsights(companyName: string, pages: ScrapePageResult[]): EnrichmentInsights {
  const websitePage = pages.find((page) => page.source === "website" && page.ok);
  const text = cleanText(websitePage?.rawContent || "");
  const sentence = text.split(/[.!?]/).map((item) => item.trim()).filter(Boolean);
  const summaryParts = sentence.slice(0, 2);

  const tokenCounts = new Map<string, number>();
  text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 4 && !["their", "about", "which", "these", "those", "there"].includes(token))
    .forEach((token) => tokenCounts.set(token, (tokenCounts.get(token) || 0) + 1));

  const keywords = Array.from(tokenCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([token]) => token);

  const careersPageExists = pages.some((page) => page.source === "careers" && page.ok);
  const hiringSignals = signalFromContent(pages, /\b(job|hiring|open role|careers|apply)\b/);
  const changelogPresent = signalFromContent(pages, /\b(changelog|release notes|what s new)\b/);
  const recentBlogPost = signalFromContent(pages, /\b(2026|2025|this month|last month|january|february|march|april|may|june|july|august|september|october|november|december)\b/);

  return {
    summary: summaryParts.length > 0 ? summaryParts.join(". ") : `${companyName} website content was scraped for enrichment.`,
    whatTheyDo: [
      "Operates a product/company website with public positioning content",
      careersPageExists ? "Has a discoverable careers presence" : "No accessible careers page found during crawl",
      changelogPresent ? "Mentions release or changelog activity" : "No clear changelog signal detected"
    ],
    keywords: keywords.length > 0 ? keywords : ["startup", "platform", "company"],
    derivedSignals: {
      careersPageExists,
      recentBlogPost,
      changelogPresent,
      hiringSignals
    }
  };
}

function validateInsights(value: unknown): EnrichmentInsights | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Record<string, unknown>;
  const summary = typeof candidate.summary === "string" ? candidate.summary : null;
  const whatTheyDo = Array.isArray(candidate.whatTheyDo) ? candidate.whatTheyDo.filter((item): item is string => typeof item === "string") : [];
  const keywords = Array.isArray(candidate.keywords) ? candidate.keywords.filter((item): item is string => typeof item === "string") : [];
  const signals = candidate.derivedSignals as Record<string, unknown> | undefined;

  if (!summary || !signals) return null;
  return {
    summary,
    whatTheyDo: whatTheyDo.slice(0, 6),
    keywords: keywords.slice(0, 10),
    derivedSignals: {
      careersPageExists: Boolean(signals.careersPageExists),
      recentBlogPost: Boolean(signals.recentBlogPost),
      changelogPresent: Boolean(signals.changelogPresent),
      hiringSignals: Boolean(signals.hiringSignals)
    }
  };
}

async function callOpenAI(companyName: string, pages: ScrapePageResult[]): Promise<EnrichmentInsights | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);
  const context = buildContext(companyName, pages);
  if (!context) return null;

  const prompt = `Extract structured company enrichment for ${companyName}. Return JSON only with keys:
summary (string, 1-2 sentences),
whatTheyDo (array of 3-6 bullets),
keywords (array of 5-10 keywords),
derivedSignals (object with booleans careersPageExists, recentBlogPost, changelogPresent, hiringSignals).`;

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || OPENAI_DEFAULT_MODEL,
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "You are a precise analyst. Output valid JSON only." },
          { role: "user", content: `${prompt}\n\n${context}` }
        ]
      }),
      signal: controller.signal
    });

    if (!response.ok) return null;

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) return null;

    const parsed = parseJSON<EnrichmentInsights>(content);
    return validateInsights(parsed);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function callAnthropic(companyName: string, pages: ScrapePageResult[]): Promise<EnrichmentInsights | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);
  const context = buildContext(companyName, pages);
  if (!context) return null;

  const prompt = `Extract structured company enrichment for ${companyName}. Return JSON only with keys:
summary (string, 1-2 sentences),
whatTheyDo (array of 3-6 bullets),
keywords (array of 5-10 keywords),
derivedSignals (object with booleans careersPageExists, recentBlogPost, changelogPresent, hiringSignals).\n\n${context}`;

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || ANTHROPIC_DEFAULT_MODEL,
        max_tokens: 800,
        temperature: 0.1,
        messages: [{ role: "user", content: prompt }]
      }),
      signal: controller.signal
    });

    if (!response.ok) return null;

    const payload = (await response.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const contentText = payload.content?.find((item) => item.type === "text")?.text;
    if (!contentText) return null;

    const parsed = parseJSON<EnrichmentInsights>(contentText);
    return validateInsights(parsed);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function extractInsightsWithLLM(companyName: string, pages: ScrapePageResult[]): Promise<EnrichmentLLMResult> {
  const openAIResult = await callOpenAI(companyName, pages);
  if (openAIResult) return { insights: openAIResult, provider: "openai" };

  const anthropicResult = await callAnthropic(companyName, pages);
  if (anthropicResult) return { insights: anthropicResult, provider: "anthropic" };

  return { insights: heuristicInsights(companyName, pages), provider: "heuristic" };
}
