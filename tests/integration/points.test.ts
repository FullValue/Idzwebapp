import { remiseAuChoix } from "@/lib/fidelite/parcours";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { ajusterPoints, crediterMontant, inscrire, lireCarteScannee, lireProgramme, remettreRecompense } from "@/lib/fidelite/cartes";
import { etat, nouvelle, personne, vendeur } from "./outils";

describe("inscription", () => {
  it("deux premières visites au même instant créent un seul programme", async () => {
    await Promise.all([lireProgramme(), lireProgramme(), lireProgramme()]);
    expect(await prisma.palier.count()).toBe(4);
    expect(await prisma.scenario.count()).toBe(7);
  });
  it("numéro et jeton distincts, accord daté avec sa phrase, ou rien", async () => {
    const oui = await etat((await nouvelle()).id), non = await etat((await nouvelle({ accordOffres: false })).id);
    expect(oui.a.carte.numero).toMatch(/^IDZ-/);
    expect(oui.a.carte.jeton).toHaveLength(32);
    expect(oui.a.carte).toMatchObject({ accordOffres: true, accordLe: expect.any(Date), accordOrigine: "SITE", accordTexte: expect.stringContaining("offres") });
    expect(non.a.carte).toMatchObject({ accordOffres: false, accordLe: null, accordTexte: null });
  });
  it("une carte par téléphone et par e-mail, même en simultané", async () => {
    const c = await nouvelle();
    expect(await inscrire({ ...personne(), telephone: c.saisie.telephone.replaceAll(" ", "") })).toMatchObject({ statut: "existe", carteId: c.id });
    expect(await inscrire({ ...personne(), email: c.saisie.email.toUpperCase() })).toMatchObject({ statut: "existe", carteId: c.id });
    const p = personne(), r = await Promise.all([inscrire(p), inscrire(p), inscrire(p)]);
    expect(new Set(r.map((x) => x.carteId)).size).toBe(1);
    expect(r.filter((x) => x.statut === "creee")).toHaveLength(1);
  });
  it("saisie invalide refusée champ par champ", async () => {
    await expect(inscrire({ prenom: "", nom: "<b>", telephone: "12", email: "x", accordOffres: false })).rejects.toMatchObject({ champs: { prenom: expect.any(String), nom: expect.any(String), telephone: expect.any(String), email: expect.any(String) } });
  });
  it("points de bienvenue si le réglage le demande", async () => {
    await prisma.programme.update({ where: { id: "idz" }, data: { bonusBienvenue: 20 } });
    expect((await etat((await nouvelle()).id)).points).toBe(20);
    await prisma.programme.update({ where: { id: "idz" }, data: { bonusBienvenue: 0 } });
  });
});

describe("achats au scan", () => {
  it("45,90 € donnent 45 points ; un double clic n'en donne pas 90", async () => {
    const c = await nouvelle();
    const r = await Promise.allSettled([crediterMontant(c.id, 4590, "passage-1", vendeur), crediterMontant(c.id, 4590, "passage-1", vendeur)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((await etat(c.id)).points).toBe(45);
    await crediterMontant(c.id, 4590, "passage-2", vendeur);
    expect((await etat(c.id)).points).toBe(90);
  });
  it("dix achats au même instant : aucun point perdu, chaque cadeau débloqué une fois", async () => {
    const c = await nouvelle();
    await Promise.all(Array.from({ length: 10 }, (_, i) => crediterMontant(c.id, 3000, `rafale-${i}`, vendeur)));
    expect(await etat(c.id)).toMatchObject({ points: 300, cadeaux: [100, 250] });
  });
  it("montant nul, faux ou trop grand refusé", async () => {
    const c = await nouvelle();
    for (const m of [null, 0, -1, 50, 600_000]) await expect(crediterMontant(c.id, m, "passage-x", vendeur)).rejects.toThrow();
  });
  it("carte bloquée : ne gagne rien et ne se scanne pas", async () => {
    const c = await nouvelle();
    await prisma.carte.update({ where: { id: c.id }, data: { statut: "BLOQUEE" } });
    await expect(crediterMontant(c.id, 4590, "passage-3", vendeur)).rejects.toThrow("bloquée");
    await expect(ajusterPoints(c.id, 10, "", vendeur)).rejects.toThrow("bloquée");
    await expect(lireCarteScannee(c.numero)).rejects.toThrow("bloquée");
    expect((await etat(c.id)).points).toBe(0);
  });
});

describe("cadeaux et tours", () => {
  it("1 050 points : quatre cadeaux, tour 2, 50 points ; un cadeau remis n'est jamais repris", async () => {
    const c = await nouvelle();
    await ajusterPoints(c.id, 1050, "Reprise", vendeur);
    const e = await etat(c.id);
    expect(e).toMatchObject({ points: 50, tour: 2, cadeaux: [100, 250, 500, 1000] });
    const premier = e.a.disponibles.find((d) => d.points === 100)!;
    await remettreRecompense(premier.id, vendeur);
    await ajusterPoints(c.id, -1000, "Erreur", vendeur);
    expect(await etat(c.id)).toMatchObject({ points: 50, tour: 1, cadeaux: [] });
    expect((await prisma.recompense.findUniqueOrThrow({ where: { id: premier.id } })).statut).toBe("REMISE");
    await ajusterPoints(c.id, 100, "", vendeur);
    // Déjà remis à ce tour : pas de deuxième exemplaire.
    expect((await etat(c.id)).cadeaux).toEqual([]);
  });
  it("deux vendeurs remettent le même cadeau au même instant : un seul y arrive", async () => {
    const c = await nouvelle();
    await ajusterPoints(c.id, 100, "", vendeur);
    const id = (await etat(c.id)).a.disponibles[0].id;
    const r = await Promise.allSettled([remettreRecompense(id, { nom: "A" }), remettreRecompense(id, { nom: "B" }), remettreRecompense(id, { nom: "C" })]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  });
  it("le cadeau gagné garde son nom et son seuil ; rendu puis regagné, il prend ceux du jour", async () => {
    const c = await nouvelle();
    await ajusterPoints(c.id, 120, "", vendeur);
    const p = await prisma.palier.findFirstOrThrow({ where: { points: 100 } });
    await prisma.palier.update({ where: { id: p.id }, data: { libelle: "Autre cadeau" } });
    expect((await etat(c.id)).a.disponibles[0].libelle).toBe(p.libelle);
    await ajusterPoints(c.id, -50, "", vendeur);
    expect((await etat(c.id)).cadeaux).toEqual([]);
    await ajusterPoints(c.id, 50, "", vendeur);
    expect((await etat(c.id)).a.disponibles[0].libelle).toBe("Autre cadeau");
    await prisma.palier.update({ where: { id: p.id }, data: { libelle: p.libelle } });
  });
  it("points à la main : raison par défaut, limites, double envoi du formulaire", async () => {
    const c = await nouvelle();
    await ajusterPoints(c.id, 50, "", vendeur, "formulaire-1");
    await expect(ajusterPoints(c.id, 50, "", vendeur, "formulaire-1")).rejects.toThrow("déjà");
    const e = await etat(c.id);
    expect(e.points).toBe(50);
    expect(e.a.carte.mouvements[0].libelle).toBe("Points offerts");
    for (const x of [0, 1.5, 10_001, -10_001, Number.NaN]) await expect(ajusterPoints(c.id, x, "", vendeur)).rejects.toThrow("invalide");
  });
});

describe("cadeau ou remise au choix", () => {
  it("la remise choisie est notée, ne sert qu'une fois, et n'existe pas sans réglage", async () => {
    await lireProgramme();
    const p = await prisma.palier.findFirstOrThrow({ where: { points: 100, actif: true } });
    await prisma.palier.update({ where: { id: p.id }, data: { remise: 5, remiseDes: 100 } });
    try {
      const c = await nouvelle();
      await ajusterPoints(c.id, 260, "", vendeur);
      const [un, deux] = (await lireCarteScannee(c.numero)).recompenses;
      expect(un).toMatchObject({ remise: 5, remiseDes: 100 });
      expect(remiseAuChoix(un)).toBe("-5\u00a0% dès 100\u00a0€ d'achat");
      // Le réglage change ensuite : le cadeau déjà gagné garde sa remise.
      await prisma.palier.update({ where: { id: p.id }, data: { remise: 50 } });
      await remettreRecompense(un.id, vendeur, "REMISE");
      expect(await prisma.recompense.findUniqueOrThrow({ where: { id: un.id } })).toMatchObject({ statut: "REMISE", choix: "REMISE", remise: 5 });
      await expect(remettreRecompense(un.id, vendeur)).rejects.toThrow("déjà");
      await expect(remettreRecompense(deux.id, vendeur, "REMISE")).rejects.toThrow("pas de remise");
    } finally { await prisma.palier.update({ where: { id: p.id }, data: { remise: null, remiseDes: null } }); }
  });
});
