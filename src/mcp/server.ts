import type { Express, Request, Response, NextFunction } from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { providers } from "../providers/index.js";
import { searchContent } from "../services/search.js";
import type { PrismaClient } from "@prisma/client";
import { requireUserId } from "../services/auth-context.js";

export function registerMcp(
  app: Express,
  auth: (req: Request, res: Response, next: NextFunction) => void,
  db: PrismaClient,
) {
  // Streamable HTTP defines POST for client messages and GET/DELETE for optional
  // server streams and session termination. This endpoint is stateless, so the
  // SDK will return the appropriate protocol response for each method.
  app.all("/mcp", auth, async (req, res) => {
    const server = new McpServer({ name: "readroute", version: "0.1.0" });
    server.registerTool(
      "list_providers",
      {
        description: "List configured metadata and discovery providers.",
        inputSchema: {},
      },
      async () => ({
        content: [
          {
            type: "text",
            text: JSON.stringify(
              providers.map((p) => ({
                id: p.id,
                name: p.name,
                enabled:
                  p.id !== "unpaywall" || Boolean(process.env.UNPAYWALL_EMAIL),
                capabilities: p.capabilities,
              })),
            ),
          },
        ],
      }),
    );
    server.registerTool(
      "search_content",
      {
        description:
          "Search provider metadata using deterministic lexical ranking.",
        inputSchema: {
          query: z.string().min(2).max(300),
          providers: z
            .array(z.enum(["openalex", "crossref", "unpaywall"]))
            .max(3)
            .optional(),
          limit: z.number().int().min(1).max(30).optional(),
          openAccessOnly: z.boolean().optional(),
          from: z.iso.date().optional(),
          to: z.iso.date().optional(),
        },
      },
      async (args) => {
        const result = await searchContent(args);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      },
    );
    server.registerTool(
      "get_content_metadata",
      {
        description: "Resolve a DOI or provider record identifier to metadata.",
        inputSchema: {
          provider: z.enum(["openalex", "crossref", "unpaywall"]),
          id: z.string().min(1).max(500),
        },
      },
      async (args) => {
        const provider = providers.find((p) => p.id === args.provider);
        const value = provider ? await provider.metadata(args.id) : null;
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(value ?? { error: "not found" }),
            },
          ],
        };
      },
    );
    server.registerTool(
      "resolve_content_access",
      {
        description: "Return the conservative rights decision for a record.",
        inputSchema: { contentId: z.string().min(1).max(500) },
      },
      async ({ contentId }) => ({
        content: [
          {
            type: "text",
            text: JSON.stringify({
              contentId,
              accessible: false,
              mode: "metadata-only",
              reason:
                "No verified redistribution and external-processing rights recorded.",
            }),
          },
        ],
      }),
    );
    server.registerTool(
      "retrieve_content",
      {
        description:
          "Retrieve content only when recorded rights permit external processing.",
        inputSchema: { contentId: z.string().min(1).max(500) },
      },
      async ({ contentId }) => ({
        isError: true,
        content: [
          {
            type: "text",
            text: JSON.stringify({
              error: "content retrieval denied",
              contentId,
              reason:
                "No provider adapter currently has explicit redistribution and external-processing permission evidence.",
            }),
          },
        ],
      }),
    );
    server.registerTool(
      "create_research_workspace",
      {
        description:
          "Create a persistent workspace with caller-supplied notes.",
        inputSchema: {
          title: z.string().min(1).max(160),
          description: z.string().max(4000).optional(),
          notes: z.string().max(50000).optional(),
        },
      },
      async (args) => {
        const userId = requireUserId(req);
        const w = await db.researchWorkspace.create({
          data: {
            userId,
            title: args.title,
            description: args.description ?? "",
            notes: args.notes ?? "",
          },
        });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                id: w.id,
                url: `${process.env.APP_BASE_URL ?? "http://localhost:3000"}/?workspace=${w.id}`,
              }),
            },
          ],
        };
      },
    );
    server.registerTool(
      "get_research_workspace",
      {
        description: "Read a workspace owned by the authenticated user.",
        inputSchema: { id: z.string().min(1).max(200) },
      },
      async ({ id }) => {
        const w = await db.researchWorkspace.findFirst({
          where: { id, userId: requireUserId(req) },
          include: { sources: { include: { contentItem: true } } },
        });
        return {
          content: [
            { type: "text", text: JSON.stringify(w ?? { error: "not found" }) },
          ],
        };
      },
    );
    server.registerTool(
      "add_workspace_source",
      {
        description: "Add a provider metadata record to an owned workspace.",
        inputSchema: {
          workspaceId: z.string().min(1).max(200),
          provider: z.enum(["openalex", "crossref", "unpaywall"]),
          contentId: z.string().min(1).max(500),
        },
      },
      async (args) => {
        const userId = requireUserId(req);
        const w = await db.researchWorkspace.findFirst({
          where: { id: args.workspaceId, userId },
        });
        if (!w)
          return {
            isError: true,
            content: [{ type: "text", text: "Workspace not found" }],
          };
        const adapter = providers.find((p) => p.id === args.provider);
        const item = adapter ? await adapter.metadata(args.contentId) : null;
        if (!item)
          return {
            isError: true,
            content: [{ type: "text", text: "Source metadata not found" }],
          };
        const { persistMetadata } = await import("../services/persistence.js");
        const content = await persistMetadata(db, item);
        await db.workspaceSource.upsert({
          where: {
            workspaceId_contentItemId: {
              workspaceId: w.id,
              contentItemId: content.id,
            },
          },
          create: { workspaceId: w.id, contentItemId: content.id },
          update: {},
        });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                workspaceId: w.id,
                contentId: content.id,
                title: content.title,
                attribution: item.originalUrl,
              }),
            },
          ],
        };
      },
    );
    server.registerTool(
      "update_workspace_notes",
      {
        description: "Save caller-supplied notes on an owned workspace.",
        inputSchema: {
          id: z.string().min(1).max(200),
          notes: z.string().max(50000),
        },
      },
      async ({ id, notes }) => {
        const userId = requireUserId(req);
        const w = await db.researchWorkspace.findFirst({
          where: { id, userId },
        });
        if (!w)
          return {
            isError: true,
            content: [{ type: "text", text: "Workspace not found" }],
          };
        const saved = await db.researchWorkspace.update({
          where: { id },
          data: { notes },
        });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                id: saved.id,
                updatedAt: saved.updatedAt,
                notes: saved.notes,
              }),
            },
          ],
        };
      },
    );
    server.registerTool(
      "get_credit_balance",
      {
        description: "Read demo credit balance; no real money is charged.",
        inputSchema: {},
      },
      async () => {
        const userId = requireUserId(req);
        const account = await db.creditAccount.findUnique({
          where: { userId },
        });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                demo: true,
                balanceUnits: account?.balanceUnits ?? 0,
                realPayments: false,
              }),
            },
          ],
        };
      },
    );
    server.registerTool(
      "get_usage_summary",
      {
        description:
          "Read measured search request count and demo credit balance.",
        inputSchema: {},
      },
      async () => {
        const userId = requireUserId(req);
        const [count, account] = await Promise.all([
          db.usageEvent.count({ where: { userId } }),
          db.creditAccount.findUnique({ where: { userId } }),
        ]);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                searchRequests: count,
                demoCredits: account?.balanceUnits ?? 0,
                realPayments: false,
              }),
            },
          ],
        };
      },
    );
    server.registerTool(
      "estimate_access_cost",
      {
        description:
          "Estimate access cost. Paid access is disabled in this MVP.",
        inputSchema: { contentId: z.string().min(1).max(500) },
      },
      async ({ contentId }) => ({
        content: [
          {
            type: "text",
            text: JSON.stringify({
              contentId,
              estimate: null,
              currency: null,
              reason: "Paid providers and real purchases are disabled.",
            }),
          },
        ],
      }),
    );
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });
}
