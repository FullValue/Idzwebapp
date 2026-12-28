import { normaliserTelephone } from "./parcours";

/** Vérification volontairement simple : un numéro bien formé, pas une suite tapée au hasard (06 00 00 00 00). */
export function telephoneCoherent(brut: string): string | null {
  const n = normaliserTelephone(brut);
  return n && !/(\d)\1{7}$/.test(n) ? n : null;
}

/** Domaines mal tapés les plus courants. */
const FAUTES: Record<string, string> = {
  ...Object.fromEntries(["gmial.com", "gmai.com", "gmal.com", "gamil.com", "gnail.com", "gmail.fr", "gmail.co", "gmail.cm", "gmaill.com", "gmeil.com"].map((d) => [d, "gmail.com"])),
  ...Object.fromEntries(["hotmial.com", "hotmai.com", "hotmal.com", "hotmil.com", "hotmaill.com"].map((d) => [d, "hotmail.com"])), "hotmial.fr": "hotmail.fr", "hotmal.fr": "hotmail.fr", "hotmai.fr": "hotmail.fr",
  "outlok.com": "outlook.com", "outloo.com": "outlook.com", "outlok.fr": "outlook.fr", "yaho.com": "yahoo.com", "yahou.com": "yahoo.com", "yaho.fr": "yahoo.fr", "yahou.fr": "yahoo.fr",
  "iclou.com": "icloud.com", "icloud.fr": "icloud.com", "icoud.com": "icloud.com", "orang.fr": "orange.fr", "orange.com.fr": "orange.fr", "wanado.fr": "wanadoo.fr", "lapost.net": "laposte.net", "laposte.com": "laposte.net", "fre.fr": "free.fr",
};

/** Message d'erreur si l'adresse est mal écrite, ou null. */
export function fauteEmail(email: string): string | null {
  const [, local, domaine] = /^([^\s@<>"(),;:]+)@([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,})$/.exec(email) ?? [];
  if (!local || email.length > 160 || /^\.|\.\.|\.$/.test(local) || domaine.includes("..")) return "Adresse e-mail invalide.";
  const corrige = FAUTES[domaine] ?? (domaine.endsWith(".con") ? domaine.replace(/\.con$/, ".com") : null);
  return corrige ? `Vouliez-vous écrire ${local}@${corrige} ?` : null;
}
