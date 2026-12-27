import { prisma } from "@/lib/db";
import { urlPublique } from "@/lib/fidelite/config";
import { ErreurMetier } from "@/lib/resultat";
import { empreinte, hacherCode, nouveauJeton, verifierCode } from "./hachage";

/**
 * Deux clés pour entrer : un appareil autorisé une fois par un lien secret, puis le code PIN.
 * Le PIN seul ne donne rien : il est court, et l'adresse de l'app est publique.
 */
const ERREURS_MAX = 5, BLOCAGE_MS = 15 * 60_000, LIEN_MS = 24 * 3_600_000, CLE_PIN = "pin";

export const pinInvalide = (pin: string) => (/^\d{4,12}$/.test(pin) ? null : "Le code PIN doit avoir entre 4 et 12 chiffres.");
const lirePin = async () => (await prisma.reglage.findUnique({ where: { cle: CLE_PIN } }))?.valeur;
export const pinDefini = async () => !!(await lirePin());
/** Change le code et ferme toutes les sessions. Les appareils restent autorisés. */
export async function definirPin(pin: string) {
  const faux = pinInvalide(pin);
  if (faux) throw new ErreurMetier(faux, { nouveau: "4 à 12 chiffres." });
  const valeur = await hacherCode(pin);
  await prisma.$transaction([prisma.reglage.upsert({ where: { cle: CLE_PIN }, create: { cle: CLE_PIN, valeur }, update: { valeur } }), prisma.session.deleteMany()]);
}

/** Lien à ouvrir une fois, valable 24 h. Le jeton est après le # : il ne passe ni par les journaux, ni par l'historique du serveur. */
async function poserLien(poser: (d: { lienHash: string; lienExpireLe: Date }) => Promise<unknown>) {
  const jeton = nouveauJeton();
  await poser({ lienHash: empreinte(jeton), lienExpireLe: new Date(Date.now() + LIEN_MS) });
  return `${urlPublique()}/connexion#appareil=${jeton}`;
}
export const creerAcces = (nom: string, role: string) => poserLien((d) => prisma.utilisateur.create({ data: { nom, role, ...d } }));
/** Pour un appareil perdu ou remplacé : l'ancien reste autorisé jusqu'à l'ouverture du nouveau lien. */
export const renouvelerLien = (id: string) => poserLien((data) => prisma.utilisateur.update({ where: { id }, data }));

/** Consomme le lien et rend le jeton à garder sur l'appareil. Deux ouvertures en même temps : une seule passe. */
export async function autoriserAppareil(lien: string) {
  const jeton = nouveauJeton(), lienHash = empreinte(lien);
  const acces = lien ? await prisma.utilisateur.findUnique({ where: { lienHash } }) : null;
  const { count } = acces ? await prisma.utilisateur.updateMany({ where: { id: acces.id, lienHash, actif: true, lienExpireLe: { gt: new Date() } }, data: { lienHash: null, lienExpireLe: null, appareilHash: empreinte(jeton) } }) : { count: 0 };
  if (!acces || !count) throw new ErreurMetier("Ce lien a déjà servi ou n'est plus valable. Demandes-en un nouveau.");
  await prisma.session.deleteMany({ where: { utilisateurId: acces.id } });
  return jeton;
}
export const lireAppareil = (jeton: string | undefined) => (jeton ? prisma.utilisateur.findFirst({ where: { appareilHash: empreinte(jeton), actif: true } }) : Promise.resolve(null));

/** Rend l'accès, ou lève une erreur. Cinq erreurs en 15 minutes : appareil bloqué 15 minutes. */
export async function verifierPin(jeton: string | undefined, pin: string) {
  const u = await lireAppareil(jeton);
  if (!u) throw new ErreurMetier("Cet appareil n'est pas autorisé.");
  const reussie = await prisma.tentativeConnexion.findFirst({ where: { accesId: u.id, reussie: true }, orderBy: { createdAt: "desc" } });
  const depuis = new Date(Math.max(Date.now() - BLOCAGE_MS, reussie?.createdAt.getTime() ?? 0));
  if ((await prisma.tentativeConnexion.count({ where: { accesId: u.id, reussie: false, createdAt: { gt: depuis } } })) >= ERREURS_MAX) throw new ErreurMetier("Trop d'erreurs. Réessaie dans 15 minutes.");
  // Notée avant la vérification : des essais simultanés comptent tous.
  const essai = await prisma.tentativeConnexion.create({ data: { accesId: u.id, reussie: false } });
  const attendu = await lirePin();
  if (pinInvalide(pin) || !attendu || !(await verifierCode(pin, attendu))) throw new ErreurMetier("Code PIN incorrect.");
  await prisma.tentativeConnexion.update({ where: { id: essai.id }, data: { reussie: true } });
  return u;
}
