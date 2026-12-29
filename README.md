# ReadRoute

ReadRoute is a knowledge discovery and persistent research workspace MVP. It aggregates authorized metadata and source links through conventional provider APIs and exposes the same services to a web app, REST clients, and remote MCP clients.

**Zero runtime AI:** no model inference, AI API keys, embeddings, chatbot, or AI workers. External assistants can call MCP; they supply any reasoning and notes. Search ranking is deterministic. Unknown content rights mean metadata and original links only.

## Run locally with Docker

Requirement: Docker Desktop with its Linux engine running, or Docker Engine with the Compose plugin. From the repository root, start the web app, REST API, MCP endpoint, and PostgreSQL with:

```powershell
docker compose up --build -d --wait
```

Open `http://localhost:3000`. Create a user token with `docker compose exec app npm run token:create -- you@example.org`, then connect with that `rr_...` token. See the [step-by-step deployment guide](docs/deployment.md) for API usage, logout and revocation, provider configuration, validation, and production deployment. OpenAlex and Crossref need no API key; Unpaywall uses an optional configured email.

See [PLAN.md](PLAN.md), [ARCHITECTURE.md](ARCHITECTURE.md), [PROVIDERS.md](PROVIDERS.md), [LICENSE_POLICY.md](LICENSE_POLICY.md), [API.md](API.md), [MCP.md](MCP.md), [TESTING.md](TESTING.md), and [SECURITY.md](SECURITY.md).

## Deployment status

No public URL is claimed. A hosting account and production credentials are required to deploy and verify the public web and HTTPS MCP endpoints. See `docs/deployment.md` for the exact process.
