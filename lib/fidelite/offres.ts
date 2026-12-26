import { DECLENCHEURS, estDeclencheur } from "./domaine";

export const DUREE_OFFRE_JOURS = 30;
type EnvoiOffre = { campagneId: string | null; declencheur: string | null; envoyeLe: Date | null };

/** Message écrit à la main ou relance commerciale : pas les messages de suivi (achat, cadeau remis…). */
export function estOffre(e: Pick<EnvoiOffre, "campagneId" | "declencheur">): boolean {
  if (e.campagneId || !e.declencheur) return true;
  return estDeclencheur(e.declencheur) && DECLENCHEURS[e.declencheur].marketing;
}
/** Dernière offre reçue, de moins de 30 jours. `envois` : du plus récent au plus ancien. */
export function derniereOffre<T extends EnvoiOffre>(envois: T[], maintenant = new Date()): T | null {
  const limite = maintenant.getTime() - DUREE_OFFRE_JOURS * 86_400_000;
  return envois.find((e) => estOffre(e) && !!e.envoyeLe && e.envoyeLe.getTime() > limite) ?? null;
}
