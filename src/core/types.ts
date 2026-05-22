export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  source: string;
  score?: number;
  publishedDate?: string;
}

export interface SearchInput {
  query: string;
  maxResults: number;
  searchType: "web" | "news";
  timeRange?: "day" | "week" | "month" | "year";
}

export interface SearchOutput {
  [key: string]: unknown;
  query: string;
  count: number;
  results: SearchResult[];
  timing: {
    totalMs: number;
    engines: Record<string, number>;
  };
}

export interface FetchInput {
  url: string;
  extractText: boolean;
  maxLength: number;
}

export interface FetchResult {
  [key: string]: unknown;
  url: string;
  title: string;
  content: string;
  content_type: string | null;
  status_code: number;
  content_length: number;
  truncated: boolean;
}
