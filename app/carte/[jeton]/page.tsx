import type { Metadata, Viewport } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { vueParJeton } from "@/lib/fidelite/public";
import { dateCourte, nombre, pluriel } from "@/lib/format";
import { MARQUE } from "@/lib/marque";
import { GestesCarte } from "./gestes";
import "./carte.css";

export const metadata: Metadata = { title: { absolute: "Ma carte IDZ" }, description: "Vos points et vos cadeaux IDZ Fragrances.", robots: { index: false, follow: false }, referrer: "no-referrer", appleWebApp: { capable: true, title: "Ma carte IDZ" } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#ffffff" };

/** Carte du client, ouverte par son lien secret. Ni téléphone, ni e-mail, ni nom de famille. */
export default async function PageCarteClient({ params }: { params: Promise<{ jeton: string }> }) {
  const c = await vueParJeton((await params).jeton);
  if (!c) notFound();
  return (
    <main className="cc">
      <section className="noire">
        <div className="haut"><Image src="/images/logo-or.png" alt={MARQUE.nom} width={720} height={140} priority /><p className="solde"><strong>{nombre(c.points)}</strong>{c.points > 1 ? "points" : "point"}</p></div>
        <div className="sillage" role="img" aria-label={`${pluriel(c.points, "point")} sur le chemin de vos cadeaux`} dangerouslySetInnerHTML={{ __html: c.sillage }} />
        <h1>{c.prochain ? <><small>Prochain cadeau</small>{c.prochain.libelle}</> : <><small>Bravo {c.prenom}</small>Tous les cadeaux sont débloqués</>}</h1>
        {c.prochain && <p className="reste">{c.prenom}, encore {pluriel(c.prochain.manquants, "point")}.</p>}
        {/* eslint-disable-next-line @next/next/no-img-element -- QR code en data URI */}
        <div className="qrc"><img src={c.qr} alt={`QR code de votre carte ${c.numero}`} width={184} height={184} /><span>{c.numero}</span></div>
      </section>
      {!c.active && <p className="note">Cette carte est bloquée. Écrivez-nous pour la réactiver.</p>}
      {c.active && c.cadeaux.map((g, i) => <p key={i} className="recup"><span dangerouslySetInnerHTML={{ __html: g.dessin }} /><span><b>{g.libelle}</b>Montrez cette carte en boutique pour le récupérer.</span></p>)}
      {c.active && <a className="principal" href={c.site}>Voir mes points sur le site</a>}
      <GestesCarte jeton={c.lien.split("/").pop()!} wallets={c.active ? c.wallets : { apple: "absent", google: "absent" }} range={c.dansWallet.apple} ajouter={c.ajouter} snapchat={c.snapchat} accord={c.accordOffres}>
        {c.messages.length > 0 && <section><h2>Vos messages</h2><ul>{c.messages.map((m, i) => <li key={i}><div><b>{m.titre}</b><span>{m.message}</span></div>{m.le && <time dateTime={m.le}>{dateCourte(new Date(m.le)).slice(0, 5)}</time>}</li>)}</ul></section>}
        <section><h2>Vos cadeaux</h2><ul>{c.paliers.map((p) => <li key={p.points} data-atteint={p.atteint || undefined}><i dangerouslySetInnerHTML={{ __html: p.dessin }} /><div><b>{p.libelle}</b>{p.description && <span>{p.description}</span>}</div><em>{nombre(p.points)} pts</em></li>)}</ul></section>
        {c.historique.length > 0 && <section><h2>Vos points</h2><ul>{c.historique.map((h, i) => <li key={i}><div><b>{h.libelle}</b><span>{dateCourte(new Date(h.le))}</span></div><em>{h.points > 0 ? "+" : ""}{nombre(h.points)}</em></li>)}</ul></section>}
      </GestesCarte>
    </main>
  );
}
