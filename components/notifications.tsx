"use client";
import { useEffect, useState, useTransition } from "react";
import { activerScenarioAction, campagneAction, compterSegmentAction, scenarioAction, supprimerScenarioAction } from "@/app/actions/fidelite";
import { DECLENCHEURS, estDeclencheur, libelleDelai, SEGMENTS, VARIABLES, type Declencheur, type Segment } from "@/lib/fidelite/domaine";
import { composer } from "@/lib/fidelite/parcours";
import { pluriel } from "@/lib/format";
import { annoncer, BoutonAction, Fenetre } from "./base";
import { Icone } from "./icones";

const EXEMPLE = { prenom: "Lina", points: 145, gagnes: 45, cadeau: "premier cadeau", prochain: "deuxième cadeau", manquants: 105 };
const ajouterMot = (m: string, v: string) => `${m}${m && !m.endsWith(" ") ? " " : ""}${v}`.slice(0, 240);
const Variables = ({ choisir }: { choisir: (v: string) => void }) => <div className="variables" aria-label="Ajouter une information">{VARIABLES.map((v) => <button key={v.cle} type="button" title={v.aide} aria-label={v.aide} onClick={() => choisir(v.cle)}>{v.cle}</button>)}</div>;
// eslint-disable-next-line @next/next/no-img-element -- petite icône fixe
const Notif = ({ titre, message }: { titre: string; message: string }) => <div className="notif"><img src="/images/icone-512.png" alt="" /><span><b>{composer(titre, EXEMPLE) || "Titre"}</b>{composer(message, EXEMPLE) || "Votre message apparaît ici."}</span></div>;

export function Campagne() {
  const [segment, setSegment] = useState<Segment>("TOUS"), [titre, setTitre] = useState(""), [message, setMessage] = useState(""), [n, setN] = useState<number | null>(null), [passage, setPassage] = useState(0), [heure, setHeure] = useState(""), [enCours, demarrer] = useTransition();
  useEffect(() => { let actuel = true; compterSegmentAction(segment).then((x) => { if (actuel) setN(x); }, () => {}); return () => { actuel = false; }; }, [segment, passage]);
  useEffect(() => { const maj = () => setHeure(new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })); const a = setTimeout(maj, 0), b = setInterval(maj, 20_000); return () => { clearTimeout(a); clearInterval(b); }; }, []);
  const pret = !!titre.trim() && !!message.trim() && !!n;
  return (
    <section className="bloc">
      <h2>Écrire à un groupe</h2>
      <div className="deux">
        <div style={{ display: "grid", gap: 16 }}>
          <div className="champ"><label htmlFor="seg"><span>À qui ?</span></label><select id="seg" className="saisie" value={segment} onChange={(e) => { setN(null); setSegment(e.target.value as Segment); }}>{Object.entries(SEGMENTS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><small aria-live="polite">{n === null ? "Calcul…" : `${pluriel(n, "client recevra", "clients recevront")} le message. Seuls ceux qui ont accepté les offres sont comptés.`}</small></div>
          <div className="champ"><label htmlFor="ct"><span>Titre</span></label><input id="ct" className="saisie" maxLength={60} value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Nouveautés Maison Maya" /></div>
          <div className="champ"><label htmlFor="cm"><span>Message</span></label><textarea id="cm" className="saisie" maxLength={240} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="{prenom}, deux nouveaux extraits à sentir à Cergy ce samedi." /><Variables choisir={(v) => setMessage((m) => ajouterMot(m, v))} /></div>
          <Fenetre titre="Envoyer cette notification ?" bouton={(ouvrir) => <button type="button" className="bt" disabled={!pret || enCours} onClick={ouvrir}><Icone nom="envoyer" />Envoyer</button>}>
            {(fermer) => <Confirmation {...{ segment, titre, message, n: n ?? 0, enCours, fermer }} envoyer={(cle) => demarrer(async () => { const r = await campagneAction({ segment, titre, message, cle }).catch(() => ({ ok: false as const, message: "Pas de connexion. Réessaie dans un instant." })); annoncer(r.message ?? "", !r.ok); if (r.ok) { fermer(); setTitre(""); setMessage(""); setPassage((x) => x + 1); } })} />}
          </Fenetre>
        </div>
        <div className="verrou" aria-label="Aperçu sur l'écran verrouillé"><time>{heure}</time><Notif titre={titre} message={message} /></div>
      </div>
    </section>
  );
}
function Confirmation({ segment, titre, message, n, enCours, fermer, envoyer }: { segment: Segment; titre: string; message: string; n: number; enCours: boolean; fermer: () => void; envoyer: (cle: string) => void }) {
  const [cle] = useState(() => crypto.randomUUID());
  return <><div className="contenu"><p>{SEGMENTS[segment]} : <b>{pluriel(n, "client")}</b>. Une notification envoyée ne se rattrape pas.</p><Notif titre={titre} message={message} /></div><footer><button type="button" className="bt clair" onClick={fermer}>Annuler</button><button type="button" className="bt" disabled={enCours} onClick={() => envoyer(cle)}>{enCours ? "Envoi…" : `Envoyer à ${pluriel(n, "client")}`}</button></footer></>;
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
        <div className="champ"><label htmlFor="sd"><span>Se lance quand</span></label><select id="sd" className="saisie" value={declencheur} onChange={(e) => { const v = e.target.value as Declencheur; setDeclencheur(v); setSeuil(String(DECLENCHEURS[v].seuil?.defaut ?? "")); }}>{Object.entries(DECLENCHEURS).map(([v, x]) => <option key={v} value={v}>{x.libelle}</option>)}</select>{d.marketing && <small>Relance commerciale : de 9 h à 20 h, aux clients qui ont accepté les offres.</small>}</div>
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
