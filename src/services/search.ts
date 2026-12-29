import { providers } from "../providers/index.js";
import { dedupe, rank } from "../types.js";
import type {
  ContentItem,
  ProviderStatus,
  SearchInput,
  SearchResult,
} from "../types.js";

const windows = new Map<string, { start: number; count: number }>();

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function withinBudget(provider: string): boolean {
  const value = Number(
    process.env[`${provider.toUpperCase()}_MAX_REQUESTS_PER_MINUTE`] ?? 30,
  );
  const configured = Number.isFinite(value)
    ? Math.max(1, Math.floor(value))
    : 30;
  const now = Date.now();
  const current = windows.get(provider);
  if (!current || now - current.start >= 60_000) {
    windows.set(provider, { start: now, count: 1 });
    return true;
  }
  if (current.count >= configured) return false;
  current.count += 1;
  return true;
}

export async function searchContent(input: SearchInput): Promise<SearchResult> {
  const query = input.query.trim();
  if (query.length < 2 || query.length > 300)
    throw new Error("query must be 2–300 characters");
  if (input.from && !isIsoDate(input.from))
    throw new Error("from must be a valid ISO date");
  if (input.to && !isIsoDate(input.to))
    throw new Error("to must be a valid ISO date");
  if (input.from && input.to && input.from > input.to)
    throw new Error("from must be on or before to");
  const configuredLimit = Number(process.env.PROVIDER_MAX_RESULTS ?? 30);
  const maxResults = Number.isFinite(configuredLimit)
    ? Math.min(30, Math.max(1, Math.floor(configuredLimit)))
    : 30;
  const limit = Math.max(1, Math.min(input.limit ?? 10, maxResults));
  const selected = providers.filter(
    (p) => !input.providers?.length || input.providers.includes(p.id),
  );
  const eligible = selected.filter(
    (p) => p.id !== "unpaywall" || Boolean(process.env.UNPAYWALL_EMAIL),
  );
  const denied = selected.filter((p) => !eligible.includes(p));
  const outcomes = await Promise.all(
    eligible.map(async (p) => {
      if (!withinBudget(p.id))
        return {
          provider: p.id,
          ok: false as const,
          message: "Configured request ceiling reached",
        };
      try {
        return {
          provider: p.id,
          ok: true as const,
          items: await p.search({ ...input, query, limit }),
        };
      } catch {
        return {
          provider: p.id,
          ok: false as const,
          message: "Provider request failed",
        };
      }
    }),
  );
  const all: ContentItem[] = outcomes.flatMap((o) => (o.ok ? o.items : []));
  const status: ProviderStatus[] = [
    ...outcomes.map(({ provider, ok, ...rest }) => ({
      provider,
      ok,
      message: "message" in rest ? rest.message : undefined,
    })),
    ...denied.map((p) => ({
      provider: p.id,
      ok: false,
      message: "UNPAYWALL_EMAIL is not configured",
    })),
  ];
  let results = rank(query, dedupe(all));
  if (input.from || input.to) {
    results = results.filter((item) => {
      if (!item.publicationDate) return false;

      const publicationDate = item.publicationDate.slice(0, 10);
      return (
        (!input.from || publicationDate >= input.from) &&
        (!input.to || publicationDate <= input.to)
      );
    });
  }
  if (input.openAccessOnly)
    results = results.filter((x) => x.accessType === "OPEN_ACCESS");
  return {
    results: results.slice(0, limit),
    providerStatus: status,
    deterministic: true,
  };
}
