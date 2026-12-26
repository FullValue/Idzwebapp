import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { prisma } from "@/lib/db";
import { ErreurMetier } from "@/lib/resultat";

const COOKIE = "idz_session";
const DUREE_JOURS = { DIRECTION: 7, VENDEUR: 1 } as const;
export type Role = keyof typeof DUREE_JOURS;
export type Utilisateur = { id: string; nom: string; email: string; role: Role };
const empreinte = (jeton: string) => createHash("sha256").update(jeton).digest("hex");
export const estRole = (x: string): x is Role => Object.hasOwn(DUREE_JOURS, x);

export async function ouvrirSession(utilisateurId: string, role: Role) {
  const jeton = randomBytes(32).toString("base64url"), expireLe = new Date(Date.now() + DUREE_JOURS[role] * 86_400_000);
  await prisma.session.create({ data: { jetonHash: empreinte(jeton), utilisateurId, expireLe } });
  (await cookies()).set(COOKIE, jeton, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: expireLe });
}
export async function fermerSession() {
  const jar = await cookies(), jeton = jar.get(COOKIE)?.value;
  if (jeton) await prisma.session.deleteMany({ where: { jetonHash: empreinte(jeton) } });
  jar.delete(COOKIE);
}
/** Vérifiée en base à chaque requête : un compte désactivé perd l'accès aussitôt. */
export const lireUtilisateur = cache(async (): Promise<Utilisateur | null> => {
  const jeton = (await cookies()).get(COOKIE)?.value;
  const s = jeton ? await prisma.session.findUnique({ where: { jetonHash: empreinte(jeton) }, include: { utilisateur: true } }) : null;
  if (!s || s.expireLe < new Date() || !s.utilisateur.actif || !estRole(s.utilisateur.role)) return null;
  return { id: s.utilisateur.id, nom: s.utilisateur.nom, email: s.utilisateur.email, role: s.utilisateur.role };
});

/** Pages : à appeler en premier dans chacune. */
export async function exigerConnexion() {
  return (await lireUtilisateur()) ?? redirect("/connexion");
}
export async function exigerDirection() {
  const u = await exigerConnexion();
  return u.role === "DIRECTION" ? u : redirect("/scan");
}
/** Actions : même contrôle, avec un message au lieu d'une redirection. */
export async function verifierConnexion() {
  const u = await lireUtilisateur();
  if (!u) throw new ErreurMetier("Ta session est terminée. Reconnecte-toi.");
  return u;
}
export async function verifierDirection() {
  const u = await verifierConnexion();
  if (u.role !== "DIRECTION") throw new ErreurMetier("Réservé à la direction.");
  return u;
}
