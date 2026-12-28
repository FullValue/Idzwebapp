"use client";
import { useEffect, useState, useTransition } from "react";
import { activerScenarioAction, campagneAction, scenarioAction, supprimerScenarioAction } from "@/app/actions/fidelite";
import { DECLENCHEURS, estDeclencheur, libelleDelai, SEGMENTS, VARIABLES, type ClientNotifiable, type Declencheur, type Segment } from "@/lib/fidelite/domaine";
import { composer } from "@/lib/fidelite/parcours";
import { nombre, pluriel } from "@/lib/format";
import { annoncer, BoutonAction, Fenetre } from "./base";
import { Icone } from "./icones";

const EXEMPLE = { prenom: "Lina", points: 145, gagnes: 45, cadeau: "Échantillon", remise: "-5 % dès 100 € d'achat", prochain: "Format voyage 10 ml", manquants: 55 };
const ajouterMot = (m: string, v: string) => `${m}${m && !m.endsWith(" ") ? " " : ""}${v}`.slice(0, 240);
const Variables = ({ choisir }: { choisir: (v: string) => void }) => <div className="variables" aria-label="Ajouter une information">{VARIABLES.map((v) => <button key={v.cle} type="button" title={v.aide} aria-label={v.aide} onClick={() => choisir(v.cle)}>{v.cle}</button>)}</div>;
// eslint-disable-next-line @next/next/no-img-element -- petite icône fixe
const Notif = ({ titre, message }: { titre: string; message: string }) => <div className="notif"><img src="/images/icone-512.png" alt="" /><span><b>{composer(titre, EXEMPLE) || "Titre"}</b>{composer(message, EXEMPLE) || "Votre message apparaît ici."}</span></div>;

const propre = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const AFFICHES = 200;
/** Qui reçoit le message : un filtre montre la liste, puis on coche un client, plusieurs, ou tout le filtre. */
function ChoixClients({ clients, choisis, choisir, filtre, filtrer }: { clients: ClientNotifiable[]; choisis: Set<string>; choisir: (s: Set<string>) => void; filtre: Segment; filtrer: (s: Segment) => void }) {
  const [q, setQ] = useState("");
  const cherche = propre(q.trim()), vus = clients.filter((c) => c.segments.includes(filtre) && (!cherche || propre(`${c.nom} ${c.numero}`).includes(cherche)));
  const possibles = vus.filter((c) => c.joignable), tous = possibles.length > 0 && possibles.every((c) => choisis.has(c.id));
  const basculer = (ids: string[], mettre: boolean) => { const s = new Set(choisis); ids.forEach((x) => (mettre ? s.add(x) : s.delete(x))); choisir(s); };
  const detail = (c: ClientNotifiable) => [pluriel(c.points, "point"), c.cadeaux ? `${pluriel(c.cadeaux, "cadeau", "cadeaux")} à récupérer` : c.manquants !== null && `encore ${c.manquants} avant un cadeau`, !c.joignable ? "n'a pas accepté les offres" : !c.dansWallet && "carte pas dans le téléphone"].filter(Boolean).join(", ");
  return (
    <div className="cibles">
      <div className="filtres" role="group" aria-label="Filtrer les clients">{(Object.entries(SEGMENTS) as [Segment, string][]).map(([v, l]) => <button key={v} type="button" aria-pressed={filtre === v} onClick={() => filtrer(v)}>{l}<i>{nombre(clients.filter((c) => c.segments.includes(v)).length)}</i></button>)}</div>
      <input type="search" className="saisie" aria-label="Chercher un client" placeholder="Nom ou numéro de carte" value={q} onChange={(e) => setQ(e.target.value)} />
      <label className="tout"><input type="checkbox" checked={tous} disabled={!possibles.length} onChange={(e) => basculer(possibles.map((c) => c.id), e.target.checked)} /><b>{tous ? "Tout décocher" : `Tout sélectionner (${nombre(possibles.length)})`}</b>{choisis.size > 0 && <button type="button" className="bt nu" onClick={() => choisir(new Set())}>Vider</button>}</label>
      <ul>
        {vus.slice(0, AFFICHES).map((c) => <li key={c.id}><label data-ferme={c.joignable ? undefined : ""}><input type="checkbox" checked={choisis.has(c.id)} disabled={!c.joignable} onChange={(e) => basculer([c.id], e.target.checked)} /><span><b>{c.nom}</b><small>{detail(c)}</small></span></label></li>)}
        {!vus.length && <li className="vide">Aucun client dans ce filtre.</li>}
      </ul>
      {vus.length > AFFICHES && <p className="petit gris">Les {AFFICHES} premiers sur {nombre(vus.length)}. « Tout sélectionner » les prend tous.</p>}
    </div>
  );
}
export function Campagne({ clients }: { clients: ClientNotifiable[] }) {
  const [filtre, setFiltre] = useState<Segment>("TOUS"), [choisis, setChoisis] = useState<Set<string>>(new Set()), [titre, setTitre] = useState(""), [message, setMessage] = useState(""), [heure, setHeure] = useState(""), [enCours, demarrer] = useTransition();
  useEffect(() => { const maj = () => setHeure(new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })); const a = setTimeout(maj, 0), b = setInterval(maj, 20_000); return () => { clearTimeout(a); clearInterval(b); }; }, []);
  const pris = clients.filter((c) => choisis.has(c.id) && c.joignable), n = pris.length, pret = !!titre.trim() && !!message.trim() && n > 0;
  const noms = n > 3 ? `${pris.slice(0, 3).map((c) => c.nom).join(", ")} et ${pluriel(n - 3, "autre")}` : pris.map((c) => c.nom).join(", ");
  const groupe = clients.filter((c) => c.joignable && c.segments.includes(filtre)), cible = groupe.length === n && groupe.every((c) => choisis.has(c.id)) ? SEGMENTS[filtre] : "Clients choisis";
  return (
    <section className="bloc">
      <h2>Écrire à des clients</h2>
      <div className="deux">
        <div><h3>1. À qui ?</h3><ChoixClients {...{ clients, choisis, filtre }} choisir={setChoisis} filtrer={setFiltre} /></div>
        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          <h3>2. Quel message ?</h3>
          <div className="champ"><label htmlFor="ct"><span>Titre</span></label><input id="ct" className="saisie" maxLength={60} value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Nouveautés Maison Maya" /></div>
          <div className="champ"><label htmlFor="cm"><span>Message</span></label><textarea id="cm" className="saisie" maxLength={240} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="{prenom}, deux nouveaux extraits à sentir à Cergy ce samedi." /><Variables choisir={(v) => setMessage((m) => ajouterMot(m, v))} /></div>
          <div className="verrou" aria-label="Aperçu sur l'écran verrouillé"><time>{heure}</time><Notif titre={titre} message={message} /></div>
          <p className="petit gris" aria-live="polite">{n ? `Pour : ${noms}.` : "Coche au moins un client."}</p>
          <Fenetre titre="Envoyer cette notification ?" bouton={(ouvrir) => <button type="button" className="bt large" disabled={!pret || enCours} onClick={ouvrir}><Icone nom="envoyer" />{n ? `Envoyer à ${pluriel(n, "client")}` : "Envoyer"}</button>}>
            {(fermer) => <Confirmation {...{ noms, titre, message, n, enCours, fermer }} envoyer={(cle) => demarrer(async () => { const r = await campagneAction({ ids: pris.map((c) => c.id), cible, titre, message, cle }).catch(() => ({ ok: false as const, message: "Pas de connexion. Réessaie dans un instant." })); annoncer(r.message ?? "", !r.ok); if (r.ok) { fermer(); setTitre(""); setMessage(""); setChoisis(new Set()); } })} />}
          </Fenetre>
        </div>
      </div>
    </section>
  );
}
function Confirmation({ noms, titre, message, n, enCours, fermer, envoyer }: { noms: string; titre: string; message: string; n: number; enCours: boolean; fermer: () => void; envoyer: (cle: string) => void }) {
  const [cle] = useState(() => crypto.randomUUID());
  return <><div className="contenu"><p><b>{pluriel(n, "client")}</b> : {noms}. Une notification envoyée ne se rattrape pas.</p><Notif titre={titre} message={message} /></div><footer><button type="button" className="bt clair" onClick={fermer}>Annuler</button><button type="button" className="bt" disabled={enCours} onClick={() => envoyer(cle)}>{enCours ? "Envoi…" : `Envoyer à ${pluriel(n, "client")}`}</button></footer></>;
}

type Unite = "min" | "h" | "j";
type Etape = { cle: string; valeur: string; unite: Unite; titre: string; message: string };
export type ScenarioVue = { id: string; nom: string; declencheur: string; seuil: number | null; actif: boolean; envoyes: number; etapes: { id: string; delaiMinutes: number; titre: string; message: string }[] };
const MULTIPLES: Record<Unite, number> = { min: 1, h: 60, j: 1440 };
const versEtape = (e: ScenarioVue["etapes"][number]): Etape => { const unite: Unite = e.delaiMinutes % 1440 === 0 ? "j" : e.delaiMinutes % 60 === 0 ? "h" : "min"; return { cle: e.id, valeur: String(e.delaiMinutes / MULTIPLES[unite]), unite, titre: e.titre, message: e.message }; };

function Editeur({ s, fermer }: { s?: ScenarioVue; fermer: () => void }) {
  const [nom, setNom] = useState(s?.nom ?? ""), [declencheur, setDeclencheur] = useState<Declencheur>(s && estDeclencheur(s.declencheur) ? s.declencheur : "ACHAT"), [seuil, setSeuil] = useState(String(s?.seuil ?? "")), [etapes, setEtapes] = useState<Etape[]>(() => s?.etapes.map(versEtape) ?? [{ cle: "1", valeur: "0", unite: "j", titre: "", message: "" }]), [enCours, demarrer] = useTransition();
  const d = DECLENCHEURS[declencheur], maj = (cle: string, p: Partial<Etape>) => setEtapes((v) => v.map((e) => (e.cle === cle ? { ...e, ...p } : e)));
  const enregistrer = () => demarrer(async () => {
    const r = await scenarioAction(s?.id ?? null, { nom, declencheur, seuil: d.seuil ? Number(seuil) || null : null, etapes: etapes.map((e) => ({ delaiMinutes: Math.max(0, Math.round((Number(e.valeur.replace(",", ".")) || 0) * MULTIPLES[e.unite])), titre: e.titre, message: e.message })) }).catch(() => ({ ok: false as const, message: "Pas de connexion." }));
    annoncer(r.message ?? "", !r.ok);
    if (r.ok) fermer();
  });
  return (
    <>
      <div className="contenu">
        <div className="champ"><label htmlFor="sn"><span>Nom</span></label><input id="sn" className="saisie" maxLength={60} value={nom} onChange={(e) => setNom(e.target.value)} /></div>
        <div className="champ"><label htmlFor="sd"><span>Se lance quand</span></label><select id="sd" className="saisie" value={declencheur} onChange={(e) => { const v = e.target.value as Declencheur; setDeclencheur(v); setSeuil(String(DECLENCHEURS[v].seuil?.defaut ?? "")); }}>{Object.entries(DECLENCHEURS).map(([v, x]) => <option key={v} value={v}>{x.libelle}</option>)}</select>{d.marketing && <small>Offre : de 9 h à 20 h, aux clients qui ont accepté les offres.</small>}{d.relance && <small>Rappel du programme : de 9 h à 20 h, à tous les clients, sauf ceux qui ont tout arrêté.</small>}</div>
        {d.seuil && <div className="champ"><label htmlFor="ss"><span>{d.seuil.libelle}</span></label><input id="ss" className="saisie" inputMode="numeric" value={seuil} onChange={(e) => setSeuil(e.target.value.replace(/\D/g, ""))} /></div>}
        {etapes.map((e, i) => (
          <div key={e.cle} className="etape">
            <div className="delai"><b>Message {i + 1}</b><input className="saisie" aria-label="Délai" inputMode="decimal" value={e.valeur} onChange={(x) => maj(e.cle, { valeur: x.target.value })} /><select className="saisie" aria-label="Unité" value={e.unite} onChange={(x) => maj(e.cle, { unite: x.target.value as Unite })}><option value="min">min après</option><option value="h">h après</option><option value="j">j après</option></select></div>
            <input className="saisie" aria-label="Titre" placeholder="Titre" maxLength={60} value={e.titre} onChange={(x) => maj(e.cle, { titre: x.target.value })} />
            <textarea className="saisie" aria-label="Texte" placeholder="Texte" maxLength={240} value={e.message} onChange={(x) => maj(e.cle, { message: x.target.value })} />
            <Variables choisir={(v) => maj(e.cle, { message: ajouterMot(e.message, v) })} />
            <Notif titre={e.titre} message={e.message} />
            {etapes.length > 1 && <button type="button" className="bt danger" onClick={() => setEtapes((v) => v.filter((x) => x.cle !== e.cle))}><Icone nom="corbeille" />Retirer ce message</button>}
          </div>
        ))}
        {etapes.length < 8 && <button type="button" className="bt clair" onClick={() => setEtapes((v) => [...v, { cle: crypto.randomUUID(), valeur: "3", unite: "j", titre: "", message: "" }])}><Icone nom="plus" />Ajouter un message</button>}
      </div>
      <footer><button type="button" className="bt" disabled={enCours} onClick={enregistrer}>{enCours ? "Un instant…" : "Enregistrer"}</button></footer>
    </>
  );
}
export const NouveauScenario = () => <Fenetre titre="Nouveau scénario" bouton={(o) => <button type="button" className="bt clair" onClick={o}><Icone nom="plus" />Nouveau scénario</button>}>{(fermer) => <Editeur fermer={fermer} />}</Fenetre>;
export function Scenario({ s }: { s: ScenarioVue }) {
  const [actif, setActif] = useState(s.actif), [enCours, demarrer] = useTransition(), d = estDeclencheur(s.declencheur) ? DECLENCHEURS[s.declencheur] : null;
  return (
    <article className="bloc scenario" data-pause={actif ? undefined : ""}>
      <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
        <div style={{ flex: 1, minWidth: 0 }}><h3>{s.nom}</h3><p className="petit gris">{d?.libelle}{d?.seuil && s.seuil ? `. ${d.seuil.libelle} : ${s.seuil}` : ""}</p></div>
        <input type="checkbox" role="switch" className="inter" checked={actif} disabled={enCours} aria-label={`Scénario ${s.nom}`} onChange={(e) => { const v = e.target.checked; setActif(v); demarrer(async () => { const r = await activerScenarioAction(s.id, v).catch(() => null); if (!r?.ok) setActif(!v); annoncer(r?.message ?? "Pas de connexion.", !r?.ok); }); }} />
      </div>
      <ol className="fil">{s.etapes.map((e) => <li key={e.id} className="petit"><small>{libelleDelai(e.delaiMinutes)}</small><b style={{ display: "block" }}>{e.titre}</b><span className="gris">{e.message}</span></li>)}</ol>
      <div className="entete"><span className="petit gris">{pluriel(s.envoyes, "envoyé")}</span><div className="actions"><BoutonAction className="bt danger" action={() => supprimerScenarioAction(s.id)} confirmer={{ titre: "Supprimer ce scénario ?", texte: `« ${s.nom} » et ses messages en attente. Pour l'arrêter un temps, coupe-le plutôt.`, bouton: "Supprimer" }}>Supprimer</BoutonAction><Fenetre titre={s.nom} bouton={(o) => <button type="button" className="bt clair" onClick={o}>Modifier</button>}>{(fermer) => <Editeur s={s} fermer={fermer} />}</Fenetre></div></div>
    </article>
  );
}
