import { PrismaClient } from "@prisma/client";
import { adresseBase } from "./adresse-base";

const global_ = globalThis as unknown as { prisma?: PrismaClient };

function creer() {
  const brut = process.env.DATABASE_URL;
  // Une base qui se réveille peut mettre quelques secondes : l'opération attend au lieu d'échouer.
  const transactionOptions = { maxWait: 10_000, timeout: 20_000 };
  return new PrismaClient({ transactionOptions, ...(brut ? { datasourceUrl: adresseBase(brut) } : {}) });
}
export const prisma = global_.prisma ?? creer();
global_.prisma = prisma;

export type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

export const estDoublon = (e: unknown) => typeof e === "object" && e !== null && "code" in e && e.code === "P2002";
