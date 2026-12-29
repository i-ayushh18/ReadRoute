import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import cors from "cors";
import {
  contentSecurityPolicy,
  crossOriginEmbedderPolicy,
  crossOriginOpenerPolicy,
  crossOriginResourcePolicy,
  originAgentCluster,
  referrerPolicy,
  strictTransportSecurity,
  xContentTypeOptions,
  xDnsPrefetchControl,
  xDownloadOptions,
  xFrameOptions,
  xPermittedCrossDomainPolicies,
  xXssProtection,
} from "helmet";
import crypto from "node:crypto";
import path from "node:path";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { searchContent } from "./services/search.js";
import { providers } from "./providers/index.js";
import { registerMcp } from "./mcp/server.js";
import { persistMetadata } from "./services/persistence.js";
import { requireCredentialId, requireUserId } from "./services/auth-context.js";

const app = express();

const prisma = new PrismaClient();

const appBaseUrl =
  process.env.APP_BASE_URL ??
  (process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "http://localhost:3000");

app.disable("x-powered-by");

app.use(
  contentSecurityPolicy(),
  crossOriginEmbedderPolicy(),
  crossOriginOpenerPolicy(),
  crossOriginResourcePolicy(),
  originAgentCluster(),
  referrerPolicy(),
  strictTransportSecurity(),
  xContentTypeOptions(),
  xDnsPrefetchControl(),
  xDownloadOptions(),
  xFrameOptions(),
  xPermittedCrossDomainPolicies(),
  xXssProtection(),
);

app.use(cors({ origin: appBaseUrl }));

app.use(express.json({ limit: "64kb" }));

async function identify(token: string) {
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  return prisma.apiCredential.findFirst({
    where: { tokenHash, revokedAt: null, scopes: { has: "readroute:all" } },
    include: { user: true },
  });
}

async function auth(req: Request, res: Response, next: NextFunction) {
  try {
    const header = req.header("authorization");
    const match = header?.match(/^Bearer\s+(\S+)$/i);
    const token = match?.[1];
    if (!token) {
      res.status(401).json({ error: "Bearer token required" });
      return;
    }
    const credential = await identify(token);
    if (!credential) {
      res.status(401).json({ error: "Invalid or revoked ReadRoute token" });
      return;
    }
    req.userId = credential.userId;
    req.credentialId = credential.id;
    next();
  } catch {
    res.status(503).json({ error: "Authentication storage unavailable" });
  }
}

app.get("/api/v1/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, service: "readroute" });
  } catch {
    res
      .status(503)
      .json({ ok: false, service: "readroute", database: "unavailable" });
  }
});

app.get("/api/v1/providers", (_req, res) =>
  res.json(
    providers.map((p) => ({
      id: p.id,
      name: p.name,
      enabled: p.id !== "unpaywall" || Boolean(process.env.UNPAYWALL_EMAIL),
      capabilities: p.capabilities,
    })),
  ),
);

app.delete("/api/v1/tokens/current", auth, async (req, res) => {
  await prisma.apiCredential.update({
    where: { id: requireCredentialId(req) },
    data: { revokedAt: new Date() },
  });
  res.json({ revoked: true });
});

const searchSchema = z
  .object({
    query: z.string().trim().min(2).max(300),
    providers: z
      .array(
        z
          .string()
          .refine((id) => providers.some((provider) => provider.id === id)),
      )
      .max(providers.length)
      .optional(),
    limit: z.number().int().min(1).max(30).optional(),
    openAccessOnly: z.boolean().optional(),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
  })
  .refine((input) => !input.from || !input.to || input.from <= input.to, {
    path: ["to"],
    message: "to must be on or after from",
  });

app.post("/api/v1/search", auth, async (req, res) => {
  const parsed = searchSchema.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: "Invalid search request", details: parsed.error.issues });
    return;
  }
  const result = await searchContent(parsed.data);
  await prisma.usageEvent.create({
    data: {
      userId: requireUserId(req),
      operation: "search",
      outcome: result.providerStatus.some((s) => s.ok)
        ? "success"
        : "unavailable",
    },
  });
  res.json(result);
});

app.get("/api/v1/content/:provider/:id", auth, async (req, res) => {
  const providerId = String(req.params.provider);
  const contentId = String(req.params.id);
  if (contentId.length < 1 || contentId.length > 500) {
    res.status(400).json({ error: "Content id must be 1–500 characters" });
    return;
  }
  const p = providers.find((x) => x.id === providerId);
  const item = p ? await p.metadata(contentId) : null;
  if (!item) {
    res.status(404).json({ error: "Content not found" });
    return;
  }
  res.json(item);
});

app.post("/api/v1/content/:id/access", auth, (req, res) => {
  const contentId = String(req.params.id);
  if (contentId.length < 1 || contentId.length > 500) {
    res.status(400).json({ error: "Content id must be 1–500 characters" });
    return;
  }

  res.json({
    contentId,
    accessible: false,
    mode: "metadata-only",
    reason:
      "No verified redistribution and external-processing rights are recorded for this provider record.",
  });
});

const workspaceBody = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().max(4000).default(""),
  notes: z.string().max(50000).default(""),
  sourceContentIds: z.array(z.string().max(500)).max(100).default([]),
});

app.post("/api/v1/workspaces", auth, async (req, res) => {
  const p = workspaceBody.safeParse(req.body);
  if (!p.success) {
    res
      .status(400)
      .json({ error: "Invalid workspace", details: p.error.issues });
    return;
  }
  const sourceIds = [...new Set(p.data.sourceContentIds)];
  if (sourceIds.length) {
    const found = await prisma.contentItem.count({
      where: { id: { in: sourceIds } },
    });
    if (found !== sourceIds.length) {
      res
        .status(400)
        .json({ error: "One or more sourceContentIds do not exist" });
      return;
    }
  }
  const row = await prisma.researchWorkspace.create({
    data: {
      userId: requireUserId(req),
      title: p.data.title,
      description: p.data.description,
      notes: p.data.notes,
      sources: {
        create: sourceIds.map((contentItemId) => ({ contentItemId })),
      },
    },
    include: { sources: true },
  });
  res.status(201).json({
    ...row,
    url: `${appBaseUrl}/?workspace=${row.id}`,
  });
});

app.get("/api/v1/workspaces", auth, async (req, res) =>
  res.json(
    await prisma.researchWorkspace.findMany({
      where: { userId: requireUserId(req) },
      orderBy: { updatedAt: "desc" },
    }),
  ),
);

app.get("/api/v1/workspaces/:id", auth, async (req, res) => {
  const w = await prisma.researchWorkspace.findFirst({
    where: { id: String(req.params.id), userId: requireUserId(req) },
    include: { sources: { include: { contentItem: true } } },
  });
  if (!w) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  res.json(w);
});

app.patch("/api/v1/workspaces/:id", auth, async (req, res) => {
  const p = z
    .object({
      title: z.string().trim().min(1).max(160).optional(),
      description: z.string().max(4000).optional(),
      notes: z.string().max(50000).optional(),
    })
    .safeParse(req.body);
  if (!p.success) {
    res.status(400).json({ error: "Invalid workspace update" });
    return;
  }
  const owned = await prisma.researchWorkspace.findFirst({
    where: { id: String(req.params.id), userId: requireUserId(req) },
  });
  if (!owned) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  res.json(
    await prisma.researchWorkspace.update({
      where: { id: owned.id },
      data: p.data,
    }),
  );
});

app.delete("/api/v1/workspaces/:id", auth, async (req, res) => {
  const deleted = await prisma.researchWorkspace.deleteMany({
    where: { id: String(req.params.id), userId: requireUserId(req) },
  });
  if (deleted.count === 0) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  res.status(204).end();
});

app.post("/api/v1/workspaces/:id/sources", auth, async (req, res) => {
  const parsed = z
    .object({
      provider: z.enum(["openalex", "crossref", "unpaywall"]),
      contentId: z.string().min(1).max(500),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid source" });
    return;
  }
  const owned = await prisma.researchWorkspace.findFirst({
    where: { id: String(req.params.id), userId: requireUserId(req) },
  });
  if (!owned) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const adapter = providers.find((p) => p.id === parsed.data.provider);
  const item = adapter ? await adapter.metadata(parsed.data.contentId) : null;
  if (!item) {
    res.status(404).json({ error: "Source metadata not found" });
    return;
  }
  const content = await persistMetadata(prisma, item);
  await prisma.workspaceSource.upsert({
    where: {
      workspaceId_contentItemId: {
        workspaceId: owned.id,
        contentItemId: content.id,
      },
    },
    create: { workspaceId: owned.id, contentItemId: content.id },
    update: {},
  });
  res.status(201).json({
    id: content.id,
    title: content.title,
    attribution: item.originalUrl,
  });
});

app.get("/api/v1/usage", auth, async (req, res) => {
  const userId = requireUserId(req);
  const [account, events] = await Promise.all([
    prisma.creditAccount.findUnique({ where: { userId } }),
    prisma.usageEvent.count({ where: { userId } }),
  ]);
  res.json({
    demo: true,
    balanceUnits: account?.balanceUnits ?? 0,
    searchRequests: events,
    realPayments: false,
  });
});

registerMcp(app, auth, prisma);

const serverDir = path.dirname(fileURLToPath(import.meta.url));

const localWeb = path.join(serverDir, "web");

const vercelWeb = path.join(process.cwd(), "public");

const buildWeb = path.join(serverDir, "..", "web");

const webRoot = process.env.VERCEL
  ? vercelWeb
  : existsSync(path.join(localWeb, "index.html"))
    ? localWeb
    : existsSync(path.join(vercelWeb, "index.html"))
      ? vercelWeb
      : buildWeb;

app.use(express.static(webRoot));

app.get("/{*splat}", (req, res) => {
  if (req.path.startsWith("/api/") || req.path === "/mcp") {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.sendFile(path.join(webRoot, "index.html"));
});

app.use(
  (_error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (!res.headersSent) {
      res.status(500).json({ error: "Internal server error" });
    }
  },
);

const port = Number(process.env.PORT ?? 3000);

if (process.env.NODE_ENV !== "test")
  app.listen(port, () => console.log(`ReadRoute listening on ${port}`));
