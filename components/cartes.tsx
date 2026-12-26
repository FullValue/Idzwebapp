"use client";
import { useState } from "react";
import { ajusterPointsAction, creerCarteAction, messageDirectAction, modifierCarteAction } from "@/app/actions/fidelite";
import { pluriel } from "@/lib/format";
import { TEXTE_ACCORD } from "@/lib/marque";
import { Champ, FenetreFormulaire, Zone } from "./base";
import { Icone } from "./icones";

type Personne = { prenom: string; nom: string; telephone: string; email: string };
const Coordonnees = ({ c }: { c?: Personne }) => (
  <>
    <div className="paire"><Champ nom="prenom" libelle="Prénom" defaultValue={c?.prenom} maxLength={60} autoComplete="off" /><Champ nom="nom" libelle="Nom" defaultValue={c?.nom} maxLength={60} autoComplete="off" /></div>
    <Champ nom="telephone" libelle="Téléphone" type="tel" defaultValue={c?.telephone} autoComplete="off" />
    <Champ nom="email" libelle="E-mail" type="email" defaultValue={c?.email} autoCapitalize="off" autoComplete="off" />
  </>
);
export const CreerCarte = () => (
  <FenetreFormulaire titre="Créer une carte" valider="Créer la carte" action={creerCarteAction} vers={(r) => (r.ok && r.donnees ? `/cartes/${r.donnees.id}` : null)} bouton={(o) => <button className="bt" onClick={o}><Icone nom="plus" />Créer une carte</button>}>
    <Coordonnees />
    <label className="coche"><input type="checkbox" name="accord" /><span>Le client est d&apos;accord : « {TEXTE_ACCORD} »</span></label>
  </FenetreFormulaire>
);
export const ModifierCarte = ({ id, c }: { id: string; c: Personne }) => (
  <FenetreFormulaire titre="Modifier la carte" action={(fd) => modifierCarteAction(id, fd)} bouton={(o) => <button className="bt clair" onClick={o}><Icone nom="crayon" />Modifier</button>}><Coordonnees c={c} /></FenetreFormulaire>
);

function Saisie({ solde }: { solde: number }) {
  const [sens, setSens] = useState<"ajouter" | "retirer">("ajouter"), [points, setPoints] = useState(""), [cle] = useState(() => crypto.randomUUID());
  const ajoute = sens === "ajouter";
  return (
    <>
      <input type="hidden" name="sens" value={sens} /><input type="hidden" name="cle" value={cle} />
      <div className="choix" role="radiogroup" aria-label="Ajouter ou retirer">{(["ajouter", "retirer"] as const).map((x) => <button key={x} type="button" role="radio" aria-checked={sens === x} onClick={() => setSens(x)}>{x === "ajouter" ? "Ajouter" : "Retirer"}</button>)}</div>
      <Champ nom="points" libelle={ajoute ? "Points à ajouter" : "Points à retirer"} aide={`Solde actuel : ${pluriel(solde, "point")}`} className="geante" inputMode="numeric" autoComplete="off" maxLength={5} value={points} onChange={(e) => setPoints(e.target.value.replace(/\D/g, ""))} />
      <div className="rapides">{[10, 20, 50, 100].map((n) => <button key={n} type="button" className="bt clair" aria-pressed={points === String(n)} onClick={() => setPoints(String(n))}>{n}</button>)}</div>
      <Champ nom="motif" libelle="Raison (facultatif)" maxLength={120} placeholder={ajoute ? "Points offerts" : "Points retirés"} aide="Le client la voit sur sa carte." />
    </>
  );
}
export const AjouterPoints = ({ id, nom, solde, compact, actif = true, surFait }: { id: string; nom: string; solde: number; compact?: boolean; actif?: boolean; surFait?: () => void }) => (
  <FenetreFormulaire titre={`Points de ${nom}`} valider="Valider" action={(fd) => ajusterPointsAction(id, fd)} surFait={surFait}
    bouton={(o) => compact ? <button className="bt clair rond" disabled={!actif} onClick={o} aria-label={`Ajouter des points à ${nom}`}><Icone nom="plus" /></button> : <button className="bt clair" disabled={!actif} onClick={o}><Icone nom="plus" />Points à la main</button>}>
    <Saisie solde={solde} />
  </FenetreFormulaire>
);
function CleUnique() {
  const [cle] = useState(() => crypto.randomUUID());
  return <input type="hidden" name="cle" value={cle} />;
}
export const EnvoyerMessage = ({ id, prenom, possible }: { id: string; prenom: string; possible: boolean }) => (
  <FenetreFormulaire titre={`Message à ${prenom}`} valider="Envoyer" action={(fd) => messageDirectAction(id, fd)} bouton={(o) => <button className="bt clair" disabled={!possible} onClick={o}><Icone nom="envoyer" />Envoyer un message</button>}>
    <CleUnique /><Champ nom="titre" libelle="Titre" maxLength={60} /><Zone nom="message" libelle="Message" maxLength={240} />
  </FenetreFormulaire>
);
