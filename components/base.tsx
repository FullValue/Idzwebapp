"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useEffect, useId, useRef, useState, useTransition } from "react";
import type { Resultat } from "@/lib/resultat";
import { Icone } from "./icones";

/** Message court en bas de l'écran. En « popover » : visible même par-dessus une fenêtre ouverte. */
export function annoncer(texte: string, erreur = false) {
  document.querySelectorAll(".annonce").forEach((e) => e.remove());
  const e = document.createElement("div");
  e.className = "annonce";
  e.setAttribute("role", erreur ? "alert" : "status");
  if (erreur) e.dataset.erreur = "";
  e.textContent = texte;
  e.popover = "manual";
  document.body.append(e);
  e.showPopover?.();
  setTimeout(() => e.remove(), erreur ? 5500 : 3800);
}

const Erreurs = createContext<Record<string, string>>({});
type PropsChamp = { nom: string; libelle: string; aide?: string };
function Enveloppe({ nom, libelle, aide, children }: PropsChamp & { children: (p: { id: string; name: string; "aria-invalid": boolean; "aria-describedby": string }) => React.ReactNode }) {
  const id = useId(), erreur = use(Erreurs)[nom];
  return <div className="champ"><label htmlFor={id}>{libelle}</label>{children({ id, name: nom, "aria-invalid": !!erreur, "aria-describedby": `${id}a` })}<small id={`${id}a`} className={erreur ? "erreur" : undefined} hidden={!erreur && !aide}>{erreur ?? aide}</small></div>;
}
export const Champ = ({ nom, libelle, aide, className, ...p }: PropsChamp & Omit<React.ComponentProps<"input">, "name">) => <Enveloppe {...{ nom, libelle, aide }}>{(x) => <input {...x} {...p} className={`saisie ${className ?? ""}`} />}</Enveloppe>;
export const Zone = ({ nom, libelle, aide, ...p }: PropsChamp & Omit<React.ComponentProps<"textarea">, "name">) => <Enveloppe {...{ nom, libelle, aide }}>{(x) => <textarea {...x} {...p} className="saisie" />}</Enveloppe>;
export const Choix = ({ nom, libelle, aide, options, ...p }: PropsChamp & { options: Record<string, string> } & Omit<React.ComponentProps<"select">, "name">) => <Enveloppe {...{ nom, libelle, aide }}>{(x) => <select {...x} {...p} className="saisie">{Object.entries(options).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Enveloppe>;

/** Formulaire relié à une action : garde la saisie en cas d'erreur et montre l'erreur sous chaque champ. */
export function Formulaire<T>({ action, surFait, children, className }: { action: (fd: FormData) => Promise<Resultat<T>>; surFait?: (r: Resultat<T>) => void; children: (enCours: boolean) => React.ReactNode; className?: string }) {
  const [erreurs, setErreurs] = useState<Record<string, string>>({}), [enCours, demarrer] = useTransition();
  return (
    <form className={className} noValidate onSubmit={(e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      demarrer(async () => {
        const r = await action(fd).catch(() => ({ ok: false as const, message: "Pas de connexion. Réessaie dans un instant.", champs: undefined }));
        setErreurs(r.ok ? {} : (r.champs ?? {}));
        if (r.message) annoncer(r.message, !r.ok);
        if (r.ok) surFait?.(r);
      });
    }}><Erreurs value={erreurs}>{children(enCours)}</Erreurs></form>
  );
}

export function Fenetre({ bouton, titre, children }: { bouton: (ouvrir: () => void) => React.ReactNode; titre: string; children: (fermer: () => void) => React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), [ouverte, setOuverte] = useState(false), id = useId();
  const fermer = () => setOuverte(false);
  useEffect(() => {
    const d = ref.current;
    if (ouverte && !d?.open) d?.showModal();
    if (!ouverte && d?.open) d.close();
  }, [ouverte]);
  return (
    <>
      {bouton(() => setOuverte(true))}
      <dialog ref={ref} className="fen" aria-labelledby={id} onClose={fermer} onClick={(e) => { if (e.target === e.currentTarget) fermer(); }}>
        <div>
          <header><h2 id={id}>{titre}</h2><button type="button" className="bt nu rond" aria-label="Fermer" onClick={fermer}><Icone nom="fermer" /></button></header>
          {ouverte && children(fermer)}
        </div>
      </dialog>
    </>
  );
}
/** Le cas courant : une fenêtre avec un formulaire et un bouton de validation. */
export function FenetreFormulaire<T>({ bouton, titre, action, valider = "Enregistrer", vers, surFait, children }: { bouton: (ouvrir: () => void) => React.ReactNode; titre: string; action: (fd: FormData) => Promise<Resultat<T>>; valider?: string; vers?: (r: Resultat<T>) => string | null; surFait?: () => void; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <Fenetre bouton={bouton} titre={titre}>
      {(fermer) => (
        <Formulaire action={action} className="fen-form" surFait={(r) => { fermer(); surFait?.(); const u = vers?.(r); if (u) router.push(u); }}>
          {(enCours) => <><div className="contenu">{children}</div><footer><button className="bt" disabled={enCours}>{enCours ? "Un instant…" : valider}</button></footer></>}
        </Formulaire>
      )}
    </Fenetre>
  );
}
/** Bouton qui lance une action, après confirmation si `confirmer` est donné. */
export function BoutonAction({ action, confirmer, vers, children, className = "bt", disabled }: { action: () => Promise<Resultat>; confirmer?: { titre: string; texte: string; bouton: string }; vers?: string; children: React.ReactNode; className?: string; disabled?: boolean }) {
  const [enCours, demarrer] = useTransition(), router = useRouter();
  const lancer = (fermer?: () => void) => demarrer(async () => {
    const r = await action().catch(() => ({ ok: false as const, message: "Pas de connexion. Réessaie dans un instant." }));
    if (r.message) annoncer(r.message, !r.ok);
    fermer?.();
    if (r.ok && vers) router.push(vers);
  });
  const simple = (clic: () => void) => <button type="button" className={className} disabled={disabled || enCours} onClick={clic}>{children}</button>;
  if (!confirmer) return simple(() => lancer());
  return <Fenetre titre={confirmer.titre} bouton={simple}>{(fermer) => <><div className="contenu"><p>{confirmer.texte}</p></div><footer><button type="button" className="bt clair" onClick={fermer}>Annuler</button><button type="button" className="bt" disabled={enCours} onClick={() => lancer(fermer)}>{confirmer.bouton}</button></footer></>}</Fenetre>;
}
export function Copier({ texte, children }: { texte: string; children: React.ReactNode }) {
  return <button type="button" className="bt clair" onClick={() => navigator.clipboard.writeText(texte).then(() => annoncer("Lien copié."), () => annoncer("Copie impossible ici.", true))}><Icone nom="copier" />{children}</button>;
}
