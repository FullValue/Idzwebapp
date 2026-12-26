import { describe, expect, it } from "vitest";
import { chiffrer } from "@/lib/chiffrement";
import { prisma } from "@/lib/db";
import { ajusterPoints, crediterMontant, lireCarteScannee } from "@/lib/fidelite/cartes";
import { alignerCommande, depuisWebhook, etatReleve, rattacherCommande, releveFiable, releverCommandes } from "@/lib/fidelite/commandes";
import { regrouperCartes, autreCarteDuTelephone } from "@/lib/fidelite/doublons";
import { ErreurShopify, signatureValide } from "@/lib/shopify/client";
import { POST as webhook } from "@/app/api/webhooks/shopify/route";
import { createHmac } from "node:crypto";
import { commande, etat, nouvelle, vendeur } from "./outils";

const plus = (n: number) => new Date(Date.now() + n * 1000);

describe("commandes", () => {
  it("points sur les articles payés, sans la livraison ; par numéro, e-mail ou téléphone", async () => {
    const c = await nouvelle();
    await alignerCommande(commande({ numeroCarte: c.numero }));
    expect((await etat(c.id)).points).toBe(60);
    await alignerCommande(commande({ email: c.saisie.email.toUpperCase() }));
    await alignerCommande(commande({ telephone: c.saisie.telephone }));
    expect(await etat(c.id)).toMatchObject({ points: 180, cadeaux: [100] });
  });
  it("relue : rien ne change. Remboursée, annulée : les points repartent", async () => {
    const c = await nouvelle(), x = commande({ numeroCarte: c.numero, articlesCents: 12000, encaisseCents: 12500 });
    expect(await alignerCommande(x)).toBe(c.id);
    expect(await alignerCommande(x)).toBeNull();
    expect(await etat(c.id)).toMatchObject({ points: 120, cadeaux: [100] });
    await alignerCommande({ ...x, articlesCents: 8000, encaisseCents: 8500, majLe: plus(1) });
    expect(await etat(c.id)).toMatchObject({ points: 80, cadeaux: [] });
    // Remboursement en argent, sans retour d'article.
    await alignerCommande({ ...x, articlesCents: 8000, encaisseCents: 5000, majLe: plus(2) });
    expect((await etat(c.id)).points).toBe(50);
    await alignerCommande({ ...x, annulee: true, majLe: plus(3) });
    await alignerCommande({ ...x, annulee: true, majLe: plus(3) });
    expect((await etat(c.id)).points).toBe(0);
  });
  it("une version ancienne lue en retard ne redonne pas les points", async () => {
    const c = await nouvelle(), x = commande({ numeroCarte: c.numero });
    await alignerCommande({ ...x, annulee: true, majLe: plus(10) });
    expect(await alignerCommande(x)).toBeNull();
    expect((await etat(c.id)).points).toBe(0);
  });
  it("webhook et relevé au même instant : comptée une fois", async () => {
    const c = await nouvelle(), x = commande({ numeroCarte: c.numero });
    await Promise.all([alignerCommande(x), alignerCommande(x), alignerCommande(x)]);
    expect((await etat(c.id)).points).toBe(60);
  });
  it("remboursée après un retrait à la main : reste à zéro, sans nouveau mouvement à chaque lecture", async () => {
    const c = await nouvelle(), x = commande({ numeroCarte: c.numero });
    await alignerCommande(x);
    await ajusterPoints(c.id, -50, "", vendeur);
    const rendue = { ...x, annulee: true, majLe: plus(1) };
    await alignerCommande(rendue);
    const avant = await prisma.mouvementPoints.count({ where: { carteId: c.id } });
    await alignerCommande(rendue);
    expect((await etat(c.id)).points).toBe(0);
    expect(await prisma.mouvementPoints.count({ where: { carteId: c.id } })).toBe(avant);
  });
  it("aucun point : non payée, inconnue, carte bloquée, ou achat d'avant la carte reconnu par e-mail", async () => {
    const c = await nouvelle();
    expect(await alignerCommande(commande({ numeroCarte: c.numero, payee: false }))).toBeNull();
    expect(await alignerCommande(commande({ email: "inconnu@test.fr" }))).toBeNull();
    expect(await alignerCommande(commande({ email: c.saisie.email, creeLe: new Date(Date.now() - 86_400_000) }))).toBeNull();
    await prisma.carte.update({ where: { id: c.id }, data: { statut: "BLOQUEE" } });
    expect(await alignerCommande(commande({ numeroCarte: c.numero }))).toBeNull();
    expect((await etat(c.id)).points).toBe(0);
  });
});

describe("vente en boutique", () => {
  it("mode montant : la vente de la caisse n'est pas comptée une deuxième fois", async () => {
    const c = await nouvelle();
    await crediterMontant(c.id, 6000, "passage-1", vendeur);
    expect(await alignerCommande(commande({ source: "POS", email: c.saisie.email, creeLe: plus(1) }))).toBeNull();
    expect((await etat(c.id)).points).toBe(60);
  });
  it("mode caisse : le scan rattache la vente, une seule fois ; le montant à la main est refusé", async () => {
    await prisma.programme.update({ where: { id: "idz" }, data: { venteBoutique: "POS" } });
    const a = await nouvelle(), b = await nouvelle(), x = commande({ source: "POS", nom: "#2001" });
    await alignerCommande(x);
    const lue = await lireCarteScannee(a.numero);
    expect(lue).toMatchObject({ mode: "POS" });
    expect(lue.ventes.find((v) => v.id === x.id)).toMatchObject({ montantCents: 6000, nom: "#2001" });
    const r = await Promise.allSettled([rattacherCommande(a.id, x.id, vendeur), rattacherCommande(b.id, x.id, vendeur)]);
    expect(r.filter((y) => y.status === "fulfilled")).toHaveLength(1);
    expect((await etat(a.id)).points + (await etat(b.id)).points).toBe(60);
    await alignerCommande({ ...x, majLe: plus(1) });
    await alignerCommande({ ...x, annulee: true, majLe: plus(2) });
    expect((await etat(a.id)).points + (await etat(b.id)).points).toBe(0);
    await expect(crediterMontant(a.id, 6000, "passage-9", vendeur)).rejects.toThrow("caisse");
    await prisma.programme.update({ where: { id: "idz" }, data: { venteBoutique: "MONTANT" } });
  });
});

describe("Shopify", () => {
  const secret = "secret-app";
  const relier = () => prisma.boutique.upsert({ where: { id: "idz" }, create: { domaine: "test.myshopify.com", clientId: "x", secretChiffre: chiffrer(secret) }, update: {} });

  it("relevé : pages suivies, coordonnées refusées, panne reprise au passage suivant", async () => {
    const c = await nouvelle();
    await relier();
    const noeud = (id: number, montant: string) => ({ id: `gid://shopify/Order/${id}`, name: `#${id}`, sourceName: "web", createdAt: new Date().toISOString(), updatedAt: plus(id - 7000).toISOString(), cancelledAt: null, displayFinancialStatus: "PAID", customAttributes: [{ key: "Carte IDZ", value: c.numero }], currentSubtotalPriceSet: { shopMoney: { amount: montant } }, netPaymentSet: { shopMoney: { amount: montant } } });
    const pages: Record<string, unknown> = { debut: { orders: { pageInfo: { hasNextPage: true, endCursor: "p2" }, nodes: [noeud(7001, "20.00")] } }, p2: { orders: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [noeud(7002, "30.50")] } } };
    let panne = true;
    const lecteur = (async (_b: unknown, q: string, v: Record<string, unknown>) => {
      if (/email phone/.test(q)) throw new ErreurShopify("This app is not approved to access the email field.");
      if (v.apres && panne) throw new ErreurShopify("Shopify a répondu 502.");
      return pages[(v.apres as string) ?? "debut"];
    }) as Parameters<typeof releverCommandes>[0];
    expect(await releverCommandes(lecteur)).toMatchObject({ lues: 1, erreur: "Shopify a répondu 502." });
    expect(releveFiable(await etatReleve())).toBe(false);
    panne = false;
    expect(await releverCommandes(lecteur)).toMatchObject({ lues: 2, cartes: [c.id] });
    expect(releveFiable(await etatReleve())).toBe(true);
    await releverCommandes(lecteur);
    expect((await etat(c.id)).points).toBe(50);
  });
  it("webhook : signature et boutique vérifiées, puis points", async () => {
    await relier();
    const c = await nouvelle();
    const corps = JSON.stringify({ id: 880001, name: "#880", source_name: "web", created_at: new Date().toISOString(), updated_at: new Date().toISOString(), financial_status: "paid", current_subtotal_price: "50.00", total_price: "55.00", note_attributes: [{ name: "Carte IDZ", value: c.numero }] });
    const signer = (s: string) => createHmac("sha256", s).update(corps).digest("base64");
    const envoyer = (hmac: string, domaine = "test.myshopify.com") => webhook(new Request("http://localhost/", { method: "POST", body: corps, headers: { "x-shopify-hmac-sha256": hmac, "x-shopify-shop-domain": domaine, "x-shopify-topic": "orders/updated" } }));
    expect((await envoyer(signer("faux"))).status).toBe(401);
    expect((await envoyer(signer(secret), "autre.myshopify.com")).status).toBe(401);
    expect((await etat(c.id)).points).toBe(0);
    expect((await envoyer(signer(secret))).status).toBe(200);
    expect((await etat(c.id)).points).toBe(50);
    expect(signatureValide(corps, null, secret)).toBe(false);
    const rendue = depuisWebhook({ ...JSON.parse(corps), updated_at: plus(5).toISOString(), financial_status: "partially_refunded", refunds: [{ transactions: [{ kind: "refund", status: "success", amount: "25.00" }] }] });
    await alignerCommande(rendue);
    expect((await etat(c.id)).points).toBe(30);
  });
});

describe("deux cartes dans le même téléphone", () => {
  const ranger = (carteId: string, appareilId: string) => prisma.appareilWallet.create({ data: { carteId, appareilId, jetonPush: "a".repeat(64) } });
  it("réunies une seule fois ; un remboursement futur se fait sur la carte gardée", async () => {
    const a = await nouvelle(), b = await nouvelle();
    await ranger(a.id, "tel-1");
    await ranger(b.id, "tel-1");
    const x = commande({ numeroCarte: b.numero });
    await crediterMontant(a.id, 5000, "passage-a", vendeur);
    await alignerCommande(x);
    expect(await autreCarteDuTelephone(b.id)).toMatchObject({ numero: a.numero, points: 50, gardee: a.numero });
    const r = await Promise.allSettled([regrouperCartes(b.jeton), regrouperCartes(b.jeton)]);
    expect(r.filter((y) => y.status === "fulfilled")).toHaveLength(1);
    expect(await etat(a.id)).toMatchObject({ points: 110, cadeaux: [100] });
    expect((await etat(b.id)).a.carte.statut).toBe("BLOQUEE");
    await alignerCommande({ ...x, annulee: true, majLe: plus(5) });
    expect((await etat(a.id)).points).toBe(50);
  });
  it("deux cartes déjà récompensées, ou deux téléphones : rien n'est proposé", async () => {
    const a = await nouvelle(), b = await nouvelle(), d = await nouvelle();
    await ranger(a.id, "tel-2");
    await ranger(b.id, "tel-2");
    await ranger(d.id, "tel-3");
    await crediterMontant(a.id, 12000, "passage-c", vendeur);
    await crediterMontant(b.id, 12000, "passage-d", vendeur);
    expect(await autreCarteDuTelephone(a.id)).toBeNull();
    expect(await autreCarteDuTelephone(d.id)).toBeNull();
  });
});
