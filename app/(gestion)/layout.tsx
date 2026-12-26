import Image from "next/image";
import Link from "next/link";
import { deconnexionAction } from "@/app/actions/compte";
import { Icone } from "@/components/icones";
import { Navigation } from "@/components/navigation";
import { exigerConnexion } from "@/lib/auth/session";

export default async function Cadre({ children }: { children: React.ReactNode }) {
  const u = await exigerConnexion();
  return (
    <>
      <header className="tete"><div><Link href={u.role === "DIRECTION" ? "/" : "/scan"} aria-label="Accueil"><Image src="/images/monogramme-or.png" alt="IDZ" width={320} height={249} priority /></Link><form action={deconnexionAction}><button aria-label="Se déconnecter" title={`Se déconnecter (${u.nom})`}><Icone nom="sortir" /></button></form></div></header>
      {u.role === "DIRECTION" && <Navigation />}
      {children}
    </>
  );
}
