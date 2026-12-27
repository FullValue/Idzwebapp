import { prisma } from "@/lib/db";
import { lireProgramme } from "./cartes";
import { derniereOffre } from "./offres";
import { prochainPalier, solde } from "./parcours";

/** Tout ce que montre une carte : page web, site, Apple et Google Wallet. */
export async function apercuCarte(ou: { id: string } | { jeton: string }) {
  const carte = await prisma.carte.findUnique({
    where: ou,
    include: {
      _count: { select: { appareils: true } },
      recompenses: { where: { statut: "DISPONIBLE" }, orderBy: { points: "asc" } },
      mouvements: { where: { points: { not: 0 } }, orderBy: { createdAt: "desc" }, take: 8 },
      // EN_COURS compris : l'iPhone relit la carte pendant l'envoi.
      envois: { where: { statut: { in: ["ENVOYE", "EN_COURS"] } }, orderBy: { envoyeLe: "desc" }, take: 50 },
    },
  });
  if (!carte) return null;
  const programme = await lireProgramme();
  const points = solde(carte);
  return { carte, programme, paliers: programme.paliers, points, total: carte.pointsTotal, base: carte.pointsBase, prochain: prochainPalier(points, programme.paliers), offre: carte.accordOffres ? derniereOffre(carte.envois) : null, disponibles: carte.recompenses };
}
export type ApercuCarte = NonNullable<Awaited<ReturnType<typeof apercuCarte>>>;
