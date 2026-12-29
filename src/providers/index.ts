import type { ContentItem, ProviderAdapter, SearchInput } from "../types.js";
import { metadataRights, normalizeDoi } from "../types.js";
import { z } from "zod";

const nullableString = z.string().nullish();

const openAlexWorkSchema = z
  .object({
    id: nullableString,
    title: nullableString,
    display_name: nullableString,
    doi: nullableString,
    authorships: z
      .array(
        z
          .object({
            author: z.object({ display_name: nullableString }).nullish(),
          })
          .passthrough(),
      )
      .optional(),
    primary_location: z
      .object({
        landing_page_url: nullableString,
        source: z.object({ display_name: nullableString }).nullish(),
      })
      .nullish(),
    open_access: z
      .object({ is_oa: z.boolean().optional(), oa_url: nullableString })
      .nullish(),
    publication_date: nullableString,
  })
  .passthrough();

const openAlexSearchSchema = z.object({
  results: z.array(openAlexWorkSchema).optional(),
});

const crossrefWorkSchema = z
  .object({
    DOI: nullableString,
    title: z.array(z.string()).optional(),
    author: z
      .array(
        z.object({
          given: nullableString,
          family: nullableString,
        }),
      )
      .optional(),
    URL: nullableString,
    "published-print": z
      .object({
        "date-parts": z
          .array(z.array(z.union([z.string(), z.number()])))
          .optional(),
      })
      .nullish(),
    created: z.object({ "date-time": nullableString }).nullish(),
    publisher: nullableString,
  })
  .passthrough();

const crossrefResponseSchema = z.object({
  message: z
    .object({
      DOI: nullableString,
      title: z.array(z.string()).optional(),
      author: z
        .array(
          z.object({
            given: nullableString,
            family: nullableString,
          }),
        )
        .optional(),
      URL: nullableString,
      "published-print": z
        .object({
          "date-parts": z
            .array(z.array(z.union([z.string(), z.number()])))
            .optional(),
        })
        .nullish(),
      created: z.object({ "date-time": nullableString }).nullish(),
      publisher: nullableString,
      items: z.array(crossrefWorkSchema).optional(),
    })
    .passthrough(),
});

const unpaywallResponseSchema = z.object({
  title: nullableString,
  year: z.union([z.string(), z.number()]).nullish(),
  best_oa_location: z
    .object({
      url_for_landing_page: nullableString,
      url: nullableString,
    })
    .nullish(),
  is_oa: z.boolean().optional(),
});

const maxResponseBytes = 5 * 1024 * 1024;

function parseResponse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);

  if (!parsed.success) {
    throw new Error("Invalid provider response");
  }

  return parsed.data;
}

function safeHttpUrl(value?: string | null): string | undefined {
  if (!value || value.length > 2048) return undefined;

  try {
    const url = new URL(value);
    if (
      (url.protocol !== "http:" && url.protocol !== "https:") ||
      url.username ||
      url.password
    ) {
      return undefined;
    }

    return url.toString();
  } catch {
    return undefined;
  }
}

const configuredTimeout = Number(process.env.PROVIDER_TIMEOUT_MS ?? 8000);

const timeoutMs = Number.isFinite(configuredTimeout)
  ? Math.min(60_000, Math.max(250, configuredTimeout))
  : 8000;

const providerBlockedUntil = new Map<string, number>();

async function json(url: string, signal?: AbortSignal) {
  const host = new URL(url).host;
  const blockedUntil = providerBlockedUntil.get(host) ?? 0;
  if (Date.now() < blockedUntil)
    throw new Error(
      `upstream rate limit active until ${new Date(blockedUntil).toISOString()}`,
    );
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener("abort", abort, { once: true });
  try {
    const r = await fetch(url, {
      headers: {
        accept: "application/json",
        "user-agent": "ReadRoute/0.1 (metadata discovery)",
      },
      signal: controller.signal,
    });
    if (r.status === 429) {
      const header = r.headers.get("retry-after");
      const seconds = header === null ? NaN : Number(header);
      const parsed = Number.isFinite(seconds)
        ? Date.now() + Math.max(0, seconds) * 1000
        : header
          ? Date.parse(header)
          : NaN;
      providerBlockedUntil.set(
        host,
        Number.isFinite(parsed) ? parsed : Date.now() + 60_000,
      );
    }
    if (!r.ok) throw new Error(`upstream HTTP ${r.status}`);

    const contentLength = Number(r.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > maxResponseBytes) {
      throw new Error("Provider response exceeds the size limit");
    }

    if (!r.body) {
      throw new Error("Provider response body is missing");
    }

    const reader = r.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        totalBytes += value.byteLength;
        if (totalBytes > maxResponseBytes) {
          await reader.cancel();
          throw new Error("Provider response exceeds the size limit");
        }

        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

function item(
  provider: string,
  id: string,
  title: string,
  authors: string[],
  doi?: string | null,
  url?: string | null,
  date?: string | null,
  abstract?: string,
  publisher?: string | null,
  accessType = "PUBLIC_METADATA",
): ContentItem {
  const d = normalizeDoi(doi);
  return {
    id: `${provider}:${id}`,
    canonicalId: d ? `doi:${d}` : `${provider}:${id}`,
    provider,
    title: title || "(untitled record)",
    authors,
    doi: d,
    originalUrl: safeHttpUrl(url),
    publicationDate: date ?? undefined,
    abstract,
    publisher: publisher ?? undefined,
    contentType: "RESEARCH_PAPER",
    accessType,
    rights: { ...metadataRights },
    fetchedAt: new Date().toISOString(),
  };
}

export class OpenAlexAdapter implements ProviderAdapter {
  id = "openalex";
  name = "OpenAlex";
  capabilities = ["search", "metadata", "open-access-location-discovery"];
  async search(input: SearchInput, signal?: AbortSignal) {
    const p = new URLSearchParams({
      search: input.query,
      per_page: String(Math.min(input.limit ?? 10, 50)),
    });
    const data = parseResponse(
      openAlexSearchSchema,
      await json(`https://api.openalex.org/works?${p}`, signal),
    );
    return (data.results ?? [])
      .map((x) =>
        item(
          this.id,
          x.id?.split("/").pop() ?? "",
          x.title ?? x.display_name ?? "",
          (x.authorships ?? [])
            .map((authorShip) => authorShip.author?.display_name)
            .filter((name): name is string => Boolean(name)),
          x.doi,
          x.primary_location?.landing_page_url ?? x.open_access?.oa_url,
          x.publication_date,
          undefined,
          x.primary_location?.source?.display_name,
          x.open_access?.is_oa ? "OPEN_ACCESS" : "PUBLIC_METADATA",
        ),
      )
      .filter(
        (x: ContentItem) =>
          !input.openAccessOnly || x.accessType === "OPEN_ACCESS",
      );
  }
  async metadata(id: string, signal?: AbortSignal) {
    const key = id.replace(/^openalex:/i, "");
    const x = parseResponse(
      openAlexWorkSchema,
      await json(
        `https://api.openalex.org/works/${encodeURIComponent(key)}`,
        signal,
      ),
    );
    return item(
      this.id,
      key,
      x.title ?? x.display_name ?? "",
      (x.authorships ?? [])
        .map((authorShip) => authorShip.author?.display_name)
        .filter((name): name is string => Boolean(name)),
      x.doi,
      x.primary_location?.landing_page_url ?? x.open_access?.oa_url,
      x.publication_date,
      undefined,
      x.primary_location?.source?.display_name,
      x.open_access?.is_oa ? "OPEN_ACCESS" : "PUBLIC_METADATA",
    );
  }
}

export class CrossrefAdapter implements ProviderAdapter {
  id = "crossref";
  name = "Crossref";
  capabilities = ["search", "metadata", "doi-resolution"];
  async search(input: SearchInput, signal?: AbortSignal) {
    const u = new URL("https://api.crossref.org/works");
    u.searchParams.set("query", input.query);
    u.searchParams.set("rows", String(Math.min(input.limit ?? 10, 50)));
    const d = parseResponse(
      crossrefResponseSchema,
      await json(u.toString(), signal),
    );
    return (d.message.items ?? []).map((x) =>
      item(
        this.id,
        x.DOI ?? "",
        x.title?.[0] ?? "",
        (x.author ?? []).map((author) =>
          [author.given, author.family].filter(Boolean).join(" "),
        ),
        x.DOI,
        x.URL,
        x["published-print"]?.["date-parts"]?.[0]?.join("-") ??
          x.created?.["date-time"]?.slice(0, 10),
        undefined,
        x.publisher,
      ),
    );
  }
  async metadata(id: string, signal?: AbortSignal) {
    const doi = normalizeDoi(id.replace(/^crossref:/i, ""));
    if (!doi) return null;
    const response = parseResponse(
      crossrefResponseSchema,
      await json(
        `https://api.crossref.org/works/${encodeURIComponent(doi)}`,
        signal,
      ),
    );
    const x = response.message;
    return item(
      this.id,
      doi,
      x.title?.[0] ?? "",
      (x.author ?? []).map((author) =>
        [author.given, author.family].filter(Boolean).join(" "),
      ),
      x.DOI,
      x.URL,
      x.created?.["date-time"]?.slice(0, 10),
      undefined,
      x.publisher,
    );
  }
}

export class UnpaywallAdapter implements ProviderAdapter {
  id = "unpaywall";
  name = "Unpaywall";
  capabilities = ["resolve-open-access-location"];
  async search(input: SearchInput, signal?: AbortSignal) {
    const doi = normalizeDoi(input.query);
    if (!doi) return [];
    const result = await this.metadata(doi, signal);
    return result &&
      (!input.openAccessOnly || result.accessType === "OPEN_ACCESS")
      ? [result]
      : [];
  }
  async metadata(id: string, signal?: AbortSignal) {
    const doi = normalizeDoi(id.replace(/^unpaywall:/i, ""));
    const email = process.env.UNPAYWALL_EMAIL;
    if (!doi || !email) return null;
    const d = parseResponse(
      unpaywallResponseSchema,
      await json(
        `https://api.unpaywall.org/v2/${encodeURIComponent(doi)}?email=${encodeURIComponent(email)}`,
        signal,
      ),
    );
    return item(
      this.id,
      doi,
      d.title ?? "",
      [],
      doi,
      d.best_oa_location?.url_for_landing_page ?? d.best_oa_location?.url,
      d.year ? String(d.year) : undefined,
      undefined,
      undefined,
      d.is_oa ? "OPEN_ACCESS" : "PUBLIC_METADATA",
    );
  }
}

export const providers: ProviderAdapter[] = [
  new OpenAlexAdapter(),
  new CrossrefAdapter(),
  new UnpaywallAdapter(),
];
