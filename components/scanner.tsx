"use client";
import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { actualiserVentesAction, ajouterAchatAction, lireCarteAction, rattacherVenteAction, remettreCadeauAction, type Gain } from "@/app/actions/fidelite";
import type { CarteScannee } from "@/lib/fidelite/cartes";
import { dansPhrase, lireNumero, pointsPourMontant, prochainPalier } from "@/lib/fidelite/parcours";
import { dateHeure, euros, nombre, pluriel, saisieVersCents } from "@/lib/format";
import { annoncer, BoutonAction } from "./base";
import { AjouterPoints } from "./cartes";
import { Icone } from "./icones";

/** Lecture par la caméra. L'image reste sur l'appareil. */
function Lecteur({ onLu, enCours }: { onLu: (n: string) => void; enCours: boolean }) {
  const video = useRef<HTMLVideoElement>(null), dernier = useRef({ texte: "", le: 0 });
  const [etat, setEtat] = useState<"demarre" | "lit" | "refus" | "absente">("demarre"), [saisie, setSaisie] = useState(""), [erreur, setErreur] = useState("");
  const recevoir = useEffectEvent((texte: string) => {
    if (enCours || (dernier.current.texte === texte && Date.now() - dernier.current.le < 3000)) return;
    dernier.current = { texte, le: Date.now() };
    const n = lireNumero(texte);
    if (!n) return setErreur("Ce QR code n'est pas une carte IDZ.");
    setErreur("");
    navigator.vibrate?.(30);
    onLu(n);
  });
  useEffect(() => {
    let fini = false, flux: MediaStream | null = null, minuterie = 0;
    void (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setEtat("absente");
      try {
        flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
      } catch (e) {
        if (!fini) setEtat(e instanceof DOMException && e.name === "NotAllowedError" ? "refus" : "absente");
        return;
      }
      const v = video.current;
      if (fini || !v) return flux.getTracks().forEach((t) => t.stop());
      v.srcObject = flux;
      await v.play().catch(() => undefined);
      const { default: jsQR } = await import("jsqr");
      if (fini) return;
      setEtat("lit");
      const toile = document.createElement("canvas"), ctx = toile.getContext("2d", { willReadFrequently: true });
      const lire = () => {
        if (fini) return;
        if (ctx && v.videoWidth) {
          const k = Math.min(1, 640 / v.videoWidth);
          toile.width = Math.round(v.videoWidth * k);
          toile.height = Math.round(v.videoHeight * k);
          ctx.drawImage(v, 0, 0, toile.width, toile.height);
          const im = ctx.getImageData(0, 0, toile.width, toile.height), r = jsQR(im.data, im.width, im.height, { inversionAttempts: "dontInvert" });
          if (r?.data) recevoir(r.data);
        }
        minuterie = window.setTimeout(lire, 140);
      };
      lire();
    })();
    return () => { fini = true; window.clearTimeout(minuterie); flux?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return (
    <>
      <div className="camera">
        <video ref={video} muted playsInline aria-label="Image de la caméra" />
        {etat === "lit" && <i className="viseur" aria-hidden="true" />}
        {etat !== "lit" && <p>{etat === "demarre" ? "Ouverture de la caméra…" : etat === "refus" ? "Caméra bloquée. Autorise-la dans les réglages du navigateur, ou tape le numéro." : "Pas de caméra ici. Tape le numéro de la carte."}</p>}
      </div>
      <form className="champ" onSubmit={(e) => { e.preventDefault(); const n = lireNumero(saisie); if (!n) return setErreur("Numéro incomplet. Il est écrit sous le QR code."); setErreur(""); onLu(n); }}>
        <label htmlFor="numero"><span>Numéro de la carte</span></label>
        <div style={{ display: "flex", gap: 8 }}><input id="numero" className="saisie" value={saisie} onChange={(e) => setSaisie(e.target.value)} placeholder="IDZ-XXXX-XXXX" autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-invalid={!!erreur} /><button className="bt" disabled={enCours || !saisie.trim()}>{enCours ? "…" : "Ouvrir"}</button></div>
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
      </form>
    </>
  );
}

export function Scanner({ direction, numeroInitial }: { direction: boolean; numeroInitial?: string }) {
  const [carte, setCarte] = useState<CarteScannee | null>(null), [montant, setMontant] = useState(""), [vente, setVente] = useState(""), [cle, setCle] = useState(""), [gain, setGain] = useState<Gain | null>(null), [enCours, demarrer] = useTransition(), lance = useRef(false);
  const ouvrir = (numero: string) => demarrer(async () => {
    const r = await lireCarteAction(numero).catch(() => null);
    if (!r?.ok || !r.donnees) return annoncer(r?.message ?? "Pas de connexion. Réessaie.", true);
    setCarte(r.donnees); setMontant(""); setVente(r.donnees.ventes[0]?.id ?? ""); setCle(crypto.randomUUID()); setGain(null); lance.current = false;
  });
  const premier = useEffectEvent(() => { if (numeroInitial) ouvrir(numeroInitial); });
  useEffect(() => premier(), []);
  if (!carte) return <Lecteur onLu={ouvrir} enCours={enCours} />;

  const relire = async () => { const r = await lireCarteAction(carte.numero); if (r.ok && r.donnees) setCarte(r.donnees); return r.ok ? r.donnees : undefined; };
  const caisse = carte.mode === "POS", choisie = carte.ventes.find((v) => v.id === vente);
  const cents = caisse ? (choisie?.montantCents ?? 0) : (saisieVersCents(montant) ?? 0), points = pointsPourMontant(cents, carte.pointsParEuro);
  const suivant = prochainPalier(carte.points, carte.paliers);
  const valider = () => demarrer(async () => {
    // Double clic : le second est ignoré ici, et la base le refuserait de toute façon.
    if (lance.current) return;
    lance.current = true;
    const r = await (caisse ? rattacherVenteAction(carte.id, vente) : ajouterAchatAction(carte.id, montant, cle)).catch(() => null);
    lance.current = false;
    if (r?.ok && r.donnees) lance.current = true;
    if (!r?.ok || !r.donnees) return annoncer(r?.message ?? "Pas de connexion. Réessaie : l'achat ne comptera qu'une fois.", true);
    navigator.vibrate?.([20, 40, 20]);
    setGain(r.donnees);
    await relire();
  });
  const actualiser = () => demarrer(async () => {
    const r = await actualiserVentesAction().catch(() => null);
    if (!r?.ok) return annoncer(r?.message ?? "Pas de connexion.", true);
    const c = await relire();
    if (c && !vente) setVente(c.ventes[0]?.id ?? "");
  });
  return (
    <>
      <section className="noire">
        <div className="haut"><div><h2>{carte.prenom} {carte.nom}</h2><p className="mono">{carte.numero}</p></div><p className="solde"><strong>{nombre(carte.points)}</strong>{carte.points > 1 ? "points" : "point"}</p></div>
        {suivant && <p className="suite">Encore {pluriel(suivant.manquants, "point")} : {dansPhrase(suivant.palier.libelle)}</p>}
      </section>
      {gain ? (
        <section className="bloc" aria-live="polite"><div className="gain"><Icone nom="ok" /><strong>+{pluriel(gain.gagnes, "point")}</strong>{gain.nouveaux.map((n) => <span key={n} className="puce">Cadeau débloqué : {dansPhrase(n)}</span>)}</div></section>
      ) : (
        <section className="bloc">
          {caisse ? (
            <>
              <div className="entete"><h2>Quelle vente ?</h2><button type="button" className="bt nu" onClick={actualiser} disabled={enCours}><Icone nom="actualiser" />Actualiser</button></div>
              {carte.ventes.length ? <div className="ventes" role="radiogroup" aria-label="Vente à compter">{carte.ventes.map((v) => <button key={v.id} type="button" role="radio" aria-checked={vente === v.id} onClick={() => setVente(v.id)}><span><b>{v.nom}</b><small>{v.source === "POS" ? "Boutique" : "Site"}, {dateHeure(new Date(v.le))}</small></span><b className="nb">{euros(v.montantCents)}</b></button>)}</div> : <p className="gris">Aucune vente récente sans carte. Encaisse d&apos;abord sur la caisse Shopify, puis touche « Actualiser ».</p>}
            </>
          ) : (
            <form id="achat" className="champ" onSubmit={(e) => { e.preventDefault(); if (points > 0 && !enCours) valider(); }}>
              <label htmlFor="montant"><span>Montant payé, en euros</span></label>
              <input id="montant" className="saisie geante" inputMode="decimal" autoComplete="off" autoFocus placeholder="45,90" value={montant} onChange={(e) => setMontant(e.target.value)} />
            </form>
          )}
          <button type="button" className="bt large" disabled={enCours || points <= 0} onClick={valider}>{enCours ? "Un instant…" : points > 0 ? `Ajouter ${pluriel(points, "point")}` : "Ajouter les points"}</button>
        </section>
      )}
      {carte.recompenses.length > 0 && (
        <section className="bloc"><h2>Cadeaux à remettre</h2><ul className="liste">{carte.recompenses.map((r) => <li key={r.id}><div className="corps"><b>{r.libelle}</b></div><BoutonAction action={async () => { const x = await remettreCadeauAction(r.id); await relire(); return x; }} confirmer={{ titre: "Remettre ce cadeau ?", texte: `${r.libelle}, pour ${carte.prenom}. Un cadeau ne se remet qu'une fois.`, bouton: "Oui, il est remis" }}>Remettre</BoutonAction></li>)}</ul></section>
      )}
      <div className="actions"><button type="button" className={gain ? "bt" : "bt clair"} onClick={() => setCarte(null)}><Icone nom="scan" />Scanner une autre carte</button>{direction && <AjouterPoints id={carte.id} nom={carte.prenom} solde={carte.points} surFait={() => void relire()} />}</div>
    </>
  );
}
