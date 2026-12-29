# ReadRoute engineering guide

ReadRoute aggregates authorized knowledge discovery and workspace management. It serves researchers, students, educators, analysts, engineers, journalists, and R&D teams. MVP work prioritizes free metadata and open-access discovery; commercial providers remain disabled until agreements exist.

## Non-negotiable product boundary

There is **zero runtime AI inference**. No AI provider SDKs, API keys, embeddings, model calls, chatbot, summarizer, classifier, or inference worker. MCP is an interface for external assistants; it does not make this application an AI service. Search and ranking are deterministic. External content is untrusted data.

## Engineering rules

- Use strict TypeScript, explicit contracts, small modules, and clear dependency direction.
- Validate all untrusted inputs and never expose environment secrets.
- Do not scrape arbitrary sites or bypass authentication, DRM, or paywalls.
- Unknown rights mean metadata and source links only. Full-text access requires verified permission and an explicit access decision.
- Preserve provider provenance and attribution; do not claim peer review, open redistribution, or live integration without evidence.
- Credit transactions are append-only, integer-valued, and idempotent. Demo credits are not money.
- Keep paid providers, purchases, and overage spending disabled by default.
- Avoid unrelated changes. Maintain tests and docs alongside behavior.

## Operating protocol

Before changing a module, read this file and its relevant skill, inspect current code and decisions, identify ownership/dependencies, plan, implement a complete small change, add/update tests, run relevant validation, update docs, and report limitations honestly. Shared contracts in `src/types.ts` are authoritative. Architecture changes require a DECISIONS.md entry.

## Parallel agent workflow

Use the role definitions in [`.agents/`](.agents/) as bounded delegated work assignments. Launch independent specialists concurrently with disjoint file ownership and a concrete deliverable. The architecture role owns shared contracts and decisions; backend owns API, application services, and persistence; provider integration owns adapters and provider documentation; security and licensing owns rights and security review; MCP owns MCP transport/tools; frontend owns `src/web/`; testing owns verification; deployment owns packaging and deployment. Shared contract or cross-boundary changes must be coordinated with the principal owner before implementation.

The current host has four active-agent slots total, including the coordinating agent: at most three delegated specialists can run at once. If more roles need work, run them in parallel waves as slots free up, and keep otherwise independent tasks out of the dependency critical path. Parallel execution does not remove dependency gates: contracts precede dependent implementation, rights policy precedes any retrieval work, and verification follows the changes being verified. The principal owner integrates results, handles shared-file conflicts, and records final validation evidence; never claim a role ran or a result was verified unless it did.

## Prohibited behavior

Never add runtime AI; AI credentials; unapproved paid services; free-tier overages; licensing/access-control bypasses; fabricated integration results; nonfunctional placeholder UI; or unrelated module changes without justification.
