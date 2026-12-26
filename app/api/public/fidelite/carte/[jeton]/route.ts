import { depasseLimite, json, preflight, vueParJeton } from "@/lib/fidelite/public";

type Ctx = { params: Promise<{ jeton: string }> };
/** Carte d'un client, à partir de son jeton secret. */
export async function GET(req: Request, { params }: Ctx) {
  if (await depasseLimite(req, "carte", 300)) return json({ message: "Trop d'appels." }, 429);
  const vue = await vueParJeton((await params).jeton);
  return vue ? json(vue) : json({ message: "Carte introuvable." }, 404);
}
export const OPTIONS = preflight;
