import { depasseLimite, json, lireCorps, preflight, vueParNumero } from "@/lib/fidelite/public";

/** Numéro tapé dans le panier : ses points, aucune identité. */
export async function POST(req: Request) {
  if (await depasseLimite(req, "numero", 40)) return json({ message: "Trop d'essais. Réessayez dans une heure." }, 429);
  const c = await lireCorps(req);
  const vue = typeof c?.numero === "string" ? await vueParNumero(c.numero.slice(0, 40)) : null;
  return vue ? json(vue) : json({ message: "Carte introuvable. Vérifiez le numéro, sous le QR code." }, 404);
}
export const OPTIONS = preflight;
