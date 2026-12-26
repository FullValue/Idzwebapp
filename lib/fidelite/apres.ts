import { after } from "next/server";
import { rafraichirToutesLesCartes, rafraichirWallets } from "./canaux";
import { traiterFile } from "./messages";

const signaler = (quoi: string) => (e: unknown) => console.error(`[fidelite] ${quoi}`, e instanceof Error ? e.message : e);

/** Envoie les messages dus d'une carte, ou met au moins ses points à jour dans le Wallet. */
export async function informerCarte(carteId: string) {
  const { envoyes } = await traiterFile({ carteId });
  if (!envoyes) await rafraichirWallets(carteId);
}
/** Après la réponse : une panne d'envoi ne fait jamais échouer l'ajout de points. */
export const envoyerEnsuite = (carteId: string) => after(() => informerCarte(carteId).catch(signaler("envoi")));
export const traiterEnsuite = () => after(() => traiterFile().then(() => undefined, signaler("file")));
export const redessinerEnsuite = () => after(() => rafraichirToutesLesCartes().catch(signaler("mise à jour des cartes")));
