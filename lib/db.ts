import { PrismaClient } from "@prisma/client";
import { adresseBase } from "./adresse-base";

const global_ = globalThis as unknown as { prisma?: PrismaClient };

function creer() {
  const brut = process.env.DATABASE_URL;
  return brut ? new PrismaClient({ datasourceUrl: adresseBase(brut) }) : new PrismaClient();
}
export const prisma = global_.prisma ?? creer();
global_.prisma = prisma;

export type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

export const estDoublon = (e: unknown) => typeof e === "object" && e !== null && "code" in e && e.code === "P2002";
