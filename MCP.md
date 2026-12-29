# Remote MCP

ReadRoute exposes the official TypeScript MCP SDK's Streamable HTTP transport at `/mcp`. The route accepts MCP `POST`, `GET`, and `DELETE` requests and requires the same `Authorization: Bearer <token>` credential as the REST API. Credentials are validated against ReadRoute's credential store and can be revoked with the REST token-revocation endpoint. Authentication requires the `readroute:all` scope; tool-specific MCP scopes are not implemented.

The transport is stateless (`sessionIdGenerator: undefined`). Every request is authenticated and handled by a newly configured MCP server instance. The MCP SDK handles protocol-level method and message validation. This local implementation has not been validated against a deployed Claude custom connector, its current transport requirements, or its authentication UX. Use a deployed HTTPS endpoint and a revocable ReadRoute credential when configuring a remote client; compatibility must be confirmed in that client.

## Tools

| Tool                        | Behavior                                                                                                                                                                      |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_providers`            | Lists provider IDs, names, and declared capabilities.                                                                                                                         |
| `search_content`            | Runs deterministic lexical metadata search; query is 2–300 characters, optional provider list has at most 3 configured entries, date bounds are ISO dates, and limit is 1–30. |
| `get_content_metadata`      | Looks up an OpenAlex, Crossref, or Unpaywall metadata record by provider ID and record identifier.                                                                            |
| `resolve_content_access`    | Always returns `accessible: false` and `metadata-only` because no verified redistribution and external-processing rights are recorded.                                        |
| `retrieve_content`          | Always returns an MCP tool error; no adapter has evidence that permits retrieval.                                                                                             |
| `create_research_workspace` | Creates a workspace for the authenticated user with caller-provided title, description, and notes.                                                                            |
| `get_research_workspace`    | Reads a workspace only when owned by the authenticated user.                                                                                                                  |
| `add_workspace_source`      | Fetches provider metadata and saves the record to an owned workspace, preserving its source URL as attribution.                                                               |
| `update_workspace_notes`    | Replaces notes on an owned workspace with caller-provided text.                                                                                                               |
| `get_credit_balance`        | Returns the user's demo credit balance and states that real payments are disabled.                                                                                            |
| `get_usage_summary`         | Returns recorded usage-event count and demo credit balance. MCP searches are not currently added to the REST usage-event count.                                               |
| `estimate_access_cost`      | Returns a null estimate because paid providers and purchases are disabled.                                                                                                    |

All workspace queries are user-scoped using the identity from the authenticated credential; tool inputs cannot select a user. Inputs have bounded schemas. Provider metadata and source links remain untrusted external data. The service does not synthesize notes or retrieve full text. Provider credentials are not returned by tools.

Local TypeScript checks establish compile-time compatibility with the installed SDK only. They do not demonstrate remote Claude protocol, connector, deployment, or authentication compatibility.
