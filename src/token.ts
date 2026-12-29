import { PrismaClient } from "@prisma/client";
import { createHash, randomBytes } from "node:crypto";

const email = process.argv[2]?.trim().toLowerCase();

if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  throw new Error("Usage: npm run token:create -- user@example.org");

const db = new PrismaClient();

try {
  const user = await db.user.upsert({
    where: { email },
    create: {
      email,
      credit: {
        create: { balanceUnits: Number(process.env.DEMO_CREDITS ?? 1000) },
      },
    },
    update: {},
  });
  const secret = `rr_${randomBytes(32).toString("base64url")}`;
  await db.apiCredential.create({
    data: {
      userId: user.id,
      tokenHash: createHash("sha256").update(secret).digest("hex"),
      scopes: ["readroute:all"],
    },
  });
  console.log(
    `ReadRoute token for ${email}: ${secret}\nCopy it now. It cannot be recovered from storage.`,
  );
} finally {
  await db.$disconnect();
}
