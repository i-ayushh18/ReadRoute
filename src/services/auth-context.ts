import type { Request } from "express";

export function requireUserId(req: Request): string {
  if (!req.userId) {
    throw new Error("Authenticated user context is missing");
  }

  return req.userId;
}

export function requireCredentialId(req: Request): string {
  if (!req.credentialId) {
    throw new Error("Authenticated credential context is missing");
  }

  return req.credentialId;
}
