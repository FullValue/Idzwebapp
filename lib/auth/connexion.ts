import { prisma } from "@/lib/db";
import { ErreurMetier } from "@/lib/resultat";
import { hacherMotDePasse, verifierMotDePasse } from "./motdepasse";

const ERREURS_MAX = 5, BLOCAGE_MS = 15 * 60_000;
let leurre: Promise<string> | null = null;

/** Rend le compte, ou lève une erreur. Cinq erreurs en 15 minutes : e-mail bloqué 15 minutes. */
export async function verifierIdentifiants(emailBrut: string, motDePasse: string) {
  const email = emailBrut.trim().toLowerCase().slice(0, 160);
  if (!email || !motDePasse || motDePasse.length > 200) throw new ErreurMetier("Indique ton e-mail et ton mot de passe.");
  const reussie = await prisma.tentativeConnexion.findFirst({ where: { email, reussie: true }, orderBy: { createdAt: "desc" } });
  const depuis = new Date(Math.max(Date.now() - BLOCAGE_MS, reussie?.createdAt.getTime() ?? 0));
  if ((await prisma.tentativeConnexion.count({ where: { email, reussie: false, createdAt: { gt: depuis } } })) >= ERREURS_MAX) throw new ErreurMetier("Trop d'erreurs. Réessaie dans 15 minutes.");
  // Notée avant la vérification : des essais simultanés comptent tous.
  const essai = await prisma.tentativeConnexion.create({ data: { email, reussie: false } });
  const u = await prisma.utilisateur.findUnique({ where: { email } });
  // Même durée que l'e-mail existe ou non.
  const bon = await verifierMotDePasse(motDePasse, u?.motDePasseHash ?? (await (leurre ??= hacherMotDePasse("leurre-sans-compte"))));
  if (!u || !u.actif || !bon) throw new ErreurMetier("E-mail ou mot de passe incorrect.");
  await prisma.tentativeConnexion.update({ where: { id: essai.id }, data: { reussie: true } });
  return u;
}
