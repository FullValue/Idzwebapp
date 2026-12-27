import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { bloquerCarteAction, remettreCadeauAction, supprimerCarteAction } from "@/app/actions/fidelite";
import { BoutonAction, Copier } from "@/components/base";
import { AjouterPoints, EnvoyerMessage, ModifierCarte } from "@/components/cartes";
import { Icone } from "@/components/icones";
import { exigerDirection } from "@/lib/auth/session";
import { lienCarte } from "@/lib/fidelite/config";
import { bandeSignature } from "@/lib/fidelite/dessins";
import { CANAUX, STATUTS_ENVOI } from "@/lib/fidelite/domaine";
import { afficherTelephone, dansPhrase } from "@/lib/fidelite/parcours";
import { qrSvg } from "@/lib/fidelite/public";
import { dateCourte, dateHeure, nombre, pluriel } from "@/lib/format";
import { detailCarte } from "@/lib/requetes";

export const metadata: Metadata = { title: "Fiche client" };
export default async function PageCarte({ params }: { params: Promise<{ id: string }> }) {
  await exigerDirection();
  const c = await detailCarte((await params).id);
  if (!c) notFound();
  const active = c.statut === "ACTIVE", aRemettre = c.recompenses.filter((r) => r.statut === "DISPONIBLE"), remis = c.recompenses.filter((r) => r.statut === "REMISE");
  const qr = await qrSvg(c.numero);
  const wallet = [c._count.appareils > 0 && `Apple Wallet, ${pluriel(c._count.appareils, "appareil")}`, c.googleAjouteeLe && "Google Wallet"].filter(Boolean).join(" et ") || "Pas encore ajoutée. La carte en ligne marche partout.";
  const offres = c.accordOffres ? `Oui, depuis le ${c.accordLe ? dateCourte(c.accordLe) : "?"} (${c.accordOrigine === "BOUTIQUE" ? "en boutique" : c.accordOrigine === "CARTE" ? "depuis sa carte" : "à l'inscription"})` : c.arretLe ? `Arrêtées le ${dateCourte(c.arretLe)}` : "Non, pas d'accord donné";
  return (
    <main className="page">
      <Link href="/" className="bt nu" style={{ justifySelf: "start", marginLeft: -12 }}><Icone nom="retour" />Clients</Link>
      <div className="deux">
        <section className="noire">
          <div className="haut"><div><h1>{c.prenom} {c.nom}</h1><p className="mono">{c.numero}</p>{!active && <span className="puce rouge" style={{ marginTop: 10 }}>Carte bloquée</span>}</div><p className="solde"><strong>{nombre(c.pointsTotal)}</strong>{c.pointsTotal > 1 ? "points" : "point"}{c.tour > 1 && `, tour ${c.tour}`}</p></div>
          <div className="sillage" dangerouslySetInnerHTML={{ __html: bandeSignature(c.paliers, c.points) }} />
          <p className="suite">{c.prochain ? `Encore ${pluriel(c.prochain.manquants, "point")} : ${dansPhrase(c.prochain.palier.libelle)}` : "Tous les cadeaux sont débloqués."}</p>
        </section>
        <section className="bloc">
          <div className="actions">
            {active && <Link className="bt" href={`/scan?carte=${c.numero}`}><Icone nom="scan" />Ajouter un achat</Link>}
            <AjouterPoints id={c.id} nom={c.prenom} solde={c.pointsTotal} actif={active} />
            <EnvoyerMessage id={c.id} prenom={c.prenom} possible={active && c.accordOffres} />
            <ModifierCarte id={c.id} c={{ prenom: c.prenom, nom: c.nom, telephone: afficherTelephone(c.telephone), email: c.email }} />
          </div>
          <ul className="liste">
            <li><div className="corps"><b>Téléphone</b><span><a href={`tel:${c.telephone}`}>{afficherTelephone(c.telephone)}</a></span></div></li>
            <li><div className="corps"><b>E-mail</b><span>{c.email}</span></div></li>
            <li><div className="corps"><b>Offres acceptées</b><span>{offres}</span></div></li>
            <li><div className="corps"><b>Wallet</b><span>{wallet}</span></div></li>
            <li><div className="corps"><b>Inscription</b><span>{dateCourte(c.createdAt)}, {c.source === "SITE" ? "sur le site" : "en boutique"}</span></div></li>
          </ul>
        </section>
      </div>
      {aRemettre.length > 0 && <section className="bloc"><h2>Cadeaux à remettre</h2><ul className="liste">{aRemettre.map((r) => <li key={r.id}><div className="corps"><b>{r.libelle}</b><span>Débloqué le {dateCourte(r.debloqueeLe)}</span></div><BoutonAction disabled={!active} action={remettreCadeauAction.bind(null, r.id)} confirmer={{ titre: "Remettre ce cadeau ?", texte: `${r.libelle}, pour ${c.prenom}. Un cadeau ne se remet qu'une fois.`, bouton: "Oui, il est remis" }}>Remettre</BoutonAction></li>)}</ul></section>}
      <div className="deux">
        <section className="bloc"><h2>Points</h2>{c.mouvements.length ? <ul className="liste">{c.mouvements.map((m) => <li key={m.id}><div className="corps"><b>{m.libelle}</b><span>{dateHeure(m.createdAt)}{m.auteurNom && `, ${m.auteurNom}`}</span></div><b className="nb">{m.points > 0 ? "+" : ""}{nombre(m.points)}</b></li>)}</ul> : <p className="gris">Aucun point pour l&apos;instant.</p>}</section>
        <section className="bloc"><h2>Messages</h2>{c.envois.length ? <ul className="liste">{c.envois.map((e) => <li key={e.id}><div className="corps"><b>{e.titre}</b><span>{e.message}</span><span>{e.statut === "ENVOYE" && e.envoyeLe ? `${dateHeure(e.envoyeLe)} : ${(e.canaux ?? "").split(",").map((x) => CANAUX[x] ?? x).join(", ")}` : `${STATUTS_ENVOI[e.statut]}${e.statut === "PREVU" ? ` le ${dateHeure(e.prevuLe)}` : ""}`}</span>{e.erreur && <span className="erreur">{e.erreur}</span>}</div></li>)}</ul> : <p className="gris">Aucun message.</p>}</section>
      </div>
      <div className="deux">
        {/* eslint-disable-next-line @next/next/no-img-element -- QR code en data URI */}
        <section className="bloc"><h2>Carte du client</h2><div className="qr"><img src={qr} alt={`QR code de la carte ${c.numero}`} /><span className="mono">{c.numero}</span></div><div className="actions" style={{ justifyContent: "center" }}><a className="bt clair" href={lienCarte(c.jeton)} target="_blank" rel="noopener">Ouvrir la carte</a><Copier texte={lienCarte(c.jeton)}>Copier son lien</Copier></div><p className="petit gris">Ce lien ouvre la carte sans mot de passe : ne l&apos;envoie qu&apos;au client.</p></section>
        <section className="bloc"><h2>Gérer</h2>
          {remis.length > 0 && <p className="petit gris">Déjà remis : {remis.map((r) => `${dansPhrase(r.libelle)} (${r.remiseLe ? dateCourte(r.remiseLe) : ""})`).join(", ")}</p>}
          <div className="actions">
            <BoutonAction className="bt clair" action={bloquerCarteAction.bind(null, c.id, active)} confirmer={active ? { titre: "Bloquer cette carte ?", texte: "Elle ne gagnera plus de points et ne se scannera plus. Tu pourras la réactiver.", bouton: "Bloquer" } : undefined}>{active ? "Bloquer la carte" : "Réactiver la carte"}</BoutonAction>
            <BoutonAction className="bt danger" vers="/" action={supprimerCarteAction.bind(null, c.id)} confirmer={{ titre: "Supprimer cette carte ?", texte: `La carte de ${c.prenom} ${c.nom}, ses points, ses cadeaux et ses messages disparaissent pour toujours.`, bouton: "Supprimer pour toujours" }}><Icone nom="corbeille" />Supprimer</BoutonAction>
          </div>
        </section>
      </div>
    </main>
  );
}
