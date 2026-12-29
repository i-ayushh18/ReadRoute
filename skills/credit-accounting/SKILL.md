---
name: credit-accounting
description: Use integer credit units, append-only ledger rows, database transactions, unique idempotency keys, and no real payments. Validate duplicate and concurrent operations.
---

# credit-accounting

## Trigger and prerequisites

Use when a task changes credit-accounting behavior. Read AGENTS.md, the matching product policy, current code, and official docs where relevant. Agree on existing contracts before editing.

## Workflow

1. State the bounded files and acceptance criteria.
2. Inspect existing implementation and dependencies.
3. Implement the smallest complete change using shared contracts.
4. Add relevant deterministic tests and update user-facing documentation.
5. Run the checks required by TESTING.md and record exact evidence.

## Constraints and failure handling

Do not add runtime AI, secrets, unapproved paid services, arbitrary scraping, or unsupported claims. If terms, credentials, or infrastructure are unavailable, leave the capability disabled and document the concrete blocker. Never substitute mocked success for live evidence.

## Acceptance

Types compile; behavior matches the contract; failures are explicit; access is scoped; docs are updated; limitations are reported.
