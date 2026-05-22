import { DEFAULT_SEARXNG_INSTANCES } from "../core/constants.js";

export interface AppConfig {
  transport: "stdio" | "http";
  port: number;
  apiKey: string | null;
  searxngInstances: string[];
  bingApiKey: string | null;
  braveApiKey: string | null;
  engineTimeoutMs: number;
  fetchTimeoutMs: number;
  maxResults: number;
  maxQueryLength: number;
  maxFetchLength: number;
}

export function loadConfig(): AppConfig {
  const searxngEnv = (process.env.SEARXNG_INSTANCES || "").split(",").map(s => s.trim()).filter(Boolean);

  return {
    transport: (process.env.TRANSPORT as "stdio" | "http") || "stdio",
    port: parseInt(process.env.PORT || "3000", 10),
    apiKey: process.env.API_KEY || null,
    searxngInstances: searxngEnv.length > 0 ? searxngEnv : [...DEFAULT_SEARXNG_INSTANCES],
    bingApiKey: process.env.BING_API_KEY || null,
    braveApiKey: process.env.BRAVE_API_KEY || null,
    engineTimeoutMs: 15000,
    fetchTimeoutMs: 25000,
    maxResults: 30,
    maxQueryLength: 500,
    maxFetchLength: 100000,
  };
}
