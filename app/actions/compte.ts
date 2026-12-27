"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { autoriserAppareil, creerAcces, definirPin, renouvelerLien, verifierPin } from "@/lib/auth/appareils";
import { estRole, fermerSession, garderAppareil, jetonAppareil, ouvrirSession, verifierDirection } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { adresseIp, depasse } from "@/lib/fidelite/public";
import { journaliser } from "@/lib/journal";
import { champ, ErreurMetier, executer, type Resultat } from "@/lib/resultat";

const limiter = async () => { if (await depasse(adresseIp(await headers()), "connexion", 30, 15)) throw new ErreurMetier("Trop d'essais. Réessaie dans 15 minutes."); };
type Lien = { lien: string; qr: string };
const avecQr = async (lien: string): Promise<Lien> => ({ lien, qr: await QRCode.toDataURL(lien, { margin: 2, width: 440 }) });

export async function autoriserAction(jeton: string): Promise<Resultat> {
  return executer(async () => {
    await limiter();
    await garderAppareil(await autoriserAppareil(typeof jeton === "string" ? jeton.slice(0, 100) : ""));
    revalidatePath("/connexion");
    return { ok: true };
  });
}
export async function connexionAction(_: Resultat | null, fd: FormData): Promise<Resultat> {
  return executer(async () => {
    await limiter();
    const jeton = await jetonAppareil(), u = await verifierPin(jeton, champ(fd, "pin"));
    const role = estRole(u.role) ? u.role : "VENDEUR";
    if (jeton) await garderAppareil(jeton);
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
    // Même limite que la connexion : cinq erreurs en 15 minutes.
    await verifierPin(await jetonAppareil(), champ(fd, "actuel")).catch((e) => { throw e instanceof ErreurMetier ? new ErreurMetier(e.message, { actuel: "À vérifier." }) : e; });
    await definirPin(champ(fd, "nouveau"));
    // Les autres appareils devront taper le nouveau code.
    await ouvrirSession(u.id, u.role);
    await journaliser({ auteur: u, action: "acces.pin", resume: "Code PIN changé" });
    return { ok: true, message: "Code PIN changé." };
  });
}
export async function creerAccesAction(fd: FormData): Promise<Resultat<Lien>> {
  return executer(async () => {
    const u = await verifierDirection(), nom = champ(fd, "nom"), role = champ(fd, "role");
    const champs: Record<string, string> = {};
    if (!nom || nom.length > 60) champs.nom = "Indique un nom.";
    if (!estRole(role)) champs.role = "Choisis un rôle.";
    if (Object.keys(champs).length) throw new ErreurMetier("Certains champs sont à corriger.", champs);
    const donnees = await avecQr(await creerAcces(nom, role));
    await journaliser({ auteur: u, action: "acces.creation", resume: `Appareil ajouté : ${nom} (${role.toLowerCase()})` });
    revalidatePath("/reglages");
    return { ok: true, donnees };
  });
}
export async function renouvelerLienAction(id: string): Promise<Resultat<Lien>> {
  return executer(async () => {
    const u = await verifierDirection(), c = await prisma.utilisateur.findUnique({ where: { id: String(id) } });
    if (!c?.actif) throw new ErreurMetier("Cet accès est fermé.");
    const donnees = await avecQr(await renouvelerLien(c.id));
    await journaliser({ auteur: u, action: "acces.lien", resume: `Nouveau lien pour ${c.nom}` });
    return { ok: true, donnees };
  });
}
export async function activerAccesAction(id: string, actif: boolean): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierDirection();
    if (id === u.id) throw new ErreurMetier("Tu ne peux pas fermer l'appareil que tu utilises.");
    const c = await prisma.utilisateur.update({ where: { id }, data: { actif } });
    if (!actif) await prisma.session.deleteMany({ where: { utilisateurId: id } });
    await journaliser({ auteur: u, action: "acces.etat", resume: `${c.nom} : accès ${actif ? "ouvert" : "fermé"}` });
    revalidatePath("/reglages");
    return { ok: true, message: actif ? "Accès ouvert." : "Accès fermé." };
  });
}
