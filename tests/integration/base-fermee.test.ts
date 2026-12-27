import { expect, it } from "vitest";
import { prisma } from "@/lib/db";

it("aucune table ouverte à l'API publique de Supabase", async () => {
  const ouvertes = await prisma.$queryRaw<{ tablename: string }[]>`SELECT tablename::text FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity`;
  expect(ouvertes).toEqual([]);
});
