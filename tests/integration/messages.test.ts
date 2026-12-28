import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { ajusterPoints, crediterMontant, lireProgramme, panierRempli } from "@/lib/fidelite/cartes";
import { clientsNotifiables, detecterInactifs, traiterFile } from "@/lib/fidelite/messages";
import { POST as evenement } from "@/app/api/public/fidelite/evenement/route";
import type { Segment } from "@/lib/fidelite/domaine";
import { nouvelle, requete, vendeur } from "./outils";

const JOUR = 86_400_000;
const vise = async (segment: Segment, id: string) => (await clientsNotifiables()).some((x) => x.id === id && x.joignable && x.segments.includes(segment));
const midi = new Date("2026-06-10T10:00:00Z"), nuit = new Date("2026-06-10T22:00:00Z");
const envois = (carteId: string, declencheur?: string) => prisma.envoi.findMany({ where: { carteId, declencheur }, orderBy: { createdAt: "asc" } });
const campagne = (carteId: string, cle: string) => prisma.envoi.create({ data: { carte: { connect: { id: carteId } }, titre: "Offre", message: "Texte.", prevuLe: new Date(0), cleUnique: cle, campagne: { create: { titre: "Offre", message: "Texte.", segment: "TOUS", auteurNom: "Test" } } } });

describe("file des messages", () => {
  it("textes complétés ; sans accord, le suivi et les rappels partent, aucune offre", async () => {
    const c = await nouvelle({ accordOffres: false });
    await crediterMontant(c.id, 8000, "passage-1", vendeur);
    await traiterFile({ carteId: c.id });
    const e = await envois(c.id);
    expect(e.map((x) => `${x.declencheur} ${x.statut}`).sort()).toEqual(["ACHAT ENVOYE", "INSCRIPTION ENVOYE", "PROCHE_PALIER PREVU"]);
    expect(e.find((x) => x.declencheur === "ACHAT")).toMatchObject({ titre: "+80 points", message: "Merci Lina ! Vous avez 80 points. Plus que 20 avant : Premier cadeau." });
  });
  it("deux passages au même instant n'envoient qu'une fois", async () => {
    const c = await nouvelle();
    const [a, b] = await Promise.all([traiterFile({ carteId: c.id }), traiterFile({ carteId: c.id })]);
    expect(a.envoyes + b.envoyes).toBe(1);
  });
  it("envoi interrompu : signalé, jamais renvoyé", async () => {
    const c = await nouvelle();
    await prisma.envoi.updateMany({ where: { carteId: c.id }, data: { statut: "EN_COURS", envoyeLe: new Date(Date.now() - 20 * 60_000) } });
    await traiterFile({ carteId: c.id });
    expect((await envois(c.id))[0]).toMatchObject({ statut: "ECHEC", erreur: "Envoi interrompu" });
  });
  it("cadeau débloqué, puis rappel 14 jours après ; plus de rappel une fois le cadeau retiré", async () => {
    const c = await nouvelle();
    await ajusterPoints(c.id, 100, "", vendeur);
    const e = await envois(c.id, "PALIER_ATTEINT");
    expect(e).toHaveLength(2);
    const delais = e.map((x) => Math.round((x.prevuLe.getTime() - x.createdAt.getTime()) / JOUR) + 0).sort((a, b) => a - b);
    expect(delais).toEqual([0, 14]);
    await ajusterPoints(c.id, -20, "", vendeur);
    expect((await envois(c.id, "PALIER_ATTEINT")).every((x) => x.statut === "ANNULE")).toBe(true);
  });
  it("bientôt un cadeau : 30 points au plus", async () => {
    const loin = await nouvelle(), pres = await nouvelle();
    await ajusterPoints(loin.id, 69, "", vendeur);
    await ajusterPoints(pres.id, 70, "", vendeur);
    expect(await envois(loin.id, "PROCHE_PALIER")).toHaveLength(0);
    expect(await envois(pres.id, "PROCHE_PALIER")).toHaveLength(1);
  });
});

describe("rappels du programme", () => {
  it("palier atteint : le cadeau et sa remise au choix, pour le prochain achat", async () => {
    await lireProgramme();
    const p = await prisma.palier.findFirstOrThrow({ where: { points: 100 } });
    await prisma.palier.update({ where: { id: p.id }, data: { remise: 5, remiseDes: 100 } });
    try {
      const c = await nouvelle({ accordOffres: false });
      await crediterMontant(c.id, 12_000, "palier-1", vendeur);
      await traiterFile({ carteId: c.id });
      expect((await envois(c.id, "PALIER_ATTEINT")).find((x) => x.statut === "ENVOYE")?.message).toBe("Bravo Lina ! À votre prochain achat, profitez de votre cadeau : Premier cadeau. Ou, au choix : -5\u00a0% dès 100\u00a0€ d'achat.");
    } finally { await prisma.palier.update({ where: { id: p.id }, data: { remise: null, remiseDes: null } }); }
  });
  it("entre deux cadeaux : 7 jours après le dernier achat, même sans accord aux offres ; pas en double ; arrêté si le client arrête tout", async () => {
    const c = await nouvelle({ accordOffres: false });
    await crediterMontant(c.id, 2000, "passage-entre-1", vendeur);
    await crediterMontant(c.id, 2000, "passage-entre-2", vendeur);
    const e = await envois(c.id, "ENTRE_PALIERS");
    expect(e.map((x) => x.statut)).toEqual(["ANNULE", "PREVU"]);
    expect(Math.round((e[1].prevuLe.getTime() - Date.now()) / JOUR)).toBe(7);
    await traiterFile({ carteId: c.id, forcer: true });
    expect((await envois(c.id, "ENTRE_PALIERS"))[1]).toMatchObject({ statut: "ENVOYE", titre: "Plus que 60 points" });
    // À moins de 30 points du cadeau : « bientôt un cadeau » suffit.
    await crediterMontant(c.id, 4000, "passage-entre-3", vendeur);
    expect(await envois(c.id, "ENTRE_PALIERS")).toHaveLength(2);
    expect(await envois(c.id, "PROCHE_PALIER")).toHaveLength(1);
    await prisma.carte.update({ where: { id: c.id }, data: { arretLe: new Date() } });
    await traiterFile({ carteId: c.id, forcer: true });
    expect((await envois(c.id, "PROCHE_PALIER"))[0].statut).toBe("ANNULE");
  });
});

describe("relances commerciales", () => {
  it("de 9 h à 20 h seulement, campagnes comprises", async () => {
    const c = await nouvelle();
    await traiterFile({ carteId: c.id });
    const e = await campagne(c.id, "nuit-1");
    expect(await traiterFile({ carteId: c.id, maintenant: nuit })).toMatchObject({ envoyes: 0, reportes: 1 });
    expect((await prisma.envoi.findUniqueOrThrow({ where: { id: e.id } })).statut).toBe("PREVU");
    expect(await traiterFile({ carteId: c.id, maintenant: midi })).toMatchObject({ envoyes: 1 });
  });
  it("panier : une par jour, trois heures après, annulée par un achat", async () => {
    const c = await nouvelle();
    expect(await panierRempli(c.jeton)).toBe(true);
    await panierRempli(c.jeton);
    expect(await panierRempli("x".repeat(32))).toBe(false);
    const p = await envois(c.id, "PANIER_SITE");
    expect(p).toHaveLength(1);
    expect(Math.round((p[0].prevuLe.getTime() - Date.now()) / 60_000)).toBe(180);
    await crediterMontant(c.id, 5000, "passage-p", vendeur);
    expect((await envois(c.id, "PANIER_SITE"))[0].statut).toBe("ANNULE");
  });
  it("60 jours sans achat : une relance par période", async () => {
    const c = await nouvelle(), recent = await nouvelle();
    await prisma.carte.update({ where: { id: c.id }, data: { dernierAchatLe: new Date(Date.now() - 61 * JOUR) } });
    await prisma.carte.update({ where: { id: recent.id }, data: { dernierAchatLe: new Date(Date.now() - 59 * JOUR) } });
    await detecterInactifs();
    await detecterInactifs();
    expect(await envois(c.id, "INACTIVITE")).toHaveLength(1);
    expect(await envois(recent.id, "INACTIVITE")).toHaveLength(0);
  });
  it("offres arrêtées par le client : la file est vidée, il sort des groupes, le suivi continue", async () => {
    const c = await nouvelle();
    await traiterFile({ carteId: c.id });
    await campagne(c.id, "arret-1");
    await panierRempli(c.jeton);
    expect(await vise("TOUS", c.id)).toBe(true);
    expect((await evenement(requete({ jeton: c.jeton, type: "offres", accord: false }))).status).toBe(200);
    expect(await vise("TOUS", c.id)).toBe(false);
    // Glissée juste après l'arrêt : annulée au moment de l'envoi.
    await campagne(c.id, "arret-2");
    expect(await traiterFile({ carteId: c.id, maintenant: midi })).toMatchObject({ envoyes: 0, annules: 1 });
    await crediterMontant(c.id, 2000, "passage-s", vendeur);
    expect(await traiterFile({ carteId: c.id })).toMatchObject({ envoyes: 1 });
    expect(await prisma.carte.findUniqueOrThrow({ where: { id: c.id } })).toMatchObject({ accordOffres: false, arretLe: expect.any(Date) });
    await evenement(requete({ jeton: c.jeton, type: "offres", accord: true }));
    expect(await prisma.carte.findUniqueOrThrow({ where: { id: c.id } })).toMatchObject({ accordOffres: true, accordOrigine: "CARTE", arretLe: null });
  });
  it("groupes", async () => {
    const cadeau = await nouvelle(), pres = await nouvelle(), bloquee = await nouvelle();
    await ajusterPoints(cadeau.id, 110, "", vendeur);
    await ajusterPoints(pres.id, 51, "", vendeur);
    await prisma.carte.update({ where: { id: bloquee.id }, data: { statut: "BLOQUEE" } });
    const dans = vise;
    expect(await dans("CADEAU_DISPONIBLE", cadeau.id)).toBe(true);
    expect(await dans("PROCHES", pres.id)).toBe(true);
    expect(await dans("PROCHES", cadeau.id)).toBe(false);
    expect(await dans("SANS_ACHAT", pres.id)).toBe(true);
    expect(await dans("TOUS", bloquee.id)).toBe(false);
  });
});
