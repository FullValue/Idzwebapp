import { prisma } from "@/lib/db";
import { apercuCarte } from "@/lib/fidelite/apercu";
import { lienGoogle } from "@/lib/fidelite/google";
import { depasseLimite, jetonValide, json } from "@/lib/fidelite/public";

type Ctx = { params: Promise<{ jeton: string }> };
/** Renvoie vers l'écran « Ajouter à Google Wallet ». */
export async function GET(req: Request, { params }: Ctx) {
  if (await depasseLimite(req, "google", 60)) return json({ message: "Trop d'appels." }, 429);
  const { jeton } = await params;
  const a = jetonValide(jeton) ? await apercuCarte({ jeton }) : null;
  if (!a || a.carte.statut !== "ACTIVE") return json({ message: "Carte introuvable." }, 404);
  const lien = lienGoogle(a);
  if (!lien) return json({ message: "Google Wallet n'est pas encore raccordé." }, 503);
  if (!a.carte.googleAjouteeLe) await prisma.carte.update({ where: { id: a.carte.id }, data: { googleAjouteeLe: new Date() } });
  return Response.redirect(lien, 302);
}
