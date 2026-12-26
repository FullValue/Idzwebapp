import { prisma } from "@/lib/db";
import { depasseLimite, jetonValide, json, preflight } from "@/lib/fidelite/public";

type Ctx = { params: Promise<{ jeton: string }> };
/** Interrogé après « Ajouter à Apple Wallet » : l'iPhone a-t-il rangé la carte ? */
export async function GET(req: Request, { params }: Ctx) {
  if (await depasseLimite(req, "wallet", 900)) return json({ message: "Trop d'appels." }, 429);
  const { jeton } = await params;
  const c = jetonValide(jeton) ? await prisma.carte.findUnique({ where: { jeton }, select: { _count: { select: { appareils: true } } } }) : null;
  return c ? json({ apple: c._count.appareils > 0 }) : json({ message: "Carte introuvable." }, 404);
}
export const OPTIONS = preflight;
