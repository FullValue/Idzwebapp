import { createHmac } from "node:crypto";
import QRCode from "qrcode";
import { estDoublon, prisma } from "@/lib/db";
import { MARQUE, TEXTE_ACCORD } from "@/lib/marque";
import { apercuCarte, type ApercuCarte } from "./apercu";
import { lireProgramme } from "./cartes";
import { etatReleve, releveFiable } from "./commandes";
import { configApple, configGoogle, etatWallet, lienCarte, lienSite, urlPublique } from "./config";
import { bandeSignature, dessinCadeau, noeud, paquet, TEINTES } from "./dessins";
import { autreCarteDuTelephone } from "./doublons";
import { lireNumero, remiseAuChoix, solde } from "./parcours";

/** API lue par le site. Elle ne rend jamais téléphone, e-mail ni nom de famille. */
export const ENTETES = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store",
};
export const json = (corps: unknown, status = 200) => Response.json(corps, { status, headers: ENTETES });
export const preflight = () => new Response(null, { status: 204, headers: ENTETES });
export const jetonValide = (j: unknown): j is string => typeof j === "string" && /^[\w-]{20,64}$/.test(j);

const TAILLE_MAX = 8192;
/** Corps JSON de 8 Ko au plus, ou null. La lecture s'arrête dès que la limite est passée. */
export async function lireCorps(req: Request): Promise<Record<string, unknown> | null> {
  if (Number(req.headers.get("content-length") ?? 0) > TAILLE_MAX || !req.body) return null;
  const morceaux: Uint8Array[] = [];
  let taille = 0;
  const lecteur = req.body.getReader();
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    taille += value.length;
    if (taille > TAILLE_MAX) {
      await lecteur.cancel();
      return null;
    }
    morceaux.push(value);
  }
  try {
    const o = JSON.parse(Buffer.concat(morceaux).toString("utf8")) as unknown;
    return o && typeof o === "object" && !Array.isArray(o) ? (o as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Limite d'appels comptée en base. `qui` n'est jamais gardé en clair : seule une empreinte l'est, effacée après un jour. */
export async function depasse(qui: string, type: string, max: number, minutes: number): Promise<boolean> {
  const empreinte = createHmac("sha256", process.env.CHIFFREMENT_CLE || "local").update(qui).digest("hex").slice(0, 24);
  const cle = `${type}:${Math.floor(Date.now() / (minutes * 60_000))}:${empreinte}`;
  const compter = () => prisma.compteur.upsert({ where: { cle }, create: { cle, valeur: 1 }, update: { valeur: { increment: 1 } } });
  const c = await compter().catch((e) => { if (estDoublon(e)) return compter(); throw e; });
  return c.valeur > max;
}
export const adresseIp = (h: Headers) => h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
export const depasseLimite = (req: Request, type: string, max: number, minutes = 60) => depasse(adresseIp(req.headers), type, max, minutes);
export const oublierLimites = () => prisma.compteur.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 86_400_000) } } });

export async function programmePublic() {
  const p = await lireProgramme();
  return {
    ouvert: p.actif, nom: p.nom, titre: p.banniereTitre, texte: p.banniereTexte, pointsParEuro: p.pointsParEuro, bonusBienvenue: p.bonusBienvenue, snapchat: p.lienSnapchat,
    accord: TEXTE_ACCORD, attribut: MARQUE.attributCommande, prefixe: MARQUE.prefixe,
    demo: process.env.NODE_ENV !== "production",
    wallets: { apple: etatWallet(!!configApple()), google: etatWallet(!!configGoogle()) },
    // Tant que les commandes ne sont pas relevées, le panier ne promet rien.
    panier: process.env.NODE_ENV !== "production" || releveFiable(await etatReleve()),
    paliers: p.paliers.map((x) => ({ points: x.points, libelle: x.libelle, description: x.description, ou: remiseAuChoix(x), icone: x.icone, dessin: dessinCadeau(x.icone, `p${x.points}`) })),
    scene: { teintes: TEINTES, prochain: paquet("cible"), ferme: paquet("avenir"), ouvert: paquet("pris"), noeud: noeud("or"), objets: ["FLACON", "ECHANTILLONS", "MYSTERE"].map((x, i) => dessinCadeau(x, `o${i}`)) },
  };
}

export async function qrSvg(numero: string) {
  const svg = await QRCode.toString(numero, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0F0E0D", light: "#FFFFFF" } });
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

export async function vueCarte(a: ApercuCarte) {
  const base = `${urlPublique()}/api/public/fidelite/carte/${a.carte.jeton}`;
  const dansApple = a.carte._count.appareils > 0;
  return {
    numero: a.carte.numero, prenom: a.carte.prenom, active: a.carte.statut === "ACTIVE", points: a.points, total: a.total, tour: a.carte.tour, pointsParEuro: a.programme.pointsParEuro,
    prochain: a.prochain && { libelle: a.prochain.palier.libelle, points: a.prochain.palier.points, manquants: a.prochain.manquants },
    paliers: a.paliers.map((p) => ({ points: p.points, seuil: a.base + p.points, libelle: p.libelle, description: p.description, ou: remiseAuChoix(p), icone: p.icone, dessin: dessinCadeau(p.icone, `v${p.points}`), atteint: p.points <= a.points })),
    cadeaux: a.disponibles.map((d) => ({ libelle: d.libelle, ou: remiseAuChoix(d), dessin: dessinCadeau(d.icone, `d${d.id}`) })),
    offre: a.offre && { id: a.offre.id, titre: a.offre.titre, message: a.offre.message },
    messages: a.carte.envois.map((e) => ({ titre: e.titre, message: e.message, le: e.envoyeLe?.toISOString() ?? null })),
    historique: a.carte.mouvements.map((m) => ({ libelle: m.libelle, points: m.points, le: m.createdAt.toISOString() })),
    accordOffres: a.carte.accordOffres,
    sillage: bandeSignature(a.paliers, a.points),
    qr: await qrSvg(a.carte.numero),
    lien: lienCarte(a.carte.jeton), site: lienSite(a.carte.jeton), snapchat: a.programme.lienSnapchat,
    wallets: { apple: etatWallet(!!configApple()), google: etatWallet(!!configGoogle()) },
    // Prouvé par l'iPhone : il s'inscrit au service Wallet dès que la carte est ajoutée.
    dansWallet: { apple: dansApple },
    autreCarte: dansApple ? await autreCarteDuTelephone(a.carte.id) : null,
    ajouter: { apple: `${base}/apple`, google: `${base}/google` },
  };
}
export type VueCarte = Awaited<ReturnType<typeof vueCarte>>;

export async function vueParJeton(jeton: unknown) {
  const a = jetonValide(jeton) ? await apercuCarte({ jeton }) : null;
  return a && vueCarte(a);
}
/** Numéro tapé dans le panier : ses points, jamais l'identité. */
export async function vueParNumero(brut: string) {
  const numero = lireNumero(brut);
  const c = numero && (await prisma.carte.findUnique({ where: { numero } }));
  return c && c.statut === "ACTIVE" ? { numero: c.numero, points: solde(c), total: c.pointsTotal } : null;
}
