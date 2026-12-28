import type { Metadata } from "next";
import Link from "next/link";
import { annulerEnvoiAction, forcerFileAction } from "@/app/actions/fidelite";
import { BoutonAction } from "@/components/base";
import { Campagne, NouveauScenario, Scenario } from "@/components/notifications";
import { exigerDirection } from "@/lib/auth/session";
import { CANAUX, estSegment, SEGMENTS, STATUTS_ENVOI } from "@/lib/fidelite/domaine";
import { dateHeure, nombre } from "@/lib/format";
import { tableauNotifications } from "@/lib/requetes";

export const metadata: Metadata = { title: "Notifications" };
export default async function PageNotifications() {
  await exigerDirection();
  const t = await tableauNotifications();
  return (
    <main className="page">
      <h1>Notifications</h1>
      <Campagne clients={t.clients} />
      <div className="entete"><h2>Messages automatiques</h2><NouveauScenario /></div>
      <div className="deux">{t.scenarios.map((s) => <Scenario key={`${s.id}${s.actif}${JSON.stringify(s.etapes)}`} s={s} />)}</div>
      <div className="deux">
        <section className="bloc">
          <div className="entete"><h2>En attente</h2>{process.env.NODE_ENV !== "production" && t.prevus.length > 0 && <BoutonAction className="bt clair" action={forcerFileAction}>Tout envoyer (essai local)</BoutonAction>}</div>
          {t.prevus.length ? <ul className="liste">{t.prevus.map((e) => <li key={e.id}><div className="corps"><b>{e.titre}</b><span><Link href={`/cartes/${e.carte.id}`}>{e.carte.prenom} {e.carte.nom}</Link>, {dateHeure(e.prevuLe)}</span></div><BoutonAction className="bt nu" action={annulerEnvoiAction.bind(null, e.id)}>Annuler</BoutonAction></li>)}</ul> : <p className="gris">Rien en attente.</p>}
        </section>
        <section className="bloc">
          <h2>Messages envoyés à la main</h2>
          {t.campagnes.length ? <ul className="liste">{t.campagnes.map((c) => <li key={c.id}><div className="corps"><b>{c.titre}</b><span>{c.message}</span><span>{estSegment(c.segment) ? SEGMENTS[c.segment] : c.segment}, {dateHeure(c.createdAt)}</span></div><span className="puce neutre nb">{nombre(c.envoyes)} / {nombre(c.total)}</span></li>)}</ul> : <p className="gris">Aucun envoi pour l&apos;instant.</p>}
        </section>
      </div>
      <section className="bloc"><details><summary>Historique des messages</summary><ul className="liste">{t.passes.map((e) => <li key={e.id}><div className="corps"><b>{e.titre}</b><span><Link href={`/cartes/${e.carte.id}`}>{e.carte.prenom} {e.carte.nom}</Link>, {dateHeure(e.envoyeLe ?? e.createdAt)}{e.canaux && ` : ${e.canaux.split(",").map((x) => CANAUX[x] ?? x).join(", ")}`}</span>{e.erreur && <span className="erreur">{e.erreur}</span>}</div><span className={`puce ${e.statut === "ENVOYE" ? "vert" : e.statut === "ECHEC" ? "rouge" : "neutre"}`}>{STATUTS_ENVOI[e.statut]}</span></li>)}</ul></details></section>
    </main>
  );
}
