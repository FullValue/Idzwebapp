/** Erreur affichable telle quelle. `champs` : message par champ de formulaire. */
export class ErreurMetier extends Error {
  constructor(message: string, public champs: Record<string, string> = {}) {
    super(message);
    this.name = "ErreurMetier";
  }
}
export type Resultat<T = undefined> = { ok: true; message?: string; donnees?: T } | { ok: false; message: string; champs?: Record<string, string> };

export async function executer<T = undefined>(fn: () => Promise<Resultat<T>>): Promise<Resultat<T>> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ErreurMetier) return { ok: false, message: e.message, champs: e.champs };
    // Les redirections Next.js continuent leur chemin.
    if (typeof e === "object" && e !== null && "digest" in e && String(e.digest).startsWith("NEXT_")) throw e;
    console.error("[action]", e instanceof Error ? e.message : e);
    return { ok: false, message: "Ça n'a pas abouti. Réessaie dans un instant." };
  }
}
export function champ(fd: FormData, nom: string): string {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim() : "";
}
