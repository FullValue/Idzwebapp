/** Vocabulaire partagé entre serveur et navigateur. */
export const ICONES_PALIER = { ECHANTILLONS: "Échantillons", VOYAGE: "Format voyage", FLACON: "Flacon", MYSTERE: "Parfum mystère", CADEAU: "Paquet cadeau" } as const;
export type IconePalier = keyof typeof ICONES_PALIER;
export const estIconePalier = (x: string): x is IconePalier => Object.hasOwn(ICONES_PALIER, x);

export const PROGRAMME_DEFAUT = { banniereTitre: "Votre carte de fidélité", banniereTexte: "Chaque achat vous rapproche d'un cadeau." };

/** Noms neutres : les vrais cadeaux se choisissent dans « Points et cadeaux ». */
export const PALIERS_DEFAUT: { points: number; libelle: string; description: string | null; icone: IconePalier }[] = [
  { points: 100, libelle: "Premier cadeau", description: null, icone: "CADEAU" },
  { points: 250, libelle: "Deuxième cadeau", description: null, icone: "CADEAU" },
  { points: 500, libelle: "Troisième cadeau", description: null, icone: "CADEAU" },
  { points: 1000, libelle: "Grand cadeau", description: null, icone: "CADEAU" },
];

/** `marketing` : relance commerciale, seulement aux clients qui ont accepté les offres. */
export const DECLENCHEURS = {
  INSCRIPTION: { libelle: "Carte créée", marketing: false, seuil: null },
  ACHAT: { libelle: "Achat enregistré", marketing: false, seuil: null },
  PALIER_ATTEINT: { libelle: "Cadeau débloqué", marketing: false, seuil: null },
  RECOMPENSE_REMISE: { libelle: "Cadeau remis", marketing: false, seuil: null },
  PROCHE_PALIER: { libelle: "Bientôt un cadeau", marketing: true, seuil: { libelle: "Points restants au plus", defaut: 30 } },
  PANIER_SITE: { libelle: "Panier laissé sur le site", marketing: true, seuil: null },
  INACTIVITE: { libelle: "Client sans achat", marketing: true, seuil: { libelle: "Jours sans achat", defaut: 60 } },
} as const;
export type Declencheur = keyof typeof DECLENCHEURS;
export const estDeclencheur = (x: string): x is Declencheur => Object.hasOwn(DECLENCHEURS, x);

export const VARIABLES = [
  { cle: "{prenom}", aide: "Prénom du client" },
  { cle: "{points}", aide: "Ses points en cours" },
  { cle: "{gagnes}", aide: "Points gagnés à cet achat" },
  { cle: "{cadeau}", aide: "Cadeau débloqué ou remis" },
  { cle: "{prochain}", aide: "Prochain cadeau" },
  { cle: "{manquants}", aide: "Points qui manquent" },
] as const;

export const SCENARIOS_DEFAUT: { nom: string; declencheur: Declencheur; seuil?: number; etapes: { delaiMinutes: number; titre: string; message: string }[] }[] = [
  { nom: "Bienvenue", declencheur: "INSCRIPTION", etapes: [{ delaiMinutes: 0, titre: "Bienvenue chez IDZ", message: "{prenom}, votre carte est prête. Présentez-la à chaque achat pour cumuler vos points." }] },
  { nom: "Merci pour votre achat", declencheur: "ACHAT", etapes: [{ delaiMinutes: 0, titre: "+{gagnes} points", message: "Merci {prenom} ! Vous avez {points} points. Plus que {manquants} avant : {prochain}." }] },
  { nom: "Cadeau débloqué", declencheur: "PALIER_ATTEINT", etapes: [
    { delaiMinutes: 0, titre: "Votre cadeau vous attend", message: "Bravo {prenom} ! Vous avez débloqué : {cadeau}. Montrez votre carte à votre prochain passage." },
    { delaiMinutes: 14 * 1440, titre: "Votre cadeau est toujours là", message: "{prenom}, il vous reste un cadeau à récupérer : {cadeau}." },
  ] },
  { nom: "Cadeau remis", declencheur: "RECOMPENSE_REMISE", etapes: [{ delaiMinutes: 0, titre: "Bonne découverte", message: "{prenom}, vous venez de recevoir : {cadeau}. Prochain cadeau : {prochain}." }] },
  { nom: "Bientôt un cadeau", declencheur: "PROCHE_PALIER", seuil: 30, etapes: [{ delaiMinutes: 1440, titre: "Vous y êtes presque", message: "{prenom}, plus que {manquants} points avant : {prochain}." }] },
  { nom: "Panier laissé de côté", declencheur: "PANIER_SITE", etapes: [{ delaiMinutes: 180, titre: "Votre parfum vous attend", message: "{prenom}, votre panier est toujours là. Votre commande vous rapproche de : {prochain}." }] },
  { nom: "Client sans achat depuis un moment", declencheur: "INACTIVITE", seuil: 60, etapes: [{ delaiMinutes: 0, titre: "De nouveaux sillages chez IDZ", message: "{prenom}, vos {points} points vous attendent. Passez sentir les nouveautés à Cergy." }] },
];

export const SEGMENTS = {
  TOUS: "Tous les clients",
  CADEAU_DISPONIBLE: "Ceux qui ont un cadeau à récupérer",
  PROCHES: "Ceux à moins de 50 points d'un cadeau",
  INACTIFS_60: "Ceux sans achat depuis 60 jours",
  SANS_ACHAT: "Ceux qui n'ont encore rien acheté",
} as const;
export type Segment = keyof typeof SEGMENTS;
export const estSegment = (x: string): x is Segment => Object.hasOwn(SEGMENTS, x);

export const CANAUX: Record<string, string> = { CARTE: "Carte en ligne", APPLE: "Apple Wallet", GOOGLE: "Google Wallet", EMAIL: "E-mail" };
export const STATUTS_ENVOI: Record<string, string> = { PREVU: "Prévu", EN_COURS: "En cours", ENVOYE: "Envoyé", ECHEC: "Échec", ANNULE: "Annulé" };

export function libelleDelai(minutes: number): string {
  if (minutes <= 0) return "Tout de suite";
  if (minutes % 1440 === 0) return `${minutes / 1440} jour${minutes >= 2880 ? "s" : ""} après`;
  if (minutes % 60 === 0) return `${minutes / 60} h après`;
  return `${minutes} min après`;
}
