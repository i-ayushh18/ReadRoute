# Run and deploy ReadRoute

ReadRoute serves a web app, REST API, and Streamable HTTP MCP endpoint at `/mcp`. It uses a ReadRoute API key (`rr_...`) for authentication; it has no password-based login.

## Deploy on Vercel from GitHub

The repository is at [i-ayushh18/ReadRoute](https://github.com/i-ayushh18/ReadRoute), branch `main`. You do not need to run Git commands again to deploy this version.

### 1. Import the repository

1. Sign in to [Vercel](https://vercel.com/).
2. Select **Add New → Project**, connect GitHub if prompted, and import `i-ayushh18/ReadRoute`.
3. Keep the project root as the repository root. Vercel detects the Express app. Set the Node.js version to **22.x**.
4. The project defines a `vercel-build` script that generates Prisma Client and builds the server and web assets. Leave Output Directory unset; Vercel serves the generated `public/` assets and routes app requests to Express.

### 2. Create PostgreSQL and add environment variables

The app requires PostgreSQL for user keys, workspaces, and saved sources. In the Vercel project, provision or connect a PostgreSQL database using a provider available to your account. Review the provider's plan and costs before creating it.

In **Project → Settings → Environment Variables**, add these values for **Production**:

| Variable                           | Required    | Value                                                                                                                                                                                      |
| ---------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`                     | Yes         | The PostgreSQL connection string supplied by your database provider. Use the provider's Prisma-compatible connection string. Never use the local `localhost` URL from `.env.example` here. |
| `APP_BASE_URL`                     | Recommended | Your final public origin, for example `https://readroute-yourname.vercel.app`. If omitted, ReadRoute uses Vercel's deployment URL.                                                         |
| `UNPAYWALL_EMAIL`                  | Optional    | An email address for Unpaywall DOI lookups. Leave unset to keep Unpaywall disabled.                                                                                                        |
| `OPENALEX_MAX_REQUESTS_PER_MINUTE` | Optional    | Defaults to `30`.                                                                                                                                                                          |
| `CROSSREF_MAX_REQUESTS_PER_MINUTE` | Optional    | Defaults to `30`.                                                                                                                                                                          |
| `PROVIDER_TIMEOUT_MS`              | Optional    | Defaults to `8000`.                                                                                                                                                                        |
| `PROVIDER_MAX_RESULTS`             | Optional    | Defaults to `20`.                                                                                                                                                                          |
| `DEMO_CREDITS`                     | Optional    | Defaults to `1000`; these are demo units, not money.                                                                                                                                       |

Add the database URL as a sensitive environment value. Do not paste production credentials into GitHub, `.env.example`, or this chat. Do not configure `REDIS_URL` or `MCP_BASE_URL`; this app does not use them. No AI API key is required.

### 3. Apply the database migrations

Vercel builds the app, but the PostgreSQL schema must be migrated before use. On your computer, open a terminal in the project directory, install the Vercel CLI, sign in, and link this folder to the Vercel project:

```powershell
npm install --global vercel
vercel login
vercel link
```

After `DATABASE_URL` is saved in Vercel, run the checked-in migrations against Production:

```powershell
vercel env run --environment=production -- npm run db:migrate
```

This command reads the environment value from the linked Vercel project and does not write the database password into a local file.

### 4. Deploy and check the app

In Vercel, select **Deploy** for the imported project. Or deploy from the linked project folder with:

```powershell
vercel deploy --prod
```

Copy the Production domain from the Vercel deployment page. Check:

```text
https://your-project.vercel.app/api/v1/health
```

It should return `{ "ok": true, "service": "readroute" }`. If it returns `503`, confirm the Production `DATABASE_URL` is correct and migrations completed. Ensure Deployment Protection is off for the evaluator-facing Production deployment so evaluators can reach the app.

### 5. Create temporary test credentials

There is no username/password login. The app's test login credential is a ReadRoute API key. After the health check passes, run:

```powershell
vercel env run --environment=production -- npm run token:create -- evaluator@example.com
```

Replace the example email if desired. This creates the user if needed and prints a random `rr_...` token once. Copy it to the evaluation form's private **Test Login Credentials** field. Anyone with this token can use that user's ReadRoute data, so do not publish it in GitHub, this document, or a public issue. Revoke it after evaluation with `DELETE /api/v1/tokens/current` using that token.

### 6. Share the MCP URL and connect Claude

The MCP URL is the Production domain plus `/mcp`:

```text
https://your-project.vercel.app/mcp
```

In Claude.ai, add a custom connector using that URL, choose **API key**, paste only the `rr_...` token, and set **Send as → Authorization: Bearer**. Claude adds the `Bearer` prefix. For Claude Code, add the remote HTTP server and provide the token as its Authorization header:

```powershell
claude mcp add --transport http readroute https://your-project.vercel.app/mcp --header "Authorization: Bearer rr_REPLACE_WITH_YOUR_TOKEN"
```

Keep the token private. Run `/mcp` in Claude Code to check its connection. Vercel's [Express deployment guide](https://vercel.com/docs/frameworks/backend/express) describes the hosting model; [environment variable setup](https://vercel.com/docs/cli/env) documents the CLI commands used above.

## Local Docker run

Requirements: Docker Desktop with its Linux engine running, or Docker Engine with the Compose plugin. From the repository root, start the web app, REST API, MCP endpoint, and PostgreSQL:

```powershell
docker compose up --build -d --wait
```

Local URLs:

- Web app: `http://localhost:3000`
- Health: `http://localhost:3000/api/v1/health`
- MCP: `http://localhost:3000/mcp`

Create a local API key with:

```powershell
docker compose exec app npm run token:create -- demo@example.com
```

The local Compose database credentials are for development only. To stop the app and database while retaining data, run `docker compose down`. To also delete the local database volume, run `docker compose down --volumes`.

## Local `.env` file

`.env.example` contains local development defaults. To create a local file for Docker Compose or Prisma commands, run:

```powershell
Copy-Item .env.example .env
```

The provided `DATABASE_URL` points to the local Compose database. It will not work on Vercel because `localhost` there means the function container. Production values belong in Vercel **Project → Settings → Environment Variables**, not in a committed or uploaded `.env` file. Keep `.env` private; it is git-ignored.

## Other checks and limits

Run project checks locally with Node.js 22.18+:

```powershell
npm ci
npm run format:check
npm run typecheck
npm test
npm run build
npm audit
```

Tests use mocked provider responses; they do not verify the production database, live providers, or a Claude connection. No public deployment is claimed until the Vercel project is deployed and its web, API, and MCP endpoints are checked. Vercel and database provider usage may incur charges; confirm the selected plans first. Provider request ceilings are process-local and do not coordinate across replicas. Full-text retrieval remains unavailable; metadata and authorized source links are the current content boundary. See [SECURITY.md](../SECURITY.md), [MCP.md](../MCP.md), and [PROVIDERS.md](../PROVIDERS.md) for behavior and limitations.
