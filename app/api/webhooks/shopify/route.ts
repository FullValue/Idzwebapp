import { dechiffrer } from "@/lib/chiffrement";
import { prisma } from "@/lib/db";
import { envoyerEnsuite } from "@/lib/fidelite/apres";
import { alignerCommande, depuisWebhook } from "@/lib/fidelite/commandes";
import { signatureValide } from "@/lib/shopify/client";

/** Commande créée, payée, modifiée, remboursée ou annulée : points tout de suite, sans attendre le relevé. */
export async function POST(req: Request) {
  const corps = await req.text();
  const b = await prisma.boutique.findUnique({ where: { id: "idz" } });
  if (!b || req.headers.get("x-shopify-shop-domain") !== b.domaine || !signatureValide(corps, req.headers.get("x-shopify-hmac-sha256"), dechiffrer(b.secretChiffre))) return new Response(null, { status: 401 });
  if (!(req.headers.get("x-shopify-topic") ?? "").startsWith("orders/")) return new Response(null, { status: 200 });
  const carteId = await alignerCommande(depuisWebhook(JSON.parse(corps)));
  if (carteId) envoyerEnsuite(carteId);
  return new Response(null, { status: 200 });
}
