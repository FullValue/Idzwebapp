import { apercuCarte } from "@/lib/fidelite/apercu";
import { bandePng } from "@/lib/fidelite/dessins";
import { depasseLimite, jetonValide, json } from "@/lib/fidelite/public";

type Ctx = { params: Promise<{ jeton: string }> };
/** Image de la progression pour Google Wallet (1032 x 336). */
export async function GET(req: Request, { params }: Ctx) {
  if (await depasseLimite(req, "bande", 3000)) return json({ message: "Trop de demandes." }, 429);
  const { jeton } = await params;
  const a = jetonValide(jeton) ? await apercuCarte({ jeton }) : null;
  if (!a) return json({ message: "Carte introuvable." }, 404);
  return new Response(new Uint8Array(await bandePng(a.paliers, a.points, a.base, 1032, 336)), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } });
}
