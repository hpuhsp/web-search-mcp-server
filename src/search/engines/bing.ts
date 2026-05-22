import { SearchEngine } from "./engine.js";
import { SearchInput, SearchResult } from "../../core/types.js";
import { DEFAULT_ENGINE_TIMEOUT_MS } from "../../core/constants.js";
import { httpFetch } from "../../core/http-client.js";

export class BingEngine implements SearchEngine {
  readonly name = "bing";
  readonly enabled: boolean;

  constructor(apiKey: string | null) {
    this.enabled = !!apiKey;
    this.apiKey = apiKey;
  }

  private readonly apiKey: string | null;

  async search(input: SearchInput): Promise<SearchResult[]> {
    if (!this.apiKey) throw new Error("Bing API key not configured");

    const endpoint = input.searchType === "news"
      ? "https://api.bing.microsoft.com/v7.0/news/search"
      : "https://api.bing.microsoft.com/v7.0/search";

    const params = new URLSearchParams({
      q: input.query,
      count: String(Math.min(input.maxResults, 50)),
      mkt: "zh-CN",
    });

    if (input.searchType === "news" && input.timeRange) {
      params.set("freshness", input.timeRange);
    }

    const resp = await httpFetch(`${endpoint}?${params.toString()}`, {
      headers: {
        "Ocp-Apim-Subscription-Key": this.apiKey,
        "Accept": "application/json",
      },
      signal: AbortSignal.timeout(DEFAULT_ENGINE_TIMEOUT_MS),
    });

    if (!resp.ok) {
      throw new Error(`Bing search failed: HTTP ${resp.status}`);
    }

    const data = await resp.json() as any;

    const items = input.searchType === "news"
      ? (data?.value || [])
      : (data?.webPages?.value || []);

    return items.slice(0, input.maxResults).map((item: any) => ({
      title: item.name || item.title || "",
      url: item.url || "",
      snippet: item.snippet || item.description || "",
      source: this.name,
      publishedDate: item.datePublished?.slice(0, 10),
    }));
  }
}
