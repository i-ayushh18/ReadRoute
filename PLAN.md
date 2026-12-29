# Implementation plan

## Dependency order

1. **Foundation:** contracts, configuration, documentation, zero-AI guardrails, local services.
2. **Core data:** database schema, normalized content, DOI normalization, deterministic ranking and deduplication.
3. **Providers:** OpenAlex, Crossref, Unpaywall adapters; bounded timeouts and graceful degradation; contract fixtures.
4. **Rights and access:** rights records, conservative policy, explicit retrieval denial absent evidence, attribution and cache boundaries.
5. **API and MCP:** user-scoped token authentication, provider listing, search, metadata/access, workspace, notes, and usage tools.
6. **Web:** discovery, persistent workspace editing, saved sources, providers, demo credits, and MCP connection instructions.
7. **Additional providers:** add ERIC and Hacker News metadata-only if core flow is stable; no arbitrary full-text fetch.
8. **Verification:** unit/contract/integration/MCP/security checks and zero-AI dependency/network audit.
9. **Deployment:** compose/CI and deployment guide; public deployment only with authorized hosting credentials.

## Parallel execution

Specialists may work concurrently on independent bounded areas (for example provider adapters, UI, and security review) once shared contracts and ownership are clear. Foundation/contracts precede dependent work; API/MCP integration depends on provider and access contracts; verification depends on the implementation it covers. The host currently supports at most four active agents including the coordinating agent, so concurrency is limited to available slots and additional work must wait. The coordinator owns integration and resolves shared-file or contract changes.

## Critical path

Foundation → contracts/schema → provider adapters and rights policy (these can be parallel after contracts are stable) → search/access services → REST/MCP → workspace UI → verification → deployment. Independent bounded tasks may overlap within these dependency gates. Rights policy must precede content retrieval. No real purchases or paid provider activation in MVP.

## Release evidence

Report implemented, mocked, live-verified, credential-dependent, future, and limited functionality separately. Do not claim public deployment without a reachable URL and verified endpoint. Hosting credentials are not assumed.
