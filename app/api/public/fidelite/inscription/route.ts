import { prisma } from "@/lib/db";
import { envoyerEnsuite } from "@/lib/fidelite/apres";
import { envoyerEmail } from "@/lib/fidelite/canaux";
import { inscrire } from "@/lib/fidelite/cartes";
import { configEmail, lienCarte } from "@/lib/fidelite/config";
import { depasse, depasseLimite, json, lireCorps, preflight, vueParJeton } from "@/lib/fidelite/public";
import { ErreurMetier } from "@/lib/resultat";

/**
 * Inscription depuis le site. Une carte existante n'est jamais montrée à celui
 * qui tape le téléphone ou l'e-mail d'un autre : son lien part à l'adresse
 * déjà enregistrée.
 */
export async function POST(req: Request) {
  if (await depasseLimite(req, "inscription", 30)) return json({ statut: "erreur", message: "Trop d'essais. Réessayez dans une heure." }, 429);
  const c = await lireCorps(req);
  if (!c) return json({ statut: "erreur", message: "Formulaire illisible." }, 400);
  // Champ invisible : seul un robot le remplit.
  if (c.site_web) return json({ statut: "existe", emailEnvoye: false });
  const t = (k: string) => (typeof c[k] === "string" ? c[k].slice(0, 200) : "");
  try {
    const r = await inscrire({ prenom: t("prenom"), nom: t("nom"), telephone: t("telephone"), email: t("email"), accordOffres: c.accord === true });
    if (r.statut === "existe") {
      let emailEnvoye = false;
      if (configEmail() && !(await depasse(r.carteId, "rappel", 3, 1440))) {
        const carte = await prisma.carte.findUniqueOrThrow({ where: { id: r.carteId } });
        emailEnvoye = await envoyerEmail(carte.email, "Votre carte IDZ", `${carte.prenom}, voici le lien vers votre carte de fidélité.`, lienCarte(carte.jeton)).catch(() => false);
      }
      return json({ statut: "existe", emailEnvoye });
    }
    envoyerEnsuite(r.carteId);
    return json({ statut: "creee", jeton: r.jeton, carte: await vueParJeton(r.jeton) }, 201);
  } catch (e) {
    if (e instanceof ErreurMetier) return json({ statut: "erreur", message: e.message, champs: e.champs }, 422);
    console.error("[inscription]", e instanceof Error ? e.message : e);
    return json({ statut: "erreur", message: "L'inscription n'a pas abouti. Réessayez dans un instant." }, 500);
  }
}
export const OPTIONS = preflight;
