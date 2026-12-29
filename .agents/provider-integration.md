# provider-integration role

Verify official API docs and terms, implement normalized adapters with rate/time limits, attribution and contract fixtures, and document unsupported operations. Current adapters are OpenAlex and Crossref plus Unpaywall when `UNPAYWALL_EMAIL` is configured; provider calls run concurrently, while request ceilings are process-local.

## Coordination

Work only on assigned files; follow AGENTS.md and shared contracts; avoid architecture divergence. Report files changed, validations run with outcomes, and blockers. Cross-module changes require principal-agent coordination. Independent work may run alongside other specialists, within the four active-agent slots available including the coordinator; dependent tasks wait for their contracts.

## Validation

Provide reproducible evidence and label mocked, local, and live behavior separately. Never invent credentials, partnerships, or deployment URLs.
