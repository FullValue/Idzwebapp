import Form from "next/form";
import Link from "next/link";
import { AjouterPoints, CreerCarte } from "@/components/cartes";
import { exigerDirection } from "@/lib/auth/session";
import { nombre, pluriel } from "@/lib/format";
import { FILTRES, LIMITE_LISTE, tableau, type Filtre } from "@/lib/requetes";

export default async function PageClients({ searchParams }: { searchParams: Promise<{ q?: string | string[]; etat?: string | string[] }> }) {
  await exigerDirection();
  const s = await searchParams, q = typeof s.q === "string" ? s.q.slice(0, 100) : "", etat = (typeof s.etat === "string" && Object.hasOwn(FILTRES, s.etat) ? s.etat : "toutes") as Filtre;
  const t = await tableau(q, etat);
  const lien = (f: string) => ({ pathname: "/", query: { ...(q && { q }), ...(f !== "toutes" && { etat: f }) } });
  return (
    <main className="page">
      <div className="entete"><h1>Cartes et inscriptions</h1><CreerCarte /></div>
      <dl className="chiffres">
        <div><dt>Cartes</dt><dd>{nombre(t.total)}</dd><small>{nombre(t.nouvelles)} en 30 jours</small></div>
        <div><dt>Points gagnés</dt><dd>{nombre(t.points30)}</dd><small>en 30 jours</small></div>
        <div><dt>Cadeaux à remettre</dt><dd>{nombre(t.aRemettre)}</dd><small>débloqués</small></div>
        <div><dt>Cadeaux remis</dt><dd>{nombre(t.remis)}</dd><small>depuis le début</small></div>
      </dl>
      <Form action="/" role="search" style={{ display: "flex", gap: 8 }}>
        {etat !== "toutes" && <input type="hidden" name="etat" value={etat} />}
        <input key={q} className="saisie" type="search" name="q" defaultValue={q} placeholder="Nom, téléphone, e-mail ou numéro" aria-label="Rechercher un client" enterKeyHint="search" />
        <button className="bt">Chercher</button>
      </Form>
      <nav className="filtres" aria-label="Filtrer">{Object.entries(FILTRES).map(([f, l]) => <Link key={f} href={lien(f)} aria-current={etat === f ? "true" : undefined}>{l}</Link>)}</nav>
      <ul className="clients">
        {t.lignes.length === 0 && <li><p className="vide" style={{ width: "100%" }}>{t.total ? "Aucune carte ne correspond." : "Aucune carte pour l'instant. Les inscriptions du site arrivent ici aussitôt."}</p></li>}
        {t.lignes.map((c) => (
          <li key={c.id}>
            <Link href={`/cartes/${c.id}`}>
              <b>{c.nom}</b>
              <span className="pts">{nombre(c.points)}<small>{c.tour > 1 ? `tour ${c.tour}` : c.points > 1 ? "points" : "point"}</small></span>
              <span>{!c.active ? <i className="puce rouge">Bloquée</i> : c.cadeaux.length ? <i className="puce" style={{ fontStyle: "normal" }}>{c.cadeaux.length > 1 ? `${c.cadeaux.length} cadeaux à remettre` : "1 cadeau à remettre"}</i> : c.prochain ? `Encore ${pluriel(c.prochain.manquants, "point")} avant un cadeau` : c.numero}</span>
            </Link>
            <AjouterPoints compact id={c.id} nom={c.nom} solde={c.points} actif={c.active} />
          </li>
        ))}
      </ul>
      {t.trouvees > LIMITE_LISTE && <p className="gris petit">Les {LIMITE_LISTE} cartes les plus récentes sur {nombre(t.trouvees)}. Utilise la recherche pour les autres.</p>}
    </main>
  );
}
