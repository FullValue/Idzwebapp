import { createHmac } from "node:crypto";
import { prisma } from "@/lib/db";
import { ErreurMetier } from "@/lib/resultat";
import { hacherCode, verifierCode } from "./hachage";

/**
 * Un seul code PIN pour toute l'équipe, choix du propriétaire. L'adresse de l'app est publique :
 * la limite d'essais, par connexion et au total, est la seule protection contre quelqu'un qui devine.
 */
const ERREURS_MAX = 5, BLOCAGE_MS = 15 * 60_000, ERREURS_TOTAL = 100, HEURE_MS = 3_600_000, CLE_PIN = "pin";
const EQUIPE = { id: "equipe", nom: "Équipe IDZ", role: "DIRECTION" } as const;
const TROP = "Trop d'erreurs. Réessaie plus tard.";

export const pinInvalide = (pin: string) => (/^\d{4,12}$/.test(pin) ? null : "Le code PIN doit avoir entre 4 et 12 chiffres.");
/** Change le code et ferme toutes les sessions. */
export async function definirPin(pin: string) {
  const faux = pinInvalide(pin);
  if (faux) throw new ErreurMetier(faux, { nouveau: "4 à 12 chiffres." });
  const valeur = await hacherCode(pin);
  await prisma.$transaction([prisma.reglage.upsert({ where: { cle: CLE_PIN }, create: { cle: CLE_PIN, valeur }, update: { valeur } }), prisma.session.deleteMany()]);
}
/** Rend le compte de l'équipe, ou lève une erreur. `ip` n'est jamais gardée en clair. Cinq erreurs : bloqué 15 minutes. */
export async function verifierPin(ip: string, pin: string) {
  const origine = createHmac("sha256", process.env.CHIFFREMENT_CLE || "local").update(ip).digest("hex").slice(0, 24);
  const reussie = await prisma.tentativeConnexion.findFirst({ where: { origine, reussie: true }, orderBy: { createdAt: "desc" } });
  const depuis = new Date(Math.max(Date.now() - BLOCAGE_MS, reussie?.createdAt.getTime() ?? 0));
  // Notée avant la vérification : des essais simultanés comptent tous.
  const essai = await prisma.tentativeConnexion.create({ data: { origine, reussie: false } });
  const [ici, partout] = await Promise.all([prisma.tentativeConnexion.count({ where: { origine, reussie: false, createdAt: { gt: depuis } } }), prisma.tentativeConnexion.count({ where: { reussie: false, createdAt: { gt: new Date(Date.now() - HEURE_MS) } } })]);
  if (ici > ERREURS_MAX || partout > ERREURS_TOTAL) {
    // Un essai refusé d'avance ne prolonge pas le blocage.
    await prisma.tentativeConnexion.delete({ where: { id: essai.id } });
    throw new ErreurMetier(ici > ERREURS_MAX ? "Trop d'erreurs. Réessaie dans 15 minutes." : TROP);
  }
  const attendu = (await prisma.reglage.findUnique({ where: { cle: CLE_PIN } }))?.valeur;
  if (!attendu) throw new ErreurMetier("Le code PIN n'est pas encore choisi.");
  if (pinInvalide(pin) || !(await verifierCode(pin, attendu))) throw new ErreurMetier("Code PIN incorrect.");
  await prisma.tentativeConnexion.update({ where: { id: essai.id }, data: { reussie: true } });
  return prisma.utilisateur.upsert({ where: { id: EQUIPE.id }, create: EQUIPE, update: {} });
}
