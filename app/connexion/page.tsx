import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { lireUtilisateur } from "@/lib/auth/session";
import { FormulaireConnexion } from "./formulaire";

export const metadata: Metadata = { title: "Connexion" };
export default async function PageConnexion() {
  const u = await lireUtilisateur();
  if (u) redirect(u.role === "DIRECTION" ? "/" : "/scan");
  return <main className="connexion"><div><Image src="/images/logo-or.png" alt="IDZ Fragrances" width={720} height={140} priority /><FormulaireConnexion /></div></main>;
}
