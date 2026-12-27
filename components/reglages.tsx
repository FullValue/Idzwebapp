"use client";
import { useState } from "react";
import { changerPinAction, creerAccesAction, renouvelerLienAction } from "@/app/actions/compte";
import { palierAction, reglagesAction, relierShopifyAction } from "@/app/actions/fidelite";
import { ICONES_PALIER } from "@/lib/fidelite/domaine";
import { Champ, Choix, Copier, Fenetre, FenetreFormulaire, Formulaire, Zone } from "./base";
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
export const EditerPalier = ({ p }: { p?: { id: string; points: number; libelle: string; description: string | null; icone: string } }) => (
  <FenetreFormulaire titre={p ? "Modifier le cadeau" : "Nouveau cadeau"} action={(fd) => palierAction(p?.id ?? null, fd)} bouton={(o) => p ? <button className="bt nu rond" onClick={o} aria-label={`Modifier : ${p.libelle}`}><Icone nom="crayon" /></button> : <button className="bt clair" onClick={o}><Icone nom="plus" />Ajouter un cadeau</button>}>
    <Champ nom="libelle" libelle="Cadeau" maxLength={60} defaultValue={p?.libelle} />
    <div className="paire"><Champ nom="points" libelle="Points à atteindre" inputMode="numeric" defaultValue={p?.points} /><Choix nom="icone" libelle="Image" defaultValue={p?.icone ?? "CADEAU"} options={ICONES_PALIER} /></div>
    <Zone nom="description" libelle="Précision pour le client" maxLength={140} defaultValue={p?.description ?? ""} />
    {p && <p className="petit gris">Les cadeaux déjà gagnés gardent leur ancien nom.</p>}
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
/** Le lien secret n'est montré qu'une fois : en QR code pour un téléphone, à copier pour un ordinateur. */
function LienAppareil({ lien, qr }: { lien: string; qr: string }) {
  return (
    <div className="contenu">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qr} alt="QR code à lire avec l'appareil" width={220} height={220} style={{ justifySelf: "center", margin: "0 auto" }} />
      <p>Lis ce QR code avec le téléphone à autoriser, ou ouvre le lien sur l&apos;ordinateur. Il marche une seule fois, pendant 24 heures.</p>
      <Copier texte={lien}>Copier le lien</Copier>
      <p className="petit gris">Ne l&apos;envoie qu&apos;à la personne concernée : avec le code PIN, il ouvre l&apos;app.</p>
    </div>
  );
}
type Lien = { lien: string; qr: string };
export function AjouterAppareil() {
  const [lien, setLien] = useState<Lien | null>(null);
  return (
    <Fenetre titre="Ajouter un appareil" bouton={(o) => <button className="bt clair" onClick={() => { setLien(null); o(); }}><Icone nom="plus" />Ajouter</button>}>
      {() => lien ? <LienAppareil {...lien} /> : (
        <Formulaire action={creerAccesAction} className="fen-form" surFait={(r) => { if (r.ok && r.donnees) setLien(r.donnees); }}>
          {(enCours) => <><div className="contenu"><Champ nom="nom" libelle="Nom" placeholder="Téléphone boutique" maxLength={60} autoComplete="off" /><Choix nom="role" libelle="Rôle" options={{ VENDEUR: "Vendeur : scan seulement", DIRECTION: "Direction : tout" }} /></div><footer><button className="bt" disabled={enCours}>{enCours ? "Un instant…" : "Créer le lien"}</button></footer></>}
        </Formulaire>
      )}
    </Fenetre>
  );
}
export function NouveauLien({ id, nom }: { id: string; nom: string }) {
  const [lien, setLien] = useState<Lien | null>(null);
  return (
    <Fenetre titre={`Nouveau lien : ${nom}`} bouton={(o) => <button className="bt nu" onClick={() => { setLien(null); o(); }}>Lien</button>}>
      {() => lien ? <LienAppareil {...lien} /> : (
        <Formulaire action={() => renouvelerLienAction(id)} className="fen-form" surFait={(r) => { if (r.ok && r.donnees) setLien(r.donnees); }}>
          {(enCours) => <><div className="contenu"><p>Pour un appareil remplacé ou qui a perdu son accès. À l&apos;ouverture du nouveau lien, l&apos;ancien appareil est déconnecté.</p></div><footer><button className="bt" disabled={enCours}>{enCours ? "Un instant…" : "Créer le lien"}</button></footer></>}
        </Formulaire>
      )}
    </Fenetre>
  );
}
const pin = { type: "password", inputMode: "numeric", autoComplete: "off", maxLength: 12 } as const;
export const ChangerPin = () => (
  <FenetreFormulaire titre="Changer le code PIN" valider="Changer" action={changerPinAction} bouton={(o) => <button className="bt nu" onClick={o}>Code PIN</button>}>
    <Champ nom="actuel" libelle="Code actuel" {...pin} /><Champ nom="nouveau" libelle="Nouveau code" {...pin} aide="4 à 12 chiffres. Le même pour tous les appareils." />
  </FenetreFormulaire>
);
