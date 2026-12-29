# Run and connect to ReadRoute

This guide starts ReadRoute locally, creates an API key, and connects an MCP client. ReadRoute serves the web app, REST API, and Streamable HTTP MCP endpoint from the same app at `/mcp`. It uses bearer-token authentication; it does not have password-based signup or login.

## 1. Prerequisites

- Docker Desktop with its Linux engine running, or Docker Engine with the Compose plugin.
- Git, if you still need to clone the repository.
- A network connection so Docker can pull images and ReadRoute can reach OpenAlex and Crossref.
- Claude Code installed if you want to connect it directly to localhost. Claude.ai custom connectors require a publicly reachable HTTPS URL.
- Node.js 22.18+ and npm only if you want to run the project outside Docker.

Open a terminal in the repository root (`D:\VoloPay Assessment`) and check Docker:

```powershell
docker version
docker compose version
```

## 2. Start ReadRoute

Run this one command:

```powershell
docker compose up --build -d --wait
```

Compose builds the app image, starts PostgreSQL, waits for the database health check, applies Prisma migrations, then starts the app. The local endpoints are:

- Web app: `http://localhost:3000`
- Health: `http://localhost:3000/api/v1/health`
- MCP: `http://localhost:3000/mcp`

See container status and logs with:

```powershell
docker compose ps
docker compose logs -f app
```

Stop the app and database, keeping database contents:

```powershell
docker compose down
```

To also delete the local database and all its data:

```powershell
docker compose down --volumes
```

The default database credentials are for local development only. PostgreSQL is bound to the local machine and is not exposed publicly.

## 3. Create an API key

ReadRoute calls its API key an `rr_...` bearer token. Create one after the containers are healthy:

```powershell
docker compose exec app npm run token:create -- demo@example.com
```

Use your own email instead of `demo@example.com` if you prefer. The email identifies the local ReadRoute user; it does not send email or create an email login. The command prints the new random token once and stores only its SHA-256 hash in PostgreSQL. Save the token in a password manager. Do not commit it or paste it into a URL.

This ReadRoute token is the API key to provide to MCP clients. OpenAlex and Crossref do not need keys. Unpaywall is optional and uses the `UNPAYWALL_EMAIL` setting, not a login. No AI provider key is used or supported.

## 4. Choose how Claude reaches MCP

### Option A: Claude Code on the same computer

Claude Code can call the local HTTP endpoint directly; no tunnel is needed. Add the server using the token you just created:

```powershell
claude mcp add --transport http readroute http://localhost:3000/mcp --header "Authorization: Bearer rr_REPLACE_WITH_YOUR_TOKEN"
```

Replace the example value with the complete token printed in step 3. Keep it private. In Claude Code, run `/mcp` and confirm that `readroute` is connected. This works while Docker is running on that same computer.

The Claude Desktop app's **remote custom connector** is different: those requests come from Anthropic's cloud, so `localhost` points to Anthropic's systems, not your computer. Use a local MCP setup supported by that app, or use Option B for its remote connector. This project exposes Streamable HTTP; it does not provide a separate stdio command.

### Option B: Claude.ai online with an HTTPS tunnel

Claude.ai cannot reach your computer's `localhost` directly. It needs a public HTTPS address that forwards to local port `3000`. You can use ngrok or another tunnel service you manage, or deploy ReadRoute to your own HTTPS host.

For ngrok, install and authenticate ngrok using its instructions, then run this in a second terminal while Docker remains up:

```powershell
ngrok http 3000
```

Copy the HTTPS forwarding address ngrok displays, for example `https://example.ngrok-free.app`. Your MCP URL is that address followed by `/mcp`, such as `https://example.ngrok-free.app/mcp`. Keep the tunnel running while Claude uses the connector. If the tunnel address changes, update or recreate the connector. With another tunnel or your own host, use its public HTTPS address in the same way.

In Claude.ai, add a custom connector and enter the HTTPS MCP URL. Choose **API key** as the sign-in method. Paste the `rr_...` token from step 3 and choose **Authorization: Bearer** for **Send as**; Claude adds the `Bearer` prefix, so paste only the token itself. Save the connector and enable it in the conversation. The connector URL must be reachable from outside your computer; a URL that only opens on your machine will not work.

Treat the public tunnel URL as an internet-facing service. ReadRoute's API key protects the MCP requests, but anyone who obtains that key can act as its ReadRoute user. Use a dedicated token for the connector, keep it private, and stop the tunnel when you are done. Do not expose PostgreSQL's port.

Anthropic's current instructions distinguish local Claude Code MCP configuration from remote custom connectors. See [Claude Code MCP setup](https://code.claude.com/docs/en/mcp) and [Claude's remote custom connector guide](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp).

## 5. Use the web app and API

Open `http://localhost:3000`, paste your token into **ReadRoute token**, and select **Connect**. The browser keeps it in local storage and sends it as `Authorization: Bearer <token>` for authenticated requests. **Log out** clears the browser's saved token; it does not revoke the key.

To revoke a token, send this request while you still have the token:

```powershell
$token = Read-Host "ReadRoute token to revoke"
$headers = @{ Authorization = "Bearer $token" }
Invoke-RestMethod -Method Delete -Uri "http://localhost:3000/api/v1/tokens/current" -Headers $headers
```

Revocation immediately blocks that token in REST and MCP. To call search directly:

```powershell
$token = Read-Host "ReadRoute token"
$headers = @{ Authorization = "Bearer $token" }
$body = @{ query = "open metadata discovery"; limit = 5 } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "http://localhost:3000/api/v1/search" -Headers $headers -ContentType "application/json" -Body $body
```

## 6. Optional local configuration

Compose works with defaults. To set an Unpaywall email or adjust provider limits, create the ignored local environment file:

```powershell
Copy-Item .env.example .env
```

Edit `.env` and set `UNPAYWALL_EMAIL` if you want DOI-based Unpaywall lookups. Compose passes supported app settings into the container and uses the internal `postgres` hostname for the database. `REDIS_URL` and `MCP_BASE_URL` are placeholders not currently read by the app. Redis is not required or started by default.

## 7. Production deployment

### Deploy on Vercel

The app is configured for Vercel's Express deployment. The Vercel build generates the React site into `public/` for static delivery and builds the server; the Express app provides REST and MCP routes. Use a PostgreSQL service because the app persists users, API keys, workspaces, and saved sources in PostgreSQL.

1. Install the Vercel CLI, sign in, and link this directory to a Vercel project:

   ```powershell
   npm install --global vercel
   vercel login
   vercel link
   ```

   The project directory must be linked to a Git repository for Vercel Git deployments, or you can use the CLI to deploy this directory.

2. In the Vercel project, provision a PostgreSQL database through a provider you choose and add its connection string as the **Production** `DATABASE_URL` environment variable. Keep the credential in Vercel's environment settings. Add `UNPAYWALL_EMAIL` only if you want Unpaywall lookups. Do not add the local Compose database credentials.

3. Apply migrations using the production environment:

   ```powershell
   vercel env run --environment=production -- npm run db:migrate
   ```

4. Deploy the application:

   ```powershell
   vercel deploy --prod
   ```

   Use the production `*.vercel.app` URL printed by the CLI as the live application link. The MCP server link is the same URL followed by `/mcp`. `APP_BASE_URL` can be set to the production URL in project settings; if it is omitted, ReadRoute uses Vercel's `VERCEL_URL` value.

5. Check that `https://your-project.vercel.app/api/v1/health` returns `{ "ok": true, "service": "readroute" }`. Then create a dedicated evaluation credential:

   ```powershell
   vercel env run --environment=production -- npm run token:create -- evaluator@example.com
   ```

   This prints the `rr_...` bearer token once. That token is the temporary test API key; there is no password login. Deliver it only through the evaluation form's private credential field or another secure channel. Do not put it in this file, source control, or deployment logs. You can revoke it after evaluation with `DELETE /api/v1/tokens/current` using the token.

6. Verify the public web app, an authenticated API request, and an MCP `initialize` request using the public `/mcp` URL and the evaluation bearer token. For Claude.ai, add the public HTTPS MCP URL as a custom connector and choose **API key → Authorization: Bearer**. Do not enable Vercel Deployment Protection on the evaluator-facing deployment, as it would block unauthenticated health and browser access.

Vercel account access and production database credentials are not configured in this environment, so a public deployment URL and test token have not been created or verified yet. Vercel and database provider usage may incur charges; check the selected plans before provisioning resources. Provider request ceilings are process-local and do not coordinate across replicas. Full-text retrieval remains unavailable; metadata and authorized source links are the current content boundary. See [SECURITY.md](../SECURITY.md), [MCP.md](../MCP.md), and [PROVIDERS.md](../PROVIDERS.md) for current behavior and limitations.
