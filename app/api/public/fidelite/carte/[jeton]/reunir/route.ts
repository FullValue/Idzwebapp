import { envoyerEnsuite } from "@/lib/fidelite/apres";
import { regrouperCartes } from "@/lib/fidelite/doublons";
import { depasseLimite, jetonValide, json, preflight, vueParJeton } from "@/lib/fidelite/public";
import { ErreurMetier } from "@/lib/resultat";

type Ctx = { params: Promise<{ jeton: string }> };
/** Deux cartes dans le même iPhone : le client n'en garde qu'une. */
export async function POST(req: Request, { params }: Ctx) {
  if (await depasseLimite(req, "reunir", 20)) return json({ message: "Trop d'essais. Réessayez dans une heure." }, 429);
  const { jeton } = await params;
  if (!jetonValide(jeton)) return json({ message: "Carte introuvable." }, 404);
  try {
    const r = await regrouperCartes(jeton);
    envoyerEnsuite(r.gardeeId);
    envoyerEnsuite(r.retireeId);
    return json({ jeton: r.jeton, retiree: r.retiree, carte: await vueParJeton(r.jeton) });
  } catch (e) {
    if (e instanceof ErreurMetier) return json({ message: e.message }, 409);
    console.error("[reunion]", e instanceof Error ? e.message : e);
    return json({ message: "Cela n'a pas abouti. Réessayez dans un instant." }, 500);
  }
}
export const OPTIONS = preflight;
