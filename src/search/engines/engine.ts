import { SearchInput, SearchResult } from "../../core/types.js";

export interface SearchEngine {
  readonly name: string;
  readonly enabled: boolean;
  search(input: SearchInput): Promise<SearchResult[]>;
}
