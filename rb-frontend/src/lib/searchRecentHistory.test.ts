import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  MAX_RECENT_SEARCHES,
  clearRecentSearches,
  loadRecentSearches,
  recordRecentSearch,
  removeRecentSearch,
} from "@/lib/searchRecentHistory";

function createStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

describe("searchRecentHistory", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", createStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stores distinct recent terms most-recent-first", () => {
    recordRecentSearch("Pizza");
    recordRecentSearch("Biryani");
    recordRecentSearch("pizza");

    expect(loadRecentSearches()).toEqual(["pizza", "Biryani"]);
  });

  it("caps history length", () => {
    for (let index = 0; index < MAX_RECENT_SEARCHES + 2; index += 1) {
      recordRecentSearch(`term-${index}`);
    }
    const recent = loadRecentSearches();
    expect(recent).toHaveLength(MAX_RECENT_SEARCHES);
    expect(recent[0]).toBe(`term-${MAX_RECENT_SEARCHES + 1}`);
    expect(recent).not.toContain("term-0");
    expect(recent).not.toContain("term-1");
  });

  it("removes individual entries and clears all", () => {
    recordRecentSearch("Paneer");
    recordRecentSearch("Dosa");
    removeRecentSearch("Paneer");
    expect(loadRecentSearches()).toEqual(["Dosa"]);
    clearRecentSearches();
    expect(loadRecentSearches()).toEqual([]);
  });
});
