import { MARQUE } from "@/lib/marque";

/**
 * Règles de points, sans base de données. Les points ne se dépensent pas : ils
 * font avancer vers les cadeaux. Au dernier cadeau, un nouveau tour repart avec
 * les points en surplus.
 */
export type PalierCalcul = { id: string; points: number; libelle: string; icone: string };
export type Position = { total: number; base: number; tour: number };
export type Acquis = { palier: PalierCalcul; tour: number };

export const trier = <T extends { points: number }>(paliers: T[]): T[] => [...paliers].sort((a, b) => a.points - b.points);

/** Nom d'un cadeau dans une phrase : seule l'initiale change. */
export const dansPhrase = (libelle: string) => libelle.charAt(0).toLowerCase() + libelle.slice(1);

export const pointsEnCours = (p: Position) => Math.max(0, p.total - p.base);
export const positionDe = (c: { pointsTotal: number; pointsBase: number; tour: number }): Position => ({ total: c.pointsTotal, base: c.pointsBase, tour: c.tour });
/** Points du tour en cours : ils placent le client sur le chemin des cadeaux. Partout où un client lit ses points, montrer `pointsTotal`, qui ne repart jamais à zéro. */
export const solde = (c: { pointsTotal: number; pointsBase: number }) => Math.max(0, c.pointsTotal - c.pointsBase);

/** Ce que le client peut préférer au cadeau : « -10 % dès 150 € d'achat ». */
export const remiseAuChoix = (p: { remise: number | null; remiseDes: number | null }) => (p.remise ? `-${p.remise}\u00a0%${p.remiseDes ? ` dès ${p.remiseDes}\u00a0€ d'achat` : ""}` : null);

/** Partie entière de (montant payé × points par euro). */
export function pointsPourMontant(montantCents: number, pointsParEuro: number): number {
  if (!Number.isFinite(montantCents) || montantCents <= 0) return 0;
  return Math.floor((montantCents * pointsParEuro) / 100);
}

/** Applique un gain ou un retrait. `acquis` : tous les paliers atteints à l'arrivée, tour par tour. */
export function avancer(depart: Position, delta: number, paliers: PalierCalcul[]): Position & { acquis: Acquis[] } {
  const tries = trier(paliers.filter((p) => p.points > 0));
  const total = Math.max(0, depart.total + delta);
  let { base, tour } = depart;
  const acquis: Acquis[] = [];
  const max = tries.at(-1)?.points ?? 0;
  if (max > 0) {
    // Retrait qui repasse sous le début du tour : retour au tour précédent.
    while (total < base && tour > 1) {
      base = Math.max(0, base - max);
      tour -= 1;
    }
    while (total - base >= max) {
      for (const p of tries) acquis.push({ palier: p, tour });
      base += max;
      tour += 1;
    }
    for (const p of tries) if (p.points <= total - base) acquis.push({ palier: p, tour });
  }
  return { total, base: Math.min(base, total), tour, acquis };
}

export function prochainPalier<T extends { points: number }>(points: number, paliers: T[]): { palier: T; manquants: number } | null {
  const p = trier(paliers).find((x) => x.points > points);
  return p ? { palier: p, manquants: p.points - points } : null;
}

/** Format international (« 06 12… » → « +33612… »), ou null. */
export function normaliserTelephone(brut: string | null | undefined): string | null {
  let s = (brut ?? "").replace(/\(0\)/g, "").replace(/[\s.\-()/]/g, "");
  if (s.startsWith("00")) s = `+${s.slice(2)}`;
  if (/^0[1-9]\d{8}$/.test(s)) return `+33${s.slice(1)}`;
  if (/^33[1-9]\d{8}$/.test(s)) return `+${s}`;
  if (/^\+33/.test(s)) return /^\+33[1-9]\d{8}$/.test(s) ? s : null;
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
}
export const afficherTelephone = (t: string) => (/^\+33\d{9}$/.test(t) ? `0${t.slice(3)}`.replace(/(\d{2})(?=\d)/g, "$1 ") : t);

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const composerNumero = (s: string) => `${MARQUE.prefixe}-${s.slice(0, 4)}-${s.slice(4)}`;

/** Numéro de carte à partir de 8 octets aléatoires (sans I, L, O ni U). */
export const numeroDepuisOctets = (octets: Uint8Array) => composerNumero([...octets.slice(0, 8)].map((o) => ALPHABET[o % 32]).join(""));

/** Retrouve un numéro de carte dans une saisie ou un QR code. Le préfixe peut manquer ou être mal recopié (1DZ). */
export function lireNumero(brut: string): string | null {
  let s = brut.toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (s.length === 11 && /^[I1L]DZ/.test(s)) s = s.slice(3);
  s = s.replace(/O/g, "0").replace(/[IL]/g, "1");
  return /^[0-9A-HJKMNP-TV-Z]{8}$/.test(s) ? composerNumero(s) : null;
}

export type Valeurs = { prenom: string; points: number; gagnes?: number; cadeau?: string; prochain?: string; manquants?: number };

/** Remplace les variables. Une phrase dont la valeur n'existe pas est retirée. */
export function composer(modele: string, v: Valeurs): string {
  const table: Record<string, string | undefined> = {
    prenom: v.prenom, points: String(v.points), gagnes: v.gagnes === undefined ? undefined : String(v.gagnes),
    cadeau: v.cadeau, prochain: v.prochain, manquants: v.manquants === undefined ? undefined : String(v.manquants),
  };
  const absent = (phrase: string) => [...phrase.matchAll(/\{(\w+)\}/g)].some((m) => m[1] in table && table[m[1]] === undefined);
  const phrases = modele.match(/[^.!?]+[.!?]*\s*/g) ?? [modele];
  const gardees = phrases.filter((p) => !absent(p));
  return (gardees.length ? gardees : phrases).join("").replace(/\{(\w+)\}/g, (m, k: string) => (k in table ? (table[k] ?? "") : m)).trim();
}

/** Relances commerciales : entre 9 h et 20 h, heure de Paris. */
export function heureConvenable(instant: Date): boolean {
  const h = Number(new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }).format(instant).replace(/\D/g, ""));
  return h >= 9 && h < 20;
}
