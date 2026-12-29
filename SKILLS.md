# Reusable engineering skills

| Skill                                                          | Use when                         | Inputs and output                                | Dependencies / validation                     |
| -------------------------------------------------------------- | -------------------------------- | ------------------------------------------------ | --------------------------------------------- |
| [Architecture](skills/architecture/SKILL.md)                   | Changing boundaries or contracts | Change goal; module map and decision record      | Shared types; dependency review               |
| [Provider integration](skills/provider-integration/SKILL.md)   | Adding a content source          | Official docs and terms; normalized adapter      | Provider contracts, mocked tests, limits      |
| [MCP development](skills/mcp-development/SKILL.md)             | Changing remote assistant tools  | Tool contract and auth; MCP endpoint             | Official MCP SDK and protocol checks          |
| [Caching and licensing](skills/caching-and-licensing/SKILL.md) | Storing/serving content          | Rights evidence and tenant; access decision      | License policy, scope/expiry tests            |
| [Credit accounting](skills/credit-accounting/SKILL.md)         | Recording usage                  | Idempotency key and integer amount; ledger event | Database transaction and concurrency tests    |
| [Frontend development](skills/frontend-development/SKILL.md)   | Changing user workflows          | Workflow and data contract; accessible UI        | API contract, keyboard/responsive review      |
| [Testing](skills/testing/SKILL.md)                             | Adding or verifying behavior     | Acceptance criteria; evidence report             | Mock, integration, MCP, security validation   |
| [Deployment](skills/deployment/SKILL.md)                       | Packaging or deploying           | Target and credentials; reproducible deployment  | Docker/CI, migrations, health and live checks |

## Agent role definitions

Specialist role definitions and ownership are in [`.agents/`](.agents/) and [AGENTS.md](AGENTS.md). Independent work can proceed concurrently with disjoint file ownership; integration follows the dependency order in [PLAN.md](PLAN.md). The current host permits at most four active agents total, including the coordinator, so at most three delegated specialists can run simultaneously. Schedule additional roles in parallel waves as slots free up. The coordinator integrates all work and resolves cross-module changes.
