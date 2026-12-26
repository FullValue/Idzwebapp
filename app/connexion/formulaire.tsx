"use client";
import { useActionState } from "react";
import { connexionAction } from "@/app/actions/compte";

export function FormulaireConnexion() {
  const [r, action, enCours] = useActionState(connexionAction, null);
  return (
    <form action={action}>
      <h1 style={{ fontSize: 26 }}>Carte de fidélité</h1>
      <div className="champ"><label htmlFor="email"><span>E-mail</span></label><input id="email" name="email" type="email" className="saisie" autoComplete="username" autoCapitalize="off" required /></div>
      <div className="champ"><label htmlFor="mdp"><span>Mot de passe</span></label><input id="mdp" name="motDePasse" type="password" className="saisie" autoComplete="current-password" required /></div>
      {r && !r.ok && <p className="erreur" role="alert">{r.message}</p>}
      <button className="bt large" disabled={enCours}>{enCours ? "Un instant…" : "Se connecter"}</button>
    </form>
  );
}
