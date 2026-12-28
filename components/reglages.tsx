"use client";
import { changerPinAction } from "@/app/actions/compte";
import { palierAction, reglagesAction, relierShopifyAction } from "@/app/actions/fidelite";
import { ICONES_PALIER } from "@/lib/fidelite/domaine";
import { Champ, Choix, FenetreFormulaire, Formulaire, Zone } from "./base";
import { Icone } from "./icones";

type Reglages = { actif: boolean; pointsParEuro: number; bonusBienvenue: number; venteBoutique: string; banniereTitre: string; banniereTexte: string; lienSnapchat: string | null };
export const FormulaireReglages = ({ p }: { p: Reglages }) => (
  <Formulaire className="bloc" action={reglagesAction}>
    {(enCours) => <>
      <h2>Points et textes du site</h2>
      <label className="coche" style={{ justifyContent: "space-between", alignItems: "center" }}><span><b>Programme ouvert</b><br /><span className="gris petit">Fermé : plus d&apos;inscriptions ni de nouveaux points.</span></span><input type="checkbox" role="switch" className="inter" name="actif" defaultChecked={p.actif} /></label>
      <div className="paire"><Champ nom="pointsParEuro" libelle="Points par euro" inputMode="numeric" defaultValue={p.pointsParEuro} /><Champ nom="bonusBienvenue" libelle="Points de bienvenue" inputMode="numeric" defaultValue={p.bonusBienvenue} /></div>
      <Choix nom="venteBoutique" libelle="Ventes en boutique" defaultValue={p.venteBoutique} options={{ MONTANT: "Le vendeur tape le montant au scan", POS: "Encaissées sur la caisse Shopify" }} aide="Un seul des deux, pour ne jamais compter un achat deux fois." />
      <Champ nom="banniereTitre" libelle="Barre du site : titre" maxLength={40} defaultValue={p.banniereTitre} />
      <Champ nom="banniereTexte" libelle="Barre du site : texte" maxLength={80} defaultValue={p.banniereTexte} />
      <Champ nom="lienSnapchat" libelle="Lien Snapchat" type="url" placeholder="https://www.snapchat.com/add/…" defaultValue={p.lienSnapchat ?? ""} aide="Vide : le bouton n'apparaît pas." />
      <button className="bt" disabled={enCours}>{enCours ? "Un instant…" : "Enregistrer"}</button>
    </>}
  </Formulaire>
);
type Palier = { id: string; points: number; libelle: string; description: string | null; icone: string; remise: number | null; remiseDes: number | null };
export const EditerPalier = ({ p }: { p?: Palier }) => (
  <FenetreFormulaire titre={p ? "Modifier le cadeau" : "Nouveau cadeau"} action={(fd) => palierAction(p?.id ?? null, fd)} bouton={(o) => p ? <button className="bt nu rond" onClick={o} aria-label={`Modifier : ${p.libelle}`}><Icone nom="crayon" /></button> : <button className="bt clair" onClick={o}><Icone nom="plus" />Ajouter un cadeau</button>}>
    <Champ nom="libelle" libelle="Cadeau" maxLength={60} defaultValue={p?.libelle} />
    <div className="paire"><Champ nom="points" libelle="Points à atteindre" inputMode="numeric" defaultValue={p?.points} /><Choix nom="icone" libelle="Image" defaultValue={p?.icone ?? "CADEAU"} options={ICONES_PALIER} /></div>
    <div className="paire"><Champ nom="remise" libelle="Ou une remise de (%)" inputMode="numeric" defaultValue={p?.remise ?? ""} aide="Vide : pas de remise au choix." /><Champ nom="remiseDes" libelle="Dès (€ d'achat)" inputMode="numeric" defaultValue={p?.remiseDes ?? ""} /></div>
    <Zone nom="description" libelle="Précision pour le client" maxLength={140} defaultValue={p?.description ?? ""} />
    {p && <p className="petit gris">Les cadeaux déjà gagnés gardent leur ancien nom et leur ancienne remise.</p>}
  </FenetreFormulaire>
);
export const RelierShopify = ({ domaine, clientId }: { domaine: string; clientId?: string }) => (
  <FenetreFormulaire titre="Relier Shopify" valider="Relier et tester" action={relierShopifyAction} bouton={(o) => <button className="bt clair" onClick={o}>{clientId ? "Changer" : "Relier"}</button>}>
    <p className="petit gris">Ces deux valeurs sont dans le Dev Dashboard de Shopify, page « Paramètres » de ton app. Le secret est chiffré et n&apos;est jamais réaffiché.</p>
    <Champ nom="domaine" libelle="Domaine Shopify" defaultValue={domaine} autoCapitalize="off" />
    <Champ nom="clientId" libelle="Identifiant client" defaultValue={clientId} autoComplete="off" />
    <Champ nom="secret" libelle="Secret" type="password" autoComplete="off" />
  </FenetreFormulaire>
);
const pin = { type: "password", inputMode: "numeric", autoComplete: "off", maxLength: 12 } as const;
export const ChangerPin = () => (
  <FenetreFormulaire titre="Changer le code PIN" valider="Changer" action={changerPinAction} bouton={(o) => <button className="bt clair" onClick={o}>Changer</button>}>
    <Champ nom="actuel" libelle="Code actuel" {...pin} /><Champ nom="nouveau" libelle="Nouveau code" {...pin} aide="4 à 12 chiffres." />
  </FenetreFormulaire>
);
