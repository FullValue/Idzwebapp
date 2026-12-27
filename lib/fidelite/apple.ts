import http2 from "node:http2";
import { PKPass } from "passkit-generator";
import { prisma } from "@/lib/db";
import { dateCourte, pluriel } from "@/lib/format";
import { MARQUE } from "@/lib/marque";
import { apercuCarte, type ApercuCarte } from "./apercu";
import { configApple, lienCarte, lienSite, urlPublique } from "./config";
import { affichePng, bandePng } from "./dessins";
import { IMAGES_WALLET } from "./images-wallet";

const html = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Lien cliquable au dos. `value` : adresse simple, pour les versions sans `attributedValue`. */
const champLien = (key: string, label: string, texte: string, url: string) => ({ key, label, value: url, attributedValue: `<a href="${html(url)}">${html(texte)}</a>` });

/** Ligne sous le bandeau. La dernière offre passe devant : au clic sur une notification, l'iPhone ouvre toujours la carte. */
const ligneInfos = (a: ApercuCarte) => a.offre ? [{ key: "offre", label: "DERNIÈRE OFFRE", value: a.offre.titre }] : [
  { key: "prochain", label: "PROCHAIN CADEAU", value: a.prochain ? a.prochain.palier.libelle : "Parcours terminé" },
  ...(a.prochain ? [{ key: "manquants", label: "ENCORE", value: pluriel(a.prochain.manquants, "point"), textAlignment: "PKTextAlignmentRight" }] : []),
];

/** Contenu de la carte, séparé de la signature pour être vérifiable sans certificat. */
export function contenuPass(a: ApercuCarte, ids: { passTypeId: string; teamId: string }) {
  const [dernier, ...suite] = a.carte.envois;
  const anciens = suite.slice(0, 4);
  const reste = a.prochain && `${a.prochain.palier.libelle}, encore ${pluriel(a.prochain.manquants, "point")}`;
  const nomEntier = `${a.carte.prenom} ${a.carte.nom}`.trim();
  const https = urlPublique().startsWith("https://");
  const client = [{ key: "nom", label: "CLIENT", value: nomEntier.length > 16 ? a.carte.prenom : nomEntier }];
  const dos = [
    // Ce champ change : l'iPhone affiche son texte sur l'écran verrouillé.
    { key: "message", label: "Dernier message", value: dernier ? `${dernier.titre} : ${dernier.message}` : `Bienvenue chez ${MARQUE.nom}.`, changeMessage: "%@" },
    { key: "points", label: "Vos points", value: a.points, changeMessage: "Vous avez maintenant %@ points" },
    ...(a.offre ? [champLien("profiter", "En profiter", "Voir l'offre et en profiter", lienSite(a.carte.jeton, "offre"))] : []),
    ...(anciens.length ? [{ key: "anciens", label: "Messages précédents", value: anciens.map((e) => `• ${e.titre} : ${e.message}`).join("\n\n") }] : []),
    ...(reste ? [{ key: "prochainDos", label: "Prochain cadeau", value: reste }] : []),
    { key: "cadeaux", label: "Cadeaux à récupérer", value: a.disponibles.map((r) => `• ${r.libelle}`).join("\n") || "Aucun pour le moment" },
    { key: "paliers", label: "Vos cadeaux", value: a.paliers.map((p) => `${p.points} points : ${p.libelle}`).join("\n") },
    champLien("site", "Mes points sur le site", "Ouvrir le site IDZ", lienSite(a.carte.jeton)),
    champLien("lien", "Ma carte en ligne", "Ouvrir ma carte", lienCarte(a.carte.jeton)),
    ...(a.programme.lienSnapchat ? [champLien("snapchat", "Snapchat", "Suivre IDZ Fragrances", a.programme.lienSnapchat)] : []),
    { key: "client", label: "Client", value: `${a.carte.prenom} ${a.carte.nom}` },
    { key: "depuis", label: "Client depuis le", value: dateCourte(a.carte.createdAt) },
  ];
  return {
    formatVersion: 1,
    passTypeIdentifier: ids.passTypeId,
    teamIdentifier: ids.teamId,
    organizationName: MARQUE.nom,
    description: `Carte de fidélité ${MARQUE.nom}`,
    serialNumber: a.carte.id,
    authenticationToken: a.carte.jeton,
    // Apple n'accepte qu'une adresse https : en local, la carte ne se met pas à jour seule.
    ...(https ? { webServiceURL: `${urlPublique()}/api/wallet/apple` } : {}),
    backgroundColor: "rgb(0, 0, 0)",
    foregroundColor: "rgb(233, 196, 154)",
    labelColor: "rgb(255, 255, 255)",
    suppressStripShine: true,
    voided: a.carte.statut !== "ACTIVE",
    barcodes: [{ format: "PKBarcodeFormatQR", message: a.carte.numero, messageEncoding: "iso-8859-1", altText: a.carte.numero }],
    // iOS 27 et après : image sur toute la carte, avec la ligne d'infos ; le numéro est écrit en doré sous le QR code.
    posterGeneric: {
      headerFields: client,
      // Rien entre le QR code et la dernière ligne : le numéro est tout en bas et le QR code descend.
      primaryFields: [],
      footerFields: [{ key: "numero", value: a.carte.numero, textAlignment: "PKTextAlignmentCenter" }],
      backFields: dos,
    },
    // iPhone plus anciens : même disposition, mais Apple écrit le numéro en noir dans le cadre du QR code.
    storeCard: {
      headerFields: client,
      primaryFields: [],
      secondaryFields: ligneInfos(a),
      auxiliaryFields: [],
      backFields: dos,
    },
  };
}

export async function fabriquerPass(carteId: string): Promise<Buffer | null> {
  const c = configApple();
  const a = c && (await apercuCarte({ id: carteId }));
  if (!c || !a) return null;
  const [x1, x2, x3] = await Promise.all([375, 750, 1125].map((l) => bandePng(a.paliers, a.points, l)));
  const [a1, a2, a3] = await Promise.all([1, 2, 3].map((e) => affichePng(a.paliers, a.points, ligneInfos(a), e)));
  const images = Object.fromEntries(Object.entries(IMAGES_WALLET).map(([n, b]) => [n, Buffer.from(b, "base64")]));
  return new PKPass(
    { "strip.png": x1, "strip@2x.png": x2, "strip@3x.png": x3, "artwork.png": a1, "artwork@2x.png": a2, "artwork@3x.png": a3, ...images, "pass.json": Buffer.from(JSON.stringify(contenuPass(a, c))) },
    { wwdr: c.wwdr, signerCert: c.certificat, signerKey: c.cle, signerKeyPassphrase: c.motDePasse },
  ).getAsBuffer();
}

const LOT = 200;
/** Prévient les iPhone que la carte a changé : ils viennent la relire. Un appareil qui a retiré la carte est oublié. */
export async function notifierApple(appareils: { id: string; jetonPush: string }[]): Promise<number> {
  const c = configApple();
  if (!c || !appareils.length) return 0;
  if (appareils.length > LOT) {
    let n = 0;
    for (let i = 0; i < appareils.length; i += LOT) n += await notifierApple(appareils.slice(i, i + LOT));
    return n;
  }
  const session = http2.connect("https://api.push.apple.com", { cert: c.certificat, key: c.cle, passphrase: c.motDePasse });
  // Une seule écoute : sans elle, une panne réseau arrêterait le serveur.
  const panne = new Promise<never>((_, ko) => session.once("error", ko));
  panne.catch(() => {});
  try {
    const statuts = await Promise.race([panne, Promise.all(appareils.map((a) => new Promise<number>((ok, ko) => {
      const req = session.request({ ":method": "POST", ":path": `/3/device/${a.jetonPush}`, "apns-topic": c.passTypeId, "apns-push-type": "alert", "apns-priority": "10" });
      req.setTimeout(10_000, () => { req.close(); ko(new Error("délai dépassé")); });
      req.on("response", (h) => ok(Number(h[":status"])));
      req.on("error", ko);
      req.resume();
      req.end("{}");
    })))]);
    const partis = appareils.filter((_, i) => statuts[i] === 410);
    if (partis.length) await prisma.appareilWallet.deleteMany({ where: { id: { in: partis.map((p) => p.id) } } });
    const refus = statuts.filter((s) => s !== 200 && s !== 410);
    if (refus.length === statuts.length) throw new Error(`Apple a répondu ${refus[0]}`);
    return statuts.filter((s) => s === 200).length;
  } finally {
    session.close();
  }
}
