# Provider register

Capabilities below distinguish discovery from content delivery. Review official terms before enabling production use; current terms can change.

| Provider               | MVP role                                       | Authentication                                                   | Full text                                                                         | Guardrails                                                                                                |
| ---------------------- | ---------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| OpenAlex               | Scholarly discovery and metadata               | Current API documentation; configure polite contact if requested | OA locations are discovery links; retrieval only with independent rights evidence | Free allowance, strict request ceiling, no paid overage; timeout is bounded to 250–60,000 ms              |
| Crossref               | DOI/bibliographic metadata                     | Public REST; polite identification recommended                   | Not a general full-text provider; abstracts may have separate rights              | Normalize DOI, preserve publisher link, handle rate limits; timeout is bounded to 250–60,000 ms           |
| Unpaywall              | DOI OA-location discovery and exact DOI lookup | Email parameter required                                         | Not a redistribution grant                                                        | Email from config; search only resolves a query that is itself a DOI; never copy based solely on location |
| ERIC (optional)        | Education metadata                             | Public API                                                       | Metadata only by default                                                          | Verify current API terms before enabling                                                                  |
| Hacker News (optional) | Technical story metadata                       | Public Firebase API                                              | Original story link only                                                          | Bounded story fetch; no arbitrary blog scraping                                                           |

The shared metadata request timeout is configured with `PROVIDER_TIMEOUT_MS` and clamped to 250–60,000 ms (8,000 ms by default). Per-provider search ceilings use `<PROVIDER>_MAX_REQUESTS_PER_MINUTE`; invalid values fall back to 30 requests per minute. An upstream HTTP 429 stops the current operation and applies the host's `Retry-After` delay to subsequent requests. Both the configured request counters and retry-after blocks are process-local; they do not coordinate across replicas or survive restart.

Official docs: [OpenAlex pricing](https://openalex.org/pricing), [OpenAlex full text](https://help.openalex.org/access/fulltext/), [Crossref REST](https://www.crossref.org/documentation/retrieve-metadata/rest-api/), [Unpaywall API](https://www.unpaywall.org/products/api), [ERIC API](https://eric.ed.gov/?api=), [Hacker News API](https://github.com/HackerNews/API).

## Verification snapshot — 2026-12-28

A one-result live metadata request succeeded against OpenAlex and Crossref using a generic query. This confirms those public endpoints were reachable at that moment; it does not establish current terms compliance, free-tier headroom, sustained reliability, or production authorization. Unpaywall was not live-tested because `UNPAYWALL_EMAIL` is not configured. Automated tests use mocked provider responses.

Provider adapters must document operations, field mapping, limits, terms evidence, retries/timeouts, fixture tests, and disabled capabilities. Credentials are optional non-AI provider credentials. No live provider result should be represented as verified unless a live request was executed successfully.
