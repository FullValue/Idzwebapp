import { MARQUE } from "@/lib/marque";

/** Raccordements extérieurs, tous facultatifs : sans eux, la carte vit sur sa page web. */
const lire = (nom: string) => process.env[nom]?.trim() || null;
/** PEM ou JSON collé tel quel, ou encodé en base64. */
const lireBase64 = (nom: string) => {
  const v = lire(nom);
  return v && (v.startsWith("-----") || v.startsWith("{") ? v.replace(/\\n/g, "\n") : Buffer.from(v, "base64").toString("utf8"));
};
const enProduction = () => process.env.NODE_ENV === "production";
const sansBarre = (v: string) => v.replace(/\/+$/, "");

export const urlPublique = () => sansBarre(lire("APP_URL_PUBLIQUE") ?? (lire("VERCEL_PROJECT_PRODUCTION_URL") ? `https://${lire("VERCEL_PROJECT_PRODUCTION_URL")}` : "http://localhost:3100"));
export const urlSite = () => sansBarre(lire("SITE_URL_PUBLIQUE") ?? (enProduction() ? MARQUE.site : "http://localhost:3200"));
export const lienCarte = (jeton: string) => `${urlPublique()}/carte/${jeton}`;
/** Le jeton est après le # : il n'est jamais envoyé à Shopify. */
export const lienSite = (jeton: string, ouvre: "carte" | "offre" = "carte") => `${urlSite()}/#${ouvre}=${jeton}`;

export function configApple() {
  const passTypeId = lire("APPLE_WALLET_PASS_TYPE_ID"), teamId = lire("APPLE_WALLET_TEAM_ID");
  const certificat = lireBase64("APPLE_WALLET_CERTIFICAT"), cle = lireBase64("APPLE_WALLET_CLE"), wwdr = lireBase64("APPLE_WALLET_WWDR");
  if (!passTypeId || !teamId || !certificat || !cle || !wwdr) return null;
  return { passTypeId, teamId, certificat, cle, wwdr, motDePasse: lire("APPLE_WALLET_CLE_MOT_DE_PASSE") ?? undefined };
}
export function configGoogle() {
  const emetteur = lire("GOOGLE_WALLET_EMETTEUR_ID"), brut = lireBase64("GOOGLE_WALLET_COMPTE_SERVICE");
  if (!emetteur || !brut) return null;
  try {
    const j = JSON.parse(brut) as { client_email?: string; private_key?: string };
    return j.client_email && j.private_key ? { emetteur, email: j.client_email, clePrivee: j.private_key } : null;
  } catch {
    return null;
  }
}
export function configEmail() {
  const cle = lire("RESEND_API_KEY"), expediteur = lire("FIDELITE_EMAIL_EXPEDITEUR");
  return cle && expediteur ? { cle, expediteur } : null;
}
/** « demo » : en local, le bouton se voit même sans compte. */
export const etatWallet = (pret: boolean): "pret" | "demo" | "absent" => (pret ? "pret" : enProduction() ? "absent" : "demo");
