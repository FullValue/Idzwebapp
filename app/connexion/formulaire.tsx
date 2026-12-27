"use client";
import { useActionState, useState, useSyncExternalStore, useTransition } from "react";
import { autoriserAction, connexionAction } from "@/app/actions/compte";

const suivre = (f: () => void) => { window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); };
const lireLien = () => /^#appareil=([\w-]{20,100})$/.exec(window.location.hash)?.[1] ?? "";
const oublierLien = () => { window.history.replaceState(null, "", window.location.pathname); window.dispatchEvent(new Event("hashchange")); };

export function Entree({ connu }: { connu: boolean }) {
  const lien = useSyncExternalStore(suivre, lireLien, () => "");
  return lien ? <Autoriser lien={lien} /> : connu ? <CodePin /> : (
    <section className="carton">
      <h1 style={{ fontSize: 26 }}>Appareil non autorisé</h1>
      <p>Ouvre ici le lien d&apos;accès que la direction t&apos;a donné. Ensuite, il suffira du code PIN.</p>
    </section>
  );
}
/** Un bouton, pas une ouverture automatique : l'aperçu d'un lien dans une messagerie ne doit pas le consommer. */
function Autoriser({ lien }: { lien: string }) {
  const [erreur, setErreur] = useState(""), [enCours, demarrer] = useTransition();
  return (
    <section className="carton">
      <h1 style={{ fontSize: 26 }}>Autoriser cet appareil</h1>
      <p>À faire une seule fois. Ensuite, tu taperas juste le code PIN.</p>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      <button className="bt large" disabled={enCours} onClick={() => demarrer(async () => {
        const r = await autoriserAction(lien).catch(() => ({ ok: false as const, message: "Pas de connexion. Réessaie dans un instant." }));
        if (r.ok) oublierLien(); else setErreur(r.message);
      })}>{enCours ? "Un instant…" : "Autoriser"}</button>
    </section>
  );
}
function CodePin() {
  const [r, action, enCours] = useActionState(connexionAction, null);
  return (
    <form action={action} className="carton">
      <h1 style={{ fontSize: 26 }}>Carte de fidélité</h1>
      <div className="champ"><label htmlFor="pin">Code PIN</label><input id="pin" name="pin" type="password" inputMode="numeric" className="saisie geante" style={{ textAlign: "center", letterSpacing: ".3em" }} autoComplete="off" maxLength={12} autoFocus required /></div>
      {r && !r.ok && <p className="erreur" role="alert">{r.message}</p>}
      <button className="bt large" disabled={enCours}>{enCours ? "Un instant…" : "Entrer"}</button>
    </form>
  );
}
