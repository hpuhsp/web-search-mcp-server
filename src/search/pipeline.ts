import { SearchEngine } from "./engines/engine.js";
import { SearchInput, SearchOutput, SearchResult } from "../core/types.js";
import { normalizeQuery, tokenize } from "./query-processor.js";
import { deduplicate, rankResults } from "./ranker.js";

export async function executeSearch(
  input: SearchInput,
  engines: SearchEngine[],
): Promise<SearchOutput> {
  const startTime = performance.now();
  const engineTimings: Record<string, number> = {};

  const processedQuery = normalizeQuery(input.query);
  const searchInput: SearchInput = { ...input, query: processedQuery };
  const queryTokens = tokenize(input.query);

  const activeEngines = engines.filter(e => e.enabled);
  if (activeEngines.length === 0) {
    throw new Error("No search engines available");
  }

  const settled = await Promise.allSettled(
    activeEngines.map(async (engine) => {
      const engineStart = performance.now();
      try {
        const results = await engine.search(searchInput);
        engineTimings[engine.name] = Math.round(performance.now() - engineStart);
        return results;
      } catch (err) {
        engineTimings[engine.name] = Math.round(performance.now() - engineStart);
        throw err;
      }
    })
  );

  const allResults: SearchResult[] = [];
  for (let i = 0; i < settled.length; i++) {
    const result = settled[i];
    if (result.status === "fulfilled") {
      for (const r of result.value) {
        allResults.push(r);
      }
    }
  }

  // Dedup → rank → slice
  const deduped = deduplicate(allResults);
  const ranked = rankResults(deduped, queryTokens, input.searchType, input.timeRange);
  const topN = ranked.slice(0, input.maxResults);

  return {
    query: input.query,
    count: topN.length,
    results: topN,
    timing: {
      totalMs: Math.round(performance.now() - startTime),
      engines: engineTimings,
    },
  };
}
