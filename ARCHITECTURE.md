# Architecture

ReadRoute is a TypeScript modular monolith. The browser UI is served by the Express process; authenticated REST routes and the Streamable HTTP MCP endpoint use shared search, provider, and persistence modules. External providers are adapters; they cannot decide rights or access policy.

```text
Browser ── REST ──┐
MCP client ─ MCP ─┴── Express application
                       ├── deterministic search ── OpenAlex / Crossref / Unpaywall adapters
                       ├── metadata-only access decisions
                       ├── user-scoped workspace, credential, and usage services
                       └── Prisma ── PostgreSQL
```

Dependency direction: transports → application services → domain contracts. Provider adapters implement contracts and return normalized records. Domain code has no provider SDK or model dependency. Persistent full text is not enabled by default. Unknown rights result in metadata-only behavior.

A modular monolith avoids premature service boundaries. The current implementation uses PostgreSQL through Prisma for credentials, workspaces, metadata, and usage records. Redis appears in the local Compose file but the application does not currently connect to it or cache provider metadata. Search dispatches eligible provider calls concurrently with `Promise.all`; each provider has an in-process request ceiling and bounded timeout. These limits are per process, so they do not provide a shared or distributed capacity budget across replicas. Current integrations are OpenAlex, Crossref, and optionally configured Unpaywall. Positive retrieval is not implemented: access decisions are metadata-only and MCP retrieval returns a denial because no provider has recorded rights evidence. Provider connectivity and useful result availability depend on upstream services and are not established by this architecture description.

API credentials are required for REST/MCP routes; workspace queries enforce ownership. Specialist implementation work can run in parallel only across independent ownership areas, within available host slots, and subject to the dependency gates in [PLAN.md](PLAN.md).

See [DECISIONS.md](DECISIONS.md) for tradeoffs and [LICENSE_POLICY.md](LICENSE_POLICY.md) for content handling.
