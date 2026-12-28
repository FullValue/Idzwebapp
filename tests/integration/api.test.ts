import forge from "node-forge";
import { afterEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db";
import { ajusterPoints } from "@/lib/fidelite/cartes";
import { apercuCarte } from "@/lib/fidelite/apercu";
import { contenuPass, fabriquerPass } from "@/lib/fidelite/apple";
import { oublierLimites, vueParJeton } from "@/lib/fidelite/public";
import { POST as inscription } from "@/app/api/public/fidelite/inscription/route";
import { POST as numero } from "@/app/api/public/fidelite/numero/route";
import { GET as programme } from "@/app/api/public/fidelite/route";
import { GET as sillage } from "@/app/api/public/fidelite/route-cadeaux/route";
import { GET as carte } from "@/app/api/public/fidelite/carte/[jeton]/route";
import { GET as etatWallet } from "@/app/api/public/fidelite/carte/[jeton]/wallet/route";
import { GET as google } from "@/app/api/public/fidelite/carte/[jeton]/google/route";
import { DELETE as retirer, GET as relire, POST as ajouter } from "@/app/api/wallet/apple/v1/[...chemin]/route";
import { GET as tache } from "@/app/api/taches/fidelite/route";
import { nouvelle, personne, requete, vendeur } from "./outils";

afterEach(() => vi.unstubAllEnvs());
const ids = { passTypeId: "pass.test", teamId: "EQUIPE" };
const avec = <T>(params: T) => ({ params: Promise.resolve(params) });

describe("API publique", () => {
  it("inscription : carte rendue avec son jeton, accord seulement si la case est cochée", async () => {
    const r = await inscription(requete({ ...personne(), accordOffres: true }));
    expect(r.status).toBe(201);
    const j = await r.json();
    expect(j).toMatchObject({ statut: "creee", carte: { points: 0, accordOffres: false } });
    const s = await (await inscription(requete({ ...personne(), accord: true }))).json();
    expect(s.carte.accordOffres).toBe(true);
  });
  it("taper le téléphone ou l'e-mail d'un autre ne montre jamais sa carte", async () => {
    const c = await nouvelle();
    for (const p of [{ telephone: c.saisie.telephone }, { email: c.saisie.email }]) {
      const texte = await (await inscription(requete({ ...personne(), ...p }))).text();
      expect(JSON.parse(texte)).toEqual({ statut: "existe", emailEnvoye: false });
      for (const secret of [c.jeton, c.numero]) expect(texte).not.toContain(secret);
    }
  });
  it("jamais de téléphone, d'e-mail ni de nom de famille ; le jeton n'est pas dans le QR code", async () => {
    const c = await nouvelle({ nom: "Zebulonski" });
    const r = await carte(requete(), avec({ jeton: c.jeton }));
    const texte = await r.text();
    for (const x of ["Zebulonski", c.saisie.email, "+336", c.saisie.telephone]) expect(texte).not.toContain(x);
    expect(Buffer.from(JSON.parse(texte).qr.split(",")[1], "base64").toString()).not.toContain(c.jeton);
    expect((await carte(requete(), avec({ jeton: c.numero }))).status).toBe(404);
    expect((await carte(requete(), avec({ jeton: "x".repeat(32) }))).status).toBe(404);
  });
  it("numéro tapé : points sans identité ; inconnu ou bloqué refusé", async () => {
    const c = await nouvelle();
    expect(await (await numero(requete({ numero: ` ${c.numero.toLowerCase().replaceAll("-", " ")} ` }))).json()).toEqual({ numero: c.numero, points: 0, total: 0 });
    expect((await numero(requete({ numero: "IDZ-0000-0000" }))).status).toBe(404);
    await prisma.carte.update({ where: { id: c.id }, data: { statut: "BLOQUEE" } });
    expect((await numero(requete({ numero: c.numero }))).status).toBe(404);
  });
  it("robot, corps trop gros ou illisible : rien n'est créé", async () => {
    const avant = await prisma.carte.count();
    expect(await (await inscription(requete({ ...personne(), site_web: "x" }))).json()).toMatchObject({ statut: "existe" });
    expect((await inscription(requete({ ...personne(), prenom: "a".repeat(9000) }))).status).toBe(400);
    expect((await inscription(requete("pas du json"))).status).toBe(400);
    expect(await prisma.carte.count()).toBe(avant);
  });
  it("limite d'appels par adresse, sans la garder en clair, effacée après un jour", async () => {
    const ip = { "x-real-ip": "203.0.113.9" };
    let dernier = 0;
    for (let i = 0; i < 41; i++) dernier = (await numero(requete({ numero: "IDZ-0000-0000" }, ip))).status;
    expect(dernier).toBe(429);
    expect((await numero(requete({ numero: "IDZ-0000-0000" }, { "x-real-ip": "203.0.113.10" }))).status).toBe(404);
    expect(JSON.stringify(await prisma.compteur.findMany())).not.toContain("203.0.113");
    await prisma.compteur.updateMany({ data: { createdAt: new Date(Date.now() - 25 * 3_600_000) } });
    await oublierLimites();
    expect(await prisma.compteur.count()).toBe(0);
  });
  it("programme et dessin de progression", async () => {
    const p = await (await programme()).json();
    expect(p.paliers.map((x: { points: number }) => x.points)).toEqual([100, 250, 500, 1000]);
    vi.stubEnv("NODE_ENV", "production");
    // En ligne, sans relevé des commandes : pas de promesse de points, pas de bouton Google.
    expect(await (await programme()).json()).toMatchObject({ panier: false, wallets: { apple: "absent", google: "absent" } });
    const dessiner = (n: string) => sillage(new Request(`http://localhost/?points=${n}`));
    expect((await dessiner("120")).headers.get("content-type")).toContain("svg");
    for (const n of ["-3", "abc", "", "1.5", "99999999"]) expect((await dessiner(n)).status).toBe(400);
    expect((await google(requete(), avec({ jeton: (await nouvelle()).jeton }))).status).toBe(503);
  });
  it("tâche planifiée : refusée sans le bon secret", async () => {
    expect((await tache(requete())).status).toBe(401);
    expect((await tache(requete(undefined, { authorization: "Bearer secret-de-tesT" }))).status).toBe(401);
    expect((await tache(requete(undefined, { authorization: "Bearer secret-de-test" }))).status).toBe(200);
  });
});

describe("Apple Wallet", () => {
  const pass = async (id: string) => contenuPass((await apercuCarte({ id }))!, ids);
  it("QR code avec le numéro, jamais le jeton ; points, prochain cadeau, message qui notifie", async () => {
    const c = await nouvelle();
    await ajusterPoints(c.id, 60, "", vendeur);
    const p = await pass(c.id);
    expect(p.barcodes[0].message).toBe(c.numero);
    expect(JSON.stringify(p.barcodes)).not.toContain(c.jeton);
    expect(p.storeCard.headerFields).toHaveLength(1);
    // iOS 27 : points en haut à droite, rien sous le QR code ; le client est dans l'image.
    expect(p.posterGeneric.headerFields).toMatchObject([{ key: "points", value: 60, changeMessage: "Vous avez maintenant %@ points" }]);
    expect([...p.posterGeneric.primaryFields, ...p.posterGeneric.footerFields]).toEqual([]);
    expect(p.barcodes[0].altText).toBe(c.numero);
    const cles = [...p.storeCard.headerFields, ...p.storeCard.secondaryFields, ...p.storeCard.backFields].map((f) => f.key);
    expect(new Set(cles).size).toBe(cles.length);
    expect(p.posterGeneric.backFields).toBe(p.storeCard.backFields);
    expect(p.storeCard.secondaryFields.map((f) => f.value)).toEqual([`Lina ${c.saisie.nom}`, "40 points"]);
    expect(p.storeCard.backFields.slice(0, 1)).toMatchObject([{ key: "message", changeMessage: "%@" }]);
    expect(p.storeCard.backFields.find((f) => f.key === "prochainDos")?.value).toBe("Premier cadeau, encore 40 points");
  });
  it("dix tours d'un coup : la carte montre 10 000 points, jamais 0, avec un seul message", async () => {
    const c = await nouvelle();
    await ajusterPoints(c.id, 10_000, "", vendeur);
    const p = await pass(c.id), v = (await vueParJeton(c.jeton))!;
    expect(p.posterGeneric.headerFields[0].value).toBe(10_000);
    expect(p.storeCard.secondaryFields[1].value).toBe("100 points");
    expect(p.storeCard.backFields.find((f) => f.key === "paliers")?.value).toContain("10100 points : Premier cadeau");
    expect(v).toMatchObject({ total: 10_000, points: 0 });
    const e = await prisma.envoi.findMany({ where: { carteId: c.id, declencheur: "PALIER_ATTEINT" }, orderBy: { prevuLe: "asc" } });
    expect(e).toHaveLength(2);
    expect(e[0].message).toContain("40 cadeaux");
  });
  it("offre devant la carte dès l'envoi, 30 jours, avec son lien ; retirée si le client arrête les offres", async () => {
    const c = await nouvelle();
    const envoi = (titre: string, plus: object) => prisma.envoi.create({ data: { carteId: c.id, titre, message: "Texte.", prevuLe: new Date(), envoyeLe: new Date(), statut: "ENVOYE", cleUnique: titre, ...plus } });
    await envoi("Vieille offre", { envoyeLe: new Date(Date.now() - 31 * 86_400_000) });
    await envoi("Suivi", { declencheur: "ACHAT" });
    expect((await pass(c.id)).storeCard.secondaryFields[1].label).toBe("ENCORE");
    await envoi("-20 % ce week-end", { statut: "EN_COURS", envoyeLe: new Date(Date.now() + 1000) });
    const s = (await pass(c.id)).storeCard;
    expect(s.secondaryFields[1]).toMatchObject({ key: "offre", label: "DERNIÈRE OFFRE", value: "-20 % ce week-end" });
    expect(s.backFields[0].value).toBe("-20 % ce week-end : Texte.");
    const lien = s.backFields.find((f) => f.key === "profiter") as { value: string; attributedValue: string };
    expect(lien.value).toMatch(new RegExp(`/#offre=${c.jeton}$`));
    expect(lien.attributedValue).toMatch(/^<a href="[^"]+">/);
    expect((await vueParJeton(c.jeton))!.offre).toMatchObject({ titre: "-20 % ce week-end" });
    await prisma.carte.update({ where: { id: c.id }, data: { accordOffres: false } });
    expect((await pass(c.id)).storeCard.secondaryFields[1].label).toBe("ENCORE");
  });

  /** Certificat jetable : il prouve la fabrication, seul celui d'Apple est accepté par un iPhone. */
  const certificat = (() => {
    let pem: { cert: string; cle: string } | null = null;
    return () => {
      if (pem) return pem;
      const cles = forge.pki.rsa.generateKeyPair(2048), cert = forge.pki.createCertificate();
      cert.publicKey = cles.publicKey;
      cert.serialNumber = "01";
      cert.validity.notAfter = new Date(Date.now() + 86_400_000);
      const nom = [{ name: "commonName", value: "Pass Type ID: pass.test" }, { shortName: "OU", value: "EQUIPE" }];
      cert.setSubject(nom);
      cert.setIssuer(nom);
      cert.sign(cles.privateKey, forge.md.sha256.create());
      return (pem = { cert: forge.pki.certificateToPem(cert), cle: forge.pki.privateKeyToPem(cles.privateKey) });
    };
  })();
  const raccorder = () => {
    const c = certificat(), b64 = (s: string) => Buffer.from(s).toString("base64");
    for (const [k, v] of Object.entries({ PASS_TYPE_ID: ids.passTypeId, TEAM_ID: ids.teamId, CERTIFICAT: b64(c.cert), WWDR: b64(c.cert), CLE: b64(c.cle) })) vi.stubEnv(`APPLE_WALLET_${k}`, v);
  };
  it("fabrique un .pkpass signé, avec le bandeau en trois tailles", async () => {
    raccorder();
    const contenu = (await fabriquerPass((await nouvelle()).id))!.toString("latin1");
    for (const f of ["pass.json", "manifest.json", "signature", "strip.png", "strip@2x.png", "strip@3x.png", "logo.png", "icon.png"]) expect(contenu).toContain(f);
  });
  it("service web : ajout, liste des cartes modifiées, relecture, 304, retrait ; mauvais jeton refusé", async () => {
    raccorder();
    const c = await nouvelle();
    const cle = { authorization: `ApplePass ${c.jeton}` }, chemin = ["devices", "iphone-1", "registrations", ids.passTypeId, c.id];
    const corps = { pushToken: "ab".repeat(32) };
    expect((await ajouter(requete(corps, { authorization: `ApplePass ${"x".repeat(32)}` }), avec({ chemin }))).status).toBe(401);
    expect(await (await etatWallet(requete(), avec({ jeton: c.jeton }))).json()).toEqual({ apple: false });
    expect((await ajouter(requete(corps, cle), avec({ chemin }))).status).toBe(201);
    expect((await ajouter(requete(corps, cle), avec({ chemin }))).status).toBe(200);
    expect(await (await etatWallet(requete(), avec({ jeton: c.jeton }))).json()).toEqual({ apple: true });
    const liste = (depuis = "") => relire(new Request(`http://localhost/x${depuis}`), avec({ chemin: chemin.slice(0, 4) }));
    const l = await (await liste()).json();
    expect(l.serialNumbers).toEqual([c.id]);
    expect((await liste(`?passesUpdatedSince=${l.lastUpdated}`)).status).toBe(204);
    const lire = (h: Record<string, string> = {}) => relire(requete(undefined, { ...cle, ...h }), avec({ chemin: ["passes", ids.passTypeId, c.id] }));
    const r = await lire();
    expect(r.headers.get("content-type")).toBe("application/vnd.apple.pkpass");
    expect((await lire({ "if-modified-since": r.headers.get("last-modified")! })).status).toBe(304);
    expect((await relire(requete(), avec({ chemin: ["passes", ids.passTypeId, c.id] }))).status).toBe(401);
    expect((await retirer(requete(undefined, cle), avec({ chemin }))).status).toBe(200);
    expect(await prisma.appareilWallet.count({ where: { carteId: c.id } })).toBe(0);
  });
});
