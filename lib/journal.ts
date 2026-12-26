import { prisma, type Tx } from "./db";

/** Trace d'un geste sensible. Ne jamais y mettre de secret ni de coordonnées. */
export async function journaliser(e: { auteur?: { nom: string } | null; action: string; carteId?: string | null; resume: string; details?: unknown }, tx: Tx = prisma) {
  await tx.journal.create({ data: { auteurNom: e.auteur?.nom ?? "Système", action: e.action, carteId: e.carteId ?? null, resume: e.resume, details: e.details === undefined ? null : JSON.stringify(e.details) } });
}
