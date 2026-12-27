import { lireProgramme } from "@/lib/fidelite/cartes";
import { bandeSignature } from "@/lib/fidelite/dessins";
import { depasseLimite, ENTETES, json, preflight } from "@/lib/fidelite/public";

/** Dessin de la progression pour N points : le panier y montre l'arrivée après la commande. */
export async function GET(req: Request) {
  const brut = new URL(req.url).searchParams.get("points") ?? "";
  if (!/^\d{1,7}$/.test(brut)) return json({ message: "Nombre de points invalide." }, 400);
  if (await depasseLimite(req, "sillage", 600)) return json({ message: "Trop d'appels." }, 429);
  const { paliers } = await lireProgramme();
  return new Response(bandeSignature(paliers, Number(brut)), { headers: { ...ENTETES, "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=300", "Content-Security-Policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'" } });
}
export const OPTIONS = preflight;
