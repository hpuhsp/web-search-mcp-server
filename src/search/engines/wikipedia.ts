import { SearchEngine } from "./engine.js";
import { SearchInput, SearchResult } from "../../core/types.js";
import { DEFAULT_ENGINE_TIMEOUT_MS } from "../../core/constants.js";
import { httpFetch } from "../../core/http-client.js";

export class WikipediaEngine implements SearchEngine {
  readonly name = "wikipedia";
  readonly enabled = true;

  async search(input: SearchInput): Promise<SearchResult[]> {
    const params = new URLSearchParams({
      action: "query",
      list: "search",
      srsearch: input.query,
      format: "json",
      srlimit: String(Math.min(input.maxResults, 50)),
      srprop: "snippet",
    });

    const url = `https://en.wikipedia.org/w/api.php?${params.toString()}`;
    const resp = await httpFetch(url, {
      headers: {
        "User-Agent": "WebSearch-MCP/1.0 Wikipedia",
        "Accept": "application/json",
      },
      signal: AbortSignal.timeout(DEFAULT_ENGINE_TIMEOUT_MS),
    });

    if (!resp.ok) {
      throw new Error(`Wikipedia search failed: HTTP ${resp.status}`);
    }

    const data = await resp.json() as any;
    const pages = data?.query?.search || [];

    return pages.slice(0, input.maxResults).map((p: any) => ({
      title: p.title,
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}`,
      snippet: (p.snippet || "").replace(/<[^>]+>/g, ""),
      source: this.name,
      publishedDate: p.timestamp ? p.timestamp.slice(0, 10) : undefined,
    }));
  }
}
