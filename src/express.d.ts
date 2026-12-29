import "express";

declare global {
  namespace Express {
    interface Request {
      userId?: string;
      credentialId?: string;
    }
  }
}

export {};
