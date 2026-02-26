import { NextResponse } from "next/server";
import {
  checkRateLimit,
  getCachedEnrichment,
  setCachedEnrichment
} from "@/lib/enrichment-cache";
import { extractInsightsWithLLM, type EnrichmentInsights } from "@/lib/enrichment-llm";
import { scrapeCompanyPublicPages, type ScrapePageResult } from "@/lib/scraper";

type EnrichRequestBody = {
  companyId?: string;
  url?: string;
  companyName?: string;
  forceRefresh?: boolean;
};

type EnrichmentResponse = {
  companyId: string;
  companyName: string | null;
  url: string;
  cached: boolean;
  scrapedAt: string;
  pages: ScrapePageResult[];
  insights: EnrichmentInsights;
  sources: Array<{
    url: string;
    source: ScrapePageResult["source"];
    fetchedAt: string;
  }>;
  modelProvider: "openai" | "anthropic" | "heuristic";
};

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: EnrichRequestBody;

  try {
    body = (await request.json()) as EnrichRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const companyId = body.companyId?.trim();
  const url = body.url?.trim();
  const companyName = body.companyName?.trim() || null;
  const forceRefresh = Boolean(body.forceRefresh);
  if (!companyId || !url) {
    return NextResponse.json({ error: "`companyId` and `url` are required." }, { status: 400 });
  }

  try {
    new URL(url);
  } catch {
    return NextResponse.json({ error: "`url` must be a valid absolute URL." }, { status: 400 });
  }

  const cached = getCachedEnrichment<EnrichmentResponse>(companyId);
  if (cached && !forceRefresh) {
    return NextResponse.json({ ...cached, cached: true }, { status: 200 });
  }

  const rateLimit = checkRateLimit(companyId);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: "Rate limit exceeded. Max 1 enrichment request per company every 30 seconds.",
        retryAfterMs: rateLimit.retryAfterMs
      },
      {
        status: 429,
        headers: { "Retry-After": Math.ceil(rateLimit.retryAfterMs / 1000).toString() }
      }
    );
  }

  const pages = await scrapeCompanyPublicPages(url);
  if (!pages) {
    return NextResponse.json({ error: "Could not derive target pages from the provided URL." }, { status: 400 });
  }

  const successfulPages = pages.filter((page) => page.ok);
  if (successfulPages.length === 0) {
    const llm = await extractInsightsWithLLM(companyName || companyId, pages);
    const response: EnrichmentResponse = {
      companyId,
      companyName,
      url,
      cached: false,
      scrapedAt: new Date().toISOString(),
      pages,
      insights: llm.insights,
      sources: [],
      modelProvider: llm.provider
    };

    return NextResponse.json(response, { status: 200 });
  }

  const { markEnrichmentAttempt } = await import("@/lib/enrichment-cache");
  markEnrichmentAttempt(companyId);

  const llm = await extractInsightsWithLLM(companyName || companyId, pages);

  const response: EnrichmentResponse = {
    companyId,
    companyName,
    url,
    cached: false,
    scrapedAt: new Date().toISOString(),
    pages,
    insights: llm.insights,
    sources: pages
      .filter((page) => page.ok)
      .map((page) => ({
        url: page.targetUrl,
        source: page.source,
        fetchedAt: page.fetchedAt
      })),
    modelProvider: llm.provider
  };

  setCachedEnrichment(companyId, response);
  return NextResponse.json(response, { status: 200 });
}
