export type ScrapePageResult = {
  targetUrl: string;
  source: "website" | "about" | "careers" | "blog";
  ok: boolean;
  fetchedAt: string;
  statusCode?: number;
  rawContent?: string;
  metadata?: Record<string, unknown>;
  error?: {
    code: "TIMEOUT" | "ACCESS_DENIED" | "HTTP_ERROR" | "NETWORK_ERROR" | "INVALID_RESPONSE" | "CONFIG_ERROR";
    message: string;
  };
};

const DEFAULT_FIRECRAWL_API_URL = "https://api.firecrawl.dev";
const SCRAPE_TIMEOUT_MS = 25000;

function stripHtmlToText(html: string) {
  const withoutScripts = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ");
  const withoutTags = withoutScripts.replace(/<[^>]+>/g, " ");
  return withoutTags.replace(/\s+/g, " ").trim();
}

async function scrapeWithDirectFetch(targetUrl: string): Promise<ScrapePageResult> {
  const fetchedAt = new Date().toISOString();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SCRAPE_TIMEOUT_MS);

  try {
    const response = await fetch(targetUrl, {
      method: "GET",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
        Accept: "text/html,application/xhtml+xml"
      },
      redirect: "follow",
      signal: controller.signal,
      cache: "no-store"
    });

    if (!response.ok) {
      const code = response.status === 401 || response.status === 403 ? "ACCESS_DENIED" : "HTTP_ERROR";
      return {
        targetUrl,
        source: "website",
        ok: false,
        fetchedAt,
        statusCode: response.status,
        error: { code, message: `Direct fetch failed with status ${response.status}.` }
      };
    }

    const contentType = response.headers.get("content-type") || "";
    const raw = await response.text();
    const text = contentType.includes("text/html") ? stripHtmlToText(raw) : raw;

    if (!text) {
      return {
        targetUrl,
        source: "website",
        ok: false,
        fetchedAt,
        statusCode: response.status,
        error: { code: "INVALID_RESPONSE", message: "Direct fetch returned an empty response body." }
      };
    }

    return {
      targetUrl,
      source: "website",
      ok: true,
      fetchedAt,
      rawContent: text,
      metadata: { contentType, fetchedVia: "direct" }
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return {
        targetUrl,
        source: "website",
        ok: false,
        fetchedAt,
        error: { code: "TIMEOUT", message: "Direct fetch timed out." }
      };
    }

    return {
      targetUrl,
      source: "website",
      ok: false,
      fetchedAt,
      error: { code: "NETWORK_ERROR", message: "Direct fetch failed due to a network error." }
    };
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeBaseUrl(inputUrl: string) {
  try {
    const parsed = new URL(inputUrl);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return null;
  }
}

function buildTargetUrls(url: string) {
  const base = normalizeBaseUrl(url);
  if (!base) return null;

  return [
    { source: "website" as const, targetUrl: base },
    { source: "about" as const, targetUrl: `${base}/about` },
    { source: "careers" as const, targetUrl: `${base}/careers` },
    { source: "blog" as const, targetUrl: `${base}/blog` }
  ];
}

async function scrapeWithFirecrawl(targetUrl: string): Promise<ScrapePageResult> {
  const fetchedAt = new Date().toISOString();
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) {
    return {
      targetUrl,
      source: "website",
      ok: false,
      fetchedAt,
      error: { code: "CONFIG_ERROR", message: "Missing FIRECRAWL_API_KEY environment variable." }
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SCRAPE_TIMEOUT_MS);
  const endpoint = `${process.env.FIRECRAWL_API_URL || DEFAULT_FIRECRAWL_API_URL}/v1/scrape`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        url: targetUrl,
        formats: ["markdown"],
        onlyMainContent: true
      }),
      signal: controller.signal,
      cache: "no-store"
    });

    if (!response.ok) {
      const code = response.status === 401 || response.status === 403 ? "ACCESS_DENIED" : "HTTP_ERROR";
      return {
        targetUrl,
        source: "website",
        ok: false,
        fetchedAt,
        statusCode: response.status,
        error: { code, message: `Scraper request failed with status ${response.status}.` }
      };
    }

    const payload = (await response.json()) as {
      success?: boolean;
      data?: {
        markdown?: string;
        content?: string;
        metadata?: Record<string, unknown>;
      };
      error?: string;
    };

    if (!payload || payload.success === false || !payload.data) {
      return {
        targetUrl,
        source: "website",
        ok: false,
        fetchedAt,
        error: {
          code: "INVALID_RESPONSE",
          message: payload?.error || "Scraper returned an unexpected payload."
        }
      };
    }

    return {
      targetUrl,
      source: "website",
      ok: true,
      fetchedAt,
      rawContent: payload.data.markdown || payload.data.content || "",
      metadata: payload.data.metadata || {}
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return {
        targetUrl,
        source: "website",
        ok: false,
        fetchedAt,
        error: { code: "TIMEOUT", message: "Scraper request timed out." }
      };
    }

    return {
      targetUrl,
      source: "website",
      ok: false,
      fetchedAt,
      error: { code: "NETWORK_ERROR", message: "Failed to reach scraper service." }
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function scrapeCompanyPublicPages(url: string): Promise<ScrapePageResult[] | null> {
  const targets = buildTargetUrls(url);
  if (!targets) return null;

  const results = await Promise.all(
    targets.map(async (target) => {
      const apiKey = process.env.FIRECRAWL_API_KEY;
      const primary = apiKey ? await scrapeWithFirecrawl(target.targetUrl) : await scrapeWithDirectFetch(target.targetUrl);
      if (primary.ok) return { ...primary, source: target.source };

      const shouldFallback =
        primary.error?.code === "CONFIG_ERROR" ||
        primary.error?.code === "NETWORK_ERROR" ||
        primary.error?.code === "INVALID_RESPONSE" ||
        primary.error?.code === "TIMEOUT";

      if (!shouldFallback) return { ...primary, source: target.source };

      const fallback = apiKey ? await scrapeWithDirectFetch(target.targetUrl) : primary;
      const merged = fallback.ok ? fallback : primary;
      return { ...merged, source: target.source };
    })
  );

  return results;
}
