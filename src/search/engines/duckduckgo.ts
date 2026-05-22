import * as cheerio from "cheerio";
import { SearchEngine } from "./engine.js";
import { SearchInput, SearchResult } from "../../core/types.js";
import { DEFAULT_ENGINE_TIMEOUT_MS, USER_AGENT } from "../../core/constants.js";
import { httpFetch } from "../../core/http-client.js";

export class DuckDuckGoEngine implements SearchEngine {
  readonly name = "duckduckgo";
  readonly enabled = true;

  async search(input: SearchInput): Promise<SearchResult[]> {
    // Attempt HTML scraper first
    try {
      const results = await this.searchHTML(input);
      if (results.length > 0) return results;
    } catch {
      // fall through to API
    }

    // Fallback: DDG Instant Answer API
    return this.searchAPI(input);
  }

  private async searchHTML(input: SearchInput): Promise<SearchResult[]> {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(input.query)}`;
    const resp = await httpFetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
      },
      signal: AbortSignal.timeout(DEFAULT_ENGINE_TIMEOUT_MS),
    });

    if (!resp.ok) {
      throw new Error(`DuckDuckGo HTML failed: HTTP ${resp.status}`);
    }

    const html = await resp.text();

    // Check for anti-bot challenge
    if (html.includes("anomaly-modal") || html.includes("challenge-form")) {
      throw new Error("Anti-bot challenge detected");
    }

    const $ = cheerio.load(html);
    const results: SearchResult[] = [];

    $(".result").each((_i, el) => {
      if (results.length >= input.maxResults) return false;

      const $el = $(el);
      const $title = $el.find(".result__title a, .result__a");
      const $snippet = $el.find(".result__snippet");
      const $url = $el.find(".result__url");

      const title = $title.text().trim();
      let resultUrl = "";
      const href = $title.attr("href");
      if (href) {
        const urlMatch = href.match(/uddg=(.+?)(?:&|$)/);
        resultUrl = urlMatch ? decodeURIComponent(urlMatch[1]) : href;
      }
      const snippet = $snippet.text().trim() || "";

      if (title && resultUrl) {
        results.push({ title, url: resultUrl, snippet, source: this.name });
      }
    });

    return results;
  }

  private async searchAPI(input: SearchInput): Promise<SearchResult[]> {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(input.query)}&format=json&no_html=1&skip_disambig=1`;
    const resp = await httpFetch(url, {
      headers: { "User-Agent": "WebSearch-MCP/1.0", "Accept": "application/json" },
      signal: AbortSignal.timeout(DEFAULT_ENGINE_TIMEOUT_MS),
    });

    if (!resp.ok) {
      throw new Error(`DuckDuckGo API failed: HTTP ${resp.status}`);
    }

    const data = await resp.json() as any;
    const results: SearchResult[] = [];

    // Main result
    if (data.AbstractURL && data.AbstractText) {
      results.push({
        title: data.Heading || data.AbstractText.slice(0, 60),
        url: data.AbstractURL,
        snippet: data.AbstractText,
        source: this.name,
      });
    }

    // Related topics
    for (const topic of (data.RelatedTopics || [])) {
      if (results.length >= input.maxResults) break;
      if (topic.FirstURL && topic.Text) {
        results.push({
          title: topic.Text.split(" - ")[0] || topic.Text.slice(0, 60),
          url: topic.FirstURL,
          snippet: topic.Text,
          source: this.name,
        });
      }
    }

    return results;
  }
}
