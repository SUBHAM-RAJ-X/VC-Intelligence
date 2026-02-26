import type { Company } from "@/lib/types";

export type CompanyList = {
  id: string;
  name: string;
  companyIds: string[];
  createdAt: string;
};

export type CompanyNote = {
  companyId: string;
  text: string;
  updatedAt: string;
};

export type SavedSearch = {
  id: string;
  label: string;
  queryString: string;
  createdAt: string;
};

export type StoredEnrichment = {
  companyId: string;
  companyName: string | null;
  url: string;
  cached: boolean;
  scrapedAt: string;
  pages: Array<{
    targetUrl: string;
    source: "website" | "about" | "careers" | "blog";
    ok: boolean;
    fetchedAt: string;
    statusCode?: number;
    rawContent?: string;
    metadata?: Record<string, unknown>;
    error?: { code: string; message: string };
  }>;
  insights: {
    summary: string;
    whatTheyDo: string[];
    keywords: string[];
    derivedSignals: {
      careersPageExists: boolean;
      recentBlogPost: boolean;
      changelogPresent: boolean;
      hiringSignals: boolean;
    };
  };
  sources: Array<{
    url: string;
    source: "website" | "about" | "careers" | "blog";
    fetchedAt: string;
  }>;
  modelProvider: "openai" | "anthropic" | "heuristic";
};

const LISTS_KEY = "vc_lists";
const NOTES_KEY = "vc_notes";
const SAVED_SEARCHES_KEY = "vc_saved_searches";
const ENRICHMENTS_KEY = "vc_enrichments";

function canUseStorage() {
  return typeof window !== "undefined";
}

function parseJSON<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJSON(key: string, value: unknown) {
  if (!canUseStorage()) return;
  localStorage.setItem(key, JSON.stringify(value));
}

export function loadLists(): CompanyList[] {
  if (!canUseStorage()) return [];
  return parseJSON<CompanyList[]>(localStorage.getItem(LISTS_KEY), []);
}

export function saveLists(lists: CompanyList[]) {
  writeJSON(LISTS_KEY, lists);
}

export function createList(name: string, initialCompanyId?: string): CompanyList {
  return {
    id: `list_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name,
    companyIds: initialCompanyId ? [initialCompanyId] : [],
    createdAt: new Date().toISOString()
  };
}

export function addCompanyToList(lists: CompanyList[], listId: string, companyId: string): CompanyList[] {
  return lists.map((list) => {
    if (list.id !== listId) return list;
    if (list.companyIds.includes(companyId)) return list;
    return { ...list, companyIds: [...list.companyIds, companyId] };
  });
}

export function loadNotes(): CompanyNote[] {
  if (!canUseStorage()) return [];
  return parseJSON<CompanyNote[]>(localStorage.getItem(NOTES_KEY), []);
}

export function saveNotes(notes: CompanyNote[]) {
  writeJSON(NOTES_KEY, notes);
}

export function upsertNote(notes: CompanyNote[], companyId: string, text: string): CompanyNote[] {
  const timestamp = new Date().toISOString();
  const existing = notes.find((note) => note.companyId === companyId);
  if (existing) {
    return notes.map((note) => (note.companyId === companyId ? { ...note, text, updatedAt: timestamp } : note));
  }
  return [...notes, { companyId, text, updatedAt: timestamp }];
}

export function loadSavedSearches(): SavedSearch[] {
  if (!canUseStorage()) return [];
  return parseJSON<SavedSearch[]>(localStorage.getItem(SAVED_SEARCHES_KEY), []);
}

export function saveSavedSearches(searches: SavedSearch[]) {
  writeJSON(SAVED_SEARCHES_KEY, searches);
}

export function upsertSavedSearch(searches: SavedSearch[], queryString: string, label: string): SavedSearch[] {
  const existing = searches.find((search) => search.queryString === queryString);
  const timestamp = new Date().toISOString();
  if (existing) {
    return searches
      .map((search) => (search.queryString === queryString ? { ...search, createdAt: timestamp, label } : search))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .slice(0, 25);
  }

  return [
    {
      id: `search_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      label,
      queryString,
      createdAt: timestamp
    },
    ...searches
  ].slice(0, 25);
}

export function listCompaniesForExport(list: CompanyList, companies: Company[]) {
  return companies.filter((company) => list.companyIds.includes(company.id));
}

export function loadEnrichments(): Record<string, StoredEnrichment> {
  if (!canUseStorage()) return {};
  return parseJSON<Record<string, StoredEnrichment>>(localStorage.getItem(ENRICHMENTS_KEY), {});
}

export function loadEnrichmentByCompanyId(companyId: string): StoredEnrichment | null {
  const all = loadEnrichments();
  return all[companyId] || null;
}

export function saveEnrichment(enrichment: StoredEnrichment) {
  const all = loadEnrichments();
  const next = {
    ...all,
    [enrichment.companyId]: enrichment
  };
  writeJSON(ENRICHMENTS_KEY, next);
}
