import type { Metadata } from "next";
import { activerCompteAction } from "@/app/actions/compte";
import { retirerPalierAction } from "@/app/actions/fidelite";
import { BoutonAction } from "@/components/base";
import { Icone } from "@/components/icones";
import { ChangerMotDePasse, CreerCompte, EditerPalier, FormulaireReglages, RelierShopify } from "@/components/reglages";
import { exigerDirection } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { lireProgramme } from "@/lib/fidelite/cartes";
import { dessinCadeau } from "@/lib/fidelite/dessins";
import { dateHeure, pluriel } from "@/lib/format";
import { MARQUE } from "@/lib/marque";
import { raccordements } from "@/lib/requetes";

export const metadata: Metadata = { title: "Points et cadeaux" };
const Etat = ({ ok, oui = "Relié", non = "À relier" }: { ok: boolean; oui?: string; non?: string }) => <span className={`puce ${ok ? "vert" : "neutre"}`}>{ok ? oui : non}</span>;

export default async function PageReglages() {
  const u = await exigerDirection();
  const [p, r, comptes] = await Promise.all([lireProgramme(), raccordements(), prisma.utilisateur.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, nom: true, email: true, role: true, actif: true } })]);
  return (
    <main className="page">
      <h1>Points et cadeaux</h1>
      <div className="deux">
        <section className="bloc">
          <div className="entete"><h2>Cadeaux</h2><EditerPalier /></div>
          <ul className="liste">{p.paliers.map((x) => <li key={x.id}><span className="dessin" dangerouslySetInnerHTML={{ __html: dessinCadeau(x.icone, x.id) }} /><div className="corps"><b>{x.libelle}</b><span>{pluriel(x.points, "point")}{x.description && `. ${x.description}`}</span></div><EditerPalier p={x} /><BoutonAction className="bt danger rond" action={retirerPalierAction.bind(null, x.id)} confirmer={{ titre: "Retirer ce cadeau ?", texte: `« ${x.libelle} » ne sera plus à gagner. Les clients qui l'ont déjà débloqué le gardent.`, bouton: "Retirer" }}><Icone nom="corbeille" /><span className="cache">Retirer {x.libelle}</span></BoutonAction></li>)}</ul>
        </section>
        <FormulaireReglages p={p} />
      </div>
      <div className="deux">
        <section className="bloc">
          <h2>Raccordements</h2>
          <ul className="liste">
            <li><div className="corps"><b>Commandes Shopify</b><span>{!r.boutique ? "Les achats du site ne donnent pas encore de points." : r.releve ? `Dernière lecture : ${dateHeure(new Date(r.releve.le))}.${r.releve.message ? ` ${r.releve.message}` : ""}` : "En attente de la première lecture."}</span></div>{r.boutique && <Etat ok={r.fiable} oui="Lues" non="À vérifier" />}<RelierShopify domaine={r.boutique?.domaine ?? MARQUE.domaineShopify} clientId={r.boutique?.clientId} /></li>
            <li><div className="corps"><b>Apple Wallet</b><span>Certificat de carte Apple Developer.</span></div><Etat ok={r.apple} /></li>
            <li><div className="corps"><b>Google Wallet</b><span>Facultatif. Sans lui, le bouton est caché en ligne.</span></div><Etat ok={r.google} /></li>
            <li><div className="corps"><b>E-mails</b><span>Facultatif. Envoi par Resend.</span></div><Etat ok={r.email} /></li>
          </ul>
        </section>
        <section className="bloc">
          <div className="entete"><h2>Accès</h2><CreerCompte /></div>
          <ul className="liste">{comptes.map((c) => <li key={c.id}><div className="corps"><b>{c.nom}</b><span>{c.email}, {c.role === "DIRECTION" ? "direction" : "vendeur"}{!c.actif && ", accès fermé"}</span></div>{c.id === u.id ? <ChangerMotDePasse /> : <BoutonAction className="bt nu" action={activerCompteAction.bind(null, c.id, !c.actif)}>{c.actif ? "Fermer l'accès" : "Rouvrir"}</BoutonAction>}</li>)}</ul>
        </section>
      </div>
    </main>
  );
}
