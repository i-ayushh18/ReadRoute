export type Rights = {
  verified: boolean;
  licenseType?: string;
  licenseUrl?: string;
  commercialUseAllowed: boolean;
  storageAllowed: boolean;
  redistributionAllowed: boolean;
  externalAIProcessingAllowed: boolean;
  cacheScope:
    | "PUBLIC"
    | "ORGANIZATION"
    | "USER"
    | "SESSION"
    | "NO_CACHE"
    | "METADATA_ONLY";
  permissionEvidence?: string;
};

export type ContentItem = {
  id: string;
  canonicalId: string;
  provider: string;
  title: string;
  authors: string[];
  publicationDate?: string;
  doi?: string;
  publisher?: string;
  originalUrl?: string;
  abstract?: string;
  contentType: string;
  accessType: string;
  citationCount?: number;
  rights: Rights;
  fetchedAt: string;
};

export type ProviderStatus = {
  provider: string;
  ok: boolean;
  message?: string;
};

export interface SearchInput {
  query: string;
  providers?: string[];
  limit?: number;
  openAccessOnly?: boolean;
  from?: string;
  to?: string;
}

export interface ProviderAdapter {
  id: string;
  name: string;
  capabilities: string[];
  search(input: SearchInput, signal?: AbortSignal): Promise<ContentItem[]>;
  metadata(id: string, signal?: AbortSignal): Promise<ContentItem | null>;
}

export type SearchResult = {
  results: ContentItem[];
  providerStatus: ProviderStatus[];
  deterministic: true;
};

export const metadataRights: Rights = {
  verified: false,
  commercialUseAllowed: false,
  storageAllowed: false,
  redistributionAllowed: false,
  externalAIProcessingAllowed: false,
  cacheScope: "METADATA_ONLY",
};

export function normalizeDoi(value?: string | null): string | undefined {
  if (!value) return undefined;
  const doi = value
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .toLowerCase();
  return /^10\.\d{4,9}\/\S+$/i.test(doi) ? doi : undefined;
}

export function dedupe(items: ContentItem[]): ContentItem[] {
  const map = new Map<string, ContentItem>();
  for (const item of items) {
    const key = item.doi
      ? `doi:${item.doi.toLowerCase()}`
      : item.canonicalId.toLowerCase();
    const old = map.get(key);
    if (!old) map.set(key, item);
    else if (item.abstract && !old.abstract)
      map.set(key, { ...old, abstract: item.abstract });
  }
  return [...map.values()];
}

export function rank(query: string, items: ContentItem[]): ContentItem[] {
  const terms = [
    ...new Set(query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []),
  ];
  const score = (i: ContentItem) =>
    terms.reduce(
      (n, t) =>
        n +
        (i.title.toLowerCase().includes(t) ? 4 : 0) +
        ((i.abstract ?? "").toLowerCase().includes(t) ? 1 : 0),
      0,
    );
  return [...items].sort(
    (a, b) =>
      score(b) - score(a) ||
      (b.publicationDate ?? "").localeCompare(a.publicationDate ?? "") ||
      a.title.localeCompare(b.title),
  );
}

export function mayRetrieve(r: Rights, externalAI: boolean): boolean {
  return (
    r.verified &&
    r.storageAllowed &&
    r.redistributionAllowed &&
    r.commercialUseAllowed &&
    Boolean(r.permissionEvidence?.trim()) &&
    r.cacheScope === "PUBLIC" &&
    (!externalAI || r.externalAIProcessingAllowed)
  );
}
