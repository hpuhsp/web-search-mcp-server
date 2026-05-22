import { SearchResult } from "../core/types.js";

const SOURCE_AUTHORITY: Record<string, number> = {
  wikipedia: 1.0,
  duckduckgo: 0.98,
  bing: 0.98,
  searxng: 0.95,
};

function normalizeUrl(url: string): string {
  try {
    const u = new URL(url);
    let host = u.hostname.replace(/^www\./, "");
    let path = u.pathname.replace(/\/$/, "") || "/";
    return `${host}${path}`;
  } catch {
    return url.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "");
  }
}

function diceCoefficient(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;

  const bigramsA = new Set<string>();
  const bigramsB = new Set<string>();

  for (let i = 0; i < a.length - 1; i++) bigramsA.add(a.slice(i, i + 2));
  for (let i = 0; i < b.length - 1; i++) bigramsB.add(b.slice(i, i + 2));

  let intersection = 0;
  for (const bg of bigramsA) {
    if (bigramsB.has(bg)) intersection++;
  }

  return (2 * intersection) / (bigramsA.size + bigramsB.size);
}

export function deduplicate(results: SearchResult[], threshold = 0.85): SearchResult[] {
  const urlMap = new Map<string, SearchResult>();

  for (const r of results) {
    const key = normalizeUrl(r.url);
    const existing = urlMap.get(key);
    if (!existing || (r.score ?? 0) > (existing.score ?? 0)) {
      urlMap.set(key, r);
    }
  }

  const unique = Array.from(urlMap.values());
  const filtered: SearchResult[] = [];

  for (const r of unique) {
    const isDup = filtered.some(f => {
      const d = diceCoefficient(f.title.toLowerCase(), r.title.toLowerCase());
      return d > threshold;
    });
    if (!isDup) filtered.push(r);
  }

  return filtered;
}

export function rankResults(
  results: SearchResult[],
  queryTokens: string[],
  searchType: "web" | "news",
  timeRange?: string,
): SearchResult[] {
  const lowerQuery = queryTokens.join(" ");

  for (const r of results) {
    const lowerTitle = r.title.toLowerCase();
    const lowerSnippet = r.snippet.toLowerCase();

    // Token match boost
    let titleMatches = 0;
    let snippetMatches = 0;
    for (const token of queryTokens) {
      if (lowerTitle.includes(token)) titleMatches++;
      if (lowerSnippet.includes(token)) snippetMatches++;
    }

    const titleBoost = queryTokens.length > 0
      ? Math.min(0.5, (titleMatches / queryTokens.length) * 0.5)
      : 0;
    const snippetBoost = queryTokens.length > 0
      ? Math.min(0.3, (snippetMatches / queryTokens.length) * 0.3)
      : 0;

    // Recency boost
    let recencyBoost = 0.95;
    if (searchType === "news" && r.publishedDate) {
      const pubDate = new Date(r.publishedDate);
      if (!isNaN(pubDate.getTime())) {
        const now = new Date();
        const hoursAgo = (now.getTime() - pubDate.getTime()) / (1000 * 60 * 60);
        if (timeRange === "day" || hoursAgo < 24) recencyBoost = 1.0;
        else if (timeRange === "week" || hoursAgo < 168) recencyBoost = 0.98;
        else if (timeRange === "month" || hoursAgo < 720) recencyBoost = 0.95;
        else if (timeRange === "year" || hoursAgo < 8760) recencyBoost = 0.90;
        else recencyBoost = 0.85;
      }
    }

    const sourceAuth = SOURCE_AUTHORITY[r.source] ?? 0.9;
    r.score = sourceAuth * (1 + titleBoost) * (1 + snippetBoost) * recencyBoost;
  }

  return results.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
}
