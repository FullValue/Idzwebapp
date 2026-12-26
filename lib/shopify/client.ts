import { createHmac, timingSafeEqual } from "node:crypto";
import { ErreurAcces, jetonValide, renouvelerJeton, type BoutiqueAcces } from "./acces";

export const VERSION_API = "2026-10";

export class ErreurShopify extends Error {}

/** Lecture Admin GraphQL. Le jeton reste côté serveur et se renouvelle tout seul. */
export async function requeteShopify<T>(b: BoutiqueAcces, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const envoyer = (jeton: string) =>
    fetch(`https://${b.domaine}/admin/api/${VERSION_API}/graphql.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": jeton },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    }).catch(() => { throw new ErreurShopify("Shopify ne répond pas."); });
  let rep: Response;
  try {
    rep = await envoyer(await jetonValide(b));
    if (rep.status === 401) rep = await envoyer(await renouvelerJeton(b));
  } catch (e) {
    throw e instanceof ErreurAcces ? new ErreurShopify(e.message) : e;
  }
  if (rep.status === 401 || rep.status === 403) throw new ErreurShopify("Accès refusé par Shopify : l'app n'a pas les droits demandés.");
  if (rep.status === 429) throw new ErreurShopify("Trop d'appels à Shopify, nouvel essai au prochain passage.");
  if (!rep.ok) throw new ErreurShopify(`Shopify a répondu ${rep.status}.`);
  const json = (await rep.json()) as { data?: T; errors?: { message: string }[] };
  if (json.errors?.length) throw new ErreurShopify(json.errors.map((e) => e.message).join(" ; "));
  return json.data as T;
}

/** Signature d'un webhook : HMAC-SHA256 du corps brut avec le secret de l'app. */
export function signatureValide(corps: string, entete: string | null, secret: string): boolean {
  if (!entete || !secret) return false;
  const calcule = createHmac("sha256", secret).update(corps, "utf8").digest();
  const recu = Buffer.from(entete, "base64");
  return recu.length === calcule.length && timingSafeEqual(recu, calcule);
}
