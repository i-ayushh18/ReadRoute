# Testing and verification

## Automated coverage

`npm test` runs Vitest tests in `tests/`. The current suite uses synthetic records and mocked `fetch` responses to cover DOI normalization, DOI and canonical-ID deduplication, abstract merge behavior, ranking order, conservative retrieval-rights decisions, provider metadata mapping, malformed and oversized provider responses, unsafe source-link rejection, Unpaywall's missing-email behavior, search query/date bounds, and search degradation when one provider fails. These tests make no live provider requests.

The current suite includes an in-process MCP Streamable HTTP initialize/tools-list flow and missing-token denial. It does not exercise Prisma persistence, cache behavior, credit idempotency, workspace ownership, token revocation, or MCP tool invocation against PostgreSQL. Those remain unverified until database-backed tests are available.

## Integration and end-to-end coverage

Integration checks cover database persistence, cache behavior, workspace edits, attribution, and concurrent ledger operations. End-to-end checks cover account/token setup → MCP search → authorized retrieval decision → workspace creation → web edit → refresh persistence. If authenticated Claude is unavailable, report protocol-level MCP evidence and leave Claude connector validation pending.

Run `npm test`, `npm run typecheck`, and `npm run build` when dependencies are installed. A passing unit suite is not evidence of database-backed or end-to-end behavior. On 2026-12-28, a separate one-request live smoke check succeeded against OpenAlex and Crossref; it did not verify terms, long-running reliability, Unpaywall (email not configured), or Claude. Audit dependencies, environment names, outbound destinations, and background jobs for zero runtime AI. Do not conflate mocked and live evidence.
