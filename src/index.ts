#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";
import { z } from "zod";

import { loadConfig } from "./config/index.js";
import { DuckDuckGoEngine } from "./search/engines/duckduckgo.js";
import { SearXNGEengine } from "./search/engines/searxng.js";
import { WikipediaEngine } from "./search/engines/wikipedia.js";
import { BingEngine } from "./search/engines/bing.js";
import { SearchEngine } from "./search/engines/engine.js";
import { executeSearch } from "./search/pipeline.js";
import { fetchUrl } from "./fetch/fetcher.js";
import { CHARACTER_LIMIT } from "./core/constants.js";

const config = loadConfig();

// ── Engines ───────────────────────────────────────────────────────────────────

const engines: SearchEngine[] = [
  new WikipediaEngine(),
  new DuckDuckGoEngine(),
  new SearXNGEengine(config.searxngInstances),
  new BingEngine(config.bingApiKey),
];

// ── MCP Server ────────────────────────────────────────────────────────────────

const server = new McpServer({
  name: "web-search-mcp-server",
  version: "1.0.0",
});

// ── web_search ────────────────────────────────────────────────────────────────

const WebSearchInputSchema = z.object({
  query: z.string()
    .min(1, "Query is required")
    .max(500, "Query must not exceed 500 characters")
    .describe("Search query string"),
  max_results: z.number()
    .int()
    .min(1)
    .max(30)
    .default(10)
    .describe("Maximum number of results (1-30, default 10)"),
}).strict();

server.registerTool(
  "web_search",
  {
    title: "Web Search",
    description: `Search the web and return title, URL, and snippet for each result.

Uses multi-engine parallel search with automatic result ranking:
- DuckDuckGo HTML search
- SearXNG public instances (parallel)
- Optional: Bing, Brave (when API keys configured)

Results are deduplicated and ranked by relevance score.

Use this tool for:
- Finding current information and recent news
- Researching topics with up-to-date sources
- Locating specific websites or resources

Args:
  - query (string): Search query (1-500 characters)
  - max_results (number): Max results 1-30, default 10

Returns:
  - JSON with {query, count, results[], timing} where each result has {title, url, snippet, source, score}
  - Markdown formatted list with clickable links and descriptions`,
    inputSchema: WebSearchInputSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  async (params) => {
    try {
      const output = await executeSearch({
        query: params.query,
        maxResults: params.max_results,
        searchType: "web",
      }, engines);

      if (output.count === 0) {
        return {
          content: [{ type: "text", text: `No results found for "${params.query}".` }],
        };
      }

      const lines = [`# Web Search Results: "${output.query}"`, "", `Found ${output.count} results (${output.timing.totalMs}ms):`, ""];
      for (let i = 0; i < output.results.length; i++) {
        const r = output.results[i];
        lines.push(`## ${i + 1}. [${r.title}](${r.url})`);
        if (r.snippet) lines.push(`> ${r.snippet}`);
        lines.push(`*source: ${r.source} | score: ${r.score?.toFixed(3)}*`);
        lines.push("");
      }

      return {
        content: [{ type: "text", text: lines.join("\n") }],
        structuredContent: output,
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `Search error: ${msg}` }],
      };
    }
  },
);

// ── web_fetch ─────────────────────────────────────────────────────────────────

const WebFetchInputSchema = z.object({
  url: z.string()
    .url("Must be a valid URL")
    .describe("URL to fetch content from"),
  extract_text: z.boolean()
    .default(true)
    .describe("Extract readable text from HTML (default true). Disable for raw HTML."),
  max_length: z.number()
    .int()
    .min(1000)
    .max(100000)
    .default(CHARACTER_LIMIT)
    .describe("Maximum characters in the extracted content"),
}).strict();

server.registerTool(
  "web_fetch",
  {
    title: "Web Fetch",
    description: `Fetch and extract content from a URL. Returns page title, extracted text, and metadata.

Handles HTML pages by removing navigation, sidebars, ads, and other non-content elements.
For non-HTML content (JSON, plain text, etc.), returns raw content.

Use this tool for:
- Reading full content of a web page found via web_search
- Extracting information from documentation or articles
- Getting clean text from any HTML page

Args:
  - url (string): Full URL to fetch
  - extract_text (boolean): Extract readable text from HTML (default true). Set false for raw HTML.
  - max_length (number): Maximum characters in output (1000-100000, default 50000)

Returns:
  - Page title, extracted text content, content type, status code
  - content_length: total length before truncation
  - truncated: true if content exceeded max_length`,
    inputSchema: WebFetchInputSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  async (params) => {
    try {
      const result = await fetchUrl({
        url: params.url,
        extractText: params.extract_text,
        maxLength: params.max_length,
      });

      const textContent = [
        `# ${result.title || "No title"}`,
        `**URL**: ${result.url}`,
        `**Content-Type**: ${result.content_type}`,
        `**Status**: ${result.status_code}`,
        `**Length**: ${result.content_length} chars ${result.truncated ? "(truncated)" : ""}`,
        "",
        result.content,
      ].join("\n");

      return {
        content: [{ type: "text", text: textContent }],
        structuredContent: result,
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `Fetch error: ${msg}` }],
      };
    }
  },
);

// ── news_search ───────────────────────────────────────────────────────────────

const NewsSearchInputSchema = z.object({
  query: z.string()
    .min(1, "Query is required")
    .max(500, "Query must not exceed 500 characters")
    .describe("News search query"),
  max_results: z.number()
    .int()
    .min(1)
    .max(30)
    .default(10)
    .describe("Maximum number of results (1-30, default 10)"),
  time_range: z.enum(["day", "week", "month", "year"])
    .default("week")
    .describe("Time range for news results"),
}).strict();

server.registerTool(
  "news_search",
  {
    title: "News Search",
    description: `Search news articles and recent web content with time filtering.

Uses the same multi-engine parallel search as web_search but optimizes for recency:
- Searches news-specific endpoints on each engine
- Applies recency boosting in result ranking
- Supports time range filtering

Use this tool for:
- Finding recent news on a topic
- Monitoring current events
- Time-sensitive research

Args:
  - query (string): News search query (1-500 characters)
  - max_results (number): Max results 1-30, default 10
  - time_range (enum): "day" | "week" (default) | "month" | "year"

Returns:
  - JSON with {query, count, results[], timing} where results include {title, url, snippet, source, score, publishedDate}
  - Markdown formatted list with clickable links, descriptions, and timing info`,
    inputSchema: NewsSearchInputSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  async (params) => {
    try {
      const output = await executeSearch({
        query: params.query,
        maxResults: params.max_results,
        searchType: "news",
        timeRange: params.time_range,
      }, engines);

      if (output.count === 0) {
        return {
          content: [{ type: "text", text: `No news found for "${params.query}" in the last ${params.time_range}.` }],
        };
      }

      const lines = [
        `# News Search Results: "${output.query}"`,
        `Time range: past ${params.time_range}`,
        "",
        `Found ${output.count} results (${output.timing.totalMs}ms):`,
        "",
      ];
      for (let i = 0; i < output.results.length; i++) {
        const r = output.results[i];
        lines.push(`## ${i + 1}. [${r.title}](${r.url})`);
        if (r.publishedDate) lines.push(`**Date**: ${r.publishedDate}`);
        if (r.snippet) lines.push(`> ${r.snippet}`);
        lines.push(`*source: ${r.source} | score: ${r.score?.toFixed(3)}*`);
        lines.push("");
      }

      return {
        content: [{ type: "text", text: lines.join("\n") }],
        structuredContent: output,
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `News search error: ${msg}` }],
      };
    }
  },
);

// ── Transport ─────────────────────────────────────────────────────────────────

async function runStdio() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("WebSearch MCP server running via stdio");
}

function authMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!config.apiKey) {
    console.error("WARNING: API_KEY not set — server is running without authentication");
    return next();
  }

  const headerKey = req.headers["x-api-key"] as string;
  const authHeader = req.headers["authorization"] as string;
  const bearerKey = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  const providedKey = headerKey || bearerKey;

  if (providedKey !== config.apiKey) {
    res.status(401).json({ error: "Unauthorized: invalid or missing API key" });
    return;
  }

  next();
}

async function runHTTP() {
  const app = express();
  app.use(express.json());

  app.post("/mcp", authMiddleware, async (req, res) => {
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on("close", () => transport.close());
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", server: "web-search-mcp-server", version: "1.0.0" });
  });

  app.listen(config.port, () => {
    console.error(`WebSearch MCP server running on http://0.0.0.0:${config.port}/mcp`);
    if (!config.apiKey) {
      console.error("WARNING: No API_KEY configured — server is publicly accessible");
    }
  });
}

if (config.transport === "http") {
  runHTTP().catch((error) => {
    console.error("HTTP server error:", error);
    process.exit(1);
  });
} else {
  runStdio().catch((error) => {
    console.error("Stdio server error:", error);
    process.exit(1);
  });
}
