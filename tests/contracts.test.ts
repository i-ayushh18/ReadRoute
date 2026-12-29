import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CrossrefAdapter,
  OpenAlexAdapter,
  UnpaywallAdapter,
} from "../src/providers/index.js";
import { searchContent } from "../src/services/search.js";
import {
  dedupe,
  mayRetrieve,
  metadataRights,
  normalizeDoi,
  rank,
  type ContentItem,
  type Rights,
} from "../src/types.js";

const item = (
  id: string,
  title: string,
  options: Partial<ContentItem> = {},
): ContentItem => ({
  id,
  canonicalId: id,
  provider: "test",
  title,
  authors: [],
  contentType: "RESEARCH_PAPER",
  accessType: "PUBLIC_METADATA",
  rights: { ...metadataRights },
  fetchedAt: "2026-01-01T00:00:00.000Z",
  ...options,
});

const fullyPermittedRights = (overrides: Partial<Rights> = {}): Rights => ({
  verified: true,
  licenseType: "CC BY",
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  commercialUseAllowed: true,
  storageAllowed: true,
  redistributionAllowed: true,
  externalAIProcessingAllowed: true,
  cacheScope: "PUBLIC",
  permissionEvidence: "explicit provider license",
  ...overrides,
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("content normalization and deterministic ranking contracts", () => {
  it.each([
    [" DOI: 10.1234/ABC ", "10.1234/abc"],
    ["https://doi.org/10.1234/ABC", "10.1234/abc"],
    ["http://dx.doi.org/10.1234/ABC", "10.1234/abc"],
  ])("normalizes %s", (input, expected) => {
    expect(normalizeDoi(input)).toBe(expected);
  });

  it.each([undefined, "", "not doi", "10.12/short-prefix", "10.1234/"])(
    "rejects malformed DOI %s",
    (value) => {
      expect(normalizeDoi(value)).toBeUndefined();
    },
  );

  it("deduplicates normalized DOI records and retains a missing abstract from a duplicate", () => {
    const records = [
      item("openalex:1", "Original title", { doi: "10.1234/ABC" }),
      item("crossref:2", "Duplicate title", {
        doi: "10.1234/abc",
        abstract: "Additional abstract",
      }),
    ];

    expect(dedupe(records)).toEqual([
      { ...records[0], abstract: "Additional abstract" },
    ]);
  });

  it("uses canonical IDs for records without DOI and keeps the first record for duplicates", () => {
    const first = item("openalex:1", "First", {
      canonicalId: "Provider:Shared",
    });
    const duplicate = item("crossref:2", "Second", {
      canonicalId: "provider:shared",
    });
    expect(dedupe([first, duplicate])).toEqual([first]);
  });

  it("ranks title matches above abstract-only matches and uses stable tie breakers", () => {
    const ranked = rank("consensus", [
      item("b", "Other", {
        abstract: "consensus",
        publicationDate: "2026-01-01",
      }),
      item("z", "Consensus methods B", { publicationDate: "2025-01-01" }),
      item("a", "Consensus methods A", { publicationDate: "2025-01-01" }),
    ]);

    expect(ranked.map(({ id }) => id)).toEqual(["a", "z", "b"]);
  });
});

describe("conservative rights decisions", () => {
  it("denies unknown metadata rights, even when external processing is not requested", () => {
    expect(mayRetrieve(metadataRights, false)).toBe(false);
  });

  it.each([
    { verified: false },
    { commercialUseAllowed: false },
    { storageAllowed: false },
    { redistributionAllowed: false },
    { permissionEvidence: undefined },
    { cacheScope: "METADATA_ONLY" as const },
    { cacheScope: "NO_CACHE" as const },
    { cacheScope: "USER" as const },
    { cacheScope: "ORGANIZATION" as const },
    { cacheScope: "SESSION" as const },
  ])("denies a record when a required permission is absent: %o", (override) => {
    expect(mayRetrieve(fullyPermittedRights(override), false)).toBe(false);
  });

  it("requires external-processing permission only for external processing", () => {
    const rights = fullyPermittedRights({ externalAIProcessingAllowed: false });
    expect(mayRetrieve(rights, false)).toBe(true);
    expect(mayRetrieve(rights, true)).toBe(false);
  });
});

describe("provider adapter contracts with mocked HTTP", () => {
  it("maps OpenAlex records to normalized, attributed metadata with conservative rights", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          results: [
            {
              id: "https://openalex.org/W123",
              title: "Open access study",
              doi: "https://doi.org/10.1234/ABC",
              authorships: [{ author: { display_name: "Ada Researcher" } }],
              primary_location: {
                landing_page_url: "https://publisher.example/article",
                source: { display_name: "Journal" },
              },
              open_access: { is_oa: true },
              publication_date: "2025-04-03",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const [result] = await new OpenAlexAdapter().search({
      query: "open access",
      limit: 5,
    });

    expect(result).toMatchObject({
      canonicalId: "doi:10.1234/abc",
      provider: "openalex",
      title: "Open access study",
      authors: ["Ada Researcher"],
      originalUrl: "https://publisher.example/article",
      accessType: "OPEN_ACCESS",
      rights: metadataRights,
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    const url = new URL(fetchMock.mock.calls[0]![0] as string);
    expect(url.origin).toBe("https://api.openalex.org");
    expect(url.searchParams.get("search")).toBe("open access");
  });

  it("maps Crossref DOI metadata and rejects malformed DOI before making a request", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: {
            DOI: "10.5678/XYZ",
            title: ["Crossref title"],
            author: [{ given: "Grace", family: "Hopper" }],
            URL: "https://doi.org/10.5678/xyz",
            publisher: "Example Press",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const adapter = new CrossrefAdapter();

    expect(await adapter.metadata("not-a-doi")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    const result = await adapter.metadata("crossref:10.5678/XYZ");
    expect(result).toMatchObject({
      canonicalId: "doi:10.5678/xyz",
      doi: "10.5678/xyz",
      authors: ["Grace Hopper"],
      publisher: "Example Press",
      rights: metadataRights,
    });
  });

  it("rejects malformed provider response shapes", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ results: [{ title: 42 }] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );

    await expect(
      new OpenAlexAdapter().search({ query: "malformed response" }),
    ).rejects.toThrow("Invalid provider response");
  });

  it("drops unsafe provider-supplied link schemes", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            results: [
              {
                id: "https://openalex.org/W123",
                title: "Untrusted link",
                primary_location: {
                  landing_page_url: "javascript:alert(1)",
                },
              },
            ],
          }),
          { status: 200 },
        ),
      ),
    );

    const [result] = await new OpenAlexAdapter().search({
      query: "untrusted link",
    });

    expect(result?.originalUrl).toBeUndefined();
  });

  it("rejects provider response bodies over the configured size cap", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("{}", {
          status: 200,
          headers: { "content-length": String(5 * 1024 * 1024 + 1) },
        }),
      ),
    );

    await expect(
      new OpenAlexAdapter().search({ query: "oversized response" }),
    ).rejects.toThrow("Provider response exceeds the size limit");
  });

  it("does not call Unpaywall without its configured email", async () => {
    const oldEmail = process.env.UNPAYWALL_EMAIL;
    delete process.env.UNPAYWALL_EMAIL;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    try {
      expect(
        await new UnpaywallAdapter().metadata("10.1234/example"),
      ).toBeNull();
      expect(
        await new UnpaywallAdapter().search({ query: "not a DOI" }),
      ).toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      if (oldEmail === undefined) delete process.env.UNPAYWALL_EMAIL;
      else process.env.UNPAYWALL_EMAIL = oldEmail;
    }
  });

  it("normalizes upstream HTTP errors into provider failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("unavailable", { status: 503 })),
    );
    await expect(
      new OpenAlexAdapter().search({ query: "error case" }),
    ).rejects.toThrow("upstream HTTP 503");
  });
});

describe("search orchestration contracts with mocked providers", () => {
  it("reports provider failures while returning deterministic results from successful providers", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: URL | RequestInfo) => {
        const url = String(input);
        if (url.startsWith("https://api.crossref.org/"))
          return new Response("unavailable", { status: 503 });
        return new Response(
          JSON.stringify({
            results: [
              {
                id: "https://openalex.org/W777",
                title: "Consensus indexing",
                doi: "10.1234/unique",
                authorships: [],
                open_access: { is_oa: false },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    );

    const result = await searchContent({
      query: "  consensus  ",
      providers: ["openalex", "crossref"],
      limit: 1,
    });

    expect(result.deterministic).toBe(true);
    expect(result.results).toHaveLength(1);
    expect(result.results[0]).toMatchObject({
      title: "Consensus indexing",
      canonicalId: "doi:10.1234/unique",
    });
    expect(result.providerStatus).toEqual([
      { provider: "openalex", ok: true, message: undefined },
      { provider: "crossref", ok: false, message: "Provider request failed" },
    ]);
  });

  it("validates query length before calling any provider", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(searchContent({ query: "x" })).rejects.toThrow(
      "query must be 2–300 characters",
    );
    await expect(searchContent({ query: "x".repeat(301) })).rejects.toThrow(
      "query must be 2–300 characters",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("validates and applies publication date bounds", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            results: [
              {
                id: "https://openalex.org/W1",
                title: "Inside the range",
                publication_date: "2025-04-03",
              },
              {
                id: "https://openalex.org/W2",
                title: "Outside the range",
                publication_date: "2024-04-03",
              },
            ],
          }),
          { status: 200 },
        ),
      ),
    );

    const result = await searchContent({
      query: "date filtering",
      providers: ["openalex"],
      from: "2025-01-01",
      to: "2025-12-31",
    });

    expect(result.results.map((entry) => entry.title)).toEqual([
      "Inside the range",
    ]);
    await expect(
      searchContent({ query: "date filtering", from: "2025-02-30" }),
    ).rejects.toThrow("from must be a valid ISO date");
    await expect(
      searchContent({
        query: "date filtering",
        from: "2025-12-31",
        to: "2025-01-01",
      }),
    ).rejects.toThrow("from must be on or before to");
  });
});
