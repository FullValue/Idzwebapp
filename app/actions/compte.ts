"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { verifierIdentifiants } from "@/lib/auth/connexion";
import { hacherMotDePasse, motDePasseInvalide, verifierMotDePasse } from "@/lib/auth/motdepasse";
import { estRole, fermerSession, ouvrirSession, verifierConnexion, verifierDirection } from "@/lib/auth/session";
import { estDoublon, prisma } from "@/lib/db";
import { adresseIp, depasse } from "@/lib/fidelite/public";
import { journaliser } from "@/lib/journal";
import { champ, ErreurMetier, executer, type Resultat } from "@/lib/resultat";

const brut = (fd: FormData, nom: string) => { const v = fd.get(nom); return typeof v === "string" ? v : ""; };

export async function connexionAction(_: Resultat | null, fd: FormData): Promise<Resultat> {
  return executer(async () => {
    if (await depasse(adresseIp(await headers()), "connexion", 30, 15)) throw new ErreurMetier("Trop d'essais. Réessaie dans 15 minutes.");
    const u = await verifierIdentifiants(champ(fd, "email"), brut(fd, "motDePasse"));
    const role = estRole(u.role) ? u.role : "VENDEUR";
    await ouvrirSession(u.id, role);
    redirect(role === "DIRECTION" ? "/" : "/scan");
  });
}
export async function deconnexionAction() {
  await fermerSession();
  redirect("/connexion");
}
export async function changerMotDePasseAction(fd: FormData): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierConnexion();
    if (await depasse(u.id, "motdepasse", 10, 60)) throw new ErreurMetier("Trop d'essais. Réessaie dans une heure.");
    const compte = await prisma.utilisateur.findUniqueOrThrow({ where: { id: u.id } }), nouveau = brut(fd, "nouveau");
    if (!(await verifierMotDePasse(brut(fd, "actuel"), compte.motDePasseHash))) throw new ErreurMetier("Mot de passe actuel incorrect.", { actuel: "Incorrect." });
    const faux = motDePasseInvalide(nouveau);
    if (faux) throw new ErreurMetier(faux, { nouveau: "10 caractères au moins." });
    // Les autres appareils sont déconnectés.
    await prisma.$transaction([prisma.utilisateur.update({ where: { id: u.id }, data: { motDePasseHash: await hacherMotDePasse(nouveau) } }), prisma.session.deleteMany({ where: { utilisateurId: u.id } })]);
    await ouvrirSession(u.id, u.role);
    return { ok: true, message: "Mot de passe changé." };
  });
}
export async function creerCompteAction(fd: FormData): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierDirection();
    const nom = champ(fd, "nom"), email = champ(fd, "email").toLowerCase(), role = champ(fd, "role"), mdp = brut(fd, "motDePasse");
    const champs: Record<string, string> = {};
    if (!nom || nom.length > 60) champs.nom = "Indique un nom.";
    if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(email)) champs.email = "Adresse e-mail invalide.";
    if (motDePasseInvalide(mdp)) champs.motDePasse = "10 caractères au moins.";
    if (!estRole(role)) champs.role = "Choisis un rôle.";
    if (Object.keys(champs).length) throw new ErreurMetier("Certains champs sont à corriger.", champs);
    await prisma.utilisateur.create({ data: { nom, email, role, motDePasseHash: await hacherMotDePasse(mdp) } }).catch((e) => { throw estDoublon(e) ? new ErreurMetier("Cet e-mail a déjà un compte.", { email: "Déjà utilisé." }) : e; });
    await journaliser({ auteur: u, action: "compte.creation", resume: `Compte créé : ${nom} (${role.toLowerCase()})` });
    revalidatePath("/reglages");
    return { ok: true, message: "Compte créé." };
  });
}
export async function activerCompteAction(id: string, actif: boolean): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierDirection();
    if (id === u.id) throw new ErreurMetier("Tu ne peux pas fermer ton propre compte.");
    const c = await prisma.utilisateur.update({ where: { id }, data: { actif } });
    if (!actif) await prisma.session.deleteMany({ where: { utilisateurId: id } });
    await journaliser({ auteur: u, action: "compte.acces", resume: `${c.nom} : accès ${actif ? "ouvert" : "fermé"}` });
    revalidatePath("/reglages");
    return { ok: true, message: actif ? "Accès ouvert." : "Accès fermé." };
  });
}
