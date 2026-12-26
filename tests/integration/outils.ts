import { apercuCarte } from "@/lib/fidelite/apercu";
import { inscrire } from "@/lib/fidelite/cartes";
import type { CommandeLue } from "@/lib/fidelite/commandes";

export const vendeur = { nom: "Test" };
let n = 0;
export const personne = (p: Partial<Parameters<typeof inscrire>[0]> = {}) => {
  n++;
  return { prenom: "Lina", nom: `Fidèle ${String.fromCharCode(64 + 1 + (n % 26))}`, telephone: `06 00 00 ${String(Math.floor(n / 100)).padStart(2, "0")} ${String(n % 100).padStart(2, "0")}`, email: `lina${n}@test.fr`, accordOffres: true, ...p };
};
export const nouvelle = async (p: Parameters<typeof personne>[0] = {}) => {
  const saisie = personne(p), r = await inscrire(saisie), a = (await apercuCarte({ id: r.carteId }))!;
  return { id: r.carteId, jeton: r.jeton, numero: a.carte.numero, saisie };
};
export const etat = async (id: string) => {
  const a = (await apercuCarte({ id }))!;
  return { points: a.points, tour: a.carte.tour, cadeaux: a.disponibles.map((d) => d.points).sort((x, y) => x - y), a };
};
export const commande = (p: Partial<CommandeLue> = {}): CommandeLue => ({ id: `c${++n}`, nom: "#1001", source: "SITE", creeLe: new Date(), majLe: new Date(), payee: true, annulee: false, articlesCents: 6000, encaisseCents: 6500, ...p });
export const requete = (corps?: unknown, entetes: Record<string, string> = {}) => new Request("http://localhost/x", corps === undefined ? { headers: entetes } : { method: "POST", headers: { "Content-Type": "application/json", ...entetes }, body: typeof corps === "string" ? corps : JSON.stringify(corps) });
