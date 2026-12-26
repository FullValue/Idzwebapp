"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icone, type NomIcone } from "./icones";

const ONGLETS: { vers: string; nom: string; icone: NomIcone }[] = [
  { vers: "/", nom: "Clients", icone: "clients" }, { vers: "/scan", nom: "Scanner", icone: "scan" },
  { vers: "/notifications", nom: "Notifications", icone: "cloche" }, { vers: "/reglages", nom: "Cadeaux", icone: "cadeau" },
];
export function Navigation() {
  const p = usePathname();
  const ici = (v: string) => (v === "/" ? p === "/" || p.startsWith("/cartes") : p.startsWith(v));
  return <nav className="onglets" aria-label="Menu">{ONGLETS.map((o) => <Link key={o.vers} href={o.vers} aria-current={ici(o.vers) ? "page" : undefined}><Icone nom={o.icone} />{o.nom}</Link>)}</nav>;
}
