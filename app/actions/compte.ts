"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { definirPin, verifierPin } from "@/lib/auth/pin";
import { estRole, fermerSession, ouvrirSession, verifierDirection } from "@/lib/auth/session";
import { adresseIp } from "@/lib/fidelite/public";
import { journaliser } from "@/lib/journal";
import { champ, ErreurMetier, executer, type Resultat } from "@/lib/resultat";

export async function connexionAction(_: Resultat | null, fd: FormData): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierPin(adresseIp(await headers()), champ(fd, "pin"));
    const role = estRole(u.role) ? u.role : "VENDEUR";
    await ouvrirSession(u.id, role);
    redirect(role === "DIRECTION" ? "/" : "/scan");
  });
}
export async function deconnexionAction() {
  await fermerSession();
  redirect("/connexion");
}
export async function changerPinAction(fd: FormData): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierDirection();
    await verifierPin(adresseIp(await headers()), champ(fd, "actuel")).catch((e) => { throw e instanceof ErreurMetier ? new ErreurMetier(e.message, { actuel: "À vérifier." }) : e; });
    await definirPin(champ(fd, "nouveau"));
    // Les autres appareils devront taper le nouveau code.
    await ouvrirSession(u.id, u.role);
    await journaliser({ auteur: u, action: "acces.pin", resume: "Code PIN changé" });
    return { ok: true, message: "Code PIN changé." };
  });
}
