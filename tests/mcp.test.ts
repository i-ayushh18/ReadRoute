import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import type { PrismaClient } from "@prisma/client";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { registerMcp } from "../src/mcp/server.js";

describe("stateless Streamable HTTP MCP endpoint", () => {
  const app = express();
  app.use(express.json());
  const auth = (req: Request, res: Response, next: NextFunction) => {
    if (req.header("authorization") !== "Bearer test-token") {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
    (req as Request & { userId?: string }).userId = "test-user";
    next();
  };
  registerMcp(app, auth, {} as unknown as PrismaClient);
  let server: ReturnType<typeof app.listen>;
  let baseUrl = "";

  beforeAll(async () => {
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`;
  });
  afterAll(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  });
  async function responseMessage(response: globalThis.Response): Promise<{
    result?: {
      serverInfo?: { name?: string };
      tools?: Array<{ name: string }>;
    };
  }> {
    const text = await response.text();
    const data = text.split(/\r?\n/).find((line) => line.startsWith("data:"));
    if (!data) throw new Error(`MCP response omitted data event: ${text}`);
    return JSON.parse(data.slice("data:".length).trim()) as {
      result?: {
        serverInfo?: { name?: string };
        tools?: Array<{ name: string }>;
      };
    };
  }

  it("requires ReadRoute bearer authentication", async () => {
    const response = await fetch(baseUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {},
      }),
    });
    expect(response.status).toBe(401);
  });

  it("initializes and lists the registered tools without a database connection", async () => {
    const headers = {
      authorization: "Bearer test-token",
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-03-26",
    };
    const initialized = await fetch(baseUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "ReadRoute test", version: "1.0.0" },
        },
      }),
    });
    expect(initialized.status).toBe(200);
    const initBody = await responseMessage(initialized);
    expect(initBody.result?.serverInfo?.name).toBe("readroute");

    const response = await fetch(baseUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/list",
        params: {},
      }),
    });
    expect(response.status).toBe(200);
    const body = await responseMessage(response);
    expect(body.result?.tools?.map((tool) => tool.name)).toContain(
      "search_content",
    );
    expect(body.result?.tools?.map((tool) => tool.name)).toContain(
      "create_research_workspace",
    );
  });
});
