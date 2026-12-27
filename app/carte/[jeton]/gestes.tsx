"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { TEXTE_ACCORD } from "@/lib/marque";

type Etat = "pret" | "demo" | "absent";
/** Boutons de la carte en ligne : Wallet, Snapchat, arrêt ou reprise des offres. */
export function GestesCarte({ jeton, wallets, range, ajouter, snapchat, accord: initial, children }: { jeton: string; wallets: { apple: Etat; google: Etat }; range: boolean; ajouter: { apple: string; google: string }; snapchat: string | null; accord: boolean; children: React.ReactNode }) {
  const [accord, setAccord] = useState(initial), [info, setInfo] = useState("");
  const router = useRouter();
  // Points ajoutés en boutique : la carte ouverte se met à jour seule.
  useEffect(() => {
    const relire = () => { if (!document.hidden) router.refresh(); };
    const t = setInterval(relire, 10_000);
    document.addEventListener("visibilitychange", relire);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", relire); };
  }, [router]);
  const dire = (corps: object) => fetch("/api/public/fidelite/evenement", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jeton, ...corps }), keepalive: true });
  const bouton = (t: "apple" | "google", nom: string) => wallets[t] === "absent" ? null : wallets[t] === "pret" ? <a className="principal" href={ajouter[t]}>Ajouter à {nom} Wallet</a> : <button className="principal" onClick={() => setInfo(`Essai local : le bouton marchera dès que le compte ${nom} sera relié.`)}>Ajouter à {nom} Wallet</button>;
  const changer = async () => {
    const r = await dire({ type: "offres", accord: !accord }).catch(() => null);
    if (!r?.ok) return setInfo("Cela n'a pas abouti. Réessayez dans un instant.");
    setAccord(!accord);
    setInfo(accord ? "C'est noté : vous ne recevrez plus d'offres." : "C'est noté : vous recevrez les offres.");
  };
  return (
    <>
      <div className="gestes">{range ? <p className="note">Votre carte est dans Apple Wallet.</p> : bouton("apple", "Apple")}{bouton("google", "Google")}{snapchat && <a className="principal snap" href={snapchat} target="_blank" rel="noopener" onClick={() => void dire({ type: "snapchat" }).catch(() => {})}>Nous suivre sur Snapchat</a>}</div>
      {children}
      <section className="offres"><h2>Offres et nouveautés</h2><p>{accord ? "Vous recevez les offres IDZ Fragrances." : `« ${TEXTE_ACCORD} »`}</p><button onClick={changer}>{accord ? "Ne plus recevoir les offres" : "J'accepte de les recevoir"}</button></section>
      <p className="note" role="status" hidden={!info}>{info}</p>
    </>
  );
}
