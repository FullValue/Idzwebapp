import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";
import { oublierCommandes, releverCommandes } from "@/lib/fidelite/commandes";
import { detecterInactifs, traiterFile } from "@/lib/fidelite/messages";
import { oublierLimites } from "@/lib/fidelite/public";

export const maxDuration = 300;

/** Tous les quarts d'heure (Supabase, outils/en-ligne.mjs), et une fois par jour en secours (vercel.json) : commandes, messages dus, clients inactifs, ménage. Les deux joignent CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const recu = Buffer.from(req.headers.get("authorization") ?? ""), attendu = Buffer.from(`Bearer ${secret}`);
  if (!secret || recu.length !== attendu.length || !timingSafeEqual(recu, attendu)) return new Response(null, { status: 401 });
  // Commandes d'abord : un achat récent évite une relance « sans achat ».
  const site = await releverCommandes();
  await detecterInactifs();
  const file = await traiterFile();
  await Promise.all([oublierLimites(), oublierCommandes(), prisma.session.deleteMany({ where: { expireLe: { lt: new Date() } } }), prisma.tentativeConnexion.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 86_400_000) } } })]);
  return Response.json({ commandes: { lues: site.lues, cartes: site.cartes.length, erreur: site.erreur }, file });
}
