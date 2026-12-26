import { prisma } from "@/lib/db";
import { panierRempli } from "@/lib/fidelite/cartes";
import { annulerOffres } from "@/lib/fidelite/messages";
import { depasseLimite, jetonValide, json, lireCorps, preflight } from "@/lib/fidelite/public";
import { TEXTE_ACCORD } from "@/lib/marque";

/** Gestes du client : panier rempli, Snapchat ouvert, offres arrêtées ou reprises. */
export async function POST(req: Request) {
  if (await depasseLimite(req, "evenement", 120)) return json({ ok: false }, 429);
  const c = await lireCorps(req);
  const jeton = c?.jeton;
  if (!jetonValide(jeton)) return json({ ok: false }, 400);
  if (c?.type === "panier") return json({ ok: await panierRempli(jeton) });
  if (c?.type === "snapchat") {
    await prisma.carte.updateMany({ where: { jeton, snapchatLe: null }, data: { snapchatLe: new Date() } });
    return json({ ok: true });
  }
  if (c?.type === "offres" && typeof c.accord === "boolean") {
    const accord = c.accord;
    const carte = await prisma.carte.findUnique({ where: { jeton }, select: { id: true, accordOffres: true } });
    if (!carte) return json({ ok: false }, 404);
    if (carte.accordOffres !== accord)
      await prisma.$transaction(async (tx) => {
        await tx.carte.update({ where: { id: carte.id }, data: accord ? { accordOffres: true, accordLe: new Date(), accordOrigine: "CARTE", accordTexte: TEXTE_ACCORD, arretLe: null, majLe: new Date() } : { accordOffres: false, arretLe: new Date(), majLe: new Date() } });
        if (!accord) await annulerOffres(tx, carte.id);
      });
    return json({ ok: true, accord });
  }
  return json({ ok: false }, 400);
}
export const OPTIONS = preflight;
