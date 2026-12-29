# Content licensing and cache policy

ReadRoute stores bibliographic metadata and original links when provider terms permit. An accessible URL or an OpenAlex/Unpaywall location is not proof of redistribution permission. Unpaywall discovers access; it does not grant a license. Abstracts are treated separately because reuse rights may differ.

Every full-text item must have a rights record: provider, rights holder, license type/URL, commercial-use, storage, redistribution and external-AI-processing flags, excerpt allowance, cache scope, retention limit, evidence, and verification/expiry timestamps.

Scopes: `PUBLIC` requires explicit commercial reuse, storage and redistribution permission; `ORGANIZATION` requires matching organization entitlement; `USER` requires a user entitlement; `SESSION` is ephemeral and operation-bound; `NO_CACHE` is never persisted; `METADATA_ONLY` stores permitted metadata and source link only. Unknown rights default to `METADATA_ONLY`.

Before retrieval or cache service: normalize ID → verify current rights → verify user/organization entitlement → verify external processing if relevant → check scope and expiry → retrieve only via registered adapter → persist only when explicitly allowed → return attribution and restrictions → log access. Recheck rights before every restricted cache hit. Takedown or license change invalidates affected copies. Never bypass paywalls/DRM or infer permissions from free access.

MVP does not redistribute full text unless an adapter has documented permission evidence and the applicable flags are true. The baseline providers provide discovery/metadata and access locations, not blanket redistribution rights.

## Current MVP implementation status

The REST content-access endpoint and MCP `retrieve_content` tool currently deny every full-text request. Provider records carry metadata-only rights by default, and the application does not implement a positive retrieval path that reads or enforces `ContentLicense`, entitlement, cache-scope, expiry, or organization membership records. Treat the ordered checks above as required design for a future serving path, not as a claim that those checks are already operational. Do not enable retrieval until those checks are implemented and tested together; continue returning metadata and original links only where provider terms permit.
