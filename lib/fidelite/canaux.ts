import { prisma } from "@/lib/db";
import { MARQUE } from "@/lib/marque";
import { notifierApple } from "./apple";
import { configApple, configEmail, configGoogle, lienCarte, lienSite } from "./config";
import { majObjetGoogle, messageGoogle } from "./google";

const echapper = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function envoyerEmail(a: string, titre: string, message: string, lien: string, bouton = "Voir ma carte") {
  const c = configEmail();
  if (!c) return false;
  const html = `<!doctype html><html lang="fr"><body style="margin:0;background:#f5f5f7;font-family:-apple-system,Helvetica,Arial,sans-serif;color:#171717"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" style="max-width:480px;background:#fff;border-radius:22px" cellpadding="0" cellspacing="0"><tr><td style="padding:36px 32px"><p style="margin:0 0 28px;font-size:14px;font-weight:600;color:#8a681f">${MARQUE.nom}</p><h1 style="margin:0 0 12px;font-size:26px;line-height:1.15;letter-spacing:-.5px">${echapper(titre)}</h1><p style="margin:0 0 28px;font-size:16px;line-height:1.5;color:#444">${echapper(message)}</p><a href="${echapper(lien)}" style="display:inline-block;background:#171717;color:#fff;text-decoration:none;border-radius:99px;padding:14px 26px;font-size:16px">${echapper(bouton)}</a></td></tr></table><p style="max-width:440px;margin:20px auto 0;font-size:12px;line-height:1.5;color:#6b6b6b">Vous recevez cet e-mail car vous avez une carte de fidélité ${MARQUE.nom}. Vous pouvez arrêter les offres à tout moment depuis votre carte.</p></td></tr></table></body></html>`;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${c.cle}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: c.expediteur, to: [a], subject: titre, html, text: `${message}\n\n${lien}` }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`refusé (${r.status})`);
  return true;
}

/** Envoie un message partout où la carte existe. La carte en ligne le montre toujours. */
export async function diffuser(carteId: string, m: { id: string; titre: string; message: string; offre: boolean; email: boolean }) {
  const canaux = ["CARTE"], erreurs: string[] = [];
  const c = await prisma.carte.findUnique({ where: { id: carteId }, include: { appareils: true } });
  if (!c) return { canaux, erreurs };
  const essayer = async (canal: string, fn: () => Promise<boolean>) => {
    try {
      if (await fn()) canaux.push(canal);
    } catch (e) {
      erreurs.push(`${canal} : ${e instanceof Error ? e.message : "erreur"}`);
    }
  };
  if (configApple() && c.appareils.length) await essayer("APPLE", async () => (await notifierApple(c.appareils)) > 0);
  if (configGoogle() && c.googleAjouteeLe) await essayer("GOOGLE", async () => (await majObjetGoogle(c.id)) && messageGoogle(c.id, m));
  // Un rappel par e-mail demande l'accord du client ; sur sa carte, il fait partie du programme.
  if (configEmail() && m.email) await essayer("EMAIL", () => (m.offre ? envoyerEmail(c.email, m.titre, m.message, lienSite(c.jeton, "offre"), "Voir l'offre") : envoyerEmail(c.email, m.titre, m.message, lienCarte(c.jeton))));
  return { canaux, erreurs };
}

/** Points changés sans message : les cartes Wallet se mettent à jour. */
export async function rafraichirWallets(carteId: string) {
  const c = await prisma.carte.findUnique({ where: { id: carteId }, include: { appareils: true } });
  if (!c) return;
  await Promise.allSettled([configApple() && c.appareils.length ? notifierApple(c.appareils) : null, configGoogle() && c.googleAjouteeLe ? majObjetGoogle(c.id) : null]);
}

/** Cadeau ajouté, renommé ou retiré : toutes les cartes installées se redessinent. */
export async function rafraichirToutesLesCartes() {
  await prisma.carte.updateMany({ data: { majLe: new Date() } });
  if (configApple()) await notifierApple(await prisma.appareilWallet.findMany({ select: { id: true, jetonPush: true } })).catch((e) => console.error("[wallet] Apple", e instanceof Error ? e.message : e));
  if (!configGoogle()) return;
  const cartes = await prisma.carte.findMany({ where: { googleAjouteeLe: { not: null } }, select: { id: true } });
  for (let i = 0; i < cartes.length; i += 10) await Promise.allSettled(cartes.slice(i, i + 10).map((c) => majObjetGoogle(c.id)));
}
