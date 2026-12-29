# REST API

All endpoints are under `/api/v1`. JSON requests are size-limited and validated. Authenticated endpoints require `Authorization: Bearer <ReadRoute token>`. Tokens are per-user, revocable, and never accepted in query strings.

| Method/path                    | Purpose                                        |
| ------------------------------ | ---------------------------------------------- |
| `GET /health`                  | Liveness and database status (no secrets)      |
| `GET /providers`               | Capabilities and availability                  |
| `POST /search`                 | Structured deterministic multi-provider search |
| `GET /content/:provider/:id`   | User-visible normalized metadata               |
| `POST /content/:id/access`     | Conservative metadata-only access decision     |
| `POST /workspaces`             | Create workspace and optionally attach sources |
| `GET /workspaces`              | List owned workspaces                          |
| `GET /workspaces/:id`          | Read owned workspace and sources               |
| `PATCH /workspaces/:id`        | Edit title, description, notes                 |
| `DELETE /workspaces/:id`       | Delete an owned workspace and its source links |
| `POST /workspaces/:id/sources` | Attach a source                                |
| `GET /usage`                   | Measured usage and demo credit balance         |
| `DELETE /tokens/current`       | Revoke the bearer token used for this request  |

Search accepts a query, configured providers, optional ISO date bounds, open-access preference, and a bounded result limit. Date bounds exclude records with unknown publication dates. Results carry provider provenance, safe HTTP(S) source links, access type, rights metadata, and provider availability. Provider failures use a generic per-provider message while successful providers continue. Full-text access is currently denied unconditionally. See MCP tool equivalents in [MCP.md](MCP.md).
