import { prisma } from "@/lib/db";
import { fabriquerPass } from "@/lib/fidelite/apple";
import { configApple } from "@/lib/fidelite/config";
import { depasseLimite, jetonValide, json } from "@/lib/fidelite/public";

type Ctx = { params: Promise<{ jeton: string }> };
/** Fichier .pkpass : l'iPhone propose aussitôt « Ajouter ». */
export async function GET(req: Request, { params }: Ctx) {
  if (await depasseLimite(req, "apple", 60)) return json({ message: "Trop d'appels." }, 429);
  if (!configApple()) return json({ message: "Apple Wallet n'est pas encore raccordé." }, 503);
  const { jeton } = await params;
  const c = jetonValide(jeton) ? await prisma.carte.findUnique({ where: { jeton } }) : null;
  const pass = c?.statut === "ACTIVE" ? await fabriquerPass(c.id) : null;
  if (!pass) return json({ message: "Carte introuvable." }, 404);
  return new Response(new Uint8Array(pass), { headers: { "Content-Type": "application/vnd.apple.pkpass", "Content-Disposition": 'attachment; filename="carte-idz.pkpass"', "Cache-Control": "no-store" } });
}
