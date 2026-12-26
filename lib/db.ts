import { PrismaClient } from "@prisma/client";

const global_ = globalThis as unknown as { prisma?: PrismaClient };

/** Réservoir de connexions assez large pour qu'une même instance serve plusieurs requêtes à la fois. */
function creer() {
  const brut = process.env.DATABASE_URL;
  if (!brut) return new PrismaClient();
  const url = new URL(brut);
  if (!url.searchParams.has("connection_limit")) url.searchParams.set("connection_limit", "10");
  if (!url.searchParams.has("pool_timeout")) url.searchParams.set("pool_timeout", "30");
  return new PrismaClient({ datasourceUrl: url.toString() });
}
export const prisma = global_.prisma ?? creer();
global_.prisma = prisma;

export type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

export const estDoublon = (e: unknown) => typeof e === "object" && e !== null && "code" in e && e.code === "P2002";
