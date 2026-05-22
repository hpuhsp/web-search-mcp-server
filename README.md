# WebSearch MCP Server

Professional MCP server providing web search and content fetching capabilities. Multi-engine parallel search with query optimization, result deduplication, and relevance ranking — inspired by Alibaba Bailian WebSearch architecture.

No mandatory API keys — works out of the box with free engines. Optional API keys for Bing unlock additional search coverage.

## Features

- **Multi-Engine Parallel Search** — Wikipedia + DuckDuckGo + SearXNG + optional Bing, all queried simultaneously
- **Query Processing** — normalization, tokenization, stop-word removal for better recall
- **Result Ranking** — relevance scoring with source authority, title/snippet token matching
- **Result Deduplication** — URL normalization + near-duplicate title detection
- **Web Fetch** — intelligent HTML-to-text extraction via cheerio
- **News Search** — time-filtered news results with recency boosting
- **Dual Transport** — stdio for local use, HTTP streaming for remote/team deployment
- **API Key Authentication** — protect your deployed server
- **Proxy Support** — automatic proxy detection via `EnvHttpProxyAgent`
- **Docker Support** — one-command deployment
- **Zero-Config** — works out of the box with 4 free engines

## Quick Start

```bash
git clone https://github.com/hpuhsp/web-search-mcp-server.git
cd web-search-mcp-server
npm install
npm run build
```

Requirements: Node.js >= 18

## Tools

### `web_search`

Search the web with parallel multi-engine retrieval and ranked results.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `query` | string | (required) | Search query (1-500 chars) |
| `max_results` | number | 10 | Results to return (1-30) |

### `news_search`

Search recent news with time filtering and recency-optimized ranking.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `query` | string | (required) | News search query (1-500 chars) |
| `max_results` | number | 10 | Results to return (1-30) |
| `time_range` | enum | `week` | `day` / `week` / `month` / `year` |

### `web_fetch`

Fetch and extract readable text from any URL.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `url` | string | (required) | URL to fetch |
| `extract_text` | boolean | true | Extract readable text from HTML |
| `max_length` | number | 50000 | Max characters in output |

## Architecture

```
query → QueryProcessor(normalize/tokenize)
     → Dispatcher(Promise.allSettled)
     → Wikipedia | DuckDuckGo | SearXNG | Bing(optional)
     → mergeResults → deduplicate → rank → topN → output
```

### Search Engines

| Engine | Type | API Key | Status |
|--------|------|---------|--------|
| **Wikipedia** | API | None | Always on |
| **DuckDuckGo** | HTML + API | None | Always on |
| **SearXNG** | API (multi-instance) | None | Always on |
| **Bing** | API | `BING_API_KEY` | Configurable |

Each engine runs in parallel via `Promise.allSettled`. If an engine fails or times out, it's silently skipped while other engines continue.

### Ranking Algorithm

```
compositeScore = sourceAuthority × (1 + titleBoost) × (1 + snippetBoost) × recencyBoost
```

| Factor | Range | Description |
|--------|-------|-------------|
| sourceAuthority | 0.95–1.0 | Wikipedia 1.0, DDG 0.98, Bing 0.98, SearXNG 0.95 |
| titleBoost | 0–0.5 | Query token matches in title |
| snippetBoost | 0–0.3 | Query token matches in snippet |
| recencyBoost | 0.85–1.0 | News mode: higher for recent dates |

## Usage

### Local — Claude Code (stdio)

```json
{
  "mcpServers": {
    "WebSearch": {
      "command": "node",
      "args": ["/path/to/web-search-mcp-server/dist/index.js"],
      "env": {}
    }
  }
}
```

### Local — HTTP Mode

```bash
cp .env.example .env
# Edit .env, set API_KEY and PORT

TRANSPORT=http PORT=17001 API_KEY=your-key npm start
```

Or with Docker:

```bash
PORT=17001 API_KEY=your-key docker compose up -d
```

### Remote Deployment

```bash
git clone https://github.com/hpuhsp/web-search-mcp-server.git
cd web-search-mcp-server
npm install && npm run build
cp .env.example .env  # edit with your settings
PORT=17001 API_KEY=your-key docker compose up -d
curl http://localhost:17001/health
```

### Team Member Configuration

Each team member adds to `.mcp.json` or `~/.claude/.mcp.json`:

```json
{
  "mcpServers": {
    "WebSearch": {
      "url": "http://<server-ip>:17001/mcp",
      "transportType": "http",
      "headers": {
        "x-api-key": "your-api-key-here"
      }
    }
  }
}
```

Team members need no dependencies — just the config.

## Authentication

When `API_KEY` is set, all `/mcp` requests must include the key via:
- `x-api-key` header
- `Authorization: Bearer <key>` header

Generate a secure key: `openssl rand -hex 24`

The `/health` endpoint does not require authentication.

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `TRANSPORT` | `stdio` | Transport: `stdio` or `http` |
| `PORT` | `3000` | HTTP server port |
| `API_KEY` | (none) | Auth key. Unset = no auth, server logs warning |
| `SEARXNG_INSTANCES` | 3 public instances | Comma-separated SearXNG URLs |
| `BING_API_KEY` | (none) | Azure Bing Search API key. Unset = engine disabled |

## License

MIT
