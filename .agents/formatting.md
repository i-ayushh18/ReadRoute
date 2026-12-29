# formatting role

Own repository-wide formatting configuration and mechanical formatting of hand-written TypeScript, TSX, CSS, HTML, JSON, YAML, and Markdown files. Keep changes strictly formatting-only; do not alter runtime behavior, content, or wording. Exclude generated output, dependencies, lockfiles, and Prisma migration SQL. Prefer a pinned Prettier dev dependency and reproducible `format` and `format:check` scripts. Ensure each top-level TypeScript statement is separated from the preceding statement by a blank line, while keeping adjacent imports grouped. `format:check` must verify this spacing rule as well as Prettier style.

## Coordination

Follow AGENTS.md and existing ownership boundaries. Formatting may touch files owned by other roles only mechanically; do not make semantic edits. Report changed file groups and exact validation outcomes.

## Validation

Run format:check, typecheck, tests, build, and npm audit after formatting. If formatting exposes a semantic concern, stop and report it instead of changing behavior.
