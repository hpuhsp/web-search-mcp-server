import { SearchEngine } from "./engine.js";
import { SearchInput, SearchResult } from "../../core/types.js";
import { DEFAULT_ENGINE_TIMEOUT_MS } from "../../core/constants.js";
import { httpFetch } from "../../core/http-client.js";

export class SearXNGEengine implements SearchEngine {
  readonly name = "searxng";
  readonly enabled = true;

  constructor(private readonly instances: string[]) {}

  async search(input: SearchInput): Promise<SearchResult[]> {
    const settled = await Promise.allSettled(
      this.instances.map(async (instance) => {
        const url = `${instance}/search?q=${encodeURIComponent(input.query)}&format=json&safesearch=1`;
        const resp = await httpFetch(url, {
          headers: {
            "User-Agent": "WebSearch-MCP/1.0",
            "Accept": "application/json",
          },
          signal: AbortSignal.timeout(DEFAULT_ENGINE_TIMEOUT_MS),
        });

        if (!resp.ok) {
          throw new Error(`SearXNG search failed: HTTP ${resp.status}`);
        }

        const data = await resp.json() as any;
        const results: SearchResult[] = [];
        for (const r of data.results || []) {
          if (results.length >= input.maxResults) break;
          if (r.title && r.url) {
            results.push({
              title: r.title,
              url: r.url,
              snippet: r.content || r.snippet || "",
              source: this.name,
            });
          }
        }
        return results;
      })
    );

    // Merge results from all successful instances
    const merged: SearchResult[] = [];
    for (const result of settled) {
      if (result.status === "fulfilled") {
        for (const r of result.value) {
          if (merged.length >= input.maxResults) break;
          merged.push(r);
        }
      }
    }

    return merged;
  }
}
