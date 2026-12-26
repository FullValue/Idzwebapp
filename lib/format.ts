const PARIS = "Europe/Paris";
const nb = new Intl.NumberFormat("fr-FR");
const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const jour = new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, day: "2-digit", month: "2-digit", year: "numeric" });
const quand = new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export const nombre = (n: number) => nb.format(n);
export const euros = (cents: number) => eur.format(cents / 100);
export const dateCourte = (d: Date) => jour.format(d);
export const dateHeure = (d: Date) => quand.format(d);
export const pluriel = (n: number, mot: string, plusieurs = `${mot}s`) => `${nombre(n)} ${Math.abs(n) > 1 ? plusieurs : mot}`;

/** « 45,90 » → 4590, sans passer par un nombre à virgule. null si ce n'est pas un montant. */
export function saisieVersCents(texte: string): number | null {
  const propre = texte.replace(/[\s\u00a0\u202f€]/g, "").replace(",", ".");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(propre)) return null;
  const [ent, dec = ""] = propre.split(".");
  return Number(ent) * 100 + Number(dec.padEnd(2, "0"));
}
