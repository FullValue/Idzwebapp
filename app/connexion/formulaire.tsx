"use client";
import { useActionState } from "react";
import { connexionAction } from "@/app/actions/compte";

export function FormulaireConnexion() {
  const [r, action, enCours] = useActionState(connexionAction, null);
  return (
    <form action={action}>
      <h1 style={{ fontSize: 26 }}>Carte de fidélité</h1>
      <div className="champ"><label htmlFor="pin">Code PIN</label><input id="pin" name="pin" type="password" inputMode="numeric" className="saisie geante" style={{ textAlign: "center", letterSpacing: ".3em" }} autoComplete="off" maxLength={12} autoFocus required /></div>
      {r && !r.ok && <p className="erreur" role="alert">{r.message}</p>}
      <button className="bt large" disabled={enCours}>{enCours ? "Un instant…" : "Entrer"}</button>
    </form>
  );
}
