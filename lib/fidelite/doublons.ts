import { prisma, type Tx } from "@/lib/db";
import { journaliser } from "@/lib/journal";
import { ErreurMetier } from "@/lib/resultat";
import { crediter } from "./cartes";
import { solde } from "./parcours";

/** Deux cartes dans le même iPhone : il s'inscrit avec le même identifiant pour chacune. C'est la preuve qu'elles sont au même client. */
async function paire(tx: Tx, carteId: string) {
  const avec = { recompenses: { where: { statut: { in: ["DISPONIBLE", "REMISE"] } }, select: { id: true } } };
  const c = await tx.carte.findUnique({ where: { id: carteId }, include: { ...avec, appareils: { select: { appareilId: true } } } });
  if (!c || c.statut !== "ACTIVE" || !c.appareils.length) return null;
  const autre = await tx.carte.findFirst({ where: { statut: "ACTIVE", id: { not: c.id }, appareils: { some: { appareilId: { in: c.appareils.map((a) => a.appareilId) } } } }, include: avec, orderBy: { createdAt: "asc" } });
  if (!autre) return null;
  // Une carte qui a déjà eu un cadeau reste : déplacer ses points le donnerait deux fois.
  const entamee = (x: { tour: number; recompenses: unknown[] }) => x.tour > 1 || x.recompenses.length > 0;
  if (entamee(c) && entamee(autre)) return null;
  const [ancienne, recente] = c.createdAt <= autre.createdAt ? [c, autre] : [autre, c];
  const retiree = entamee(recente) ? ancienne : recente;
  return { autre, retiree, gardee: retiree === ancienne ? recente : ancienne };
}

export async function autreCarteDuTelephone(carteId: string) {
  const p = await paire(prisma, carteId);
  return p && { numero: p.autre.numero, points: solde(p.autre), gardee: p.gardee.numero };
}

/** Réunit les points sur une carte et bloque l'autre, à la demande du client. */
export async function regrouperCartes(jeton: string) {
  return prisma.$transaction(async (tx) => {
    const c = await tx.carte.findUnique({ where: { jeton }, select: { id: true } });
    const p = c && (await paire(tx, c.id));
    if (!p) throw new ErreurMetier("Il n'y a qu'une carte dans ce téléphone.");
    const { gardee, retiree } = p;
    const pris = await tx.carte.updateMany({ where: { id: retiree.id, statut: "ACTIVE" }, data: { statut: "BLOQUEE", majLe: new Date() } });
    if (!pris.count) throw new ErreurMetier("Ces cartes sont déjà réunies.");
    // Relu après le verrou : un achat a pu arriver entre-temps.
    const points = solde(await tx.carte.findUniqueOrThrow({ where: { id: retiree.id } }));
    await crediter(tx, retiree.id, -points, { type: "AJUSTEMENT", libelle: `Points passés sur ${gardee.numero}`, cleUnique: `reunion:${retiree.id}:sortie` });
    await crediter(tx, gardee.id, points, { type: "AJUSTEMENT", libelle: `Points de la carte ${retiree.numero}`, cleUnique: `reunion:${retiree.id}:entree` });
    // Un remboursement futur se fera sur la carte gardée.
    await tx.commande.updateMany({ where: { carteId: retiree.id }, data: { carteId: gardee.id } });
    await journaliser({ action: "carte.reunion", carteId: gardee.id, resume: `Carte ${retiree.numero} réunie avec ${gardee.numero} (${points} points)` }, tx);
    return { gardeeId: gardee.id, retireeId: retiree.id, jeton: gardee.jeton, retiree: retiree.numero };
  });
}
