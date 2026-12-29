# Architecture decisions

## 2026-12-28 — Modular monolith

Use one TypeScript service boundary for REST and MCP with shared application services. This keeps authorization and rights decisions consistent and reduces MVP operational overhead.

## 2026-12-28 — Conservative rights defaults

Provider access links do not imply storage or redistribution rights. Unknown terms allow metadata and original source links only. Full-text retrieval and persistence remain disabled until permission is represented explicitly.

## 2026-12-28 — No runtime model dependency

Search ranking is deterministic lexical scoring. MCP callers supply structured queries and may supply notes; ReadRoute does not interpret or generate prose.

## 2026-12-28 — Free-provider guardrails

Provider calls use configured ceilings and bounded timeouts. Paid adapters and purchases default off. No provider overage behavior is intentionally implemented.

## 2026-12-28 — Deployment evidence

No hosting account or production credentials are provided. Local reproducibility is deliverable; public deployment is credential-dependent and must not be claimed until verified.

## 2026-12-28 — Parallel specialist work

Use bounded specialist workstreams for independent modules, with the coordinator retaining integration ownership. Parallel work is limited by the host's four active-agent slots including the coordinator; work beyond the available slots is queued. Contracts and dependency gates remain authoritative, so this does not make dependent implementation or verification safe to start early. Provider request ceilings are currently in-process and do not aggregate across service replicas.
