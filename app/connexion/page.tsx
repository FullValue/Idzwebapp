import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { lireAppareil } from "@/lib/auth/appareils";
import { jetonAppareil, lireUtilisateur } from "@/lib/auth/session";
import { Entree } from "./formulaire";

export const metadata: Metadata = { title: "Connexion" };
export default async function PageConnexion() {
  const u = await lireUtilisateur();
  if (u) redirect(u.role === "DIRECTION" ? "/" : "/scan");
  const connu = !!(await lireAppareil(await jetonAppareil()));
  return <main className="connexion"><div><Image src="/images/logo-or.png" alt="IDZ Fragrances" width={720} height={140} priority /><Entree connu={connu} /></div></main>;
}
